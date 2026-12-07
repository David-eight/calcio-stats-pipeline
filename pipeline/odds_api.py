"""Quote bookmaker reali da The Odds API (piano gratuito: 500 crediti/mese).
Costo per chiamata = mercati x regioni = 2 (h2h,totals · eu). /v4/sports e /v4/sports/{key}/events sono gratuiti.
Regole di budget (promesse all'utente):
  - una competizione si aggiorna solo se ha partite entro ~36 ore (deciso con /events, costo 0) e al massimo 1 volta al giorno
  - tetto giornaliero 20 crediti; stop se x-requests-remaining < 40; obiettivo ~300 crediti/mese
  - ogni chiamata è registrata in data/odds/odds_api_log.jsonl (crediti usati/rimasti), ultima copia in data/odds/oa_<lid>.json
La chiave NON entra mai in webapp/, APK o Pages: si legge da secrets/odds_api_key e non viene stampata.
Uscita: webapp/data/odds_live.json + odds_live.js  ({agg, src, M:{match_id:{lid,t,at,n,bk,x:{avg,max,mb},ou:{linea:{avg,max,mb}}}}, cov:{...}})
Uso: odds_api.py [--only 55] [--force] [--dry]"""
import json, os, sys, time, re, unicodedata, difflib, datetime as dt
import requests
ROOT = "/workspace/football-app"; WD = f"{ROOT}/webapp/data"; OD = f"{ROOT}/data/odds"; os.makedirs(OD, exist_ok=True)
KEYF = f"{ROOT}/secrets/odds_api_key"; LOG = f"{OD}/odds_api_log.jsonl"; LEDGER = f"{OD}/odds_api_ledger.json"
ALIAS = f"{ROOT}/pipeline/odds_alias.json"
BASE = "https://api.the-odds-api.com/v4"
DAILY_CAP = 20; RESERVE = 40; MONTH_TARGET = 300; WINDOW_H = 36; COST = 2
SPORT = {55: "soccer_italy_serie_a", 47: "soccer_epl", 87: "soccer_spain_la_liga", 54: "soccer_germany_bundesliga", 53: "soccer_france_ligue_one",
         42: "soccer_uefa_champs_league", 73: "soccer_uefa_europa_league", 10216: "soccer_uefa_europa_conference_league",
         61: "soccer_portugal_primeira_liga", 57: "soccer_netherlands_eredivisie", 71: "soccer_turkey_super_league", 268: "soccer_brazil_campeonato",
         112: "soccer_argentina_primera_division", 130: "soccer_usa_mls", 86: "soccer_italy_serie_b", 48: "soccer_efl_champ",
         140: "soccer_spain_segunda_division", 146: "soccer_germany_bundesliga2"}   # Belgio (40): non disponibile
ORDER = [55, 47, 87, 54, 53, 42, 73, 10216, 86, 61, 57, 71, 48, 140, 146, 268, 112, 130]
now = dt.datetime.now(dt.timezone.utc)
def pd(u): return dt.datetime.fromisoformat(u.replace("Z", "+00:00"))
def key():
    k = (os.environ.get("ODDS_API_KEY") or open(KEYF).read()).strip()   # GitHub Actions: segreto ODDS_API_KEY; box: file
    if not re.fullmatch(r"[A-Za-z0-9]{20,64}", k): raise SystemExit("chiave Odds API non valida")
    return k
# Proprietario delle quote: se esiste data/odds/ODDS_ON_ACTIONS, i crediti li spende solo GitHub Actions
# (il box salta le chiamate e usa la cache), così box e Actions non spendono due volte.
OWNER_FLAG = f"{OD}/ODDS_ON_ACTIONS"
def not_owner(): return os.path.exists(OWNER_FLAG) and not os.environ.get("GITHUB_ACTIONS")
def ledger():
    try: return json.load(open(LEDGER))
    except Exception: return {"day": {}, "month": {}, "last": {}, "remaining": None}
def save_ledger(L): json.dump(L, open(LEDGER, "w"), indent=1)
def get(path, params, cost):
    p = dict(params); p["apiKey"] = key()
    r = requests.get(BASE + path, params=p, timeout=30)
    h = {k: r.headers.get(k) for k in ("x-requests-remaining", "x-requests-used", "x-requests-last")}
    with open(LOG, "a") as f: f.write(json.dumps({"t": now.isoformat(timespec="seconds"), "path": path, "status": r.status_code, "cost_expected": cost, **h}) + "\n")
    if r.status_code != 200: raise RuntimeError(f"{path}: HTTP {r.status_code} {r.text[:200]}")
    return r.json(), h
