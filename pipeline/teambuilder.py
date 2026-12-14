"""Costruisci rosa (NB-27, fase 1): per ogni giocatore della lista Fantacalcio.it
fantamedia attesa per partita a voto (FMA), presenze attese, rischio 0-100, fattore squadra.
Il valore per credito, le fasce e l'ottimizzatore si calcolano nell'app (dipendono da budget, partecipanti, rosa).

Metodo (dettagli in fondo a build()):
- voto base = media di ruolo + scarto del giocatore (ripulito dall'effetto squadra, ridotto verso un a priori dal
  voto FotMob) + effetto squadra (gol fatti/subiti attesi della squadra, pendenze stimate sui voti).
- bonus = 3 x npxG + 1 x xA attesi (quota del giocatore sugli npxG della squadra x npxG attesi della squadra),
  + rigori (gerarchia rigoristi x rigori a partita della squadra), - cartellini; portiere: - gol subiti attesi
  + porta inviolata.
- FMA = fantamedia reale ridotta verso la stima del modello (k partite fittizie, stimato con backtest).
Usa solo dati reali gia' scaricati: voti Fantacalcio.it, partite FotMob in cache, archivio stagione precedente."""
import json, os, glob, math, sys, datetime
sys.path.insert(0, os.path.dirname(__file__))

ROOT = "/workspace/football-app"; MD = f"{ROOT}/data/matches"; LID = 55
ARCH = f"{ROOT}/webapp/data/archive"
PEN_NET = 0.78 * 3 - 0.22 * 3          # valore atteso di un rigore calciato (gol +3 / errore -3)
SHARE = {1: 0.85, 2: 0.10, 3: 0.03}    # quota dei rigori di squadra per posizione nella gerarchia
K_FM_DEFAULT = 6

def mean(a, d=None):
    a = [x for x in a if x is not None]; return sum(a) / len(a) if a else d

def clamp(x, a, b): return max(a, min(b, x))

def corr(x, y):
    n = len(x)
    if n < 3: return None
    mx, my = sum(x) / n, sum(y) / n
    sx = math.sqrt(sum((a - mx) ** 2 for a in x)); sy = math.sqrt(sum((b - my) ** 2 for b in y))
    return sum((a - mx) * (b - my) for a, b in zip(x, y)) / (sx * sy) if sx and sy else None

def ols(X, y):
    """minimi quadrati piccoli (equazioni normali, eliminazione di Gauss)"""
    k = len(X[0]); A = [[0.0] * (k + 1) for _ in range(k)]
    for xi, yi in zip(X, y):
        for i in range(k):
            A[i][k] += xi[i] * yi
            for j in range(k): A[i][j] += xi[i] * xi[j]
    for i in range(k):
        p = max(range(i, k), key=lambda r: abs(A[r][i])); A[i], A[p] = A[p], A[i]
        if abs(A[i][i]) < 1e-12: return [0.0] * k
        for r in range(k):
            if r != i:
                f = A[r][i] / A[i][i]
                for c in range(i, k + 1): A[r][c] -= f * A[i][c]
    return [A[i][k] / A[i][i] for i in range(k)]

# ------------------------------------------------------------------ dati per partita (FotMob, cache)
def match_rows():
    """{pid: {round: [min, npxg, xa, shots, rating, teamId]}} solo Serie A"""
    out = {}
    for p in glob.glob(f"{MD}/*.json"):
        try: j = json.load(open(p))
        except Exception: continue
        g = j.get("general") or {}
        if g.get("leagueId") != LID and g.get("parentLeagueId") != LID: continue
        try: rnd = int(g.get("matchRound"))
        except Exception: continue
        for pid, pl in ((j.get("content") or {}).get("playerStats") or {}).items():
            vals = {}
            for sec in pl.get("stats") or []:
                for _, v in (sec.get("stats") or {}).items():
                    k = v.get("key")
                    if k and k not in vals: vals[k] = (v.get("stat") or {}).get("value")
            mins = vals.get("minutes_played") or 0
            if not mins: continue
            out.setdefault(str(pid), {})[rnd] = [mins, vals.get("expected_goals_non_penalty") or 0.0, vals.get("expected_assists") or 0.0,
                                                 vals.get("total_shots") or 0, vals.get("rating_title"), pl.get("teamId")]
    return out

