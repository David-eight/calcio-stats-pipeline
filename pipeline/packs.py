"""Pacchetti per le competizioni aggiuntive (pipeline/leagues.py): un file per competizione, caricato a richiesta dall'app.
Per ogni competizione: classifica/gruppi, squadre (statistiche come i Top 5, teams.league_ts), giocatori (statistiche stagionali
sommate dai dettagli partita FotMob, biografia dalle schede settimanali), partite (calendario + dettagli), tabellone UEFA.
Scrive webapp/data/lg/<id>.js (+ .json) e webapp/data/lg/index.js."""
import json, os, sys, glob, math, time, datetime
sys.path.insert(0, os.path.dirname(__file__))
import fetch, build, teams, matches, leagues as LG
XP = "/workspace/football-app/data/raw_x/players"; MD = "/workspace/football-app/data/matches"
OUT = "/workspace/football-app/webapp/data/lg"; os.makedirs(OUT, exist_ok=True)
PKD = "/workspace/football-app/data/packs"; os.makedirs(PKD, exist_ok=True)
TOP = json.load(open("/workspace/football-app/data/app_data.json"))
KEYS_FINAL = TOP["keys"]
GPOS = {0: "P", 1: "D", 2: "C", 3: "A"}
MAPK = {'minutes_played': 'min', 'rating_title': 'rt', 'goals': 'g', 'assists': 'a', 'expected_goals': 'xg', 'expected_goals_non_penalty': 'npxg',
        'expected_goals_on_target_variant': 'xgot', 'expected_assists': 'xa', 'total_shots': 'sh', 'ShotsOnTarget': 'sot', 'chances_created': 'kp',
        'big_chance_created_team_title': 'bcc', 'accurate_passes': 'pas', 'long_balls_accurate': 'lb', 'line_breaking_passes': 'lbr', 'accurate_crosses': 'cr',
        'dribbles_succeeded': 'dr', 'duel_won': 'du', 'aerials_won': 'ae', 'touches': 'to', 'touches_opp_box': 'tob', 'dispossessed': 'dis', 'was_fouled': 'fw',
        'defensive_actions': 'da', 'matchstats.headers.tackles': 'tk', 'interceptions': 'int', 'recoveries': 'rec', 'dribbled_past': 'dp', 'clearances': 'clr',
        'shot_blocks': 'blk', 'fouls': 'fo', 'saves': 'sv', 'goals_conceded': 'gc', 'goals_prevented': 'gp', 'errors_led_to_goal': 'err', 'keeper_high_claim': 'hc',
        'keeper_sweeper': 'swp', 'duel_lost': '_dl', 'passes_into_final_third': '_p3', 'expected_goals_on_target_faced': '_xgotf'}
FRAC = {"pas": "pasp", "lb": "lbp", "cr": "crp", "dr": "drp", "ae": "aep"}

def jload(f):
    try: return json.load(open(f))
    except Exception: return None
def latest_raw(name):
    for d in sorted(glob.glob(f"{fetch.BASE}/*"), reverse=True):
        if os.path.exists(f"{d}/{name}"): return f"{d}/{name}"
    return None
def player_page(pid):
    j = jload(f"{XP}/player_{pid}.json")
    if j: return j
    f = latest_raw(f"player_{pid}.json"); return jload(f) if f else None

def tables(lg):
    """(righe classifica principale, gruppi [[nome,[id...]]])"""
    td = (lg.get("table") or [{}])[0].get("data") or {}
    if "table" in td: return td["table"]["all"], []
    def sc(r):
        try: gf, ga = [int(x) for x in str(r.get("scoresStr", "0-0")).split("-")]
        except Exception: gf = ga = None
        return [r["id"], r.get("idx"), r.get("played"), r.get("wins"), r.get("draws"), r.get("losses"), gf, ga, r.get("pts"), r.get("qualColor")]
    grp = [[t.get("leagueName"), [sc(r) for r in t["table"]["all"]]] for t in td.get("tables") or []]
    allt = [t for t in td.get("tables") or [] if len(t["table"]["all"]) > 20]   # es. MLS Supporters Shield
    if allt: main = allt[0]["table"]["all"]
    elif (td.get("annualTable") or {}).get("table"):
        at = td["annualTable"]["table"]; main = at.get("all") if isinstance(at, dict) else at
    else:
        rows = {}
        for t in td.get("tables") or []:
            for r in t["table"]["all"]: rows.setdefault(r["id"], r)
        main = sorted(rows.values(), key=lambda r: (-r["pts"], r.get("idx", 0)))
    return main, [g for g in grp if len(g[1]) <= 20]

