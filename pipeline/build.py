"""Costruisce data/app_data.json (compatto) dai file grezzi FotMob scaricati da fetch.py / fetch_history.py."""
import json, os, glob, math, re, datetime, sys
sys.path.insert(0, os.path.dirname(__file__))
import fetch
RAW = fetch.OUT
if not os.path.exists(f"{RAW}/league_55.json"):  # usa l'ultima cartella completa disponibile
    _c = sorted(d for d in glob.glob(f"{fetch.BASE}/*") if os.path.exists(f"{d}/league_53.json"))
    if _c: RAW = _c[-1]
H = "/workspace/football-app/data/history"
OUTF = "/workspace/football-app/data/app_data.json"
SEASON = "2026/2027"
LEAGUE_META = {55: ("Serie A", "Italia"), 47: ("Premier League", "Inghilterra"), 87: ("LaLiga", "Spagna"), 54: ("Bundesliga", "Germania"), 53: ("Ligue 1", "Francia")}

# id FotMob -> chiave breve
RAWMAP = {
 "goals":"g","expected_goals":"xg","expected_goals_on_target":"xgot","non_penalty_xg":"npxg","shots":"sh","ShotsOnTarget":"sot",
 "headed_shots":"hsh","goals_subtitle":"pg","assists":"a","expected_assists":"xa","successful_passes":"pas","successful_passes_accuracy":"pasp",
 "long_balls_accurate":"lb","long_ball_succeeeded_accuracy":"lbp","line_breaking_passes":"lbr","chances_created":"kp",
 "big_chance_created_team_title":"bcc","crosses_succeeeded":"cr","crosses_succeeeded_accuracy":"crp","dribbles_succeeded":"dr",
 "won_contest_subtitle":"drp","duel_won":"du","duel_won_percent":"dup","aerials_won":"ae","aerials_won_percent":"aep","touches":"to",
 "touches_opp_box":"tob","dispossessed":"dis","fouls_won":"fw","penalty_won_title":"pw","defensive_actions":"da",
 "matchstats.headers.tackles":"tk","interceptions":"int","fouls":"fo","recoveries":"rec","poss_won_att_3rd_team_title":"pwf",
 "dribbled_past":"dp","clearances":"clr","blocked_shots":"blk","clean_sheet_team_title":"cs","goals_conceded_while_on_pitch":"gaop",
 "expected_goals_against_while_on_pitch":"xgaop","penalty_conceded_title":"pc","yellow_cards":"yc","red_cards":"rc",
 "saves":"sv","save_percentage":"svp","goals_conceded":"gc","goals_prevented":"gp","error_led_to_goal":"err","keeper_high_claim":"hc",
 "keeper_sweeper":"swp","penalty_saves":"psv","penalty_goals_conceded":"pgc","penalty_save_percent":"psvp",
 "physical_metrics_distance_covered":"dist","physical_metrics_number_of_sprints":"spr","physical_metrics_running":"run",
 "physical_metrics_sprinting":"sprm","physical_metrics_topspeed":"tsp",
 "minutes_played":"min","matches_uppercase":"mp","player_started_matches":"st","rating":"rt",
}
PCT = {"pasp","lbp","crp","drp","dup","aep","svp","psvp"}

def num(v):
    if v is None: return None
    if isinstance(v,bool): return None
    if not isinstance(v,(int,float)):
        try: v = float(str(v).replace(",","").replace("%",""))
        except Exception: return None
    return int(v) if float(v).is_integer() else v

def parse_stats(fs):
    """statsSection + topStatCard -> dict chiave->valore totale."""
    out = {}
    if not fs: return out
    for g in (fs.get("statsSection") or {}).get("items", []):
        for i in g.get("items", []):
            k = RAWMAP.get(i["localizedTitleId"])
            if k and k not in out: out[k] = num(i.get("statValue"))
    for i in (fs.get("topStatCard") or {}).get("items", []):
        k = RAWMAP.get(i["localizedTitleId"])
        if k and out.get(k) is None: out[k] = num(i.get("statValue"))
    has = bool((fs.get("statsSection") or {}).get("items"))
    if has:  # FotMob omette i conteggi a zero
        for k in ["g","a","sh","sot","kp","bcc","dr","tob","dis","tk","int","fo","rec","pwf","dp","clr","blk","yc","rc","hsh","cr","ae","du","fw","lbr","lb","pas"]:
            if out.get(k) is None and k not in PCT: out[k] = 0
        if out.get("pg") is None: out["pg"] = 0
    return out

