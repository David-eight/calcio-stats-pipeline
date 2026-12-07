"""Impatto e valore (stime proprie): WAR calcistico, on/off xG, finalizzazione shrunk, partecipazione offensiva,
sicurezza col pallone, costanza, curva d'età per ruolo, valore per milione / quotazione (Serie A).
Aggiunge chiavi in coda al vettore giocatore (Top 5: data/app_data.json; altre competizioni: webapp/data/lg/<id>.js)."""
import json, os, sys, math, glob, re, datetime
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
import leagues as LG
ROOT = "/workspace/football-app"; APP = f"{ROOT}/data/app_data.json"; WD = f"{ROOT}/webapp/data"; MD = f"{ROOT}/data/matches"; MC = f"{ROOT}/data/mcache"
os.makedirs(MC, exist_ok=True)
NEWK = ["war", "war90", "gar", "gav", "goff", "gdef", "onoff", "on90", "finsk", "oshare", "pasoe", "to100", "cons", "agerel", "vpm", "warq", "fmq"]
# pesi in gol per azione (stime proprie, fissate a priori)
W = {"lbr": 0.012, "dr": 0.02, "turn": -0.02, "tkint": 0.025, "rec": 0.006, "ae": 0.008, "blk": 0.03, "clr": 0.004, "err": -0.6}
TEAMF = {"P": 0.16, "D": 0.12, "C": 0.08, "A": 0.04}; K_GK = 40
REPL_PCT = 20; K_FIN = 80; K_ONOFF = 450; B0 = 1 / 3; LAM_B = 30.0

def num(x):
    return None if x is None else float(x)

# ---------------- dati partita (cache compatta) ----------------
def mrec(mid):
    f = f"{MC}/{mid}.json"
    if os.path.exists(f):
        try: return json.load(open(f))
        except Exception: pass
    try: j = json.load(open(f"{MD}/{mid}.json"))
    except Exception: return None
    c = j.get("content") or {}; lu = c.get("lineup") or {}
    if not lu.get("homeTeam"): return None
    out = {"h": lu["homeTeam"].get("id"), "a": lu["awayTeam"].get("id"), "p": {}, "s": []}
    reds = {}
    for e in ((c.get("matchFacts") or {}).get("events") or {}).get("events") or []:
        if e.get("type") == "Card" and e.get("card") in ("Red", "YellowRed") and (e.get("player") or {}).get("id"): reds[e["player"]["id"]] = e.get("time") or 90
    for side in ("homeTeam", "awayTeam"):
        T = lu[side]; tid = T.get("id")
        for grp, start in (("starters", True), ("subs", False)):
            for x in T.get(grp) or []:
                ev = ((x.get("performance") or {}).get("substitutionEvents")) or []
                on = 0 if start else None; off = 90
                for s in ev:
                    if s.get("type") == "subIn": on = min(90, s.get("time") or 0)
                    if s.get("type") == "subOut": off = min(90, s.get("time") or 90)
                if on is None: continue
                if x["id"] in reds: off = min(off, reds[x["id"]])
                out["p"][str(x["id"])] = [tid, on, max(on, off)]
    for pid, ps in (c.get("playerStats") or {}).items():
        try:
            top = ps["stats"][0]["stats"]; rt = ((top.get("FotMob rating") or {}).get("stat") or {}).get("value"); mn = ((top.get("Minutes played") or {}).get("stat") or {}).get("value")
            if pid in out["p"]: out["p"][pid] += [rt, mn]
        except Exception: pass
    for s in (c.get("shotmap") or {}).get("shots") or []:
        if s.get("situation") == "Penalty" or s.get("isOwnGoal"): continue
        out["s"].append([s.get("teamId"), min(90, s.get("min") or 0), round(s.get("expectedGoals") or 0, 4)])
    json.dump(out, open(f, "w"), separators=(",", ":"))
    return out