# ---------- nostre partite (con modello) e nomi squadra ----------
def our_matches():
    U = {}; names = {}
    B = json.load(open(f"{WD}/bets.json")); A = json.load(open(f"{WD}/app_data.json"))
    for L in A["L"]:
        for t in L["t"]: names[t["id"]] = [t["n"], t.get("sn") or t["n"]]
    for mid, u in B["U"].items(): U[mid] = u
    for f in os.listdir(f"{WD}/lg"):
        if not f.endswith(".js") or f == "index.js": continue
        s = open(f"{WD}/lg/{f}").read(); d = json.loads(s[s.index(",") + 1:s.rindex(")")])
        for t in d["L"]["t"]: names.setdefault(t["id"], [t["n"], t.get("sn") or t["n"]])
        for mid, u in (d.get("B") or {}).get("U", {}).items(): U[mid] = u
    return U, names
STOP = {"fc", "cf", "ac", "as", "ssc", "sc", "afc", "us", "calcio", "club", "de", "cd", "ud", "sd", "rc", "rcd", "ca", "cr", "se", "ec", "fk", "sk", "sv", "vfb", "vfl", "tsg", "bsc",
        "1", "04", "05", "1899", "1909", "1913", "1846", "olympique", "stade", "real", "club", "sporting", "atletico", "the", "and", "&", "hotspur", "united", "city", "town", "athletic", "albion", "wanderers", "rovers"}
def norm(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"[^a-z0-9 ]", " ", s); return " ".join(s.split())
def core(s): w = [x for x in norm(s).split() if x not in STOP]; return " ".join(w) or norm(s)
def sim(api, ours, alias):
    a = norm(api)
    if a in alias: return 1.0 if alias[a] in ours[2] else 0.0
    best = 0
    for o in ours[:2]:
        if norm(o) == a: return 1.0
        ca, co = core(api), core(o)
        r = difflib.SequenceMatcher(None, ca, co).ratio()
        if ca and co and (ca in co or co in ca) and min(len(ca), len(co)) >= 4: r = max(r, 0.9)
        ta, to = set(ca.split()), set(co.split())
        if ta & to and max(len(x) for x in ta & to) >= 5: r = max(r, 0.85)
        best = max(best, r)
    return best
def match_events(evs, U, names, lid, alias):
    cand = [(mid, u) for mid, u in U.items() if int(u["lid"]) == lid]
    out = {}; miss = []; far = 0; tmax = max([pd(u["t"]) for _, u in cand], default=now) + dt.timedelta(hours=12)
    for e in evs:
        et = pd(e["commence_time"]); best = (0, None)
        if et > tmax: far += 1; continue   # oltre le partite che il modello copre: non è un mancato abbinamento
        for mid, u in cand:
            if abs((pd(u["t"]) - et).total_seconds()) > 36 * 3600: continue
            nh = names.get(u["h"], ["?", "?"]) + [u["h"]]; na = names.get(u["a"], ["?", "?"]) + [u["a"]]
            sh, sa = sim(e["home_team"], nh, alias), sim(e["away_team"], na, alias)
            sc = sh + sa - abs((pd(u["t"]) - et).total_seconds()) / 86400 * 0.2
            if min(sh, sa) >= 0.55 and sc > best[0]: best = (sc, mid)
        if best[1] and best[1] not in out.values(): out[e["id"]] = best[1]
        else: miss.append(f'{e["home_team"]} – {e["away_team"]} ({e["commence_time"]})')
    return out, miss, far
def summarize(e):
    bk = []; x = [[], [], []]; ou = {}
    for b in e.get("bookmakers", []):
        bk.append(b["title"])
        for m in b.get("markets", []):
            if m["key"] == "h2h":
                d = {o["name"]: o["price"] for o in m["outcomes"]}
                if e["home_team"] in d and e["away_team"] in d and "Draw" in d:
                    for i, k in enumerate([e["home_team"], "Draw", e["away_team"]]): x[i].append((d[k], b["title"]))
            elif m["key"] == "totals":
                for o in m["outcomes"]:
                    ln = o.get("point")
                    if ln is None: continue
                    ou.setdefault(str(ln), [[], []])[0 if o["name"] == "Over" else 1].append((o["price"], b["title"]))
    def agg(cols):
        if not all(cols): return None
        return {"avg": [round(sum(p for p, _ in c) / len(c), 3) for c in cols], "max": [max(c)[0] for c in cols], "mb": [max(c)[1] for c in cols], "n": min(len(c) for c in cols)}
    o = {"bk": sorted(set(bk)), "n": len(set(bk)), "at": None}
    if agg(x): o["x"] = agg(x)
    O = {ln: agg(v) for ln, v in ou.items() if agg(v) and agg(v)["n"] >= 2}
    if O: o["ou"] = O
    return o