def heat(fs):
    c = ((fs or {}).get("heatmap") or {}).get("coordinates") or []
    if len(c) < 15: return None
    W, Hh = 12, 8; grid = [0]*(W*Hh)
    for p in c:
        x = min(W-1, max(0, int(p["x"]/105*W))); y = min(Hh-1, max(0, int(p["y"]/68*Hh)))
        grid[y*W+x] += 1
    m = max(grid) or 1
    return "".join(str(min(9, round(v/m*9))) for v in grid)

def shots(fs):
    out = []; dists = []; inbox = 0
    for s in (fs or {}).get("shotmap") or []:
        if s.get("isOwnGoal"): continue
        et = s.get("eventType")
        code = 0 if et == "Goal" else (3 if s.get("isBlocked") and not s.get("isOnTarget") else (1 if s.get("isOnTarget") else 2))
        x, y = s.get("x", 0), s.get("y", 0)
        out.append([round(x,1), round(y,1), round((s.get("expectedGoals") or 0)*100), code, 1 if s.get("situation")=="Penalty" else 0])
        dists.append(math.hypot(105-x, 34-y)); inbox += 1 if s.get("isFromInsideBox") else 0
    return out, (sum(dists)/len(dists) if dists else None), (inbox/len(out)*100 if out else None)

POS_IT = {"Keeper":"Portiere","Goalkeeper":"Portiere","Centre-Back":"Difensore centrale","Center Back":"Difensore centrale","Right-Back":"Terzino destro","Right Back":"Terzino destro",
 "Left-Back":"Terzino sinistro","Left Back":"Terzino sinistro","Right Wing-Back":"Esterno destro","Left Wing-Back":"Esterno sinistro","Right Wing Back":"Esterno destro","Left Wing Back":"Esterno sinistro",
 "Defensive Midfielder":"Mediano","Central Midfielder":"Centrocampista centrale","Attacking Midfielder":"Trequartista","Right Midfielder":"Centrocampista destro",
 "Left Midfielder":"Centrocampista sinistro","Right Winger":"Ala destra","Left Winger":"Ala sinistra","Striker":"Attaccante","Centre-Forward":"Centravanti"}
SHORT_IT = {"GK":"POR","CB":"DC","RB":"TD","LB":"TS","RWB":"ED","LWB":"ES","DM":"MED","CM":"CC","AM":"TRQ","RM":"CD","LM":"CS","RW":"AD","LW":"AS","ST":"ATT","CF":"CF"}
GROUP = {"keepers":"P","defenders":"D","midfielders":"C","attackers":"A"}
COUNTRY_IT = {}
try: COUNTRY_IT = json.load(open(os.path.join(os.path.dirname(__file__), "countries_it.json")))
except Exception: pass

def p90(v, mins):
    return None if v is None or not mins else v/mins*90

def r2(v, d=2):
    return None if v is None else round(v, d)

def team_stat_json(lg, name):
    for t in lg["stats"].get("teams", []):
        if t["name"] == name:
            j = fetch.get(t["fetchAllUrl"], f"{RAW}/tstat_{lg['details']['id']}_{name}.json")
            try: return {e["ParticipantId"] if "ParticipantId" in e else e["TeamId"]: e for e in j["TopLists"][0]["StatList"]}
            except Exception: return {}
    return {}

