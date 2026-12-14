"""Quote dei bookmaker italiani (OddsPapi) per Calcio Stats: Serie A e Premier League.

Mercati: 1X2, Over/Under gol (0,5–4,5), Goal/No Goal, Over/Under corner (6,5–13,5), tutti a fine partita.

Premier League: nessuna richiesta in più. Le letture /v4/odds già fatte per Corner PL (corners_oddspapi.py)
restituiscono tutti i mercati: da quelle risposte si salvano anche 1X2, gol e GG in data/odds/oddspapi_full.json.

Serie A: stesse regole di budget, contatore condiviso con la Premier (stato data/odds/oddspapi_state.json).
  - una lettura per partita quando mancano al massimo 24 h al calcio d'inizio (i mercati corner aprono ~3 giorni prima);
  - una seconda lettura nelle 6 h prima, solo se nel mese sono state usate meno di 150 richieste;
  - se la prima lettura non trova quote, si riprova dopo 6 h, al massimo 2 tentativi;
  - elenco partite di Serie A (/v4/fixtures, 1 richiesta) in cache per 20 h, come per la Premier;
  - priorità alla Premier: la Serie A si ferma a 200 richieste nel mese (locale o account), la Premier continua fino
    ai tetti comuni (225 locale / 228 account). Vicino al tetto, se una partita di Premier in finestra non è ancora
    stata letta, la Serie A lascia il margine per la Premier.

Uscita: webapp/odds_it.js (window.ODDS_IT), solo partite non ancora iniziate; quelle iniziate vengono tolte.
Come per le altre quote, se esiste data/odds/ODDS_ON_ACTIONS il box non chiama l'API e usa la cache.
La chiave non viene mai stampata né scritta.
"""
from __future__ import annotations
import datetime as dt
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import corners_oddspapi as cp  # noqa: E402

ROOT = cp.ROOT
OD = cp.OD
FULL = f"{OD}/oddspapi_full.json"
OUT_JS = f"{ROOT}/webapp/odds_it.js"
MATCHES = f"{ROOT}/webapp/data/matches.json"
APP = f"{ROOT}/webapp/data/app_data.json"

SA_LID, PL_LID = 55, 47
SA_TOURNAMENT = 23
SA_WINDOW_H = 24
SA_REFRESH_H = 6
SA_RETRY_H = 6
SA_MAX_TRIES_EMPTY = 2
SA_STOP = 200          # la Serie A si ferma qui; la Premier prosegue fino a 225/228
SA_SECOND_MAX = 150    # seconda lettura solo sotto questa soglia
KEEP_AFTER_KO_MIN = 0  # tolte appena iniziate

X_IDS = ("101", ("101", "102", "103"))
GG_IDS = ("104", ("104", "105"))
DC_IDS = (101902, (101902, 101903, 101904))   # doppia chance 1X, 12, X2
GOAL_LINES = {0.5: (106, 106, 107), 1.5: (108, 108, 109), 2.5: (1010, 1010, 1011), 3.5: (1012, 1012, 1013), 4.5: (1014, 1014, 1015)}
CORNER_LINES = {k: v for k, v in cp.TOTALS_FT.items() if 6.5 <= k <= 13.5}


def _price(mk, mid, oid):
    m = mk.get(str(mid))
    if not m or m.get("marketActive") is False:
        return None
    pl = (((m.get("outcomes") or {}).get(str(oid)) or {}).get("players") or {}).get("0")
    if not pl or pl.get("active") is False:
        return None
    try:
        p = float(pl.get("price"))
    except (TypeError, ValueError):
        return None
    return round(p, 3) if p > 1.0 else None


def extract_full(odds):
    """-> {"x": {slug: [1, X, 2]}, "gg": {slug: [GG, NG]}, "ou": {linea: {slug: [O, U]}}, "cor": {...}}"""
    out = {"x": {}, "gg": {}, "dc": {}, "ou": {}, "cor": {}}
    bo = (odds or {}).get("bookmakerOdds") or {}
    for slug, _ in cp.IT_BOOKS:
        b = bo.get(slug)
        if not b or b.get("suspended"):
            continue
        mk = b.get("markets") or {}
        x = [_price(mk, X_IDS[0], o) for o in X_IDS[1]]
        if all(v is not None for v in x):
            out["x"][slug] = x
        g = [_price(mk, GG_IDS[0], o) for o in GG_IDS[1]]
        if all(v is not None for v in g):
            out["gg"][slug] = g
        dc = [_price(mk, DC_IDS[0], o) for o in DC_IDS[1]]
        if all(v is not None for v in dc):
            out["dc"][slug] = dc
        for key, lines in (("ou", GOAL_LINES), ("cor", CORNER_LINES)):
            for line, (mid, oo, ou) in lines.items():
                a, u = _price(mk, mid, oo), _price(mk, mid, ou)
                if a is None and u is None:
                    continue
                out[key].setdefault(f"{line:g}", {})[slug] = [a, u]
    return out


