"""Storico: per ogni giocatore scarica le statistiche complete (presenze, titolare, minuti, cartellini...)
delle ultime N stagioni precedenti nel campionato principale (primo torneo FotMob della stagione).
Cache permanente in data/history/ (le stagioni chiuse non cambiano)."""
import json, os, glob, sys
sys.path.insert(0, os.path.dirname(__file__))
import fetch
N = int(os.environ.get("FA_HIST_SEASONS", "3"))
H = "/workspace/football-app/data/history"; os.makedirs(H, exist_ok=True)
from concurrent.futures import ThreadPoolExecutor
def jobs():
    out = []
    for f in glob.glob(f"{fetch.OUT}/player_*.json"):
        try: j = json.load(open(f))
        except Exception: continue
        if not j: continue
        ml = j.get("mainLeague") or {}
        if not any(x.get("localizedTitleId")=="minutes_played" and isinstance(x.get("value"),(int,float)) and x.get("value")>0 for x in (ml.get("stats") or [])): continue
        ss = j.get("statSeasons") or []
        for si, s in enumerate(ss[1:N+1], start=1):
            for ti, t in enumerate(s["tournaments"][:1]):  # campionato principale della stagione
                if not t.get("hasDeepStats"): continue
                out.append((j["id"], t["entryId"], s["seasonName"], t["tournamentId"]))
    return out
def job(a):
    pid, eid, sn, tid = a
    fetch.get(f"https://www.fotmob.com/api/data/playerStats?playerId={pid}&seasonId={eid}&isFirstSeason=false", f"{H}/{pid}_{sn.replace('/','-')}_{tid}.json")
if __name__ == "__main__":
    fetch.probe()
    if fetch._api_off[0]:
        print("API FotMob chiusa: salto playerStats storico (mantengo cache esistente)", flush=True)
        sys.exit(0)
    js = jobs(); print("richieste storico", len(js), flush=True)
    with ThreadPoolExecutor(4) as ex:
        for i, _ in enumerate(ex.map(job, js)):
            if i % 500 == 0: print(i, flush=True)
    print("FATTO")
