"""Backfill UNA TANTUM (sul box, non su GitHub Actions) delle stagioni passate per l'archivio.
Riprendibile: ogni file già scaricato viene saltato; si può fermare e rilanciare.
Uso:  python pipeline/archive_backfill.py meta      pagine campionato (classifica, id stagione, calendario)
      python pipeline/archive_backfill.py lb        classifiche di stagione (giocatori e squadre)
      python pipeline/archive_backfill.py matches   pagine partita -> righe compatte (solo box)
      python pipeline/archive_backfill.py all
Variabili: ARCH_GAP (pausa minima fra richieste, default 0.55 s), ARCH_WORKERS (default 3)."""
import json, os, sys, time
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(__file__))
import archive_common as A

WORKERS = int(os.environ.get("ARCH_WORKERS", "3"))
def log(*a): print(time.strftime("%H:%M:%S"), *a, flush=True)

def targets():
    for lid in A.ALL_LIDS:
        for key, label in A.past_seasons(lid):
            yield lid, key, label

def d(lid, key): return f"{A.RAW}/{key}/{lid}"

def extract_table(pp, lid, label):
    """classifica finale: per i campionati a gironi/playoff prende la classifica della stagione regolare"""
    try:
        groups = pp.get("table") or []
        for grp in groups:
            dd = grp.get("data") or {}
            tb = dd.get("table") or {}
            if isinstance(tb, dict) and tb.get("all"): return tb["all"]
            tabs = dd.get("tables") or []
            if tabs:
                pick = None
                if lid == 40: pick = next((t for t in tabs if t.get("leagueName") == "Belgian Pro League"), None)
                elif lid == 130: pick = next((t for t in tabs if "Shield" in (t.get("leagueName") or "")), None)
                elif lid == 112:
                    ph = label.split(" - ")[-1] if " - " in label else None
                    zs = [t for t in tabs if (ph is None or ph in (t.get("leagueName") or ""))]
                    rows = []
                    for t in zs: rows += ((t.get("table") or {}).get("all") or [])
                    if rows: return rows
                if pick is None: pick = tabs[-1]
                return ((pick.get("table") or {}).get("all") or [])
    except Exception as e:
        print("table err", e)
    return []

def meta():
    for lid, key, label in targets():
        p = f"{d(lid,key)}/league.json"
        if os.path.exists(p): continue
        st, pp = A.page_props(A.league_url(lid, label))
        if not pp or not pp.get("details"):
            log("META FAIL", lid, key, st); continue
        sel = (pp.get("details") or {}).get("selectedSeason")
        if sel != label:
            log("META stagione diversa", lid, key, "richiesta", label, "ottenuta", sel)
        fx = (pp.get("fixtures") or {}).get("allMatches") or []
        if not fx:   # alcune pagine overview non hanno il calendario: prova la scheda fixtures
            st2, pp2 = A.page_props(A.league_url(lid, label, "fixtures"))
            if pp2: fx = (pp2.get("fixtures") or {}).get("allMatches") or []
        links = (pp.get("stats") or {}).get("seasonStatLinks") or []
        table = []
        table = extract_table(pp, lid, label)
        if not table:
            st3, pp3 = A.page_props(A.league_url(lid, label, "table"))
            if pp3: table = extract_table(pp3, lid, label)
        A.atomic_json(p, {"lid": lid, "key": key, "label": label, "selected": sel, "links": links, "fixtures": fx, "table": table})
        log("meta", lid, key, "partite", len(fx), "classifica", len(table), "link", len(links))

def season_base(lid, label, links):
    """percorso base delle classifiche della stagione richiesta"""
    want = label
    for x in links:
        if x.get("Name") == want:
            rp = x["RelativePath"]
            # Argentina: il link può puntare a una fase; usa la cartella della stagione
            return "https://data.fotmob.com/" + rp.rsplit("/", 1)[0] + "/"
    # Argentina 2025: link con fasi (Apertura/Clausura); se la fase non è pubblicata si usa la cartella della stagione
    if lid == 112 and label.startswith("2025"):
        phase = label.split(" - ")[-1]
        year = [x for x in links if x.get("Name") == "2025"]
        for x in year:
            if f"/{phase}/" in x["RelativePath"]:
                return "https://data.fotmob.com/" + x["RelativePath"].rsplit("/", 1)[0] + "/"
        if year:
            rp = year[0]["RelativePath"]
            base = rp.split("/Clausura/")[0].split("/Apertura/")[0]
            return "https://data.fotmob.com/" + base + "/"
    return None

