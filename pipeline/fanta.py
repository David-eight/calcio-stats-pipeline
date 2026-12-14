"""Fantacalcio (solo Serie A): probabili formazioni, voti, proiezioni fantamedia con moltiplicatore,
backtest, extra. Legge le pagine scaricate da fanta_fetch.py + data/app_data.json + dati partita FotMob.
Scrive data/fanta.json e webapp/data/fanta.js / fanta.json."""
import json, os, glob, math, re, sys, datetime, statistics as stt
sys.path.insert(0, os.path.dirname(__file__))
import fanta_parse as P
from fanta_parse import norm

ROOT = "/workspace/football-app"; FD = f"{ROOT}/data/fanta"; MD = f"{ROOT}/data/matches"
LID = 55
ROLE_FM = {"P": "p", "D": "d", "C": "c", "A": "a"}

def latest_raw():
    ds = [d for d in sorted(glob.glob(f"{FD}/raw/*")) if os.path.exists(f"{d}/fc_quotazioni.html")]
    return ds[-1]

def rd(p):
    return open(p, encoding="utf-8").read() if os.path.exists(p) else None

def mean(a, d=None):
    a = [x for x in a if x is not None]; return sum(a) / len(a) if a else d

def clamp(x, a, b): return max(a, min(b, x))

# ---------------------------------------------------------------- caricamento
def load():
    app = json.load(open(f"{ROOT}/data/app_data.json"))
    mt = json.load(open(f"{ROOT}/webapp/data/matches.json"))
    RAW = latest_raw()
    return app, mt, RAW

def team_maps(app):
    L = next(l for l in app["L"] if l["id"] == LID)
    slug2id, id2slug, tname = {}, {}, {}
    for t in L["t"]:
        s = norm(t["n"]).replace(" ", "-"); slug2id[s] = t["id"]; id2slug[t["id"]] = s; tname[t["id"]] = t["n"]
    return L, slug2id, id2slug, tname

def parse_fc_name(n):
    parts = re.sub(r"\s+", " ", n.strip()).split(" ")
    sur, ini = [], []
    for p in parts:
        if p.endswith(".") or ("." in p and len(p) <= 5):
            ini += [norm(x) for x in p.split(".") if x]
        else:
            sur += norm(p).split()
    return sur, ini

def match_fotmob(name, role, cands, keys):
    """cands: list of (pid, fullname, group). ritorna pid o None"""
    sur, ini = parse_fc_name(name)
    if not sur: return None
    best = []
    for pid, full, g in cands:
        ct = norm(full).split(); joined = "".join(ct)
        ok = all(s in ct for s in sur) or ("".join(sur) in joined and len("".join(sur)) >= 4)
        if not ok:
            # cognome con piccole differenze di grafia
            if len(sur) == 1 and any(len(t) >= 4 and __import__("difflib").SequenceMatcher(None, sur[0], t).ratio() >= 0.86 for t in ct): ok = 0.5
            else: continue
        sc = 2.0 * (1 if ok is True else 0.5)
        others = [t for t in ct if t not in sur]
        for i in ini:
            sc += 1 if any(t.startswith(i) for t in others) else -1.5
        if role and g and ROLE_FM.get(g) == role: sc += 0.5
        best.append((sc, pid))
    if not best: return None
    best.sort(reverse=True)
    if len(best) > 1 and best[0][0] == best[1][0]: return None
    return best[0][1] if best[0][0] >= 1.5 else None

# ---------------------------------------------------------------- partite e squadre (FotMob)
def team_matches(mt):
    """Per squadra: lista partite giocate [round, utc, mid, home(1/0), opp, gf, ga, xgf, xga]"""
    F = mt["F"][str(LID)]; out = {}; xg_home = []; xg_away = []
    for f in F:
        mid, rnd, utc, h, a, hs, as_, code = f
        if code != 1: continue
        M = mt["M"].get(str(mid)) or {}
        xh = xa = None
        for row in M.get("st") or []:
            if row[0] == "xG":
                try: xh, xa = float(row[1]), float(row[2])
                except Exception: pass
        if xh is None:
            sm = M.get("sm") or []
            if sm: xh = sum(s[2] for s in sm if s[4] == 1) / 100; xa = sum(s[2] for s in sm if s[4] == 0) / 100
        if xh is None: continue
        xg_home.append(xh); xg_away.append(xa)
        out.setdefault(h, []).append([rnd, utc, mid, 1, a, hs, as_, xh, xa])
        out.setdefault(a, []).append([rnd, utc, mid, 0, h, as_, hs, xa, xh])
    for k in out: out[k].sort(key=lambda r: r[1])
    lg = dict(xg=mean(xg_home + xg_away), xh=mean(xg_home), xa=mean(xg_away))
    return out, lg

def team_rates(tm, tid, before_round, lg, k=4):
    """xG fatti/subiti a partita (shrink verso media lega con k partite fittizie), solo partite con round < before_round"""
    rows = [r for r in tm.get(tid, []) if r[0] < before_round]
    n = len(rows)
    xgf = (sum(r[7] for r in rows) + k * lg["xg"]) / (n + k)
    xga = (sum(r[8] for r in rows) + k * lg["xg"]) / (n + k)
    return xgf, xga, n

