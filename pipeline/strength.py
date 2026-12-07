"""Coefficienti di forza dei campionati (stime): 
1) giocatori trasferiti tra campionati (stesso giocatore, stagioni vicine, >= soglia minuti): variazione per-90 di ogni statistica,
   corretta per l'età (deriva comune per fascia d'età stimata anche sui giocatori rimasti nello stesso campionato), minimi quadrati pesati con ridge;
2) partite UEFA: fattori attacco/difesa di campionato (Poisson su npxG, con la forza relativa delle squadre nel proprio campionato come offset).
Uscita: dict con coefficienti per lega e per statistica, usato da proiezioni (app) e dalle forze a priori UEFA (scommesse)."""
import json, os, glob, math, sys, datetime
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
import build, leagues as LG
H = "/workspace/football-app/data/history"
# statistiche tradotte: chiave per-90 dell'app -> (numeratore grezzo, tipo) ; "r" = percentuale/voto (differenza relativa)
TK = {"npxg90": ("npxg", "c"), "xa90": ("xa", "c"), "g90": ("g", "c"), "a90": ("a", "c"), "sh90": ("sh", "c"), "sot90": ("sot", "c"), "kp90": ("kp", "c"), "bcc90": ("bcc", "c"),
      "tob90": ("tob", "c"), "dr90": ("dr", "c"), "pas90": ("pas", "c"), "lbr90": ("lbr", "c"), "cr90": ("cr", "c"), "tkint90": (("tk", "int"), "c"), "rec90": ("rec", "c"),
      "clr90": ("clr", "c"), "ae90": ("ae", "c"), "du90": ("du", "c"), "pasp": ("pasp", "r"), "dup": ("dup", "r"), "aep": ("aep", "r"), "rt": ("rt", "r")}
ATT = ["npxg90", "xa90", "sh90", "kp90", "tob90", "dr90"]
OFFK = set(ATT) | {"g90", "a90", "sot90", "bcc90"}
# chiavi derivate -> statistica tradotta usata
FAM = {"xg90": "npxg90", "npxgxa90": ("npxg90", "xa90"), "xgxa90": ("npxg90", "xa90"), "npg90": "g90", "ga90": ("g90", "a90"), "tk90": "tkint90", "int90": "tkint90",
       "padj90": "tkint90", "da90": "tkint90", "blk90": "clr90", "lb90": "pas90", "pwf90": "rec90", "sotp": None, "conv": None}
MINP, MINC = 900, 450
PRIOR_G = {"top5": 0.0, "eu": -0.2, "row": -0.2, "min": -0.25}

def per90(st, mn):
    o = {}
    for k, (src, kind) in TK.items():
        if kind == "r":
            v = st.get(src)
            if v is not None and v > 0: o[k] = float(v)
        else:
            v = sum(st.get(x) or 0 for x in src) if isinstance(src, tuple) else st.get(src)
            if v is not None and (not isinstance(src, tuple) or any(st.get(x) is not None for x in src)): o[k] = v / mn * 90
    return o

def syear(s):
    s = str(s); y = int(s[:4]); return y + (0.0 if "/" in s or "-" in s[4:] else 0.4)

def entries(top, packs):
    """per giocatore: [(anno, lega, minuti, per90 dict, anno di nascita)]"""
    E = {}
    born = {}
    def add(pid, yr, lid, mn, st):
        if not mn: return
        E.setdefault(pid, []).append((yr, lid, mn, per90(st, mn)))
    for f in glob.glob(f"{H}/*.json"):
        b = os.path.basename(f)[:-5].split("_")
        if len(b) != 3: continue
        try: pid, sn, tid = int(b[0]), b[1], int(b[2])
        except Exception: continue
        try: fs = json.load(open(f))
        except Exception: continue
        st = build.parse_stats(fs); mn = st.get("min")
        if mn and mn >= MINP: add(pid, syear(sn.replace("-", "/")), tid, mn, st)
    K = {k: i for i, k in enumerate(top["keys"])}
    cur = syear("2026/2027")
    def addcur(pid, p, lid, season):
        v = p.get("v") or []; g = lambda k: v[K[k]] if K.get(k) is not None and K[k] < len(v) else None
        mn = g("min")
        if not mn or mn < MINC: return
        st = {k: g(k) for k in ["npxg", "xa", "g", "a", "sh", "sot", "kp", "bcc", "tob", "dr", "pas", "lbr", "cr", "tk", "int", "rec", "clr", "ae", "du", "pasp", "dup", "aep", "rt"]}
        add(pid, syear(season), lid, mn, st)
        if p.get("b"): born[pid] = int(p["b"][:4])
    tl = {t["id"]: L["id"] for L in top["L"] for t in L["t"]}
    for pid, p in top["P"].items():
        if p.get("t") in tl: addcur(int(pid), p, tl[p["t"]], "2026/2027")
    for lid, pk in packs.items():
        if lid in LG.UEFA: continue
        for pid, p in pk["P"].items(): addcur(int(pid), p, lid, pk["L"]["season"])
    return E, born