# ------------------------------------------------------------------ stagione precedente (archivio, facoltativo)
SITE = "https://david-eight.github.io/calcio-stats-data/archive"
ARCH_CACHE = f"{ROOT}/data/archive_cache"

def _arch_dir():
    """cartella archivio locale; se manca (es. stato di GitHub Actions senza archivio) scarica dal sito pubblicato
    indice e file della stagione precedente in data/archive_cache (una volta, poi cache). Mai bloccante."""
    if os.path.exists(f"{ARCH}/index.json"): return ARCH
    try:
        import re as _re, urllib.request as U
        os.makedirs(ARCH_CACHE, exist_ok=True)
        ip = f"{ARCH_CACHE}/index.json"
        if not os.path.exists(ip) or os.path.getsize(ip) < 100:
            open(ip, "wb").write(U.urlopen(f"{SITE}/index.json", timeout=30).read())
        idx = json.load(open(ip))
        keys = sorted(s["key"] for s in idx.get("seasons", []) if _re.fullmatch(r"\d{4}-\d{2}", s["key"]))
        if not keys: return None
        key = keys[-1]; os.makedirs(f"{ARCH_CACHE}/{key}", exist_ok=True)
        for lid in (55, 47, 87, 54, 53, 57, 61, 40, 71, 48, 140, 146, 86):
            fp = f"{ARCH_CACHE}/{key}/{lid}.json"
            if os.path.exists(fp) and os.path.getsize(fp) > 1000: continue
            try: open(fp, "wb").write(U.urlopen(f"{SITE}/{key}/{lid}.json", timeout=30).read())
            except Exception: pass
        return ARCH_CACHE
    except Exception as e:
        print("teambuilder: archivio non disponibile", repr(e)[:120]); return None

def prev_season():
    """{pid: dict(min, mp, npxg, xa, sh, yc, rc, rt, share, xashare, shshare, w)} dalla stagione precedente; {tid: xg/partita} Serie A"""
    P, T55 = {}, {}
    A = _arch_dir()
    if not A: return P, T55, None
    try:
        idx = json.load(open(f"{A}/index.json"))
        import re as _re
        keys = [s["key"] for s in idx.get("seasons", []) if _re.fullmatch(r"\d{4}-\d{2}", s["key"])]
        if not keys: return P, T55, None
        key = sorted(keys)[-1]
    except Exception:
        return P, T55, None
    for f in glob.glob(f"{A}/{key}/*.json"):
        lid = int(os.path.basename(f)[:-5]) if os.path.basename(f)[:-5].isdigit() else None
        if lid in (42, 73, 10216) or lid is None: continue
        try: d = json.load(open(f))
        except Exception: continue
        tc = d["teams"]["cols"]; ti = {c: i for i, c in enumerate(tc)}
        txg = {}
        for r in d["teams"]["rows"]:
            pl = r[ti["pl"]] or 0; xg = r[ti["xg"]]; sh = r[ti["sh"]]
            if pl and xg: txg[r[ti["id"]]] = (xg / pl, (sh or 0) / pl)
            if lid == LID and pl and xg: T55[r[ti["id"]]] = dict(xg=xg / pl, xga=(r[ti["xga"]] or 0) / pl, ga=(r[ti["ga"]] or 0) / pl)
        pc = d["players"]["cols"]; pi = {c: i for i, c in enumerate(pc)}
        w = 1.0 if lid in (47, 87, 54, 53, 55) else 0.5
        for r in d["players"]["rows"]:
            mins = r[pi["min"]] or 0
            if mins < 90: continue
            t = txg.get(r[pi["t"]])
            if not t: continue
            npxg = r[pi["npxg"]]
            if npxg is None: npxg = r[pi["xg"]] or 0.0
            x = P.setdefault(str(r[pi["id"]]), dict(min=0, mp=0, npxg=0.0, xa=0.0, sh=0, yc=0, rc=0, rtm=0.0, rtw=0, tx=0.0, ts=0.0, w=0.0))
            x["min"] += mins; x["mp"] += r[pi["mp"]] or 0; x["npxg"] += npxg; x["xa"] += r[pi["xa"]] or 0.0; x["sh"] += r[pi["sh"]] or 0
            x["yc"] += r[pi["yc"]] or 0; x["rc"] += r[pi["rc"]] or 0
            if r[pi["rt"]]: x["rtm"] += r[pi["rt"]] * mins; x["rtw"] += mins
            x["tx"] += t[0] * mins; x["ts"] += t[1] * mins; x["w"] += w * mins
    for x in P.values():
        m = x["min"]; tx = x["tx"] / m; ts = x["ts"] / m
        x["share"] = (x["npxg"] / m * 90) / tx if tx else None
        x["xashare"] = (x["xa"] / m * 90) / tx if tx else None
        x["shshare"] = (x["sh"] / m * 90) / ts if ts else None
        x["rt"] = x["rtm"] / x["rtw"] if x["rtw"] else None
        x["w"] = x["w"] / m
    return P, T55, key

