"""Confronto archivio vs schede giocatore in cache (data/history/<pid>_<stagione>_<lega>.json). Uso: archive_validate.py <key> <lid>"""
import json, glob, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import archive_common as A
MAP = {"goals": "g", "assists": "a", "expected_goals": "xg", "non_penalty_xg": "npxg", "expected_goals_on_target": "xgot", "expected_assists": "xa",
       "shots": "sh", "ShotsOnTarget": "sot", "chances_created": "kp", "successful_passes": "pas", "matchstats.headers.tackles": "tk",
       "yellow_cards": "yc", "touches": "to", "crosses_succeeeded": "cr", "rating": "rt"}
def num(x):
    try: return float(str(x).replace(",", ".").replace("%", ""))
    except Exception: return None
def card(path):
    j = A.load_json(path); out = {}
    if not j: return out
    for g in (j.get("statsSection") or {}).get("items") or []:
        for it in g.get("items") or []:
            out[it.get("localizedTitleId")] = num(it.get("statValue"))
    for it in (j.get("topStatCard") or {}).get("items") or []:
        k = it.get("localizedTitleId")
        out.setdefault(k, num(it.get("statValue")))
        if k in ("minutes_played",): out["min"] = num(it.get("statValue"))
    return out
def run(key, lid):
    arc = A.load_json(f"{A.ARCH}/{key}/{lid}.json")
    cols = arc["players"]["cols"]; rows = {r[0]: dict(zip(cols, r)) for r in arc["players"]["rows"]}
    season = {"2025-26": "2025-2026", "2024-25": "2024-2025"}.get(key, key)
    res = {}
    for f in glob.glob(f"{A.ROOT}/data/history/*_{season}_{lid}.json"):
        pid = int(os.path.basename(f).split("_")[0])
        if pid not in rows: continue
        c = card(f); r = rows[pid]
        for src, dst in list(MAP.items()) + [("min", "min")]:
            if c.get(src) is None or r.get(dst) is None: continue
            res.setdefault(dst, [0, 0, 0.0])
            res[dst][1] += 1
            tol = 0.051 if dst in ("xg", "npxg", "xgot", "xa", "rt") else 0.5
            if abs(c[src] - r[dst]) <= tol: res[dst][0] += 1
            res[dst][2] += abs(c[src] - r[dst])
    return {k: f"{v[0]}/{v[1]}" for k, v in sorted(res.items())}
if __name__ == "__main__":
    print(sys.argv[1], sys.argv[2], run(sys.argv[1], int(sys.argv[2])))
