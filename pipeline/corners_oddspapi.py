"""Quote corner Over/Under dei bookmaker italiani (OddsPapi v4, piano gratuito 250 richieste/mese).

Chiamato da corners_odds.py dopo il merge delle quote The Odds API (che resta come riserva).

Richieste (1 chiamata = 1 richiesta):
  - /v4/odds?fixtureId=...  1 richiesta per partita, restituisce tutti i mercati e tutti i bookmaker.
  - /v4/fixtures            1 richiesta per trovare gli id OddsPapi delle partite PL (in cache 20 h).
  - /v4/account             gratis: dice quante richieste sono state usate nel mese.
  - /v4/markets             1 richiesta, solo se manca la cache locale (gli id dei mercati corner sono fissi).
Budget: finestra da 66 h prima del calcio d'inizio (i mercati corner aprono ~2,8 giorni prima);
ogni partita al massimo 2 volte: la prima appena entra in finestra e ha quote corner italiane,
la seconda nelle 14 h prima del calcio d'inizio (aggiornamento). Se la prima non trova quote
corner italiane si riprova, al massimo ogni 7 h e non più di 3 tentativi. Elenco partite al massimo
ogni 20 h. Tetto locale 225 richieste per mese solare UTC e stop se /v4/account segna >= 228 usate.
Il mese si azzera alle 00:00 UTC del giorno 1.

Stato e cache in data/odds/ (salvati da GitHub Actions sul branch state):
  oddspapi_state.json, oddspapi_cache.json, oddspapi_markets.json.
Come per The Odds API, se esiste data/odds/ODDS_ON_ACTIONS il box non chiama l'API (usa la cache);
--force forza la chiamata anche dal box.

La chiave (env ODDSPAPI_API_KEY oppure secrets/oddspapi_api_key) non viene mai stampata né scritta.
"""
from __future__ import annotations
import datetime as dt
import json
import os
import re
import sys
import time
import unicodedata

import requests

ROOT = "/workspace/football-app"
OD = f"{ROOT}/data/odds"
BASE = "https://api.oddspapi.io"
KEYF = f"{ROOT}/secrets/oddspapi_api_key"
STATE = f"{OD}/oddspapi_state.json"
CACHE = f"{OD}/oddspapi_cache.json"
MKCACHE = f"{OD}/oddspapi_markets.json"
OWNER_FLAG = f"{OD}/ODDS_ON_ACTIONS"
CORNER_JSON = f"{ROOT}/corner/data/corners.json"
CORNER_JS = f"{ROOT}/corner/data/corners.js"
SUM = f"{ROOT}/data/corners/odds.json"
LOG = f"{OD}/oddspapi_log.jsonl"

PL_TOURNAMENT = 17
WINDOW_H = 66          # ~2,75 giorni: i mercati corner aprono ~2,77 giorni prima
REFRESH_H = 14         # seconda lettura nelle 14 h prima del calcio d'inizio
RETRY_H = 7            # se non ci sono quote corner italiane, riprova dopo 7 h
MAX_TRIES_EMPTY = 3
FIXTURES_TTL_H = 20
LOCAL_CAP = 225
ACCOUNT_STOP = 228
SRC = "OddsPapi (oddspapi.io) · bookmaker italiani · Over/Under corner"

# ordine = preferenza di visualizzazione (Sisal per primo)
IT_BOOKS = [
    ("sisal.it", "Sisal"), ("snai.it", "SNAI"), ("eurobet.it", "Eurobet"),
    ("goldbet.it", "GoldBet"), ("lottomatica.it", "Lottomatica"), ("planetwin365.it", "Planetwin365"),
    ("betflag.it", "Betflag"), ("bet365.it", "bet365"), ("pokerstars.it", "PokerStars"),
    ("admiralbet.it", "AdmiralBet"), ("netbet.it", "NetBet"), ("888sport.it", "888sport"),
    ("leovegas.it", "LeoVegas"), ("quigioco.it", "QuiGioco"),
]
NAMES = dict(IT_BOOKS)
PREF = {s: i for i, (s, _) in enumerate(IT_BOOKS)}

# "Corners - Over Under Full Time": linea -> (marketId, outcomeId Over, outcomeId Under). Fissi nell'API v4.
TOTALS_FT = {
    6.5: (10791, 10791, 10792), 7.5: (10795, 10795, 10796), 8.5: (10799, 10799, 10800),
    9.5: (10803, 10803, 10804), 10.5: (10807, 10807, 10808), 11.5: (10811, 10811, 10812),
    12.5: (10815, 10815, 10816), 13.5: (10819, 10819, 10820),
}