# ------------------------------------------------------------------ stima
def estimate(PJ, V, MR, TMv, cut, PREV, T55, now=None, kfm=K_FM_DEFAULT):
    """Stima con i dati delle giornate <= cut. PJ: righe fanta.json (fid -> riga); V: voti compatti; MR: match_rows();
    TMv: partite squadra (fanta.team_matches). now: stato attuale (infortuni) solo per la stima di produzione."""
    votes = [x for x in V if x[0] <= cut]
    # ---- squadre
    fid2pid = {fid: str(p["fm"]) for fid, p in PJ.items() if p.get("fm")}
    tnp, tsh = {}, {}
    for pid, rr in MR.items():
        for rnd, x in rr.items():
            if rnd > cut or x[5] is None: continue
            k = (x[5], rnd); tnp[k] = tnp.get(k, 0.0) + x[1]; tsh[k] = tsh.get(k, 0) + x[3]
    T = {}
    for tid, rows in TMv.items():
        rows = [r for r in rows if r[0] <= cut]
        if not rows: continue
        G = len(rows)
        np_ = [tnp.get((tid, r[0])) for r in rows]; np_ = [x for x in np_ if x is not None]
        sh_ = [tsh.get((tid, r[0])) for r in rows]; sh_ = [x for x in sh_ if x is not None]
        T[tid] = dict(G=G, np=mean(np_, None), sh=mean(sh_, None), ga=mean([r[6] for r in rows]), xga=mean([r[8] for r in rows]),
                      gf=mean([r[5] for r in rows]), cs=mean([1 if r[6] == 0 else 0 for r in rows]))
    lg = dict(np=mean([t["np"] for t in T.values()], 1.2), sh=mean([t["sh"] for t in T.values()], 12), ga=mean([t["ga"] for t in T.values()], 1.3),
              xga=mean([t["xga"] for t in T.values()], 1.3), gf=mean([t["gf"] for t in T.values()], 1.3))
    # rigori a favore/contro per squadra (dai voti)
    pen_for, pen_ag = {}, {}
    opp_of = {}
    for x in votes:
        tid, opp = x[16], x[17]
        if tid is None: continue
        pen_for.setdefault(tid, {}).setdefault(x[0], 0); pen_for[tid][x[0]] += x[9] + x[10]
        if x[11] and opp is not None: pen_ag.setdefault(opp, {}).setdefault(x[0], 0)
    lgpen = mean([v for d in pen_for.values() for v in d.values()], 0.12)
    prev_lg = mean([t["xg"] for t in T55.values()], None)
    for tid, t in T.items():
        G = t["G"]; kt = 6
        pv = T55.get(tid)
        pr_np = lg["np"] if not pv or not prev_lg else 0.4 * lg["np"] + 0.6 * pv["xg"] * lg["np"] / prev_lg
        pr_ga = lg["ga"] if not pv or not prev_lg else 0.4 * lg["ga"] + 0.6 * (0.7 * pv["xga"] + 0.3 * pv["ga"]) * lg["ga"] / prev_lg
        t["np_h"] = ((t["np"] or lg["np"]) * G + kt * pr_np) / (G + kt)
        t["sh_h"] = ((t["sh"] or lg["sh"]) * G + kt * lg["sh"]) / (G + kt)
        gam = 0.7 * t["xga"] + 0.3 * t["ga"]
        t["ga_h"] = (gam * G + kt * pr_ga) / (G + kt)
        pf = pen_for.get(tid, {}); t["pen_h"] = (sum(pf.values()) + 8 * lgpen) / (len(pf) + 8)
        t["gf_h"] = t["np_h"] + t["pen_h"] * 0.78
    lg["np_h"] = mean([t["np_h"] for t in T.values()]); lg["ga_h"] = mean([t["ga_h"] for t in T.values()]); lg["gf_h"] = mean([t["gf_h"] for t in T.values()])
    lgG = mean([x[18] for x in votes], 1.3)
    # ---- ruoli: voto ~ a + b_gf*(gf-lgG) + b_ga*(ga-lgG)
    RS = {}
    for r in "pdca":
        vv = [x for x in votes if PJ.get(str(x[1]), {}).get("r") == r and x[2] is not None]
        X = [[1.0, x[18] - lgG, x[19] - lgG] for x in vv]; y = [x[2] for x in vv]
        a, bgf, bga = ols(X, y) if len(vv) > 30 else (mean(y, 6.0), 0.0, 0.0)
        RS[r] = dict(a=a, bgf=bgf, bga=bga, fv=mean([x[3] for x in vv if x[3] is not None], 6.0), n=len(vv))
    # ---- giocatori: aggregati
    agg = {}
    for fid, p in PJ.items():
        pid = fid2pid.get(fid); rr = MR.get(pid, {}) if pid else {}
        rows = [x for rnd, x in rr.items() if rnd <= cut]
        mins = sum(x[0] for x in rows); apps = len(rows)
        starts = sum(1 for x in rows if x[0] >= 55)
        rt = mean([x[4] for x in rows if x[4]], None)
        agg[fid] = dict(min=mins, apps=apps, st=starts, np=sum(x[1] for x in rows), xa=sum(x[2] for x in rows), sh=sum(x[3] for x in rows), rt=rt,
                        mins_list={rnd: x[0] for rnd, x in rr.items() if rnd <= cut})
    # medie di ruolo (per 90 e quote di squadra)
    RM = {}
    for r in "pdca":
        ps = [(fid, a) for fid, a in agg.items() if PJ[fid].get("r") == r and a["min"] >= min(450, 60 * cut)]
        tm = sum(a["min"] for _, a in ps) or 1
        def tshare(key, tk):
            num = den = 0.0
            for fid, a in ps:
                t = T.get(PJ[fid].get("t"))
                if not t or not t.get(tk): continue
                num += a[key]; den += t[tk] * a["min"] / 90
            return num / den if den else 0.0
        RM[r] = dict(share=tshare("np", "np"), xashare=tshare("xa", "np"), shshare=tshare("sh", "sh"),
                     xgsh=(sum(a["np"] for _, a in ps) / max(1, sum(a["sh"] for _, a in ps))),
                     mapp=sum(a["min"] for _, a in ps) / max(1, sum(a["apps"] for _, a in ps)),
                     rt=mean([a["rt"] for _, a in ps if a["rt"]], 6.8),
                     yc=None)
    # cartellini per presenza a voto (dai voti)
    ycn, rcn, nvo, fvl, vres, rmap = {}, {}, {}, {}, {}, {}
    for x in votes:
        f = str(x[1]); ycn[f] = ycn.get(f, 0) + x[4]; rcn[f] = rcn.get(f, 0) + x[5]
        if x[2] is not None and x[3] is not None:
            nvo[f] = nvo.get(f, 0) + 1; fvl.setdefault(f, []).append(x[3])
            r = PJ.get(f, {}).get("r")
            if r: vres.setdefault(f, []).append(x[2] - RS[r]["bgf"] * (x[18] - lgG) - RS[r]["bga"] * (x[19] - lgG) - RS[r]["a"])
    for r in "pdca":
        fs = [f for f in nvo if PJ.get(f, {}).get("r") == r]
        RM[r]["yc"] = sum(ycn.get(f, 0) for f in fs) / max(1, sum(nvo[f] for f in fs))
        RM[r]["rc"] = sum(rcn.get(f, 0) for f in fs) / max(1, sum(nvo[f] for f in fs))
    # voto: pendenza scarto ~ rating FotMob (a priori dello scarto)
    cR = {}
    for r in "pdca":
        X, y = [], []
        for f, res in vres.items():
            if PJ[f].get("r") != r or len(res) < 3 or not agg[f]["rt"]: continue
            X.append([1.0, agg[f]["rt"] - RM[r]["rt"]]); y.append(sum(res) / len(res))
        cR[r] = ols(X, y)[1] if len(X) > 15 else 0.0
    # ---- stima per giocatore
    out = {}
    for fid, p in PJ.items():
        r = p.get("r") or "c"; tid = p.get("t"); t = T.get(tid)
        if not t: continue
        a = agg[fid]; pv = PREV.get(fid2pid.get(fid, ""), None)
        n = nvo.get(fid, 0); G = t["G"]
        # minuti per presenza
        m_app = (a["min"] + 4 * RM[r]["mapp"]) / (a["apps"] + 4)
        # quote del giocatore sulla squadra (npxG, xA, tiri), ridotte verso stagione precedente e media di ruolo
        on90 = a["min"] / 90
        pm = min(pv["min"], 2000) * 0.5 * pv["w"] if pv else 0
        def shr(obs_num, team_rate, prev_share, role_share, K):
            num = obs_num + (prev_share or 0) * team_rate * pm / 90 + role_share * team_rate * K / 90
            den = team_rate * (a["min"] + (pm if prev_share is not None else 0) + K) / 90
            return num / den if den else role_share
        s_np = shr(a["np"], t["np"] or lg["np"], pv and pv.get("share"), RM[r]["share"], 900)
        s_xa = shr(a["xa"], t["np"] or lg["np"], pv and pv.get("xashare"), RM[r]["xashare"], 900)
        s_sh = shr(a["sh"], t["sh"] or lg["sh"], pv and pv.get("shshare"), RM[r]["shshare"], 400)
        q_p = (a["np"] + 15 * RM[r]["xgsh"]) / (a["sh"] + 15)
        q_t = (t["np"] or lg["np"]) / max(1e-6, (t["sh"] or lg["sh"]))
        share = 0.6 * s_np + 0.4 * s_sh * q_p / q_t if q_t else s_np
        def model(np_team, gf_team, ga_team, pen_team):
            f90 = m_app / 90
            npxg_app = share * np_team * f90; xa_app = s_xa * np_team * f90
            # voto
            rp = cR[r] * ((a["rt"] or RM[r]["rt"]) - RM[r]["rt"]) if a["apps"] >= 2 else 0.0
            if pv and pv.get("rt") and a["apps"] < 2: rp = cR[r] * (pv["rt"] - RM[r]["rt"]) * 0.5
            res = vres.get(fid, []); kv = 6
            resid = (sum(res) + kv * rp) / (len(res) + kv)
            mv = RS[r]["a"] + resid + RS[r]["bgf"] * (gf_team - lgG) + RS[r]["bga"] * (ga_team - lgG)
            pos = p.get("rig")
            pen = pen_team * SHARE.get(pos, 0) * PEN_NET
            ext = dict(pg=pen_team * SHARE.get(pos, 0) * 0.78, cs=0.0, rps=0.0)  # NB-27 fase 2: per i bonus personalizzati
            yc = (ycn.get(fid, 0) + 3 * RM[r]["yc"]) / (n + 3); rc = (rcn.get(fid, 0) + 6 * RM[r]["rc"]) / (n + 6)
            bonus = 3 * npxg_app + 1 * xa_app + pen - 0.5 * yc - 1 * rc
            if r == "p":
                lam = ga_team
                bonus = -lam + math.exp(-lam) - 0.5 * yc + 0.25 * pen_team * 0.9 * 3 * 0.2  # gol subiti, porta inviolata, rigori parati (~20%)
                ext = dict(pg=0.0, cs=math.exp(-lam), rps=0.25 * pen_team * 0.9 * 0.2)
            return mv, bonus, npxg_app, xa_app, ext
        mv, bonus, npxg_app, xa_app, ext = model(t["np_h"], t["gf_h"], t["ga_h"], t["pen_h"])
        mv0, bonus0, _, _, _ = model(lg["np_h"], lg["gf_h"], lg["ga_h"], t["pen_h"])
        fm_model = mv + bonus; fm_model0 = mv0 + bonus0
        fv = fvl.get(fid, [])
        fm_act = sum(fv) / len(fv) if fv else None
        fma = (sum(fv) + kfm * fm_model) / (len(fv) + kfm)
        # presenze a voto attese (quota partite di squadra)
        pr_p = 0.45
        if pv and pv["mp"]: pr_p = clamp(0.25 + 0.65 * min(pv["mp"], 38) / 38, 0.25, 0.9)
        pres = (n + 5 * pr_p) / (G + 5)
        tf = (fm_model - fm_model0) / fm_model0 if fm_model0 else 0.0
        o = dict(fma=fma, fmm=fm_model, fma_act=fm_act, n=n, pres=pres, tf=tf, mv=mv, bonus=bonus, share=share, sxa=s_xa,
                 npxg_app=npxg_app, xa_app=xa_app, pg=ext["pg"], cs=ext["cs"], rps=ext["rps"], m_app=m_app, G=G, apps=a["apps"], st=a["st"], min=a["min"])
        # rischio (solo produzione)
        if now is not None:
            ml = a["mins_list"]; rounds = sorted(set(rr[0] for rr in TMv.get(tid, []) if rr[0] <= cut))
            seq = [ml.get(g, 0) for g in rounds]
            cv = (math.sqrt(sum((x - sum(seq) / len(seq)) ** 2 for x in seq) / len(seq)) / (sum(seq) / len(seq))) if seq and sum(seq) else 1.5
            stsh = (a["st"] + 1.5) / (a["apps"] + 3)
            s_ = p.get("st") or {}
            inj = 1.0 if s_.get("lab") == "infortunato" else 0.6 if s_.get("lab") == "squalificato" else 0.5 if s_.get("dub") else 0.0
            small = 6 / (n + 6)
            comp = dict(rot=1 - stsh, vol=clamp(cv / 1.5, 0, 1), inj=inj, small=small, abs=1 - clamp(pres, 0, 1))
            risk = 100 * (0.28 * comp["rot"] + 0.2 * comp["vol"] + 0.2 * comp["inj"] + 0.17 * comp["small"] + 0.15 * comp["abs"])
            o["risk"] = clamp(risk, 0, 100); o["rc"] = comp
            if inj >= 1.0: o["pres"] *= 0.92
        out[fid] = o
    return out, dict(lg=lg, RS=RS, RM=RM, cR=cR, lgG=lgG, lgpen=lgpen)

