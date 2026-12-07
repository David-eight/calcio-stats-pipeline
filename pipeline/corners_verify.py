#!/usr/bin/env python3
"""Verifica live del modello corner PL.

- Congela l'ultimo snapshot pre-calcio d'inizio in data/corner_predictions.jsonl
  (append-only: una riga ogni run mattutino, solo se la partita non è ancora iniziata).
  Dopo il calcio d'inizio non si scrive più su quella partita; in valutazione si usa
  l'ultimo snapshot con frozen_at < kickoff.
- Dopo le partite, legge i corner reali (football-data, altrimenti FotMob) e calcola
  MAE vs baseline ingenua, hit rate, log-loss/Brier, calibrazione, ROI piatto sulle
  giocate +EV, e (se fattibile) gli esiti delle suggerite di Ottimizza.
- Scrive corner/data/verify.js per la scheda Verifica. Lo storico 2025/26 (backtest
  tenuto fuori) è un riferimento a parte, etichettato come non live.
"""
from __future__ import annotations
import datetime as dt
import json
import math
import os
import sys
import time
from collections import defaultdict
from pathlib import Path

import numpy as np

ROOT = Path("/workspace/football-app")
sys.path.insert(0, str(ROOT / "pipeline"))
import corners as cn  # noqa: E402
import corners_odds as co  # noqa: E402

JSONL = ROOT / "data" / "corner_predictions.jsonl"
BT_CACHE = ROOT / "data" / "corners" / "backtest_rows.json"
OUT_JSON = cn.OUTD / "verify.json"
OUT_JS = cn.OUTD / "verify.js"
LINES = cn.LINES
BUCKETS = [(0.0, 0.2), (0.2, 0.4), (0.4, 0.6), (0.6, 0.8), (0.8, 1.0000001)]


def now_utc():
    return dt.datetime.now(dt.timezone.utc)


def parse_kick(iso):
    if not iso:
        return None
    s = str(iso).replace("Z", "+00:00")
    t = dt.datetime.fromisoformat(s)
    if t.tzinfo is None:
        t = t.replace(tzinfo=dt.timezone.utc)
    return t


def load_jsonl():
    rows = []
    if not JSONL.exists():
        return rows
    for line in JSONL.read_text().splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            rows.append(json.loads(line))
        except json.JSONDecodeError:
            continue
    return rows


