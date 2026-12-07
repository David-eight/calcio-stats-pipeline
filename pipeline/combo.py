"""Scommesse · mercati combinati e schedina: parametri e verifiche.
- quota di gol nel 1° tempo (walk-forward, per campionato con shrinkage) dai punteggi all'intervallo FotMob;
- verifica del modello a tempi (HT, HT/FT) e calibrazione di O/U 1,5 e 3,5, multigol, gol totali esatti, combo;
- dipendenza corner-gol (correlazione dei residui) per decidere se trattarli indipendenti.
Scrive webapp/data/combo.js/.json. Nessuna quota inventata: usa solo le probabilità pre-partita già salvate (BD.P)."""
import json, os, glob, math, sys, datetime as dt
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
import teams
ROOT = "/workspace/football-app"; WD = f"{ROOT}/webapp/data"; MD = f"{ROOT}/data/matches"
CACHE = f"{ROOT}/data/mcache/ht.json"
B = json.load(open(f"{WD}/bets.json")); RHO = B["par"].get("rho", -0.08); MAXG = 10
P = dict(B["P"]); F = {}; RL = {}
for lid, rows in json.load(open(f"{WD}/matches.json"))["F"].items(): F[int(lid)] = rows
for f in glob.glob(f"{WD}/lg/*.js"):
    if f.endswith("index.js"): continue
    s = open(f).read(); j = json.loads(s[s.index(",") + 1:s.rindex(")")]); lid = int(os.path.basename(f)[:-3])
    F[lid] = j["F"]; P.update((j.get("B") or {}).get("P") or {}); RL[lid] = ((j.get("B") or {}).get("L") or {})
for lid, L in B["L"].items(): RL[int(lid)] = {lid: L}
def cor_r(lid):
    for L in (RL.get(lid) or {}).values(): return (L.get("r") or {}).get("cor")
    return None
ht = json.load(open(CACHE)) if os.path.exists(CACHE) else {}
def ht_of(mid):
    k = str(mid)
    if k in ht: return ht[k]
    try: j = json.load(open(f"{MD}/{mid}.json"))
    except Exception: return None
    ev = ((j.get("content") or {}).get("matchFacts") or {}).get("events", {}).get("events") or []
    h = next((e for e in ev if e.get("type") == "Half" and (e.get("halfStrKey") == "halftime_short" or e.get("time") == 45)), None)
    cor = None
    try: cor = (teams.match_rows(mid) or [{}])[0].get("cor")
    except Exception: pass
    v = [h.get("homeScore"), h.get("awayScore")] if h and h.get("homeScore") is not None else None
    ht[k] = [v, list(cor) if cor and cor[0] is not None else None]; return ht[k]
def pois(l, n=MAXG + 1): return np.array([math.exp(-l + k * math.log(l) - math.lgamma(k + 1)) for k in range(n)])
def mat(lh, la):
    M = np.outer(pois(lh), pois(la)); M[0, 0] *= 1 - lh * la * RHO; M[0, 1] *= 1 + lh * RHO; M[1, 0] *= 1 + la * RHO; M[1, 1] *= 1 - RHO
    return M / M.sum()
BIN = [[math.comb(n, a) for a in range(n + 1)] for n in range(MAXG + 1)]
def htft(M, s):  # P(HT 1X2, FT 1X2) = Σ M[i,j]·Bin(a;i,s)·Bin(b;j,s)
    out = np.zeros((3, 3)); hx = np.zeros(3)
    for i in range(MAXG + 1):
        for j in range(MAXG + 1):
            m = M[i, j]
            if m < 1e-7: continue
            ft = 0 if i > j else 1 if i == j else 2
            for a in range(i + 1):
                pa = BIN[i][a] * s ** a * (1 - s) ** (i - a)
                for b in range(j + 1):
                    p = m * pa * BIN[j][b] * s ** b * (1 - s) ** (j - b); h_ = 0 if a > b else 1 if a == b else 2
                    out[h_, ft] += p
    return out
rows = []
for lid, fr in F.items():
    for r in fr:
        if r[7] != 1 or r[5] is None or str(r[0]) not in P: continue
        rows.append((r[2], lid, r))
rows.sort()
# ---- quota 1° tempo walk-forward: pooled (prior 0,45 × 200 gol) e per lega (shrinkage 300 gol verso il pooled)
gp = [0.45 * 200, 200.0]; gl = {}
recs = []
for t, lid, r in rows:
    h = ht_of(r[0]); hv = h and h[0]
    sp = gp[0] / gp[1]; g = gl.get(lid, [0, 0]); s = (g[0] + 300 * sp) / (g[1] + 300)
    recs.append((lid, r, s, hv, h and h[1]))
    if hv and hv[0] is not None and hv[0] <= r[5] and hv[1] <= r[6]:
        n1, n = hv[0] + hv[1], r[5] + r[6]; gp[0] += n1; gp[1] += n; g = gl.setdefault(lid, [0, 0]); g[0] += n1; g[1] += n
