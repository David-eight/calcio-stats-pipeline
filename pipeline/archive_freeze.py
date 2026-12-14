"""Congelamento di fine stagione: salva la stagione CORRENTE (quella appena conclusa) nell'archivio,
usando solo i dati che la pipeline raccoglie già ogni giorno, e tiene solo le 2 stagioni precedenti
(la stagione corrente resta quella viva dell'app). NON è pianificato: si lancia a mano a fine stagione.

Uso:
  python pipeline/archive_freeze.py --dry-run     mostra cosa farebbe (copertura, stagioni che eliminerebbe)
  python pipeline/archive_freeze.py              esegue il congelamento
  python pipeline/archive_freeze.py --force      congela anche se qualche campionato non risulta concluso
Fonti: data/raw/<ultimo giorno>/league_<id>.json (calendario, classifica, stagione), data/matches/<id>.json
(dettagli partita: statistiche giocatore, titolari), webapp/data/app_data.json e webapp/data/lg/<id>.js
(totali di stagione di giocatori e squadre già calcolati dall'app)."""
import json, os, sys, glob, gzip, time, collections
sys.path.insert(0, os.path.dirname(__file__))
import archive_common as A
import archive_build as B

def latest_raw():
    ds = sorted(d for d in glob.glob(f"{A.ROOT}/data/raw/*") if os.path.exists(f"{d}/league_55.json"))
    return ds[-1] if ds else None

def read_pack(lid):
    p = f"{A.ROOT}/webapp/data/lg/{lid}.js"
    if not os.path.exists(p): return None
    t = open(p).read()
    j, _ = json.JSONDecoder().raw_decode(t[t.index("{"):])
    return j

def cohort_of(key):
    """anno di inizio della stagione: '2025-26' -> 2025, '2025' -> 2025, '2025-Apertura' -> 2025"""
    return int(str(key)[:4])

def current_label(lid, lg):
    return (lg.get("details") or {}).get("selectedSeason")

