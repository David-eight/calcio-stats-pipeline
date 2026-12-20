"""Scarica le pagine fantacalcio (uso personale, ritmo lento: >=2.5 s tra richieste, cache).
Fonti: SOS Fanta (probabili formazioni), Fantacalcio.it (probabili, voti per giornata,
quotazioni, rigoristi), FotMob (arbitri prossima giornata)."""
import os, re, sys, time, json, datetime, glob
from curl_cffi import requests as R
sys.path.insert(0, os.path.dirname(__file__))
import fetch

ROOT = "/workspace/football-app/data/fanta"
DAY = datetime.date.today().isoformat()
RAW = f"{ROOT}/raw/{DAY}"; VOTI = f"{ROOT}/voti"
os.makedirs(RAW, exist_ok=True); os.makedirs(VOTI, exist_ok=True)
GAP = float(os.environ.get("FANTA_GAP", "2.5")); _last = [0.0]
LOG = []

def stale(path, hours):
    return not os.path.exists(path) or time.time() - os.path.getmtime(path) > hours * 3600

def get(url, path, force=False, minlen=20000):
    if not force and os.path.exists(path) and os.path.getsize(path) > minlen:
        return open(path, encoding="utf-8").read()
    for k in range(3):
        w = GAP - (time.time() - _last[0])
        if w > 0: time.sleep(w)
        _last[0] = time.time()
        try:
            x = R.get(url, impersonate="chrome", timeout=40)
            if x.status_code == 200 and len(x.text) > minlen:
                open(path, "w", encoding="utf-8").write(x.text); LOG.append([url, 200, len(x.text)]); return x.text
            LOG.append([url, x.status_code, len(x.text)])
        except Exception as e:
            LOG.append([url, "ERR", str(e)[:80]])
        time.sleep(5 * (k + 1))
    return None

def main():
    st = {}
    st["sos"] = bool(get("https://www.sosfanta.com/lista-formazioni/probabili-formazioni-serie-a/", f"{RAW}/sos_probabili.html", force=stale(f"{RAW}/sos_probabili.html", 3)))
    st["fc_prob"] = bool(get("https://www.fantacalcio.it/probabili-formazioni-serie-a", f"{RAW}/fc_probabili.html", force=stale(f"{RAW}/fc_probabili.html", 3)))
    st["fc_quot"] = bool(get("https://www.fantacalcio.it/quotazioni-fantacalcio", f"{RAW}/fc_quotazioni.html"))
    st["fc_rig"] = bool(get("https://www.fantacalcio.it/rigoristi-serie-a", f"{RAW}/fc_rigoristi.html", minlen=5000))
    # voti: la pagina base dice l'ultima giornata disponibile
    base = get("https://www.fantacalcio.it/voti-fantacalcio-serie-a", f"{RAW}/fc_voti_last.html", force=stale(f"{RAW}/fc_voti_last.html", 6))
    last = None
    if base:
        m = re.findall(r'<option value="(\d+)" selected', base)
        last = int(m[0]) if m else None
    st["voti_last"] = last
    if last:
        open(f"{VOTI}/{last}.html", "w", encoding="utf-8").write(base)
        for g in range(1, last):
            p = f"{VOTI}/{g}.html"
            # le ultime 2 giornate si riscaricano (voti/rettifiche possono cambiare per qualche giorno)
            force = g >= last - 1 and (not os.path.exists(p) or time.time() - os.path.getmtime(p) > 20 * 3600)
            get(f"https://www.fantacalcio.it/voti-fantacalcio-serie-a/2026-27/{g}", p, force=force)
    # arbitri prossima giornata (FotMob)
    try:
        M = json.load(open("/workspace/football-app/webapp/data/matches.json"))
        F = M["F"]["55"]; up = [f for f in F if f[7] == 0]
        ref = {}
        if up:
            fetch.probe()
            rnd = min(f[1] for f in up)
            for f in [f for f in up if f[1] == rnd]:
                p = f"{RAW}/fm_match_{f[0]}.json"
                j = None
                if not stale(p, 6) and os.path.exists(p):
                    try: j = json.load(open(p))
                    except Exception: j = None
                if j is None:
                    tmp = p + ".new"
                    if os.path.exists(tmp): os.remove(tmp)
                    j = fetch.get(f"https://www.fotmob.com/api/data/matchDetails?matchId={f[0]}", tmp)
                    if j: os.replace(tmp, p)
                    elif os.path.exists(p):
                        try: j = json.load(open(p))
                        except Exception: j = None
                try:
                    r_ = ((j or {}).get("content") or {}).get("matchFacts", {}).get("infoBox", {}).get("Referee") or {}
                    ref[f[0]] = r_.get("text") or None
                except Exception:
                    ref[f[0]] = None
        json.dump(ref, open(f"{RAW}/arbitri.json", "w"))
        st["arbitri"] = sum(1 for v in ref.values() if v)
    except Exception as e:
        st["arbitri_err"] = str(e)
    st["log"] = LOG
    json.dump(st, open(f"{RAW}/stato.json", "w"), indent=1)
    print("fanta_fetch", {k: v for k, v in st.items() if k != "log"}, "richieste", len(LOG))
    # pulizia raw > 7 giorni
    for d in sorted(glob.glob(f"{ROOT}/raw/*"))[:-7]:
        import shutil; shutil.rmtree(d, ignore_errors=True)

if __name__ == "__main__":
    main()