def main():
    fetch.probe()
    leagues = []; players = {}; cov = {}
    for lid, (lname, lcountry) in LEAGUE_META.items():
        try: lg = json.load(open(f"{RAW}/league_{lid}.json"))
        except Exception: continue
        poss = team_stat_json(lg, "possession_percentage_team")
        xga = team_stat_json(lg, "expected_goals_conceded_team")
        teams = []
        for row in lg["table"][0]["data"]["table"]["all"]:
            tid = row["id"]
            try: tm = json.load(open(f"{RAW}/team_{tid}.json"))
            except Exception: continue
            gf, ga = [int(x) for x in row["scoresStr"].split("-")]
            pe = poss.get(tid) or {}; xe = xga.get(tid) or {}
            team = {"id": tid, "n": row["name"], "sn": row.get("shortName") or row["name"], "rk": row["idx"], "pl": row["played"], "w": row["wins"], "d": row["draws"],
                    "l": row["losses"], "gf": gf, "ga": ga, "pts": row["pts"], "poss": num(pe.get("StatValue")),
                    "xga": num(xe.get("StatValue")), "col": None, "p": []}
            for grp in tm["squad"]["squad"]:
                if grp["title"] == "coach":
                    team["coach"] = grp["members"][0]["name"] if grp["members"] else None; continue
                for m in grp["members"]:
                    pid = m["id"]; f = f"{RAW}/player_{pid}.json"
                    try: j = json.load(open(f))
                    except Exception: j = None
                    p = build_player(m, j, grp["title"], lid, team)
                    if p is None: continue
                    players[pid] = p; team["p"].append(pid)
            teams.append(team)
        leagues.append({"id": lid, "n": lname, "c": lcountry, "t": teams})
    # percentili radar per campionato + gruppo ruolo
    radar(leagues, players)
    for L in leagues:
        ps = [players[p] for t in L["t"] for p in t["p"]]
        played = [p for p in ps if (p["s"].get("min") or 0) > 0]
        cov[L["n"]] = {"squadre": len(L["t"]), "giocatori_rosa": len(ps), "con_minuti": len(played),
                       "con_stat_avanzate": sum(1 for p in played if p["s"].get("pas") is not None or p["s"].get("sv") is not None),
                       "con_heatmap": sum(1 for p in played if p.get("hm")), "con_shotmap": sum(1 for p in played if p.get("sm")),
                       "con_storico": sum(1 for p in ps if p.get("hi"))}
    import stats_meta as SM
    strs = []; idx = {}
    def si(x):
        if x is None: return None
        if x not in idx: idx[x] = len(strs); strs.append(x)
        return idx[x]
    for p in players.values():
        if p.get("hi"):
            p["hi"] = [[r[0], si(r[1])] + r[2:13] + [si(r[13])] for r in p["hi"]]
    meta = {"agg": datetime.datetime.fromtimestamp(os.path.getmtime(f"{RAW}/league_55.json")).strftime("%Y-%m-%d %H:%M"), "stagione": SEASON, "fonte": "FotMob (fotmob.com), dati Opta", "copertura": cov,
            "groups": [[t, [list(x) for x in items]] for t, items in SM.G], "nd": SM.ND, "radar": {k: [l for _, l in v] for k, v in RADAR.items()}, "radarK": {k: [x for x, _ in v] for k, v in RADAR.items()}, "radarNote": SM.RADAR_NOTE, "minR": MINR}
    packed = {str(k): pack(v) for k, v in players.items()}
    if not players:
        raise SystemExit("ERRORE: nessun giocatore costruito, non sovrascrivo app_data.json")
    data = {"meta": meta, "keys": KEYS, "S": strs, "L": leagues, "P": packed}
    json.dump(data, open(OUTF, "w"), separators=(",", ":"), ensure_ascii=False)
    # versione leggera per la Page: storico solo stagioni dal 2019, senza giocatori mai scesi in campo nelle ultime stagioni
    slim = json.loads(json.dumps(data))
    for k, p in slim["P"].items():
        if p.get("hi"): p["hi"] = [r for r in p["hi"] if str(r[0])[:4] >= "2019"][:14]
        if p.get("sm"): p["sm"] = [r[:4] for r in p["sm"]]
    json.dump(slim, open(OUTF.replace("app_data", "page_data"), "w"), separators=(",", ":"), ensure_ascii=False)
    wd = "/workspace/football-app/webapp/data"; os.makedirs(wd, exist_ok=True)
    txt = json.dumps(data, separators=(",", ":"), ensure_ascii=False)
    open(f"{wd}/app_data.js", "w").write("window.APP_DATA=" + txt + ";")
    open(f"{wd}/app_data.json", "w").write(txt)
    print(json.dumps(cov, indent=1, ensure_ascii=False)); print("bytes", os.path.getsize(OUTF), os.path.getsize(OUTF.replace("app_data", "page_data")))