json.dump(ht, open(CACHE, "w"))
s_pool = gp[0] / gp[1]; S = {str(l): round((g[0] + 300 * s_pool) / (g[1] + 300), 4) for l, g in gl.items()}
# ---- eventi da verificare (probabilità dalla matrice del punteggio)
def ev_defs():
    d = {}
    d["ou15"] = ("Over 1,5", lambda I, J: I + J >= 2); d["ou35"] = ("Over 3,5", lambda I, J: I + J >= 4)
    for a, b in [(1, 2), (1, 3), (2, 3), (2, 4), (1, 4), (3, 5)]: d[f"mg{a}{b}"] = (f"Multigol {a}-{b}", lambda I, J, a=a, b=b: (I + J >= a) & (I + J <= b))
    for k in range(5): d[f"tg{k}"] = (f"Gol totali = {k}", lambda I, J, k=k: I + J == k)
    d["gg_o25"] = ("GG + Over 2,5", lambda I, J: (I > 0) & (J > 0) & (I + J >= 3))
    d["1_o15"] = ("1 + Over 1,5", lambda I, J: (I > J) & (I + J >= 2))
    d["x_u25"] = ("X + Under 2,5", lambda I, J: (I == J) & (I + J <= 2))
    d["1x_u25"] = ("1X + Under 2,5", lambda I, J: (I >= J) & (I + J <= 2))
    d["mgh13"] = ("Multigol casa 1-3", lambda I, J: (I >= 1) & (I <= 3)); d["mga12"] = ("Multigol ospite 1-2", lambda I, J: (J >= 1) & (J <= 2))
    d["csh"] = ("Casa porta inviolata", lambda I, J: J == 0); d["m2h"] = ("Casa vince con 2+ gol di scarto", lambda I, J: I - J >= 2)
    return d
D = ev_defs(); I, J = np.indices((MAXG + 1, MAXG + 1))
mask = {k: f(I, J) for k, (_, f) in D.items()}
acc = {k: [] for k in D}; base = {k: [5.0, 10.0] for k in D}  # baseline: frequenza pooled walk-forward (prior 50%)
hrows = []; crow = []
for lid, r, s, hv, cor in recs:
    p = P[str(r[0])]; lam = p[3]; M = mat(lam[0], lam[1]); hg, ag = r[5], r[6]
    for k in D:
        pm = float(M[mask[k]].sum()); y = int(bool(D[k][1](np.array(hg), np.array(ag)))); b0 = base[k][0] / base[k][1]
        acc[k].append((pm, b0, y)); base[k][0] += y; base[k][1] += 1
    if hv and hv[0] is not None and hv[0] <= hg and hv[1] <= ag:
        T = htft(M, s); hk = 0 if hv[0] > hv[1] else 1 if hv[0] == hv[1] else 2; fk = 0 if hg > ag else 1 if hg == ag else 2
        hrows.append((T, hk, fk, s, hv, hg, ag, lam))
    if cor and p[4]:
        crow.append((hg + ag, sum(lam), cor[0] + cor[1], sum(p[4]), p[1], lid))
def summ(a):
    if not a: return None
    pm = np.array([x[0] for x in a]); b0 = np.array([x[1] for x in a]); y = np.array([x[2] for x in a])
    ll = lambda q: float(np.mean(-(y * np.log(np.clip(q, 1e-9, 1)) + (1 - y) * np.log(np.clip(1 - q, 1e-9, 1)))))
    o = np.argsort(pm); bins = []
    for ch in np.array_split(o, 5): bins.append([round(float(pm[ch].mean()), 3), round(float(y[ch].mean()), 3), int(len(ch))])
    return {"n": int(len(a)), "p": round(float(pm.mean()), 4), "y": round(float(y.mean()), 4), "br": round(float(np.mean((pm - y) ** 2)), 4), "br0": round(float(np.mean((b0 - y) ** 2)), 4),
            "ll": round(ll(pm), 4), "ll0": round(ll(b0), 4), "cal": bins}