# ------------------------------------------------------------------ backtest (metà stagione -> resto)
def backtest(PJ, V, MR, TMv, PREV, T55):
    rounds = sorted(set(x[0] for x in V))
    if len(rounds) < 8: return None
    res = {}
    cuts = [rounds[len(rounds) // 2 - 1], rounds[-5]] if len(rounds) >= 10 else [rounds[len(rounds) // 2 - 1]]
    cuts = sorted(set(cuts))
    ks = [0, 2, 4, 6, 8, 12, 20, 30, 50, 1000]
    tab = {k: [] for k in ks}; base = {"fm_reale": [], "media_ruolo": [], "fm_ridotta_ruolo": []}
    per_cut = []
    for cut in cuts:
        est, ctx = estimate(PJ, V, MR, TMv, cut, PREV, T55, kfm=6)
        tr, te = {}, {}
        for x in V:
            if x[2] is None or x[3] is None: continue
            (tr if x[0] <= cut else te).setdefault(str(x[1]), []).append(x[3])
        rows = []
        for f, ys in te.items():
            if len(ys) < 3 or f not in est: continue
            e = est[f]; xs = tr.get(f, [])
            if len(xs) < 3: continue
            r = PJ[f].get("r") or "c"
            rows.append((sum(ys) / len(ys), xs, e["fmm"], ctx["RS"][r]["fv"], r))
        for y, xs, m, rf, r in rows:
            for k in ks: tab[k].append((y, (sum(xs) + k * m) / (len(xs) + k), r))
            base["fm_reale"].append((y, sum(xs) / len(xs), r)); base["media_ruolo"].append((y, rf, r))
            base["fm_ridotta_ruolo"].append((y, (sum(xs) + 6 * rf) / (len(xs) + 6), r))
        per_cut.append(dict(cut=cut, n=len(rows)))
    def summ(L):
        y = [a for a, _, _ in L]; p = [b for _, b, _ in L]
        if len(y) < 10: return None
        return dict(n=len(y), r=round(corr(y, p), 3), mae=round(sum(abs(a - b) for a, b in zip(y, p)) / len(y), 3),
                    rmse=round(math.sqrt(sum((a - b) ** 2 for a, b in zip(y, p)) / len(y)), 3),
                    r_ruolo={rr: (round(corr([a for a, _, x in L if x == rr], [b for _, b, x in L if x == rr]) or 0, 3)) for rr in "pdca"})
    out = dict(cuts=per_cut, k={str(k): summ(v) for k, v in tab.items()}, base={k: summ(v) for k, v in base.items()})
    best = min((k for k in ks if out["k"][str(k)]), key=lambda k: out["k"][str(k)]["rmse"], default=K_FM_DEFAULT)
    out["k_best"] = best
    return out

# ------------------------------------------------------------------ build (chiamato da fanta.py)
def build(fanta_out, mt, team_matches=None):
    if team_matches is None:
        import fanta as F; team_matches = F.team_matches
    PJ = {str(k): v for k, v in fanta_out["PJ"].items()}; V = fanta_out["V"]   # in fanta.py le chiavi sono int, nel json stringhe
    MR = match_rows()
    TMv, _ = team_matches(mt)
    PREV, T55, pkey = prev_season()
    bt = backtest(PJ, V, MR, TMv, PREV, T55)
    kfm = bt["k_best"] if bt and bt.get("k_best") not in (None, 1000) else K_FM_DEFAULT
    cut = max(x[0] for x in V) if V else 99
    est, ctx = estimate(PJ, V, MR, TMv, cut, PREV, T55, now=True, kfm=kfm)
    rows = {}
    for fid, e in est.items():
        p = PJ[fid]
        # presenze attese da qui in avanti: 75% storico della stagione, 25% disponibilità attuale (probabili: titolare, o subentro)
        st = p.get("st") or {}
        if st.get("ps") is not None:
            e["pres"] = 0.75 * e["pres"] + 0.25 * min(1.0, (st.get("ps") or 0) + 0.6 * (st.get("psub") or 0))
        rows[fid] = [round(e["fma"], 2), round(e["pres"], 3), round(e.get("risk", 50)), round(e["tf"], 3), p.get("fvmm") if p.get("fvmm") is not None else p.get("fvm"),
                     round(e["fmm"], 2), round(e["npxg_app"], 3), round(e["xa_app"], 3), round(e["share"], 3), e["n"], e["G"],
                     round(e["mv"], 2), round(e["bonus"], 2), [round(e["rc"][k], 2) for k in ("rot", "vol", "inj", "small", "abs")] if e.get("rc") else None,
                     round(e.get("pg", 0), 3), round(e.get("cs", 0), 3), round(e.get("rps", 0), 3)]
    cols = ["fma", "pres", "risk", "tf", "fvm", "fmm", "npxg_app", "xa_app", "share", "n", "G", "mv", "bonus", "rk", "pg", "cs", "rps"]
    meta = dict(agg=datetime.datetime.now().strftime("%Y-%m-%d %H:%M"), cut=cut, kfm=kfm, prev=pkey, prev_players=len(PREV),
                fvm_base=1000, n=len(rows), con_fvm=sum(1 for r in rows.values() if r[4] is not None),
                lg={k: round(v, 3) for k, v in ctx["lg"].items() if isinstance(v, (int, float))},
                ruoli={r: dict(a=round(v["a"], 3), bgf=round(v["bgf"], 3), bga=round(v["bga"], 3), fv=round(v["fv"], 3)) for r, v in ctx["RS"].items()},
                cR={r: round(v, 3) for r, v in ctx["cR"].items()})
    return dict(meta=meta, cols=cols, R=rows, BT=bt)

if __name__ == "__main__":
    # sviluppo: ricostruisce solo TB dentro fanta.json gia' esistente
    W = f"{ROOT}/webapp/data"
    out = json.load(open(f"{W}/fanta.json")); mt = json.load(open(f"{W}/matches.json"))
    out.pop("TB", None)
    tb = build(out, mt); out["TB"] = tb
    s = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    if "--write" in sys.argv:
        json.dump(out, open(f"{ROOT}/data/fanta.json", "w"), ensure_ascii=False, separators=(",", ":"))
        open(f"{W}/fanta.json", "w").write(s); open(f"{W}/fanta.js", "w").write("window.FANTA=" + s + ";")
    print("TB", json.dumps(tb["meta"])[:600]); print("BT", json.dumps(tb["BT"])[:3000]); print("bytes TB", len(json.dumps(tb, separators=(",", ":"))))