def onoff_and_ratings(F_rows, off=0):
    """per giocatore: [min_on, xgf_on, xga_on, min_off, xgf_off, xga_off, ratings[]]"""
    R = {}
    for r in F_rows:
        if r[7] != 1: continue
        m = mrec(r[0])
        if not m: continue
        tot = {}
        for tid, mi, xg in m["s"]: tot[tid] = tot.get(tid, 0) + xg
        for pid, x in m["p"].items():
            tid, a, b = x[0], x[1], x[2]
            opp = m["a"] if tid == m["h"] else m["h"]
            xf = sum(xg for t, mi, xg in m["s"] if t == tid and a <= mi < b + (1 if b >= 90 else 0))
            xa = sum(xg for t, mi, xg in m["s"] if t == opp and a <= mi < b + (1 if b >= 90 else 0))
            k = int(pid) + off
            e = R.setdefault(k, [0, 0, 0, 0, 0, 0, []])
            e[0] += b - a; e[1] += xf; e[2] += xa; e[3] += 90 - (b - a); e[4] += tot.get(tid, 0) - xf; e[5] += tot.get(opp, 0) - xa
            if len(x) >= 5 and x[3] is not None and (x[4] or 0) >= 30: e[6].append(x[3])
        # chi non era convocato/entrato: minuti fuori = tutta la partita (serve per l'off della squadra)
    return R

def mv_eur(x):
    if x is None: return None
    if isinstance(x, (int, float)): return float(x) if x > 0 else None
    m = re.match(r"€\s*([\d.,]+)\s*([mMkK]?)", str(x).strip())
    if not m: return None
    v = float(m.group(1).replace(",", ".")); u = m.group(2).lower()
    return v * (1e6 if u == "m" else 1e3 if u == "k" else 1)

def pct(a, q): return float(np.percentile(a, q)) if len(a) else None