def referees():
    """media gialli per arbitro in Serie A (dati partita FotMob in cache)"""
    ref = {}; allc = []
    for p in glob.glob(f"{MD}/*.json"):
        try: j = json.load(open(p))
        except Exception: continue
        if (j.get("general") or {}).get("leagueId") != LID and (j.get("general") or {}).get("parentLeagueId") != LID: continue
        c = j.get("content") or {}
        r = (((c.get("matchFacts") or {}).get("infoBox") or {}).get("Referee") or {}).get("text")
        yc = None
        for per in (((c.get("stats") or {}).get("Periods") or {}).get("All") or {}).get("stats") or []:
            for s in per.get("stats") or []:
                if s.get("key") == "yellow_cards" and s.get("stats"):
                    try: yc = float(s["stats"][0]) + float(s["stats"][1])
                    except Exception: pass
        if yc is None: continue
        allc.append(yc)
        if r: ref.setdefault(r, []).append(yc)
    lgy = mean(allc, 4.0)
    out = {r: [len(v), round(sum(v) / len(v), 2), round(((sum(v) + 3 * lgy) / (len(v) + 3)) / lgy, 3)] for r, v in ref.items()}
    return out, lgy

def player_match_stats():
    """FotMob, partite Serie A in cache: per giocatore {round: [minuti, npxG, xA, rating]}"""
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
                    k = v.get("key"); st = v.get("stat") or {}
                    if k and k not in vals: vals[k] = st.get("value")
            mins = vals.get("minutes_played") or 0
            if not mins: continue
            out.setdefault(str(pid), {})[rnd] = [mins, vals.get("expected_goals_non_penalty") or 0.0, vals.get("expected_assists") or 0.0, vals.get("rating_title")]
    return out

PEN_NET = 0.78 * 3 - 0.22 * 3   # valore atteso fantacalcio di un rigore calciato (gol +3, errore −3)

def bonus_exp(role, fms, g, hist, team_xga_pm, pen_rate):
    """bonus/malus attesi a partita: 3·npxG + 1·xA + rigori − 0.5·gialli − 1·rossi (− gol subiti attesi per il portiere)"""
    rows = [v for r, v in fms.items() if r < g] if fms else []
    n = len(rows)
    npxg = sum(x[1] for x in rows) / n if n else None
    xa = sum(x[2] for x in rows) / n if n else None
    nh = len(hist)
    yc = (sum(h["yc"] for h in hist) + 0.15 * 2) / (nh + 2); rc = (sum(h["rc"] for h in hist) + 0.01 * 2) / (nh + 2)
    if npxg is None: return None
    b = 3 * npxg + xa + pen_rate * PEN_NET - 0.5 * yc - 1 * rc
    if role == "p": b = -team_xga_pm - 0.5 * yc
    return b

# ---------------------------------------------------------------- modello
def build_model(votes):
    """votes: lista righe (dict) con fid, g, r, v, fv, home, opp (fotmob id), tid"""
    by = {}
    for x in votes:
        if x["fv"] is None: continue
        by.setdefault(x["fid"], []).append(x)
    for k in by: by[k].sort(key=lambda r: r["g"])
    return by

def role_stats(rows):
    out = {}
    for r in "pdca":
        fv = [x["fv"] for x in rows if x["r"] == r and x["fv"] is not None]
        v = [x["v"] for x in rows if x["r"] == r and x["v"] is not None]
        out[r] = dict(fm=mean(fv, 6), sd=stt.pstdev(fv) if len(fv) > 2 else 1.2, mv=mean(v, 6), sdv=stt.pstdev(v) if len(v) > 2 else 0.6)
    return out

def features(hist, role, RS, kfm, opp_xgf, opp_xga, lgxg, home, bx=None, w=1.0):
    """hist: voti precedenti del giocatore (solo partite con voto). bx = bonus attesi (xG/xA), w = peso fantamedia reale."""
    n = len(hist); ra = RS[role]["fm"]
    fm = mean([h["fv"] for h in hist], ra)
    B = (n * fm + kfm * ra) / (n + kfm)
    if bx is not None and w < 1:
        mv = mean([h["v"] for h in hist], RS[role]["mv"]); mvs = (n * mv + kfm * RS[role]["mv"]) / (n + kfm)
        B = w * B + (1 - w) * (mvs + bx)
    q = clamp(B / ra, 0.7, 1.4)
    if role in ("a", "c"): O = opp_xga / lgxg
    else: O = lgxg / opp_xgf
    O = clamp(O, 0.6, 1.6)
    last = hist[-5:]; n5 = len(last)
    f = 0.0
    if n5:
        f5 = mean([h["fv"] for h in last]); f = (f5 - B) / ra * n5 / (n5 + 2)
    return B, q, O, (1 if home else -1), f

def mult(beta, q, O, h, f):
    bo, bh, bf = beta
    return clamp(1 + bo * (O - 1) * q + bh * h + bf * f, 0.8, 1.2)

