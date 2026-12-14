"""Costruisce i file compatti dell'archivio: webapp/data/archive/<stagione>/<lega>.json + index.json.
Sorgenti (solo box): data/archive_raw/<stagione>/<lega>/ (league.json, lb/*.json, m/<id>.json righe compatte delle partite).
Le righe per partita restano solo sul box (data/archive_box/<stagione>/<lega>.json), non vengono pubblicate.
Uso: python pipeline/archive_build.py            (tutte le stagioni presenti in data/archive_raw)
     python pipeline/archive_build.py 2025-26    (solo una stagione)"""
import json, os, sys, glob, gzip, time, collections
sys.path.insert(0, os.path.dirname(__file__))
import archive_common as A

BOX = f"{A.ROOT}/data/archive_box"

# ---------- colonne giocatore ----------
# (chiave archivio, lista classifica, modo)  modo: "val" = StatValue, "sub" = SubStatValue, "min"/"mp" = MinutesPlayed/MatchesPlayed
LB_PLAYER = [
    ("min", "mins_played", "min"), ("mp", "mins_played", "mp"),
    ("g", "goals", "val"), ("gp", "goals", "sub"), ("a", "goal_assist", "val"), ("rt", "rating", "val"),
    ("xg", "expected_goals", "val"), ("xgot", "expected_goalsontarget", "val"), ("xa", "expected_assists", "val"),
    ("sh90", "total_scoring_att", "val"), ("sot90", "ontarget_scoring_att", "val"),
    ("pas90", "accurate_pass", "val"), ("pasp", "accurate_pass", "sub"),
    ("lb90", "accurate_long_balls", "val"), ("kp", "total_att_assist", "val"), ("bcc", "big_chance_created", "val"),
    ("bcm", "big_chance_missed", "val"), ("lbr90", "lbp_total", "val"),
    ("dr90", "won_contest", "val"), ("drp", "won_contest", "sub"),
    ("tk90", "total_tackle", "val"), ("int90", "interception", "val"), ("clr90", "effective_clearance", "val"),
    ("blk90", "outfielder_block", "val"), ("rec90", "ball_recovery", "val"), ("da90", "defensive_contributions", "val"),
    ("pwf90", "poss_won_att_3rd", "val"), ("fo90", "fouls", "val"),
    ("yc", "yellow_card", "val"), ("rc", "red_card", "val"), ("pw", "penalty_won", "val"), ("pc", "penalty_conceded", "val"),
    ("cs", "clean_sheet", "val"), ("gc90", "goals_conceded", "val"),
    ("sv90", "saves", "val"), ("svp", "_save_percentage", "val"), ("gp_", "_goals_prevented", "val"),
]
# totali di conteggio ricavati dal valore per 90 e dai minuti (il campo secondario non è sempre il totale)
PER90_TOTALS = {"sh90": "sh", "sot90": "sot", "pas90": "pas", "lb90": "lb", "dr90": "dr", "tk90": "tk", "int90": "int",
                "clr90": "clr", "blk90": "blk", "rec90": "rec", "da90": "da", "pwf90": "pwf", "fo90": "fo", "gc90": "gc", "sv90": "sv", "lbr90": "lbr"}
# liste che contengono solo chi ha valore > 0: l'assenza vale 0 (se la lista esiste per la stagione)
ZERO_IF_ABSENT = {"g", "a", "yc", "rc", "pw", "pc", "cs", "gp", "kp", "bcc", "bcm"}

# statistiche per partita (chiave FotMob) -> colonna; valori con totale: si somma il valore (riusciti)
MATCH_PLAYER = [
    ("minutes_played", "min"), ("goals", "g"), ("assists", "a"), ("expected_goals", "xg"), ("expected_goals_non_penalty", "npxg"),
    ("expected_goals_on_target_variant", "xgot"), ("expected_assists", "xa"), ("total_shots", "sh"), ("ShotsOnTarget", "sot"),
    ("chances_created", "kp"), ("big_chance_created_team_title", "bcc"), ("accurate_passes", "pas"), ("long_balls_accurate", "lb"),
    ("accurate_crosses", "cr"), ("line_breaking_passes", "lbr"), ("touches", "to"), ("touches_opp_box", "tob"),
    ("dribbles_succeeded", "dr"), ("duel_won", "du"), ("aerials_won", "ae"), ("ground_duels_won", "gdu"),
    ("matchstats.headers.tackles", "tk"), ("interceptions", "int"), ("clearances", "clr"), ("shot_blocks", "blk"), ("recoveries", "rec"),
    ("defensive_actions", "da"), ("dispossessed", "dis"), ("dribbled_past", "dp"), ("fouls", "fo"), ("was_fouled", "fw"),
    ("saves", "sv"), ("goals_conceded", "gc"), ("goals_prevented", "gpv"),
]
MATCH_TOTALS = {"accurate_passes": "pas_att", "dribbles_succeeded": "dr_att", "aerials_won": "ae_att", "ground_duels_won": "gdu_att"}
RATING = "rating_title"