def lb():
    for lid, key, label in targets():
        m = A.load_json(f"{d(lid,key)}/league.json")
        if not m: log("lb: manca meta", lid, key); continue
        base = season_base(lid, label, m["links"])
        if not base: log("lb: stagione non trovata nei link", lid, key, [x.get("Name") for x in m["links"]]); continue
        lbd = f"{d(lid,key)}/lb"; os.makedirs(lbd, exist_ok=True)
        tp = f"{lbd}/topstats.json"
        if not os.path.exists(tp):
            st, j = A.fetch(base + "topstats.json", as_json=True)
            if st != 200 or not j: log("lb topstats FAIL", lid, key, st, base); continue
            A.atomic_json(tp, j)
        t = A.load_json(tp)
        tops = (t.get("TopLists") or []) + (t.get("ExtraTopLists") or [])
        n_ok = n_bad = 0
        for x in tops:
            name = x.get("StatName")
            if not name: continue
            p = f"{lbd}/{name}.json"
            if os.path.exists(p): n_ok += 1; continue
            u = x.get("StatLocation") or x.get("fetchAllUrl") or (base + name + ".json")
            if u.startswith("//"): u = "https:" + u
            st, j = A.fetch(u, as_json=True)
            if st == 200 and j: A.atomic_json(p, j); n_ok += 1
            else: n_bad += 1; log("lb lista FAIL", lid, key, name, st)
        log("lb", lid, key, "liste", n_ok, "fallite", n_bad, base.rsplit("/stats/",1)[-1])

# ---------------- partite ----------------
KEEP_TEAM_KEYS = None
def compact_match(pp, mid):
    c = pp.get("content") or {}; g = pp.get("general") or {}; h = pp.get("header") or {}
    lu = c.get("lineup") or {}
    starters, subs = [], []
    for side in ("homeTeam", "awayTeam"):
        t = lu.get(side) or {}
        starters += [int(s["id"]) for s in t.get("starters") or [] if s.get("id")]
        subs += [int(s["id"]) for s in t.get("subs") or [] if s.get("id")]
    stats = {}; names = {}; pos = {}
    for pid, p in (c.get("playerStats") or {}).items():
        pid = str(p.get("id") or pid)
        st = {}
        for grp in p.get("stats") or []:
            for k, v in (grp.get("stats") or {}).items():
                key = v.get("key") or k
                if key in ("Shotmap",) or k == "Shotmap": continue
                sv = v.get("stat") or {}
                val = sv.get("value")
                if val is None: continue
                st[key] = [val, sv["total"]] if "total" in sv else val
        names[pid] = p.get("name"); pos[pid] = p.get("usualPosition")
        if st: stats[pid] = [p.get("teamId"), st]
    ts = {}
    try:
        for grp in c["stats"]["Periods"]["All"]["stats"]:
            for x in grp.get("stats", []):
                v = x.get("stats")
                if isinstance(v, list) and len(v) == 2 and not any(isinstance(i, (dict, list)) for i in v):
                    k = x.get("key") or x.get("title")
                    if k not in ts: ts[k] = v
    except Exception: pass
    shots = [[s.get("playerId"), s.get("teamId"), s.get("min"), round(s.get("expectedGoals") or 0, 3), s.get("eventType"), s.get("situation"), 1 if s.get("isOnTarget") else 0] for s in (c.get("shotmap") or {}).get("shots") or []]
    score = (h.get("status") or {}).get("scoreStr")
    return {"id": int(mid), "home": (g.get("homeTeam") or {}).get("id"), "away": (g.get("awayTeam") or {}).get("id"),
            "score": score, "starters": starters, "subs": subs, "players": stats, "names": names, "pos": pos,
            "teamstats": ts, "shots": shots, "lineup": bool(starters)}

def matches():
    for lid, key, label in targets():
        m = A.load_json(f"{d(lid,key)}/league.json")
        if not m: log("matches: manca meta", lid, key); continue
        fin = [x for x in m["fixtures"] if (x.get("status") or {}).get("finished") and not (x.get("status") or {}).get("cancelled")]
        md = f"{d(lid,key)}/m"; os.makedirs(md, exist_ok=True)
        todo = [x for x in fin if not os.path.exists(f"{md}/{x['id']}.json")]
        if not todo:
            log("matches", lid, key, "già completo", len(fin)); continue
        t0 = time.time(); fails = [0]
        def job(x):
            mid = x["id"]
            st, pp = A.page_props(f"https://www.fotmob.com/match/{mid}")
            if not pp or not pp.get("content"):
                fails[0] += 1
                if st in (404,): A.atomic_json(f"{md}/{mid}.json", {"id": int(mid), "missing": st})
                return
            try: A.atomic_json(f"{md}/{mid}.json", compact_match(pp, mid))
            except Exception as e: fails[0] += 1; log("compact err", mid, e)
        with ThreadPoolExecutor(WORKERS) as ex:
            for i, _ in enumerate(ex.map(job, todo), 1):
                if i % 100 == 0: log("matches", lid, key, f"{i}/{len(todo)}", "errori", fails[0], f"{i/(time.time()-t0):.2f}/s")
        log("matches", lid, key, "finite", len(fin), "scaricate ora", len(todo), "errori", fails[0], "sec", round(time.time()-t0))

if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "all"
    os.makedirs(A.RAW, exist_ok=True)
    if cmd in ("meta", "all"): meta()
    if cmd in ("lb", "all"): lb()
    if cmd in ("matches", "all"): matches()
    log("FINE", cmd)