def build_pack(lid):
    name, country, gkey, fd = LG.XL[lid]; U = lid in LG.UEFA; uid = lambda x: LG.uid(lid, x)
    lf = f"{fetch.OUT}/league_{lid}.json"
    lg = jload(lf) or jload(latest_raw(f"league_{lid}.json") or "")
    if not lg: print("manca la lega", lid); return None
    season = (lg.get("details") or {}).get("selectedSeason") or ""
    main, grp = tables(lg)
    T = {}
    for i, r in enumerate(main):
        gf, ga = [int(x) for x in str(r.get("scoresStr", "0-0")).replace(" ", "").split("-")[:2]]
        T[uid(r["id"])] = {"id": uid(r["id"]), "o": int(r["id"]), "n": r["name"], "sn": r.get("shortName") or r["name"], "rk": r.get("idx") or i + 1, "pl": r["played"], "w": r["wins"], "d": r["draws"], "l": r["losses"],
                           "gf": gf, "ga": ga, "pts": r["pts"], "poss": None, "xga": None, "col": r.get("qualColor") and None, "p": [], "qc": r.get("qualColor")}
    # calendario
    F = []
    for m in (lg.get("fixtures") or {}).get("allMatches") or []:
        st = m["status"]; fin = st.get("finished") and not st.get("cancelled"); hs = as_ = None
        if st.get("scoreStr") and (fin or st.get("started")):
            try: hs, as_ = [int(x) for x in st["scoreStr"].replace(" ", "").split("-")[:2]]
            except Exception: pass
        code = 1 if fin else (3 if st.get("cancelled") else (2 if st.get("started") else 0))
        rd = m.get("round"); rd = int(rd) if str(rd).isdigit() else (m.get("roundName") or rd)
        h, a = uid(m["home"]["id"]), uid(m["away"]["id"])
        F.append([int(m["id"]), rd, st.get("utcTime"), h, a, hs, as_, code])
        for tid, nm in ((h, m["home"]), (a, m["away"])):
            if tid not in T and not U: pass
    # partite (dettaglio compatto) + aggregazione giocatori
    Mc = {}; S = {}; INFO = {}; PSHOT = {}; colors = {}
    for r in F:
        if r[7] != 1: continue
        j = jload(f"{MD}/{r[0]}.json")
        if not j: continue
        try: c = matches.compact(j)
        except Exception: continue
        if U:   # id giocatori/squadre UEFA con offset
            for e in c["e"]:
                if e[6]: e[6] = uid(e[6])
            for sd in c["lu"]:
                if sd:
                    for p in sd["s"] + sd["b"]:
                        if p[4]: p[4] = uid(p[4])
            for p in c.get("top") or []:
                if p[3]: p[3] = uid(p[3])
        Mc[str(r[0])] = c
        cont = j.get("content") or {}; gen = j.get("general") or {}
        hid = (gen.get("homeTeam") or {}).get("id"); aid = (gen.get("awayTeam") or {}).get("id")
        for side, tc in ((0, (gen.get("homeTeam") or {})), (1, (gen.get("awayTeam") or {}))): pass
        tid_of = {hid: r[3], aid: r[4]}
        # intervalli in campo dalla formazione
        on = {}
        lu = cont.get("lineup") or {}
        for side, key in ((0, "homeTeam"), (1, "awayTeam")):
            t = lu.get(key) or {}
            for p in t.get("starters") or []:
                out = next((x.get("time") for x in (p.get("performance") or {}).get("substitutionEvents") or [] if x.get("type") == "subOut"), None)
                on[p["id"]] = (0, out or 95, side, 1)
                INFO.setdefault(p["id"], {}).update({"age": p.get("age"), "cn": p.get("countryName"), "mv": p.get("marketValue"), "sh": p.get("shirtNumber"), "n": p.get("name"), "g": GPOS.get(p.get("usualPlayingPositionId"))})
            for p in t.get("subs") or []:
                inn = next((x.get("time") for x in (p.get("performance") or {}).get("substitutionEvents") or [] if x.get("type") == "subIn"), None)
                if inn is not None:
                    out = next((x.get("time") for x in (p.get("performance") or {}).get("substitutionEvents") or [] if x.get("type") == "subOut"), None)
                    on[p["id"]] = (inn, out or 95, side, 0)
                INFO.setdefault(p["id"], {}).update({"age": p.get("age"), "cn": p.get("countryName"), "mv": p.get("marketValue"), "sh": p.get("shirtNumber"), "n": p.get("name"), "g": GPOS.get(p.get("usualPlayingPositionId"))})
        # gol/cartellini dagli eventi
        goals = [[], []]; cards = {}; peng = {}
        for e in ((cont.get("matchFacts") or {}).get("events") or {}).get("events") or []:
            t = e.get("type"); side = 0 if e.get("isHome") else 1
            if t == "Goal":
                goals[side].append(e.get("time") or 0)
                if not e.get("ownGoal") and ("pen" in str(e.get("suffix") or "").lower() or "penalty" in str(e.get("goalDescription") or "").lower()):
                    peng[e.get("playerId")] = peng.get(e.get("playerId"), 0) + 1
            elif t == "Card" and e.get("playerId"):
                k = {"Yellow": "yc", "Red": "rc", "YellowRed": "rc"}.get(e.get("card"), "yc"); cc = cards.setdefault(e["playerId"], {}); cc[k] = cc.get(k, 0) + 1
        shots = (cont.get("shotmap") or {}).get("shots") or []
        xg_side = [[], []]
        for s in shots:
            if s.get("isOwnGoal"): continue
            sd = 0 if s.get("teamId") == hid else 1; xg_side[sd].append((s.get("min") or 0, s.get("expectedGoals") or 0))
            pid = s.get("playerId")
            if pid:
                et = s.get("eventType"); code = 0 if et == "Goal" else (3 if s.get("isBlocked") and not s.get("isOnTarget") else (1 if s.get("isOnTarget") else 2))
                PSHOT.setdefault(pid, []).append([round(s.get("x", 0), 1), round(s.get("y", 0), 1), round((s.get("expectedGoals") or 0) * 100), code, 1 if s.get("situation") == "Penalty" else 0, 1 if s.get("shotType") == "Header" else 0, math.hypot(105 - s.get("x", 0), 34 - s.get("y", 0)), 1 if s.get("isFromInsideBox") else 0])
        for pid, ps in (cont.get("playerStats") or {}).items():
            pid = int(pid); vals = {}
            for grp_ in ps.get("stats") or []:
                for _, v in (grp_.get("stats") or {}).items():
                    k = MAPK.get(v.get("key")); st = v.get("stat") or {}
                    if not k or st.get("value") is None: continue
                    vals[k] = st["value"]
                    if k in FRAC and st.get("total") is not None: vals["_t_" + k] = st["total"]
            mn = vals.get("min") or 0
            if mn <= 0: continue
            A = S.setdefault(pid, {"_n": 0, "_rt": [], "_team": None})
            A["_n"] += 1; A["_team"] = tid_of.get(ps.get("teamId"), A["_team"])
            if vals.get("rt"): A["_rt"].append(vals["rt"])
            for k, v in vals.items():
                if k == "rt": continue
                A[k] = A.get(k, 0) + v
            iv = on.get(pid)
            if iv:
                a0, a1, sd, starter = iv; A["st"] = A.get("st", 0) + starter
                opp = 1 - sd
                A["gaop"] = A.get("gaop", 0) + sum(1 for t_ in goals[opp] if a0 <= t_ <= a1)
                A["xgaop"] = A.get("xgaop", 0) + sum(x for t_, x in xg_side[opp] if a0 <= t_ <= a1)
                if starter and (a1 >= 60) and not goals[opp]: A["cs"] = A.get("cs", 0) + 1
            A["pg"] = A.get("pg", 0) + peng.get(pid, 0)
            for k, v in cards.get(pid, {}).items(): A[k] = A.get(k, 0) + v
            if ps.get("isGoalkeeper"): A["_gk"] = A.get("_gk", 0) + 1
            INFO.setdefault(pid, {}).setdefault("n", ps.get("name"))
            if ps.get("usualPosition") is not None: INFO[pid]["g"] = GPOS.get(ps.get("usualPosition"))
    # rose: campionati nazionali dalle pagine squadra; UEFA dalle partite
    members = {}
    if not U:
        for t in T.values():
            tm = jload(f"{fetch.OUT}/team_{t['o']}.json") or jload(latest_raw(f"team_{t['o']}.json") or "")
            if not tm: continue
            t["col"] = ((tm.get("details") or {}).get("primaryColor") or (tm.get("details") or {}).get("color"))
            for g in (tm.get("squad") or {}).get("squad") or []:
                if g["title"] == "coach": t["coach"] = g["members"][0]["name"] if g["members"] else None; continue
                for m in g["members"]: members[m["id"]] = (t["id"], build.GROUP.get(g["title"], "C"), m)
    for pid, A in S.items():
        if pid not in members and A["_team"] in T: members[pid] = (A["_team"], None, {"id": pid, "name": INFO.get(pid, {}).get("n")})
    # squadre: statistiche (stessa funzione dei Top 5)
    L = {"id": lid, "n": name, "c": country, "grp": gkey, "season": season, "t": list(T.values())}
    for t in L["t"]: t["o"] = t["o"]
    TS = {}; teams.PSP.clear()
    teams.league_ts(L, lg, F, TS); teams.ts_radar(L, TS)
    for tid, v in TS.items():
        s = v["s"]; t = T.get(int(tid))
        if t: t["poss"] = s.get("poss_pm"); t["xga"] = s.get("xga")
    for v in TS.values():
        s = v.pop("s"); v["v"] = {k: (round(x, 3) if isinstance(x, float) else x) for k, x in s.items() if x is not None}
    # giocatori
    P = {}
    for pid, (tid, gcode, m) in members.items():
        team = T.get(tid)
        if not team: continue
        A = S.get(pid, {}); info = INFO.get(pid, {})
        j = player_page(pid)
        p = {"n": m.get("name") or info.get("n"), "t": tid, "sh": m.get("shirtNumber") or info.get("sh"), "g": gcode or info.get("g") or "C", "b": m.get("dateOfBirth"),
             "nat": build.COUNTRY_IT.get(m.get("cname") or info.get("cn"), m.get("cname") or info.get("cn")), "h": m.get("height")}
        if j:
            inf = {i.get("translationKey"): i.get("value") for i in j.get("playerInformation") or []}
            if inf.get("height_sentencecase"): p["h"] = build.num(inf["height_sentencecase"].get("numberValue"))
            foot = (inf.get("preferred_foot") or {}).get("key"); p["ft"] = {"right": "Destro", "left": "Sinistro", "both": "Ambidestro"}.get(foot)
            mv = inf.get("transfer_value")
            if mv: p["mv"] = mv.get("fallback")
            bd = (j.get("birthDate") or {}).get("utcTime"); p["b"] = bd[:10] if bd else p["b"]
            pd = j.get("positionDescription") or {}; prim = (pd.get("primaryPosition") or {}).get("label"); p["pos"] = build.POS_IT.get(prim, prim)
            p["pp"] = [[build.SHORT_IT.get(x["strPosShort"]["label"], x["strPosShort"]["label"]), build.POS_IT.get(x["strPos"]["label"], x["strPos"]["label"]), x.get("occurences") or 0,
                        round(x["pitchPositionData"]["right"], 3), round(x["pitchPositionData"]["top"], 3)] for x in pd.get("positions") or [] if x.get("pitchPositionData")]
            if not team.get("col"): team["col"] = ((j.get("primaryTeam") or {}).get("teamColors") or {}).get("color")
            ss = j.get("statSeasons") or []
            if not U and ss and ss[0]["seasonName"] == season and ss[0]["tournaments"] and ss[0]["tournaments"][0]["tournamentId"] == lid:
                h_ = build.heat(j.get("firstSeasonStats"))
                if h_: p["hm"] = h_
                fs = build.parse_stats(j.get("firstSeasonStats"))
                for k in ("pw", "pc", "pwf"):   # non presenti nei dettagli partita
                    if fs.get(k) is not None: A[k] = fs[k]
            try: p["hi"] = build.history(j, lid)
            except Exception: p["hi"] = None
        else:
            if info.get("age"): p["ag"] = info["age"]
            if info.get("mv"): p["mv"] = info["mv"]
        s = {}
        mn = A.get("min") or 0
        if mn:
            for k in ["min", "g", "a", "xg", "npxg", "xgot", "xa", "sh", "sot", "kp", "bcc", "pas", "lb", "lbr", "cr", "dr", "du", "ae", "to", "tob", "dis", "fw", "da", "tk", "int", "rec",
                      "dp", "clr", "blk", "fo", "yc", "rc", "pg", "gaop", "xgaop", "cs", "err", "pw", "pc", "pwf"]:
                if k in A: s[k] = round(A[k], 3) if isinstance(A[k], float) else A[k]
                elif k in ("g", "a", "yc", "rc", "pg", "sh", "sot", "kp", "bcc", "dr", "tob", "dis", "tk", "int", "fo", "rec", "dp", "clr", "blk", "cs", "err"): s[k] = 0
            s["mp"] = A["_n"]; s["st"] = A.get("st", 0)
            if A["_rt"]: s["rt"] = round(sum(A["_rt"]) / len(A["_rt"]), 2)
            for k, kp in FRAC.items():
                tt = A.get("_t_" + k)
                if tt: s[kp] = round(A.get(k, 0) / tt * 100, 1)
            if A.get("du") is not None and A.get("_dl") is not None and (A["du"] + A["_dl"]): s["dup"] = round(A["du"] / (A["du"] + A["_dl"]) * 100, 1)
            if A.get("_gk"):
                for k in ("sv", "gc", "gp", "hc", "swp"):
                    if k in A: s[k] = round(A[k], 2) if isinstance(A[k], float) else A[k]
                if s.get("sv") is not None and s.get("gc") is not None and (s["sv"] + s["gc"]): s["svp"] = round(s["sv"] / (s["sv"] + s["gc"]) * 100, 1)
            sm = PSHOT.get(pid) or []
            if sm:
                p["sm"] = [x[:5] for x in sm]; s["hsh"] = sum(x[5] for x in sm)
                s["shdist"] = sum(x[6] for x in sm) / len(sm); s["shbox"] = sum(x[7] for x in sm) / len(sm) * 100
        build.derive(s, team)
        p["s"] = s; P[uid(pid)] = p; team["p"].append(uid(pid))
    for t in L["t"]: t["p"] = list(dict.fromkeys(t["p"]))
    build.radar([L], P)
    # vettori compatti con le stesse chiavi dei Top 5 (+ calci piazzati)
    nmin = sum(1 for p in P.values() if ((p.get("s") or {}).get("min") or 0) > 0)
    base = KEYS_FINAL.index("spsh")
    packed = {}
    for pid, p in P.items():
        pk = build.pack(p); v = pk.get("v") or []
        while len(v) < base: v.append(None)
        raw = pid - lid * LG.OFF if U else pid
        sp = teams.PSP.get(raw) or {}
        g = lambda kk, i: sp.get(kk, [0, 0.0, 0])[i]
        spl = [sp.get(kk, [0, 0.0, 0]) for kk in ("cor", "fk", "isp", "ti")]
        if pk.get("v"):
            v = v[:base] + [sum(x[0] for x in spl), sum(x[2] for x in spl), round(sum(x[1] for x in spl), 2), g("cor", 0), g("cor", 2), g("fk", 0), g("fk", 2), g("fkd", 0), g("fkd", 2), round(g("fk", 1), 2),
                            g("pen", 0), g("pen", 2), round(g("pen", 2) / g("pen", 0) * 100, 1) if g("pen", 0) else None]
            pk["v"] = v
        packed[str(pid)] = pk
    # storico: stringhe compatte come nei Top 5
    strs = []; idx = {}
    def si(x):
        if x is None: return None
        if x not in idx: idx[x] = len(strs); strs.append(x)
        return idx[x]
    for p in packed.values():
        if p.get("hi"): p["hi"] = [[r[0], si(r[1])] + r[2:13] + [si(r[13])] for r in p["hi"]][:14]
    # tabellone a eliminazione diretta (UEFA e playoff)
    KO = None
    po = lg.get("playoff") or {}
    if po.get("rounds"):
        KO = []
        for rd in po["rounds"]:
            mus = []
            for mu in rd.get("matchups") or []:
                if not mu: continue
                ms = [[x.get("matchId"), (x.get("home") or {}).get("id"), (x.get("away") or {}).get("id"), (x.get("home") or {}).get("score"), (x.get("away") or {}).get("score"), (x.get("status") or {}).get("utcTime"), 1 if (x.get("status") or {}).get("finished") else 0] for x in mu.get("matches") or []]
                ag = mu.get("aggregatedResult") or {}
                mus.append({"h": [mu.get("homeTeam"), mu.get("homeTeamId"), mu.get("homeTeam2"), mu.get("homeTeamId2")], "a": [mu.get("awayTeam"), mu.get("awayTeamId"), mu.get("awayTeam2"), mu.get("awayTeamId2")],
                            "w": mu.get("winner") or mu.get("aggregatedWinner"), "hs": mu.get("homeScore", ag.get("homeScore")), "as": mu.get("awayScore", ag.get("awayScore")), "m": ms, "dd": mu.get("drawDate")})
            KO.append([rd.get("stage"), mus])
        if U:
            for _, mus in KO:
                for mu in mus:
                    for side in ("h", "a"):
                        for i in (1, 3):
                            if mu[side][i]: mu[side][i] = uid(mu[side][i])
                    if mu["w"]: mu["w"] = uid(mu["w"]) if isinstance(mu["w"], int) else mu["w"]
                    for x in mu["m"]:
                        if x[1]: x[1] = uid(x[1])
                        if x[2]: x[2] = uid(x[2])
    Lout = {k: v for k, v in L.items()}
    Lout["tg"] = [[g[0], [[uid(r[0])] + r[1:] for r in g[1]]] for g in grp] if grp else None
    Lout["ko"] = KO
    pack = {"L": Lout, "P": packed, "S": strs, "TS": TS, "F": F, "M": Mc, "agg": datetime.datetime.now().strftime("%Y-%m-%d %H:%M")}
    cov = {"squadre": len(T), "giocatori": len(packed), "con_minuti": nmin,
           "con_scheda": sum(1 for pid in P if player_page(pid - lid * LG.OFF if U else pid)), "partite_giocate": sum(1 for r in F if r[7] == 1), "con_dettaglio": len(Mc)}
    pack["cov"] = cov
    return pack

def write(lid, pack):
    txt = json.dumps(pack, separators=(",", ":"), ensure_ascii=False)
    open(f"{PKD}/{lid}.json", "w").write(txt)
    return len(txt)

def main(only=None):
    ids = only or list(LG.XL)
    for lid in ids:
        t0 = time.time(); pk = build_pack(lid)
        if pk: n = write(lid, pk); print(lid, LG.XL[lid][0], pk["cov"], f"{n/1e6:.2f} MB", f"{time.time()-t0:.1f}s", flush=True)

if __name__ == "__main__":
    main([int(x) for x in sys.argv[1:]] or None)
