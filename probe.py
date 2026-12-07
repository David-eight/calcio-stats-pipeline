import re, json, time, sys
from curl_cffi import requests as cr
ND = re.compile(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', re.S)
tests = [
 ("api_league", "https://www.fotmob.com/api/data/leagues?id=55"),
 ("api_playerStats", "https://www.fotmob.com/api/data/playerStats?playerId=737066&seasonId=27110-Serie A&isFirstSeason=false"),
 ("page_league", "https://www.fotmob.com/leagues/55/overview/x"),
 ("page_team", "https://www.fotmob.com/teams/8564/overview/x"),
 ("page_player", "https://www.fotmob.com/players/737066/x"),
 ("page_match", "https://www.fotmob.com/match/4803381"),
 ("fd_csv", "https://www.football-data.co.uk/mmz4281/2526/I1.csv"),
 ("fd_fixtures", "https://www.football-data.co.uk/fixtures.csv"),
]
ok = 0
for name, u in tests:
    t = time.time()
    try:
        r = cr.get(u, impersonate="chrome", timeout=40)
        nd = bool(ND.search(r.text)) if "fotmob.com/api" not in u and "fotmob" in u else None
        pp = None
        if nd:
            pp = list((json.loads(ND.search(r.text).group(1)).get("props",{}).get("pageProps") or {}).keys())[:8]
        print(f"{name}: {r.status_code} len={len(r.content)} nextdata={nd} keys={pp} cf={r.headers.get('cf-mitigated')} xmas={r.headers.get('x-mas-rejected')} {time.time()-t:.1f}s", flush=True)
    except Exception as e:
        print(name, "ERR", e)
    time.sleep(0.7)
for name,u in [("sosfanta","https://www.sosfanta.com/lista-formazioni/probabili-formazioni-serie-a/"),("fc_quot","https://www.fantacalcio.it/quotazioni-fantacalcio"),("oddsapi","https://api.the-odds-api.com/v4/sports")]:
    try:
        r = cr.get(u, impersonate="chrome", timeout=40); print(name, r.status_code, len(r.content), flush=True)
    except Exception as e: print(name,"ERR",e)
# burst: 40 player pages, 0.6s gap
lg = json.loads(ND.search(cr.get("https://www.fotmob.com/teams/8564/overview/x", impersonate="chrome", timeout=40).text).group(1))["props"]["pageProps"]["fallback"]
tm = list(lg.values())[0]
pids = [m["id"] for g in tm["squad"]["squad"] if g["title"]!="coach" for m in g["members"]]
lg2 = json.loads(ND.search(cr.get("https://www.fotmob.com/teams/9875/overview/x", impersonate="chrome", timeout=40).text).group(1))["props"]["pageProps"]["fallback"]
pids += [m["id"] for g in list(lg2.values())[0]["squad"]["squad"] if g["title"]!="coach" for m in g["members"]]
c = {}; t0=time.time()
for p in pids[:60]:
    r = cr.get(f"https://www.fotmob.com/players/{p}/x", impersonate="chrome", timeout=40)
    k = (r.status_code, bool(ND.search(r.text)))
    c[k] = c.get(k,0)+1; time.sleep(0.6)
print("burst", len(pids[:60]), c, f"{time.time()-t0:.0f}s")
