"""Sezione Scommesse: modello (Poisson log-lineare con fattori attacco/difesa stimati congiuntamente, decadimento
temporale, shrinkage, correzione Dixon-Coles), mercati derivati, quote pubbliche football-data.co.uk, backtest walk-forward.
Legge data/matches/*.json (FotMob) e webapp/data/matches.json; scrive webapp/data/bets.js/.json e aggiunge statistiche
"Scommesse" a data/app_data.json (TS). Le quote non vengono mai inventate: se mancano, solo quote eque del modello."""
import json, os, sys, math, csv, io, time, datetime as dt
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
import teams
ROOT = "/workspace/football-app"; WD = f"{ROOT}/webapp/data"; OD = f"{ROOT}/data/odds"; os.makedirs(OD, exist_ok=True)
APP = f"{ROOT}/data/app_data.json"
DIV = {55: "I1", 47: "E0", 87: "SP1", 54: "D1", 53: "F1"}
SEASON = "2627"
# parametri del modello (fissati a priori, non ottimizzati sul backtest)
HALF = 75.0      # emivita del peso temporale (giorni): forma recente pesa di più
K = 4.0          # shrinkage: partite "fittizie" alla media del campionato
KM = {"card": 10.0, "fo": 8.0, "cor": 6.0}  # più shrinkage per metriche rumorose/arbitro-dipendenti
WG = 0.25        # peso dei gol reali (non su rigore) rispetto agli npxG nella forza offensiva
RHO = -0.08      # correzione Dixon-Coles per i punteggi bassi
MAXG = 10
METRICS = ["npxg", "npg", "cor", "card", "sh", "sot", "fo", "xgsp"]

def now_utc(): return dt.datetime.now(dt.timezone.utc)
def pdate(u): return dt.datetime.fromisoformat(u.replace("Z", "+00:00"))

# ---------------- dati partite ----------------
def load_matches(F=None):
    F = F or json.load(open(f"{WD}/matches.json"))["F"]; out = {}
    for lid, rows in F.items():
        ms = []
        for r in rows:
            if r[7] != 1 or r[5] is None: continue
            mr = teams.match_rows(r[0]); s = mr[0] if mr else {}
            xg = s.get("xg"); np_ = s.get("npxg") or xg
            if not np_ or np_[0] is None: continue
            pen = (max(0, (xg[0] or 0) - (np_[0] or 0)), max(0, (xg[1] or 0) - (np_[1] or 0))) if xg else (0, 0)
            # gol non su rigore: dagli eventi FotMob (P = rigore)
            pg = [0, 0]
            try:
                j = json.load(open(f"{teams.MD}/{r[0]}.json"))
                for e in ((j.get("content") or {}).get("matchFacts") or {}).get("events", {}).get("events") or []:
                    if e.get("type") == "Goal" and not e.get("ownGoal") and ("pen" in str(e.get("suffix") or "").lower() or "penalty" in str(e.get("goalDescription") or "").lower()):
                        pg[0 if e.get("isHome") else 1] += 1
            except Exception: pass
            g = lambda k, i: (s.get(k) or (None, None))[i]
            m = {"id": r[0], "rd": r[1], "t": pdate(r[2]), "h": r[3], "a": r[4], "hg": r[5], "ag": r[6],
                 "v": {"npxg": (np_[0], np_[1]), "npg": (max(0, r[5] - pg[0]), max(0, r[6] - pg[1])), "pen": pen,
                       "cor": (g("cor", 0), g("cor", 1)), "card": tuple(None if g("yc", i) is None else g("yc", i) + (g("rc", i) or 0) for i in (0, 1)),
                       "sh": (g("sh", 0), g("sh", 1)), "sot": (g("sot", 0), g("sot", 1)), "fo": (g("fo", 0), g("fo", 1)), "xgsp": (g("xgsp", 0), g("xgsp", 1))}}
            ms.append(m)
        ms.sort(key=lambda m: m["t"]); out[int(lid)] = ms
    return out, F