BT = {k: dict(summ(v), l=D[k][0]) for k, v in acc.items() if v}
# ---- verifica modello a tempi: HT 1X2 e HT/FT (9 esiti) vs frequenze walk-forward
def htsum():
    if len(hrows) < 50: return None
    cnt9 = np.ones(9) * 1.0; cnt3 = np.ones(3); ll9 = ll90 = ll3 = ll30 = 0; br3 = br30 = 0; pred9 = np.zeros(9); obs9 = np.zeros(9); s1 = []
    for T, hk, fk, s, hv, hg, ag, lam in hrows:
        p9 = T.flatten(); k9 = hk * 3 + fk; q9 = cnt9 / cnt9.sum(); p3 = T.sum(1); q3 = cnt3 / cnt3.sum()
        ll9 += -math.log(max(p9[k9], 1e-9)); ll90 += -math.log(q9[k9]); ll3 += -math.log(max(p3[hk], 1e-9)); ll30 += -math.log(q3[hk])
        e3 = np.eye(3)[hk]; br3 += float(((p3 - e3) ** 2).sum()); br30 += float(((q3 - e3) ** 2).sum())
        pred9 += p9; obs9[k9] += 1; cnt9[k9] += 1; cnt3[hk] += 1
        s1.append((s * sum(lam), hv[0] + hv[1]))
    n = len(hrows); lab = [f"{a}/{b}" for a in "1X2" for b in "1X2"]
    exp1 = float(np.mean([x[0] for x in s1])); obs1 = float(np.mean([x[1] for x in s1]))
    return {"n": n, "ll9": round(ll9 / n, 4), "ll90": round(ll90 / n, 4), "ll3": round(ll3 / n, 4), "ll30": round(ll30 / n, 4), "br3": round(br3 / n, 4), "br30": round(br30 / n, 4),
            "cal9": [[lab[i], round(float(pred9[i] / n), 4), round(float(obs9[i] / n), 4)] for i in range(9)], "g1e": round(exp1, 3), "g1o": round(obs1, 3)}
HT = htsum()
ok = bool(HT and HT["ll9"] < HT["ll90"] and HT["ll3"] < HT["ll30"] and max(abs(c[1] - c[2]) for c in HT["cal9"]) < 0.03)
# ---- corner vs gol
CR = None
if len(crow) > 100:
    a = np.array(crow, dtype=float); rg = a[:, 0] - a[:, 1]; rc = a[:, 2] - a[:, 3]
    r_raw = float(np.corrcoef(a[:, 0], a[:, 2])[0, 1]); r_res = float(np.corrcoef(rg, rc)[0, 1]); n = len(a)
    se = (1 - r_res ** 2) / math.sqrt(n - 1)
    # congiunta O2,5 & corner O9,5: empirica vs prodotto dei marginali del modello (corner: binomiale negativa con r del campionato)
    def nb_over(mu, r, line):
        if not r or r > 200: pmf = [math.exp(-mu + k * math.log(mu) - math.lgamma(k + 1)) for k in range(60)]
        else:
            q = r / (r + mu); pmf = [math.exp(math.lgamma(k + r) - math.lgamma(r) - math.lgamma(k + 1) + r * math.log(q) + k * math.log(1 - q)) for k in range(60)]
        return 1 - sum(pmf[:int(line) + 1])
    emp = float(np.mean((a[:, 0] > 2.5) & (a[:, 2] > 9.5))); mod = float(np.mean([x[4] * nb_over(x[3], cor_r(int(x[5])) or 12, 9.5) for x in crow]))
    mc = float(np.mean([nb_over(x[3], cor_r(int(x[5])) or 12, 9.5) for x in crow])); yc = float(np.mean(a[:, 2] > 9.5))
    mo = float(np.mean([x[4] for x in crow])); yo = float(np.mean(a[:, 0] > 2.5))
    CR = {"m_c95": round(mc, 4), "y_c95": round(yc, 4), "m_o25": round(mo, 4), "y_o25": round(yo, 4), "n": n, "r_raw": round(r_raw, 3), "r_res": round(r_res, 3), "se": round(se, 3), "joint_emp": round(emp, 4), "joint_ind": round(mod, 4),
          "dep": bool(abs(r_res) > 2 * se and abs(r_res) >= 0.05)}
out = {"agg": dt.datetime.now().strftime("%Y-%m-%d %H:%M"), "rho": RHO, "s_pool": round(s_pool, 4), "s": S, "ht_ok": ok, "ht": HT, "bt": BT, "cor": CR,
       "n": len(recs)}
json.dump(out, open(f"{WD}/combo.json", "w"), ensure_ascii=False, separators=(",", ":"))
open(f"{WD}/combo.js", "w").write("window.COMBO=" + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";")
print("combo:", len(recs), "partite · quota 1° tempo", round(s_pool, 3), "· HT/FT", "OK" if ok else "n.d.", json.dumps(HT and {k: HT[k] for k in ("n", "ll9", "ll90", "ll3", "ll30", "g1e", "g1o")}), "· corner", json.dumps(CR))