def backtest(votes, tm, lg, gmin=4, ctx=None):
    """walk-forward: per la giornata g usa solo voti e partite delle giornate < g."""
    gs = sorted(set(x["g"] for x in votes)); res = {}
    rows_by_g = {g: [x for x in votes if x["g"] == g and x["fv"] is not None and x.get("opp")] for g in gs}
    cache = {}
    def feats_for(kfm, w=1.0):
        if (kfm, w) in cache: return cache[(kfm, w)]
        out = []
        for g in gs:
            if g < gmin: continue
            prev = [x for x in votes if x["g"] < g]
            RS = role_stats(prev); by = build_model(prev)
            for x in rows_by_g[g]:
                xgf, xga, _ = team_rates(tm, x["opp"], g, lg)
                hist = by.get(x["fid"], []); bx = None
                if ctx and w < 1:
                    _, txga, _ = team_rates(tm, x["tid"], g, lg)
                    bx = bonus_exp(x["r"], ctx["fms"].get(ctx["FM"].get(x["fid"])), g, hist, txga, ctx["pen"](x["fid"], x["tid"], g))
                B, q, O, h, f = features(hist, x["r"], RS, kfm, xgf, xga, lg["xg"], x["home"], bx, w)
                out.append((g, x["fv"], B, q, O, h, f, x["r"], len(hist)))
        cache[(kfm, w)] = out; return out
    def err(F, beta):
        e = [(y - B * mult(beta, q, O, h, f)) for (_, y, B, q, O, h, f, _, _) in F]
        return math.sqrt(sum(x * x for x in e) / len(e)), sum(abs(x) for x in e) / len(e)
    grid_o = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6]; grid_h = [0, 0.01, 0.02, 0.03, 0.04]; grid_f = [0, 0.1, 0.2, 0.3, 0.5]
    best = None; base_only = {}
    for kfm in (3, 5, 8, 12, 16):
        for w in ((1.0, 0.75, 0.5, 0.25, 0.0) if ctx else (1.0,)):
            F = feats_for(kfm, w)
            base_only[(kfm, w)] = err(F, (0, 0, 0))[0]
            for bo in grid_o:
                for bh in grid_h:
                    for bf in grid_f:
                        r = err(F, (bo, bh, bf))[0]
                        if best is None or r < best[0]: best = (r, kfm, (bo, bh, bf), w)
    _, kfm, beta, w = best
    F = feats_for(kfm, w)
    Fpure = feats_for(kfm, 1.0)
    def summary(Fs, beta):
        if not Fs: return None
        y = [x[1] for x in Fs]
        pb = [x[2] for x in Fs]; pm = [x[2] * mult(beta, *x[3:7]) for x in Fs]
        fm_raw = []
        def rm(p): return math.sqrt(sum((a - b) ** 2 for a, b in zip(y, p)) / len(y))
        def ma(p): return sum(abs(a - b) for a, b in zip(y, p)) / len(y)
        def cor(p):
            my, mp = mean(y), mean(p); sy = math.sqrt(sum((a - my) ** 2 for a in y)); sp = math.sqrt(sum((b - mp) ** 2 for b in p))
            return sum((a - my) * (b - mp) for a, b in zip(y, p)) / (sy * sp) if sy and sp else None
        six = [6.0] * len(y)
        # quante volte il moltiplicatore va nella direzione giusta rispetto alla stima base
        dirok = [1 if (b2 - b1) * (yy - b1) > 0 else 0 for yy, b1, b2 in zip(y, pb, pm) if abs(b2 - b1) > 0.05]
        # scelta tra due giocatori dello stesso ruolo nella stessa giornata (differenza prevista ≥ 0,5)
        pairs = ok = 0; pairs_b = ok_b = 0
        grp = {}
        for x, a, b in zip(Fs, pm, pb): grp.setdefault((x[0], x[7]), []).append((x[1], a, b))
        for lst in grp.values():
            for i in range(len(lst)):
                for j in range(i + 1, len(lst)):
                    yi, ai, bi = lst[i]; yj, aj, bj = lst[j]
                    if yi == yj: continue
                    if abs(ai - aj) >= 0.5: pairs += 1; ok += 1 if (ai - aj) * (yi - yj) > 0 else 0
                    if abs(bi - bj) >= 0.5: pairs_b += 1; ok_b += 1 if (bi - bj) * (yi - yj) > 0 else 0
        return dict(pair=round(ok / pairs, 3) if pairs else None, n_pair=pairs, pair_base=round(ok_b / pairs_b, 3) if pairs_b else None,
                    n=len(y), rmse_final=round(rm(pm), 3), mae_final=round(ma(pm), 3), rmse_base=round(rm(pb), 3), mae_base=round(ma(pb), 3),
                    rmse_6=round(rm(six), 3), mae_6=round(ma(six), 3), r_final=round(cor(pm), 3), r_base=round(cor(pb), 3),
                    dir_ok=round(sum(dirok) / len(dirok), 3) if dirok else None, n_dir=len(dirok))
    allsum = summary(F, beta)
    allsum["rmse_solo_fantamedia"] = round(base_only[(kfm, 1.0)], 3)
    # validazione fuori campione: parametri stimati sulle prime giornate, misurati sulle ultime 4
    gl = sorted(set(x[0] for x in F)); cut = gl[-4] if len(gl) > 5 else None
    oos = None
    if cut:
        tr = [x for x in F if x[0] < cut]; te = [x for x in F if x[0] >= cut]
        b2 = None
        for bo in grid_o:
            for bh in grid_h:
                for bf in grid_f:
                    r = err(tr, (bo, bh, bf))[0]
                    if b2 is None or r < b2[0]: b2 = (r, (bo, bh, bf))
        oos = summary(te, b2[1]); oos["beta"] = b2[1]; oos["giornate"] = [cut, gl[-1]]
    per_role = {r: summary([x for x in F if x[7] == r], beta) for r in "pdca"}
    per_g = [[g] + [summary([x for x in F if x[0] == g], beta)[k] for k in ("n", "mae_final", "mae_base", "mae_6")] for g in gl]
    return dict(kfm=kfm, beta=beta, w=w, all=allsum, oos=oos, ruoli=per_role, giornate=per_g, gmin=gmin)