def now_utc():
    return dt.datetime.now(dt.timezone.utc)


def iso(t):
    return t.isoformat(timespec="seconds").replace("+00:00", "Z")


def pd(u):
    return dt.datetime.fromisoformat(str(u).replace("Z", "+00:00"))


def key():
    k = os.environ.get("ODDSPAPI_API_KEY", "").strip()
    if not k and os.path.exists(KEYF):
        k = open(KEYF).read().strip()
    return k


def not_owner():
    return os.path.exists(OWNER_FLAG) and not os.environ.get("GITHUB_ACTIONS")


def jload(p, default):
    try:
        return json.load(open(p))
    except Exception:
        return default


def jsave(p, obj):
    txt = json.dumps(obj, ensure_ascii=False, indent=1)
    k = key()
    if k and k in txt:
        raise SystemExit("rifiuto: la chiave OddsPapi comparirebbe in " + os.path.basename(p))
    tmp = p + ".tmp"
    open(tmp, "w").write(txt)
    os.replace(tmp, p)


def get(path, params=None, billable=True):
    """GET; la chiave va in query ma non finisce mai nei log."""
    p = dict(params or {})
    p["apiKey"] = key()
    try:
        r = requests.get(BASE + path, params=p, timeout=60)
        status = r.status_code
        try:
            j = r.json()
        except Exception:
            j = None
    except Exception as ex:
        status, j = -1, {"error": type(ex).__name__}
    with open(LOG, "a") as f:
        f.write(json.dumps({"t": iso(now_utc()), "path": path, "status": status, "billable": billable}) + "\n")
    return status, j


def norm(s):
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower()
    s = s.replace("&", " and ")
    s = re.sub(r"\b(fc|afc|cf)\b", " ", s)
    return re.sub(r"[^a-z0-9]", "", s)


def names_of(t):
    return {norm(t.get("n")), norm(t.get("sn"))} - {""}


def same_team(t, fx_names):
    a = names_of(t)
    for x in fx_names:
        for y in a:
            if x == y or (len(y) >= 4 and (x.startswith(y) or y.startswith(x))):
                return True
    return False


# ---------------------------------------------------------------- stato / budget
class Budget:
    def __init__(self, st):
        self.st = st
        self.mon = now_utc().strftime("%Y-%m")
        self.local = int((st.get("month") or {}).get(self.mon, 0) or 0)
        self.account = None
        s, j = get("/v4/account", billable=False)
        if s == 200 and isinstance(j, dict):
            for sub in j.get("subscriptions") or []:
                if sub.get("is_active"):
                    self.account = sub.get("request_count")
                    self.limit = sub.get("request_limit")
        if isinstance(self.account, int):
            st.setdefault("account", {})[self.mon] = self.account

    def used(self):
        return max(self.local, self.account if isinstance(self.account, int) else 0)

    def ok(self):
        if self.local >= LOCAL_CAP:
            return False, f"tetto locale {self.local}/{LOCAL_CAP} richieste nel mese"
        if isinstance(self.account, int) and self.account >= ACCOUNT_STOP:
            return False, f"account OddsPapi a {self.account} richieste usate (stop a {ACCOUNT_STOP})"
        return True, ""

    def spend(self):
        self.local += 1
        if isinstance(self.account, int):
            self.account += 1
        self.st.setdefault("month", {})[self.mon] = self.local


def markets_map():
    c = jload(MKCACHE, None)
    if isinstance(c, dict) and c.get("totals_ft"):
        return {float(k): tuple(v) for k, v in c["totals_ft"].items()}
    return dict(TOTALS_FT)


# ---------------------------------------------------------------- estrazione
def extract(odds, mmap):
    """bookmakerOdds -> {linea: {"over": [[slug, prezzo]...], "under": [...]}} solo bookmaker italiani attivi."""
    out = {}
    bo = (odds or {}).get("bookmakerOdds") or {}
    for slug, _ in IT_BOOKS:
        b = bo.get(slug)
        if not b or b.get("suspended"):
            continue
        mk = b.get("markets") or {}
        for line, (mid, oid_o, oid_u) in mmap.items():
            m = mk.get(str(mid))
            if not m or m.get("marketActive") is False:
                continue
            for side, oid in (("over", oid_o), ("under", oid_u)):
                pl = (((m.get("outcomes") or {}).get(str(oid)) or {}).get("players") or {}).get("0")
                if not pl or pl.get("active") is False:
                    continue
                try:
                    p = float(pl.get("price"))
                except (TypeError, ValueError):
                    continue
                if p <= 1.0:
                    continue
                out.setdefault(f"{line:g}", {"over": [], "under": []})[side].append([slug, round(p, 3)])
    return out


