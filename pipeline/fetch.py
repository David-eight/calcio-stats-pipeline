"""Scarica dati FotMob (classifica, rose, schede giocatore) per i top 5 campionati.
Cache giornaliera in /workspace/football-app/data/raw/<data>/ ; rerun idempotente."""
import json, os, sys, time, datetime, threading, glob, shutil
from concurrent.futures import ThreadPoolExecutor
from curl_cffi import requests as cr

BASE = "/workspace/football-app/data/raw"
LEAGUES = {55: "Serie A", 47: "Premier League", 87: "LaLiga", 54: "Bundesliga", 53: "Ligue 1"}
DAY = os.environ.get("FA_DAY", datetime.date.today().isoformat())
OUT = os.path.join(BASE, DAY)
os.makedirs(OUT, exist_ok=True)
_lock = threading.Lock(); _last = [0.0]
MIN_GAP = float(os.environ.get("FA_GAP", "0.25"))  # ~4 req/s max, uso personale

import re
# Da dicembre 2026 le API JSON di FotMob rispondono 401 (x-mas) o 403 (TURNSTILE_SILENT).
# Non falsifichiamo header né aggiriamo controlli: in quei casi leggiamo la pagina pubblica equivalente,
# che contiene gli stessi dati (JSON __NEXT_DATA__ renderizzato dal server), con un ritmo più lento.
PAGE_GAP = float(os.environ.get("FA_PAGE_GAP", "0.6"))
_api_off = [os.environ.get("FA_PAGES") == "1"]
_PAGES = [(re.compile(r"/api/data/matchDetails\?matchId=(\d+)$"), "https://www.fotmob.com/match/{0}", lambda pp, i: pp if pp.get("content") else None),
          (re.compile(r"/api/data/leagues\?id=(\d+)$"), "https://www.fotmob.com/leagues/{0}/overview/x", lambda pp, i: pp if pp.get("details") else None),
          (re.compile(r"/api/data/teams\?id=(\d+)$"), "https://www.fotmob.com/teams/{0}/overview/x", lambda pp, i: (pp.get("fallback") or {}).get(f"team-{i}")),
          (re.compile(r"/api/data/playerData\?id=(\d+)$"), "https://www.fotmob.com/players/{0}/x", lambda pp, i: pp.get("data"))]
