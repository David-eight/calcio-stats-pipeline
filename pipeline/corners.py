#!/usr/bin/env python3
"""Corner PL — modello Laurens & Pålsson 2023 (NB + logistica Over/Under), solo Premier League.

Riallena sui dati recenti (non copia i coefficienti 2023). Script pensato per essere
leggero nel run_update.sh delle 05:00.

Non chiama The Odds API (i mercati corner costano crediti extra).
"""
from __future__ import annotations
import json, math, os, sys, time, datetime as dt
from collections import defaultdict
from pathlib import Path

import numpy as np
import pandas as pd
import statsmodels.api as sm
from statsmodels.discrete.discrete_model import NegativeBinomial, Logit
from scipy.stats import nbinom

ROOT = Path("/workspace/football-app")
RAW = ROOT / "data/corners"
OUTD = ROOT / "corner/data"
WEB = ROOT / "webapp/data"
MATCH_DIR = ROOT / "data/matches"
SEASONS = ["1314","1415","1516","1617","1718","1819","1920","2021","2122","2223","2324","2425","2526","2627"]
FD_URL = "https://www.football-data.co.uk/mmz4281/{s}/E0.csv"
# nomi football-data come chiave (le sigle FotMob a volte differiscono)
CANON = {"Nottm Forest": "Nott'm Forest", "Nottingham Forest": "Nott'm Forest",
         "Spurs": "Tottenham", "Man Utd": "Man United", "Manchester United": "Man United",
         "Manchester City": "Man City", "Newcastle United": "Newcastle",
         "Wolverhampton": "Wolves", "West Brom": "West Brom"}
def canon(name):
    name = str(name).strip()
    return CANON.get(name, name)
LINES = [7.5, 8.5, 9.5, 10.5, 11.5, 12.5]
COVID_CUT = dt.date(2020, 3, 13)
TRAIN_TEST_SEASON = "2526"  # stagione completa più recente, tenuta fuori dal backtest
MAX_Y = 20
SPEC = ROOT / "data/corners/spec.json"
AWAY_COMP = 1.3  # §5.1.3 eq. (5.2)

def log(msg):
    print(msg, flush=True)

def parse_date(s, tm=None):
    s = str(s).strip()
    d = None
    for fmt in ("%d/%m/%Y", "%d/%m/%y"):
        try:
            d = dt.datetime.strptime(s, fmt).date()
            break
        except ValueError:
            pass
    if d is None:
        return None
    hh, mm = 15, 0
    if tm and str(tm) not in ("", "nan"):
        try:
            parts = str(tm).split(":")
            hh, mm = int(parts[0]), int(parts[1])
        except Exception:
            pass
    return dt.datetime(d.year, d.month, d.day, hh, mm)

def season_label(code):
    a, b = int(code[:2]), int(code[2:])
    return f"20{a:02d}/20{b:02d}"

def num(x):
    try:
        if x is None or (isinstance(x, float) and math.isnan(x)):
            return None
        v = float(x)
        return v if math.isfinite(v) else None
    except Exception:
        return None

def fd_download():
    RAW.mkdir(parents=True, exist_ok=True)
    try:
        import requests
    except Exception:
        return
    for s in SEASONS:
        dest = RAW / f"E0_{s}.csv"
        # aggiorna sempre la stagione in corso; le altre solo se mancano
        if dest.exists() and s != SEASONS[-1] and dest.stat().st_size > 1000:
            continue
        try:
            r = requests.get(FD_URL.format(s=s), timeout=30)
            if r.status_code == 200 and len(r.content) > 500:
                dest.write_bytes(r.content)
                log(f"scaricato E0_{s}.csv ({len(r.content)} byte)")
        except Exception as e:
            log(f"avviso: download E0_{s} fallito ({e})")

def load_fd():
    rows = []
    for s in SEASONS:
        fp = RAW / f"E0_{s}.csv"
        if not fp.exists():
            log(f"manca {fp}")
            continue
        df = pd.read_csv(fp)
        df = df.dropna(subset=["HomeTeam", "AwayTeam"])
        for _, r in df.iterrows():
            t = parse_date(r.get("Date"), r.get("Time"))
            if t is None:
                continue
            hc, ac = num(r.get("HC")), num(r.get("AC"))
            hg, ag = num(r.get("FTHG")), num(r.get("FTAG"))
            played = hc is not None and ac is not None and hg is not None and ag is not None
            hs, ast_ = num(r.get("HS")), num(r.get("AS"))
            hst, astt = num(r.get("HST")), num(r.get("AST"))
            soff_h = (hs - hst) if hs is not None and hst is not None else None
            soff_a = (ast_ - astt) if ast_ is not None and astt is not None else None
            oh = num(r.get("AvgH")) or num(r.get("B365H")) or num(r.get("BbAvH"))
            od = num(r.get("AvgD")) or num(r.get("B365D")) or num(r.get("BbAvD"))
            oa = num(r.get("AvgA")) or num(r.get("B365A")) or num(r.get("BbAvA"))
            rows.append({
                "season": s, "t": t, "h": canon(r["HomeTeam"]), "a": canon(r["AwayTeam"]),
                "hc": hc, "ac": ac, "tot": (hc + ac) if played else None,
                "hg": hg, "ag": ag, "hthg": num(r.get("HTHG")), "htag": num(r.get("HTAG")),
                "sot_h": hst, "sot_a": astt, "soff_h": soff_h, "soff_a": soff_a,
                "fouls_h": num(r.get("HF")), "fouls_a": num(r.get("AF")),
                "oh": oh, "od": od, "oa": oa, "src": "fd", "mid": None, "hid": None, "aid": None,
                "cor1_h": None, "cor1_a": None, "played": played,
            })
    return rows

