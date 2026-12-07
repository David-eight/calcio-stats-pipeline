"""Competizioni aggiuntive (UEFA + Altre leghe): pacchetti per lega, scommesse, coefficienti di forza, indice.
Scrive webapp/data/lg/<id>.js (caricati a richiesta dall'app) e webapp/data/lg/index.js."""
import json, os, sys, time, math, glob, datetime
sys.path.insert(0, os.path.dirname(__file__))
import leagues as LG, packs, betting, strength, teams
WD = "/workspace/football-app/webapp/data"; LGD = f"{WD}/lg"; APP = "/workspace/football-app/data/app_data.json"
os.makedirs(LGD, exist_ok=True)

def uefa_prior(ul, pk, st_ue, bets_by_lid):
    """forze a priori UEFA: forza relativa nel proprio campionato x fattore del campionato (partite UEFA)."""
    if not st_ue: return None
    rel = st_ue["rel"]; a, d = st_ue["a"], st_ue["d"]
    att, dfn = {}, {}
    for t in pk["L"]["t"]:
        lg, ra, rd = rel.get(t["o"], ("altre", 1.0, 1.0))
        att[t["id"]] = ra * math.exp(a.get(lg, a.get("altre", 0.0))); dfn[t["id"]] = rd * math.exp(d.get(lg, d.get("altre", 0.0)))
    bh, ba = math.exp(st_ue["mu"][0]), math.exp(st_ue["mu"][1])
    pr = {"att": att, "def": dfn, "bh": bh, "ba": ba, "k": 6.0}
    return {ul: {"npxg": pr, "npg": dict(pr)}}

def main():
    t0 = time.time()
    top = json.load(open(APP)); topb = json.load(open(f"{WD}/bets.json"))
    only = [int(x) for x in os.environ.get("FA_XL", "").split(",") if x.strip()] or list(LG.XL)
    P = {}
    for lid in only:
        t1 = time.time()
        try: pk = packs.build_pack(lid)
        except Exception as e: print("pacchetto", lid, "errore", repr(e), flush=True); continue
        if pk: P[lid] = pk; print("pacchetto", lid, LG.XL[lid][0], pk["cov"], f"{time.time()-t1:.1f}s", flush=True)
    # scommesse campionati nazionali
    B = {}
    for lid in [l for l in LG.DOM if l in P]:
        pk = P[lid]
        try: out, bt = betting.run({lid: LG.XL[lid][3]}, {str(lid): pk["F"]}, pk["TS"], {lid: LG.XL[lid][0]})
        except Exception as e: print("scommesse", lid, "errore", repr(e), flush=True); continue
        B[lid] = out; print("scommesse", lid, "prossime", len(out["U"]), "quote", out["src"].get("n_odds"), "bt", (bt.get("x") or {}).get("n"), flush=True)
    # coefficienti di forza
    bets_by_lid = {int(k): v for k, v in topb["L"].items()}
    for lid, out in B.items():
        for k, v in out["L"].items(): bets_by_lid[int(k)] = v
    E, born = strength.entries(top, P)
    keep = set(LG.TOP5) | set(LG.DOM)
    mov = strength.fit_movers(E, born, keep)
    ue = strength.fit_uefa(P, bets_by_lid, top)
    names = {L["id"]: L["n"] for L in top["L"]}; names.update({l: v[0] for l, v in LG.XL.items()})
    tot = {l: (L.get("bh") or 0) + (L.get("ba") or 0) for l, L in bets_by_lid.items() if L.get("bh")}
    t5 = [tot[l] for l in LG.TOP5 if l in tot]; base = sum(t5) / len(t5) if t5 else None
    env = {l: math.log(v / base) for l, v in tot.items() if base and v} if base else {}
    coef = strength.combine(mov, ue, names, env)
    print("forza campionati:", {names.get(l, l): (c["idx"], c["nm"], c["nu"]) for l, c in sorted(coef.items(), key=lambda x: -x[1]["s"])}, flush=True)
    # scommesse UEFA con forze a priori
    for ul in [l for l in LG.UEFA if l in P]:
        pk = P[ul]
        try: out, bt = betting.run({ul: None}, {str(ul): pk["F"]}, pk["TS"], {ul: LG.XL[ul][0]}, uefa_prior(ul, pk, ue, bets_by_lid))
        except Exception as e: print("scommesse", ul, "errore", repr(e), flush=True); continue
        B[ul] = out; print("scommesse", ul, "prossime", len(out["U"]), "bt", (out["BT"].get("x") or {}).get("n"), flush=True)
    # scrittura pacchetti
    idx = {"agg": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"), "groups": LG.GROUPS, "leagues": [], "tl": {}, "pl": {}, "ml": {}, "coef": coef,
           "fam": strength.FAM, "tk": {k: v[1] for k, v in strength.TK.items()},
           "mov": {"npairs": mov["npairs"], "n": mov["n"]}, "ue": None if not ue else {"nmatch": ue["nmatch"], "a": ue["a"], "d": ue["d"], "n": ue["n"], "mu": ue["mu"]}}
    for lid, pk in P.items():
        if lid in B: pk["B"] = B[lid]
        txt = json.dumps(pk, separators=(",", ":"), ensure_ascii=False)
        open(f"{LGD}/{lid}.js.new", "w").write(f"LGLOAD({lid}," + txt + ");"); os.replace(f"{LGD}/{lid}.js.new", f"{LGD}/{lid}.js")
        nm, c, grp, code = LG.XL[lid]
        idx["leagues"].append({"id": lid, "n": nm, "c": c, "grp": grp, "season": pk["L"].get("season"), "cov": pk["cov"], "kb": round(len(txt.encode()) / 1024),
                               "odds": bool(code), "nt": len(pk["L"]["t"]), "ko": bool(pk["L"].get("ko")), "tg": bool(pk["L"].get("tg"))})
        for t in pk["L"]["t"]: idx["tl"][t["id"]] = lid
        if lid not in LG.UEFA: idx["pl"][lid] = sorted(int(x) for x in pk["P"])
        idx["ml"][lid] = sorted(int(r[0]) for r in pk["F"])
    # leghe non ricostruite in questo giro: mantieni la voce precedente
    try:
        old = json.loads(open(f"{LGD}/index.js").read().split("=", 1)[1].rstrip(";\n"))
        for l in old.get("leagues", []):
            if l["id"] not in P and os.path.exists(f"{LGD}/{l['id']}.js"):
                idx["leagues"].append(l); idx["tl"].update({k: v for k, v in old["tl"].items() if v == l["id"]})
                for kk in ("pl", "ml"):
                    if str(l["id"]) in old.get(kk, {}): idx[kk][l["id"]] = old[kk][str(l["id"])]
    except Exception: pass
    order = {l: i for i, l in enumerate(LG.XL)}; idx["leagues"].sort(key=lambda l: order.get(l["id"], 99))
    txt = json.dumps(idx, separators=(",", ":"), ensure_ascii=False)
    open(f"{LGD}/index.js", "w").write("window.LG_INDEX=" + txt + ";"); open(f"{LGD}/index.json", "w").write(txt)
    print("indice", len(idx["leagues"]), "leghe", f"{len(txt)/1024:.0f} KB", f"totale {time.time()-t0:.0f}s", flush=True)

if __name__ == "__main__": main()