def cs_backtest(tm, lg):
    """calibrazione probabilità porta inviolata (stesso metodo usato per la proiezione)"""
    pr = []; ys = []
    for tid, rows in tm.items():
        for r in rows:
            rnd, _, _, home, opp, gf, ga, _, _ = r
            if rnd < 4: continue
            _, xga_t, _ = team_rates(tm, tid, rnd, lg); xgf_u, _, _ = team_rates(tm, opp, rnd, lg)
            lam = cs_lambda(xga_t, xgf_u, lg, home)
            pr.append(math.exp(-lam)); ys.append(1 if ga == 0 else 0)
    if not pr: return None
    brier = mean([(p - y) ** 2 for p, y in zip(pr, ys)]); base = mean(ys)
    brier0 = mean([(base - y) ** 2 for y in ys])
    bins = []
    for lo, hi in ((0, .2), (.2, .3), (.3, .4), (.4, 1)):
        s = [(p, y) for p, y in zip(pr, ys) if lo <= p < hi]
        if s: bins.append([f"{int(lo*100)}–{int(hi*100)}%", len(s), round(mean([p for p, _ in s]) * 100, 1), round(mean([y for _, y in s]) * 100, 1)])
    return dict(n=len(pr), brier=round(brier, 4), brier_base=round(brier0, 4), tasso=round(base * 100, 1), bins=bins)

def cs_lambda(xga_t, xgf_u, lg, home):
    # gol attesi subiti = xG subiti medi della squadra × forza offensiva avversaria (rel. lega) × fattore campo
    ha = (lg["xa"] / lg["xg"]) if home else (lg["xh"] / lg["xg"])
    return xga_t * (xgf_u / lg["xg"]) * ha