# ---------------- stima congiunta attacco/difesa (MAP Poisson log-lineare, IPF) ----------------
def fit(ms, metric, at, tids, prior=None):
    """prior (opzionale) = {"att": {t: x}, "def": {t: x}, "bh": .., "ba": .., "k": partite fittizie}: shrinkage verso la forza a priori invece che verso 1."""
    K_ = KM.get(metric, K) if not prior else prior.get("k", 6.0)
    pa = (prior or {}).get("att", {}); pdf = (prior or {}).get("def", {})
    """E[v_casa] = base_h * att_casa * dif_ospite ; E[v_ospite] = base_a * att_ospite * dif_casa.
    Pesi w = 0.5^(giorni/HALF); prior Gamma (K partite alla media) -> shrinkage verso 1. Restituisce dict."""
    rows = [(m["h"], m["a"], m["v"][metric][0], m["v"][metric][1], 0.5 ** ((at - m["t"]).total_seconds() / 86400 / HALF))
            for m in ms if m["t"] < at and m["v"][metric][0] is not None and m["v"][metric][1] is not None]
    att = {t: 1.0 for t in tids}; dfn = {t: 1.0 for t in tids}; n = {t: 0 for t in tids}
    if len(rows) < 6 and not prior: return None
    if not rows: return None
    W = sum(r[4] for r in rows); bh = sum(r[2] * r[4] for r in rows) / W; ba = sum(r[3] * r[4] for r in rows) / W
    if prior and prior.get("bh"): bh, ba = (W * bh + 20 * prior["bh"]) / (W + 20), (W * ba + 20 * prior["ba"]) / (W + 20)
    mbar = (bh + ba) / 2
    for r in rows: n[r[0]] = n.get(r[0], 0) + 1; n[r[1]] = n.get(r[1], 0) + 1
    for _ in range(40):
        num = {t: K_ * mbar * pa.get(t, 1) for t in tids}; den = {t: K_ * mbar for t in tids}
        for h, a, vh, va, w in rows:
            num[h] += w * vh; den[h] += w * bh * dfn.get(a, 1); num[a] += w * va; den[a] += w * ba * dfn.get(h, 1)
        att = {t: num[t] / den[t] for t in tids}
        num = {t: K_ * mbar * pdf.get(t, 1) for t in tids}; den = {t: K_ * mbar for t in tids}
        for h, a, vh, va, w in rows:
            num[a] += w * vh; den[a] += w * bh * att.get(h, 1); num[h] += w * va; den[h] += w * ba * att.get(a, 1)
        dfn = {t: num[t] / den[t] for t in tids}
        if not prior:
            ga = math.exp(np.mean([math.log(x) for x in att.values()])); gd = math.exp(np.mean([math.log(x) for x in dfn.values()]))
            att = {t: x / ga for t, x in att.items()}; dfn = {t: x / gd for t, x in dfn.items()}
        if not prior:
            bh = sum(w * vh for h, a, vh, va, w in rows) / sum(w * att[h] * dfn[a] for h, a, vh, va, w in rows)
            ba = sum(w * va for h, a, vh, va, w in rows) / sum(w * att[a] * dfn[h] for h, a, vh, va, w in rows)
    # dispersione (binomiale negativa): var = mu + mu^2/r
    mu2 = []; res = []; mus = []
    for h, a, vh, va, w in rows:
        for mu, y in ((bh * att[h] * dfn[a], vh), (ba * att[a] * dfn[h], va)): mus.append(mu); mu2.append(mu * mu); res.append((y - mu) ** 2)
    ex = np.mean(res) - np.mean(mus); r = float(np.mean(mu2) / ex) if ex > 1e-6 else None
    return {"bh": bh, "ba": ba, "att": att, "def": dfn, "n": n, "r": r}

def lam(R, h, a):
    return R["bh"] * R["att"].get(h, 1) * R["def"].get(a, 1), R["ba"] * R["att"].get(a, 1) * R["def"].get(h, 1)

# ---------------- distribuzioni ----------------
def pois(l, n=MAXG + 1): return np.array([math.exp(-l + k * math.log(l) - math.lgamma(k + 1)) if l > 0 else (1.0 if k == 0 else 0.0) for k in range(n)])
def nbin(mu, r, n=40):
    if not r or r > 200: return pois(mu, n)
    p = r / (r + mu); return np.array([math.exp(math.lgamma(k + r) - math.lgamma(r) - math.lgamma(k + 1) + r * math.log(p) + k * math.log(1 - p)) for k in range(n)])
def score_matrix(lh, la, rho=RHO):
    M = np.outer(pois(lh), pois(la))
    M[0, 0] *= 1 - lh * la * rho; M[0, 1] *= 1 + lh * rho; M[1, 0] *= 1 + la * rho; M[1, 1] *= 1 - rho
    return M / M.sum()
def over(pmf, line): return float(pmf[int(math.floor(line)) + 1:].sum())
def conv(p, q): return np.convolve(p, q)[:len(p)]

def goals_lambdas(R, h, a, pen):
    l1 = lam(R["npxg"], h, a); l2 = lam(R["npg"], h, a) if R.get("npg") else l1
    return tuple((1 - WG) * x + WG * y + pen[i] for i, (x, y) in enumerate(zip(l1, l2)))