# chiavi statistiche finali, nell'ordine del vettore compatto
KEYS = ["min","mp","st","rt","g","pg","a","xg","npxg","xgot","xa","sh","sot","hsh","kp","bcc","pas","pasp","lb","lbp","lbr","cr","crp",
        "dr","drp","du","dup","ae","aep","to","tob","dis","fw","pw","da","tk","int","rec","pwf","dp","clr","blk","cs","gaop","xgaop","pc","fo","yc","rc",
        "sv","svp","gc","gp","err","hc","swp","psv","pgc","dist","spr","tsp",
        # derivate
        "g90","a90","ga90","npg90","xg90","npxg90","xa90","xgxa90","npxgxa90","xgsh","npxgsh","gmxg","npgmxg","amxa","xgotmxg","fineff","conv","sotp","shdist","shbox",
        "sh90","sot90","tob90","kp90","bcc90","lbr90","pas90","lb90","cr90","dr90","turn90","du90","ae90","da90","tk90","int90","tkint90","padj90","rec90","pwf90",
        "clr90","blk90","dp90","gaop90","xgaop90","xgaimp","fo90","risk90","sv90","gp90","gc90","csp","hc90","swp90","dist90","spr90","gashare","minga"]

def build_player(m, j, grp, lid, team):
    p = {"n": m.get("name"), "t": team["id"], "sh": m.get("shirtNumber"), "g": GROUP.get(grp, "C"), "b": m.get("dateOfBirth"),
         "nat": COUNTRY_IT.get(m.get("cname"), m.get("cname")), "h": m.get("height"), "s": {}}
    if not j: p["err"] = 1; return p
    info = {i.get("translationKey"): i.get("value") for i in j.get("playerInformation") or []}
    if info.get("height_sentencecase"): p["h"] = num(info["height_sentencecase"].get("numberValue"))
    foot = (info.get("preferred_foot") or {}).get("key"); p["ft"] = {"right": "Destro", "left": "Sinistro", "both": "Ambidestro"}.get(foot)
    mv = info.get("transfer_value") or next((i.get("value") for i in j.get("playerInformation") or [] if i.get("title") == "Market value"), None)
    if mv: p["mv"] = mv.get("fallback")
    ce = next((i.get("value") for i in j.get("playerInformation") or [] if i.get("title") == "Contract end"), None)
    if ce and isinstance(ce.get("fallback"), dict): p["ce"] = ce["fallback"].get("utcTime", "")[:10]
    bd = (j.get("birthDate") or {}).get("utcTime");  p["b"] = bd[:10] if bd else p["b"]
    if not team["col"]: team["col"] = ((j.get("primaryTeam") or {}).get("teamColors") or {}).get("color")
    pd = j.get("positionDescription") or {}
    prim = (pd.get("primaryPosition") or {}).get("label")
    p["pos"] = POS_IT.get(prim, prim)
    p["pp"] = [[SHORT_IT.get(x["strPosShort"]["label"], x["strPosShort"]["label"]), POS_IT.get(x["strPos"]["label"], x["strPos"]["label"]), x.get("occurences") or 0,
                round(x["pitchPositionData"]["right"], 3), round(x["pitchPositionData"]["top"], 3)] for x in pd.get("positions") or [] if x.get("pitchPositionData")]
    ss = j.get("statSeasons") or []
    fs = j.get("firstSeasonStats")
    ok = bool(ss) and ss[0]["seasonName"] == SEASON and ss[0]["tournaments"] and ss[0]["tournaments"][0]["tournamentId"] == lid
    s = {}
    if not ok and ss and ss[0]["seasonName"] == SEASON:
        ent = next((t for t in ss[0]["tournaments"] if t["tournamentId"] == lid), None)
        if ent:  # il primo torneo non è il campionato (es. trasferito): scarico la voce del campionato
            fs = fetch.get(f"https://www.fotmob.com/api/data/playerStats?playerId={j['id']}&seasonId={ent['entryId']}&isFirstSeason=false", f"{RAW}/pstat_{j['id']}_{lid}.json")
            ok = bool(fs)
    if ok:
        s = parse_stats(fs)
        h = heat(fs);  p["hm"] = h if h else None
        sm, dist, box = shots(fs)
        if sm: p["sm"] = sm
        s["shdist"] = dist; s["shbox"] = box
    ml = j.get("mainLeague") or {}
    if ml.get("leagueId") == lid and ml.get("season") == SEASON:
        for x in ml.get("stats", []):
            k = RAWMAP.get(x.get("localizedTitleId"))
            if k in ("min", "mp", "st", "rt", "g", "a", "yc", "rc") and s.get(k) is None: s[k] = num(x.get("value"))
        if s.get("st") is None:
            pass
    derive(s, team)
    p["s"] = s
    p["hi"] = history(j, lid)
    return p

