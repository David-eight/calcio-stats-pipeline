"""Quote corner Over/Under (The Odds API, alternate_totals_corners, regione eu).

Solo Premier League, endpoint per evento. Costo atteso: 1 credito × mercato
restituito × regione ≈ 1 credito a partita se il mercato c'è; le risposte vuote
non consumano crediti.

Regole:
  - path ufficiale (run_update mattina): una volta a giornata, solo se la
    prima partita del turno è entro 36 h e non abbiamo già fatto il fetch
    ufficiale di quel turno. Rispetta tetto giornaliero 20 e riserva 40.
  - --force: prova approvata / manuale. Può superare il tetto giornaliero,
    mai la riserva mensile (stop se remaining - costo < 40). Non marca il
    turno come fetch ufficiale, così il path del mattino del primo matchday
    può ancora aggiornare le quote.
  - --merge: attacca al corners.js le quote già in cache, senza chiamate.
  - La chiave non viene mai stampata né scritta nei JSON.

Uscita: data/odds/oa_corners_epl.json (grezzo), data/corners/odds.json
(riassunto), e merge in corner/data/corners.json + corners.js.
Log: data/odds/odds_api_log.jsonl, ledger data/odds/odds_api_ledger.json.
"""
from __future__ import annotations
import datetime as dt
import json
import os
import sys
import time

import requests

ROOT = "/workspace/football-app"
sys.path.insert(0, f"{ROOT}/pipeline")
import odds_api as oa  # noqa: E402

SPORT = "soccer_epl"
MARKET = "alternate_totals_corners"
REGION = "eu"
WINDOW_H = 36
COST_EACH = 1  # atteso se il mercato è restituito
LINES = [7.5, 8.5, 9.5, 10.5, 11.5, 12.5]
RAW = f"{oa.OD}/oa_corners_epl.json"
SUM = f"{ROOT}/data/corners/odds.json"
CORNER_JSON = f"{ROOT}/corner/data/corners.json"
CORNER_JS = f"{ROOT}/corner/data/corners.js"


def now_utc():
    return dt.datetime.now(dt.timezone.utc)


def get(path, params, cost_expected):
    """GET con chiave in header (non in query). Non stampa la chiave."""
    r = requests.get(
        oa.BASE + path,
        params=params,
        headers={"x-api-key": oa.key(), "Accept-Encoding": "gzip"},
        timeout=30,
    )
    h = {k: r.headers.get(k) for k in ("x-requests-remaining", "x-requests-used", "x-requests-last")}
    rec = {
        "t": now_utc().isoformat(timespec="seconds"),
        "path": path,
        "status": r.status_code,
        "cost_expected": cost_expected,
        "markets": params.get("markets"),
        "regions": params.get("regions"),
        **h,
    }
    with open(oa.LOG, "a") as f:
        f.write(json.dumps(rec) + "\n")
    if r.status_code != 200:
        raise RuntimeError(f"{path}: HTTP {r.status_code} {r.text[:200]}")
    return r.json(), h


def load_corners():
    return json.load(open(CORNER_JSON))


def match_events(evs, matches, alias):
    """Abbina eventi Odds API alle partite del payload corner."""
    names = {}
    U = {}
    for m in matches:
        hid, aid = m["h"]["id"], m["a"]["id"]
        names[hid] = [m["h"]["n"], m["h"].get("sn") or m["h"]["n"]]
        names[aid] = [m["a"]["n"], m["a"].get("sn") or m["a"]["n"]]
        U[str(m["id"])] = {"lid": 47, "t": m["t"], "h": hid, "a": aid}
    # reuse odds_api matcher; lid 47 = EPL
    mp, miss, far = oa.match_events(evs, U, names, 47, alias)
    # mp: event_id -> mid (str)
    return mp, miss, far