def bucket(a):
    return 0 if a < 22 else 1 if a < 25 else 2 if a < 28 else 3 if a < 31 else 4

def fit_movers(E, born, keep):
    """per statistica: coefficienti di lega (log) + deriva per età; ridge verso il coefficiente complessivo (attacco)."""
    leagues = sorted(keep); li = {l: i for i, l in enumerate(leagues)}; nL = len(leagues)
    pairs = []   # (lA, lB, w, age bucket, {k: y})
    for pid, es in E.items():
        es = sorted(es, key=lambda e: (e[0], str(e[1])))
        for i in range(len(es)):
            for j in range(i + 1, len(es)):
                a, b = es[i], es[j]
                if not (0.3 <= b[0] - a[0] <= 2.1): continue
                if a[1] not in li or b[1] not in li: continue
                ag = (a[0] - born[pid]) if pid in born else 26
                ys = {}
                for k in TK:
                    va, vb = a[3].get(k), b[3].get(k)
                    if va is None or vb is None: continue
                    e = 0.05 if TK[k][1] == "c" else 0
                    if TK[k][1] == "r": ys[k] = math.log(vb / va) if va > 0 and vb > 0 else None
                    else: ys[k] = math.log((vb + e) / (va + e))
                ys = {k: y for k, y in ys.items() if y is not None and abs(y) < 2.5}
                w = 2 / (1 / a[2] + 1 / b[2]) / 1000
                pairs.append((li[a[1]], li[b[1]], w, bucket(ag), ys))
    top5 = [li[l] for l in LG.TOP5 if l in li]
    def solve(k, prior=None, lam=4.0):
        rows = [(p[0], p[1], p[2], p[3], p[4][k]) for p in pairs if k in p[4]]
        if len(rows) < 30: return None, 0, {}
        nP = nL + 5
        A = np.zeros((len(rows), nP)); y = np.zeros(len(rows)); W = np.zeros(len(rows))
        for r, (a, b, w, bk, yy) in enumerate(rows):
            if a != b: A[r, b] += 1; A[r, a] -= 1
            A[r, nL + bk] = 1; y[r] = yy; W[r] = w
        pr = np.zeros(nP)
        if prior is not None: pr[:nL] = prior
        Lm = np.zeros((nP, nP)); Lm[:nL, :nL] = np.eye(nL) * lam
        Aw = A * W[:, None]
        # vincolo: media Top 5 = 0 (riga pesante)
        cons = np.zeros(nP); cons[top5] = 1 / len(top5)
        M = A.T @ Aw + Lm + 1e4 * np.outer(cons, cons); rhs = Aw.T @ y + Lm @ pr
        x = np.linalg.solve(M, rhs)
        n_by = {}
        for a, b, *_ in rows:
            if a != b: n_by[a] = n_by.get(a, 0) + 1; n_by[b] = n_by.get(b, 0) + 1
        return x[:nL], len(rows), {leagues[i]: n for i, n in n_by.items()}
    # complessivo attacco: media dei log-rapporti delle statistiche offensive
    for p in pairs:
        att = [p[4][k] for k in ATT if k in p[4]]
        if len(att) >= 4: p[4]["_att"] = float(np.mean(att))
    TK["_att"] = (None, "c")
    c_all, n_all, nby = solve("_att", None, 2.0)
    del TK["_att"]
    out = {"leagues": leagues, "att": dict(zip(leagues, map(float, c_all))) if c_all is not None else {}, "n": nby, "k": {}, "npairs": len(pairs)}
    for k in TK:
        x, n, _ = solve(k, c_all if k in OFFK else np.zeros(nL), 6.0)
        if x is not None: out["k"][k] = dict(zip(leagues, map(float, x)))
    return out