def derive(s, team):
    mn = s.get("min") or 0
    g = lambda k: s.get(k)
    def put(k, v, d=2): s[k] = r2(v, d)
    if mn <= 0: return
    for k, src in [("g90","g"),("a90","a"),("xg90","xg"),("npxg90","npxg"),("xa90","xa"),("sh90","sh"),("sot90","sot"),("tob90","tob"),("kp90","kp"),
                   ("bcc90","bcc"),("lbr90","lbr"),("pas90","pas"),("lb90","lb"),("cr90","cr"),("dr90","dr"),("du90","du"),("ae90","ae"),("da90","da"),
                   ("tk90","tk"),("int90","int"),("rec90","rec"),("pwf90","pwf"),("clr90","clr"),("blk90","blk"),("dp90","dp"),("gaop90","gaop"),
                   ("xgaop90","xgaop"),("fo90","fo"),("sv90","sv"),("gp90","gp"),("gc90","gc"),("hc90","hc"),("swp90","swp"),("spr90","spr")]:
        if g(src) is not None: put(k, p90(g(src), mn))
    if g("dist") is not None: put("dist90", p90(g("dist"), mn) / 1000)  # km/90
    if g("g") is not None and g("a") is not None:
        put("ga90", p90(g("g") + g("a"), mn)); s["minga"] = round(mn / (g("g") + g("a"))) if (g("g") + g("a")) else None
        if team["gf"]: put("gashare", (g("g") + g("a")) / team["gf"] * 100, 1)
    npg = (g("g") - (g("pg") or 0)) if g("g") is not None else None
    if npg is not None: put("npg90", p90(npg, mn))
    if g("xg") is not None and g("xa") is not None: put("xgxa90", p90(g("xg") + g("xa"), mn))
    if g("npxg") is not None and g("xa") is not None: put("npxgxa90", p90(g("npxg") + g("xa"), mn))
    sh = g("sh") or 0
    if sh:
        if g("xg") is not None: put("xgsh", g("xg") / sh, 3)
        if g("npxg") is not None: put("npxgsh", g("npxg") / max(1, sh - (s.get("pens") or 0)), 3)
        if g("g") is not None: put("conv", g("g") / sh * 100, 1)
        if g("sot") is not None: put("sotp", g("sot") / sh * 100, 1)
        if g("g") is not None and g("xg") is not None: put("fineff", (g("g") - g("xg")) / sh, 3)
    if g("g") is not None and g("xg") is not None: put("gmxg", g("g") - g("xg"))
    if npg is not None and g("npxg") is not None: put("npgmxg", npg - g("npxg"))
    if g("a") is not None and g("xa") is not None: put("amxa", g("a") - g("xa"))
    if g("xgot") is not None and g("xg") is not None and sh: put("xgotmxg", g("xgot") - g("xg"))
    if g("shdist") is not None: put("shdist", g("shdist"), 1)
    if g("shbox") is not None: put("shbox", g("shbox"), 0)
    # palle perse = palla persa (dispossessed) + dribbling falliti
    if g("dis") is not None:
        failed = 0
        if g("dr") and g("drp"): failed = g("dr") / (g("drp") / 100) - g("dr")
        put("turn90", p90(g("dis") + failed, mn))
    if g("tk") is not None and g("int") is not None:
        ti = p90(g("tk") + g("int"), mn); put("tkint90", ti)
        if team.get("poss"): put("padj90", ti * 50 / (100 - team["poss"]))
    if g("xgaop90") is not None and team.get("xga") is not None and team["pl"]:
        put("xgaimp", team["xga"] / team["pl"] - s["xgaop90"])
    if g("fo") is not None:
        risk = (g("fo") or 0) + 2 * (g("yc") or 0) + 5 * (g("rc") or 0) + 0.5 * (g("dis") or 0)
        put("risk90", p90(risk, mn))
    if g("cs") is not None and g("mp"): put("csp", g("cs") / g("mp") * 100, 0)

def hist_row(fs, season, comp):
    st = parse_stats(fs)
    mn = st.get("min"); mp = st.get("mp")
    return [season, comp, mp, st.get("st"), mn, round(mn / mp) if mn and mp else None, st.get("g"), st.get("a"), st.get("yc"), st.get("rc"), st.get("rt"),
            st.get("xg"), st.get("xa")]