def freeze_one(lid, raw, app, dry):
    lg = A.load_json(f"{raw}/league_{lid}.json")
    if not lg: return None, "pagina campionato mancante"
    label = current_label(lid, lg)
    key = A.season_key(lid, label)
    fx = (lg.get("fixtures") or {}).get("allMatches") or []
    fin = [m for m in fx if (m.get("status") or {}).get("finished") and not (m.get("status") or {}).get("cancelled")]
    complete = len(fx) > 0 and len(fin) == len([m for m in fx if not (m.get("status") or {}).get("cancelled")])
    # sorgente giocatori/squadre
    if lid in A.LG.TOP5:
        P = app["P"]; keys = app["keys"]; TS = app["TS"]; L = next((x for x in app["L"] if x["id"] == lid), None)
        teams_src = L["t"] if L else []
    else:
        pk = read_pack(lid)
        if not pk: return None, "pacchetto lega mancante"
        P = pk["P"]; keys = app["keys"]; TS = pk["TS"]; teams_src = pk["L"]["t"]
    shift = lid * A.OFF if lid in A.UEFA else 0
    # dettagli partite della competizione
    matches = []; loaded = {}
    for m in fx:
        st = m.get("status") or {}
        hg, ag = B.score_pair(st.get("scoreStr")) if st.get("finished") else (None, None)
        matches.append({"id": int(m["id"]), "rd": m.get("roundName", m.get("round")), "utc": st.get("utcTime"),
                        "h": int(m["home"]["id"]), "a": int(m["away"]["id"]), "hg": hg, "ag": ag,
                        "fin": 1 if st.get("finished") else 0, "canc": 1 if st.get("cancelled") else 0})
    finished = [m for m in matches if m["fin"] and not m["canc"]]
    for m in finished:
        j = A.load_json(f"{A.ROOT}/data/matches/{m['id']}.json")
        if j and (j.get("content") or {}):
            try: loaded[m["id"]] = B_compact(j, m["id"])
            except Exception: pass
    # aggregati partite (solo campi che servono come complemento: titolare, squadre, npxg...)
    Pcnt = collections.defaultdict(collections.Counter); teams_of = collections.defaultdict(collections.Counter)
    Psum = collections.defaultdict(lambda: collections.defaultdict(float))
    permatch = []
    for mid, j in loaded.items():
        starters = set(j.get("starters") or [])
        for pid, (tid, st) in (j.get("players") or {}).items():
            pid = int(pid); Pcnt[pid]["mp"] += 1
            if pid in starters: Pcnt[pid]["st"] += 1
            if tid: teams_of[pid][int(tid)] += 1
            for src, dst in B.MATCH_PLAYER:
                v = st.get(src)
                if isinstance(v, list): v = v[0]
                v = B.num(v)
                if v is not None: Psum[pid][dst] += v
            for src, dst in B.MATCH_TOTALS.items():
                v = st.get(src)
                if isinstance(v, list) and len(v) > 1 and B.num(v[1]) is not None: Psum[pid][dst] += B.num(v[1])
            permatch.append(([mid, pid, tid, 1 if pid in starters else 0], st))
    n_fin, n_det = len(finished), len(loaded)
    detail_ok = n_fin > 0 and n_det >= 0.98 * n_fin

    pcols = ["id", "n", "t", "pos", "mp", "st", "min", "rt", "g", "gp", "a", "xg", "npxg", "xgot", "xa", "sh", "sot", "kp", "bcc", "bcm",
             "pas", "pas_att", "pasp", "lb", "cr", "lbr", "to", "tob", "dr", "dr_att", "du", "ae", "ae_att", "gdu", "gdu_att",
             "tk", "int", "clr", "blk", "rec", "da", "dis", "dp", "fo", "fw", "yc", "rc", "pw", "pc", "cs", "gc", "sv", "svp", "gpv", "teams"]
    team_ids = {int(t["id"]) - shift for t in teams_src}
    prows = []; nhm = 0
    members = {int(x) for t in teams_src for x in t.get("p", [])}
    for pid_s, p in P.items():
        pid_app = int(pid_s)
        if members and pid_app not in members: continue
        tid_app = p.get("t")
        v = p.get("v")
        if not isinstance(v, list): continue
        vals = dict(zip(keys, v))
        if not vals.get("min"): continue
        pid = pid_app - shift
        if isinstance(p.get("hm"), str) and p["hm"].strip("0"): nhm += 1
        row = {"id": pid, "n": p.get("n"), "t": (int(tid_app) - shift) if tid_app else None, "pos": p.get("pos")}
        for c in pcols:
            if c in row: continue
            if c in vals: row[c] = vals[c]
        row["gp"] = vals.get("pg")
        row["gpv"] = vals.get("gp")
        if detail_ok and pid in Pcnt:
            row["st"] = Pcnt[pid]["st"]
            for c in ("npxg", "pas_att", "dr_att", "ae_att", "gdu_att", "gdu"):
                if row.get(c) is None and c in Psum[pid]: row[c] = B.rnd(Psum[pid][c], 2)
        tl = teams_of.get(pid)
        row["teams"] = sorted(tl) if tl and len(tl) > 1 else None
        prows.append([row.get(c) for c in pcols])
    prows.sort(key=lambda r: -(r[pcols.index("min")] or 0))

    tcols = ["id", "n", "rk", "pl", "w", "d", "l", "pts", "gf", "ga", "rt", "poss", "xg", "xga", "xgd", "cor", "sot", "sh", "bc", "apas",
             "tk", "int", "clr", "sv", "spg", "spga", "fo", "yc", "rc", "tob", "cs", "xgf_m", "xga_m"]
    trows = []
    for t in teams_src:
        tid_app = int(t["id"]); s = (TS.get(str(tid_app)) or {}).get("v") or (TS.get(str(tid_app)) or {}).get("s") or {}
        row = {"id": tid_app - shift, "n": t.get("n"), "rk": t.get("rk"), "pl": t.get("pl"), "w": t.get("w"), "d": t.get("d"), "l": t.get("l"),
               "pts": t.get("pts"), "gf": t.get("gf"), "ga": t.get("ga")}
        for c, src in (("rt", "rt"), ("poss", "poss_pm"), ("xg", "xg"), ("xga", "xga"), ("xgd", "xgd"), ("cor", "cor_pm"), ("sot", "sot_pm"), ("sh", "sh_pm"),
                       ("bc", "bc_pm"), ("tk", "tk_pm"), ("int", "int_pm"), ("clr", "clr_pm"), ("sv", "sv_pm"), ("fo", "fo_pm"), ("yc", "yc_pm"), ("rc", "rc_pm"),
                       ("tob", "tob_pm"), ("cs", "cs")):
            row[c] = s.get(src)
        trows.append([row.get(c) for c in tcols])
    trows.sort(key=lambda r: (r[2] or 999))

    mk = ["id", "rd", "utc", "h", "a", "hg", "ag", "fin"]
    mrows = [[m[k] for k in mk] for m in matches]
    starters = []
    for m in matches:
        j = loaded.get(m["id"])
        starters.append(sorted(j.get("starters") or []) if j and j.get("starters") else None)
    gaps = []
    if nhm == 0: gaps.append("heatmap")
    notes = ["congelato dalla stagione corrente"]
    if lid in A.UEFA: notes.append("id originali FotMob (nell'app sono spostati di lega*10000000)")
    out = {"v": 1, "lid": lid, "name": A.comp_name(lid), "season": label, "key": key, "ids": "fotmob", "app_id_shift": shift,
           "built": time.strftime("%Y-%m-%d %H:%M"), "frozen_from": "stagione corrente",
           "cov": {"matches": len(matches), "finished": n_fin, "details": n_det, "players": len(prows), "teams": len(trows), "heatmap_players": nhm},
           "nd": gaps, "notes": notes,
           "players": {"cols": pcols, "rows": prows}, "teams": {"cols": tcols, "rows": trows},
           "matches": {"cols": mk, "rows": mrows}, "starters": starters}
    info = {"lid": lid, "key": key, "label": label, "complete": complete, "finished": n_fin, "matches": len(matches), "details": n_det, "players": len(prows)}
    if not dry:
        A.atomic_json(f"{A.ARCH}/{key}/{lid}.json", out)
        if permatch:
            ks = sorted({k for _, st in permatch for k in st})
            rows = [[*r, *[((st[k][0] if isinstance(st.get(k), list) else st.get(k)) if k in st else None) for k in ks]] for r, st in permatch]
            A.atomic_json(f"{B.BOX}/{key}/{lid}.json", {"lid": lid, "key": key, "cols": ["match", "player", "team", "starter"] + ks, "rows": rows})
    return info, None

