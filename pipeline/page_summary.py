"""Riassunto compatto per la Page (classifiche + migliori per metrica), stampato come JSON da incollare nella Page."""
import json
d = json.load(open("/workspace/football-app/data/app_data.json"))
K = {k: i for i, k in enumerate(d["keys"])}
def v(p, k):
    a = p.get("v") or []; i = K[k]; return a[i] if i < len(a) else None
M = [("g", "Gol", 0, 1), ("a", "Assist", 0, 1), ("npxg90", "npxG/90", 2, 270), ("xa90", "xA/90", 2, 270), ("padj90", "PAdj Tkl+Int/90", 2, 270), ("gp", "Gol evitati", 2, 1)]
out = {"agg": d["meta"]["agg"], "m": [[k, l, dec] for k, l, dec, _ in M], "L": []}
for L in d["L"]:
    tn = {t["id"]: t["sn"] for t in L["t"]}
    st = [[t["n"], t["pl"], t["w"], t["d"], t["l"], t["gf"], t["ga"], t["pts"], t["poss"]] for t in L["t"]]
    ps = [p for t in L["t"] for p in (d["P"].get(str(x)) for x in t["p"]) if p and p.get("v")]
    lb = {}
    for k, l, dec, mn in M:
        arr = [p for p in ps if v(p, k) is not None and (v(p, "min") or 0) >= mn]
        arr.sort(key=lambda p: -v(p, k))
        lb[k] = [[p["n"], tn[p["t"]], round(v(p, k), dec) if dec else int(v(p, k))] for p in arr[:8]]
    c = d["meta"]["copertura"][L["n"]]
    out["L"].append({"n": L["n"], "s": st, "b": lb, "c": [c["giocatori_rosa"], c["con_minuti"], c["con_stat_avanzate"], c["con_heatmap"], c["con_shotmap"], c["con_storico"]]})
print(json.dumps(out, separators=(",", ":"), ensure_ascii=False))