def extract_fm_stats(mid):
    fp = MATCH_DIR / f"{mid}.json"
    if not fp.exists():
        return None
    try:
        m = json.loads(fp.read_text())
    except Exception:
        return None
    periods = ((m.get("content") or {}).get("stats") or {}).get("Periods") or {}
    def grab(period, key):
        p = periods.get(period) or {}
        for grp in p.get("stats") or []:
            for st in grp.get("stats") or []:
                if st.get("key") == key or str(st.get("title") or "").lower() == key:
                    v = st.get("stats")
                    if isinstance(v, list) and len(v) >= 2:
                        return num(v[0]), num(v[1])
        return None, None
    out = {}
    out["hc"], out["ac"] = grab("All", "corners")
    out["cor1_h"], out["cor1_a"] = grab("FirstHalf", "corners")
    out["cor2_h"], out["cor2_a"] = grab("SecondHalf", "corners")
    out["sot_h"], out["sot_a"] = grab("All", "ShotsOnTarget")
    out["soff_h"], out["soff_a"] = grab("All", "ShotsOffTarget")
    out["fouls_h"], out["fouls_a"] = grab("All", "fouls")
    # shots off might be under title
    if out["soff_h"] is None:
        out["soff_h"], out["soff_a"] = grab("All", "ShotsOffTarget")
    hs, a_s = grab("All", "total_shots")
    if out["soff_h"] is None and hs is not None and out["sot_h"] is not None:
        out["soff_h"], out["soff_a"] = hs - out["sot_h"], (a_s or 0) - (out["sot_a"] or 0)
    return out

def load_app():
    app = json.loads((WEB / "app_data.json").read_text())
    matches = json.loads((WEB / "matches.json").read_text())
    teams = {}
    league = next(L for L in app["L"] if L["id"] == 47)
    for t in league["t"]:
        teams[t["id"]] = {"id": t["id"], "n": t["n"], "sn": t.get("sn") or t["n"], "col": t.get("col") or "#5b8fd0"}
    bets = None
    bp = WEB / "bets.js"
    if bp.exists():
        txt = bp.read_text()
        bets = json.loads(txt[txt.find("=") + 1:].rstrip().rstrip(";"))
    return app, matches, teams, bets

def merge_fotmob(rows, matches, teams):
    """Aggiunge le partite già giocate della stagione in corso assenti da football-data (es. G14)
    e recupera i corner 1°/2° tempo da FotMob per la quota tempi."""
    pl = matches["F"]["47"]
    # indice FD per data+nomi approssimati e per data+gol
    by_date = defaultdict(list)
    for r in rows:
        if r["season"] == "2627":
            by_date[r["t"].date()].append(r)
    # mappa nomi FD <-> id, dalla stagione in corso già presenti
    name_of = {tid: teams[tid]["n"] for tid in teams}
    sn_of = {tid: teams[tid]["sn"] for tid in teams}
    # alias FD tipici
    ALIAS = {
        "Man City": "Man City", "Man United": "Man United", "Nott'm Forest": "Nottm Forest",
        "Newcastle": "Newcastle", "Wolves": "Wolves", "Spurs": "Tottenham",
    }
    def match_row(date, hid, aid, hg, ag):
        cands = by_date.get(date, [])
        # prefer exact goals
        for r in cands:
            if r["played"] and r["hg"] == hg and r["ag"] == ag:
                # name loose
                return r
        if len(cands) == 1:
            return cands[0]
        return None

    half = []  # (tot, h1) for share
    added = 0
    filled = 0
    for rec in pl:
        mid, rd, iso, hid, aid, hg, ag, played = rec
        t = dt.datetime.fromisoformat(iso.replace("Z", "+00:00")).replace(tzinfo=None)
        fm = extract_fm_stats(mid) if played else None
        if played and fm and fm.get("cor1_h") is not None and fm.get("hc") is not None:
            half.append((fm["hc"] + fm["ac"], (fm["cor1_h"] or 0) + (fm["cor1_a"] or 0)))
        # already in FD?
        found = None
        for r in by_date.get(t.date(), []):
            # attach ids when we can pair
            if r["hid"]:
                if r["hid"] == hid and r["aid"] == aid:
                    found = r
                    break
                continue
        if found is None:
            # pair unused FD rows same date by score
            for r in by_date.get(t.date(), []):
                if r["hid"] is not None:
                    continue
                if played and r["played"] and r["hg"] == hg and r["ag"] == ag:
                    found = r
                    break
        if found is not None:
            found["mid"] = mid
            found["hid"] = hid
            found["aid"] = aid
            found["rd"] = rd
            if fm:
                if found["cor1_h"] is None and fm.get("cor1_h") is not None:
                    found["cor1_h"], found["cor1_a"] = fm["cor1_h"], fm["cor1_a"]
                    filled += 1
            continue
        if played and fm and fm.get("hc") is not None:
            rows.append({
                "season": "2627", "t": t, "h": canon(sn_of.get(hid, str(hid))), "a": canon(sn_of.get(aid, str(aid))),
                "hc": fm["hc"], "ac": fm["ac"], "tot": fm["hc"] + fm["ac"],
                "hg": hg, "ag": ag, "hthg": None, "htag": None,
                "sot_h": fm.get("sot_h"), "sot_a": fm.get("sot_a"),
                "soff_h": fm.get("soff_h"), "soff_a": fm.get("soff_a"),
                "fouls_h": fm.get("fouls_h"), "fouls_a": fm.get("fouls_a"),
                "oh": None, "od": None, "oa": None, "src": "fotmob",
                "mid": mid, "hid": hid, "aid": aid, "rd": rd,
                "cor1_h": fm.get("cor1_h"), "cor1_a": fm.get("cor1_a"),
                "played": True,
            })
            by_date[t.date()].append(rows[-1])
            added += 1
        elif not played:
            rows.append({
                "season": "2627", "t": t, "h": canon(sn_of.get(hid, str(hid))), "a": canon(sn_of.get(aid, str(aid))),
                "hc": None, "ac": None, "tot": None,
                "hg": None, "ag": None, "hthg": None, "htag": None,
                "sot_h": None, "sot_a": None, "soff_h": None, "soff_a": None,
                "fouls_h": None, "fouls_a": None,
                "oh": None, "od": None, "oa": None, "src": "calendar",
                "mid": mid, "hid": hid, "aid": aid, "rd": rd,
                "cor1_h": None, "cor1_a": None, "played": False,
            })
    share = (sum(h1 for _, h1 in half) / sum(tot for tot, _ in half)) if half and sum(tot for tot, _ in half) else None
    log(f"FotMob: +{added} partite assenti da football-data, {filled} con corner 1° t, quota 1° tempo {share and round(share,3)} su {len(half)} partite")
    return share, len(half)