def league_impact(L, P, K, F_rows, off, minr, fa=None, curve=None):
    """calcola le nuove chiavi per i giocatori della lega L. Ritorna (valori per pid, meta lega)"""
    g = lambda p, k: (p["v"][K[k]] if p.get("v") and K.get(k) is not None and K[k] < len(p["v"]) else None)
    ids = [str(pid) for t in L["t"] for pid in t["p"] if str(pid) in P and P[str(pid)].get("v")]
    OR = onoff_and_ratings(F_rows, off)
    tm = sum(e[0] for e in OR.values()); tx = sum(e[2] for e in OR.values())
    lg_xga90 = tx / tm * 90 if tm else None
    base = {}
    for pid in ids:
        p = P[pid]; mn = g(p, "min") or 0
        if not mn: continue
        v = lambda k: g(p, k) or 0
        dra = v("dr") / (g(p, "drp") / 100) if g(p, "drp") else v("dr")
        turn = v("dis") + max(0, dra - v("dr"))
        tkint = (g(p, "padj90") * mn / 90) if g(p, "padj90") is not None else v("tk") + v("int")
        goff = v("npxg") + v("xa") + W["lbr"] * v("lbr") + W["dr"] * v("dr") + W["turn"] * turn
        gdef = W["tkint"] * tkint + W["rec"] * v("rec") + W["ae"] * v("ae") + W["blk"] * v("blk") + W["clr"] * v("clr") + W["err"] * v("err")
        if p.get("g") == "P":
            sotf = v("sv") + v("gc")   # tiri in porta affrontati (circa)
            gdef += v("gp") * sotf / (sotf + K_GK) if sotf else 0
        # componente difensiva di squadra: npxG concessi in meno della media del campionato mentre è in campo, quota per ruolo
        e = OR.get(int(pid)); gteam = 0.0
        if e and e[0] > 0 and lg_xga90 is not None: gteam = TEAMF.get(p.get("g") or "C", 0.08) * (lg_xga90 - e[2] / e[0] * 90) * e[0] / 90
        gdef += gteam
        gav = goff + gdef
        base[pid] = {"mn": mn, "goff": goff, "gdef": gdef, "gav": gav, "g90": gav / mn * 90, "turn": turn}
    # livello di rimpiazzo: 20° percentile per ruolo (giocatori con minuti sufficienti)
    repl = {}
    for role in "PDCA":
        a = [b["g90"] for pid, b in base.items() if P[pid].get("g") == role and b["mn"] >= minr]
        if len(a) < 8: a = [b["g90"] for pid, b in base.items() if b["mn"] >= minr]
        repl[role] = pct(a, REPL_PCT) if a else 0.0
    # gol -> punti: pendenza squadra punti ~ differenza reti (ridge verso 1/3)
    tt = [(t.get("gf", 0) - t.get("ga", 0), t.get("pts", 0)) for t in L["t"] if t.get("pl")]
    if len(tt) >= 6:
        gd = np.array([x[0] for x in tt], float); pt = np.array([x[1] for x in tt], float)
        b = float(((gd - gd.mean()) * (pt - pt.mean())).sum() + LAM_B * B0) / float(((gd - gd.mean()) ** 2).sum() + LAM_B)
    else: b = B0
    # pass% attesa (OLS per lega: quota lanci lunghi, quota cross, ruolo)
    X = []; Y = []; keep = []
    for pid, bb in base.items():
        p = P[pid]; pasp = g(p, "pasp"); pas = g(p, "pas")
        if not pasp or not pas: continue
        att = pas / (pasp / 100)
        if att < 100: continue
        lba = (g(p, "lb") or 0) / (g(p, "lbp") / 100) if g(p, "lbp") else 0; cra = (g(p, "cr") or 0) / (g(p, "crp") / 100) if g(p, "crp") else 0
        X.append([1, lba / att, cra / att, p["g"] == "D", p["g"] == "C", p["g"] == "A"]); Y.append(pasp); keep.append(pid)
    pasoe = {}
    if len(X) >= 30:
        X = np.array(X, float); Y = np.array(Y, float); beta = np.linalg.lstsq(X, Y, rcond=None)[0]
        for pid, x, y in zip(keep, X, Y): pasoe[pid] = float(y - x @ beta)
    # costanza: deviazione standard dei voti (>=30'), shrinkage verso la mediana di ruolo
    sd0 = {}
    for role in "PDCA":
        a = [float(np.std(OR[int(pid) if not off else int(pid)][6], ddof=1)) for pid in base if P[pid].get("g") == role and int(pid) in OR and len(OR[int(pid)][6]) >= 5]
        sd0[role] = float(np.median(a)) if a else 0.8
    out = {}
    for pid, bb in base.items():
        p = P[pid]; mn = bb["mn"]; role = p.get("g") or "C"
        gar = (bb["g90"] - repl.get(role, 0)) * mn / 90; war = gar * b
        o = {"war": round(war, 2), "war90": round(war / mn * 90, 3), "gar": round(gar, 2), "gav": round(bb["gav"], 2), "goff": round(bb["goff"], 2), "gdef": round(bb["gdef"], 2)}
        e = OR.get(int(pid))
        if e and e[0] >= minr:
            on90 = (e[1] - e[2]) / e[0] * 90
            o["on90"] = round(on90, 2)
            if e[3] >= 90:
                h = e[0] * e[3] / (e[0] + e[3]); w = h / (h + K_ONOFF)
                o["onoff"] = round(w * (on90 - (e[4] - e[5]) / e[3] * 90), 2)
            if e[1] >= 1.0: o["oshare"] = round(((g(p, "npxg") or 0) + (g(p, "xa") or 0)) / e[1] * 100, 1)
        sh = g(p, "sh") or 0
        if sh and g(p, "npxg") is not None:
            npg = (g(p, "g") or 0) - (g(p, "pg") or 0)
            o["finsk"] = round((npg - g(p, "npxg")) * sh / (sh + K_FIN), 2)
        if pid in pasoe: o["pasoe"] = round(pasoe[pid], 1)
        to_ = g(p, "to")
        if to_ and to_ >= 200: o["to100"] = round(bb["turn"] / to_ * 100, 2)
        if e and len(e[6]) >= 5:
            n = len(e[6]); sd = float(np.std(e[6], ddof=1)); s0 = sd0.get(role, 0.8)
            sds = math.sqrt(((n - 1) * sd * sd + 4 * s0 * s0) / (n - 1 + 4)); o["cons"] = round(max(0, min(100, 100 - 40 * sds)), 0)
        mv = mv_eur(p.get("mv"))
        if mv and mn >= minr: o["vpm"] = round(war / (mv / 1e6), 3)
        if fa and pid in fa:
            f = fa[pid]
            if f.get("qa"): o["warq"] = round(war / f["qa"] * 10, 2)
            if f.get("fmq") is not None: o["fmq"] = f["fmq"]
        out[pid] = o
    # validazione: somma WAR per squadra vs punti
    tw = []
    for t in L["t"]:
        s = sum(out[str(pid)]["war"] for pid in t["p"] if str(pid) in out)
        tw.append((s, t.get("pts", 0), t.get("gf", 0) - t.get("ga", 0), t.get("xga"), t["id"]))
    xgd = {}
    for r in F_rows:
        if r[7] != 1: continue
        m = mrec(r[0])
        if not m: continue
        for t_, mi, xg in m["s"]:
            k = t_ + off; o_ = (m["a"] if t_ == m["h"] else m["h"]) + off
            xgd[k] = xgd.get(k, 0) + xg; xgd[o_] = xgd.get(o_, 0) - xg
    xx = [(xgd.get(x[4]), x[1]) for x in tw if xgd.get(x[4]) is not None]
    r_xgd = float(np.corrcoef([x[0] for x in xx], [x[1] for x in xx])[0, 1]) if len(xx) >= 6 else None
    r_pts = float(np.corrcoef([x[0] for x in tw], [x[1] for x in tw])[0, 1]) if len(tw) >= 6 else None
    r_gd = float(np.corrcoef([x[0] for x in tw], [x[2] for x in tw])[0, 1]) if len(tw) >= 6 else None
    meta = {"b": round(b, 4), "gpp": round(1 / b, 2) if b else None, "repl": {k: round(v, 4) for k, v in repl.items()}, "r_pts": None if r_pts is None else round(r_pts, 3), "r_gd": None if r_gd is None else round(r_gd, 3), "r_xgd": None if r_xgd is None else round(r_xgd, 3),
            "n": len(out), "nt": len(tw), "tw": [[round(x[0], 2), x[1], x[4]] for x in tw]}
    return out, meta