def pick(offers):
    """offers [[slug, price]] -> (best_price, best_slug, sisal_price or None). A pari quota vince Sisal/ordine di preferenza."""
    if not offers:
        return None
    best = sorted(offers, key=lambda x: (-x[1], PREF.get(x[0], 99)))[0]
    sis = next((p for s, p in offers if s == "sisal.it"), None)
    return best[1], best[0], sis


# ---------------------------------------------------------------- fetch
def refresh_fixtures(st, bud, matches):
    fx = st.get("fixtures") or {}
    at = fx.get("at")
    fresh = bool(at and (now_utc() - pd(at)).total_seconds() < FIXTURES_TTL_H * 3600)
    items = fx.get("items") or []
    unmapped = [m for m in matches if not find_fixture(m, items)]
    if items and fresh and not unmapped:
        return items
    if items and at and (now_utc() - pd(at)).total_seconds() < 6 * 3600:
        return items   # già chiesto da poco: non sprecare richieste per partite non trovate
    ok, why = bud.ok()
    if not ok:
        print(f"oddspapi: elenco partite saltato ({why})")
        return items
    bud.spend()
    s, j = get("/v4/fixtures", {"tournamentId": PL_TOURNAMENT, "statusId": 0})
    if s != 200 or not isinstance(j, list):
        print(f"oddspapi: /v4/fixtures HTTP {s}")
        st.setdefault("fixtures", {})["at"] = iso(now_utc())
        return items
    items = [{
        "id": f.get("fixtureId"), "t": f.get("startTime"),
        "h": [f.get("participant1Name"), f.get("participant1ShortName")],
        "a": [f.get("participant2Name"), f.get("participant2ShortName")],
    } for f in j if f.get("tournamentId") == PL_TOURNAMENT]
    st["fixtures"] = {"at": iso(now_utc()), "items": items}
    print(f"oddspapi: elenco partite PL aggiornato ({len(items)} in programma)")
    return items


def find_fixture(m, items):
    try:
        t0 = pd(m["t"])
    except Exception:
        return None
    for f in items:
        try:
            if abs((pd(f["t"]) - t0).total_seconds()) > 3 * 3600:
                continue
        except Exception:
            continue
        fh = {norm(x) for x in f["h"] if x}
        fa = {norm(x) for x in f["a"] if x}
        if same_team(m["h"], fh) and same_team(m["a"], fa):
            return f
    return None


def wants_fetch(m, rec, cache_has):
    """Decide se leggere /v4/odds per la partita. Ritorna (sì/no, motivo)."""
    now = now_utc()
    t0 = pd(m["t"])
    hrs = (t0 - now).total_seconds() / 3600
    if hrs <= 0.05:
        return False, "già iniziata"
    if hrs > WINDOW_H:
        return False, f"fuori finestra ({hrs:.0f} h)"
    rec = rec or {}
    n_ok = int(rec.get("n_ok") or 0)
    tries = int(rec.get("tries") or 0)
    last = pd(rec["last"]) if rec.get("last") else None
    since = (now - last).total_seconds() / 3600 if last else 1e9
    if n_ok == 0 or not cache_has:
        if tries >= MAX_TRIES_EMPTY and n_ok == 0:
            return False, "nessuna quota corner italiana dopo 3 tentativi"
        if since < RETRY_H:
            return False, "riprovo più tardi"
        return True, "prima lettura"
    if hrs <= REFRESH_H and not rec.get("refreshed") and since >= 3:
        return True, "aggiornamento pre-partita"
    return False, "già letta"


