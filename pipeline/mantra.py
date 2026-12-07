"""Moduli Mantra ufficiali (Fantacalcio.it): slot e compatibilità ruoli dalla
'Tabella sostituzioni per schema' linkata nel regolamento ufficiale.
Valori per ruolo: ok = ammesso, -1 = solo con malus in sostituzione, -1* = malus,
non schierabile in fase di inserimento formazione, no = mai."""
import os, re, json, subprocess, time, sys
from curl_cffi import requests

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIR = os.path.join(BASE, "data", "fanta", "mantra"); os.makedirs(DIR, exist_ok=True)
REG = "https://www.fantacalcio.it/regolamenti/sistema-mantra"
COLS = ["Por", "Dd", "Ds", "Dc", "B", "E", "M", "C", "T", "W", "A", "Pc"]

def get(url, binary=False):
    for i in range(3):
        try:
            r = requests.get(url, impersonate="chrome", timeout=60)
            if r.status_code == 200: return r.content if binary else r.text
        except Exception as e: print("mantra: errore", url, e, file=sys.stderr)
        time.sleep(2 + 3 * i)
    return None

def fetch(max_age_h=24 * 7):
    meta_p = os.path.join(DIR, "meta.json")
    meta = json.load(open(meta_p)) if os.path.exists(meta_p) else {}
    pdf_p = os.path.join(DIR, "tabella.pdf")
    if os.path.exists(pdf_p) and time.time() - os.path.getmtime(pdf_p) < max_age_h * 3600 and meta.get("pdf"): return meta
    html = get(REG)
    if html:
        m = re.search(r'href="(https://[^"]+Tabella-sostituzioni[^"]+\.pdf)"', html)
        if m:
            pdf = get(m.group(1), binary=True)
            if pdf and pdf[:4] == b"%PDF":
                open(pdf_p, "wb").write(pdf); meta = dict(pdf=m.group(1), reg=REG, agg=time.strftime("%Y-%m-%d %H:%M"))
                json.dump(meta, open(meta_p, "w"))
    return meta

def parse():
    pdf_p = os.path.join(DIR, "tabella.pdf")
    if not os.path.exists(pdf_p): return None
    txt = subprocess.run(["pdftotext", "-layout", pdf_p, "-"], capture_output=True, text=True).stdout
    mods, cur = {}, None
    for line in txt.splitlines():
        tok = line.split()
        if not tok: continue
        if re.fullmatch(r"\d-\d-\d(-\d)?", tok[0]) and tok[1:] == COLS: cur = tok[0]; mods[cur] = []; continue
        if cur and len(tok) == 13 and all(re.fullmatch(r"ok|no|-1\*?", t) for t in tok[1:]):
            mods[cur].append([tok[0], dict(zip(COLS, tok[1:]))])
    mods = {k: v for k, v in mods.items() if len(v) == 11}
    return mods

def build():
    meta = fetch(); mods = parse()
    if not mods: return dict(ok=False, src=REG, nota="Tabella moduli Mantra non disponibile")
    return dict(ok=True, src=REG, pdf=meta.get("pdf"), agg=meta.get("agg"), cols=COLS, mods=mods,
                note=["Nei singoli schemi due ruoli nella stessa casella sono alternativi.",
                      "In fase di inserimento formazione non è consentito: B/Dd/Ds in posizione Dc, Dd in Ds e viceversa, E in M, M in E, W in T (casi -1*).",
                      "Fuori posizione: malus di 1 punto (solo dove la tabella lo consente).",
                      "4-1-4-1: W e T non possono sostituirsi reciprocamente, neanche con malus."])

if __name__ == "__main__":
    r = build(); print("mantra:", r.get("ok"), len(r.get("mods") or {}), "moduli", list((r.get("mods") or {}).keys()))