def append_jsonl(obj):
    JSONL.parent.mkdir(parents=True, exist_ok=True)
    with JSONL.open("a") as f:
        f.write(json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n")


def last_pred(rows, mid):
    """Ultimo snapshot pre-kickoff per partita."""
    mid = str(mid)
    chosen = None
    for r in rows:
        if r.get("type", "pred") != "pred":
            continue
        if str(r.get("id")) != mid:
            continue
        kick = parse_kick(r.get("t"))
        fr = parse_kick(r.get("frozen_at"))
        if kick and fr and fr >= kick:
            continue
        chosen = r
    return chosen


def last_opt(rows, rd):
    chosen = None
    for r in rows:
        if r.get("type") != "opt":
            continue
        if int(r.get("rd") or -1) != int(rd):
            continue
        chosen = r
    return chosen


def naive_from_history():
    """Media e freq. Under su tutto lo storico ammissibile (produzione), al momento del freeze."""
    rows = cn.load_fd()
    xs = []
    for r in rows:
        if not r.get("played") or r.get("tot") is None or r.get("season") == "1314":
            continue
        if not cn.covid_keep(r):
            continue
        xs.append(r["tot"])
    if not xs:
        return 10.7, {str(ln): 0.5 for ln in LINES}
    arr = np.array(xs, float)
    freq = {str(ln): round(float(np.mean(arr < ln)), 3) for ln in LINES}
    return round(float(arr.mean()), 3), freq


def snapshot_from_match(m, mu_naive, base_under, frozen_at):
    lines = []
    for L in m.get("lines") or []:
        rec = {
            "l": L["l"],
            "p_over": L.get("p_over"),
            "p_under": L.get("p_under"),
        }
        if L.get("odd_over") and L["odd_over"] > 1:
            rec["odd_over"] = L["odd_over"]
            rec["bk_over"] = L.get("bk_over")
            rec["ev_over"] = L.get("ev_over")
        if L.get("odd_under") and L["odd_under"] > 1:
            rec["odd_under"] = L["odd_under"]
            rec["bk_under"] = L.get("bk_under")
            rec["ev_under"] = L.get("ev_under")
        lines.append(rec)
    return {
        "type": "pred",
        "id": m["id"],
        "t": m["t"],
        "rd": m.get("rd") or m.get("gw"),
        "season": "2026/2027",
        "h": {"id": m["h"]["id"], "n": m["h"]["n"], "sn": m["h"].get("sn") or m["h"]["n"]},
        "a": {"id": m["a"]["id"], "n": m["a"]["n"], "sn": m["a"].get("sn") or m["a"]["n"]},
        "mu": m.get("mu"),
        "mu_h": m.get("mu_h"),
        "mu_a": m.get("mu_a"),
        "mu_naive": mu_naive,
        "base_under": base_under,
        "range80": m.get("range80"),
        "lines": lines,
        "odds_at": (m.get("odds") or {}).get("at"),
        "frozen_at": frozen_at,
        "rel": m.get("rel"),
    }


def cands_for_opt(m, fair_ok):
    out = []
    for L in m.get("lines") or []:
        for side in ("over", "under"):
            p = L["p_over"] if side == "over" else L["p_under"]
            if not p or p <= 0:
                continue
            real = L.get("odd_over") if side == "over" else L.get("odd_under")
            if real and real > 1:
                odd, src, bk = real, "reale", L.get("bk_over") if side == "over" else L.get("bk_under")
            elif fair_ok:
                odd, src, bk = 1.0 / p, "equa", None
            else:
                continue
            out.append({
                "id": m["id"], "t": m["t"],
                "h": m["h"].get("sn") or m["h"]["n"], "a": m["a"].get("sn") or m["a"]["n"],
                "side": side, "line": L["l"],
                "lab": ("Over" if side == "over" else "Under") + " " + str(L["l"]).replace(".", ","),
                "p": p, "odd": odd, "src": src, "bk": bk,
            })
    return out


def optimize(matches, kmin=5, kmax=6, qmin=18.0, qmax=22.0, fair_ok=True):
    items = [cands_for_opt(m, fair_ok) for m in matches]
    items = [c for c in items if c]
    states = [(0, 1.0, 1.0, ())]
    best = []
    bq = 50
    for it in items:
        nxt = {}
        def put(k, p, q, picks):
            if k > kmax or q > qmax + 1e-9:
                return
            key = (k, round(q * bq))
            prev = nxt.get(key)
            ev, pev = p * q - 1, (prev[1] * prev[2] - 1) if prev else -1e9
            if not prev or p > prev[1] + 1e-15 or (abs(p - prev[1]) < 1e-15 and ev > pev):
                nxt[key] = (k, p, q, picks)
        for k, p, q, picks in states:
            put(k, p, q, picks)
            if k == kmax:
                continue
            for c in it:
                nk, np_, nq = k + 1, p * c["p"], q * c["odd"]
                npicks = picks + (c,)
                put(nk, np_, nq, npicks)
                if kmin <= nk <= kmax and qmin - 1e-12 <= nq <= qmax + 1e-12:
                    best.append((np_, nq, npicks))
        states = list(nxt.values())
    best.sort(key=lambda x: (-x[0], -(x[0] * x[1] - 1)))
    seen, out = set(), []
    for p, q, picks in best:
        sig = tuple(sorted((c["id"], c["side"], c["line"]) for c in picks))
        if sig in seen:
            continue
        seen.add(sig)
        out.append({
            "p": round(p, 6), "q": round(q, 4), "ev": round(p * q - 1, 4), "k": len(picks),
            "picks": [{k: c[k] for k in ("id", "t", "h", "a", "side", "line", "lab", "p", "odd", "src")} for c in picks],
        })
        if len(out) == 5:
            break
    return out


def actual_for(mid, hname, aname, kick):
    """Corner reali: FotMob se il file partita c'è, altrimenti football-data (nomi+data)."""
    fm = cn.extract_fm_stats(mid) if mid else None
    if fm and fm.get("hc") is not None and fm.get("ac") is not None:
        return {"tot": fm["hc"] + fm["ac"], "hc": fm["hc"], "ac": fm["ac"], "src": "fotmob"}
    # football-data della stagione in corso
    try:
        cn.fd_download()
    except Exception:
        pass
    rows = cn.load_fd()
    kick_d = kick.date() if kick else None
    hn, an = cn.canon(hname), cn.canon(aname)
    best = None
    for r in rows:
        if not r.get("played") or r.get("tot") is None:
            continue
        if cn.canon(r["h"]) == hn and cn.canon(r["a"]) == an:
            if kick_d and r["t"].date() == kick_d:
                return {"tot": r["tot"], "hc": r["hc"], "ac": r["ac"], "src": "fd"}
            best = r
    if best and kick_d and abs((best["t"].date() - kick_d).days) <= 1:
        return {"tot": best["tot"], "hc": best["hc"], "ac": best["ac"], "src": "fd"}
    return None


def side_hit(tot, line, side):
    # Over line: tot > line; Under: tot < line (linee .5, niente push)
    if side == "over":
        return tot > line
    return tot < line


def pick_side(L):
    pu, po = L.get("p_under"), L.get("p_over")
    if pu is None and po is None:
        return None
    if pu is not None and (po is None or pu >= po):
        return "under"
    return "over"


def logloss(p, y):
    p = min(1 - 1e-12, max(1e-12, float(p)))
    return -(y * math.log(p) + (1 - y) * math.log(1 - p))


def brier(p, y):
    return (float(p) - float(y)) ** 2


def build_storico(force=False):
    """Backtest 2025/26 per i grafici 'storico' (non live). Cache su disco."""
    if BT_CACHE.exists() and not force:
        try:
            d = json.loads(BT_CACHE.read_text())
            if d.get("n") and d.get("scatter"):
                return d
        except Exception:
            pass
    t0 = time.time()
    cn.fd_download()
    rows = cn.load_fd()
    for r in rows:
        r["ok"] = cn.covid_keep(r)
    feat = cn.build_features(rows)
    train = [r for r in feat if r["ok"] and r["played"] and r["tot"] is not None and r["season"] != cn.TRAIN_TEST_SEASON and r["season"] != "1314"]
    test = [r for r in feat if r["ok"] and r["played"] and r["tot"] is not None and r["season"] == cn.TRAIN_TEST_SEASON]
    y_train = np.array([r["tot"] for r in train], float)
    mu_naive = float(np.mean(y_train))
    cached = json.loads(cn.SPEC.read_text()) if cn.SPEC.exists() else None
    if not cached or not cached.get("nb_vars"):
        cn.log("storico: manca spec.json, salto il ricalcolo")
        return None
    nb_vars = cached["nb_vars"]
    nb = cn.fit_nb(y_train, cn.col_matrix(train, nb_vars), nb_vars)
    log_ms = {}
    for ln in LINES:
        yb = np.array([1.0 if r["tot"] < ln else 0.0 for r in train])
        kept = cached.get("logit_vars", {}).get(str(ln)) or []
        m = cn.fit_logit(yb, cn.col_matrix(train, kept), kept) if kept else None
        log_ms[ln] = m
    scatter, by_rd = [], defaultdict(list)
    cal_pts = []  # (p_under, y)
    for r in test:
        mu = cn.nb_predict_mu(nb, r["feats"])
        if mu is None:
            continue
        pu = {}
        for ln in LINES:
            p = cn.logit_p(log_ms[ln], r["feats"]) if log_ms[ln] else None
            if p is None:
                th = cn.nb_theta(nb)
                p = cn.nb_cdf_le(mu, th, math.floor(ln))
            pu[str(ln)] = float(p)
            cal_pts.append((float(p), 1.0 if r["tot"] < ln else 0.0))
        rec = {
            "t": r["t"].strftime("%Y-%m-%dT%H:%M:%S"),
            "rd": int(r.get("gw") or 0),
            "h": r["h"], "a": r["a"],
            "mu": round(float(mu), 2),
            "tot": r["tot"],
            "mu_naive": round(mu_naive, 2),
        }
        scatter.append(rec)
        by_rd[rec["rd"]].append(rec)
    # MAE per giornata + cumulato (ordine di giornata)
    mae_series, acc_m, acc_n, acc_na = [], 0.0, 0, 0.0
    for rd in sorted(by_rd):
        recs = by_rd[rd]
        err = [abs(x["mu"] - x["tot"]) for x in recs]
        nerr = [abs(x["mu_naive"] - x["tot"]) for x in recs]
        acc_m += sum(err); acc_n += len(err); acc_na += sum(nerr)
        mae_series.append({
            "rd": rd, "n": len(recs),
            "mae": round(sum(err) / len(err), 3),
            "naive": round(sum(nerr) / len(nerr), 3),
            "cum": round(acc_m / acc_n, 3),
            "cum_naive": round(acc_na / acc_n, 3),
        })
    calibration = []
    for lo, hi in BUCKETS:
        pts = [c for c in cal_pts if lo <= c[0] < hi]
        if not pts:
            calibration.append({"lo": lo, "hi": min(hi, 1), "n": 0, "p": None, "y": None})
            continue
        calibration.append({
            "lo": lo, "hi": min(hi, 1), "n": len(pts),
            "p": round(sum(c[0] for c in pts) / len(pts), 3),
            "y": round(sum(c[1] for c in pts) / len(pts), 3),
        })
    # metriche ufficiali dal payload se ci sono, altrimenti ricalcolo
    try:
        payload = json.loads((cn.OUTD / "corners.json").read_text())
        bt = (payload.get("model") or {}).get("backtest") or {}
    except Exception:
        bt = {}
    if not bt.get("mae"):
        y = np.array([s["tot"] for s in scatter], float)
        mu = np.array([s["mu"] for s in scatter], float)
        bt = {
            "test_season": "2025/2026", "n_test": len(scatter),
            "mae": {"nb": round(float(np.mean(np.abs(mu - y))), 3),
                    "naive": round(float(np.mean(np.abs(mu_naive - y))), 3)},
        }
    out = {
        "label": "Storico 2025/26",
        "note": "Backtest sulla stagione tenuta fuori dalla stima (modello allenato sulle stagioni precedenti). Non è il tracciamento live: queste previsioni non sono snapshot congelati prima del calcio d'inizio.",
        "n": len(scatter),
        "test_season": bt.get("test_season") or "2025/2026",
        "mae": bt.get("mae"),
        "under_logistic": bt.get("under_logistic"),
        "roi": "n.d. (niente quote corner storiche)",
        "mae_series": mae_series,
        "scatter": scatter,
        "calibration": calibration,
    }
    BT_CACHE.parent.mkdir(parents=True, exist_ok=True)
    BT_CACHE.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    cn.log(f"storico 2025/26: {len(scatter)} partite, {time.time()-t0:.1f}s")
    return out


def score_match(snap, act):
    tot = act["tot"]
    mu = snap.get("mu")
    naive = snap.get("mu_naive")
    lines_out = []
    for L in snap.get("lines") or []:
        ln = L["l"]
        side = pick_side(L)
        p = L["p_over"] if side == "over" else L["p_under"]
        hit = side_hit(tot, ln, side) if side else None
        yu = 1.0 if tot < ln else 0.0
        pu = L.get("p_under")
        odd = L.get("odd_over") if side == "over" else L.get("odd_under")
        ev = None
        if odd and odd > 1 and p:
            ev = p * odd - 1
        ev_hit = None
        if ev is not None and ev > 0:
            ev_hit = bool(hit)
        lines_out.append({
            "l": ln, "pick": side, "p": p, "hit": hit,
            "p_under": pu, "y_under": yu,
            "odd": odd if odd and odd > 1 else None,
            "ev": ev, "ev_hit": ev_hit,
            "bk": (L.get("bk_over") if side == "over" else L.get("bk_under")) if odd and odd > 1 else None,
        })
    return {
        "id": snap["id"], "t": snap["t"], "rd": snap.get("rd"),
        "h": snap["h"], "a": snap["a"],
        "mu": mu, "mu_h": snap.get("mu_h"), "mu_a": snap.get("mu_a"),
        "mu_naive": naive, "range80": snap.get("range80"),
        "actual": act,
        "err": None if mu is None else abs(mu - tot),
        "naive_err": None if naive is None else abs(naive - tot),
        "in80": (snap.get("range80") and len(snap["range80"]) >= 2 and snap["range80"][0] <= tot <= snap["range80"][1]),
        "lines": lines_out,
        "frozen_at": snap.get("frozen_at"),
    }


def aggregate(scored):
    if not scored:
        return {
            "n": 0, "mae": None, "hit": None, "logloss": None, "roi": None,
            "calibration": [{"lo": lo, "hi": min(hi, 1), "n": 0, "p": None, "y": None} for lo, hi in BUCKETS],
            "mae_series": [], "scatter": [], "profit": [],
            "by_line": {},
        }
    n = len(scored)
    mae = sum(s["err"] for s in scored if s["err"] is not None) / n
    nmae = sum(s["naive_err"] for s in scored if s["naive_err"] is not None) / n
    # hit / logloss / brier per linea e complessivo (pick = lato più probabile)
    by_line, hits, nlines = {}, 0, 0
    ll = br = ll0 = br0 = 0.0
    nll = 0
    cal_pts = []
    profit, stakes, curve = 0.0, 0, []
    running = 0.0
    # ordine temporale per la curva ROI
    ordered = sorted(scored, key=lambda s: s["t"] or "")
    for s in ordered:
        for L in s["lines"]:
            ln = str(L["l"])
            bl = by_line.setdefault(ln, {"n": 0, "hit": 0, "ll": 0.0, "br": 0.0, "ll0": 0.0, "br0": 0.0})
            bl["n"] += 1
            if L["hit"] is not None:
                bl["hit"] += int(L["hit"])
                hits += int(L["hit"])
                nlines += 1
            if L.get("p_under") is not None and L.get("y_under") is not None:
                p, y = L["p_under"], L["y_under"]
                # baseline: media p_under del freeze (base_under sulla prima snap, fallback 0.5)
                p0 = 0.5
                # we don't have base on scored; use 0.5 only if missing — set later from first snap
                rec_base = None
                bl["ll"] += logloss(p, y)
                bl["br"] += brier(p, y)
                ll += logloss(p, y)
                br += brier(p, y)
                nll += 1
                cal_pts.append((p, y))
            if L.get("ev") is not None and L["ev"] > 0 and L.get("odd"):
                stakes += 1
                won = 1 if L.get("ev_hit") else 0
                running += (L["odd"] - 1) if won else -1
                profit = running
                curve.append({
                    "t": s["t"], "n": stakes, "profit": round(running, 3),
                    "lab": f"{s['h']['sn']}–{s['a']['sn']} {L['pick']} {L['l']}",
                })
        # attach per-match after inner? already
    # fill p0 from first available snap.base_under via scored[0] — we didn't copy it.
    # Recompute ll0 if we can pass base later; for now use overall empirical? No: use frozen.
    # We'll compute baseline in caller. Here store sums.
    calibration = []
    for lo, hi in BUCKETS:
        pts = [c for c in cal_pts if lo <= c[0] < hi]
        if not pts:
            calibration.append({"lo": lo, "hi": min(hi, 1), "n": 0, "p": None, "y": None})
        else:
            calibration.append({
                "lo": lo, "hi": min(hi, 1), "n": len(pts),
                "p": round(sum(c[0] for c in pts) / len(pts), 3),
                "y": round(sum(c[1] for c in pts) / len(pts), 3),
            })
    # MAE series by round
    by_rd = defaultdict(list)
    for s in scored:
        by_rd[int(s.get("rd") or 0)].append(s)
    mae_series, acc_m, acc_n, acc_na = [], 0.0, 0, 0.0
    for rd in sorted(by_rd):
        recs = by_rd[rd]
        err = [x["err"] for x in recs if x["err"] is not None]
        nerr = [x["naive_err"] for x in recs if x["naive_err"] is not None]
        if not err:
            continue
        acc_m += sum(err); acc_n += len(err); acc_na += sum(nerr)
        mae_series.append({
            "rd": rd, "n": len(err),
            "mae": round(sum(err) / len(err), 3),
            "naive": round(sum(nerr) / len(nerr), 3) if nerr else None,
            "cum": round(acc_m / acc_n, 3),
            "cum_naive": round(acc_na / acc_n, 3) if nerr else None,
        })
    def pack_line(bl, p0):
        n = bl["n"] or 1
        nll_ = n
        ll0 = nll_ * logloss(p0, 0)  # placeholder, recomputed below
        return bl
    # recompute ll0 properly
    # gather base from... we'll do a second pass
    return {
        "n": n,
        "mae": {"model": round(mae, 3), "naive": round(nmae, 3)},
        "hit": {"n": nlines, "ok": hits, "rate": None if not nlines else round(hits / nlines, 3)},
        "logloss": None if not nll else {
            "n": nll,
            "model": round(ll / nll, 4),
            "brier": round(br / nll, 4),
        },
        "by_line_raw": by_line,
        "nll": nll, "ll": ll, "br": br,
        "roi": None if not stakes else {
            "n": stakes, "profit": round(profit, 2),
            "roi": round(profit / stakes, 3),
            "note": "Puntata unitaria su ogni Over/Under con EV > 0 alla quota migliore congelata prima del calcio d'inizio.",
        },
        "calibration": calibration,
        "mae_series": mae_series,
        "scatter": [{
            "id": s["id"], "t": s["t"], "rd": s.get("rd"),
            "h": s["h"]["sn"], "a": s["a"]["sn"],
            "mu": s["mu"], "tot": s["actual"]["tot"], "mu_naive": s.get("mu_naive"),
        } for s in scored],
        "profit": curve,
    }


def finish_baselines(agg, snaps_by_id):
    """Aggiunge log-loss/Brier della baseline (freq. Under congelata)."""
    if not agg.get("n"):
        return agg
    ll0 = br0 = 0.0
    nll = 0
    by = agg.get("by_line_raw") or {}
    # reset line baselines
    for k in by:
        by[k]["ll0"] = 0.0
        by[k]["br0"] = 0.0
    # we need y and p0 per line — recompute from scatter? not enough.
    # Store p0 from any snap
    p0s = {}
    for s in snaps_by_id.values():
        bu = s.get("base_under") or {}
        for ln, p0 in bu.items():
            p0s[str(ln)] = p0
    # Can't get y without scored lines. Keep model ll only if we can't.
    # We'll compute ll0 in score loop instead — patch aggregate to accept p0s
    agg.pop("by_line_raw", None)
    # If we have under_logistic style, fill per-line hit from by
    by_line = {}
    # This function is incomplete without scored — do it in build_live instead
    return agg, p0s, by


def build_live(payload, rows, now):
    matches = payload.get("matches") or []
    rd_default = payload.get("round")
    # index snaps and score
    pending, scored = [], []
    seen = set()
    # all pred ids from jsonl + current payload
    ids = []
    for r in rows:
        if r.get("type", "pred") == "pred" and r.get("id") not in seen:
            # collect unique ids in order of first appearance, then we'll use last snap
            pass
    all_ids = []
    for r in rows:
        if r.get("type", "pred") != "pred":
            continue
        if r["id"] not in all_ids:
            all_ids.append(r["id"])
    for m in matches:
        if m["id"] not in all_ids:
            all_ids.append(m["id"])
    snaps = {}
    for mid in all_ids:
        snap = last_pred(rows, mid)
        if snap:
            snaps[str(mid)] = snap
    for mid, snap in snaps.items():
        kick = parse_kick(snap["t"])
        # don't score before the match is reasonably finished (~2h after kickoff)
        finished_enough = bool(kick and now >= kick + dt.timedelta(minutes=110))
        act = actual_for(snap["id"], snap["h"]["n"], snap["a"]["n"], kick) if finished_enough else None
        item_base = {
            "id": snap["id"], "t": snap["t"], "rd": snap.get("rd") or rd_default,
            "h": snap["h"], "a": snap["a"],
            "mu": snap.get("mu"), "mu_h": snap.get("mu_h"), "mu_a": snap.get("mu_a"),
            "mu_naive": snap.get("mu_naive"), "range80": snap.get("range80"),
            "lines_pred": snap.get("lines"),
            "frozen_at": snap.get("frozen_at"),
            "actual": None,
        }
        if act:
            scored.append(score_match(snap, act))
        else:
            pending.append(item_base)

    agg = aggregate(scored)
    # baseline logloss with frozen freqs
    if scored:
        ll0 = br0 = 0.0
        nll = 0
        by_line = defaultdict(lambda: {"n": 0, "hit": 0, "ll": 0.0, "br": 0.0, "ll0": 0.0, "br0": 0.0})
        for s in scored:
            snap = snaps.get(str(s["id"])) or {}
            bu = snap.get("base_under") or {}
            for L in s["lines"]:
                ln = str(L["l"])
                bl = by_line[ln]
                bl["n"] += 1
                if L["hit"] is not None:
                    bl["hit"] += int(L["hit"])
                if L.get("p_under") is not None and L.get("y_under") is not None:
                    p0 = float(bu.get(ln, 0.5))
                    y = L["y_under"]
                    bl["ll"] += logloss(L["p_under"], y)
                    bl["br"] += brier(L["p_under"], y)
                    bl["ll0"] += logloss(p0, y)
                    bl["br0"] += brier(p0, y)
                    ll0 += logloss(p0, y)
                    br0 += brier(p0, y)
                    nll += 1
        if agg.get("logloss") and nll:
            agg["logloss"]["base"] = round(ll0 / nll, 4)
            agg["logloss"]["base_brier"] = round(br0 / nll, 4)
        agg["by_line"] = {
            ln: {
                "n": v["n"],
                "hit": v["hit"],
                "rate": None if not v["n"] else round(v["hit"] / v["n"], 3),
                "logloss": None if not v["n"] else round(v["ll"] / v["n"], 4),
                "base_logloss": None if not v["n"] else round(v["ll0"] / v["n"], 4),
                "brier": None if not v["n"] else round(v["br"] / v["n"], 4),
                "base_brier": None if not v["n"] else round(v["br0"] / v["n"], 4),
            } for ln, v in by_line.items()
        }
    agg.pop("by_line_raw", None)

    # rounds: union of scored + pending
    by_rd = defaultdict(lambda: {"rd": None, "matches": [], "n_scored": 0, "n_pending": 0})
    for s in scored:
        rd = int(s.get("rd") or 0)
        by_rd[rd]["rd"] = rd
        by_rd[rd]["matches"].append(s)
        by_rd[rd]["n_scored"] += 1
    for p in pending:
        rd = int(p.get("rd") or 0)
        by_rd[rd]["rd"] = rd
        by_rd[rd]["matches"].append(p)
        by_rd[rd]["n_pending"] += 1
    rounds = []
    for rd in sorted(by_rd):
        block = by_rd[rd]
        block["matches"].sort(key=lambda x: x.get("t") or "")
        recs = [m for m in block["matches"] if m.get("actual")]
        if recs:
            err = [m["err"] for m in recs if m.get("err") is not None]
            nerr = [m["naive_err"] for m in recs if m.get("naive_err") is not None]
            hits = sum(int(L["hit"]) for m in recs for L in m.get("lines") or [] if L.get("hit") is not None)
            nL = sum(1 for m in recs for L in m.get("lines") or [] if L.get("hit") is not None)
            block["mae"] = {"model": round(sum(err) / len(err), 3), "naive": round(sum(nerr) / len(nerr), 3)} if err else None
            block["hit"] = {"ok": hits, "n": nL, "rate": None if not nL else round(hits / nL, 3)}
        rounds.append(block)

    # Ottimizza: last snapshot per round, scored when all picks have results
    opt_out = []
    rds = set(int(r.get("rd")) for r in rows if r.get("type") == "opt" and r.get("rd") is not None)
    scored_map = {str(s["id"]): s for s in scored}
    for rd in sorted(rds):
        op = last_opt(rows, rd)
        if not op:
            continue
        # only use if frozen before first kickoff of that round
        first = None
        for m in (payload.get("matches") or []) + scored + pending:
            if int(m.get("rd") or 0) != int(rd):
                continue
            k = parse_kick(m.get("t"))
            if k and (first is None or k < first):
                first = k
        fr = parse_kick(op.get("frozen_at"))
        if first and fr and fr >= first:
            # shouldn't happen; skip
            continue
        sugg_scored = []
        for i, s in enumerate(op.get("suggestions") or []):
            picks = s.get("picks") or []
            ready, hits = [], 0
            pending_p = False
            for pk in picks:
                sm = scored_map.get(str(pk["id"]))
                if not sm or not sm.get("actual"):
                    pending_p = True
                    break
                hit = side_hit(sm["actual"]["tot"], pk["line"], pk["side"])
                ready.append({**pk, "hit": hit, "tot": sm["actual"]["tot"]})
                hits += int(hit)
            if pending_p:
                sugg_scored.append({**s, "status": "pending"})
            else:
                all_hit = hits == len(picks)
                sugg_scored.append({**s, "picks": ready, "status": "done", "hits": hits, "n": len(picks), "all": all_hit})
        done = [s for s in sugg_scored if s.get("status") == "done"]
        opt_out.append({
            "rd": rd, "mode": op.get("mode"), "kmin": op.get("kmin"), "kmax": op.get("kmax"),
            "qmin": op.get("qmin"), "qmax": op.get("qmax"),
            "frozen_at": op.get("frozen_at"),
            "n_done": len(done),
            "n_all_hit": sum(1 for s in done if s.get("all")),
            "suggestions": sugg_scored,
        })

    return {
        "n_frozen": len(snaps),
        "n_scored": len(scored),
        "n_pending": len(pending),
        **agg,
        "rounds": rounds,
        "opt": opt_out,
    }


def freeze(payload, rows, now, mu_naive, base_under):
    frozen_at = now.isoformat(timespec="seconds").replace("+00:00", "Z")
    n_new = 0
    matches = payload.get("matches") or []
    for m in matches:
        kick = parse_kick(m.get("t"))
        if not kick or now >= kick:
            continue  # mai dopo il calcio d'inizio
        snap = snapshot_from_match(m, mu_naive, base_under, frozen_at)
        append_jsonl(snap)
        n_new += 1
    # ottimizza default, solo se nessuna partita del turno è già iniziata
    kicks = [parse_kick(m["t"]) for m in matches if m.get("t")]
    first = min([k for k in kicks if k], default=None)
    if first and now < first and matches:
        n_real = sum(1 for m in matches if any((L.get("odd_over") or 0) > 1 or (L.get("odd_under") or 0) > 1 for L in m.get("lines") or []))
        fair_ok = n_real < 5
        sugg = optimize(matches, 5, 6, 18, 22, fair_ok=True if fair_ok or n_real else True)
        # if some real, prefer real-only if enough matches
        if n_real >= 5:
            sugg_r = optimize(matches, 5, 6, 18, 22, fair_ok=False)
            if sugg_r:
                sugg, fair_ok = sugg_r, False
        append_jsonl({
            "type": "opt",
            "rd": payload.get("round"),
            "frozen_at": frozen_at,
            "kmin": 5, "kmax": 6, "qmin": 18, "qmax": 22,
            "mode": "equa" if fair_ok else "reale",
            "suggestions": sugg,
        })
    return n_new


def main():
    args = sys.argv[1:]
    force_st = "--full" in args or "--storico-full" in args
    merge_only = "--no-freeze" in args
    t0 = time.time()
    payload = json.loads((cn.OUTD / "corners.json").read_text())
    now = now_utc()
    mu_naive, base_under = naive_from_history()
    if not merge_only:
        n = freeze(payload, load_jsonl(), now, mu_naive, base_under)
        cn.log(f"congelati {n} snapshot pre-kickoff (naive μ={mu_naive})")
    rows = load_jsonl()
    live = build_live(payload, rows, now)
    storico = build_storico(force=force_st)
    out = {
        "agg": now.isoformat(timespec="seconds").replace("+00:00", "Z"),
        "src": "Snapshot pre-kickoff in data/corner_predictions.jsonl; esiti da football-data.co.uk o FotMob.",
        "n_frozen": live.get("n_frozen", 0),
        "n_scored": live.get("n_scored", 0),
        "n_pending": live.get("n_pending", 0),
        "live": live,
        "storico": storico,
    }
    cn.OUTD.mkdir(parents=True, exist_ok=True)
    txt = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    # mai la chiave
    keyf = ROOT / "secrets" / "odds_api_key"
    kv = os.environ.get("ODDS_API_KEY") or (keyf.read_text().strip() if keyf.exists() else "")
    if kv and kv in txt:
        raise SystemExit("rifiuto: la chiave Odds API comparirebbe in verify.js")
    OUT_JSON.write_text(txt)
    OUT_JS.write_text("window.CORNER_VERIFY=" + txt + ";")
    cn.log(f"verifica: {live.get('n_scored', 0)} confrontate, {live.get('n_pending', 0)} in attesa, storico n={storico and storico.get('n')} ({time.time()-t0:.1f}s)")


if __name__ == "__main__":
    main()
