"""Statistiche squadra (base + avanzate) dai dettagli partita FotMob e dalle classifiche squadra FotMob.
Post-elaborazione: aggiunge "TS" e i metadati squadra a data/app_data.json e riscrive i file della web app."""
import json, os, glob, sys, re
sys.path.insert(0, os.path.dirname(__file__))
import fetch, build
MD = "/workspace/football-app/data/matches"
APP = "/workspace/football-app/data/app_data.json"; WD = "/workspace/football-app/webapp/data"

def n(v):
    if v is None: return None
    m = re.match(r"\s*(-?[\d.]+)", str(v)); return float(m.group(1)) if m else None

SK = {"BallPossesion": "poss", "expected_goals": "xg", "expected_goals_non_penalty": "npxg", "expected_goals_on_target": "xgot", "expected_goals_open_play": "xgop",
      "expected_goals_set_play": "xgsp", "total_shots": "sh", "ShotsOnTarget": "sot", "shots_inside_box": "shib", "shots_woodwork": "wood", "big_chance": "bc",
      "big_chance_missed_title": "bcm", "passes": "pas", "accurate_passes": "apas", "long_balls_accurate": "lb", "accurate_crosses": "cr", "touches_opp_box": "tob",
      "corners": "cor", "Offsides": "off", "matchstats.headers.tackles": "tk", "interceptions": "int", "clearances": "clr", "keeper_saves": "sv",
      "duel_won": "du", "aerials_won": "ae", "dribbles_succeeded": "dr", "fouls": "fo", "yellow_cards": "yc", "red_cards": "rc", "shot_blocks": "blk"}

# situazioni tiro FotMob -> calci piazzati
SPK = {"FromCorner": "cor", "FreeKick": "fk", "SetPiece": "isp", "ThrowInSetPiece": "ti", "Penalty": "pen"}
SPN = {"cor": "da calcio d'angolo", "fk": "su punizione diretta", "isp": "da punizione indiretta / altre palle inattive", "ti": "da rimessa laterale", "pen": "su rigore"}
PSP = {}  # statistiche giocatore da palla inattiva

def pois_bin(xgs):
    d = [1.0]
    for p in xgs:
        p = min(max(p, 0), 0.99); nd = [0.0] * (len(d) + 1)
        for k, v in enumerate(d): nd[k] += v * (1 - p); nd[k + 1] += v * p
        d = nd
    return d

def xpts(h, a):
    dh, da = pois_bin(h), pois_bin(a); pw = pd = 0.0
    for i, x in enumerate(dh):
        for j, y in enumerate(da):
            if i > j: pw += x * y
            elif i == j: pd += x * y
    pl = 1 - pw - pd
    return 3 * pw + pd, 3 * pl + pd

def match_rows(mid):
    try: j = json.load(open(f"{MD}/{mid}.json"))
    except Exception: return None
    c = j.get("content") or {}; seen = {}
    for per in (((c.get("stats") or {}).get("Periods") or {}).get("All") or {}).get("stats") or []:
        for s in per.get("stats") or []:
            k = SK.get(s.get("key")); v = s.get("stats")
            if k and v and v[0] is not None and k not in seen: seen[k] = (n(v[0]), n(v[1]))
            if s.get("key") == "accurate_passes" and v and v[0] is not None:
                seen["pasp"] = tuple(n(re.search(r"\((\d+)%\)", str(x)).group(1)) if re.search(r"\((\d+)%\)", str(x)) else None for x in v)
    hid = (j.get("general") or {}).get("homeTeam", {}).get("id")
    hx, ax = [], []; sp = ([], [])
    shots = (c.get("shotmap") or {}).get("shots") or []
    for s in shots:
        if s.get("isOwnGoal"): continue
        (hx if s.get("teamId") == hid else ax).append(s.get("expectedGoals") or 0)
        kk = SPK.get(s.get("situation")); row = (kk, s.get("expectedGoals") or 0, s.get("eventType") == "Goal", s.get("playerId"))
        sp[0 if s.get("teamId") == hid else 1].append(row)
        # punizione diretta (stima): tiro da situazione punizione, di piede, da fuori area
        if kk == "fk" and s.get("shotType") in ("RightFoot", "LeftFoot") and not s.get("isFromInsideBox"):
            sp[0 if s.get("teamId") == hid else 1].append(("fkd",) + row[1:])
    return seen, hx, ax, sp, bool(shots)

