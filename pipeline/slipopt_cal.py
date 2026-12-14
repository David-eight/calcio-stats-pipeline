"""Calibrazione per «Ottimizza schedina». Solo lettura dei dati; non tocca pipeline/archive_*.

1) Modello in uso (betting.py, Poisson + Dixon-Coles su npxG/gol): backtest walk-forward gia' salvato
   in webapp/data/bets.json e webapp/data/lg/<id>.js (BT): log-loss e Brier contro la baseline delle frequenze.
2) Controllo sull'archivio 2025/26 (webapp/data/archive/2025-26/<lid>.json, solo risultati, niente xG):
   Poisson attacco/difesa con decadimento temporale (emivita 75 giorni) e shrinkage (4 partite alla media),
   Dixon-Coles rho -0.08, previsto giornata per giornata usando solo le partite precedenti (anche la fine 2026/27
   non serve: si parte dalla stagione d'archivio). Baseline: frequenze della stagione precedente fino a quel momento
   (media progressiva della lega). Si valutano le giornate dalla 6a in poi.
Scrive data/odds/slipopt_cal.json.
"""
import json, os, math, glob, datetime as dt
import numpy as np

ROOT = "/workspace/football-app"
WD = f"{ROOT}/webapp/data"
OUT = f"{ROOT}/data/odds/slipopt_cal.json"
HALF, K, RHO, MAXG = 75.0, 4.0, -0.08, 10

def jl(p):
    try: return json.load(open(p))
    except Exception: return None

def lg_pack(lid):
    p = f"{WD}/lg/{lid}.js"
    if not os.path.exists(p): return None
    s = open(p).read(); i = s.find(",")
    return json.loads(s[i + 1:].rstrip().rstrip(";").rstrip(")"))

def pois(l):
    return np.array([math.exp(-l + k * math.log(l) - math.lgamma(k + 1)) for k in range(MAXG + 1)])

def matrix(lh, la):
    M = np.outer(pois(lh), pois(la))
    M[0, 0] *= 1 - lh * la * RHO; M[0, 1] *= 1 + lh * RHO; M[1, 0] *= 1 + la * RHO; M[1, 1] *= 1 - RHO
    return M / M.sum()

def probs(lh, la):
    M = matrix(lh, la); I, J = np.indices(M.shape)
    x = [float(M[I > J].sum()), float(M[I == J].sum()), float(M[I < J].sum())]
    tot = np.array([M[I + J == k].sum() for k in range(2 * MAXG + 1)])
    ou = float(tot[3:].sum()); gg = float(M[1:, 1:].sum())
    return x, ou, gg

def fit(rows, at, tids):
    W = [(h, a, hg, ag, 0.5 ** ((at - t).total_seconds() / 86400 / HALF)) for t, h, a, hg, ag in rows if t < at]
    if len(W) < 6: return None
    sw = sum(w for *_, w in W)
    bh = sum(hg * w for _, _, hg, ag, w in W) / sw; ba = sum(ag * w for _, _, hg, ag, w in W) / sw
    mbar = (bh + ba) / 2
    att = {t: 1.0 for t in tids}; dfn = {t: 1.0 for t in tids}
    for _ in range(30):
        num = {t: K * mbar for t in tids}; den = dict(num)
        for h, a, hg, ag, w in W:
            num[h] = num.get(h, K * mbar) + w * hg; den[h] = den.get(h, K * mbar) + w * bh * dfn.get(a, 1)
            num[a] = num.get(a, K * mbar) + w * ag; den[a] = den.get(a, K * mbar) + w * ba * dfn.get(h, 1)
        att = {t: num[t] / den[t] for t in num}
        num = {t: K * mbar for t in tids}; den = dict(num)
        for h, a, hg, ag, w in W:
            num[a] = num.get(a, K * mbar) + w * hg; den[a] = den.get(a, K * mbar) + w * bh * att.get(h, 1)
            num[h] = num.get(h, K * mbar) + w * ag; den[h] = den.get(h, K * mbar) + w * ba * att.get(a, 1)
        dfn = {t: num[t] / den[t] for t in num}
    return bh, ba, att, dfn