def history(j, lid):
    """Righe: [stagione, competizione, presenze, titolare, minuti, min/partita, gol, assist, gialli, rossi, voto, xG, xA]"""
    rows = []; seen = set()
    ch = ((j.get("careerHistory") or {}).get("careerItems") or {}).get("senior") or {}
    tmap = {}
    for se in ch.get("seasonEntries") or []:
        for ts in se.get("tournamentStats") or []:
            tmap.setdefault((ts.get("seasonName"), ts.get("leagueName")), se.get("team"))
    ss = j.get("statSeasons") or []
    for si, s in enumerate(ss):
        t0 = s["tournaments"][0] if s["tournaments"] else None
        if not t0: continue
        fs = None
        if si == 0 and t0["tournamentId"] == lid and s["seasonName"] == SEASON:
            fs = j.get("firstSeasonStats")
        else:
            f = f"{H}/{j['id']}_{s['seasonName'].replace('/', '-')}_{t0['tournamentId']}.json"
            if os.path.exists(f):
                try: fs = json.load(open(f))
                except Exception: fs = None
        if fs:
            rows.append(hist_row(fs, s["seasonName"], t0["name"]) + [tmap.get((s["seasonName"], t0["name"]))]); seen.add((s["seasonName"], t0["name"]))
    # resto da careerHistory (solo presenze/gol/assist/voto)
    for se in ch.get("seasonEntries") or []:
        for ts in se.get("tournamentStats") or []:
            if ts.get("isFriendly"): continue
            key = (ts.get("seasonName"), ts.get("leagueName"))
            if key in seen: continue
            seen.add(key)
            rows.append([ts.get("seasonName"), ts.get("leagueName"), num(ts.get("appearances")), None, None, None, num(ts.get("goals")), num(ts.get("assists")),
                         None, None, num((ts.get("rating") or {}).get("rating")), None, None, se.get("team")])
    rows.sort(key=lambda r: (str(r[0])[:4], r[2] or 0), reverse=True)
    for r in rows:
        if len(r) == 13: r.append(None)
    return rows[:40] or None

RADAR = {
 "A": [("npxg90","npxG/90"),("sh90","Tiri/90"),("tob90","Tocchi area/90"),("xa90","xA/90"),("kp90","Occ. create/90"),("dr90","Dribbling/90"),("pwf90","Recuperi alti/90"),("aep","Aerei %")],
 "C": [("npxgxa90","npxG+xA/90"),("kp90","Occ. create/90"),("lbr90","Pass. filtranti/90"),("pasp","Pass. %"),("dr90","Dribbling/90"),("padj90","PAdj Tkl+Int"),("rec90","Recuperi/90"),("dup","Duelli %")],
 "D": [("padj90","PAdj Tkl+Int"),("rec90","Recuperi/90"),("clr90","Respinte/90"),("aep","Aerei %"),("dup","Duelli %"),("lbr90","Pass. filtranti/90"),("pasp","Pass. %"),("lb90","Lanci riusciti/90")],
 "P": [("svp","Parate %"),("gp90","Gol evitati/90"),("sv90","Parate/90"),("hc90","Uscite alte/90"),("swp90","Uscite libero/90"),("pasp","Pass. %"),("lb90","Lanci riusciti/90")],
}
MINR = 270

def radar(leagues, players):
    for L in leagues:
        ps = [players[p] for t in L["t"] for p in t["p"]]
        for grp, axes in RADAR.items():
            pool = [p for p in ps if p["g"] == grp and (p["s"].get("min") or 0) >= MINR]
            for p in [p for p in ps if p["g"] == grp and (p["s"].get("min") or 0) > 0]:
                vals = []
                for k, _ in axes:
                    v = p["s"].get(k); arr = [q["s"].get(k) for q in pool if q["s"].get(k) is not None]
                    if v is None or len(arr) < 5: vals.append(None); continue
                    below = sum(1 for a in arr if a < v); eq = sum(1 for a in arr if a == v)
                    vals.append(round((below + 0.5 * eq) / len(arr) * 100))
                p["r"] = vals
                p["rn"] = len(pool)

def pack(p):
    s = p.pop("s")
    def rr(x):
        if isinstance(x, float):
            x = round(x, 3 if abs(x) < 1 else 2)
            return int(x) if x == int(x) else x
        return x
    p["v"] = [None if s.get(k) is None else rr(s[k]) for k in KEYS]
    while p["v"] and p["v"][-1] is None: p["v"].pop()
    return {k: v for k, v in p.items() if v not in (None, [], "")}

if __name__ == "__main__": main()