def has_any(d):
    return bool(d and (d.get("x") or d.get("gg") or d.get("ou") or d.get("cor")))


def save_full(mid, lid, t, h, a, odds, fid=None):
    """Chiamata da corners_oddspapi dopo ogni lettura riuscita (nessuna richiesta in più)."""
    full = cp.jload(FULL, {})
    d = extract_full(odds)
    if not has_any(d):
        return False
    full[str(mid)] = {"lid": lid, "t": t, "h": h, "a": a, "fid": fid, "at": cp.iso(cp.now_utc()), **d}
    cp.jsave(FULL, full)
    return True


# ------------------------------------------------------------------ calendario
def team_names():
    app = cp.jload(APP, {}) or {}
    out = {}
    for l in app.get("L") or []:
        for t in l.get("t") or []:
            out[t["id"]] = {"n": t.get("n"), "sn": t.get("sn")}
    return out


def upcoming(lids=(SA_LID, PL_LID), horizon_days=10):
    md = cp.jload(MATCHES, {}) or {}
    tn = team_names()
    now = cp.now_utc()
    out = []
    for lid in lids:
        for r in (md.get("F") or {}).get(str(lid), []):
            if r[7] != 0 or not r[2]:
                continue
            t = cp.pd(r[2])
            if t <= now or (t - now).days > horizon_days:
                continue
            h, a = tn.get(r[3], {"n": str(r[3])}), tn.get(r[4], {"n": str(r[4])})
            out.append({"id": str(r[0]), "lid": lid, "rd": r[1], "t": r[2], "h": h, "a": a})
    return out


# ------------------------------------------------------------------ Serie A
def sa_fixtures(st, bud, todo):
    fx = st.get("fixtures_sa") or {}
    at = fx.get("at")
    items = fx.get("items") or []
    fresh = bool(at and (cp.now_utc() - cp.pd(at)).total_seconds() < cp.FIXTURES_TTL_H * 3600)
    unmapped = [m for m in todo if not cp.find_fixture(m, items)]
    if items and fresh and not unmapped:
        return items
    if items and at and (cp.now_utc() - cp.pd(at)).total_seconds() < 6 * 3600:
        return items
    ok, why = bud.ok()
    if not ok or bud.used() >= SA_STOP:
        print(f"oddspapi SA: elenco partite saltato ({why or 'priorità Premier'})")
        return items
    bud.spend()
    s, j = cp.get("/v4/fixtures", {"tournamentId": SA_TOURNAMENT, "statusId": 0})
    if s != 200 or not isinstance(j, list):
        print(f"oddspapi SA: /v4/fixtures HTTP {s}")
        st.setdefault("fixtures_sa", {})["at"] = cp.iso(cp.now_utc())
        return items
    items = [{"id": f.get("fixtureId"), "t": f.get("startTime"),
              "h": [f.get("participant1Name"), f.get("participant1ShortName")],
              "a": [f.get("participant2Name"), f.get("participant2ShortName")]} for f in j if f.get("tournamentId") == SA_TOURNAMENT]
    st["fixtures_sa"] = {"at": cp.iso(cp.now_utc()), "items": items}
    print(f"oddspapi SA: elenco partite Serie A aggiornato ({len(items)} in programma)")
    return items


def pl_pending(st):
    """Partite di Premier in finestra Corner PL non ancora lette con successo (stima della riserva per la Premier)."""
    payload = cp.jload(cp.CORNER_JSON, {}) or {}
    fxst = st.get("fx") or {}
    cache = cp.jload(cp.CACHE, {})
    n = 0
    now = cp.now_utc()
    for m in payload.get("matches") or []:
        hrs = (cp.pd(m["t"]) - now).total_seconds() / 3600
        if 0.05 < hrs <= cp.WINDOW_H:
            rec = fxst.get(str(m["id"])) or {}
            if not int(rec.get("n_ok") or 0) and not (cache.get(str(m["id"])) or {}).get("lines"):
                n += 1
    return n