TEAM_LB = [
    ("rt", "rating_team", "val"), ("poss", "possession_percentage_team", "val"), ("xg", "expected_goals_team", "val"),
    ("xga", "expected_goals_conceded_team", "val"), ("xgd", "_xg_diff_team", "val"), ("cor", "corner_taken_team", "val"),
    ("sot", "ontarget_scoring_att_team", "val"), ("bc", "big_chance_team", "val"), ("apas", "accurate_pass_team", "val"),
    ("tk", "total_tackle_team", "val"), ("int", "interception_team", "val"), ("sv", "saves_team", "val"),
    ("spg", "_set_piece_goals_team", "val"), ("spga", "_set_piece_goals_conceded_team", "val"), ("fo", "fk_foul_lost_team", "val"),
    ("yc", "total_yel_card_team", "val"), ("rc", "total_red_card_team", "val"), ("tob", "touches_in_opp_box_team", "val"),
    ("cs", "clean_sheet_team", "val"),
]
MATCH_TEAM = ["BallPossesion", "expected_goals", "expected_goals_non_penalty", "expected_goals_on_target", "total_shots", "ShotsOnTarget",
              "shots_inside_box", "big_chance", "passes", "accurate_passes", "corners", "fouls", "yellow_cards", "red_cards",
              "matchstats.headers.tackles", "interceptions", "clearances", "keeper_saves", "touches_opp_box", "Offsides"]

def num(x):
    if x is None: return None
    if isinstance(x, (int, float)): return x
    try: return float(str(x).replace(",", "."))
    except Exception: return None

def rnd(x, n=2):
    if x is None: return None
    x = round(float(x), n)
    return int(x) if x == int(x) and n <= 2 and abs(x) < 1e15 and float(x).is_integer() else x

def lb_rows(lbd, name):
    j = A.load_json(f"{lbd}/{name}.json")
    if not j: return None
    try: return j["TopLists"][0]["StatList"]
    except Exception: return None

def score_pair(s):
    try:
        a, b = str(s).replace("–", "-").split("-"); return int(a.strip()), int(b.strip())
    except Exception: return None, None

