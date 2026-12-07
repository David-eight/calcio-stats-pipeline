"""Giocatori simili: vettori di stile per ruolo (percentili globali su tutte le leghe nazionali) -> webapp/data/sim.js.
Percentili calcolati tra i giocatori dello stesso ruolo con almeno minR minuti (Top 5 + leghe nazionali dei pacchetti;
coppe UEFA escluse per non duplicare). Azioni difensive aggiustate per il possesso della squadra: x * 50 / (100 - possesso)."""
import json, glob, os, bisect, datetime
W = os.path.join(os.path.dirname(__file__), "..", "webapp")
A = json.load(open(f"{W}/data/app_data.json"))
K = {k: i for i, k in enumerate(A["keys"])}; MINR = A["meta"]["minR"]
UEFA = {42, 73, 10216}
ROLES = {
 "A": ["npxg90", "sh90", "npxgsh", "xa90", "kp90", "dr90", "tob90", "pas90", "pasp", "du90", "aep", "padj90"],
 "C": ["npxg90", "sh90", "xa90", "kp90", "lbr90", "pas90", "pasp", "lb90", "cr90", "dr90", "padj90", "rec90", "dup"],
 "D": ["padj90", "rec90", "clr90", "blk90", "aep", "dup", "pas90", "pasp", "lb90", "lbr90", "cr90", "dr90", "xa90"],
 "P": ["svp", "xgaimp", "sv90", "gc90", "swp90", "hc90", "pas90", "pasp", "lb90", "lbp"],
}
PADJ = {"rec90", "clr90", "blk90"}  # padj90 è già aggiustato in build.py
def age(b):
    if not b: return None
    d = datetime.date.fromisoformat(b[:10]); n = datetime.date.today()
    return n.year - d.year - ((n.month, n.day) < (d.month, d.day))
def mvm(s):
    if s is None or s == "": return None
    if isinstance(s, (int, float)): return round(s / 1e6, 2)
    import re; m = re.search(r"([0-9.]+)\s*([mk])?", str(s).replace(",", "."), re.I)
    if not m: return None
    v = float(m.group(1)); u = (m.group(2) or "").lower()
    return round(v / 1000 if u == "k" else v if u == "m" else v / 1e6, 2)
leagues = [(l["id"], l["n"], l["t"], A["P"]) for l in A["L"]]
for f in sorted(glob.glob(f"{W}/data/lg/*.js")):
    b = os.path.basename(f)[:-3]
    if not b.isdigit() or int(b) in UEFA: continue
    s = open(f).read(); d = json.loads(s[s.index(",") + 1:s.rindex(")")])
    leagues.append((d["L"]["id"], d["L"]["n"], d["L"]["t"], d["P"]))
rows = {}
for lid, ln, teams, P in leagues:
    for t in teams:
        poss = t.get("poss"); fac = 50 / (100 - poss) if poss else None
        for pid in t["p"]:
            p = P.get(str(pid))
            if not p or not p.get("v") or p.get("g") not in ROLES: continue
            v = p["v"]; mn = v[K["min"]] or 0
            if mn < MINR: continue
            if str(pid) in rows and rows[str(pid)]["min"] >= mn: continue
            x = []
            for k in ROLES[p["g"]]:
                y = v[K[k]] if K[k] < len(v) else None
                if y is not None and k in PADJ:
                    y = y * fac if fac else None
                x.append(y)
            rows[str(pid)] = dict(g=p["g"], min=mn, x=x, lid=lid, n=p["n"], tn=t.get("sn") or t["n"], tid=t["id"],
                                  a=age(p.get("b")) if p.get("b") else p.get("ag"), mv=mvm(p.get("mv")))
out = {}
for g, ks in ROLES.items():
    ids = [i for i, r in rows.items() if r["g"] == g]
    for j in range(len(ks)):
        vals = sorted(rows[i]["x"][j] for i in ids if rows[i]["x"][j] is not None)
        n = len(vals)
        for i in ids:
            y = rows[i]["x"][j]
            if y is None: rows[i].setdefault("q", [None] * len(ks))[j] = None; continue
            lo = bisect.bisect_left(vals, y); hi = bisect.bisect_right(vals, y)
            rows[i].setdefault("q", [None] * len(ks))[j] = round(100 * ((lo + hi) / 2) / n) if n > 1 else 50
for i, r in rows.items():
    out[i] = [r["g"], r["lid"], r["n"], r["tn"], r["tid"], r["a"], r["mv"], r["min"], [(-1 if q is None else q) for q in r["q"]]]
cnt = {g: sum(1 for r in rows.values() if r["g"] == g) for g in ROLES}
L = {lid: ln for lid, ln, _, _ in leagues}
res = {"agg": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"), "minR": MINR, "roles": ROLES, "L": L, "n": cnt, "P": out}
s = json.dumps(res, ensure_ascii=False, separators=(",", ":"))
open(f"{W}/data/sim.js", "w").write("window.SIMV=" + s + ";")
print(f"SIM_OK {len(out)} giocatori, {len(L)} leghe, per ruolo {cnt}, {len(s)//1024} KB")