def archive_check():
    res = {}
    for p in sorted(glob.glob(f"{WD}/archive/2025-26/*.json")):
        d = jl(p)
        if not d: continue
        lid = d.get("lid")
        rows = []
        for r in (d.get("matches") or {}).get("rows") or []:
            mid, rd, t, h, a, hg, ag, fin = r[:8]
            if not fin or hg is None or ag is None or not t: continue
            rows.append((dt.datetime.fromisoformat(t.replace("Z", "+00:00")), h, a, int(hg), int(ag), rd))
        rows.sort(key=lambda r: r[0])
        if len(rows) < 40: continue
        tids = sorted({r[1] for r in rows} | {r[2] for r in rows})
        acc = {k: [] for k in ("llx", "llx0", "brx", "brx0", "llou", "llou0", "brou", "brou0", "llgg", "llgg0", "brgg", "brgg0")}
        days = sorted({r[0].date() for r in rows})
        cache = {}
        for day in days:
            at = dt.datetime.combine(day, dt.time(0), dt.timezone.utc)
            prev = [r for r in rows if r[0] < at]
            todo = [r for r in rows if r[0].date() == day]
            # baseline: frequenze delle partite precedenti; valutiamo solo quando ce ne sono almeno 40
            if len(prev) < 40: continue
            f = fit([(r[0], r[1], r[2], r[3], r[4]) for r in prev], at, tids)
            if not f: continue
            bh, ba, att, dfn = f
            n = len(prev)
            fx = [sum(1 for r in prev if r[3] > r[4]) / n, sum(1 for r in prev if r[3] == r[4]) / n, sum(1 for r in prev if r[3] < r[4]) / n]
            fou = sum(1 for r in prev if r[3] + r[4] > 2.5) / n
            fgg = sum(1 for r in prev if r[3] > 0 and r[4] > 0) / n
            for _, h, a, hg, ag, rd in todo:
                lh = bh * att.get(h, 1) * dfn.get(a, 1); la = ba * att.get(a, 1) * dfn.get(h, 1)
                x, ou, gg = probs(lh, la)
                k = 0 if hg > ag else 1 if hg == ag else 2
                yo = 1 if hg + ag > 2.5 else 0; yg = 1 if hg > 0 and ag > 0 else 0
                L = lambda q: -math.log(max(q, 1e-9))
                acc["llx"].append(L(x[k])); acc["llx0"].append(L(fx[k]))
                acc["brx"].append(sum((x[i] - (1 if i == k else 0)) ** 2 for i in range(3))); acc["brx0"].append(sum((fx[i] - (1 if i == k else 0)) ** 2 for i in range(3)))
                po = ou if yo else 1 - ou; pb = fou if yo else 1 - fou
                acc["llou"].append(L(po)); acc["llou0"].append(L(pb)); acc["brou"].append((ou - yo) ** 2); acc["brou0"].append((fou - yo) ** 2)
                pg = gg if yg else 1 - gg; pbg = fgg if yg else 1 - fgg
                acc["llgg"].append(L(pg)); acc["llgg0"].append(L(pbg)); acc["brgg"].append((gg - yg) ** 2); acc["brgg0"].append((fgg - yg) ** 2)
        if acc["llx"]:
            res[str(lid)] = {"name": d.get("name"), "n": len(acc["llx"]), **{k: round(float(np.mean(v)), 4) for k, v in acc.items()}}
    return res

def model_bt():
    out = {}
    b = jl(f"{WD}/bets.json") or {}
    bt = b.get("BT") or {}
    for lid, v in (bt.get("x") or {}).get("byL", {}).items():
        out[str(lid)] = {"x": v}
    for lid in list(out):
        pass
    # per i top 5 il BT per mercato e' solo aggregato: salvo aggregato a parte
    top = {k: {kk: bt[k].get(kk) for kk in ("n", "ll", "ll0", "br", "br0")} for k in ("x", "ou", "gg") if bt.get(k)}
    for p in sorted(glob.glob(f"{WD}/lg/*.js")):
        lid = os.path.basename(p)[:-3]
        if not lid.isdigit(): continue
        pk = lg_pack(lid)
        B = (pk or {}).get("B") or {}
        bt2 = B.get("BT") or {}
        if bt2.get("x"):
            out[lid] = {k: {kk: bt2[k].get(kk) for kk in ("n", "ll", "ll0", "br", "br0")} for k in ("x", "ou", "gg") if bt2.get(k)}
    return out, top

def wavg(items, key, nk="n"):
    s = sum(v[key] * v[nk] for v in items if v.get(key) is not None and v.get(nk))
    n = sum(v[nk] for v in items if v.get(key) is not None and v.get(nk))
    return round(s / n, 4) if n else None

def main():
    per, top = model_bt()
    arc = archive_check()
    av = list(arc.values())
    cal = {
        "model": {
            "top5": top,
            "byL": per,
        },
        "archive": {
            "season": "2025/26",
            "byL": arc,
            "all": {k: wavg(av, k) for k in ("llx", "llx0", "brx", "brx0", "llou", "llou0", "brou", "brou0", "llgg", "llgg0", "brgg", "brgg0")},
            "n": sum(v["n"] for v in av),
        },
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(cal, open(OUT, "w"), ensure_ascii=False, indent=1)
    print(json.dumps({"top5": top, "archive_all": cal["archive"]["all"], "archive_n": cal["archive"]["n"]}, ensure_ascii=False))
    for lid, v in arc.items():
        print(lid, v["name"], v["n"], "1X2 ll", v["llx"], "vs", v["llx0"], "brier", v["brx"], "vs", v["brx0"], "| OU ll", v["llou"], "vs", v["llou0"], "| GG ll", v["llgg"], "vs", v["llgg0"])
    for lid, v in per.items():
        x = v.get("x", v) if "x" in v else v
        print("bt", lid, json.dumps(v)[:200])

if __name__ == "__main__":
    main()