def build_one(key, lid, log=print):
    base = f"{A.RAW}/{key}/{lid}"
    meta = A.load_json(f"{base}/league.json")
    if not meta: return None
    lbd = f"{base}/lb"
    label = meta["label"]
    gaps = ["heatmap"]     # mappe di calore di stagione: non recuperabili per le stagioni passate
    notes = []

    # ---------- partite ----------
    fixtures = meta["fixtures"]
    mfiles = {os.path.basename(f)[:-5]: f for f in glob.glob(f"{base}/m/*.json")}
    matches = []
    for fx in fixtures:
        st = fx.get("status") or {}
        hg, ag = score_pair(st.get("scoreStr")) if st.get("finished") else (None, None)
        matches.append({"id": int(fx["id"]), "rd": fx.get("roundName", fx.get("round")), "utc": st.get("utcTime"),
                        "h": int(fx["home"]["id"]), "a": int(fx["away"]["id"]), "hg": hg, "ag": ag,
                        "fin": 1 if st.get("finished") else 0, "canc": 1 if st.get("cancelled") else 0})
    finished = [m for m in matches if m["fin"] and not m["canc"]]
    loaded = {}
    for m in finished:
        j = A.load_json(mfiles.get(str(m["id"]), ""))
        if j and not j.get("missing"): loaded[m["id"]] = j
    n_fin, n_det = len(finished), len(loaded)
    detail_ok = n_fin > 0 and n_det >= 0.98 * n_fin

    # ---------- aggregati dalle partite ----------
    P = collections.defaultdict(lambda: collections.defaultdict(float))
    Pcnt = collections.defaultdict(lambda: collections.Counter())
    names, pos, teams_of = {}, {}, collections.defaultdict(collections.Counter)
    rating_w = collections.defaultdict(lambda: [0.0, 0.0])
    team_match = collections.defaultdict(lambda: collections.defaultdict(float)); team_match_n = collections.Counter()
    xg_player_rows = 0; player_rows = 0
    permatch_rows = []
    for mid, j in loaded.items():
        starters = set(j.get("starters") or [])
        for pid, nm in (j.get("names") or {}).items(): names.setdefault(int(pid), nm)
        for pid, ps in (j.get("pos") or {}).items():
            if ps is not None: pos.setdefault(int(pid), ps)
        for pid, (tid, st) in (j.get("players") or {}).items():
            pid = int(pid); player_rows += 1
            if "expected_goals" in st: xg_player_rows += 1
            d = P[pid]; Pcnt[pid]["mp"] += 1
            if pid in starters: Pcnt[pid]["st"] += 1
            if tid: teams_of[pid][int(tid)] += 1
            mins = num(st.get("minutes_played")) or 0
            for src, dst in MATCH_PLAYER:
                v = st.get(src)
                if isinstance(v, list): v = v[0]
                v = num(v)
                if v is not None: d[dst] += v
                if isinstance(st.get(src), list) and src in MATCH_TOTALS:
                    t = num(st[src][1])
                    if t is not None: d[MATCH_TOTALS[src]] += t
            r = num(st.get(RATING))
            if r is not None and mins > 0: rating_w[pid][0] += r * mins; rating_w[pid][1] += mins
            row = [mid, pid, tid, 1 if pid in starters else 0]
            permatch_rows.append((row, st))
        # squadre
        ts = j.get("teamstats") or {}
        xh = num(ts["expected_goals"][0]) if isinstance(ts.get("expected_goals"), list) and len(ts["expected_goals"]) == 2 else None
        xa_ = num(ts["expected_goals"][1]) if isinstance(ts.get("expected_goals"), list) and len(ts["expected_goals"]) == 2 else None
        if xh is not None and xa_ is not None and j.get("home") and j.get("away"):
            team_match[int(j["home"])]["__xga"] += xa_; team_match[int(j["away"])]["__xga"] += xh
        for side, tid in (("h", j.get("home")), ("a", j.get("away"))):
            if not tid: continue
            idx = 0 if side == "h" else 1
            team_match_n[int(tid)] += 1
            for k in MATCH_TEAM:
                v = ts.get(k)
                if isinstance(v, list) and len(v) == 2:
                    x = num(v[idx])
                    if x is not None: team_match[int(tid)][k] += x
    xg_cov = (xg_player_rows / player_rows) if player_rows else 0.0

    # ---------- giocatori: classifiche ----------
    players = {}
    lb_lists = {}
    for col, lst, mode in LB_PLAYER:
        if lst not in lb_lists: lb_lists[lst] = lb_rows(lbd, lst)
    for lst, rows in lb_lists.items():
        if rows is None: continue
        for r in rows:
            pid = r.get("ParticiantId")
            if not pid: continue
            p = players.setdefault(int(pid), {"n": r.get("ParticipantName"), "t": r.get("TeamId"), "tn": r.get("TeamName"), "pos": (r.get("Positions") or [None])[0]})
    lb_vals = collections.defaultdict(dict)
    for col, lst, mode in LB_PLAYER:
        rows = lb_lists.get(lst)
        if rows is None: continue
        for r in rows:
            pid = r.get("ParticiantId")
            if not pid: continue
            v = {"val": r.get("StatValue"), "sub": r.get("SubStatValue"), "min": r.get("MinutesPlayed"), "mp": r.get("MatchesPlayed")}[mode]
            lb_vals[int(pid)][col] = num(v)
    # giocatori presenti solo nelle partite
    for pid in P:
        if pid not in players:
            t = teams_of[pid].most_common(1)
            players[pid] = {"n": names.get(pid), "t": t[0][0] if t else None, "tn": None, "pos": pos.get(pid)}

    xg_lists_ok = lb_lists.get("expected_goals") is not None and len(lb_lists.get("expected_goals") or []) >= 0.3 * max(1, len(lb_lists.get("mins_played") or []))
    xg_matches_ok = detail_ok and xg_cov >= 0.25   # le righe giocatore con xG sono ~45% anche dove l'xG c'è (il resto sono presenze senza tiri)
    xg_ok = xg_lists_ok or xg_matches_ok
    if not xg_ok: gaps.append("xg")

    pcols = ["id", "n", "t", "pos", "mp", "st", "min", "rt", "g", "gp", "a", "xg", "npxg", "xgot", "xa", "sh", "sot", "kp", "bcc", "bcm",
             "pas", "pas_att", "pasp", "lb", "cr", "lbr", "to", "tob", "dr", "dr_att", "du", "ae", "ae_att", "gdu", "gdu_att",
             "tk", "int", "clr", "blk", "rec", "da", "dis", "dp", "fo", "fw", "yc", "rc", "pw", "pc", "cs", "gc", "sv", "svp", "gpv", "teams"]
    prows = []
    for pid in sorted(players, key=lambda x: -(lb_vals[x].get("min") or P[x].get("min", 0) or 0)):
        info = players[pid]; lbv = lb_vals.get(pid, {}); mv = P.get(pid, {})
        mins = lbv.get("min") if lbv.get("min") is not None else (mv.get("min") if detail_ok else None)
        row = {"id": pid, "n": info.get("n") or names.get(pid), "t": info.get("t"), "pos": info.get("pos") if info.get("pos") is not None else pos.get(pid)}
        # presenze / titolare
        row["mp"] = lbv.get("mp") if lbv.get("mp") is not None else (Pcnt[pid]["mp"] if detail_ok and pid in Pcnt else None)
        row["st"] = Pcnt[pid]["st"] if (detail_ok and pid in Pcnt) else None
        row["min"] = mins
        # voto: classifica, altrimenti media pesata sui minuti dalle partite
        row["rt"] = lbv.get("rt") if lbv.get("rt") is not None else (round(rating_w[pid][0] / rating_w[pid][1], 2) if rating_w[pid][1] else None)
        # valori dalle classifiche
        for col in ("g", "gp", "a", "yc", "rc", "pw", "pc", "cs", "pasp", "svp"):
            v = lbv.get(col)
            if v is None and col in ZERO_IF_ABSENT and lbv.get("min") is not None:
                lst = next(l for c, l, m in LB_PLAYER if c == col)
                if lb_lists.get(lst) is not None: v = 0
            row[col] = v
        row["gpv"] = lbv.get("gp_")
        for col in ("xg", "xgot", "xa"):
            row[col] = lbv.get(col)
        # xG/xA/xGOT: la somma dalle partite coincide con le schede giocatore; le classifiche di stagione usano valori diversi -> preferisci le partite
        if detail_ok and pid in Pcnt:
            for col in ("xg", "xgot", "xa"):
                if col in mv: row[col] = rnd(mv[col], 2)
        # totali di conteggio: somma dalle partite se i dettagli sono completi (esatti), altrimenti valore per 90 x minuti dalle classifiche
        use_match = detail_ok and pid in Pcnt
        for c90, tot in PER90_TOTALS.items():
            if use_match and tot in mv:
                row[tot] = rnd(mv[tot], 0)
            elif use_match:
                row[tot] = 0
            else:
                v = lbv.get(c90)
                row[tot] = rnd(v * mins / 90.0, 0) if (v is not None and mins) else None
        for col in ("kp", "bcc", "bcm"):
            if use_match:
                row[col] = int(mv.get(col, 0))
            else:
                v = lbv.get(col)
                if v is None and lbv.get("min") is not None:
                    lst = next(l for c, l, m in LB_PLAYER if c == col)
                    if lb_lists.get(lst) is not None: v = 0
                row[col] = v
        if use_match:
            for dst in ("npxg", "to", "tob", "cr", "du", "ae", "gdu", "dis", "dp", "fw", "pas_att", "dr_att", "ae_att", "gdu_att"):
                row[dst] = rnd(mv.get(dst), 2) if dst in mv else (0 if dst not in ("npxg",) else None)
            if row.get("g") is None and "g" in mv: row["g"] = int(mv["g"])
            if row.get("a") is None and "a" in mv: row["a"] = int(mv["a"])
            if row.get("xg") is None and "xg" in mv: row["xg"] = rnd(mv["xg"], 2)
            if row.get("xa") is None and "xa" in mv: row["xa"] = rnd(mv["xa"], 2)
            if row.get("xgot") is None and "xgot" in mv: row["xgot"] = rnd(mv["xgot"], 2)
        # xG non disponibile
        if not xg_ok:
            for c in ("xg", "npxg", "xgot", "xa"): row[c] = None
        elif row.get("xg") is None and lbv.get("min") is not None and xg_lists_ok:
            row["xg"] = 0
        tl = teams_of.get(pid)
        row["teams"] = sorted(tl) if tl and len(tl) > 1 else None
        if row["t"] is None and tl: row["t"] = tl.most_common(1)[0][0]
        prows.append([row.get(c) for c in pcols])

    # ---------- squadre ----------
    table = meta.get("table") or []
    teams = {}
    for r in table:
        teams[int(r["id"])] = {"n": r.get("name"), "rk": r.get("idx"), "pl": r.get("played"), "w": r.get("wins"), "d": r.get("draws"),
                               "l": r.get("losses"), "pts": r.get("pts"), "gf": None, "ga": None, "sc": r.get("scoresStr")}
        try:
            gf, ga = str(r.get("scoresStr")).split("-"); teams[int(r["id"])]["gf"] = int(gf); teams[int(r["id"])]["ga"] = int(ga)
        except Exception: pass
    tlb = {}
    for col, lst, mode in TEAM_LB:
        rows = lb_rows(lbd, lst)
        if rows is None: continue
        for r in rows:
            tid = r.get("TeamId")
            if not tid: continue
            teams.setdefault(int(tid), {"n": r.get("ParticipantName")})
            tlb.setdefault(int(tid), {})[col] = num(r.get("StatValue"))
            if col == "poss": pass
    tcols = ["id", "n", "rk", "pl", "w", "d", "l", "pts", "gf", "ga", "rt", "poss", "xg", "xga", "xgd", "cor", "sot", "sh", "bc", "apas",
             "tk", "int", "clr", "sv", "spg", "spga", "fo", "yc", "rc", "tob", "cs", "xgf_m", "xga_m"]
    trows = []
    for tid in sorted(teams, key=lambda x: (teams[x].get("rk") or 999)):
        t = dict(teams[tid]); t["id"] = tid; t.update(tlb.get(tid, {}))
        tm = team_match.get(tid, {})
        if detail_ok and team_match_n.get(tid):
            for src, dst in (("total_shots", "sh"), ("clearances", "clr")):
                if src in tm: t[dst] = rnd(tm[src], 0)
            if "expected_goals" in tm:
                # xG per partita dalle statistiche di squadra (somma) come riserva
                t["xgf_m"] = rnd(tm["expected_goals"], 2)
                if "__xga" in tm: t["xga_m"] = rnd(tm["__xga"], 2)
            # senza classifiche di stagione: xG/xGA di squadra dalle statistiche delle partite
            if t.get("xg") is None and t.get("xgf_m") is not None: t["xg"] = t["xgf_m"]
            if t.get("xga") is None and t.get("xga_m") is not None: t["xga"] = t["xga_m"]
            if t.get("xgd") is None and t.get("xg") is not None and t.get("xga") is not None: t["xgd"] = rnd(t["xg"] - t["xga"], 2)
        if not xg_ok:
            for c in ("xg", "xga", "xgd", "xgf_m"): t[c] = None
        trows.append([t.get(c) for c in tcols])

    # ---------- partite / titolari ----------
    mk = ["id", "rd", "utc", "h", "a", "hg", "ag", "fin"]
    mrows = [[m[k] for k in mk] for m in matches]
    starters = []
    for m in matches:
        j = loaded.get(m["id"])
        starters.append(sorted(j.get("starters") or []) if j and j.get("starters") else None)
    if not any(v is not None for v in lb_lists.values()):
        notes.append("classifiche di stagione non disponibili: totali ricavati dalle partite; voto = media pesata sui minuti; cartellini, rigori e clean sheet n.d.")
        gaps += ["cartellini", "rigori", "clean sheet"]
    if not detail_ok: notes.append(f"dettagli partita: {n_det}/{n_fin}")
    if not all(starters[i] for i, m in enumerate(matches) if m["fin"] and not m["canc"]) and detail_ok:
        miss = sum(1 for i, m in enumerate(matches) if m["fin"] and not m["canc"] and not starters[i])
        if miss: notes.append(f"formazioni mancanti: {miss}")

    out = {
        "v": 1, "lid": lid, "name": A.comp_name(lid), "season": label, "key": key,
        "ids": "fotmob", "app_id_shift": (lid * A.OFF) if lid in A.UEFA else 0,
        "built": time.strftime("%Y-%m-%d %H:%M"),
        "cov": {"matches": len(matches), "finished": n_fin, "details": n_det, "players": len(prows), "teams": len(trows),
                "xg_match_coverage": round(xg_cov, 3), "leaderboards": sum(1 for v in lb_lists.values() if v is not None)},
        "nd": sorted(set(gaps)), "notes": notes,
        "players": {"cols": pcols, "rows": prows},
        "teams": {"cols": tcols, "rows": trows},
        "matches": {"cols": mk, "rows": mrows},
        "starters": starters,
    }
    A.atomic_json(f"{A.ARCH}/{key}/{lid}.json", out)
    # righe per partita: solo sul box
    if permatch_rows:
        keys = sorted({k for _, st in permatch_rows for k in st})
        rows = []
        for (mid, pid, tid, stt), st in permatch_rows:
            rows.append([mid, pid, tid, stt] + [ (st[k][0] if isinstance(st.get(k), list) else st.get(k)) if k in st else None for k in keys])
        A.atomic_json(f"{BOX}/{key}/{lid}.json", {"lid": lid, "key": key, "cols": ["match", "player", "team", "starter"] + keys, "rows": rows})
    return out