def covid_keep(r):
    if r["season"] == "2021":
        return False
    if r["season"] == "1920" and r["t"].date() > COVID_CUT:
        return False
    return True

# ---------- medie mobili come nello studio §5.1.2 ----------
FAM_KEYS = [
    "cor_for", "cor_ag", "g_for", "g_ag", "htg_for", "htg_ag",
    "sot", "soff", "fouls", "ppg", "form",
]

def rec_of(r, side):
    """Statistiche della squadra 'h' o 'a' in una partita già giocata."""
    if side == "h":
        pts = 3 if r["hg"] > r["ag"] else (1 if r["hg"] == r["ag"] else 0)
        form = pts * 1.0  # casa: away compensation = 1
        return dict(cor_for=r["hc"], cor_ag=r["ac"], g_for=r["hg"], g_ag=r["ag"],
                    htg_for=r["hthg"], htg_ag=r["htag"], sot=r["sot_h"], soff=r["soff_h"],
                    fouls=r["fouls_h"], ppg=pts, form=form, home=True)
    else:
        pts = 3 if r["ag"] > r["hg"] else (1 if r["ag"] == r["hg"] else 0)
        form = pts * AWAY_COMP
        return dict(cor_for=r["ac"], cor_ag=r["hc"], g_for=r["ag"], g_ag=r["hg"],
                    htg_for=r["htag"], htg_ag=r["hthg"], sot=r["sot_a"], soff=r["soff_a"],
                    fouls=r["fouls_a"], ppg=pts, form=form, home=False)

def mean_or(xs, fallback):
    xs = [x for x in xs if x is not None]
    if xs:
        return sum(xs) / len(xs)
    return fallback

def avgs_from(history, init, home_only=None, k=None):
    """history: list of rec dicts, chronological. init: dict of means.
    k=None -> media stagione (partite già giocate, non paddate).
    k=3/4/5 -> media delle ultime k, con padding iniziale = media stagione precedente."""
    hist = history
    if home_only is True:
        hist = [x for x in history if x["home"]]
        init_use = {k0: init.get(k0 + "_h", init.get(k0)) for k0 in FAM_KEYS}
    elif home_only is False:
        hist = [x for x in history if not x["home"]]
        init_use = {k0: init.get(k0 + "_a", init.get(k0)) for k0 in FAM_KEYS}
    else:
        init_use = init
    out = {}
    if k is None:
        if hist:
            for key in FAM_KEYS:
                out[key] = mean_or([x[key] for x in hist], init_use.get(key))
        else:
            for key in FAM_KEYS:
                out[key] = init_use.get(key)
        return out
    # padda in testa con la media precedente
    pad = [{key: init_use.get(key) for key in FAM_KEYS} for _ in range(k)]
    seq = pad + hist
    last = seq[-k:]
    for key in FAM_KEYS:
        out[key] = mean_or([x[key] for x in last], init_use.get(key))
    return out