def markets(R, h, a, pen):
    lh, la = goals_lambdas(R, h, a, pen); M = score_matrix(lh, la); n = M.shape[0]
    I, J = np.indices(M.shape)
    p1, px, p2 = float(M[I > J].sum()), float(M[I == J].sum()), float(M[I < J].sum())
    tot = np.array([M[I + J == k].sum() for k in range(2 * n - 1)])
    ph, pa = M.sum(1), M.sum(0)
    cs = sorted(((float(M[i, j]), f"{i}-{j}") for i in range(7) for j in range(7)), reverse=True)[:10]
    o = {"lam": [round(lh, 3), round(la, 3)], "x": [round(p1, 4), round(px, 4), round(p2, 4)],
         "dc": [round(p1 + px, 4), round(p1 + p2, 4), round(px + p2, 4)],
         "ou": [[l, round(over(tot, l), 4)] for l in (0.5, 1.5, 2.5, 3.5, 4.5)],
         "gg": round(float(M[1:, 1:].sum()), 4),
         "tt": [[[l, round(over(ph, l), 4)] for l in (0.5, 1.5, 2.5)], [[l, round(over(pa, l), 4)] for l in (0.5, 1.5, 2.5)]],
         "cs": [[s, round(p, 4)] for p, s in cs], "mx": [[round(float(M[i, j]), 4) for j in range(6)] for i in range(6)],
         "cs_other": round(1 - float(M[:6, :6].sum()), 4)}
    def cnt(key, lines_t, lines_s):
        if not R.get(key): return None
        Rk = R[key]; mh, ma = lam(Rk, h, a); ph_, pa_ = nbin(mh, Rk["r"]), nbin(ma, Rk["r"]); pt = conv(ph_, pa_) if True else None
        pt = np.convolve(ph_, pa_)[:60]
        q = lambda pmf, qq: int(np.searchsorted(np.cumsum(pmf), qq))
        return {"e": [round(mh, 2), round(ma, 2)], "r": round(Rk["r"], 1) if Rk["r"] else None,
                "tot": [[l, round(over(pt, l), 4)] for l in lines_t], "h": [[l, round(over(ph_, l), 4)] for l in lines_s], "a": [[l, round(over(pa_, l), 4)] for l in lines_s],
                "rg": [q(pt, .1), q(pt, .9)]}
    o["cor"] = cnt("cor", (7.5, 8.5, 9.5, 10.5, 11.5, 12.5), (2.5, 3.5, 4.5, 5.5, 6.5))
    o["card"] = cnt("card", (2.5, 3.5, 4.5, 5.5, 6.5), (0.5, 1.5, 2.5, 3.5))
    o["sh"] = cnt("sh", (20.5, 22.5, 24.5, 26.5, 28.5), (8.5, 10.5, 12.5, 14.5, 16.5))
    o["sot"] = cnt("sot", (6.5, 7.5, 8.5, 9.5, 10.5), (2.5, 3.5, 4.5, 5.5, 6.5))
    o["fo"] = cnt("fo", (20.5, 22.5, 24.5, 26.5), (9.5, 11.5, 13.5))
    if R.get("xgsp"):
        sh, sa = lam(R["xgsp"], h, a)
        o["sp"] = {"xg": [round(sh, 3), round(sa, 3)], "p": [round(1 - math.exp(-sh), 4), round(1 - math.exp(-sa), 4), round(1 - math.exp(-(sh + sa)), 4)]}
    o["_M"] = M; o["_tot"] = tot
    return o

def ah_home(M, line):
    """Handicap asiatico (linea per la squadra di casa): restituisce funzione EV(quota) e quota equa."""
    I, J = np.indices(M.shape); d = I - J
    parts = [line] if abs(line * 4) % 2 == 0 else [line - 0.25, line + 0.25]
    def ev(o):
        e = 0
        for l in parts:
            x = d + l; e += (float(M[x > 0].sum()) * (o - 1) - float(M[x < 0].sum())) / len(parts)
        return e
    lo, hi = 1.01, 50
    for _ in range(60):
        mid = (lo + hi) / 2
        if ev(mid) > 0: hi = mid
        else: lo = mid
    return ev, round((lo + hi) / 2, 3)