def main():
    if not_owner(): print("quote: le aggiorna GitHub Actions (data/odds/ODDS_ON_ACTIONS), il box usa la cache"); return
    args = sys.argv[1:]; only = [int(args[args.index("--only") + 1])] if "--only" in args else None
    force = "--force" in args; dry = "--dry" in args
    alias = {norm(k): v for k, v in (json.load(open(ALIAS)) if os.path.exists(ALIAS) else {}).items() if not k.startswith("_")}
    U, names = our_matches(); L = ledger()
    day = dt.datetime.now().strftime("%Y-%m-%d"); mon = day[:7]
    used_today = L["day"].get(day, 0); used_month = L["month"].get(mon, 0)
    try: prev = json.load(open(f"{WD}/odds_live.json"))
    except Exception: prev = {"M": {}, "lg": {}}
    M = {mid: v for mid, v in prev.get("M", {}).items() if pd(v["t"]) > now - dt.timedelta(hours=3)}
    LG = prev.get("lg", {}); report = []
    for lid in (only or ORDER):
        sk = SPORT.get(lid)
        if not sk: continue
        if not force and L["last"].get(str(lid), "")[:10] == day: report.append(f"{lid}: già aggiornata oggi"); continue
        try: evs, _ = get(f"/sports/{sk}/events", {}, 0)
        except Exception as ex: report.append(f"{lid}: events errore {ex}"); continue
        soon = [e for e in evs if now - dt.timedelta(hours=2) <= pd(e["commence_time"]) <= now + dt.timedelta(hours=WINDOW_H)]
        if not soon and not force: report.append(f"{lid}: nessuna partita entro {WINDOW_H} h (0 crediti)"); continue
        rem = L.get("remaining")
        cap = DAILY_CAP if used_month < MONTH_TARGET else DAILY_CAP // 2
        if used_today + COST > cap: report.append(f"{lid}: tetto giornaliero ({used_today}/{cap} crediti) — salto"); continue
        if rem is not None and int(rem) - COST < RESERVE: report.append(f"{lid}: riserva mensile ({rem} rimasti < {RESERVE}+{COST}) — stop"); break
        if dry: report.append(f"{lid}: {len(soon)} partite entro {WINDOW_H} h → chiamata da {COST} crediti (dry run)"); continue
        try: data, h = get(f"/sports/{sk}/odds", {"regions": "eu", "markets": "h2h,totals", "oddsFormat": "decimal", "dateFormat": "iso"}, COST)
        except Exception as ex: report.append(f"{lid}: odds errore {ex}"); continue
        last = int(h.get("x-requests-last") or COST); used_today += last; used_month += last
        L["day"][day] = used_today; L["month"][mon] = used_month; L["last"][str(lid)] = now.isoformat(timespec="seconds"); L["remaining"] = h.get("x-requests-remaining")
        save_ledger(L); json.dump(data, open(f"{OD}/oa_{lid}.json", "w"))
        mp, miss, far = match_events(data, U, names, lid, alias)
        at = now.isoformat(timespec="seconds").replace("+00:00", "Z")
        for e in data:
            if e["id"] not in mp: continue
            s = summarize(e); s.update({"lid": lid, "t": U[mp[e["id"]]]["t"], "at": at, "ev": [e["home_team"], e["away_team"]]}); M[mp[e["id"]]] = s
        LG[str(lid)] = {"at": at, "ev": len(data), "ok": len(mp), "nmiss": len(miss), "far": far, "miss": miss[:30], "cost": last}
        report.append(f"{lid}: {len(data)} eventi, abbinati {len(mp)}, non abbinati {len(miss)}, oltre la finestra del modello {far}, crediti {last}, rimasti {h.get('x-requests-remaining')}")
        time.sleep(1)
    out = {"agg": now.isoformat(timespec="seconds").replace("+00:00", "Z"), "src": "The Odds API (the-odds-api.com) · regione eu · mercati h2h e totals",
           "M": M, "lg": LG, "budget": {"oggi": used_today, "mese": used_month, "rimasti": L.get("remaining"), "tetto": DAILY_CAP, "riserva": RESERVE}}
    txt = json.dumps(out, separators=(",", ":"), ensure_ascii=False)
    assert key() not in txt
    open(f"{WD}/odds_live.json", "w").write(txt); open(f"{WD}/odds_live.js", "w").write("window.ODDS_LIVE=" + txt + ";")
    print("\n".join(report)); print(f"quote: {len(M)} partite · crediti oggi {used_today} · mese {used_month} · rimasti {L.get('remaining')}")
if __name__ == "__main__": main()