RAD = [("xg_pm", "xG/partita", 0), ("xga_pm", "xGA/partita", 1), ("sh_pm", "Tiri/partita", 0), ("poss_pm", "Possesso", 0), ("pasp_pm", "Precisione pass.", 0),
       ("hrec_pm", "Recuperi alti/partita", 0), ("ppda", "PPDA", 1), ("bc_pm", "Grandi occ./partita", 0), ("xpts_pm", "xPts/partita", 0)]

def league_ts(L, lg, frows, TS):
    """statistiche squadra di un campionato: L = lega (con t), lg = json lega FotMob, frows = righe F, TS = dict di uscita."""
    lid = L["id"]
    extra = {k: build.team_stat_json(lg, k) for k in ["rating_team", "poss_won_att_3rd_team", "_set_piece_goals_team", "_set_piece_goals_conceded_team",
                                                       "penalty_won_team", "penalty_conceded_team", "clean_sheet_team"]}
    acc = {t["id"]: {"spf": {}, "spa": {}, "spn": 0, "f": {}, "a": {}, "cnt": {}, "res": [], "xp": 0.0, "ha": {"h": [0]*7, "a": [0]*7}, "xgf": 0.0, "xga": 0.0, "nshot": 0} for t in L["t"]}
    fx = sorted([r for r in frows if r[7] == 1], key=lambda r: r[2] or "")
    for r in fx:
        mid, _, ut, h, a, hs, as_, _ = r
        mr = match_rows(mid)
        for tid, side, gf, ga, opp in ((h, 0, hs, as_, a), (a, 1, as_, hs, h)):
            if tid not in acc: continue
            A = acc[tid]; pts = 3 if gf > ga else (1 if gf == ga else 0)
            A["res"].append([mid, opp, 1 - side, gf, ga, "V" if pts == 3 else ("N" if pts == 1 else "P")])
            hk = "h" if side == 0 else "a"; hv = A["ha"][hk]
            hv[0] += 1; hv[1] += pts; hv[2] += gf; hv[3] += ga
            if mr:
                seen, hx, ax, sp, hassm = mr
                if hassm:
                    A["spn"] += 1
                    for src, dst in ((sp[side], A["spf"]), (sp[1 - side], A["spa"])):
                        for kk, xg, gl, pid in src:
                            kk = kk or "op"
                            v = dst.setdefault(kk, [0, 0.0, 0]); v[0] += 1; v[1] += xg; v[2] += int(gl)
                    for kk, xg, gl, pid in sp[side]:
                        if not kk or not pid: continue
                        v = PSP.setdefault(pid, {}).setdefault(kk, [0, 0.0, 0]); v[0] += 1; v[1] += xg; v[2] += int(gl)
                for k, (vh, va) in seen.items():
                    mine, theirs = (vh, va) if side == 0 else (va, vh)
                    if mine is not None: A["f"][k] = A["f"].get(k, 0) + mine; A["cnt"][k] = A["cnt"].get(k, 0) + 1
                    if theirs is not None: A["a"][k] = A["a"].get(k, 0) + theirs
                if hx or ax:
                    xph, xpa = xpts(hx, ax); A["xp"] += xph if side == 0 else xpa; A["nshot"] += 1
                xf, xa = (seen.get("xg", (None, None))) if side == 0 else tuple(reversed(seen.get("xg", (None, None))))
                if xf is not None: hv[4] += xf; hv[5] += xa or 0; hv[6] += 1
    for t in L["t"]:
        A = acc[t["id"]]; pl = t["pl"]; m = max(1, len(A["res"]))
        F, AG, C = A["f"], A["a"], A["cnt"]
        def pm(k, src=F): c = C.get(k); return src[k] / c if c and k in src else None
        def ex(name):
            e = extra.get(name, {}).get(t.get("o", t["id"])); return n(e.get("StatValue")) if e else None
        s = {"pl": pl, "pts": t["pts"], "ppg": t["pts"] / pl if pl else None, "w": t["w"], "d": t["d"], "l": t["l"], "rt": ex("rating_team"),
             "gf": t["gf"], "gf_pm": t["gf"] / pl if pl else None, "ga": t["ga"], "ga_pm": t["ga"] / pl if pl else None, "gd": t["gf"] - t["ga"]}
        s["cs"] = ex("clean_sheet_team"); s["csp"] = s["cs"] / pl * 100 if s["cs"] is not None and pl else None
        for k in ["xg", "npxg", "xgot", "xgop", "xgsp", "sh", "sot", "shib", "wood", "bc", "bcm", "pas", "apas", "lb", "cr", "tob", "cor", "off", "tk", "int", "clr", "sv", "du", "ae", "dr", "fo", "yc", "rc", "blk", "poss", "pasp"]:
            s[k + "_pm"] = pm(k)
        for k in ["xg", "sh", "sot", "bc", "tob", "pas", "pasp", "cor", "poss"]:
            c = C.get(k); s[k + "_a_pm"] = AG[k] / c if c and k in AG else None
        s["xg"] = F.get("xg"); s["xga"] = AG.get("xg"); s["npxg"] = F.get("npxg"); s["npxga"] = AG.get("npxg")
        s["xgd"] = s["xg"] - s["xga"] if s["xg"] is not None and s["xga"] is not None else None
        s["xgd_pm"] = s["xgd"] / C["xg"] if s["xgd"] is not None and C.get("xg") else None
        s["gmxg"] = t["gf"] - s["xg"] if s["xg"] is not None else None
        s["gamxga"] = t["ga"] - s["xga"] if s["xga"] is not None else None
        s["xgsh"] = F["xg"] / F["sh"] if F.get("sh") and F.get("xg") is not None else None
        s["xgsh_a"] = AG["xg"] / AG["sh"] if AG.get("sh") and AG.get("xg") is not None else None
        s["sotp"] = F["sot"] / F["sh"] * 100 if F.get("sh") and "sot" in F else None
        s["conv"] = t["gf"] / F["sh"] * 100 if F.get("sh") else None
        s["shibp"] = F["shib"] / F["sh"] * 100 if F.get("sh") and "shib" in F else None
        s["bcconv"] = (F["bc"] - F.get("bcm", 0)) / F["bc"] * 100 if F.get("bc") else None
        defa = (F.get("tk") or 0) + (F.get("int") or 0) + (F.get("fo") or 0)
        s["ppda"] = AG["pas"] / defa if defa and AG.get("pas") else None
        hr = ex("poss_won_att_3rd_team"); s["hrec_pm"] = hr  # FotMob la fornisce già a partita
        s["tkint_pm"] = ((F.get("tk") or 0) + (F.get("int") or 0)) / C["tk"] if C.get("tk") else None
        s["padj_pm"] = s["tkint_pm"] * 50 / (100 - s["poss_pm"]) if s["tkint_pm"] is not None and s.get("poss_pm") else None
        s["spg"] = ex("_set_piece_goals_team"); s["spga"] = ex("_set_piece_goals_conceded_team")
        s["penw"] = ex("penalty_won_team"); s["penc"] = ex("penalty_conceded_team")
        # calci piazzati dalle shot map (solo se presenti per tutte le partite giocate)
        if A["spn"] and A["spn"] == len(A["res"]):
            nm = A["spn"]
            for side_k, src in (("", A["spf"]), ("_a", A["spa"])):
                tot_xg = sum(v[1] for v in src.values())
                for kk in ("cor", "fk", "isp", "ti", "pen"):
                    v = src.get(kk, [0, 0.0, 0])
                    s[f"sp{kk}_sh{side_k}"] = v[0]; s[f"sp{kk}_g{side_k}"] = v[2]; s[f"sp{kk}_xg{side_k}"] = v[1]
                v = src.get("fkd", [0, 0.0, 0]); s[f"spfkd_sh{side_k}"] = v[0]; s[f"spfkd_g{side_k}"] = v[2]; s[f"spfkd_xg{side_k}"] = v[1]
                allsp = [src.get(kk, [0, 0.0, 0]) for kk in ("cor", "fk", "isp", "ti")]
                s[f"sp_sh{side_k}"] = sum(v[0] for v in allsp); s[f"sp_g{side_k}"] = sum(v[2] for v in allsp); s[f"sp_xg{side_k}"] = sum(v[1] for v in allsp)
                s[f"sp_xg_pm{side_k}"] = s[f"sp_xg{side_k}"] / nm; s[f"sp_sh_pm{side_k}"] = s[f"sp_sh{side_k}"] / nm
                s[f"sp_share{side_k}"] = s[f"sp_xg{side_k}"] / tot_xg * 100 if tot_xg else None
                s[f"sp_gmxg{side_k}"] = s[f"sp_g{side_k}"] - s[f"sp_xg{side_k}"]
                pv = src.get("pen", [0, 0.0, 0]); s[f"pen_pct{side_k}"] = pv[2] / pv[0] * 100 if pv[0] else None
            cf, ca = F.get("cor"), AG.get("cor")
            s["xg_cor"] = s["spcor_xg"] / cf if cf else None; s["xg_cor_a"] = s["spcor_xg_a"] / ca if ca else None
            s["sh_cor"] = s["spcor_sh"] / cf * 100 if cf else None
        s["xpts"] = A["xp"] if A["nshot"] == len(A["res"]) and A["res"] else None
        s["ptsmxp"] = t["pts"] - s["xpts"] if s["xpts"] is not None else None
        s["xpts_pm"] = s["xpts"] / pl if s["xpts"] is not None and pl else None
        ha = []
        for k in ("h", "a"):
            v = A["ha"][k]; ha.append([v[0], v[1], round(v[1] / v[0], 2) if v[0] else None, v[2], v[3], round(v[4], 2) if v[6] else None, round(v[5], 2) if v[6] else None])
        TS[str(t["id"])] = {"s": s, "f5": A["res"][-5:][::-1], "ha": ha}