# ---------------------------------------------------------------- probabili formazioni
def lineup_status(RAW, REG, slug2id):
    fcp = rd(f"{RAW}/fc_probabili.html"); sosh = rd(f"{RAW}/sos_probabili.html")
    st = {}; info = {"fc": None, "sos": None}
    by_team_name = {}
    for fid, r in REG.items(): by_team_name.setdefault(r["tm"], {}).setdefault(norm(r["n"]), fid)
    def find(tm, name):
        d = by_team_name.get(tm, {}); k = norm(name)
        if k in d: return d[k]
        sur = parse_fc_name(name)[0]
        c = [f for n_, f in d.items() if n_.split() and n_.split()[0] == (sur[0] if sur else "")]
        return c[0] if len(c) == 1 else None
    def rec(fid):
        return st.setdefault(fid, dict(fc=None, fcs=None, sos=None, inj=None, sq=0, dub=0, diff=0, bal=None, note=[]))
    if fcp:
        teams, det, order, upd = P.fc_probabili(fcp)
        info["fc"] = dict(squadre=len(teams), agg=upd)
        for tm, t in teams.items():
            for p in t["pl"]:
                r = rec(p["fid"])
                if p["k"] == "T": r["fc"] = p["p"]
                else: r["fc"] = 0; r["fcs"] = p["p"]
        for tm, d in det.items():
            for x in d["injureds"]: r = rec(x["fid"]); r["inj"] = x["note"] or "infortunato"; r["note"].append("FC: " + (x["note"] or "infortunato"))
            for x in d["suspendeds"]: r = rec(x["fid"]); r["sq"] = 1; r["note"].append("FC: squalificato")
            for x in d["cautioneds"]: rec(x["fid"])["diff"] = 1
            for x in d["dubts"]: r = rec(x["fid"]); r["dub"] = 1; r["note"].append("FC: in dubbio" + (f" ({x['note']})" if x["note"] else ""))
            for b in d["ballots"]: info.setdefault("fc_ballots", {}).setdefault(tm, []).append(b)
        info["fc_forms"] = {tm: t["f"] for tm, t in teams.items()}
    if sosh:
        ms = P.sos(sosh); info["sos"] = dict(partite=len(ms)); info["sos_forms"] = {}
        miss = 0; tot = 0
        for m in ms:
            slugs = m["id"].split("-")
            # id = "home-away"; i nomi possono contenere trattini: usa i nomi squadra
            tms = [norm(x).replace(" ", "-") for x in m["tm"]]
            for side in (0, 1):
                if side >= len(tms): continue
                tm = tms[side]; info["sos_forms"][tm] = m["f"][side] if side < len(m["f"]) else None
                for title, sides in m["sec"].items():
                    if side >= len(sides): continue
                    for it in sides[side]:
                        if title == "Ballottaggi":
                            names = [x.strip() for x in it["n"].split(" - ")]
                            fids = [find(tm, x) for x in names]
                            for i, f in enumerate(fids):
                                if f is None: continue
                                o = [(names[j], it["p"][j] if j < len(it["p"]) else None) for j in range(len(names)) if j != i]
                                rec(f)["bal"] = [it["p"][i] if i < len(it["p"]) else None, o[0][0] if o else None, o[0][1] if o else None]
                            continue
                        tot += 1; f = find(tm, it["n"])
                        if f is None: miss += 1; continue
                        r = rec(f)
                        if title in ("Titolari", "Panchina"): r["sos"] = it["p"][0] if it["p"] else None
                        elif title == "In dubbio": r["dub"] = 1; r["sosdub"] = 1; r["note"].append("SOS: in dubbio")
                        elif title == "Indisponibili":
                            s = (it["s"] or "").lower(); r["sos"] = 0
                            if "squalif" in s: r["sq"] = 1; r["note"].append("SOS: squalificato")
                            else:
                                r["inj"] = r["inj"] or (it["note"] or "indisponibile"); r["note"].append("SOS: " + (it["s"] or "indisponibile") + (f" – {it['note']}" if it["note"] else ""))
        info["sos"]["nomi_non_abbinati"] = miss; info["sos"]["nomi"] = tot
    # combinazione: se una fonte copre la squadra ma non elenca il giocatore, per quella fonte la probabilità è 0
    fc_cov = set(info.get("fc_forms") or {}); sos_cov = set(info.get("sos_forms") or {})
    for fid, r0 in REG.items():
        if r0["tm"] in fc_cov or r0["tm"] in sos_cov: rec(fid)
    for fid, r in st.items():
        tmn = REG.get(fid, {}).get("tm")
        if r["fc"] is None and tmn in fc_cov: r["fc"] = 0
        if r["sos"] is None and tmn in sos_cov and not r.get("sosdub"): r["sos"] = 0
        if r["fc"] is not None and r["sos"] is not None and abs(r["fc"] - r["sos"]) >= 50: r["note"].append(f"Fonti discordanti: Fantacalcio.it {r['fc']}% · SOS Fanta {r['sos']}%")
        src = [x / 100 for x in (r["fc"], r["sos"]) if x is not None]
        ps = sum(src) / len(src) if src else 0.0
        if r["sq"]: ps = 0.0
        psub = (r["fcs"] / 100) if r["fcs"] is not None else (0.25 if (r["sos"] is not None and r["sos"] < 50 and not r["inj"]) else 0.0)
        if r["sq"] or (r["inj"] and ps < 0.3): psub = 0.0
        if r["sq"]: lab = "squalificato"
        elif r["inj"] and ps < 0.3: lab = "infortunato"
        elif ps >= 0.7: lab = "titolare"
        elif ps >= 0.3: lab = "ballottaggio"
        else: lab = "panchina"
        r["ps"] = round(ps, 3); r["psub"] = round(psub, 3); r["lab"] = lab
    return st, info

