"""Risultati e calendario + dettagli partita (FotMob matchDetails) per i top 5.
Le partite finite sono in cache permanente (data/matches/); scrive webapp/data/matches.js e matches.json."""
import json, os, glob, sys, re
sys.path.insert(0, os.path.dirname(__file__))
import fetch
from concurrent.futures import ThreadPoolExecutor
MD = "/workspace/football-app/data/matches"; os.makedirs(MD, exist_ok=True)
LEAGUES = [55, 47, 87, 54, 53]
STATS = [("BallPossesion", "Possesso palla"), ("expected_goals", "xG"), ("expected_goals_on_target", "xGOT"), ("total_shots", "Tiri totali"),
         ("ShotsOnTarget", "Tiri in porta"), ("shots_inside_box", "Tiri dentro l'area"), ("shots_woodwork", "Legni"), ("big_chance", "Grandi occasioni"),
         ("big_chance_missed_title", "Grandi occasioni sprecate"), ("passes", "Passaggi"), ("accurate_passes", "Passaggi riusciti"),
         ("long_balls_accurate", "Lanci lunghi riusciti"), ("accurate_crosses", "Cross riusciti"), ("touches_opp_box", "Tocchi in area avversaria"),
         ("corners", "Calci d'angolo"), ("Offsides", "Fuorigioco"), ("matchstats.headers.tackles", "Contrasti"), ("interceptions", "Intercetti"),
         ("clearances", "Respinte"), ("keeper_saves", "Parate"), ("duel_won", "Duelli vinti"), ("aerials_won", "Duelli aerei vinti"),
         ("dribbles_succeeded", "Dribbling riusciti"), ("fouls", "Falli"), ("yellow_cards", "Ammonizioni"), ("red_cards", "Espulsioni")]

def raw_dir():
    d = fetch.OUT
    if os.path.exists(f"{d}/league_55.json"): return d
    c = sorted(x for x in glob.glob(f"{fetch.BASE}/*") if os.path.exists(f"{x}/league_53.json")); return c[-1]

def compact(j):
    c = j.get("content") or {}; h = j.get("header") or {}; g = j.get("general") or {}
    home_id = (g.get("homeTeam") or {}).get("id")
    out = {}
    ev = []
    for e in ((c.get("matchFacts") or {}).get("events") or {}).get("events") or []:
        t = e.get("type"); mn = e.get("time"); add = e.get("overloadTime") or 0
        if t == "Goal":
            nm = e.get("nameStr") or e.get("fullName")
            kind = "OG" if e.get("ownGoal") else ("P" if (e.get("suffix") or "").lower().startswith("pen") or "penalty" in str(e.get("goalDescription") or "").lower() else "G")
            ev.append([mn, add, kind, 1 if e.get("isHome") else 0, nm, e.get("assistInput"), e.get("playerId")])
        elif t == "Card":
            cd = e.get("card"); kind = {"Yellow": "Y", "Red": "R", "YellowRed": "YR"}.get(cd, "Y")
            ev.append([mn, add, kind, 1 if e.get("isHome") else 0, e.get("nameStr") or e.get("fullName"), None, e.get("playerId")])
        elif t == "Substitution" and e.get("swap"):
            sw = e["swap"]; ev.append([mn, add, "S", 1 if e.get("isHome") else 0, sw[0]["name"], sw[1]["name"] if len(sw) > 1 else None, None])
        elif t == "MissedPenalty":
            ev.append([mn, add, "MP", 1 if e.get("isHome") else 0, e.get("nameStr") or e.get("fullName"), None, e.get("playerId")])
    out["e"] = ev
    seen = {}; 
    for per in (((c.get("stats") or {}).get("Periods") or {}).get("All") or {}).get("stats") or []:
        for s in per.get("stats") or []:
            k = s.get("key"); v = s.get("stats")
            if k and v and v[0] is not None and k not in seen: seen[k] = v
    out["st"] = [[lab] + [str(x) for x in seen[k]] for k, lab in STATS if k in seen]
    sm = []
    for s in (c.get("shotmap") or {}).get("shots") or []:
        code = 0 if s.get("eventType") == "Goal" else (3 if s.get("isBlocked") and not s.get("isOnTarget") else (1 if s.get("isOnTarget") else 2))
        sm.append([round(s.get("x", 0), 1), round(s.get("y", 0), 1), round((s.get("expectedGoals") or 0) * 100), code, 1 if s.get("teamId") == home_id else 0, s.get("playerName"), s.get("min")])
    out["sm"] = sm
    lu = c.get("lineup") or {}
    def side(t):
        if not t: return None
        def pl(p, starter):
            perf = p.get("performance") or {}; hl = p.get("horizontalLayout") or {}
            subs = perf.get("substitutionEvents") or []
            sub = next((x.get("time") for x in subs if x.get("type") == ("subOut" if starter else "subIn")), None)
            r = [p.get("shirtNumber"), p.get("name"), perf.get("rating"), sub, p.get("id")]
            if starter: r += [hl.get("x"), hl.get("y")]
            return r
        return {"f": t.get("formation"), "c": (t.get("coach") or {}).get("name"), "r": t.get("rating"),
                "s": [pl(p, True) for p in t.get("starters") or []], "b": [pl(p, False) for p in t.get("subs") or []]}
    out["lu"] = [side(lu.get("homeTeam")), side(lu.get("awayTeam"))]
    pom = (c.get("matchFacts") or {}).get("playerOfTheMatch") or {}
    if pom.get("name"): out["pom"] = [pom["name"].get("fullName"), pom.get("teamName"), (pom.get("rating") or {}).get("num")]
    allp = []
    for i, s in enumerate(out["lu"]):
        if s: allp += [[p[1], i, p[2], p[4]] for p in s["s"] + s["b"] if p[2]]
    allp.sort(key=lambda x: -float(x[2])); out["top"] = allp[:6]
    return out