# ---------------- quote pubbliche: football-data.co.uk ----------------
def fd_get(name, url, maxage):
    p = f"{OD}/{name}"
    if not os.path.exists(p) or time.time() - os.path.getmtime(p) > maxage:
        try:
            from curl_cffi import requests as cr
            r = cr.get(url, impersonate="chrome", timeout=40)
            if r.status_code == 200 and r.text.lstrip("\ufeff").startswith("Div"): open(p, "w").write(r.text.lstrip("\ufeff"))
            else: print("football-data", name, r.status_code)
        except Exception as e: print("football-data errore", name, e)
    if not os.path.exists(p): return []
    return list(csv.DictReader(io.StringIO(open(p, encoding="utf-8-sig", errors="replace").read())))
NEWF = {"BRA": ("Brazil", "Serie A"), "ARG": ("Argentina", "Liga Profesional"), "USA": ("USA", "MLS")}
def norm_new(rows, year=None):
    out = []
    for r in rows:
        if year and str(r.get("Season", "")).split("/")[0] != str(year): continue
        r = dict(r); r["HomeTeam"] = r.get("Home"); r["AwayTeam"] = r.get("Away"); r["FTHG"] = r.get("HG"); r["FTAG"] = r.get("AG"); out.append(r)
    return out
def season_rows(code):
    if not code: return []
    if code in NEWF:
        rows = fd_get(f"{code}_new.csv", f"https://www.football-data.co.uk/new/{code}.csv", 6 * 3600)
        yr = max((str(r.get("Season", "")).split("/")[0] for r in rows), default=None)
        return norm_new(rows, yr)
    return fd_get(f"{code}_{SEASON}.csv", f"https://www.football-data.co.uk/mmz4281/{SEASON}/{code}.csv", 6 * 3600)
def fixture_rows():
    fx = fd_get("fixtures.csv", "https://www.football-data.co.uk/fixtures.csv", 3 * 3600)
    nf = fd_get("new_league_fixtures.csv", "https://www.football-data.co.uk/new_league_fixtures.csv", 3 * 3600)
    inv = {v: k for k, v in NEWF.items()}
    for r in norm_new(nf):
        r["Div"] = inv.get((r.get("Country"), r.get("League"))); fx.append(r)
    return fx
def fnum(x):
    try: v = float(x); return v if v > 1 else None
    except Exception: return None
def fd_date(r):
    try: return dt.datetime.strptime(r["Date"], "%d/%m/%Y").date()
    except Exception:
        try: return dt.datetime.strptime(r["Date"], "%d/%m/%y").date()
        except Exception: return None

def name_map(rows, ms):
    """associa i nomi football-data agli id FotMob confrontando data (±1 giorno) e risultato."""
    votes = {}
    for r in rows:
        d = fd_date(r)
        try: hg, ag = int(r["FTHG"]), int(r["FTAG"])
        except Exception: continue
        c = [m for m in ms if m["hg"] == hg and m["ag"] == ag and abs((m["t"].date() - d).days) <= 1]
        if len(c) == 1:
            for nm, tid in ((r["HomeTeam"], c[0]["h"]), (r["AwayTeam"], c[0]["a"])): votes.setdefault(nm, {}).setdefault(tid, 0); votes[nm][tid] += 1
    return {nm: max(v, key=v.get) for nm, v in votes.items()}

def odds_of(r, closing=False):
    c = "C" if closing else ""
    g = lambda k: fnum(r.get(k))
    o = {}
    a1 = [g(f"Avg{c}H"), g(f"Avg{c}D"), g(f"Avg{c}A")]; m1 = [g(f"Max{c}H"), g(f"Max{c}D"), g(f"Max{c}A")]; b1 = [g(f"B365{c}H"), g(f"B365{c}D"), g(f"B365{c}A")]
    if all(a1): o["x"] = {"avg": a1, "max": m1 if all(m1) else None, "b365": b1 if all(b1) else None}
    a2 = [g(f"Avg{c}>2.5"), g(f"Avg{c}<2.5")]; m2 = [g(f"Max{c}>2.5"), g(f"Max{c}<2.5")]
    if all(a2): o["ou25"] = {"avg": a2, "max": m2 if all(m2) else None}
    try: ahl = float(r.get(f"AH{c}h"))
    except Exception: ahl = None
    a3 = [g(f"Avg{c}AHH"), g(f"Avg{c}AHA")]; m3 = [g(f"Max{c}AHH"), g(f"Max{c}AHA")]
    if ahl is not None and all(a3): o["ah"] = {"line": ahl, "avg": a3, "max": m3 if all(m3) else None}
    return o
def devig(q): s = sum(1 / x for x in q); return [round(1 / x / s, 4) for x in q], round(s - 1, 4)