def run_fetch(force=False):
    os.makedirs(OD, exist_ok=True)
    if not key():
        print("oddspapi: chiave assente, uso solo la cache")
        return
    if not_owner() and not force:
        print("oddspapi: quote affidate a GitHub Actions (ODDS_ON_ACTIONS), il box usa la cache")
        return
    payload = jload(CORNER_JSON, None)
    if not payload:
        print("oddspapi: corner/data/corners.json mancante")
        return
    matches = payload.get("matches") or []
    st = jload(STATE, {})
    cache = jload(CACHE, {})
    bud = Budget(st)
    print(f"oddspapi: richieste mese {bud.mon}: locali {bud.local}, account {bud.account}")
    now = now_utc()
    todo_window = [m for m in matches if 0.05 < (pd(m["t"]) - now).total_seconds() / 3600 <= WINDOW_H]
    if not todo_window:
        print(f"oddspapi: nessuna partita entro {WINDOW_H} h, nessuna richiesta")
        st["last_run"] = iso(now)
        jsave(STATE, st)
        return
    items = refresh_fixtures(st, bud, todo_window)
    mmap = markets_map()
    fxst = st.setdefault("fx", {})
    for m in matches:
        mid = str(m["id"])
        f = find_fixture(m, items)
        c = cache.get(mid)
        cache_has = bool(c and c.get("lines"))
        rec = fxst.get(mid) or {}
        yes, why = wants_fetch(m, rec, cache_has)
        if not yes:
            if why not in ("già letta",):
                print(f"  {m['h'].get('sn')}–{m['a'].get('sn')}: salto ({why})")
            continue
        if not f:
            print(f"  {m['h'].get('sn')}–{m['a'].get('sn')}: partita non trovata su OddsPapi")
            continue
        ok, whyb = bud.ok()
        if not ok:
            print(f"oddspapi: stop budget ({whyb})")
            break
        bud.spend()
        s, j = get("/v4/odds", {"fixtureId": f["id"]})
        rec["tries"] = int(rec.get("tries") or 0) + 1
        rec["last"] = iso(now_utc())
        rec["fid"] = f["id"]
        if s != 200 or not isinstance(j, dict):
            print(f"  {m['h'].get('sn')}–{m['a'].get('sn')}: /v4/odds HTTP {s}")
            fxst[mid] = rec
            jsave(STATE, st)
            time.sleep(0.5)
            continue
        try:   # Calcio Stats: salva anche 1X2, gol e GG dalla stessa risposta (nessuna richiesta in più)
            import odds_it
            odds_it.save_full(mid, 47, m["t"], m["h"].get("n"), m["a"].get("n"), j, f["id"])
        except Exception as ex:
            print(f"odds_it: salvataggio mercati PL non riuscito ({type(ex).__name__})")
        lines = extract(j, mmap)
        if lines:
            if int(rec.get("n_ok") or 0) >= 1 and (pd(m["t"]) - now_utc()).total_seconds() / 3600 <= REFRESH_H:
                rec["refreshed"] = True
            rec["n_ok"] = int(rec.get("n_ok") or 0) + 1
            books = sorted({s_ for L in lines.values() for side in ("over", "under") for s_, _ in L[side]}, key=lambda s_: PREF.get(s_, 99))
            cache[mid] = {
                "fid": f["id"], "t": m["t"], "at": iso(now_utc()),
                "h": m["h"].get("n"), "a": m["a"].get("n"),
                "books": books, "lines": lines,
            }
            print(f"  {m['h'].get('sn')}–{m['a'].get('sn')}: {len(books)} bookmaker italiani ({', '.join(NAMES.get(b, b) for b in books)}), linee {', '.join(sorted(lines, key=float))} [{why}]")
        else:
            print(f"  {m['h'].get('sn')}–{m['a'].get('sn')}: nessuna quota corner italiana ancora [{why}] (tentativo {rec['tries']})")
        fxst[mid] = rec
        jsave(STATE, st)
        jsave(CACHE, cache)
        time.sleep(0.5)
    # pulizia: partite iniziate da più di 4 giorni
    for mid in list(cache):
        try:
            if (now_utc() - pd(cache[mid]["t"])).days > 4:
                cache.pop(mid, None)
                fxst.pop(mid, None)
        except Exception:
            pass
    st["last_run"] = iso(now_utc())
    jsave(STATE, st)
    jsave(CACHE, cache)
    print(f"oddspapi: fine, richieste mese locali {bud.local}, account {bud.account}")


# ---------------------------------------------------------------- merge nel payload
LINE_KEYS = ("odd_over", "odd_under", "ev_over", "ev_under", "bk_over", "bk_under", "n_over", "n_under")