def ts_radar(L, TS):
    for L in [L]:
        ids = [str(t["id"]) for t in L["t"]]
        for tid in ids:
            s = TS[tid]["s"]; s["xga_pm"] = s["xga"] / s["pl"] if s.get("xga") is not None and s["pl"] else None
        for tid in ids:
            r = []
            for k, _, low in RAD:
                v = TS[tid]["s"].get(k); arr = [TS[x]["s"].get(k) for x in ids if TS[x]["s"].get(k) is not None]
                if v is None or len(arr) < 5: r.append(None); continue
                b = sum(1 for a in arr if (a > v if low else a < v)); e = sum(1 for a in arr if a == v)
                r.append(round((b + 0.5 * (e - 1)) / (len(arr) - 1) * 100) if len(arr) > 1 else None)
            TS[tid]["r"] = r

def main():
    d = json.load(open(APP)); mdat = json.load(open(f"{WD}/matches.json"))
    RAW = build.RAW
    TS = {}
    for L in d["L"]:
        lg = json.load(open(f"{RAW}/league_{L['id']}.json"))
        league_ts(L, lg, mdat["F"][str(L["id"])], TS)
    # percentili radar vs squadre dello stesso campionato
    for L in d["L"]: ts_radar(L, TS)
    import stats_meta as SM
    keys = sorted({k for v in TS.values() for k in v["s"]})
    for v in TS.values():
        s = v.pop("s"); v["v"] = {k: (round(x, 3) if isinstance(x, float) else x) for k, x in s.items() if x is not None}
    d["TS"] = TS
    # statistiche giocatore da palla inattiva (shot map FotMob, campionato)
    PK = [("spsh", "Tiri da palla inattiva (rigori esclusi)"), ("spg", "Gol da palla inattiva (rigori esclusi)"), ("spxg", "xG da palla inattiva (rigori esclusi)"),
          ("spcorsh", "Tiri su calcio d'angolo"), ("spcorg", "Gol su calcio d'angolo"), ("fksh", "Tiri su punizione"), ("fkg", "Gol su punizione"), ("fkdsh", "Tiri su punizione diretta (stima)"), ("fkdg", "Gol su punizione diretta (stima)"), ("fkxg", "xG su punizione"),
          ("pent", "Rigori calciati"), ("pens", "Rigori segnati"), ("penp", "Rigori segnati %")]
    keys = d["keys"]
    if "spsh" in keys: del keys[keys.index("spsh"):]   # rilancio idempotente
    base = len(keys); keys += [k for k, _ in PK]
    for pid, p in d["P"].items():
        if not p.get("v"): continue
        v = PSP.get(int(pid)) if pid.isdigit() else None; v = v or {}
        g = lambda kk, i: v.get(kk, [0, 0.0, 0])[i]
        sp = [v.get(kk, [0, 0.0, 0]) for kk in ("cor", "fk", "isp", "ti")]
        vals = [sum(x[0] for x in sp), sum(x[2] for x in sp), round(sum(x[1] for x in sp), 2), g("cor", 0), g("cor", 2), g("fk", 0), g("fk", 2), g("fkd", 0), g("fkd", 2), round(g("fk", 1), 2),
                g("pen", 0), g("pen", 2), round(g("pen", 2) / g("pen", 0) * 100, 1) if g("pen", 0) else None]
        while len(p["v"]) < base: p["v"].append(None)
        p["v"] = p["v"][:base] + vals
    grp = ["Calci piazzati", [["spsh", "Tiri da palla inattiva (rigori esclusi)", "i", None, "Tiri nati da calcio d'angolo, punizione (diretta o indiretta) o rimessa laterale (situazione tiro FotMob)"],
           ["spg", "Gol da palla inattiva (rigori esclusi)", "i", None, None], ["spxg", "xG da palla inattiva (rigori esclusi)", "d2", None, "Somma xG dei tiri da palla inattiva"],
           ["spcorsh", "Tiri su calcio d'angolo", "i", None, None], ["spcorg", "Gol su calcio d'angolo", "i", None, None],
           ["fksh", "Tiri su punizione", "i", None, "Tiri nati da un calcio di punizione (diretta o su cross)"], ["fkg", "Gol su punizione", "i", None, None],
           ["fkdsh", "Tiri su punizione diretta (stima)", "i", None, "Tiro da situazione di punizione, di piede e da fuori area (la shot map non distingue diretta/indiretta)"], ["fkdg", "Gol su punizione diretta (stima)", "i", None, None],
           ["fkxg", "xG su punizione", "d2", None, None],
           ["pent", "Rigori calciati", "i", None, None], ["pens", "Rigori segnati", "i", None, None], ["penp", "Rigori segnati %", "p", None, "Rigori segnati / calciati × 100"]]]
    d["meta"]["groups"] = [g for g in d["meta"]["groups"] if g[0] != "Calci piazzati"] + [grp]
    if "xA da palla inattiva" not in " ".join(d["meta"]["nd"]):
        d["meta"]["nd"].append("xA da palla inattiva e battitori di calci d'angolo/punizioni: la shot map FotMob non indica chi ha battuto il piazzato (per la Serie A vedi i calci piazzati Fantacalcio.it nella sezione Fantacalcio)")
    d["meta"]["tgroups"] = [[t, [list(x) for x in items]] for t, items in SM.TG]
    d["meta"]["tradar"] = [l for _, l, _ in RAD]; d["meta"]["tradarK"] = [k for k, _, _ in RAD]; d["meta"]["tradarLow"] = [k for k, _, low in RAD if low]
    d["meta"]["tnd"] = SM.TND
    txt = json.dumps(d, separators=(",", ":"), ensure_ascii=False)
    open(APP, "w").write(txt); open(f"{WD}/app_data.json", "w").write(txt); open(f"{WD}/app_data.js", "w").write("window.APP_DATA=" + txt + ";")
    print("squadre", len(TS), "con xPts", sum(1 for v in TS.values() if "xpts" in v["v"]), "bytes", len(txt))

if __name__ == "__main__": main()