# ---------------- backtest ----------------
def ll(p): return -math.log(max(p, 1e-9))
def brier(ps, k): return sum((p - (1 if i == k else 0)) ** 2 for i, p in enumerate(ps))

def run(DIV, F, TS, LN, PRIOR=None):
    """DIV = {id lega: codice football-data o None}; F = calendari; TS = statistiche squadra (vengono arricchite); PRIOR = forze a priori (UEFA)."""
    MS, F = load_matches(F); now = now_utc()
    DIV = {lid: c for lid, c in DIV.items() if MS.get(lid)}
    TIDS = {lid: sorted({x for r in F[str(lid)] for x in (r[3], r[4])}) for lid in DIV}
    cur = {lid: season_rows(DIV[lid]) for lid in DIV}
    fx = fixture_rows()
    NM = {lid: name_map(cur[lid], MS[lid]) for lid in DIV}
    def pen_avg(ms, at):
        v = [(m["v"]["pen"][0], m["v"]["pen"][1]) for m in ms if m["t"] < at]
        return (float(np.mean([x[0] for x in v])), float(np.mean([x[1] for x in v]))) if v else (0.08, 0.07)
    def fitall(ms, at, tids, lid=None):
        pr = (PRIOR or {}).get(lid) or {}
        R = {k: fit(ms, k, at, tids, pr.get(k)) for k in METRICS}
        return R if R["npxg"] else None
    out = {"agg": now.strftime("%Y-%m-%d %H:%M"), "par": {"half": HALF, "k": K, "wg": WG, "rho": RHO}, "L": {}, "U": {}, "BT": {}, "src": {}, "P": {}}
    # ---- backtest walk-forward
    BT = {"x": [], "ou": [], "gg": [], "cor": [], "card": [], "cal": [[0, 0, 0] for _ in range(10)]}
    for lid in DIV:
        ms = MS[lid]; fdx = {}
        for r in cur[lid]:
            h, a, d = NM[lid].get(r["HomeTeam"]), NM[lid].get(r["AwayTeam"]), fd_date(r)
            if h and a and d: fdx[(h, a)] = r
        cache = {}
        for m in ms:
            day = m["t"].date()
            if day not in cache: cache[day] = fitall(ms, dt.datetime.combine(day, dt.time(0), dt.timezone.utc), TIDS[lid], lid)
            R = cache[day]; prior = [x for x in ms if x["t"].date() < day]
            nh = sum(1 for x in prior if m["h"] in (x["h"], x["a"])); na = sum(1 for x in prior if m["a"] in (x["h"], x["a"]))
            if not R or nh < 3 or na < 3: continue
            o = markets(R, m["h"], m["a"], pen_avg(ms, m["t"]))
            k = 0 if m["hg"] > m["ag"] else 1 if m["hg"] == m["ag"] else 2
            # baseline ingenua: frequenze del campionato fino a quel giorno (+ prior 10 partite 45/27/28)
            cnt = [4.5, 2.7, 2.8]; o25 = [5.0, 5.0]; ggc = [5.0, 5.0]; c95 = [5, 5]; k45 = [5, 5]; ctot = []; ktot = []
            for x in prior:
                cnt[0 if x["hg"] > x["ag"] else 1 if x["hg"] == x["ag"] else 2] += 1
                o25[0 if x["hg"] + x["ag"] > 2.5 else 1] += 1; ggc[0 if x["hg"] and x["ag"] else 1] += 1
                if x["v"]["cor"][0] is not None: c95[0 if sum(x["v"]["cor"]) > 9.5 else 1] += 1; ctot.append(sum(x["v"]["cor"]))
                if x["v"]["card"][0] is not None: k45[0 if sum(x["v"]["card"]) > 4.5 else 1] += 1; ktot.append(sum(x["v"]["card"]))
            nb = [c / sum(cnt) for c in cnt]
            mk = None; fr = fdx.get((m["h"], m["a"]))
            if fr:
                oo = odds_of(fr, True) or {}; oo2 = oo if "x" in oo else odds_of(fr, False)
                if "x" in oo2: mk = {"x": devig(oo2["x"]["avg"])[0]}
                if "ou25" in oo2: mk = mk or {}; mk["ou"] = devig(oo2["ou25"]["avg"])[0][0]
            BT["x"].append([lid, o["x"], nb, k, mk and mk.get("x")])
            out["P"][str(m["id"])] = [o["x"], dict(o["ou"])[2.5], o["gg"], o["lam"], o["cor"] and o["cor"]["e"], o["card"] and o["card"]["e"], o["cs"][:3], mk]
            y = 1 if m["hg"] + m["ag"] > 2.5 else 0
            BT["ou"].append([lid, dict(o["ou"])[2.5], o25[0] / sum(o25), y, mk and mk.get("ou")])
            BT["gg"].append([lid, o["gg"], ggc[0] / sum(ggc), 1 if m["hg"] and m["ag"] else 0, None])
            if o["cor"] and m["v"]["cor"][0] is not None:
                t = sum(m["v"]["cor"]); BT["cor"].append([lid, dict(o["cor"]["tot"])[9.5], c95[0] / sum(c95), 1 if t > 9.5 else 0, None, sum(o["cor"]["e"]), float(np.mean(ctot)) if ctot else 10, t])
            if o["card"] and m["v"]["card"][0] is not None:
                t = sum(m["v"]["card"]); BT["card"].append([lid, dict(o["card"]["tot"])[4.5], k45[0] / sum(k45), 1 if t > 4.5 else 0, None, sum(o["card"]["e"]), float(np.mean(ktot)) if ktot else 4.5, t])
            for i, p in enumerate(o["x"]):
                b = min(9, int(p * 10)); BT["cal"][b][0] += p; BT["cal"][b][1] += 1 if i == k else 0; BT["cal"][b][2] += 1
    def summ(rows, multi):
        if not rows: return None
        f = (lambda ps, k: ll(ps[k])) if multi else (lambda p, y: ll(p if y else 1 - p))
        g = (lambda ps, k: brier(ps, k)) if multi else (lambda p, y: (p - y) ** 2)
        s = {"n": len(rows), "ll": round(float(np.mean([f(r[1], r[3]) for r in rows])), 4), "ll0": round(float(np.mean([f(r[2], r[3]) for r in rows])), 4),
             "br": round(float(np.mean([g(r[1], r[3]) for r in rows])), 4), "br0": round(float(np.mean([g(r[2], r[3]) for r in rows])), 4)}
        mk = [r for r in rows if r[4] is not None]
        if mk: s.update({"nm": len(mk), "llm": round(float(np.mean([f(r[4], r[3]) for r in mk])), 4), "llmod": round(float(np.mean([f(r[1], r[3]) for r in mk])), 4),
                         "brm": round(float(np.mean([g(r[4], r[3]) for r in mk])), 4), "brmod": round(float(np.mean([g(r[1], r[3]) for r in mk])), 4)})
        if multi: s["acc"] = round(float(np.mean([1 if max(range(3), key=lambda i: r[1][i]) == r[3] else 0 for r in rows])), 4)
        return s
    bt = {"x": summ(BT["x"], True), "ou": summ(BT["ou"], False), "gg": summ(BT["gg"], False), "cor": summ(BT["cor"], False), "card": summ(BT["card"], False),
          "byL": {lid: summ([r for r in BT["x"] if r[0] == lid], True) for lid in DIV},
          "cal": [[round(c[0] / c[2], 3), round(c[1] / c[2], 3), c[2]] for c in BT["cal"] if c[2]]}
    for k in ("cor", "card"):
        if BT[k]: bt[k].update({"mae": round(float(np.mean([abs(r[5] - r[7]) for r in BT[k]])), 3), "mae0": round(float(np.mean([abs(r[6] - r[7]) for r in BT[k]])), 3)})
    out["BT"] = bt
    # ---- modello corrente + prossime partite
    fxrows = {}
    for r in fx:
        lid = next((l for l, d in DIV.items() if d == r.get("Div")), None)
        if lid: fxrows.setdefault(lid, []).append(r)
    nodds = 0; nmk = {"x": 0, "ou25": 0, "ah": 0}
    for lid in DIV:
        ms = MS[lid]; R = fitall(ms, now, TIDS[lid], lid); pen = pen_avg(ms, now)
        if not R: continue
        neut = lambda Rk, t: (round(math.sqrt(Rk["bh"] * Rk["ba"]) * Rk["att"][t], 3), round(math.sqrt(Rk["bh"] * Rk["ba"]) * Rk["def"][t], 3)) if Rk else (None, None)
        rat = []
        for t in TIDS[lid]:
            a_, d_ = neut(R["npxg"], t); ca, cd = neut(R.get("cor"), t); ka, kd = neut(R.get("card"), t); sa, sd = neut(R.get("sh"), t); fa, fd_ = neut(R.get("fo"), t); pa, pd_ = neut(R.get("xgsp"), t)
            rat.append([t, a_, d_, ca, cd, ka, kd, sa, sd, fa, fd_, pa, pd_, R["npxg"]["n"].get(t, 0)])
        out["L"][lid] = {"bh": round(R["npxg"]["bh"], 3), "ba": round(R["npxg"]["ba"], 3), "pen": [round(pen[0], 3), round(pen[1], 3)],
                         "r": {k: (round(R[k]["r"], 1) if R[k] and R[k]["r"] else None) for k in METRICS if R.get(k)}, "rat": rat, "n": len(ms)}
        up = [r for r in F[str(lid)] if r[7] == 0 and r[2] and now <= pdate(r[2]) <= now + dt.timedelta(days=10)]
        if not up:
            nx = [r for r in F[str(lid)] if r[7] == 0 and r[2] and pdate(r[2]) >= now]
            up = [r for r in nx if r[1] == nx[0][1]] if nx else []
        for r in up:
            o = markets(R, r[3], r[4], pen); M = o.pop("_M"); o.pop("_tot")
            o.update({"lid": lid, "rd": r[1], "t": r[2], "h": r[3], "a": r[4]})
            fr = next((x for x in fxrows.get(lid, []) if NM[lid].get(x["HomeTeam"]) == r[3] and NM[lid].get(x["AwayTeam"]) == r[4] and fd_date(x) and abs((fd_date(x) - pdate(r[2]).date()).days) <= 1), None)
            if fr:
                q = odds_of(fr)
                if q:
                    nodds += 1; od = {"src": "football-data.co.uk (fixtures.csv)"}
                    if "x" in q:
                        nmk["x"] += 1; imp, mg = devig(q["x"]["avg"]); best = q["x"]["max"] or q["x"]["avg"]
                        od["x"] = {"avg": q["x"]["avg"], "max": q["x"]["max"], "b365": q["x"]["b365"], "imp": imp, "mg": mg,
                                   "ev": [round(o["x"][i] * q["x"]["avg"][i] - 1, 4) for i in range(3)], "evmax": [round(o["x"][i] * best[i] - 1, 4) for i in range(3)]}
                    if "ou25" in q:
                        nmk["ou25"] += 1; p = dict(o["ou"])[2.5]; imp, mg = devig(q["ou25"]["avg"])
                        od["ou25"] = {"avg": q["ou25"]["avg"], "max": q["ou25"]["max"], "imp": imp, "mg": mg, "ev": [round(p * q["ou25"]["avg"][0] - 1, 4), round((1 - p) * q["ou25"]["avg"][1] - 1, 4)]}
                    if "ah" in q:
                        nmk["ah"] += 1; ev, fair = ah_home(M, q["ah"]["line"]); evA, fairA = ah_home(M.T, -q["ah"]["line"])
                        imp, mg = devig(q["ah"]["avg"])
                        od["ah"] = {"line": q["ah"]["line"], "avg": q["ah"]["avg"], "max": q["ah"]["max"], "fair": [fair, fairA], "imp": imp, "mg": mg,
                                    "ev": [round(ev(q["ah"]["avg"][0]), 4), round(evA(q["ah"]["avg"][1]), 4)]}
                    o["odds"] = od
            o["n"] = [R["npxg"]["n"].get(r[3], 0), R["npxg"]["n"].get(r[4], 0)]
            out["U"][str(r[0])] = o
    for lid in out["L"]: out["L"][lid]["nm"] = LN.get(lid, str(lid)); out["L"][lid]["div"] = DIV[lid]
    fxd = sorted({fd_date(r) for r in fx if fd_date(r)})
    out["src"] = {"odds": "https://www.football-data.co.uk/fixtures.csv", "hist": f"https://www.football-data.co.uk/mmz4281/{SEASON}/{{{','.join(c for c in DIV.values() if c)}}}.csv",
                  "fx_range": [str(fxd[0]), str(fxd[-1])] if fxd else None, "n_odds": nodds, "mk": nmk, "names": {lid: len(NM[lid]) for lid in DIV},
                  "stats": "FotMob (dettagli partita: npxG, corner, cartellini, tiri, falli, xG da palla inattiva)"}
    # ---- statistiche "Scommesse" per squadra (Grafici/Statistiche): % over, GG, corner/cartellini totali, forza modello
    for lid in DIV:
        rat = {x[0]: x for x in out["L"].get(lid, {}).get("rat", [])}
        for t in TIDS[lid]:
            mm = [m for m in MS[lid] if t in (m["h"], m["a"])]; T = TS.get(str(t))
            if not T or not mm: continue
            v = T["v"]; nmm = len(mm)
            v["b_o15"] = round(100 * sum(m["hg"] + m["ag"] > 1.5 for m in mm) / nmm, 1); v["b_o25"] = round(100 * sum(m["hg"] + m["ag"] > 2.5 for m in mm) / nmm, 1)
            v["b_o35"] = round(100 * sum(m["hg"] + m["ag"] > 3.5 for m in mm) / nmm, 1); v["b_gg"] = round(100 * sum(1 for m in mm if m["hg"] and m["ag"]) / nmm, 1)
            v["b_gtot"] = round(float(np.mean([m["hg"] + m["ag"] for m in mm])), 2)
            ct = [sum(m["v"]["cor"]) for m in mm if m["v"]["cor"][0] is not None]; kt = [sum(m["v"]["card"]) for m in mm if m["v"]["card"][0] is not None]
            kf = [m["v"]["card"][0 if m["h"] == t else 1] for m in mm if m["v"]["card"][0] is not None]; ka = [m["v"]["card"][1 if m["h"] == t else 0] for m in mm if m["v"]["card"][0] is not None]
            if ct: v["b_ctot"] = round(float(np.mean(ct)), 2); v["b_c95"] = round(float(100 * np.mean([x > 9.5 for x in ct])), 1)
            if kt: v["b_ktot"] = round(float(np.mean(kt)), 2); v["b_k45"] = round(float(100 * np.mean([x > 4.5 for x in kt])), 1); v["b_kf"] = round(float(np.mean(kf)), 2); v["b_ka"] = round(float(np.mean(ka)), 2)
            r = rat.get(t)
            if r:
                for i, k in ((1, "m_att"), (2, "m_def"), (3, "m_cor"), (4, "m_cora"), (5, "m_card"), (6, "m_carda")):
                    if r[i] is not None: v[k] = r[i]
                if r[1] and r[2]: v["m_net"] = round(r[1] - r[2], 3)
    return out, bt

