"""Ottimizza schedina (Calcio Stats): dati compatti per la pagina #/ottimizza.

Raccoglie, per tutte le 19 competizioni, le partite non ancora iniziate con le probabilita' del modello
gia' calcolate dalla pipeline Scommesse (betting.py: Poisson log-lineare attacco/difesa con shrinkage,
decadimento temporale, npxG + gol, correzione Dixon-Coles; per le coppe UEFA forze a priori).
Aggiunge le migliori quote dei bookmaker italiani (odds_it / OddsPapi) dove ci sono: solo Serie A e Premier League.

Mercati: 1X2, doppia chance, Over/Under gol 1,5/2,5/3,5, Goal/No Goal, corner Over/Under 8,5/9,5/10,5
(corner solo dove il modello corner esiste e, con quote reali, dove il bookmaker li quota).

Scrive webapp/slipopt.js (window.SLIPOPT). Nessuna richiesta di rete.
Calibrazione: backtest walk-forward gia' salvato da betting.py (BT) + controllo sui risultati 2025/26 dell'archivio
(solo lettura) con un modello di Poisson sui gol. Risultato in data/odds/slipopt_cal.json.
"""
import json, os, sys, math, glob, datetime as dt

ROOT = "/workspace/football-app"
WD = f"{ROOT}/webapp/data"
OUT = f"{ROOT}/webapp/slipopt.js"
FULL = f"{ROOT}/data/odds/oddspapi_full.json"
CAL = f"{ROOT}/data/odds/slipopt_cal.json"
TOP5 = [55, 47, 87, 54, 53]
REAL_LIDS = {55, 47}
HORIZON_DAYS = 45   # le coppe UEFA giocano a gennaio
COR_LINES = ["8.5", "9.5", "10.5"]
GOAL_LINES = ["1.5", "2.5", "3.5"]

def jl(p, d=None):
    try:
        return json.load(open(p))
    except Exception:
        return d

def pdate(u):
    return dt.datetime.fromisoformat(u.replace("Z", "+00:00"))

def lg_pack(lid):
    p = f"{WD}/lg/{lid}.js"
    if not os.path.exists(p):
        return None
    s = open(p).read()
    i = s.find(",")
    return json.loads(s[i + 1:].rstrip().rstrip(";").rstrip(")"))

def r4(x):
    return None if x is None else round(float(x), 4)

def model_probs(u):
    x = u.get("x") or [None] * 3
    dc = u.get("dc") or [None] * 3
    ou = {f"{l:g}": p for l, p in (u.get("ou") or [])}
    p = {"1": r4(x[0]), "X": r4(x[1]), "2": r4(x[2]),
         "1X": r4(dc[0]), "12": r4(dc[1]), "X2": r4(dc[2]),
         "gg": r4(u.get("gg")), "ng": r4(1 - u["gg"]) if u.get("gg") is not None else None}
    for l in GOAL_LINES:
        if l in ou:
            p["o" + l] = r4(ou[l]); p["u" + l] = r4(1 - ou[l])
    cor = ((u.get("cor") or {}).get("tot")) or []
    cm = {f"{l:g}": q for l, q in cor}
    for l in COR_LINES:
        if l in cm:
            p["co" + l] = r4(cm[l]); p["cu" + l] = r4(1 - cm[l])
    return {k: v for k, v in p.items() if v is not None}

def cp_names():
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import corners_oddspapi as cp
        return cp.NAMES
    except Exception:
        return {}

def best(book_prices, i):
    """miglior prezzo italiano per l'esito i -> [quota, bookmaker]"""
    bq, bn = None, None
    for name, v in (book_prices or {}).items():
        q = v[i] if isinstance(v, list) and i < len(v) else None
        if q and q > 1 and (bq is None or q > bq or (q == bq and name == "Sisal")):
            bq, bn = q, cp_names().get(name, name)
    return [round(bq, 2), bn] if bq else None