def summarize_event(e):
    """Per linea: best/avg Over e Under, book, n."""
    books = []
    bucket = {}  # line -> [[(price,bk) over], [(price,bk) under]]
    for b in e.get("bookmakers") or []:
        title = b.get("title") or b.get("key") or "?"
        for m in b.get("markets") or []:
            if m.get("key") != MARKET:
                continue
            books.append(title)
            for o in m.get("outcomes") or []:
                ln = o.get("point")
                name = (o.get("name") or "").lower()
                price = o.get("price")
                if ln is None or price is None:
                    continue
                try:
                    ln = float(ln)
                    price = float(price)
                except (TypeError, ValueError):
                    continue
                if price <= 1:
                    continue
                side = 0 if name.startswith("over") else 1 if name.startswith("under") else None
                if side is None:
                    continue
                bucket.setdefault(ln, [[], []])[side].append((price, title))
    def agg(cols):
        if not all(cols):
            return None
        return {
            "avg": [round(sum(p for p, _ in c) / len(c), 3) for c in cols],
            "max": [max(c)[0] for c in cols],
            "mb": [max(c)[1] for c in cols],
            "n": min(len(c) for c in cols),
        }
    lines = {}
    for ln, cols in bucket.items():
        a = agg(cols)
        if not a:
            continue
        lines[str(ln)] = {
            "over": {"max": a["max"][0], "mb": a["mb"][0], "avg": a["avg"][0], "n": a["n"]},
            "under": {"max": a["max"][1], "mb": a["mb"][1], "avg": a["avg"][1], "n": a["n"]},
        }
    return {
        "bk": sorted(set(books)),
        "n": len(set(books)),
        "lines": lines,
        "ev_id": e.get("id"),
        "ev": [e.get("home_team"), e.get("away_team")],
        "t": e.get("commence_time"),
    }


def attach(payload, odds_sum):
    """Merge riassunto quote nel payload corner (stesso turno)."""
    if not odds_sum or int(odds_sum.get("round") or -1) != int(payload.get("round") or -2):
        return payload, 0
    by = odds_sum.get("M") or {}
    at = odds_sum.get("agg")
    src = odds_sum.get("src") or "The Odds API (the-odds-api.com) · regione eu · alternate_totals_corners"
    n = 0
    for m in payload.get("matches") or []:
        s = by.get(str(m["id"]))
        if not s or not s.get("lines"):
            m.pop("odds", None)
            for L in m.get("lines") or []:
                for k in ("odd_over", "odd_under", "ev_over", "ev_under", "bk_over", "bk_under", "n_over", "n_under"):
                    L.pop(k, None)
            continue
        m["odds"] = {
            "at": s.get("at") or at,
            "n": s.get("n") or 0,
            "bk": s.get("bk") or [],
            "src": src,
        }
        n += 1
        for L in m.get("lines") or []:
            o = (s.get("lines") or {}).get(str(L["l"]))
            if not o:
                for k in ("odd_over", "odd_under", "ev_over", "ev_under", "bk_over", "bk_under", "n_over", "n_under"):
                    L.pop(k, None)
                continue
            if o.get("over"):
                L["odd_over"] = o["over"]["max"]
                L["bk_over"] = o["over"]["mb"]
                L["n_over"] = o["over"]["n"]
                L["ev_over"] = round(L["p_over"] * o["over"]["max"] - 1, 4)
            if o.get("under"):
                L["odd_under"] = o["under"]["max"]
                L["bk_under"] = o["under"]["mb"]
                L["n_under"] = o["under"]["n"]
                L["ev_under"] = round(L["p_under"] * o["under"]["max"] - 1, 4)
    payload["odds"] = {
        "agg": at,
        "src": src,
        "round": odds_sum.get("round"),
        "ok": n,
        "n_matches": len(payload.get("matches") or []),
        "books": odds_sum.get("books"),
        "lines": odds_sum.get("lines_seen"),
        "cost": odds_sum.get("cost"),
        "note": odds_sum.get("note"),
    }
    return payload, n


def write_payload(payload):
    txt = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    k = oa.key()
    if k in txt:
        raise SystemExit("rifiuto: la chiave Odds API comparirebbe nel payload")
    open(CORNER_JSON, "w").write(txt)
    open(CORNER_JS, "w").write("window.CORNERS=" + txt + ";")


def load_sum():
    try:
        return json.load(open(SUM))
    except Exception:
        return None


def budget_ok(L, used_today, used_month, remaining, expected, force):
    """Ritorna (ok, motivo_salto). Riserva 40 sempre; tetto giornaliero saltabile con --force."""
    cap = oa.DAILY_CAP if used_month < oa.MONTH_TARGET else oa.DAILY_CAP // 2
    if remaining is not None and int(remaining) - expected < oa.RESERVE:
        return False, f"riserva mensile ({remaining} rimasti, servirebbero ~{expected}, stop sotto {oa.RESERVE})"
    if not force and used_today + expected > cap:
        return False, f"tetto giornaliero ({used_today}/{cap} crediti, attesi ~{expected})"
    return True, ""


