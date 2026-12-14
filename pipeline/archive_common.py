"""Archivio stagioni: definizioni comuni (competizioni, stagioni, ritmo delle richieste, lettura pagine pubbliche FotMob)."""
import json, os, re, time, threading, sys, urllib.parse
from curl_cffi import requests as cr

ROOT = "/workspace/football-app"
RAW = f"{ROOT}/data/archive_raw"          # cache grezza del backfill (solo box)
ARCH = f"{ROOT}/webapp/data/archive"      # file compatti pubblicati
sys.path.insert(0, os.path.dirname(__file__))
import leagues as LG

TOP5_NAMES = {55: "Serie A", 47: "Premier League", 87: "LaLiga", 54: "Bundesliga", 53: "Ligue 1"}
def comp_name(lid):
    return TOP5_NAMES.get(lid) or LG.XL[lid][0]
ALL_LIDS = list(LG.TOP5) + list(LG.XL)
CAL_YEAR = {268, 112, 130}          # Brasile, Argentina, MLS: stagione ad anno solare
UEFA = set(LG.UEFA)
OFF = LG.OFF

# stagioni da archiviare nel backfill: (cartella, etichetta FotMob)
def past_seasons(lid):
    if lid == 112:
        return [("2025-Apertura", "2025 - Apertura"), ("2025-Clausura", "2025 - Clausura"), ("2024", "2024")]
    if lid in CAL_YEAR:
        return [("2025", "2025"), ("2024", "2024")]
    return [("2025-26", "2025/2026"), ("2024-25", "2024/2025")]

def season_key(lid, label):
    """etichetta FotMob -> nome cartella"""
    label = str(label)
    if lid == 112 and " - " in label:
        y, part = label.split(" - ", 1)
        return f"{y}-{part}"
    if lid in CAL_YEAR:
        return label.split(" ")[0]
    return label.replace("/", "-")[0:4] + "-" + label[-2:] if "/" in label else label

ND = re.compile(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', re.S)
_lock = threading.Lock(); _last = [0.0]
GAP = float(os.environ.get("ARCH_GAP", "0.55"))   # pausa minima fra richieste (~1,8/s al massimo)

def _pace():
    with _lock:
        wait = _last[0] + GAP - time.time()
        if wait > 0: time.sleep(wait)
        _last[0] = time.time()

def fetch(url, tries=4, as_json=False):
    """GET cortese. Ritorna (status, testo|json) ; status None se errore di rete."""
    st = None
    for a in range(tries):
        _pace()
        try:
            r = cr.get(url, impersonate="chrome", timeout=45)
            st = r.status_code
            if st == 200:
                return 200, (r.json() if as_json else r.text)
            if st in (404, 403, 410):
                return st, None
            if st == 429:
                time.sleep(20 * (a + 1)); continue
        except Exception as e:
            st = None
        time.sleep(3 * (a + 1))
    return st, None

def page_props(url):
    st, txt = fetch(url)
    if st != 200 or not txt: return st, None
    m = ND.search(txt)
    if not m: return st, None
    try:
        return st, json.loads(m.group(1)).get("props", {}).get("pageProps") or {}
    except Exception:
        return st, None

def league_url(lid, label, tab="overview"):
    return f"https://www.fotmob.com/leagues/{lid}/{tab}/x?season=" + urllib.parse.quote(label)

def atomic_json(path, obj, compact=True):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        if compact: json.dump(obj, f, separators=(",", ":"), ensure_ascii=False)
        else: json.dump(obj, f, ensure_ascii=False, indent=1)
    os.replace(tmp, path)

def load_json(path, default=None):
    try:
        with open(path) as f: return json.load(f)
    except Exception:
        return default