_ND = re.compile(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', re.S)

def _api_blocked_reason(r, url):
    if r.status_code == 401 and r.headers.get("x-mas-rejected"):
        return "401 (x-mas)"
    if r.status_code == 403 and "fotmob.com/api/" in url:
        return "403 (TURNSTILE_SILENT)" if "TURNSTILE" in (r.text or "") else "403"
    return None

def _write_json(path, obj):
    tmp = f"{path}.tmp.{threading.get_ident()}"
    with open(tmp, "w") as f:
        json.dump(obj, f)
    os.replace(tmp, path)

def page_for(url):
    for rx, tpl, pick in _PAGES:
        m = rx.search(url)
        if m: return tpl.format(m.group(1)), pick, m.group(1)
    return None

def get_page(url, path):
    pf = page_for(url)
    if not pf: return None
    purl, pick, ident = pf
    for attempt in range(3):
        with _lock:
            wait = _last[0] + max(MIN_GAP, PAGE_GAP) - time.time()
            if wait > 0: time.sleep(wait)
            _last[0] = time.time()
        try:
            r = cr.get(purl, impersonate="chrome", timeout=40)
            if r.status_code == 404: return None
            if r.status_code == 200:
                m = _ND.search(r.text)
                if m:
                    pp = json.loads(m.group(1)).get("props", {}).get("pageProps") or {}
                    pp.pop("appFallback", None)
                    j = pick(pp, ident)
                    if j:
                        _write_json(path, j); return j
                return None
        except Exception as e:
            print("err pagina", purl, e, file=sys.stderr)
        time.sleep(3 * (attempt + 1))
    print("FAIL pagina", purl, file=sys.stderr); return None

def get(url, path):
    if os.path.exists(path):
        try: return json.load(open(path))
        except Exception: pass
    if _api_off[0]:
        if page_for(url): return get_page(url, path)
        if "fotmob.com/api/" in url: return None   # nessuna pagina equivalente (es. playerStats): si usa la cache esistente
    for attempt in range(4):
        with _lock:
            wait = _last[0] + MIN_GAP - time.time()
            if wait > 0: time.sleep(wait)
            _last[0] = time.time()
        try:
            r = cr.get(url, impersonate="chrome", timeout=30)
            if r.status_code == 200:
                j = r.json(); _write_json(path, j); return j
            if r.status_code in (404,):
                return None
            reason = _api_blocked_reason(r, url)
            if reason:
                _api_off[0] = True; print(f"API FotMob: {reason}, passo alle pagine pubbliche", file=sys.stderr)
                return get_page(url, path) if page_for(url) else None
        except Exception as e:
            print("err", url, e, file=sys.stderr)
        time.sleep(2 * (attempt + 1))
    print("FAIL", url, file=sys.stderr); return None

XPC = "/workspace/football-app/data/raw_x/players"; MDIR = "/workspace/football-app/data/matches"
def probe():
    """una richiesta di prova: se le API rispondono 401 (x-mas) o 403 (Turnstile) si passa subito alle pagine"""
    if _api_off[0]: return
    try:
        url = "https://www.fotmob.com/api/data/leagues?id=55"
        r = cr.get(url, impersonate="chrome", timeout=30)
        reason = _api_blocked_reason(r, url)
        if reason: _api_off[0] = True; print(f"API FotMob: {reason}, uso le pagine pubbliche", flush=True)
    except Exception: pass

def _reuse_cached(filename, dst, extra_paths=()):
    cands = [f for f in list(extra_paths) + sorted(glob.glob(f"{BASE}/*/{filename}")) if os.path.exists(f) and os.path.abspath(f) != os.path.abspath(dst)]
    if not cands: return None
    best = max(cands, key=os.path.getmtime)
    try:
        j = json.load(open(best))
        shutil.copy2(best, dst)
        return j
    except Exception:
        return None

def smart_players(players):
    os.makedirs(XPC, exist_ok=True)
    # partite finite dei Top 5 (dettagli in cache permanente; scaricati qui se mancano, matches.py li ritrova)
    fin = []
    for lid in LEAGUES:
        try: lg = json.load(open(f"{OUT}/league_{lid}.json"))
        except Exception: continue
        for m in (lg.get("fixtures") or {}).get("allMatches") or []:
            st = m.get("status") or {}
            if st.get("finished") and not st.get("cancelled") and st.get("utcTime"): fin.append((st["utcTime"], int(m["id"])))
    last_play = {}
    now = time.time()
    for ut, mid in fin:
        t = datetime.datetime.fromisoformat(ut.replace("Z", "+00:00")).timestamp()
        if now - t > 10 * 86400: continue
        j = get(f"https://www.fotmob.com/api/data/matchDetails?matchId={mid}", f"{MDIR}/{mid}.json")
        for pid in ((j or {}).get("content") or {}).get("playerStats") or {}:
            last_play[int(pid)] = max(last_play.get(int(pid), 0), t + 3 * 3600)
    todo = []; reuse = 0
    for pid in players:
        cands = [f for f in [f"{XPC}/player_{pid}.json"] + sorted(glob.glob(f"{BASE}/*/player_{pid}.json")) if os.path.exists(f)]
        best = max(cands, key=os.path.getmtime) if cands else None
        if best is None: todo.append(pid); continue
        mt = os.path.getmtime(best)
        if now - mt > 6 * 86400 or last_play.get(pid, 0) > mt: todo.append(pid); continue
        dst = f"{OUT}/player_{pid}.json"
        if not os.path.exists(dst):
            try: os.link(best, dst)
            except Exception:
                shutil.copy(best, dst)
        reuse += 1
    print("schede giocatore: da scaricare", len(todo), "riusate", reuse, flush=True)
    return todo

def main():
    probe()
    players = []
    ok_leagues = 0
    for lid in LEAGUES:
        lg_path = f"{OUT}/league_{lid}.json"
        lg = get(f"https://www.fotmob.com/api/data/leagues?id={lid}", lg_path)
        if not lg:
            lg = _reuse_cached(f"league_{lid}.json", lg_path)
            if lg: print(f"ATTENZIONE: {LEAGUES[lid]} non scaricata, riuso cache precedente", file=sys.stderr)
        table = (((lg or {}).get("table") or [{}])[0].get("data") or {}).get("table", {}).get("all") or []
        if not table:
            print(f"ATTENZIONE: {LEAGUES[lid]} classifica assente, salto", file=sys.stderr)
            continue
        ok_leagues += 1
        for t in table:
            tm_path = f"{OUT}/team_{t['id']}.json"
            tm = get(f"https://www.fotmob.com/api/data/teams?id={t['id']}", tm_path)
            if not tm:
                tm = _reuse_cached(f"team_{t['id']}.json", tm_path)
            if not tm: continue
            for grp in (tm.get("squad") or {}).get("squad") or []:
                if grp.get("title") == "coach": continue
                for m in grp.get("members") or []:
                    if m.get("id"): players.append(m["id"])
        print(LEAGUES[lid], "squadre", len(table), "giocatori cumulati", len(players), flush=True)
    if ok_leagues == 0:
        raise SystemExit("ERRORE: nessuna classifica scaricata da FotMob")
    players = sorted(set(players))
    # Con le API chiuse (pagine pubbliche, più lente) non riscarichiamo ogni giorno tutte le schede:
    # solo chi ha giocato una partita finita dopo la sua ultima copia, chi non ha copia e chi ha una copia di oltre 6 giorni.
    # Le altre schede si riusano (collegamento alla copia in data/raw_x/players).
    if not _api_off[0]: probe()
    if _api_off[0] or os.environ.get("FA_SMART") == "1":
        players = smart_players(players)
    done = [0]
    def job(pid):
        dst = f"{OUT}/player_{pid}.json"
        j = get(f"https://www.fotmob.com/api/data/playerData?id={pid}", dst)
        if j and os.path.exists(dst):
            try:
                c = f"{XPC}/player_{pid}.json"
                if os.path.exists(c): os.remove(c)
                os.link(dst, c)
            except Exception: pass
        elif not j:
            _reuse_cached(f"player_{pid}.json", dst, extra_paths=(f"{XPC}/player_{pid}.json",))
        done[0] += 1
        if done[0] % 200 == 0: print("giocatori", done[0], "/", len(players), flush=True)
    with ThreadPoolExecutor(4) as ex: list(ex.map(job, players))
    print("FATTO", len(players))

if __name__ == "__main__": main()