def apply_cache(payload):
    cache = jload(CACHE, {})
    st = jload(STATE, {})
    n_it = 0
    all_books = set()
    lines_seen = set()
    last_at = None
    for m in payload.get("matches") or []:
        mid = str(m["id"])
        c = cache.get(mid)
        m.pop("it", None)
        if not c or not c.get("lines"):
            continue
        used_any = False
        it_lines = {}
        for L in m.get("lines") or []:
            k = f"{float(L['l']):g}"
            d = c["lines"].get(k)
            if not d:
                continue
            row = {}
            for side in ("over", "under"):
                offers = d.get(side) or []
                pk = pick(offers)
                if not pk:
                    continue
                bp, bs, sis = pk
                L[f"odd_{side}"] = bp
                L[f"bk_{side}"] = NAMES.get(bs, bs)
                L[f"n_{side}"] = len(offers)
                L[f"ev_{side}"] = round(float(L[f"p_{side}"]) * bp - 1, 4)
                srt = sorted(offers, key=lambda x: (PREF.get(x[0], 99)))
                row[side] = [[NAMES.get(s_, s_), p] for s_, p in srt]
                if sis is not None:
                    row[f"sisal_{side}"] = sis
            if row:
                it_lines[k] = row
                used_any = True
                lines_seen.add(k)
        if not used_any:
            continue
        # linee quotate dai book ma non previste dal modello (es. 6,5 / 13,5): solo per la scheda bookmaker
        for k, d in c["lines"].items():
            if k in it_lines:
                continue
            row = {}
            for side in ("over", "under"):
                offers = d.get(side) or []
                if offers:
                    row[side] = [[NAMES.get(s_, s_), p] for s_, p in sorted(offers, key=lambda x: PREF.get(x[0], 99))]
            if row:
                it_lines[k] = row
        books = [NAMES.get(b, b) for b in c.get("books") or []]
        all_books.update(books)
        m["it"] = {"at": c.get("at"), "books": books, "lines": it_lines, "sisal": "Sisal" in books}
        prev = m.get("odds") or {}
        m["odds"] = {**prev, "at": c.get("at"), "n": len(books), "bk": books, "src": SRC, "it": True,
                     "eu_bk": prev.get("bk") if not prev.get("it") else prev.get("eu_bk")}
        n_it += 1
        if not last_at or (c.get("at") or "") > last_at:
            last_at = c.get("at")
    o = payload.get("odds") or {}
    mon = now_utc().strftime("%Y-%m")
    o["it"] = {
        "src": SRC, "ok": n_it, "books": sorted(all_books, key=lambda b: [n for _, n in IT_BOOKS].index(b) if b in [n for _, n in IT_BOOKS] else 99),
        "lines": sorted(lines_seen, key=float), "at": last_at,
        "used_month": (st.get("month") or {}).get(mon), "limit": 250,
    }
    if n_it:
        o["note_it"] = None
    else:
        nxt = None
        fut = [pd(m["t"]) for m in payload.get("matches") or [] if m.get("t") and pd(m["t"]) > now_utc()]
        if fut:
            nxt = iso(min(fut) - dt.timedelta(hours=WINDOW_H))
        o["note_it"] = "Quote corner dei bookmaker italiani non ancora lette per questo turno." + (f" Si aprono circa 2-3 giorni prima della partita." if nxt else "")
    payload["odds"] = o
    return payload, n_it


def write_payload(payload):
    txt = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    k = key()
    if k and k in txt:
        raise SystemExit("rifiuto: la chiave OddsPapi comparirebbe nel payload")
    open(CORNER_JSON, "w").write(txt)
    open(CORNER_JS, "w").write("window.CORNERS=" + txt + ";")
    s = jload(SUM, None)
    if isinstance(s, dict):
        s["it"] = (payload.get("odds") or {}).get("it")
        jsave(SUM, s)


def after_odds_api(force=False):
    try:
        run_fetch(force=force)
    except SystemExit:
        raise
    except Exception as ex:
        print(f"oddspapi: errore {type(ex).__name__}: {str(ex)[:200]} — uso la cache")
    payload = jload(CORNER_JSON, None)
    if not payload:
        return
    payload, n = apply_cache(payload)
    write_payload(payload)
    print(f"oddspapi: {n} partite con quote dei bookmaker italiani nel payload")
    try:
        import odds_it
        odds_it.after_corners(force=force)
    except SystemExit:
        raise
    except Exception as ex:
        print(f"odds_it: errore {type(ex).__name__}: {str(ex)[:200]}")


if __name__ == "__main__":
    args = sys.argv[1:]
    if "--merge" in args:
        p = jload(CORNER_JSON, None)
        p, n = apply_cache(p)
        write_payload(p)
        print(f"oddspapi merge: {n} partite")
    else:
        after_odds_api(force="--force" in args)
