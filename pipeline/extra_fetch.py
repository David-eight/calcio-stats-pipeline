"""Download per le competizioni aggiuntive (pipeline/leagues.py).
Giornaliero: pagina campionato, rose (solo campionati nazionali), dettagli delle partite finite (cache permanente data/matches/).
Settimanale: schede giocatore (data/raw_x/players/, rinnovate dopo 7 giorni, al massimo FA_XP_DAY al giorno dopo il primo riempimento).
Storico "trasferiti": per i giocatori delle leghe aggiuntive, le 2 stagioni precedenti giocate in un altro campionato (cache permanente data/history/)."""
import json, os, sys, time, glob
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(__file__))
import fetch, leagues as LG
XP = "/workspace/football-app/data/raw_x/players"; MD = "/workspace/football-app/data/matches"; H = "/workspace/football-app/data/history"
os.makedirs(XP, exist_ok=True)
MAXP = int(os.environ.get("FA_XP_DAY", "1200")); WEEK = 7 * 86400
ONLY = [int(x) for x in os.environ.get("FA_XL", "").split(",") if x] or list(LG.XL)

def league(lid): return fetch.get(f"https://www.fotmob.com/api/data/leagues?id={lid}", f"{fetch.OUT}/league_{lid}.json")
def team(tid):
    """rosa: pagina squadra rinnovata ogni 7 giorni (le rose cambiano di rado; le statistiche arrivano dalle partite)"""
    old = sorted(glob.glob(f"/workspace/football-app/data/raw/*/team_{tid}.json"))
    if old and time.time() - os.path.getmtime(old[-1]) < WEEK - 3600:
        try: return json.load(open(old[-1]))
        except Exception: pass
    return fetch.get(f"https://www.fotmob.com/api/data/teams?id={tid}", f"{fetch.OUT}/team_{tid}.json")
def table_rows(lg):
    td = (lg.get("table") or [{}])[0].get("data") or {}
    if "table" in td: return (td["table"] or {}).get("all") or []
    rows = {}
    for t in td.get("tables") or []:
        for r in ((t.get("table") or {}).get("all") or []): rows[r["id"]] = r
    return list(rows.values())

def main():
    fetch.probe()
    t0 = time.time(); squads = {}; todo_m = []
    for lid in ONLY:
        lg = league(lid)
        if not lg: print("lega mancante", lid); continue
        for m in (lg.get("fixtures") or {}).get("allMatches") or []:
            st = m["status"]
            if st.get("finished") and not st.get("cancelled") and not os.path.exists(f"{MD}/{m['id']}.json"): todo_m.append(int(m["id"]))
        if lid in LG.DOM:
            for r in table_rows(lg):
                tm = team(r["id"])
                if not tm: continue
                for g in (tm.get("squad") or {}).get("squad") or []:
                    if g["title"] == "coach": continue
                    for x in g["members"]: squads[x["id"]] = lid
        print("lega", lid, LG.XL[lid][0], "partite nuove", len(todo_m), "giocatori", len(squads), f"{time.time()-t0:.0f}s", flush=True)
    with ThreadPoolExecutor(4) as ex: list(ex.map(lambda mid: fetch.get(f"https://www.fotmob.com/api/data/matchDetails?matchId={mid}", f"{MD}/{mid}.json"), todo_m))
    print("partite scaricate", len(todo_m), f"{time.time()-t0:.0f}s", flush=True)
    # schede giocatore settimanali
    now = time.time(); stale = []
    for pid in squads:
        f = f"{XP}/player_{pid}.json"
        if not os.path.exists(f): stale.append((0, pid))
        elif now - os.path.getmtime(f) > WEEK: stale.append((os.path.getmtime(f), pid))
    stale.sort(); first = sum(1 for a, _ in stale if a == 0)
    if not fetch._api_off[0]: fetch.probe()
    cap = MAXP if not fetch._api_off[0] else int(os.environ.get("FA_XP_DAY_PAGES", "500"))   # pagine pubbliche: più lente
    take = [p for _, p in stale][:cap]   # anche il primo riempimento è distribuito su più giorni
    def pj(pid):
        f = f"{XP}/player_{pid}.json"; tmp = f + ".new"
        if os.path.exists(tmp): os.remove(tmp)
        j = fetch.get(f"https://www.fotmob.com/api/data/playerData?id={pid}", tmp)
        if j: os.replace(tmp, f)
        elif os.path.exists(f): os.utime(f, None)
    with ThreadPoolExecutor(4) as ex: list(ex.map(pj, take))
    print("schede giocatore", len(take), "di", len(squads), "(nuove", first, ")", f"{time.time()-t0:.0f}s", flush=True)
    # storico dei trasferiti (stagioni precedenti in un altro campionato)
    jobs = []
    for pid, lid in squads.items():
        try: j = json.load(open(f"{XP}/player_{pid}.json"))
        except Exception: continue
        for s in (j.get("statSeasons") or [])[1:3]:
            t = (s.get("tournaments") or [None])[0]
            if not t or not t.get("hasDeepStats") or t.get("tournamentId") == lid: continue
            f = f"{H}/{pid}_{s['seasonName'].replace('/', '-')}_{t['tournamentId']}.json"
            if not os.path.exists(f) and not os.path.exists(f + ".none"): jobs.append((pid, t["entryId"], f))
    def hj(a):
        pid, eid, f = a
        if not fetch.get(f"https://www.fotmob.com/api/data/playerStats?playerId={pid}&seasonId={eid}&isFirstSeason=false", f): open(f + ".none", "w").write("")
    if fetch._api_off[0]:
        jobs = []
    with ThreadPoolExecutor(4) as ex: list(ex.map(hj, jobs))
    json.dump({str(k): v for k, v in squads.items()}, open(f"{fetch.OUT}/xl_squads.json", "w"))
    print("storico trasferiti", len(jobs), "FATTO", f"{time.time()-t0:.0f}s", flush=True)

if __name__ == "__main__": main()