def build_index():
    seasons = collections.OrderedDict()
    files = sorted(glob.glob(f"{A.ARCH}/*/*.json"))
    for f in files:
        key = f.split("/")[-2]
        j = A.load_json(f)
        if not j: continue
        raw = os.path.getsize(f); gz = len(gzip.compress(open(f, "rb").read(), 9))
        s = seasons.setdefault(key, {"key": key, "labels": {}, "competitions": []})
        s["labels"][str(j["lid"])] = j["season"]
        s["competitions"].append({"lid": j["lid"], "name": j["name"], "season": j["season"], "file": f"archive/{key}/{j['lid']}.json",
                                  "bytes": raw, "gz": gz, "nd": j.get("nd", []), "cov": j.get("cov", {})})
    idx = {"v": 1, "built": time.strftime("%Y-%m-%d %H:%M"),
           "note": "Archivio stagioni passate. Gli id sono quelli originali FotMob. Nell'app le coppe UEFA (42, 73, 10216) usano id spostati: id_app = lega*10000000 + id_fotmob (campo app_id_shift di ogni file).",
           "idmap": {"uefa": sorted(A.UEFA), "offset": A.OFF, "rule": "id_app = lid*10000000 + id_fotmob per lid in uefa; altrimenti id_app = id_fotmob"},
           "seasons": []}
    for key, s in seasons.items():
        s["gz_total"] = sum(c["gz"] for c in s["competitions"]); s["bytes_total"] = sum(c["bytes"] for c in s["competitions"])
        idx["seasons"].append(s)
    A.atomic_json(f"{A.ARCH}/index.json", idx, compact=False)
    return idx

if __name__ == "__main__":
    only = sys.argv[1] if len(sys.argv) > 1 else None
    for sd in sorted(glob.glob(f"{A.RAW}/*")):
        key = os.path.basename(sd)
        if only and key != only: continue
        for ld in sorted(glob.glob(f"{sd}/*")):
            lid = int(os.path.basename(ld))
            o = build_one(key, lid)
            if o: print(key, lid, o["name"], o["cov"], "nd", o["nd"], o["notes"], flush=True)
    idx = build_index()
    for s in idx["seasons"]:
        print("stagione", s["key"], "competizioni", len(s["competitions"]), "gz KB", s["gz_total"] // 1024, "raw KB", s["bytes_total"] // 1024)