def fit_uefa(packs, bets_by_lid, top):
    """fattori di campionato da partite UEFA: E[npxG casa] = mu_h * att_rel(casa) * dif_rel(ospite) * exp(a[L casa] + d[L ospite])."""
    import teams
    rel = {}   # id squadra FotMob -> (lega, att_rel, def_rel)
    for lid, L in bets_by_lid.items():
        rat = L.get("rat") or []
        if not rat: continue
        ga = math.exp(np.mean([math.log(r[1]) for r in rat if r[1]])); gd = math.exp(np.mean([math.log(r[2]) for r in rat if r[2]]))
        for r in rat:
            if r[1] and r[2]: rel[int(r[0])] = (lid, r[1] / ga, r[2] / gd)
    rows = []
    for ul in LG.UEFA:
        pk = packs.get(ul)
        if not pk: continue
        for r in pk["F"]:
            if r[7] != 1: continue
            mr = teams.match_rows(r[0])
            if not mr: continue
            np_ = mr[0].get("npxg") or mr[0].get("xg")
            if not np_ or np_[0] is None: continue
            h, a = r[3] - ul * LG.OFF, r[4] - ul * LG.OFF
            rows.append((rel.get(h, ("altre", 1, 1)), rel.get(a, ("altre", 1, 1)), np_[0], np_[1]))
    if len(rows) < 20: return None
    Ls = sorted({x[0][0] for x in rows} | {x[1][0] for x in rows}, key=str); li = {l: i for i, l in enumerate(Ls)}; n = len(Ls)
    # parametri: [mu_h, mu_a, a_0..a_n, d_0..d_n]
    th = np.zeros(2 + 2 * n); th[0] = math.log(np.mean([r[2] for r in rows])); th[1] = math.log(np.mean([r[3] for r in rows]))
    X = []; Y = []
    for hh, aa, yh, ya in rows:
        x = np.zeros(2 + 2 * n); x[0] = 1; x[2 + li[hh[0]]] = 1; x[2 + n + li[aa[0]]] = 1; X.append((x, math.log(hh[1] * aa[2]))); Y.append(yh)
        x = np.zeros(2 + 2 * n); x[1] = 1; x[2 + li[aa[0]]] = 1; x[2 + n + li[hh[0]]] = 1; X.append((x, math.log(aa[1] * hh[2]))); Y.append(ya)
    Xm = np.array([x for x, _ in X]); off = np.array([o for _, o in X]); Y = np.array(Y)
    pen = np.ones(2 + 2 * n) / 0.25 ** 2; pen[:2] = 0
    for _ in range(30):   # Newton (Poisson con ridge)
        mu = np.exp(Xm @ th + off)
        g = Xm.T @ (Y - mu) - pen * th; Hs = Xm.T @ (Xm * mu[:, None]) + np.diag(pen)
        th = th + np.linalg.solve(Hs, g)
    cnt = {}
    for hh, aa, *_ in rows: cnt[hh[0]] = cnt.get(hh[0], 0) + 1; cnt[aa[0]] = cnt.get(aa[0], 0) + 1
    a = {l: float(th[2 + i]) for l, i in li.items()}; d = {l: float(th[2 + n + i]) for l, i in li.items()}
    t5 = [l for l in LG.TOP5 if l in a]
    ma = np.mean([a[l] for l in t5]) if t5 else 0; md = np.mean([d[l] for l in t5]) if t5 else 0
    a = {l: v - ma for l, v in a.items()}; d = {l: v - md for l, v in d.items()}
    return {"a": a, "d": d, "n": cnt, "nmatch": len(rows), "mu": [float(th[0] + ma + md), float(th[1] + ma + md)], "rel": rel}

def combine(mov, ue, names, env=None):
    """tabella finale per lega: indice di forza (100 = media Top 5), traduzione per statistica.
    env = log(npxG medi a partita del campionato / media Top 5): la produzione dei trasferiti dipende sia dal livello sia dal "clima" offensivo del campionato."""
    out = {}; env = env or {}
    allL = set(mov["att"]) | set((ue or {}).get("a", {}))
    for l in allL:
        if l == "altre": continue
        cm = mov["att"].get(l); nm = mov["n"].get(l, 0)
        ua, ud = (ue or {}).get("a", {}).get(l), (ue or {}).get("d", {}).get(l); nu = (ue or {}).get("n", {}).get(l, 0)
        # forza netta del campionato (scala log npxG): UEFA a - d ; dai trasferiti: produzione offensiva
        parts = []
        e = env.get(l, 0.0)
        if cm is not None and nm: parts.append((-(cm - e), nm / (nm + 40)))   # se nel campionato si produce di più (cm>0) è più debole
        if ua is not None and nu: parts.append(((ua - ud) / 2, nu / (nu + 30)))
        if not parts: continue
        # prior di gruppo (log): evita che pochi trasferiti o poche partite UEFA diano valori estremi
        grp = "top5" if l in LG.TOP5 else LG.XL.get(l, (0, 0, "eu"))[2]
        parts.append((PRIOR_G.get(grp, -0.2), 0.6))
        s = sum(v * w for v, w in parts) / sum(w for _, w in parts)
        conf = min(1.0, sum(w for _, w in parts[:-1]))
        out[l] = {"n": names.get(l, str(l)), "s": round(s, 4), "idx": round(100 * math.exp(s), 1), "nm": nm, "nu": nu, "conf": round(conf, 2), "env": round(e, 4),
                  "mov": None if cm is None else round(cm, 4), "ua": None if ua is None else round(ua, 4), "ud": None if ud is None else round(ud, 4),
                  "k": {k: round((nm / (nm + 40)) * v[l] + (1 - nm / (nm + 40)) * (e - s if k in OFFK else 0.0), 4) for k, v in mov["k"].items() if l in v}}
        for k in TK:   # statistiche senza stima diretta per questo campionato
            if k not in out[l]["k"]: out[l]["k"][k] = round(e - s if k in OFFK else 0.0, 4)
    return out