# ---------------------------------------------------------------- main
def main():
    app, mt, RAW = load()
    L, slug2id, id2slug, tname = team_maps(app)
    keys = app["keys"]; K = {k: i for i, k in enumerate(keys)}
    stato = json.load(open(f"{RAW}/stato.json")) if os.path.exists(f"{RAW}/stato.json") else {}
    REG = P.quotazioni(rd(f"{RAW}/fc_quotazioni.html"))
    # voti
    votes = []; vg = []
    for p in sorted(glob.glob(f"{FD}/voti/*.html"), key=lambda s: int(os.path.basename(s)[:-5])):
        g = int(os.path.basename(p)[:-5]); rows = P.voti(rd(p), g)
        if rows: vg.append(g)
        votes += rows
    for x in votes:
        if x["fid"] not in REG: REG[x["fid"]] = dict(n=x["n"], tm=x["tm"], r=x["r"], rm=None, qi=None, qa=None, fvm=None, pl=None, ex=1)
        x["tid"] = slug2id.get(x["tm"]); x["opp"] = slug2id.get(norm(x["opp_n"]).replace(" ", "-"))
    tm, lg = team_matches(mt)
    # ------- abbinamento FotMob
    PL = app["P"]; cands_team = {}
    for pid, p in PL.items():
        if p.get("t") in id2slug: cands_team.setdefault(p["t"], []).append((pid, p["n"], p.get("g")))
    allc = [c for v in cands_team.values() for c in v]
    FM = {}; nm = 0
    for fid, r in REG.items():
        tid = slug2id.get(r["tm"]); pid = match_fotmob(r["n"], r["r"], cands_team.get(tid, []), keys) if tid else None
        if pid is None: pid = match_fotmob(r["n"], r["r"], allc, keys) if len(parse_fc_name(r["n"])[0][0] if parse_fc_name(r["n"])[0] else "") >= 5 else None
        if pid: FM[fid] = pid; nm += 1
    # NB-27: un id FotMob assegnato a due giocatori (es. «Zappa» e «Zappacosta»): resta a chi ha il cognome come ultima parola
    byp = {}
    for fid, pid in FM.items(): byp.setdefault(pid, []).append(fid)
    pname = {pid: full for v in cands_team.values() for pid, full, g in v}
    for pid, fids in byp.items():
        if len(fids) < 2: continue
        ct = norm(pname.get(pid, "")).split()
        def sc(f):
            sur = parse_fc_name(REG[f]["n"])[0]
            return 2 if ct and ct[-1] in sur else 1 if any(x in ct for x in sur) else 0
        ss = sorted(((sc(f), f) for f in fids), reverse=True)
        keep = ss[0][1] if ss[0][0] > ss[1][0] else None
        for _, f in ss:
            if f != keep: del FM[f]; nm -= 1
    # NB-27: secondo passaggio prudente, stessa squadra, solo FotMob non ancora abbinati: un cognome (>=4 lettere)
    # uguale a una parola del nome FotMob, iniziali ignorate, ruolo compatibile, candidato unico (es. «Ederson D.S.» -> «Éderson»)
    used = set(FM.values())
    for fid, r in REG.items():
        if fid in FM: continue
        tid = slug2id.get(r["tm"]); sur = [x for x in parse_fc_name(r["n"])[0] if len(x) >= 4]
        if not tid or not sur: continue
        hits = [pid for pid, full, g in cands_team.get(tid, []) if pid not in used and any(x in norm(full).split() for x in sur)
                and (not g or not r["r"] or ROLE_FM.get(g) == r["r"])]
        if len(hits) == 1: FM[fid] = hits[0]; used.add(hits[0]); nm += 1
    # ------- backtest e parametri
    rig = P.rigoristi(rd(f"{RAW}/fc_rigoristi.html") or "")
    rigpos = {}
    for tmn, d in rig.items():
        for i, f in enumerate(d["rig"]): rigpos.setdefault(f, {})["r"] = i + 1
        for i, f in enumerate(d["cp"]): rigpos.setdefault(f, {})["c"] = i + 1
    fms = player_match_stats()
    tpen = {}
    for x in votes:
        if x["tid"]: tpen.setdefault(x["tid"], {}).setdefault(x["g"], 0); tpen[x["tid"]][x["g"]] += x["rs"] + x["rsb"]
    allpen = [v for d in tpen.values() for v in d.values()]; lgpen = mean(allpen, 0.12)
    SHARE = {1: 0.85, 2: 0.10, 3: 0.03}
    def pen(fid, tid, g):
        d = tpen.get(tid, {}); gg = [v for k, v in d.items() if k < g]
        rate = (sum(gg) + 5 * lgpen) / (len(gg) + 5)
        return rate * SHARE.get(rigpos.get(fid, {}).get("r"), 0)
    ctx = dict(fms=fms, FM=FM, pen=pen)
    bt = backtest(votes, tm, lg, ctx=ctx)
    kfm, beta, wfm = bt["kfm"], bt["beta"], bt["w"]
    csb = cs_backtest(tm, lg)
    RS = role_stats(votes); by = build_model(votes)
    votes_by = {}
    for x in votes: votes_by.setdefault(x["fid"], []).append(x)
    # ------- prossime giornate
    F = mt["F"][str(LID)]; up = [f for f in F if f[7] == 0]
    nxt = min(f[1] for f in up) if up else None
    fix_next = {}
    for f in up:
        if f[1] == nxt: fix_next[f[3]] = (f, 1); fix_next[f[4]] = (f, 0)
    arb = json.load(open(f"{RAW}/arbitri.json")) if os.path.exists(f"{RAW}/arbitri.json") else {}
    REF, lgy = referees()
    st, linfo = lineup_status(RAW, REG, slug2id)
    # ------- proiezione per giocatore
    PJ = {}
    curround = nxt or (max(vg) + 1 if vg else 1)
    team_cs = {}
    for tid, (f, home) in fix_next.items():
        opp = f[4] if home else f[3]
        _, xga_t, _ = team_rates(tm, tid, 999, lg); xgf_u, _, _ = team_rates(tm, opp, 999, lg)
        lam = cs_lambda(xga_t, xgf_u, lg, home)
        refn = arb.get(str(f[0])) or arb.get(f[0])
        rf = REF.get(refn) if refn else None
        team_cs[tid] = dict(mid=f[0], opp=opp, home=home, lam=round(lam, 3), cs=round(math.exp(-lam), 3), ref=refn, reff=rf[2] if rf else None, refn=rf[0] if rf else None, refy=rf[1] if rf else None, utc=f[2])
    for fid, r in REG.items():
        if r.get("ex") and fid not in by: continue
        tid = slug2id.get(r["tm"]); role = r["r"] or "c"
        hist = by.get(fid, [])
        row = dict(n=r["n"], t=tid, r=role, rm=r["rm"], qa=r["qa"], qi=r["qi"], fvm=r["fvm"], fvmm=r.get("mfvm"), qam=r.get("mqa"), pl=r["pl"], fm=FM.get(fid))
        n = len(hist); row["pv"] = n
        row["fmv"] = round(mean([h["fv"] for h in hist]), 2) if n else None
        row["mv"] = round(mean([h["v"] for h in hist]), 2) if n else None
        sd = stt.pstdev([h["fv"] for h in hist]) if n > 1 else RS[role]["sd"]
        row["sd"] = round(math.sqrt((n * sd ** 2 + 4 * RS[role]["sd"] ** 2) / (n + 4)), 2)
        sdv = stt.pstdev([h["v"] for h in hist]) if n > 1 else RS[role]["sdv"]
        row["sdv"] = round(math.sqrt((n * sdv ** 2 + 4 * RS[role]["sdv"] ** 2) / (n + 4)), 2)
        mvs = (n * (row["mv"] or 0) + kfm * RS[role]["mv"]) / (n + kfm); row["mvs"] = round(mvs, 2)
        row["l5"] = [[h["g"], h["fv"], h["v"]] for h in hist[-5:]]
        allv = [x for x in votes_by.get(fid, [])]
        row["pres"] = len(allv)  # presenze a referto (con o senza voto)
        row["rs"] = sum(h["rs"] for h in allv); row["rsb"] = sum(h["rsb"] for h in allv); row["rp"] = sum(h["rp"] for h in allv)
        row["gs"] = sum(h["gs"] for h in allv); row["aut"] = sum(h["aut"] for h in allv); row["mvp"] = sum(h["pom"] for h in allv)
        row["bon"] = round(sum(h["fv"] - h["v"] for h in hist), 1) if n else 0
        row["gol"] = sum(h["gol"] for h in hist); row["ass"] = sum(h["ass"] for h in hist); row["amm"] = sum(h["yc"] for h in hist); row["esp"] = sum(h["rc"] for h in hist)
        row["rig"] = rigpos.get(fid, {}).get("r"); row["cp"] = rigpos.get(fid, {}).get("c")
        s = st.get(fid)
        if s: row["st"] = dict(lab=s["lab"], ps=s["ps"], psub=s["psub"], fc=s["fc"], fcs=s["fcs"], sos=s["sos"], bal=s["bal"], dub=s["dub"], diff=s["diff"], note=s["note"][:3])
        else: row["st"] = dict(lab="non in lista", ps=0.0, psub=0.0, note=[])
        # minuti attesi (FotMob: minuti da titolare stimati)
        v = PL.get(FM.get(fid), {}).get("v") if FM.get(fid) else None
        mst, msb = 82.0, 20.0
        if v:
            mins, mp, stc = v[K["min"]] or 0, v[K["mp"]] or 0, v[K["st"]] or 0
            if stc: mst = clamp((mins - msb * max(mp - stc, 0)) / stc, 45, 90)
            row["p90"] = {k: v[K[k]] for k in ("xg90", "npxg90", "xa90", "sh90", "sot90", "kp90", "bcc90", "tkint90", "rt") if k in K}
            # gialli per 90' con prior di 450 minuti al tasso medio (0,2 ogni 90')
            row["p90"]["yc90"] = round(((v[K["yc"]] or 0) + 0.2 * 5) / (mins + 450) * 90, 3)
            row["p90"]["min"] = mins; row["gmxg"] = v[K["gmxg"]] if "gmxg" in K else None; row["g_fm"] = v[K["g"]]; row["xg_fm"] = v[K["xg"]]
        row["mst"] = round(mst, 1)
        ps, psub = row["st"]["ps"], row["st"]["psub"]
        row["xmin"] = round(ps * mst + (1 - ps) * psub * msb, 1)
        row["pp"] = round(ps + (1 - ps) * psub, 3)
        # proiezione prossima giornata
        fx = team_cs.get(tid)
        if fx:
            xgf, xga, _ = team_rates(tm, fx["opp"], 999, lg)
            _, txga, _ = team_rates(tm, tid, 999, lg)
            bx = bonus_exp(role, fms.get(FM.get(fid)), 999, hist, txga, pen(fid, tid, 999))
            B, q, O, h, f = features(hist, role, RS, kfm, xgf, xga, lg["xg"], fx["home"], bx, wfm)
            m = mult(beta, q, O, h, f)
            row["pj"] = dict(B=round(B, 2), bx=round(bx, 2) if bx is not None else None, q=round(q, 3), O=round(O, 3), h=h, f=round(f, 3), m=round(m, 3), fin=round(B * m, 2), opp=fx["opp"], home=fx["home"])
            # rischio cartellino
            yc90 = (row.get("p90") or {}).get("yc90")
            if yc90 is not None and row["xmin"] > 0:
                rf = fx["reff"] or 1.0
                row["pj"]["pyc"] = round(1 - math.exp(-yc90 * row["xmin"] / 90 * rf), 3)
                row["pj"]["reff"] = fx["reff"]
        PJ[fid] = row
    # ------- calendario difficoltà prossime 5 giornate
    rounds = sorted(set(f[1] for f in up))[:5]
    cal = {}
    strength = {}
    for tid in tname:
        xgf, xga, _ = team_rates(tm, tid, 999, lg); strength[tid] = (xgf, xga)
    for f in up:
        if f[1] not in rounds: continue
        for tid, home, opp in ((f[3], 1, f[4]), (f[4], 0, f[3])):
            of, oa = strength[opp]
            att = lg["xg"] / oa  # >1 = difesa avversaria forte -> attacco difficile
            dfn = of / lg["xg"]  # >1 = attacco avversario forte -> difesa difficile
            ha = 0.92 if home else 1.08
            cal.setdefault(tid, []).append([f[1], opp, home, round(att * ha, 3), round(dfn * ha, 3), f[2]])
    def lvl(x):  # 1 facile … 5 difficile
        return 1 if x < 0.8 else 2 if x < 0.93 else 3 if x < 1.07 else 4 if x < 1.22 else 5
    for tid in cal:
        for c in cal[tid]: c += [lvl(c[3]), lvl(c[4]), lvl((c[3] + c[4]) / 2)]
    # ------- voti compatti
    VO = []
    for x in votes:
        VO.append([x["g"], x["fid"], x["v"], x["fv"], x["yc"], x["rc"], x["gol"], x["gs"], x["aut"], x["rs"], x["rsb"], x["rp"], x["ass"], x["pom"], x["sub"], x["home"], x["tid"], x["opp"], x["gf"], x["ga"]])
    # fallback FotMob: giornate concluse su FotMob senza voti Fantacalcio
    fb = []
    for f in F:
        if f[7] != 1 or f[1] in vg: continue
        M = mt["M"].get(str(f[0])) or {}
        for side, s in enumerate(M.get("lu") or []):
            if not s: continue
            for p in s["s"] + s["b"]:
                if p[2]: fb.append([f[1], p[4], p[1], float(p[2]), f[3] if side == 0 else f[4]])
    # ------- extra
    fvm_by_role = {}
    for fid, r in PJ.items():
        if r["fvm"] is not None: fvm_by_role.setdefault(r["r"], []).append(r["fvm"])
    med = {r: stt.median(v) for r, v in fvm_by_role.items()}
    def _mantra():
        try:
            import mantra; return mantra.build()
        except Exception as e:
            print("mantra: errore", e); return dict(ok=False, src="https://www.fantacalcio.it/regolamenti/sistema-mantra", nota="Tabella moduli Mantra non disponibile")
    out = dict(
        meta=dict(agg=datetime.datetime.now().strftime("%Y-%m-%d %H:%M"), giornata=curround, giornate_voti=vg, kfm=kfm, beta=beta, w=wfm, lgpen=round(lgpen, 3),
                  ruoli=RS, lg=lg, lgy=round(lgy, 2), fonti=dict(stato={k: v for k, v in stato.items() if k != "log"}, probabili=linfo),
                  abbinati_fotmob=[nm, len(REG)], fvm_med=med, raw=os.path.basename(RAW)),
        T={tid: dict(n=tname[tid], s=id2slug[tid]) for tid in tname},
        MANTRA=_mantra(), PJ=PJ, CS=team_cs, CAL=cal, V=VO, VFB=fb, BT=bt, CSB=csb, REF=REF,
    )
    # NB-27 «Costruisci rosa»: fantamedia attesa stagionale, presenze, rischio, fattore squadra (mai bloccante)
    try:
        import teambuilder
        out["TB"] = teambuilder.build(out, mt, team_matches)
        print("teambuilder: giocatori", out["TB"]["meta"]["n"], "k", out["TB"]["meta"]["kfm"], "backtest", json.dumps((out["TB"].get("BT") or {}).get("k", {}).get(str(out["TB"]["meta"]["kfm"]))))
    except Exception as e:
        print("teambuilder: errore, pagina Costruisci rosa senza dati aggiornati:", repr(e)[:200])
    json.dump(out, open(f"{ROOT}/data/fanta.json", "w"), ensure_ascii=False, separators=(",", ":"))
    s = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    open(f"{ROOT}/webapp/data/fanta.json", "w").write(s)
    open(f"{ROOT}/webapp/data/fanta.js", "w").write("window.FANTA=" + s + ";")
    print("fanta: giocatori", len(PJ), "abbinati FotMob", nm, "/", len(REG), "voti", len(VO), "giornate", vg, "prossima", curround,
          "bytes", len(s))
    print("backtest", json.dumps(bt["all"]), "k", kfm, "beta", beta, "w", wfm)
    print("oos", json.dumps(bt["oos"]))
    print("cs", json.dumps(csb))
    print("probabili", json.dumps({k: v for k, v in linfo.items() if k in ("fc", "sos")}))
    print("stati", {lab: sum(1 for r in PJ.values() if r["st"]["lab"] == lab) for lab in set(r["st"]["lab"] for r in PJ.values())})

if __name__ == "__main__":
    main()