def main():
    fetch.probe()
    RAW = raw_dir(); fixtures = {}; todo = []
    for lid in LEAGUES:
        try: lg = json.load(open(f"{RAW}/league_{lid}.json"))
        except Exception: continue
        rows = []
        for m in (lg.get("fixtures") or {}).get("allMatches") or []:
            st = m["status"]; fin = st.get("finished") and not st.get("cancelled")
            hs = as_ = None
            if st.get("scoreStr") and (fin or st.get("started")):
                try: hs, as_ = [int(x) for x in st["scoreStr"].replace(" ", "").split("-")]
                except Exception: pass
            code = 1 if fin else (3 if st.get("cancelled") else (2 if st.get("started") else 0))
            rows.append([int(m["id"]), int(m["round"]) if str(m["round"]).isdigit() else m["round"], st.get("utcTime"), int(m["home"]["id"]), int(m["away"]["id"]), hs, as_, code])
            if fin: todo.append(int(m["id"]))
        fixtures[lid] = rows
    def job(mid):
        fetch.get(f"https://www.fotmob.com/api/data/matchDetails?matchId={mid}", f"{MD}/{mid}.json")
    with ThreadPoolExecutor(4) as ex: list(ex.map(job, todo))
    det = {}
    for mid in todo:
        f = f"{MD}/{mid}.json"
        try: det[str(mid)] = compact(json.load(open(f)))
        except Exception as e: print("dettaglio mancante", mid, e)
    if sum(len(v) for v in fixtures.values()) == 0:
        print("ATTENZIONE: nessuna partita trovata, mantengo matches precedenti", file=sys.stderr)
        return
    data = {"F": fixtures, "M": det}
    txt = json.dumps(data, separators=(",", ":"), ensure_ascii=False)
    wd = "/workspace/football-app/webapp/data"
    open(f"{wd}/matches.js", "w").write("window.MATCH_DATA=" + txt + ";")
    open(f"{wd}/matches.json", "w").write(txt)
    print("partite", sum(len(v) for v in fixtures.values()), "giocate con dettaglio", len(det), "bytes", len(txt))

if __name__ == "__main__": main()