def sa_wants(m, rec, has):
    now = cp.now_utc()
    hrs = (cp.pd(m["t"]) - now).total_seconds() / 3600
    if hrs <= 0.05:
        return False, "già iniziata"
    if hrs > SA_WINDOW_H:
        return False, f"fuori finestra ({hrs:.0f} h)"
    rec = rec or {}
    n_ok = int(rec.get("n_ok") or 0)
    tries = int(rec.get("tries") or 0)
    since = (now - cp.pd(rec["last"])).total_seconds() / 3600 if rec.get("last") else 1e9
    if n_ok == 0 or not has:
        if n_ok == 0 and tries >= SA_MAX_TRIES_EMPTY:
            return False, "nessuna quota dopo 2 tentativi"
        if since < SA_RETRY_H:
            return False, "riprovo più tardi"
        return True, "prima lettura"
    if hrs <= SA_REFRESH_H and not rec.get("refreshed") and since >= 3:
        return "second", "aggiornamento pre-partita"
    return False, "già letta"


def run_serie_a(force=False):
    if not cp.key():
        print("oddspapi SA: chiave assente, uso solo la cache")
        return
    if cp.not_owner() and not force:
        print("oddspapi SA: quote affidate a GitHub Actions (ODDS_ON_ACTIONS), il box usa la cache")
        return
    st = cp.jload(cp.STATE, {})
    full = cp.jload(FULL, {})
    bud = cp.Budget(st)
    print(f"oddspapi SA: richieste mese {bud.mon}: locali {bud.local}, account {bud.account}")
    ms = upcoming((SA_LID,))
    now = cp.now_utc()
    todo = [m for m in ms if 0.05 < (cp.pd(m["t"]) - now).total_seconds() / 3600 <= SA_WINDOW_H]
    if not todo:
        print(f"oddspapi SA: nessuna partita di Serie A entro {SA_WINDOW_H} h, nessuna richiesta")
        return
    if bud.used() >= SA_STOP:
        print(f"oddspapi SA: {bud.used()} richieste usate, oltre {SA_STOP}: Serie A sospesa (priorità Premier)")
        return
    items = sa_fixtures(st, bud, todo)
    recs = st.setdefault("fx_sa", {})
    reserve = pl_pending(st)
    for m in sorted(todo, key=lambda m: m["t"]):
        mid = m["id"]
        rec = recs.get(mid) or {}
        w, why = sa_wants(m, rec, has_any(full.get(mid)))
        if not w:
            if why != "già letta":
                print(f"  {m['h'].get('sn')}–{m['a'].get('sn')}: salto ({why})")
            continue
        if w == "second" and bud.used() >= SA_SECOND_MAX:
            print(f"  {m['h'].get('sn')}–{m['a'].get('sn')}: seconda lettura saltata ({bud.used()} richieste usate ≥ {SA_SECOND_MAX})")
            continue
        if bud.used() >= SA_STOP or (bud.used() + reserve >= SA_STOP and reserve):
            print(f"oddspapi SA: stop, priorità alla Premier ({bud.used()} usate, {reserve} partite PL da leggere)")
            break
        ok, whyb = bud.ok()
        if not ok:
            print(f"oddspapi SA: stop budget ({whyb})")
            break
        f = cp.find_fixture(m, items)
        if not f:
            print(f"  {m['h'].get('sn')}–{m['a'].get('sn')}: partita non trovata su OddsPapi")
            continue
        bud.spend()
        s, j = cp.get("/v4/odds", {"fixtureId": f["id"]})
        rec["tries"] = int(rec.get("tries") or 0) + 1
        rec["last"] = cp.iso(cp.now_utc())
        rec["fid"] = f["id"]
        if s == 200 and isinstance(j, dict):
            d = extract_full(j)
            if has_any(d):
                if int(rec.get("n_ok") or 0) >= 1 and w == "second":
                    rec["refreshed"] = True
                rec["n_ok"] = int(rec.get("n_ok") or 0) + 1
                full[mid] = {"lid": SA_LID, "t": m["t"], "h": m["h"].get("n"), "a": m["a"].get("n"), "fid": f["id"], "at": cp.iso(cp.now_utc()), **d}
                nb = len({b for k in ("x", "gg") for b in d[k]} | {b for k in ("ou", "cor") for L in d[k].values() for b in L})
                print(f"  {m['h'].get('sn')}–{m['a'].get('sn')}: {nb} bookmaker italiani; 1X2 {len(d['x'])}, GG {len(d['gg'])}, gol linee {sorted(d['ou'], key=float)}, corner linee {sorted(d['cor'], key=float)} [{why}]")
            else:
                print(f"  {m['h'].get('sn')}–{m['a'].get('sn')}: nessuna quota italiana [{why}] (tentativo {rec['tries']})")
        else:
            print(f"  {m['h'].get('sn')}–{m['a'].get('sn')}: /v4/odds HTTP {s}")
        recs[mid] = rec
        st.setdefault("month_sa", {})[bud.mon] = int(st.get("month_sa", {}).get(bud.mon, 0))
        cp.jsave(cp.STATE, st)
        cp.jsave(FULL, full)
        time.sleep(0.5)
    cp.jsave(cp.STATE, st)
    print(f"oddspapi SA: fine, richieste mese locali {bud.local}, account {bud.account}")