def B_compact(j, mid):
    import archive_backfill as AB
    return AB.compact_match(j, mid)

def prune(dry, keep=2):
    """tiene solo le `keep` coorti (anni di inizio) più recenti presenti nell'archivio"""
    keys = sorted({f.split("/")[-2] for f in glob.glob(f"{A.ARCH}/*/*.json")})
    cohorts = sorted({cohort_of(k) for k in keys}, reverse=True)
    drop_c = set(cohorts[keep:])
    drop = [k for k in keys if cohort_of(k) in drop_c]
    if not dry:
        import shutil
        for k in drop:
            shutil.rmtree(f"{A.ARCH}/{k}", ignore_errors=True)
            shutil.rmtree(f"{B.BOX}/{k}", ignore_errors=True)
    return keys, drop

if __name__ == "__main__":
    dry = "--dry-run" in sys.argv; force = "--force" in sys.argv
    raw = latest_raw()
    if not raw: print("nessuna cartella data/raw"); sys.exit(1)
    app = A.load_json(f"{A.ROOT}/webapp/data/app_data.json")
    print("dati grezzi:", raw, "| modalità:", "prova" if dry else "esecuzione")
    infos = []; problems = []
    for lid in A.ALL_LIDS:
        info, err = freeze_one(lid, raw, app, True)   # prima solo controllo
        if err: problems.append((lid, err)); continue
        infos.append(info)
        print(f"  {lid:6d} {A.comp_name(lid):20s} {info['label']:18s} -> {info['key']:14s} finite {info['finished']}/{info['matches']} dettagli {info['details']} giocatori {info['players']} {'conclusa' if info['complete'] else 'NON conclusa'}")
    incomplete = [i for i in infos if not i["complete"]]
    if problems: print("problemi:", problems)
    if (incomplete or problems) and not force:
        print("STOP: campionati non conclusi o dati mancanti. Rilanciare a stagione finita, oppure usare --force.")
        sys.exit(2)
    if not dry:
        for lid in A.ALL_LIDS:
            freeze_one(lid, raw, app, False)
    keys, drop = prune(dry or False)
    print("stagioni in archivio:", keys, "| da eliminare (oltre le 2 più recenti):", drop or "nessuna")
    if not dry:
        idx = B.build_index()
        for s in idx["seasons"]: print("  ", s["key"], len(s["competitions"]), "competizioni, gz KB", s["gz_total"] // 1024)
    print("FATTO" + (" (prova, nessuna scrittura)" if dry else ""))