def team_init_from_season(played, bottom=False):
    """Medie per squadra (e medie del quarto basso per i promossi)."""
    by = defaultdict(list)
    for r in played:
        by[r["h"]].append(rec_of(r, "h"))
        by[r["a"]].append(rec_of(r, "a"))
    means = {}
    table = []
    for team, recs in by.items():
        m = {k: mean_or([x[k] for x in recs], None) for k in FAM_KEYS}
        recs_h = [x for x in recs if x["home"]]
        recs_a = [x for x in recs if not x["home"]]
        for k in FAM_KEYS:
            m[k + "_h"] = mean_or([x[k] for x in recs_h], m[k])
            m[k + "_a"] = mean_or([x[k] for x in recs_a], m[k])
        pts = sum(x["ppg"] * 1 for x in recs)  # already 3/1/0
        # points total = sum of ppg
        m["_pts"] = sum(x["ppg"] for x in recs)
        means[team] = m
        table.append((team, m["_pts"]))
    table.sort(key=lambda x: -x[1])
    n = len(table)
    q = max(1, n // 4)
    bottom_teams = [t for t, _ in table[-q:]] if n else []
    if bottom_teams:
        b = {}
        for k in list(FAM_KEYS) + [k + "_h" for k in FAM_KEYS] + [k + "_a" for k in FAM_KEYS]:
            b[k] = mean_or([means[t][k] for t in bottom_teams], None)
    else:
        b = {k: None for k in FAM_KEYS}
    return means, b

def assign_gw(season_rows):
    played_or_all = sorted(season_rows, key=lambda r: r["t"])
    # 10 partite a giornata in PL
    for i, r in enumerate(played_or_all):
        r["gw"] = 1 + (i // 10)
    return season_rows

def build_features(rows):
    rows = sorted(rows, key=lambda r: (r["season"], r["t"], r["h"]))
    by_season = defaultdict(list)
    for r in rows:
        by_season[r["season"]].append(r)
    prev_means, prev_bottom = {}, {}
    prev_teams = set()
    feat_rows = []
    for s in SEASONS:
        season_rows = by_season.get(s, [])
        if not season_rows:
            continue
        assign_gw(season_rows)
        history = defaultdict(list)  # team -> recs already played
        # precompute chronological
        ordered = sorted(season_rows, key=lambda r: r["t"])
        # table points before each match
        pts = defaultdict(int)
        played_n = defaultdict(int)
        for r in ordered:
            h, a = r["h"], r["a"]
            init_h = prev_means.get(h) or prev_bottom or {}
            init_a = prev_means.get(a) or prev_bottom or {}
            # promoted?
            r["prom_h"] = h not in prev_teams and bool(prev_teams)
            r["prom_a"] = a not in prev_teams and bool(prev_teams)
            # averages
            prefixes = {
                "H": (history[h], init_h, None),
                "Hh": (history[h], init_h, True),
                "Ha": (history[h], init_h, False),
                "A": (history[a], init_a, None),
                "Ah": (history[a], init_a, True),
                "Aa": (history[a], init_a, False),
            }
            feats = {}
            for pref, (hist, init, ho) in prefixes.items():
                for klen, name in ((None, "avg"), (3, "avg3"), (4, "avg4"), (5, "avg5")):
                    av = avgs_from(hist, init, home_only=ho, k=klen)
                    for key, val in av.items():
                        feats[f"{pref}_{name}_{key}"] = val
            # game week, odds, motivation
            feats["gw"] = r["gw"]
            feats["oh"] = r["oh"]
            feats["od"] = r["od"]
            feats["oa"] = r["oa"]
            # table before match
            table = sorted({tm: pts[tm] for tm in set(list(pts) + [h, a])}.items(), key=lambda x: -x[1])
            # include all teams that will play this season? use current pts only
            # better: all teams seen plus current
            all_t = set(x["h"] for x in season_rows) | set(x["a"] for x in season_rows)
            tab = sorted(((tm, pts[tm]) for tm in all_t), key=lambda x: (-x[1], x[0]))
            pos = {tm: i + 1 for i, (tm, _) in enumerate(tab)}
            n = len(tab) or 20
            ml = max(0, 38 - r["gw"] + 1)  # matches left including this one? study: matches left current season
            # after gw-1 played, matches left = 38-(gw-1) = 39-gw, including this match 38-gw+1
            def mot(team):
                if ml > 5:
                    return 0
                tt, tb = pos[team], n - pos[team] + 1
                return 1 if (tt <= 7 or tb <= 5) else 0
            feats["mot_h"] = mot(h)
            feats["mot_a"] = mot(a)
            r["feats"] = feats
            r["n_h"] = len(history[h])
            r["n_a"] = len(history[a])
            # last-5 and season averages for display (corners)
            r["seas_h_for"] = feats.get("H_avg_cor_for")
            r["seas_h_ag"] = feats.get("H_avg_cor_ag")
            r["seas_a_for"] = feats.get("A_avg_cor_for")
            r["seas_a_ag"] = feats.get("A_avg_cor_ag")
            r["l5_h_for"] = feats.get("H_avg5_cor_for")
            r["l5_h_ag"] = feats.get("H_avg5_cor_ag")
            r["l5_a_for"] = feats.get("A_avg5_cor_for")
            r["l5_a_ag"] = feats.get("A_avg5_cor_ag")
            feat_rows.append(r)
            if r["played"]:
                history[h].append(rec_of(r, "h"))
                history[a].append(rec_of(r, "a"))
                if r["hg"] > r["ag"]:
                    pts[h] += 3
                elif r["hg"] < r["ag"]:
                    pts[a] += 3
                else:
                    pts[h] += 1
                    pts[a] += 1
                played_n[h] += 1
                played_n[a] += 1
        # store season means for next (only played, non-covid if we want initials even for 2021?)
        played = [r for r in season_rows if r["played"]]
        if played:
            prev_means, prev_bottom = team_init_from_season(played)
            prev_teams = set(prev_means)
    return feat_rows

# famiglie: una per (squadra casa/ospite × statistica), 8 medie ciascuna
FAMILY = []
for side in ("H", "A"):
    # overall + home-only for home team, away-only for away team? Study: 8 sub-vars
    # Home team: season, avg3, avg4, avg5, home-season, home-avg3/4/5
    # Away team: season, avg3, avg4, avg5, away-season, away-avg3/4/5
    loc_prefix = "Hh" if side == "H" else "Aa"
    for key in FAM_KEYS:
        members = []
        for plen, pn in ((side, "avg"), (side, "avg3"), (side, "avg4"), (side, "avg5"),
                         (loc_prefix, "avg"), (loc_prefix, "avg3"), (loc_prefix, "avg4"), (loc_prefix, "avg5")):
            members.append(f"{plen}_{pn}_{key}")
        FAMILY.append((f"{side}_{key}", members))
EXTRAS = ["gw", "oh", "od", "oa", "mot_h", "mot_a"]

def col_matrix(rows, names):
    X = np.column_stack([
        np.array([r["feats"].get(n) if r["feats"].get(n) is not None else np.nan for r in rows], dtype=float)
        for n in names
    ])
    return X

def fit_nb(y, X, names):
    mask = np.isfinite(y) & np.all(np.isfinite(X), axis=1)
    if mask.sum() < 30:
        return None
    yk, Xk = y[mask], X[mask]
    Xc = sm.add_constant(Xk, has_constant="add")
    try:
        res = NegativeBinomial(yk, Xc).fit(disp=False, maxiter=200, warn_convergence=False)
        if not res.converged:
            # still use if params exist
            pass
        return {"res": res, "names": names, "mask_n": int(mask.sum())}
    except Exception as e:
        return None

def fit_logit(y, X, names):
    mask = np.isfinite(y) & np.all(np.isfinite(X), axis=1)
    if mask.sum() < 30:
        return None
    yk, Xk = y[mask], X[mask]
    if yk.min() == yk.max():
        return None
    Xc = sm.add_constant(Xk, has_constant="add")
    try:
        res = Logit(yk, Xc).fit(disp=False, maxiter=200, warn_convergence=False)
        return {"res": res, "names": names, "mask_n": int(mask.sum())}
    except Exception:
        return None

def pvals(model):
    # const + coefficienti; in NB l'ultimo parametro è alpha e va ignorato
    pv = model["res"].pvalues
    names = model["names"]
    n = 1 + len(names)
    if len(pv) < n:
        return {}
    return {names[i]: float(pv[i + 1]) for i in range(len(names))}

def aic_bic(model):
    r = model["res"]
    return float(r.aic), float(r.bic)

def pick_family(rows, y, family_members, kind="nb"):
    best, best_p, best_name = None, 1.0, None
    for name in family_members:
        X = col_matrix(rows, [name])
        m = fit_nb(y, X, [name]) if kind == "nb" else fit_logit(y, X, [name])
        if not m:
            continue
        pv = pvals(m).get(name, 1.0)
        if pv < best_p:
            best, best_p, best_name = m, pv, name
    return best_name

def stepwise(rows, y, names, kind="nb", criterion="aic"):
    current = list(names)
    def fit(ns):
        if not ns:
            return None
        X = col_matrix(rows, ns)
        return fit_nb(y, X, ns) if kind == "nb" else fit_logit(y, X, ns)
    m = fit(current)
    if not m:
        return None, []
    def score(mod):
        a, b = aic_bic(mod)
        return a if criterion == "aic" else b
    best = m
    best_s = score(m)
    improved = True
    while improved and len(current) > 0:
        improved = False
        cand = None
        for i, nm in enumerate(current):
            trial = current[:i] + current[i + 1:]
            mt = fit(trial)
            if not mt:
                continue
            s = score(mt)
            if s < best_s - 1e-6:
                best_s, cand, best = s, trial, mt
        if cand is not None:
            current = cand
            improved = True
    return best, current

MED = {}  # mediane di produzione, per completare quote o medie mancanti

def fill(feats, names):
    out = {}
    for n in names:
        v = feats.get(n)
        if v is None or not (isinstance(v, (int, float)) and math.isfinite(v)):
            v = MED.get(n)
        out[n] = v
    return out

def nb_predict_mu(model, feats):
    names = model["names"]
    beta = model["res"].params  # const + names, then maybe alpha
    k = 1 + len(names)
    b = np.asarray(beta[:k], dtype=float)
    feats = fill(feats, names)
    x = [1.0]
    for n in names:
        v = feats.get(n)
        if v is None or not math.isfinite(v):
            return None
        x.append(v)
    lin = float(np.dot(b, x))
    # log link
    mu = math.exp(min(max(lin, -5), 5))  # cap for safety
    return mu

def nb_alpha(model):
    """alpha di statsmodels: Var = μ + α μ². Nello studio θ di MASS è 1/α."""
    res = model["res"]
    p = res.params
    names = list(getattr(p, "index", []))
    if names:
        for key in ("alpha", "lnalpha"):
            if key in names:
                v = float(p[key])
                return math.exp(v) if key == "lnalpha" else v
    k = 1 + len(model["names"])
    if len(p) <= k:
        return 0.02
    v = float(p[k] if not names else p.iloc[k] if hasattr(p, "iloc") else p[k])
    # se è log-alpha è tipicamente negativo / vicino a 0; alpha grezzo è piccolo (~0.01)
    return math.exp(v) if v < 0 else v

def nb_theta(model):
    a = max(nb_alpha(model), 1e-6)
    return 1.0 / a

def nb_pmf(mu, theta, ymax=MAX_Y):
    # nbinom in scipy: n=theta, p=theta/(theta+mu), P(Y=k)
    n = max(theta, 1e-3)
    p = n / (n + mu)
    return [float(nbinom.pmf(k, n, p)) for k in range(ymax + 1)]

def nb_cdf_le(mu, theta, k):
    n = max(theta, 1e-3)
    p = n / (n + mu)
    return float(nbinom.cdf(k, n, p))

def range80(mu, theta, ymax=30):
    n = max(theta, 1e-3)
    p = n / (n + mu)
    lo = int(nbinom.ppf(0.10, n, p))
    hi = int(nbinom.ppf(0.90, n, p))
    return [max(0, lo), hi]

def logit_p(model, feats):
    names = model["names"]
    b = np.asarray(model["res"].params, dtype=float)
    feats = fill(feats, names)
    x = [1.0]
    for n in names:
        v = feats.get(n)
        if v is None or not math.isfinite(v):
            return None
        x.append(v)
    if len(b) != len(x):
        return None
    z = float(np.dot(b, x))
    z = min(max(z, -20), 20)
    return 1.0 / (1.0 + math.exp(-z))

def ll_brier(ps, ys):
    ps = np.clip(np.asarray(ps, float), 1e-6, 1 - 1e-6)
    ys = np.asarray(ys, float)
    ll = -float(np.mean(ys * np.log(ps) + (1 - ys) * np.log(1 - ps)))
    br = float(np.mean((ps - ys) ** 2))
    return ll, br

def metrics_block(y_true, mu, p_under, line=10.5):
    y = np.asarray(y_true, float)
    mae = float(np.mean(np.abs(mu - y)))
    # under line
    yu = (y < line).astype(float)
    ll, br = ll_brier(p_under, yu)
    return {"n": int(len(y)), "mae": round(mae, 3), "logloss_u10.5": round(ll, 4), "brier_u10.5": round(br, 4)}

def model_to_json(model, kind):
    if not model:
        return None
    names = ["intercept"] + model["names"]
    params = [float(x) for x in model["res"].params[:len(names)]]
    out = {"vars": names, "beta": [round(x, 4) for x in params], "n": model["mask_n"]}
    if kind == "nb":
        out["theta"] = round(nb_theta(model), 3)
        a, b = aic_bic(model)
        out["aic"] = round(a, 1)
        out["bic"] = round(b, 1)
    return out

def tipo_from_x(px):
    if not px or len(px) < 3:
        return None, None
    ph, pd, pa = px
    mx = max(ph, pa)
    if mx >= 0.60:
        who = "casa" if ph >= pa else "trasferta"
        return "partita sbilanciata", f"Il modello gol dà il {mx*100:.0f}% alla vittoria della {who}."
    if mx >= 0.50:
        who = "casa" if ph >= pa else "trasferta"
        return "partita un po' sbilanciata", f"Leggero favore per la {who} ({mx*100:.0f}%)."
    return "partita equilibrata", f"Probabilità vicine (1 {ph*100:.0f}% · X {pd*100:.0f}% · 2 {pa*100:.0f}%)."

def reliability(r):
    n = min(r.get("n_h") or 0, r.get("n_a") or 0)
    gw = r.get("gw") or 1
    prom = r.get("prom_h") or r.get("prom_a")
    if gw <= 5 or n < 5:
        return "bassa", "Poche partite in stagione: le medie usano ancora i valori iniziali della stagione precedente (o del quarto basso, se la squadra è appena promossa)."
    if gw <= 10 or n < 10 or prom:
        return "media", "Le medie di stagione si stanno ancora consolidando, o una delle due squadre è stata promossa."
    return "alta", "Entrambe le squadre hanno già almeno 10 partite in stagione; le medie dello studio sono più stabili."

def main():
    t0 = time.time()
    fd_download()
    rows = load_fd()
    log(f"football-data: {len(rows)} righe")
    app, matches, teams, bets = load_app()
    half_share, half_n = merge_fotmob(rows, matches, teams)
    # COVID filter for modelling (keep rows but mark)
    for r in rows:
        r["ok"] = covid_keep(r)
    feat_rows = build_features(rows)
    # datasets
    def is_train(r):
        return r["ok"] and r["played"] and r["tot"] is not None and r["season"] != TRAIN_TEST_SEASON and r["season"] != "1314"
    def is_test(r):
        return r["ok"] and r["played"] and r["tot"] is not None and r["season"] == TRAIN_TEST_SEASON
    def is_prod(r):
        return r["ok"] and r["played"] and r["tot"] is not None and r["season"] != "1314"

    train = [r for r in feat_rows if is_train(r)]
    test = [r for r in feat_rows if is_test(r)]
    prod = [r for r in feat_rows if is_prod(r)]
    log(f"train {len(train)}  test {len(test)} ({season_label(TRAIN_TEST_SEASON)})  prod {len(prod)}")

    y_train = np.array([r["tot"] for r in train], float)
    # selezione famiglie + stepwise sul train (come nello studio, poi rialleno in produzione)
    def select_and_fit(rows, y, kind, crit):
        chosen = []
        for fam, members in FAMILY:
            nm = pick_family(rows, y, members, kind=kind)
            if nm:
                chosen.append(nm)
        extras = []
        for e in EXTRAS:
            col = np.array([r["feats"].get(e) if r["feats"].get(e) is not None else np.nan for r in rows], float)
            if np.isfinite(col).sum() > 0.8 * len(rows):
                extras.append(e)
        names = chosen + extras
        m, kept = stepwise(rows, y, names, kind=kind, criterion=crit)
        return m, kept, names

    full = "--full" in sys.argv or not SPEC.exists()
    cached = None
    if not full and SPEC.exists():
        try:
            cached = json.loads(SPEC.read_text())
        except Exception:
            cached = None
    if cached and cached.get("nb_vars") and cached.get("logit_vars") and not full:
        log("uso variabili già selezionate (passare --full per ricalcolarle)")
        nb_vars = cached["nb_vars"]
        nb_cv = fit_nb(y_train, col_matrix(train, nb_vars), nb_vars)
        if not nb_cv:
            raise SystemExit("NB: stima fallita")
        log_models_cv = {}
        for line in LINES:
            yb = np.array([1.0 if r["tot"] < line else 0.0 for r in train])
            kept = cached["logit_vars"].get(str(line)) or []
            m = fit_logit(yb, col_matrix(train, kept), kept) if kept else None
            log_models_cv[line] = (m, kept)
        log(f"  NB variabili tenute ({len(nb_vars)}): {', '.join(nb_vars)}")
    else:
        log("selezione medie + stepwise AIC (NB)…")
        nb_cv, nb_vars, nb_all = select_and_fit(train, y_train, "nb", "aic")
        if not nb_cv:
            raise SystemExit("NB: stima fallita")
        log(f"  NB variabili tenute ({len(nb_vars)}): {', '.join(nb_vars)}")
        log_models_cv = {}
        for line in LINES:
            yb = np.array([1.0 if r["tot"] < line else 0.0 for r in train])  # 1 = Under, come nello studio §5
            log(f"selezione + stepwise BIC (logistica Under {line})…")
            m, kept, _ = select_and_fit(train, yb, "logit", "bic")
            log_models_cv[line] = (m, kept)
            log(f"  U{line} vars {kept}")
        SPEC.parent.mkdir(parents=True, exist_ok=True)
        SPEC.write_text(json.dumps({"nb_vars": nb_vars, "logit_vars": {str(ln): (v or []) for ln, (_, v) in log_models_cv.items()}}, indent=2))
        log(f"scritto {SPEC}")

    # naive: media train, frequenza under
    mu_naive = float(np.mean(y_train))
    # rialleno i modelli scelti sul train già fatto (stepwise ha già fittato sul train)
    # Backtest sul 2025/26
    def predict_row(r, nb_m, log_ms):
        mu = nb_predict_mu(nb_m, r["feats"])
        if mu is None:
            return None
        th = nb_theta(nb_m)
        pu_nb = {ln: nb_cdf_le(mu, th, math.floor(ln)) for ln in LINES}
        pu_lg = {}
        for ln, (m, _) in log_ms.items():
            if m:
                p = logit_p(m, r["feats"])
                pu_lg[ln] = p if p is not None else pu_nb[ln]
            else:
                pu_lg[ln] = pu_nb[ln]
        return mu, th, pu_nb, pu_lg

    tb = []
    for r in test:
        pr = predict_row(r, nb_cv, log_models_cv)
        if pr:
            tb.append((r, *pr))
    y_t = np.array([r["tot"] for r, *_ in tb], float)
    mu_t = np.array([mu for _, mu, *_ in tb], float)
    # naive constant
    naive_mae = float(np.mean(np.abs(mu_naive - y_t)))
    def eval_under(p_fun):
        out = {}
        for ln in LINES:
            yu = (y_t < ln).astype(float)
            p = np.array([p_fun(item, ln) for item in tb], float)
            # baseline: frequenza train
            p0 = float(np.mean(y_train < ln))
            ll, br = ll_brier(p, yu)
            ll0, br0 = ll_brier(np.full_like(p, p0), yu)
            out[str(ln)] = {
                "model_logloss": round(ll, 4), "base_logloss": round(ll0, 4),
                "model_brier": round(br, 4), "base_brier": round(br0, 4),
                "base_freq_under": round(p0, 3),
            }
        return out

    bt = {
        "test_season": season_label(TRAIN_TEST_SEASON),
        "n_test": int(len(y_t)),
        "n_train": int(len(train)),
        "train_seasons": "2014/15–2018/19, 2019/20 fino al 13/3/2020, 2021/22–2024/25 (esclusa 2020/21 COVID, come nello studio §3.1)",
        "mae": {"nb": round(float(np.mean(np.abs(mu_t - y_t))), 3), "naive": round(naive_mae, 3)},
        "under_logistic": eval_under(lambda item, ln: item[4][ln]),
        "under_nb": eval_under(lambda item, ln: item[3][ln]),
        "roi": "n.d. (football-data.co.uk non ha quote corner; The Odds API storica non è nel piano gratuito; non abbiamo chiamato l'API dei mercati corner)",
    }
    log(f"backtest MAE NB {bt['mae']['nb']}  naive {bt['mae']['naive']}")
    for ln in LINES:
        u = bt["under_logistic"][str(ln)]
        log(f"  U{ln} logloss {u['model_logloss']} vs base {u['base_logloss']}  brier {u['model_brier']} vs {u['base_brier']}")

    # RF opzionale, solo backtest (500 alberi, come §5.5)
    rf_note = None
    try:
        from sklearn.ensemble import RandomForestRegressor, RandomForestClassifier
        from sklearn.impute import SimpleImputer
        names_rf = nb_vars  # stesso insieme ridotto
        def mat(rs, ns):
            X = col_matrix(rs, ns)
            imp = SimpleImputer(strategy="median")
            return imp.fit_transform(X), imp
        Xtr, imp = mat(train, names_rf)
        ytr = y_train
        rf = RandomForestRegressor(n_estimators=200, random_state=1, n_jobs=1, max_features="sqrt")
        rf.fit(Xtr, ytr)
        Xte = imp.transform(col_matrix(test, names_rf))
        pred = rf.predict(Xte)
        rf_mae = float(np.mean(np.abs(pred - y_t)))
        # classificazione under 10.5
        yb = (y_train < 10.5).astype(int)
        rfc = RandomForestClassifier(n_estimators=200, random_state=1, n_jobs=1, max_features="sqrt")
        rfc.fit(Xtr, yb)
        p_u = rfc.predict_proba(Xte)[:, 1]
        yu = (y_t < 10.5).astype(float)
        ll, br = ll_brier(p_u, yu)
        p0 = float(np.mean(y_train < 10.5))
        ll0, br0 = ll_brier(np.full_like(p_u, p0), yu)
        rf_note = {"mae": round(rf_mae, 3), "u10.5_logloss": round(ll, 4), "u10.5_brier": round(br, 4),
                   "base_logloss": round(ll0, 4), "base_brier": round(br0, 4), "trees": 200}
        log(f"RF confronto MAE {rf_mae:.3f}  U10.5 logloss {ll:.4f} vs base {ll0:.4f}")
    except Exception as e:
        rf_note = {"errore": str(e)}
        log(f"RF saltata: {e}")
    bt["rf"] = rf_note

    # modello di produzione: stesse variabili, riallenato su tutte le partite ammesse fino a oggi
    log("riallenamento produzione…")
    # mediane sulle partite di produzione (serve soprattutto per le quote 1X2 assenti sul calendario)
    MED.clear()
    for nset in [sum((mem for _, mem in FAMILY), []), EXTRAS]:
        for n in nset:
            xs = [r["feats"].get(n) for r in prod if r["feats"].get(n) is not None and math.isfinite(r["feats"].get(n))]
            if xs:
                MED[n] = float(np.median(xs))

    y_prod = np.array([r["tot"] for r in prod], float)
    nb_prod = fit_nb(y_prod, col_matrix(prod, nb_vars), nb_vars)
    if not nb_prod:
        nb_prod = nb_cv
        log("avviso: fit produzione NB fallito, uso i coefficienti del train")
    log_prod = {}
    for line in LINES:
        yb = np.array([1.0 if r["tot"] < line else 0.0 for r in prod])
        kept = log_models_cv[line][1] or []
        m = fit_logit(yb, col_matrix(prod, kept), kept) if kept else None
        log_prod[line] = (m or log_models_cv[line][0], kept)

    # prossima giornata
    now = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)
    upcoming = [r for r in feat_rows if r["season"] == "2627" and not r["played"] and r.get("mid")]
    # prossimo turno = min rd tra le non giocate
    if not upcoming:
        log("nessuna partita da giocare trovata")
        nxt, rd = [], None
    else:
        rd = min(r.get("rd") or 99 for r in upcoming)
        nxt = sorted([r for r in upcoming if r.get("rd") == rd], key=lambda r: r["t"])
    log(f"prossima giornata G{rd}: {len(nxt)} partite")

    U = (bets or {}).get("U") or {}
    out_matches = []
    th = nb_theta(nb_prod)
    for r in nxt:
        pr = predict_row(r, nb_prod, log_prod)
        if not pr:
            continue
        mu, theta, pu_nb, pu_lg = pr
        pmf = nb_pmf(mu, theta)
        # per-team split
        rh = (r.get("seas_h_for") or 0) + (r.get("seas_a_ag") or 0)
        rs = (r.get("seas_a_for") or 0) + (r.get("seas_h_ag") or 0)
        s = rh + rs
        mu_h = mu * (rh / s) if s > 0 else mu * 0.55
        mu_a = mu - mu_h
        mid = str(r["mid"])
        u = U.get(mid) or {}
        px = u.get("x")
        tipo, tipo_why = tipo_from_x(px)
        rel, rel_why = reliability(r)
        lines = []
        for ln in LINES:
            p_u = pu_lg[ln]  # logistica = Under (come nello studio)
            p_o = 1 - p_u
            lines.append({
                "l": ln,
                "p_over": round(p_o, 4),
                "p_under": round(p_u, 4),
                "fair_over": round(1 / p_o, 2) if p_o > 0.02 else None,
                "fair_under": round(1 / p_u, 2) if p_u > 0.02 else None,
                "p_under_nb": round(pu_nb[ln], 4),
            })
        hid, aid = r.get("hid"), r.get("aid")
        def team(tid, name, seas_for, seas_ag, l5_for, l5_ag, n):
            info = teams.get(tid) or {"id": tid, "n": name, "sn": name, "col": "#5b8fd0"}
            return {
                "id": info["id"], "n": info["n"], "sn": info["sn"], "col": info["col"],
                "seas_for": None if seas_for is None else round(seas_for, 2),
                "seas_ag": None if seas_ag is None else round(seas_ag, 2),
                "l5_for": None if l5_for is None else round(l5_for, 2),
                "l5_ag": None if l5_ag is None else round(l5_ag, 2),
                "played": n,
            }
        half = None
        if half_share:
            half = {
                "share1": round(half_share, 3),
                "e1": round(mu * half_share, 2),
                "e2": round(mu * (1 - half_share), 2),
                "n": half_n,
            }
        iso = r["t"].replace(tzinfo=dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ") if r["t"].tzinfo else r["t"].strftime("%Y-%m-%dT%H:%M:%S") + "Z"
        out_matches.append({
            "id": r["mid"], "t": iso, "rd": r.get("rd") or rd, "gw": r.get("gw"),
            "h": team(hid, r["h"], r.get("seas_h_for"), r.get("seas_h_ag"), r.get("l5_h_for"), r.get("l5_h_ag"), r.get("n_h")),
            "a": team(aid, r["a"], r.get("seas_a_for"), r.get("seas_a_ag"), r.get("l5_a_for"), r.get("l5_a_ag"), r.get("n_a")),
            "mu": round(mu, 2), "mu_h": round(mu_h, 2), "mu_a": round(mu_a, 2),
            "range80": range80(mu, theta),
            "dist": [round(p, 4) for p in pmf],
            "lines": lines,
            "tipo": tipo, "tipo_why": tipo_why, "px": px,
            "half": half,
            "rel": rel, "rel_why": rel_why,
        })

    payload = {
        "agg": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d %H:%M"),
        "league": "Premier League",
        "round": rd,
        "n": len(out_matches),
        "half": {"share1": None if not half_share else round(half_share, 3), "n": half_n,
                 "note": "Corner 1°/2° tempo da FotMob, stagione in corso. Quota di lega applicata al totale atteso."},
        "model": {
            "nb": model_to_json(nb_prod, "nb"),
            "logit": {str(ln): model_to_json(m, "logit") for ln, (m, _) in log_prod.items()},
            "backtest": bt,
            "deviations": [
                "Niente rating FIFA/EA: la fonte dello studio non è disponibile in modo affidabile. La forma usa solo i punti partita e il fattore trasferta 1,3 (eq. 5.1–5.2); manca il FIFA compensation (eq. 5.3).",
                "Niente possesso palla nello storico football-data.co.uk, quindi quella famiglia di variabili è omessa.",
                "Tiri fuori: HS−HST e AS−AST (i tiri totali di football-data includono quelli in porta).",
                "Riallenato su stagioni più recenti; coefficienti 2023 non copiati.",
                "Logistica stimata su tutte le linee 7,5–12,5 (nello studio solo 10,5).",
                "Quote corner: The Odds API alternate_totals_corners (regione eu, endpoint per evento), una volta a giornata la mattina del primo matchday se le partite sono entro 36 h (pipeline/corners_odds.py).",
            ],
        },
        "matches": out_matches,
    }
    OUTD.mkdir(parents=True, exist_ok=True)
    txt = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    (OUTD / "corners.json").write_text(txt)
    (OUTD / "corners.js").write_text("window.CORNERS=" + txt + ";")
    log(f"scritto corner/data/corners.js  ({len(out_matches)} partite, {time.time()-t0:.1f}s)")

if __name__ == "__main__":
    main()