def first_kick(matches):
    ts = [oa.pd(m["t"]) for m in matches if m.get("t")]
    return min(ts) if ts else None


def main():
    args = sys.argv[1:]
    force = "--force" in args
    merge_only = "--merge" in args or oa.not_owner()   # box con quote affidate a GitHub Actions: solo cache
    events_only = "--events-only" in args
    dry = "--dry" in args
    os.makedirs(f"{ROOT}/data/corners", exist_ok=True)

    payload = load_corners()
    matches = payload.get("matches") or []
    rd = payload.get("round")
    print(f"turno G{rd}, {len(matches)} partite, agg modello {payload.get('agg')}")

    if merge_only:
        s = load_sum()
        payload, n = attach(payload, s)
        write_payload(payload)
        print(f"merge: {n} partite con quote in cache")
        return

    L = oa.ledger()
    day = dt.datetime.now().strftime("%Y-%m-%d")
    mon = day[:7]
    used_today = int(L.get("day", {}).get(day, 0) or 0)
    used_month = int(L.get("month", {}).get(mon, 0) or 0)
    remaining = L.get("remaining")
    remaining = int(remaining) if remaining is not None and str(remaining).isdigit() else remaining
    print(f"crediti: oggi {used_today}, mese {used_month}, rimasti (ledger) {remaining}, tetto {oa.DAILY_CAP}, riserva {oa.RESERVE}")

    # path ufficiale: solo mattina del primo matchday (prima partita entro 36 h)
    # e una volta per turno
    t0 = first_kick(matches)
    now = now_utc()
    in_window = bool(t0 and now - dt.timedelta(hours=2) <= t0 <= now + dt.timedelta(hours=WINDOW_H))
    corner_meta = L.get("corner") or {}
    already_official = (
        int(corner_meta.get("round") or -1) == int(rd or -2)
        and corner_meta.get("official")
    )
    if not force and not events_only:
        if not in_window:
            s = load_sum()
            payload, n = attach(payload, s)
            write_payload(payload)
            when = t0.isoformat() if t0 else "n.d."
            print(f"salto fetch: prima partita {when} non entro {WINDOW_H} h. merge cache: {n} partite")
            return
        if already_official:
            s = load_sum()
            payload, n = attach(payload, s)
            write_payload(payload)
            print(f"salto fetch: turno G{rd} già aggiornato ufficialmente. merge cache: {n} partite")
            return

    alias = {oa.norm(k): v for k, v in (json.load(open(oa.ALIAS)) if os.path.exists(oa.ALIAS) else {}).items() if not k.startswith("_")}

    evs, h0 = get(f"/sports/{SPORT}/events", {"dateFormat": "iso"}, 0)
    if h0.get("x-requests-remaining") is not None:
        remaining = int(h0["x-requests-remaining"])
        L["remaining"] = str(remaining)
        oa.save_ledger(L)
    print(f"events EPL: {len(evs)} (0 crediti), rimasti {remaining}")

    mp, miss, far = match_events(evs, matches, alias)
    inv = {mid: eid for eid, mid in mp.items()}
    print(f"abbinati {len(mp)}/{len(matches)}; non abbinati eventi {len(miss)}; oltre finestra {far}")
    for m in matches:
        mid = str(m["id"])
        ok = mid in inv
        print(f"  {'OK' if ok else 'NO'} {m['h']['sn']} – {m['a']['sn']} {m['t']}" + ("" if ok else " (evento Odds API non trovato)"))

    if events_only:
        print("events-only: nessuna chiamata a pagamento")
        return

    expected = min(len(inv), len(matches)) * COST_EACH  # max se tutti hanno il mercato
    ok, why = budget_ok(L, used_today, used_month, remaining, expected or COST_EACH, force)
    if not ok:
        print(f"stop: {why}")
        s = load_sum()
        payload, n = attach(payload, s)
        write_payload(payload)
        return
    if force and used_today + expected > oa.DAILY_CAP:
        print(f"avviso: --force supera il tetto giornaliero ({used_today}+~{expected} > {oa.DAILY_CAP}); riserva mensile rispettata")

    if dry:
        print(f"dry: farei {len(inv)} chiamate per-evento, costo atteso ≤ {expected}")
        return

    raw = []
    M = {}
    spent = 0
    lines_seen = set()
    all_books = set()
    at = now_utc().isoformat(timespec="seconds").replace("+00:00", "Z")
    for m in matches:
        mid = str(m["id"])
        eid = inv.get(mid)
        if not eid:
            continue
        if remaining is not None and remaining - COST_EACH < oa.RESERVE:
            print(f"stop a metà: riserva ({remaining} rimasti)")
            break
        try:
            data, h = get(
                f"/sports/{SPORT}/events/{eid}/odds",
                {"regions": REGION, "markets": MARKET, "oddsFormat": "decimal", "dateFormat": "iso"},
                COST_EACH,
            )
        except Exception as ex:
            print(f"  errore {m['h']['sn']}–{m['a']['sn']}: {ex}")
            time.sleep(1)
            continue
        last = int(h.get("x-requests-last") or 0)
        spent += last
        used_today += last
        used_month += last
        if h.get("x-requests-remaining") is not None:
            remaining = int(h["x-requests-remaining"])
        L["day"][day] = used_today
        L["month"][mon] = used_month
        L["remaining"] = str(remaining) if remaining is not None else L.get("remaining")
        oa.save_ledger(L)
        # non salvare la chiave: data è la risposta API
        raw.append(data)
        s = summarize_event(data)
        s["at"] = at
        if s["n"]:
            M[mid] = s
            all_books.update(s["bk"])
            lines_seen.update(s["lines"].keys())
            print(f"  {m['h']['sn']}–{m['a']['sn']}: {s['n']} book, linee {', '.join(sorted(s['lines'], key=float)) or 'nessuna'}, crediti {last}, rimasti {remaining}")
        else:
            print(f"  {m['h']['sn']}–{m['a']['sn']}: nessuna quota corner (crediti {last}, rimasti {remaining})")
        time.sleep(0.8)

    note = None
    if len(M) == 0:
        note = "Nessuna quota corner pubblicata al momento per questo turno."
    elif len(M) < len(matches):
        note = f"Quote corner su {len(M)} di {len(matches)} partite; le altre non hanno ancora il mercato o non sono state abbinate."

    summary = {
        "agg": at,
        "src": "The Odds API (the-odds-api.com) · regione eu · alternate_totals_corners",
        "round": rd,
        "cost": spent,
        "remaining": remaining,
        "ok": len(M),
        "n_matches": len(matches),
        "books": sorted(all_books),
        "n_books": len(all_books),
        "lines_seen": sorted(lines_seen, key=lambda x: float(x)),
        "note": note,
        "force": force,
        "official": bool(in_window and not force and len(M) > 0),
        "M": M,
    }
    blob_raw = json.dumps(raw, ensure_ascii=False)
    blob_sum = json.dumps(summary, ensure_ascii=False, indent=1)
    if oa.key() in blob_raw or oa.key() in blob_sum:
        raise SystemExit("rifiuto: la chiave Odds API comparirebbe nei file")
    open(RAW, "w").write(blob_raw)
    open(SUM, "w").write(blob_sum)

    # ledger corner meta
    L["corner"] = {
        "round": rd,
        "last": at,
        "official": bool(in_window and not force and len(M) > 0),
        "cost": spent,
        "ok": len(M),
        "force": force,
    }
    oa.save_ledger(L)

    payload, n = attach(payload, summary)
    # aggiorna nota metodo nel payload (non riscrivere deviations lunghe se assenti)
    write_payload(payload)
    print(
        f"fatto: {n}/{len(matches)} partite con quote, {len(all_books)} bookmaker, "
        f"linee {summary['lines_seen'] or '—'}, crediti spesi {spent}, rimasti {remaining}"
    )
    if note:
        print(note)


def _oddspapi():
    """Quote dei bookmaker italiani (OddsPapi): fetch con budget proprio, poi merge nel payload."""
    try:
        import corners_oddspapi as cop
        cop.after_odds_api(force="--force" in sys.argv[1:])
    except SystemExit:
        raise
    except Exception as ex:
        print(f"oddspapi: errore {type(ex).__name__}: {str(ex)[:200]}")


if __name__ == "__main__":
    try:
        main()
    finally:
        _oddspapi()