def real_odds(d):
    if not d:
        return None
    o = {}
    for i, k in enumerate(["1", "X", "2"]):
        b = best(d.get("x"), i)
        if b: o[k] = b
    for i, k in enumerate(["1X", "12", "X2"]):
        b = best(d.get("dc"), i)
        if b: o[k] = b
    for i, k in enumerate(["gg", "ng"]):
        b = best(d.get("gg"), i)
        if b: o[k] = b
    for l in GOAL_LINES:
        L = (d.get("ou") or {}).get(l)
        for i, k in enumerate(["o" + l, "u" + l]):
            b = best(L, i)
            if b: o[k] = b
    for l in COR_LINES:
        L = (d.get("cor") or {}).get(l)
        for i, k in enumerate(["co" + l, "cu" + l]):
            b = best(L, i)
            if b: o[k] = b
    return o or None

def build():
    now = dt.datetime.now(dt.timezone.utc)
    app = jl(f"{ROOT}/data/app_data.json", {}) or {}
    names, lnames = {}, {}
    leagues = []
    bets = jl(f"{WD}/bets.json", {}) or {}
    full = jl(FULL, {}) or {}
    srcs = []
    for l in app.get("L") or []:
        if l.get("id") in TOP5:
            lnames[l["id"]] = l.get("n")
            for t in l.get("t") or []:
                names[t["id"]] = t.get("sn") or t.get("n")
            srcs.append((l["id"], bets))
    xi = jl(f"{WD}/lg/index.json", {}) or {}
    order = [x["id"] for x in xi.get("leagues") or []]
    packs = {}
    for lid in order:
        pk = lg_pack(lid)
        if not pk: continue
        packs[lid] = pk
        lnames[lid] = (pk.get("L") or {}).get("n") or str(lid)
        for t in (pk.get("L") or {}).get("t") or []:
            names[t["id"]] = t.get("sn") or t.get("n")
        srcs.append((lid, pk.get("B") or {}))
    outL = {}
    for lid, B in srcs:
        ms = []
        for mid, u in (B.get("U") or {}).items():
            if not u.get("t") or int(u.get("lid") or lid) != int(lid): continue
            t = pdate(u["t"])
            if t <= now or (t - now).days > HORIZON_DAYS: continue
            p = model_probs(u)
            if not p.get("1"): continue
            m = {"id": str(mid), "t": u["t"], "rd": u.get("rd"),
                 "h": names.get(u.get("h"), str(u.get("h"))), "a": names.get(u.get("a"), str(u.get("a"))), "p": p}
            if lid in REAL_LIDS:
                ro = real_odds(full.get(str(mid)))
                if ro: m["o"] = ro
            ms.append(m)
        ms.sort(key=lambda m: m["t"])
        bt = (B.get("BT") or {}).get("x") or {}
        outL[str(lid)] = {"n": lnames.get(lid, str(lid)), "real": lid in REAL_LIDS, "m": ms,
                          "bt": {"n": bt.get("n"), "ll": bt.get("ll"), "ll0": bt.get("ll0")} if bt else None}
    cal = jl(CAL, None)
    order_all = TOP5 + [l for l in order if l not in TOP5]
    out = {"agg": now.strftime("%Y-%m-%dT%H:%M:%SZ"), "ord": [str(l) for l in order_all if str(l) in outL],
           "L": outL, "cal": cal}
    txt = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    for kf in ("odds_api_key", "oddspapi_api_key"):
        kp = f"{ROOT}/secrets/{kf}"
        if os.path.exists(kp):
            k = open(kp).read().strip()
            if k and k in txt:
                raise SystemExit("rifiuto: una chiave comparirebbe in slipopt.js")
    open(OUT + ".new", "w").write("window.SLIPOPT=" + txt + ";")
    os.replace(OUT + ".new", OUT)
    n = sum(len(v["m"]) for v in outL.values())
    nr = sum(1 for v in outL.values() for m in v["m"] if m.get("o"))
    print(f"slipopt: {n} partite in programma in {sum(1 for v in outL.values() if v['m'])} competizioni, {nr} con quote italiane -> webapp/slipopt.js ({len(txt)//1024} KB)")

if __name__ == "__main__":
    if "--cal" in sys.argv:
        import slipopt_cal
        slipopt_cal.main()
    build()