# ------------------------------------------------------------------ uscita per l'app
def compact(d):
    """slug -> nome; tiene solo bookmaker con almeno una quota."""
    N = cp.NAMES
    o = {}
    if d.get("x"):
        o["x"] = {N.get(s, s): v for s, v in d["x"].items()}
    if d.get("dc"):
        o["dc"] = {N.get(s, s): v for s, v in d["dc"].items()}
    if d.get("gg"):
        o["gg"] = {N.get(s, s): v for s, v in d["gg"].items()}
    for k in ("ou", "cor"):
        if d.get(k):
            o[k] = {ln: {N.get(s, s): v for s, v in L.items()} for ln, L in d[k].items()}
    o["at"] = d.get("at")
    return o


def write_output():
    full = cp.jload(FULL, {})
    st = cp.jload(cp.STATE, {})
    up = upcoming()
    ids = {m["id"]: m for m in up}
    M = {}
    for mid, d in full.items():
        if mid in ids and has_any(d):
            M[mid] = compact(d)
            M[mid]["lid"] = ids[mid]["lid"]
    # partite in programma (per la nota «non ancora disponibili» e la finestra)
    U = {m["id"]: {"lid": m["lid"], "t": m["t"]} for m in up}
    mon = cp.now_utc().strftime("%Y-%m")
    out = {"agg": cp.iso(cp.now_utc()), "src": "OddsPapi (oddspapi.io) · bookmaker italiani",
           "books": [n for _, n in cp.IT_BOOKS], "M": M, "U": U,
           "win": {"sa": SA_WINDOW_H, "pl": cp.WINDOW_H},
           "used": max(int((st.get("month") or {}).get(mon, 0) or 0), int((st.get("account") or {}).get(mon, 0) or 0))}
    txt = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    k = cp.key()
    if k and k in txt:
        raise SystemExit("rifiuto: la chiave OddsPapi comparirebbe in odds_it.js")
    open(OUT_JS, "w").write("window.ODDS_IT=" + txt + ";")
    # pulizia cache: partite iniziate
    now = cp.now_utc()
    changed = False
    for mid in list(full):
        try:
            if cp.pd(full[mid]["t"]) <= now - dt.timedelta(minutes=KEEP_AFTER_KO_MIN):
                full.pop(mid, None)
                changed = True
        except Exception:
            pass
    if changed:
        cp.jsave(FULL, full)
    print(f"odds_it: {len(M)} partite con quote italiane su {len(U)} in programma → webapp/odds_it.js ({len(txt)//1024} KB)")
    return len(M)


def after_corners(force=False):
    try:
        run_serie_a(force=force)
    except SystemExit:
        raise
    except Exception as ex:
        print(f"oddspapi SA: errore {type(ex).__name__}: {str(ex)[:200]} — uso la cache")
    try:
        write_output()
    except SystemExit:
        raise
    except Exception as ex:
        print(f"odds_it: errore {type(ex).__name__}: {str(ex)[:200]}")


if __name__ == "__main__":
    if "--write" in sys.argv:
        write_output()
    else:
        after_corners(force="--force" in sys.argv)