def age_of(p):
    if p.get("b"):
        try:
            d = datetime.date.fromisoformat(p["b"][:10]); n = datetime.date.today(); return n.year - d.year - ((n.month, n.day) < (d.month, d.day))
        except Exception: pass
    return p.get("ag")

def age_curve(P, K, OUT, minr=450):
    """WAR/90 medio per età e ruolo (Top 5), kernel gaussiano 1,5 anni, pesato per minuti"""
    pts = {r: [] for r in "PDCA"}
    for pid, o in OUT.items():
        p = P.get(pid)
        if not p: continue
        a = age_of(p); mn = p["v"][K["min"]] or 0
        if a is None or mn < minr: continue
        pts[p.get("g") or "C"].append((a, o["war90"], mn))
    cur = {}
    for r, a in pts.items():
        if len(a) < 20: continue
        A = np.array([x[0] for x in a], float); Y = np.array([x[1] for x in a], float); M = np.array([x[2] for x in a], float)
        row = []
        for age in range(17, 38):
            w = M * np.exp(-0.5 * ((A - age) / 1.5) ** 2); n = int(((A >= age - 0.5) & (A < age + 0.5)).sum())
            if w.sum() > 0: row.append([age, round(float((w * Y).sum() / w.sum()), 4), n])
        cur[r] = row
    return cur

def curve_at(cur, role, a):
    row = cur.get(role) or []
    for x in row:
        if x[0] == a: return x[1]
    return None

def strip(keys):
    return keys.index("war") if "war" in keys else len(keys)