GRP_B = None
def main():
    d = json.load(open(APP)); F = json.load(open(f"{WD}/matches.json"))["F"]
    LN = {L["id"]: L["n"] for L in d["L"]}
    out, bt = run(DIV, F, d.get("TS") or {}, LN)
    txt = json.dumps(out, separators=(",", ":"), ensure_ascii=False)
    open(f"{WD}/bets.json", "w").write(txt); open(f"{WD}/bets.js", "w").write("window.BETS=" + txt + ";")
    grp = ["Scommesse", [["b_gtot", "Gol totali a partita", "d2", "Gol fatti + subiti, media"], ["b_o15", "Partite Over 1,5 %", "p", None], ["b_o25", "Partite Over 2,5 %", "p", None], ["b_o35", "Partite Over 3,5 %", "p", None], ["b_gg", "Partite Goal (GG) %", "p", "Entrambe le squadre a segno"],
          ["b_ctot", "Corner totali a partita", "d2", "Corner propri + avversari"], ["b_c95", "Partite Over 9,5 corner %", "p", None], ["b_ktot", "Cartellini totali a partita", "d2", "Gialli + rossi di entrambe"], ["b_k45", "Partite Over 4,5 cartellini %", "p", None],
          ["b_kf", "Cartellini ricevuti a partita", "d2", None], ["b_ka", "Cartellini provocati a partita", "d2", "Cartellini agli avversari"],
          ["m_att", "Forza attacco (modello, npxG)", "d2", "npxG attesi contro una squadra media in campo neutro, corretti per la forza degli avversari e pesati sulla forma recente"], ["m_def", "Forza difesa (modello, npxG subiti)", "d2", "npxG concessi attesi contro una squadra media; più basso è meglio"],
          ["m_net", "Forza netta (modello)", "d2", "Attacco − difesa del modello"], ["m_cor", "Corner attesi a favore (modello)", "d2", None], ["m_cora", "Corner attesi contro (modello)", "d2", None], ["m_card", "Cartellini attesi (modello)", "d2", None]]]
    tg = [g for g in d["meta"]["tgroups"] if g[0] != "Scommesse"] + [grp]; d["meta"]["tgroups"] = tg
    txt = json.dumps(d, separators=(",", ":"), ensure_ascii=False)
    open(APP, "w").write(txt); open(f"{WD}/app_data.json", "w").write(txt); open(f"{WD}/app_data.js", "w").write("window.APP_DATA=" + txt + ";")
    print("scommesse: prossime", len(out["U"]), "con quote", out["src"]["n_odds"], out["src"]["mk"], "nomi", out["src"]["names"], "range fixtures", out["src"]["fx_range"])
    print("backtest 1X2", bt["x"]); print("O2.5", bt["ou"]); print("GG", bt["gg"]); print("corner", bt["cor"]); print("cartellini", bt["card"])

if __name__ == "__main__": main()
