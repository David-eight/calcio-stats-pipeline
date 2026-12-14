"""Indice di posizione dell'archivio (NB-22, fasi 2 e 3): dice all'app in quali file dell'archivio si trova
ogni giocatore e ogni squadra, così la scheda scarica solo i file che servono.

Scrive webapp/data/archive/locate.json (e la copia .js per l'APK, dove fetch su file:// non è permesso).
Per l'APK senza connessione scrive anche <stagione>/<lega>.js = ARCHF("<stagione>/<lega>", {..stesso contenuto del .json..}),
usato solo se il .json locale non è leggibile (file://) e il sito remoto non risponde.
  seasons: [{key, label}]            stagioni dell'archivio
  comps:   {key: {lid: etichetta}}   competizioni presenti per stagione
  nd:      {key: {lid: [..]}}        dati non disponibili per competizione
  p:       {id_fotmob: "key:lid,lid;key:lid"}   giocatori (id originali FotMob)
  t:       {id_fotmob: "key:lid,..."}           squadre
Non tocca i file dell'archivio. Da rieseguire dopo archive_build.py o archive_freeze.py
(publish.sh lo rigenera da solo se manca o se è più vecchio dell'indice dell'archivio).
Uso: python pipeline/archive_locate.py
"""
import json, os, sys
ROOT = "/workspace/football-app"
AR = f"{ROOT}/webapp/data/archive"

def build():
    idx = json.load(open(f"{AR}/index.json"))
    seasons, comps, nd = [], {}, {}
    P, T = {}, {}
    for s in idx["seasons"]:
        key = s["key"]; comps[key] = {}; nd[key] = {}
        lab = None
        for c in s["competitions"]:
            lid = int(c["lid"]); comps[key][str(lid)] = c["season"]; nd[key][str(lid)] = c.get("nd") or []
            lab = lab or c["season"]
            d = json.load(open(f"{AR}/{c['file'][8:]}"))
            for r in d["players"]["rows"]:
                P.setdefault(str(r[0]), {}).setdefault(key, []).append(lid)
            for r in d["teams"]["rows"]:
                T.setdefault(str(r[0]), {}).setdefault(key, []).append(lid)
        seasons.append({"key": key, "label": lab})
    enc = lambda m: {k: ";".join(f"{key}:{','.join(str(x) for x in sorted(set(v)))}" for key, v in sorted(d.items())) for k, d in m.items()}
    return {"v": 1, "built": idx.get("built"), "seasons": seasons, "comps": comps, "nd": nd, "p": enc(P), "t": enc(T)}

def write(force=False):
    out = f"{AR}/locate.json"
    fresh = not force and os.path.exists(out) and os.path.exists(f"{AR}/locate.js") and os.path.getmtime(out) >= os.path.getmtime(f"{AR}/index.json")
    if not fresh:
        data = build()
        txt = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
        for path, body in ((out, txt), (f"{AR}/locate.js", "ARCHLOC(" + txt + ");\n")):
            tmp = path + ".tmp"
            open(tmp, "w").write(body); os.replace(tmp, path)
    for dp, _, fs in os.walk(AR):
        for f in fs:
            if not f.endswith(".json") or f in ("index.json", "locate.json"): continue
            src = os.path.join(dp, f); dst = src[:-5] + ".js"; rel = os.path.relpath(src, AR)[:-5]
            if os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src): continue
            tmp = dst + ".tmp"
            open(tmp, "w").write("ARCHF(" + json.dumps(rel) + "," + open(src).read().strip() + ");\n"); os.replace(tmp, dst)
    return not fresh

if __name__ == "__main__":
    if not os.path.exists(f"{AR}/index.json"):
        print("LOCATE_SKIP: nessun archivio locale"); sys.exit(0)
    print("LOCATE_WRITTEN" if write(True) else "LOCATE_OK")