def main():
    top = json.load(open(APP)); keys = top["keys"]; base = strip(keys)
    keys = keys[:base] + NEWK; top["keys"] = keys; K = {k: i for i, k in enumerate(keys)}
    for p in top["P"].values():
        if p.get("v"): p["v"] = p["v"][:base]
    F = json.load(open(f"{WD}/matches.json"))["F"]
    # fantacalcio: quotazione e fantamedia (Serie A)
    fa = {}
    try:
        FA = json.load(open(f"{WD}/fanta.json"))
        rows = [x for x in FA["PJ"].values() if x.get("fm") and x.get("qa") and x.get("fmv") and (x.get("pv") or 0) >= 5]
        if len(rows) >= 30:
            q = np.array([x["qa"] for x in rows], float); y = np.array([x["fmv"] for x in rows], float); A = np.vstack([np.ones_like(q), np.log(q)]).T
            beta = np.linalg.lstsq(A, y, rcond=None)[0]
        else: beta = None
        for x in FA["PJ"].values():
            if not x.get("fm"): continue
            d = {"qa": x.get("qa")}
            if beta is not None and x.get("qa") and x.get("fmv") and (x.get("pv") or 0) >= 5: d["fmq"] = round(x["fmv"] - (beta[0] + beta[1] * math.log(x["qa"])), 2)
            fa[str(x["fm"])] = d
    except Exception as e: print("fanta non disponibile", e)
    MET = {}; OUTALL = {}
    for L in top["L"]:
        out, meta = league_impact(L, top["P"], K, F.get(str(L["id"])) or [], 0, top["meta"]["minR"] if False else 450, fa if L["id"] == 55 else None)
        MET[L["id"]] = meta; OUTALL.update(out); print(L["n"], "giocatori", meta["n"], "gol/punto", meta["gpp"], "r(WAR squadra, punti)", meta["r_pts"], "r(GD)", meta["r_gd"], "benchmark r(npxGD squadra, punti)", meta["r_xgd"], flush=True)
    cur = age_curve(top["P"], K, OUTALL)
    for pid, o in OUTALL.items():
        p = top["P"][pid]; a = age_of(p); c = curve_at(cur, p.get("g") or "C", a) if a is not None else None
        if c is not None and (p["v"][K["min"]] or 0) >= 450: o["agerel"] = round(o["war90"] - c, 3)
    for pid, p in top["P"].items():
        if not p.get("v"): continue
        o = OUTALL.get(pid, {}); p["v"] = p["v"] + [o.get(k) for k in NEWK]
    # pooled: correlazione dopo standardizzazione per lega
    zs = []
    for lid, m in MET.items():
        a = np.array([x[0] for x in m["tw"]]); b = np.array([x[1] for x in m["tw"]], float)
        if len(a) > 3 and a.std() > 0 and b.std() > 0: zs += list(zip((a - a.mean()) / a.std(), (b - b.mean()) / b.std()))
    pooled = float(np.corrcoef([x[0] for x in zs], [x[1] for x in zs])[0, 1]) if zs else None
    grp = ["Impatto e valore", [["war", "WAR · punti sopra il rimpiazzo", "d2", "war90", "Stima propria: gol aggiunti rispetto a un giocatore di rimpiazzo (20° percentile del ruolo nel campionato) convertiti in punti con la pendenza punti/differenza reti del campionato"],
           ["gar", "Gol sopra il rimpiazzo", "d2", None, "Valore netto in gol meno il livello di rimpiazzo del ruolo, scalato sui minuti"],
           ["gav", "Gol aggiunti (lordo)", "d2", None, "Attacco + difesa (+ gol evitati per i portieri), prima del confronto con il rimpiazzo"],
           ["goff", "Valore offensivo (gol)", "d2", None, "npxG + xA + 0,012 × passaggi che rompono le linee + 0,02 × dribbling riusciti − 0,02 × palle perse (dribbling falliti + palla persa)"],
           ["gdef", "Valore difensivo (gol)", "d2", None, "0,025 × contrasti+intercetti corretti per possesso + 0,006 × recuperi + 0,008 × duelli aerei vinti + 0,03 × tiri respinti + 0,004 × spazzate − 0,6 × errori da gol; portieri: + gol evitati (vs xGOT)"],
           ["onoff", "On/off xG ± per 90 (shrunk)", "d2", None, "Differenza xG (fatti − subiti, senza rigori) della squadra per 90′ con il giocatore in campo meno senza; sostituzioni ed espulsioni dai minuti dei tiri; ridotta verso 0 quando i minuti fuori sono pochi"],
           ["on90", "xG ± squadra in campo per 90", "d2", None, "npxG fatti − subiti dalla squadra per 90′ mentre il giocatore è in campo"],
           ["finsk", "Finalizzazione (gol − npxG, shrunk)", "d2", None, "Gol non su rigore meno npxG, ridotto verso 0 con peso tiri/(tiri+80): la finalizzazione si stabilizza solo con molti tiri"],
           ["npxgsh", "npxG per tiro", "d2", None, "Qualità media delle occasioni"],
           ["oshare", "Partecipazione offensiva %", "p", None, "(npxG + xA) del giocatore / npxG della squadra mentre è in campo"],
           ["pasoe", "Precisione passaggi vs attesa (punti %)", "d1", None, "Precisione passaggi meno quella attesa per il suo mix (lanci lunghi, cross) e ruolo nel campionato"],
           ["to100", "Palle perse ogni 100 tocchi", "d2", None, "(Palla persa + dribbling falliti) / tocchi × 100; più basso = meglio"],
           ["cons", "Indice di costanza (0–100)", "i", None, "100 − 40 × deviazione standard dei voti FotMob nelle partite con almeno 30′ (ridotta verso la mediana del ruolo); servono 5 partite"],
           ["agerel", "WAR/90 rispetto alla curva d'età", "d3", None, "WAR per 90′ meno la media dei giocatori dello stesso ruolo e della stessa età (Top 5)"],
           ["vpm", "WAR per milione € (valore di mercato)", "d3", None, "WAR / valore di mercato FotMob in milioni di euro"],
           ["warq", "WAR per 10 crediti (Serie A)", "d2", None, "WAR / quotazione fantacalcio attuale × 10"],
           ["fmq", "Fantamedia vs quotazione (Serie A)", "d2", None, "Fantamedia meno quella attesa per la quotazione (regressione sui giocatori di Serie A con almeno 5 voti)"]]]
    top["meta"]["groups"] = [g for g in top["meta"]["groups"] if g[0] != "Impatto e valore"] + [grp]
    top["meta"]["imp"] = {"w": W, "repl_pct": REPL_PCT, "k_fin": K_FIN, "k_onoff": K_ONOFF, "lam_b": LAM_B, "L": {str(k): {kk: vv for kk, vv in v.items() if kk != "tw"} for k, v in MET.items()},
                          "tw": {str(k): v["tw"] for k, v in MET.items()}, "pooled": None if pooled is None else round(pooled, 3), "agec": cur,
                          "agg": datetime.datetime.now().strftime("%Y-%m-%d %H:%M")}
    print("correlazione complessiva (z per lega) WAR squadra vs punti:", top["meta"]["imp"]["pooled"])
    txt = json.dumps(top, separators=(",", ":"), ensure_ascii=False)
    open(APP, "w").write(txt); open(f"{WD}/app_data.json", "w").write(txt); open(f"{WD}/app_data.js", "w").write("window.APP_DATA=" + txt + ";")
    # competizioni aggiuntive
    XM = {}
    for f in sorted(glob.glob(f"{WD}/lg/*.js")):
        b = os.path.basename(f)[:-3]
        if not b.isdigit(): continue
        lid = int(b); raw = open(f).read(); pre = f"LGLOAD({lid},"
        pk = json.loads(raw[len(pre):-2])
        for p in pk["P"].values():
            if p.get("v"): p["v"] = p["v"][:base]
        off = lid * LG.OFF if lid in LG.UEFA else 0
        out, meta = league_impact(pk["L"], pk["P"], K, pk["F"], off, 180 if lid in LG.UEFA else 450)
        for pid, o in out.items():
            p = pk["P"][pid]; a = age_of(p); c = curve_at(cur, p.get("g") or "C", a) if a is not None else None
            if c is not None and (p["v"][K["min"]] or 0) >= 450: o["agerel"] = round(o["war90"] - c, 3)
        for pid, p in pk["P"].items():
            if p.get("v"): o = out.get(pid, {}); p["v"] = p["v"] + [o.get(k) for k in NEWK]
        pk["imp"] = {kk: vv for kk, vv in meta.items()}
        XM[lid] = {kk: vv for kk, vv in meta.items() if kk != "tw"}
        txt = json.dumps(pk, separators=(",", ":"), ensure_ascii=False)
        open(f + ".new", "w").write(pre + txt + ");"); os.replace(f + ".new", f)
        print(pk["L"]["n"], "giocatori", meta["n"], "gol/punto", meta["gpp"], "r(WAR squadra, punti)", meta["r_pts"], "bench npxGD", meta["r_xgd"], flush=True)
    try:
        ip = f"{WD}/lg/index.json"; idx = json.load(open(ip)); idx["imp"] = XM
        txt = json.dumps(idx, separators=(",", ":"), ensure_ascii=False); open(ip, "w").write(txt); open(f"{WD}/lg/index.js", "w").write("window.LG_INDEX=" + txt + ";")
    except Exception as e: print("indice", e)

if __name__ == "__main__": main()
