"use strict";
/* ===== Costruisci rosa (#/fanta/build) · NB-27 fase 1 =====
   Dati: FA.TB (pipeline/teambuilder.py, dentro fanta.json): per giocatore fantamedia attesa (FMA), presenze attese,
   rischio 0-100, fattore squadra, FVM Mantra (Fantacalcio.it, base 1000 crediti).
   Qui, in base alle impostazioni: prezzo = FVM riportato al budget, punti sopra il rimpiazzo del ruolo, prezzo equo,
   etichetta (Affare / Prezzo giusto / Sopravvalutato), fasce per ruolo, rosa ottimale (knapsack per reparto).
   Fase 2 (tb2.js): Moneyball 1 contro molti, modalità asta, bonus della lega; usano tbPrep() (TBP) e tbOptimize(P, {slots, Bd, ex}). */
const TBG = [ // id, etichetta, ruoli Mantra ammessi, reparto, slot predefiniti
  ["por", "Por", ["por"], "P", 3], ["dc", "Dc / B", ["dc", "b"], "D", 4], ["dl", "Dd / Ds", ["dd", "ds"], "D", 3],
  ["e", "E", ["e"], "C", 2], ["mc", "M / C", ["m", "c"], "C", 5], ["t", "T", ["t"], "C", 2],
  ["w", "W", ["w"], "A", 2], ["a", "A / Pc", ["a", "pc"], "A", 4]];
const TBD = [["P", "Portieri"], ["D", "Difesa"], ["C", "Centrocampo"], ["A", "Attacco"]];
const TBDC = {P: "#a2afc1", D: "#5fd4c6", C: "#f2c46d", A: "#5aa9ff"};
const TBLV = [["top", "Top", "Spendi molto: giocatori di prima fascia"], ["buono", "Buono", "Sopra la media"], ["medio", "Medio", "Spesa nella norma"], ["low", "Low cost", "Il minimo: scommesse e giocatori da pochi crediti"]];
const TB_BASE = {P: 8, D: 17, C: 30, A: 45}, TB_LW = {top: 1.7, buono: 1.2, medio: 0.85, low: 0.4};
const TB_DEF = {budget: 500, teams: 10, strat: "stelle", slots: null, lv: {P: "medio", D: "medio", C: "medio", A: "medio"}, pct: null, tab: "val", role: "", lab: "", sort: "marg", tdept: "A", show: 40, mbStar: null, mbN: 2, mbSort: "val", bon: null, mods: [], slotsCustom: false};
let TBP = null;
const TBS = JSON.parse(JSON.stringify(TB_DEF));
try { const s = JSON.parse(localStorage.getItem("tb_opts") || "null"); if (s) Object.assign(TBS, s, {show: 40}); } catch (e) {}
if (!TBS.slots) TBS.slots = Object.fromEntries(TBG.map(g => [g[0], g[4]]));
TBG.forEach(g => { if (TBS.slots[g[0]] == null) TBS.slots[g[0]] = g[4]; });
if (!TBS.pct) TBS.pct = tbPctFromLv(TBS.lv);
function tbSave() { try { const {show, ...s} = TBS; localStorage.setItem("tb_opts", JSON.stringify(s)); } catch (e) {} }
function tbPctFromLv(lv) { const w = {}; let t = 0; TBD.forEach(([d]) => { w[d] = TB_BASE[d] * TB_LW[lv[d] || "medio"]; t += w[d]; });
  const o = {}; let s = 0; TBD.forEach(([d]) => { o[d] = Math.round(w[d] / t * 100); s += o[d]; }); o.A += 100 - s; return o; }
const tbN = (v, d) => v == null || isNaN(v) ? "n.d." : Number(v).toLocaleString("it-IT", {minimumFractionDigits: d || 0, maximumFractionDigits: d || 0});
const tbSg = v => (v > 0 ? "+" : v < 0 ? "−" : "±") + Math.abs(Math.round(v * 100)) + "%";
function tbStarters(k) { const g = TBG[k], s = +TBS.slots[g[0]] || 0; if (!s) return 0; if (g[0] === "por") return 1;
  if (tbMods().length) return Math.min(s, tbModDemand(tbMods()[0])[k]);
  const out = TBG.filter(x => x[0] !== "por").reduce((a, x) => a + (+TBS.slots[x[0]] || 0), 0); return out ? 10 * s / out : 0; }
function tbWs(f) { return typeof tbW === "function" ? tbW(f) : ""; }
function tbRoster() { return TBG.reduce((a, g) => a + (+TBS.slots[g[0]] || 0), 0); }


/* ---- moduli Mantra (NB-27): dalla tabella ufficiale Fantacalcio.it già usata in «La mia squadra» (MODULI, fanta.js) ---- */
function tbMod(n) { return typeof MODULI !== "undefined" ? MODULI["M " + n] || null : null; }
function tbModList() { return typeof MODULI !== "undefined" ? Object.keys(MODULI).filter(k => MODULI[k].t === "Mantra").map(k => MODULI[k]) : []; }
function tbMods() { return (TBS.mods || []).filter(tbMod); }
const tbR2G = r => TBG.findIndex(g => g[2].includes(r));
// titolari per gruppo Mantra nel modulo: una casella con più ruoli (es. W/A) vale metà per gruppo
function tbModDemand(n) { const m = tbMod(n), d = TBG.map(() => 0); if (!m) return d;
  m.s.forEach(sl => { const ks = [...new Set(sl[1].map(tbR2G).filter(k => k >= 0))]; ks.forEach(k => d[k] += 1 / ks.length); }); return d; }
function tbModRoles(m) { const parts = []; let cur = null, buf = [];
  m.s.forEach(sl => { const k = tbR2G(sl[1][0]), d = k >= 0 ? TBG[k][3] : "?"; if (d !== cur && buf.length) { parts.push(buf.join(" ")); buf = []; } cur = d; buf.push(sl[0]); });
  if (buf.length) parts.push(buf.join(" ")); return parts.join(" · "); }
// rosa per ruolo dal modulo principale + alternative: ogni XI coperto, poi riserve in proporzione (più peso ai ruoli comuni a tutti i moduli)
function tbCalib() { const mods = tbMods(); if (!mods.length) return null;
  const tot = Math.max(15, Math.min(35, tbRoster() || 25)), gk = Math.max(1, Math.min(5, +TBS.slots.por || 3)), out = tot - gk;
  const D = mods.map(tbModDemand), K = TBG.length, pk = TBG.findIndex(g => g[0] === "por");
  const R = TBG.map(() => 0), T = TBG.map(() => 0); let sw = 0; const W = [];
  for (let k = 0; k < K; k++) { if (k === pk) { W[k] = 0; continue; } const v = D.map(d => d[k]), U = Math.max(...v), C = Math.min(...v);
    W[k] = 0.4 * D[0][k] + 0.35 * C + 0.25 * U; sw += W[k]; R[k] = Math.ceil(U - 1e-9); }
  for (let k = 0; k < K; k++) T[k] = sw ? out * W[k] / sw : 0;
  let s = R.reduce((a, v) => a + v, 0), guard = 0;
  while (s < out && guard++ < 200) { let b = -1, bv = -1e9; for (let k = 0; k < K; k++) if (W[k] > 0 && T[k] - R[k] > bv) { bv = T[k] - R[k]; b = k; } if (b < 0) break; R[b]++; s++; }
  while (s > out && guard++ < 400) { let b = -1, bv = 1e9; for (let k = 0; k < K; k++) if (k !== pk && R[k] > Math.ceil(D[0][k] - 1e-9) && T[k] - R[k] < bv) { bv = T[k] - R[k]; b = k; } if (b < 0) break; R[b]--; s--; }
  R[pk] = gk; return Object.fromEntries(TBG.map((g, k) => [g[0], R[k]])); }
function tbRecalc() { const c = tbCalib(); if (!c) return; TBS.slots = c; TBS.slotsCustom = false; tbSave(); tbRe(); }
function tbModLabel() { const m = tbMods(); return m.length ? m[0] + (m.length > 1 ? " + " + m.slice(1).join(", ") : "") : "Nessuno · rosa manuale"; }
function tbModTog(n) { const m = tbMods(), i = m.indexOf(n); if (i >= 0) m.splice(i, 1); else if (m.length < 4) m.push(n); TBS.mods = m;
  if (m.length) { TBS.slots = tbCalib(); TBS.slotsCustom = false; } tbSave(); tbRe(); }
function tbModBody() { const sel = tbMods();
  return '<div class="small tbhelp tbmodh">Il primo scelto è il <b>principale</b>, gli altri sono <b>alternative</b> (max 3). La rosa per ruolo si calcola da sola; puoi sempre ritoccarla a mano.</div><div class="xpres">' + tbModList().map(m => { const i = sel.indexOf(m.n);
    return '<button type="button" class="ssr xpr tbmod' + (i >= 0 ? " on" : "") + '" onclick="tbModTog(\'' + m.n + '\')" aria-pressed="' + (i >= 0) + '"><span class="xpl"><b>' + esc(m.n) + (i === 0 ? ' <i class="tbl aff">Principale</i>' : i > 0 ? ' <i class="tbl gst">Alternativa</i>' : "") + '</b><small class="tbmodr">' + esc(tbModRoles(m)) + '</small></span><span class="tbck">' + (i >= 0 ? "✓" : "") + "</span></button>"; }).join("") +
    '</div><div class="small tbhelp">Moduli e caselle dalla tabella ufficiale Mantra di Fantacalcio.it (due ruoli nella stessa casella = alternativi).</div>'; }
function tbModOpen() { xsOpen("tbmod", "Modulo", tbModBody(), '<div class="bff"><button type="button" class="bfr" onclick="TBS.mods=[];TBS.slotsCustom=false;tbSave();tbRe()">Nessuno</button><button type="button" class="bfd" onclick="xsClose(\'tbmod\')">Fatto</button></div>'); }

/* ---- preparazione: prezzo, punti sopra il rimpiazzo, prezzo equo, etichette ---- */
function tbPrep() {
  const T = FA && FA.TB; if (!T) return null;
  const C = {}; T.cols.forEach((c, i) => C[c] = i);
  const B = +TBS.budget, N = +TBS.teams;
  const L = [];
  for (const fid in T.R) {
    const p = FA.PJ[fid], r = T.R[fid]; if (!p) continue;
    let mr = fMantra(p); if (!mr.length) mr = [{p: "por", d: "dc", c: "c", a: "a"}[p.r] || "c"];
    const gi = TBG.map((g, k) => g[2].some(x => mr.includes(x)) ? k : -1).filter(k => k >= 0);
    if (!gi.length) continue;
    const fvm = r[C.fvm];
    // bonus della lega (tb2.js): differenza dallo standard × eventi attesi a partita
    const bn = Object.assign({g: 3, a: 1, rp: 3, cs: 1}, TBS.bon || {}), v = i => (C[i] != null ? +r[C[i]] || 0 : 0);
    const dB = p.r === "p" ? (bn.cs - 1) * v("cs") + (bn.rp - 3) * v("rps") : (bn.g - 3) * (v("npxg_app") + v("pg")) + (bn.a - 1) * v("xa_app");
    const fma = r[C.fma] + dB;
    L.push({fid, p, fma, pres: r[C.pres], risk: r[C.risk], tf: r[C.tf], fvm, fmm: r[C.fmm], n: r[C.n], G: r[C.G], np: r[C.npxg_app], xa: r[C.xa_app], rk: r[C.rk],
      S: r[C.pres] * fma, price: Math.max(1, Math.round((fvm || 1) * B / 1000)), gi});
  }
  // due livelli di rimpiazzo per gruppo Mantra (S = FM attesa x presenze):
  //  R1 = titolari: giocatore n. partecipanti x titolari del gruppo + 1 (1 portiere e 10 di movimento per squadra)
  //  R2 = rose: giocatore n. partecipanti x slot + 1 (il migliore che resta libero dopo l'asta)
  // quando un titolare non prende voto entra una riserva: punti attesi per gruppo Sg = pres × FM + (1 − pres) × 85% della FM di una riserva tipica
  // (la FM attesa del giocatore al livello «rose» del gruppo), così chi salta partite non vale zero in quelle giornate
  const subF = [];
  TBG.forEach((g, k) => { const el = L.filter(x => x.gi.includes(k)).sort((a, b) => b.S - a.S); const i = Math.min(el.length - 1, N * (+TBS.slots[g[0]] || 0)); subF[k] = el.length ? el[i].fma : 6; });
  L.forEach(x => { x.Sg = {}; let m = -1; x.gi.forEach(k => { const v = x.pres * x.fma + (1 - x.pres) * 0.85 * subF[k]; x.Sg[k] = v; if (v > m) m = v; }); x.S = m; });
  const at = (el, i, k) => el.length ? el[Math.min(el.length - 1, i)].Sg[k] : 0;
  const R = [], R2 = [];
  TBG.forEach((g, k) => { const el = L.filter(x => x.gi.includes(k)).sort((a, b) => b.Sg[k] - a.Sg[k]);
    R[k] = at(el, Math.round(N * tbStarters(k)), k); R2[k] = at(el, N * (+TBS.slots[g[0]] || 0), k); });
  // punti di valore stagionali: sopra R1 pieni + tra R2 e R1 al 30% (riserve: giocano quando manca un titolare; portieri 10%)
  L.forEach(x => { let best = -1, bg = x.gi[0]; x.parg = {};
    x.gi.forEach(k => { const bw = TBG[k][0] === "por" ? 0.1 : 0.3;
      const v = 38 * (Math.max(0, x.Sg[k] - R[k]) + bw * Math.max(0, Math.min(x.Sg[k], R[k]) - R2[k])); x.parg[k] = v; if (v > best) { best = v; bg = k; } });
    x.par = best; x.g = bg; x.dept = TBG[bg][3]; });
  // pool «in rosa»: i migliori partecipanti x slot di ogni gruppo
  const pool = new Set();
  TBG.forEach((g, k) => { const D = N * (+TBS.slots[g[0]] || 0); L.filter(x => x.gi.includes(k)).sort((a, b) => b.parg[k] - a.parg[k]).slice(0, D).forEach(x => pool.add(x)); });
  const sumPar = [...pool].reduce((a, x) => a + x.par, 0) || 1;
  // crediti per punto: gli stessi crediti che il mercato (FVM) spende per quei giocatori, ridistribuiti secondo il modello
  const money = [...pool].reduce((a, x) => a + x.price, 0) - pool.size;
  const lam = Math.max(0, money) / sumPar;
  L.forEach(x => {
    x.fairm = 1 + lam * x.par;
    // prezzo equo = 60% modello, 40% mercato (media geometrica): il modello sbaglia (r ≈ 0,6 nel backtest), il mercato sa cose che i numeri non vedono
    x.fair = Math.exp(0.6 * Math.log(x.fairm) + 0.4 * Math.log(x.price));
    x.ratio = x.fair / x.price; x.vpc = x.par / x.price;
    x.lab = x.price <= 3 && x.fair < 4 ? "giusto" : x.ratio >= 1.2 && x.fair - x.price >= 2 ? "affare" : x.ratio >= 0.83 || x.price - x.fair < 3 ? "giusto" : "sopra";
  });
  TBG.forEach((g, k) => { const el = L.filter(x => x.gi.includes(k)).sort((a, b) => b.parg[k] - a.parg[k]); el.forEach((x, i) => { if (x.g === k) x.rank = i; }); });
  L.forEach(x => {
    const top = x.rank != null && x.rank < N;
    let mb = x.fair * (TBS.strat === "stelle" && top ? 1.1 : 1);
    if (TBS.strat === "equi") mb = Math.min(mb, B * 0.12);
    x.max = Math.max(1, Math.round(mb));
  });
  return {L, R, R2, N, B, sumPar, pool, lam};
}

/* ---- ottimizzatore: per reparto, DP su (crediti, conteggi per gruppo Mantra) ---- */
function tbDP(items, caps, B) {
  const radix = []; let S = 1; caps.forEach((c, k) => { radix[k] = S; S *= c + 1; });
  const W = B + 1, NEG = -1e15; let dp = new Float64Array(W * S).fill(NEG); dp[0] = 0; const ch = [];
  for (const it of items) {
    const nd = dp.slice(), cc = new Int8Array(W * S);
    for (const [g, v] of it.opts) { const rg = radix[g], cap = caps[g];
      for (let b = it.c; b < W; b++) { const base = (b - it.c) * S, cur = b * S;
        for (let s = 0; s < S; s++) { const pv = dp[base + s]; if (pv <= NEG / 2) continue; if (Math.floor(s / rg) % (cap + 1) >= cap) continue;
          const val = pv + v; if (val > nd[cur + s + rg]) { nd[cur + s + rg] = val; cc[cur + s + rg] = g + 1; } } } }
    dp = nd; ch.push(cc); }
  const full = caps.reduce((a, c, k) => a + c * radix[k], 0); let bb = -1, bv = NEG;
  for (let b = 0; b < W; b++) if (dp[b * S + full] > bv) { bv = dp[b * S + full]; bb = b; }
  if (bb < 0 || bv <= NEG / 2) return null;
  const pick = []; let b = bb, s = full;
  for (let i = items.length - 1; i >= 0; i--) { const g = ch[i][b * S + s]; if (g) { pick.push([items[i], g - 1]); b -= items[i].c; s -= radix[g - 1]; } }
  return {pick, cost: bb, val: bv};
}
function tbOptimize(P, o) {
  o = o || {}; const SL = o.slots || TBS.slots, EX = o.ex || null;
  const B = P.B, res = {dept: {}, picks: [], used: 0, err: null};
  const ban = new Set();
  for (let iter = 0; iter < 6; iter++) {
    const out = {};
    for (const [d] of TBD) {
      const gks = TBG.map((g, k) => g[3] === d && (+SL[g[0]] || 0) > 0 ? k : -1).filter(k => k >= 0);
      const need = gks.reduce((a, k) => a + (+SL[TBG[k][0]] || 0), 0);
      const Bd = o.Bd ? o.Bd[d] : Math.floor(B * (TBS.pct[d] || 0) / 100);
      if (!need) { out[d] = {pick: [], cost: 0, Bd, need}; continue; }
      if (Bd < need) { out[d] = {err: "budget del reparto inferiore al numero di giocatori (" + need + " cr minimo)", Bd, need, pick: [], cost: 0}; continue; }
      // candidati: per gruppo i migliori 36 per punti sopra il rimpiazzo + i migliori a 1-2 crediti
      const cand = new Set();
      gks.forEach(k => { const el = P.L.filter(x => x.gi.includes(k) && !ban.has(x.fid + ":" + d) && !(EX && EX.has(x.fid)));
        el.slice().sort((a, b) => b.parg[k] - a.parg[k]).slice(0, 36).forEach(x => cand.add(x));
        el.filter(x => x.price <= 2).sort((a, b) => b.parg[k] - a.parg[k]).slice(0, 8).forEach(x => cand.add(x)); });
      const maxPar = Math.max(1, ...[...cand].map(x => x.par));
      const items = [...cand].filter(x => TBS.strat !== "equi" || x.price <= Math.max(2, B * 0.12)).filter(x => x.price <= Bd).map(x => ({x, c: x.price,
        opts: gks.filter(k => x.gi.includes(k)).map(k => { const v = x.parg[k]; return [gks.indexOf(k), TBS.strat === "stelle" ? v * (1 + 0.6 * Math.max(0, v) / maxPar) : v]; })}));
      const r = tbDP(items, gks.map(k => +SL[TBG[k][0]] || 0), Bd);
      out[d] = r ? {pick: r.pick.map(([it, gi]) => ({x: it.x, g: gks[gi]})), cost: r.cost, Bd, need} : {err: "nessuna combinazione possibile con questo budget", Bd, need, pick: [], cost: 0};
    }
    // giocatori scelti in due reparti (es. Dd/E, T/A): restano dove valgono di più
    const seen = {}; let conflict = false;
    for (const [d] of TBD) for (const pk of out[d].pick) { const f = pk.x.fid; if (seen[f]) { const [d0, v0] = seen[f]; const v1 = pk.x.parg[pk.g]; conflict = true; if (v1 > v0) ban.add(f + ":" + d0); else ban.add(f + ":" + d); } else seen[f] = [d, pk.x.parg[pk.g]]; }
    res.dept = out;
    if (!conflict) break;
  }
  const chosen = new Set();
  for (const [d] of TBD) for (const pk of res.dept[d].pick) { res.picks.push(Object.assign({d}, pk)); chosen.add(pk.x.fid); res.used += pk.x.price; }
  // alternative per casella: stesso gruppo, prezzo simile, non in rosa
  res.picks.forEach(pk => { const k = pk.g, c = pk.x.price;
    pk.alt = P.L.filter(y => !chosen.has(y.fid) && !(EX && EX.has(y.fid)) && y.gi.includes(k) && y.price <= c * 1.3 + 2 && y.price >= c * 0.5 - 2).sort((a, b) => b.parg[k] - a.parg[k]).slice(0, 3); });
  res.chosen = chosen;
  return res;
}
function tbBestXI(picks) { // miglior 11: caselle del modulo principale (idoneità «ok»), altrimenti 1-3-4-3 per reparto
  const m = tbMods().length ? tbMod(tbMods()[0]) : null;
  if (m) { const used = new Set(); let t = 0, n = 0;
    const el = sl => picks.filter(pk => !used.has(pk.x.fid) && fMantra(pk.x.p).some(r => sl[1].includes(r)));
    const order = m.s.map((sl, i) => [sl, el(sl).length, i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]);
    for (const [sl] of order) { const c = el(sl).sort((a, b) => b.x.S - a.x.S)[0]; if (c) { used.add(c.x.fid); t += c.x.S; n++; } }
    return {t, n, mod: m.n}; }
  const by = {P: [], D: [], C: [], A: []}; picks.forEach(pk => by[pk.d].push(pk.x.S));
  const need = {P: 1, D: 3, C: 4, A: 3}; let t = 0, n = 0;
  for (const d in need) { const a = by[d].sort((x, y) => y - x).slice(0, need[d]); t += a.reduce((s, v) => s + v, 0); n += a.length; }
  return {t, n, mod: "1-3-4-3"}; }

/* ---- vista ---- */
function tbSet(k, v) { if (k === "budget" || k === "teams") TBS[k] = +v; else TBS[k] = v; if (k === "role" || k === "lab" || k === "sort") TBS.show = 40; tbSave(); tbRe(); }
function tbLv(d, v) { TBS.lv[d] = v; TBS.pct = tbPctFromLv(TBS.lv); tbSave(); tbRe(); }
function tbPct(d, delta) { const p = TBS.pct, nv = Math.max(0, Math.min(100, (p[d] || 0) + delta)); const real = nv - p[d]; if (!real) return;
  const others = TBD.map(x => x[0]).filter(x => x !== d), tot = others.reduce((a, x) => a + p[x], 0); p[d] = nv;
  // gli altri reparti cedono/ricevono in proporzione alla loro quota; la somma resta 100
  others.forEach(x => { p[x] = Math.max(0, p[x] - Math.round(real * (tot ? p[x] / tot : 1 / others.length))); });
  let diff = 100 - TBD.reduce((a, [x]) => a + p[x], 0);
  for (const x of others.slice().sort((a, b) => p[b] - p[a])) { if (!diff) break; const nx = Math.max(0, p[x] + diff); diff -= nx - p[x]; p[x] = nx; }
  tbSave(); tbRe(); }
function tbPctReset() { TBS.pct = tbPctFromLv(TBS.lv); tbSave(); tbRe(); }
function tbSlotsShort() { return "Dal modulo: " + TBG.filter(g => +TBS.slots[g[0]]).map(g => g[1].replace(" / ", "/") + " " + TBS.slots[g[0]]).join(" · "); }
function tbRe() { if (location.hash.startsWith("#/fanta/build")) { const y = window.scrollY; tbView(); window.scrollTo(0, y); } if (xsIs("tbslots")) xsSet("tbslots", null, tbSlotsBody(), null); if (xsIs("tbmod")) xsSet("tbmod", null, tbModBody(), null); if (typeof tbRe2 === "function") tbRe2(); }
function tbSlot(g, d) { TBS.slots[g] = Math.max(0, Math.min(12, (+TBS.slots[g] || 0) + d)); if (tbMods().length) TBS.slotsCustom = true; tbSave(); tbRe(); }
function tbSlotsBody() { return '<div class="tbsl">' + TBG.map(g => '<div class="tbslr"><span class="tbsln"><b>' + esc(g[1]) + '</b><small>' + esc(TBD.find(d => d[0] === g[3])[1]) + '</small></span><div class="sostepw"><button type="button" onclick="tbSlot(\'' + g[0] + '\',-1)" aria-label="Meno ' + esc(g[1]) + '">−</button><input readonly value="' + (+TBS.slots[g[0]] || 0) + '" aria-label="' + esc(g[1]) + '"><button type="button" onclick="tbSlot(\'' + g[0] + '\',1)" aria-label="Più ' + esc(g[1]) + '">+</button></div></div>').join("") +
  '</div><div class="small tbhelp">Totale: <b>' + tbRoster() + ' giocatori</b>. Nel Mantra la rosa è libera (minimo 23 con 2 portieri): la proposta base è 25 con 3 portieri. Dd / Ds = terzini, B = braccetto, E = esterni, T = trequartisti, W = ali, A / Pc = attaccanti e punte.</div>'; }
function tbSlotsOpen() { xsOpen("tbslots", "Rosa per ruolo Mantra", tbSlotsBody(), '<div class="bff"><button type="button" class="bfr" onclick="if(tbMods().length){tbRecalc()}else{TBS.slots=Object.fromEntries(TBG.map(g=>[g[0],g[4]]));tbSave();tbRe()}">' + (tbMods().length ? "Dal modulo" : "Ripristina") + '</button><button type="button" class="bfd" onclick="xsClose(\'tbslots\')">Fatto</button></div>'); }
function tbOpt(list, cur) { return list.map(([v, l, d]) => '<option value="' + esc(String(v)) + '"' + (d ? ' data-desc="' + esc(d) + '"' : "") + (String(v) === String(cur) ? " selected" : "") + ">" + esc(l) + "</option>").join(""); }
function tbLabel(x) { return x.lab === "affare" ? '<i class="tbl aff">Affare</i>' : x.lab === "sopra" ? '<i class="tbl sop">Sopravvalutato</i>' : '<i class="tbl gst">Prezzo giusto</i>'; }
function tbRow(x) { const p = x.p;
  return '<div class="tbr ws" role="button" tabindex="0" onclick="fPC(\'' + x.fid + '\',\'\')">' + tbWs(x.fid) + '<div class="tbn"><div class="tbn1">' + fMantraBadge(p) + '<b class="ell">' + esc(p.n) + '</b></div>' +
    '<small class="ell">' + esc(fT(p.t)) + (p.rig ? " · rigorista n. " + p.rig : "") + '</small>' +
    '<small class="ell">FM attesa <b>' + tbN(x.fma, 2) + '</b> · Pres. ' + pc(x.pres) + '</small>' +
    '<small class="ell">Rischio ' + x.risk + ' · Fattore squadra <b class="' + (x.tf > 0.02 ? "pos" : x.tf < -0.02 ? "neg" : "") + '">' + tbSg(x.tf) + '</b></small></div>' +
    '<div class="tbv">' + tbLabel(x) + '<b>max ' + x.max + ' cr</b><small>prezzo ' + x.price + ' cr</small></div></div>'; }
function tbVal(P) {
  const roles = [["", "Tutti i ruoli"], ...TBD.map(([d, l]) => ["d:" + d, l]), ...TBG.map((g, k) => ["g:" + k, g[1]])];
  const labs = [["", "Tutte le etichette"], ["affare", "Solo affari"], ["giusto", "Prezzo giusto"], ["sopra", "Sopravvalutati"]];
  const sorts = [["marg", "Margine (max − prezzo)", "Crediti di differenza tra prezzo equo e prezzo di mercato"], ["vpc", "Valore per credito", "Punti sopra il rimpiazzo per credito (giocatori da 3 crediti in su)"], ["par", "Punti di valore", "Punti stagionali sopra il rimpiazzo del ruolo (riserve al 30%)"], ["fma", "Fantamedia attesa"], ["price", "Prezzo"], ["risk", "Rischio più basso"], ["tf", "Fattore squadra"]];
  const tk = typeof tbaTaken === "function" ? tbaTaken() : new Set();
  let L = P.L.filter(x => !tk.has(x.fid));
  if (TBS.role.startsWith("d:")) L = L.filter(x => x.dept === TBS.role.slice(2) || x.gi.some(k => TBG[k][3] === TBS.role.slice(2)));
  if (TBS.role.startsWith("g:")) L = L.filter(x => x.gi.includes(+TBS.role.slice(2)));
  if (TBS.lab) L = L.filter(x => x.lab === TBS.lab);
  if (TBS.sort === "vpc") L = L.filter(x => x.par > 0 && x.price >= 3);
  const key = {vpc: x => x.vpc, par: x => x.par, fma: x => x.fma, marg: x => x.max - x.price, price: x => x.price, risk: x => -x.risk, tf: x => x.tf}[TBS.sort] || (x => x.vpc);
  L.sort((a, b) => key(b) - key(a) || b.par - a.par);
  const lab = (a, v) => (a.find(x => String(x[0]) === String(v)) || a[0])[1];
  const sel = (k, a) => '<select aria-label="' + esc(k) + '" onchange="tbSet(\'' + ({Ruolo: "role", Etichetta: "lab", "Ordina per": "sort"})[k] + '\',this.value)">' + tbOpt(a, TBS[({Ruolo: "role", Etichetta: "lab", "Ordina per": "sort"})[k]]) + "</select>";
  return '<div class="card"><div class="sogrid two tbtop">' + dsel("Ruolo", "users", lab(roles, TBS.role), sel("Ruolo", roles), "full") + dsel("Etichetta", "filter", lab(labs, TBS.lab), sel("Etichetta", labs), "full") + "</div>" +
    '<div class="sogrid tbtop2">' + dsel("Ordina per", "sort", lab(sorts, TBS.sort), sel("Ordina per", sorts), "full") + "</div>" +
    (tk.size ? '<div class="small tbhelp">' + tk.size + " giocatori già presi all’asta sono nascosti.</div>" : "") +
    '<div class="tblist">' + (L.length ? L.slice(0, TBS.show).map(tbRow).join("") : '<div class="small tbhelp">Nessun giocatore con questi filtri.</div>') + "</div>" +
    (L.length > TBS.show ? '<button type="button" class="btn sobtn tbmore" onclick="TBS.show+=40;tbRe()">Mostra altri (' + (L.length - TBS.show) + ")</button>" : "") +
    '<div class="small tbhelp"><b>Prezzo</b> = FVM Mantra di Fantacalcio.it riportato al tuo budget (FVM è su 1000 crediti). <b>Max</b> = prezzo equo: i crediti che il mercato spende per i titolari, ridivisi in base ai punti di valore stagionali (sopra il rimpiazzo dei titolari del ruolo, con le riserve al 30%), poi mediati con il prezzo di mercato (60% modello, 40% mercato). <b>Affare</b> se il max supera il prezzo di almeno il 20%, <b>Sopravvalutato</b> se è sotto di oltre il 17%. Tocca un giocatore per la scheda.</div></div>';
}
function tbTiers(P) {
  const d = TBS.tdept, N = P.N, B = P.B;
  const tkT = typeof tbaTaken === "function" ? tbaTaken() : new Set();
  const groups = TBG.map((g, k) => [g, k]).filter(([g]) => g[3] === d && (+TBS.slots[g[0]] || 0) > 0);
  const med = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  const blk = (title, list, k, desc) => { if (!list.length) return ""; const sp = med(list.map(x => x.max)), lo = Math.min(...list.map(x => x.max)), hi = Math.max(...list.map(x => x.max));
    return '<div class="tbtier"><div class="sohd"><b>' + title + '</b><span>' + (sp != null ? "~" + sp + " cr · " + tbN(sp / B * 100, 1) + "%" : "") + '</span></div><div class="small tbtd">' + desc + " Spesa consigliata " + lo + "–" + hi + " cr.</div>" +
      list.map(x => '<div class="tbtr ws" role="button" tabindex="0" onclick="fPC(\'' + x.fid + '\',\'\')">' + tbWs(x.fid) + '<span class="tbn1">' + fMantraBadge(x.p) + '<b class="ell">' + esc(x.p.n) + '</b></span><span class="tbtv"><small>FM ' + tbN(x.fma, 2) + "</small><b>" + x.max + " cr</b></span></div>").join("") + "</div>"; };
  const body = groups.map(([g, k]) => {
    const el = P.L.filter(x => x.gi.includes(k) && !tkT.has(x.fid)).sort((a, b) => b.parg[k] - a.parg[k]);
    const D = N * (+TBS.slots[g[0]] || 0);
    const t1 = el.slice(0, Math.min(N, 8)), t2 = el.slice(N, N + Math.min(N, 8)), t3 = el.slice(2 * N, Math.min(D, 2 * N + 8));
    const used = new Set([...el.slice(0, 2 * N)].map(x => x.fid));
    const bet = el.filter(x => !used.has(x.fid) && x.price <= Math.max(2, Math.round(B * 0.02)) && (x.ratio >= 1.3 || (x.n < 6 && x.fmm >= (FA.TB.meta.ruoli[x.p.r] || {}).fv))).sort((a, b) => b.parg[k] - a.parg[k]).slice(0, 6);
    return '<div class="card tbg"><h3>' + esc(g[1]) + ' <span class="muted small">· ' + (+TBS.slots[g[0]]) + " in rosa · rimpiazzo " + tbN(P.R[k], 2) + "</span></h3>" +
      blk("1ª scelta", t1, k, "I migliori del ruolo (uno per partecipante).") + blk("2ª scelta", t2, k, "Seconda fascia.") + (t3.length ? blk("3ª scelta", t3, k, "Completano i titolari.") : "") +
      blk("Scommesse low cost", bet, k, "Prezzo minimo, valore atteso alto o poche partite ma buoni numeri.") + "</div>";
  }).join("");
  return '<div class="card"><div class="sogrid">' + dsel("Reparto", "users", TBD.find(x => x[0] === d)[1], '<select aria-label="Reparto" onchange="tbSet(\'tdept\',this.value)">' + tbOpt(TBD, d) + "</select>", "full") + '</div><div class="small tbhelp">Fasce per ruolo Mantra in base ai punti sopra il rimpiazzo; la spesa consigliata è il prezzo equo (max) mediano della fascia. Budget del reparto: ' + Math.floor(B * TBS.pct[d] / 100) + " cr (" + TBS.pct[d] + "%).</div></div>" + body;
}
const TBO = {key: "", res: null};
function tbOptPane() { return '<div id="tbopt"><div class="card"><div class="small">Calcolo della rosa ottimale…</div></div></div>'; }
function tbOptFill(P) { const el = document.getElementById("tbopt"); if (!el) return; el.innerHTML = tbOptView(P); }
function tbOptView(P) {
  const key = JSON.stringify([TBS.budget, TBS.teams, TBS.strat, TBS.slots, TBS.pct, TBS.bon, TBS.mods, FA.TB.meta.agg]);
  if (TBO.key !== key) { TBO.res = tbOptimize(P); TBO.key = key; }
  const R = TBO.res; const B = P.B;
  const xi = tbBestXI(R.picks); const [g0, st] = typeof fGS === "function" ? fGS() : [66, 4];
  const goals = typeof fGoals === "function" ? fGoals(xi.t) : null;
  const errs = TBD.filter(([d]) => R.dept[d] && R.dept[d].err).map(([d, l]) => l + ": " + R.dept[d].err);
  const head = '<div class="card"><div class="sohd"><b>Rosa ottimale</b><span>' + R.picks.length + "/" + tbRoster() + " giocatori</span></div>" +
    '<div class="sotot tbtot"><div><small>Crediti usati</small><b>' + R.used + " / " + B + '</b></div><div><small>Miglior 11 a giornata</small><b>' + tbN(xi.t, 1) + '</b></div><div><small>Gol (' + g0 + "/" + st + ')</small><b>' + (goals != null ? goals : "n.d.") + "</b></div></div>" +
    '<div class="tbdeps">' + TBD.map(([d, l]) => { const o = R.dept[d] || {}; return '<div class="tbdep"><i style="background:' + TBDC[d] + '"></i><span class="ell">' + l + '</span><b>' + (o.cost || 0) + " / " + (o.Bd || 0) + " cr</b></div>"; }).join("") + "</div>" +
    (errs.length ? '<div class="small tbwarn">' + errs.map(esc).join("<br>") + "</div>" : "") +
    '<div class="small tbhelp">Massimizza i punti di valore stagionali (sopra il rimpiazzo, riserve al 30%) con il budget di ogni reparto (knapsack esatto per crediti e slot Mantra). Prezzi = FVM riportato al budget: all’asta possono salire. Miglior 11 (' + esc(xi.mod) + ') = somma di FM attesa × presenze; i gol usano le tue soglie (' + g0 + ", poi ogni " + st + ").</div></div>";
  const body = TBD.map(([d, l]) => { const ps = R.picks.filter(pk => pk.d === d); if (!ps.length) return "";
    ps.sort((a, b) => a.g - b.g || b.x.price - a.x.price);
    return '<div class="card tbg"><h3>' + l + ' <span class="muted small">· ' + ps.reduce((a, pk) => a + pk.x.price, 0) + " cr</span></h3>" + ps.map(pk => { const x = pk.x;
      return '<div class="tbslot"><div class="tbr ws" role="button" tabindex="0" onclick="fPC(\'' + x.fid + '\',\'\')">' + tbWs(x.fid) + '<div class="tbn"><div class="tbn1">' + (fMantra(x.p).length > 1 ? '<span class="tbgl">' + esc(TBG[pk.g][1]) + "</span>" : "") + fMantraBadge(x.p) + '<b class="ell">' + esc(x.p.n) + '</b></div><small class="ell">' + esc(fT(x.p.t)) + " · FM attesa " + tbN(x.fma, 2) + " · Rischio " + x.risk + '</small></div><div class="tbv"><b>' + x.price + ' cr</b><small>max ' + x.max + "</small></div></div>" +
        (pk.alt.length ? '<div class="small tbalt">Alternative: ' + pk.alt.map(y => esc(y.p.n) + " (" + y.price + " cr)").join(" · ") + "</div>" : "") + "</div>"; }).join("") + "</div>"; }).join("");
  return head + body;
}
function tbMethod() { const T = FA.TB, bt = T.BT, k = T.meta.kfm;
  if (!bt) return "";
  const b = bt.k[String(k)] || {}, raw = bt.base.fm_reale || {}, rs = bt.base.fm_ridotta_ruolo || {}, mo = bt.k["1000"] || {};
  return '<div class="card"><h3>Come funziona · verifica</h3><div class="small tbhelp">' +
    "<p><b>Fantamedia attesa</b>: voto base (media di ruolo + scarto del giocatore ripulito dall’effetto squadra) + bonus attesi: 3 × npxG + 1 × xA come quota del giocatore sugli xG della sua squadra, rigori dalla gerarchia rigoristi, cartellini; portieri: gol subiti attesi e porta inviolata. Poi si unisce alla fantamedia reale (" + k + " partite fittizie del modello). Stagione precedente (archivio) come punto di partenza per chi ha poche partite.</p>" +
    "<p><b>Fattore squadra</b>: quanto cambia la fantamedia attesa dello stesso giocatore (stessa quota di xG e tiri) se giocasse in una squadra media: xG prodotti per attaccanti e centrocampisti, xG e gol subiti per difensori e portieri.</p>" +
    "<p><b>Presenze attese</b>: 75% quota di partite a voto finora (con la stagione precedente come base), 25% disponibilità attuale dalle probabili formazioni. Nei punti di valore, quando un giocatore non prende voto entra una riserva tipica del ruolo (85% della sua fantamedia): chi salta qualche partita perde meno di quanto direbbe la sola percentuale.</p>" +
    "<p><b>Rischio</b> 0–100: titolarità, minuti irregolari, infortunio o squalifica attuale, poche partite, presenze mancate.</p>" +
    "<p><b>Verifica</b> (" + bt.cuts.map(c => "giornate 1–" + c.cut + " → resto").join("; ") + ", " + (b.n || 0) + " casi): correlazione con la fantamedia reale successiva " + tbN(b.r, 2) + " (solo fantamedia reale finora " + tbN(raw.r, 2) + ", ridotta alla media di ruolo " + tbN(rs.r, 2) + ", solo modello " + tbN(mo.r, 2) + "); errore medio " + tbN(b.mae, 2) + " punti (" + tbN(raw.mae, 2) + " con la sola fantamedia). Portieri poco prevedibili (r " + tbN((b.r_ruolo || {}).p, 2) + "): i gol subiti su mezza stagione variano molto.</p>" +
    "<p>Dati: FVM e ruoli Mantra dal listone pubblico di Fantacalcio.it (aggiornato al " + esc(fDate(FA.meta.agg)) + "), voti Fantacalcio.it, statistiche FotMob/Opta.</p></div></div>"; }
function tbView(hdr) {
  const app = document.getElementById("app");
  hdr = hdr || '<div class="small fstamp">Dati fantacalcio aggiornati al ' + esc(fDate(FA.meta.agg)) + " (ora di Roma)</div>";
  if (!FA || !FA.TB) { app.innerHTML = hdr + '<div class="card"><h3>Costruisci rosa</h3><p class="small">Dati non ancora disponibili: arrivano con il prossimo aggiornamento.</p></div>'; return; }
  const P = tbPrep(); TBP = P; const B = P.B;
  const budgets = [200, 250, 300, 350, 400, 450, 500, 600, 700, 800, 1000].map(v => [v, v + " crediti"]);
  const teams = [6, 7, 8, 9, 10, 11, 12, 14].map(v => [v, v + " partecipanti"]);
  const strats = [["stelle", "Stelle + low cost", "Pochi top pagati il giusto, il resto a pochi crediti"], ["equi", "Equilibrata", "Nessun giocatore oltre il 12% del budget, valore distribuito"]];
  const sumPct = TBD.reduce((a, [d]) => a + (TBS.pct[d] || 0), 0);
  const set = '<div class="card"><h3>Impostazioni</h3><div class="sogrid two">' +
    dsel("Budget", "ticket", TBS.budget + " crediti", '<select aria-label="Budget" onchange="tbSet(\'budget\',this.value)">' + tbOpt(budgets, TBS.budget) + "</select>", "full") +
    dsel("Lega", "users", TBS.teams + " partecipanti", '<select aria-label="Partecipanti" onchange="tbSet(\'teams\',this.value)">' + tbOpt(teams, TBS.teams) + "</select>", "full") + "</div>" +
    '<div class="sogrid tbtop2">' + dsel("Strategia", "target", (strats.find(s => s[0] === TBS.strat) || strats[0])[1], '<select aria-label="Strategia" onchange="tbSet(\'strat\',this.value)">' + tbOpt(strats, TBS.strat) + "</select>", "full") +
    '<div class="dsel full" role="button" tabindex="0" onclick="tbModOpen()">' + ico("layers", "dsi") + '<div class="secw"><span class="seccap">Modulo</span><b class="secv">' + esc(tbModLabel()) + '</b></div><span class="secchev">▾</span></div>' +
    '<div class="dsel full" role="button" tabindex="0" onclick="tbSlotsOpen()">' + ico("grid", "dsi") + '<div class="secw"><span class="seccap">Rosa per ruolo Mantra</span><b class="secv">' + tbRoster() + " giocatori · " + (+TBS.slots.por || 0) + " portieri" + (tbMods().length && TBS.slotsCustom ? " · personalizzata" : "") + '</b></div><span class="secchev">▾</span></div>' +
    (tbMods().length ? (TBS.slotsCustom ? '<div class="tbcust"><span class="small"><b>Personalizzata</b>: modificata a mano</span><button type="button" class="tblink" onclick="tbRecalc()">Ricalcola dal modulo</button></div>' : '<div class="small tbcust tbcok">' + esc(tbSlotsShort()) + "</div>") : "") +
    (typeof tbBonOpen === "function" ? '<div class="dsel full" role="button" tabindex="0" onclick="tbBonOpen()">' + ico("sliders", "dsi") + '<div class="secw"><span class="seccap">Bonus della lega</span><b class="secv">' + esc(tbBonLabel()) + '</b></div><span class="secchev">▾</span></div>' : "") + "</div></div>";
  const deps = '<div class="card"><h3>Reparti e budget</h3><div class="tbbar">' + TBD.map(([d]) => '<i style="width:' + (TBS.pct[d] || 0) + "%;background:" + TBDC[d] + '"></i>').join("") + "</div>" +
    TBD.map(([d, l]) => '<div class="tbdrow"><div class="tbdh"><span class="tbdn"><i style="background:' + TBDC[d] + '"></i><b>' + l + '</b></span><span class="tbdc"><b>' + Math.floor(B * (TBS.pct[d] || 0) / 100) + " cr</b></span></div>" +
      '<div class="tbdc2">' + dsel("Livello", "bars", (TBLV.find(x => x[0] === TBS.lv[d]) || TBLV[2])[1], '<select aria-label="Livello ' + esc(l) + '" onchange="tbLv(\'' + d + '\',this.value)">' + tbOpt(TBLV, TBS.lv[d]) + "</select>", "tblv") +
      '<div class="sostepw tbstep"><button type="button" onclick="tbPct(\'' + d + '\',-1)" aria-label="Meno budget ' + esc(l) + '">−</button><input readonly value="' + (TBS.pct[d] || 0) + '%" aria-label="Percentuale ' + esc(l) + '"><button type="button" onclick="tbPct(\'' + d + '\',1)" aria-label="Più budget ' + esc(l) + '">+</button></div></div></div>').join("") +
    (sumPct !== 100 ? '<div class="small tbwarn">La somma è ' + sumPct + "%: ricalcola dai livelli.</div>" : "") +
    '<button type="button" class="btn sobtn tbsec" onclick="tbPctReset()">Ricalcola dai livelli</button>' +
    '<div class="small tbhelp">Il livello di ogni reparto diventa una quota del budget (base: portieri 8%, difesa 17%, centrocampo 30%, attacco 45%). Puoi ritoccare le percentuali con − e +: gli altri reparti si adattano. Rosa ottimale e fasce seguono questa divisione. Attacco = W, A, Pc; centrocampo = E, M, C, T.</div></div>';
  app.innerHTML = hdr + set + deps + segTabs("tb", [["val", "Valore e prezzo", tbVal(P)], ["tier", "Fasce per ruolo", tbTiers(P)], ["opt", "Rosa ottimale", tbOptPane()],
    typeof tbMB === "function" ? ["mb", "Moneyball · 1 contro molti", tbMB(P)] : null, typeof tbAsta === "function" ? ["asta", "Modalità asta", tbAsta(P)] : null, typeof tbwView === "function" ? ["lista", "La mia lista", tbwView(P)] : null], (typeof SEGS !== "undefined" && SEGS.tb) || TBS.tab) + tbMethod();
  setTimeout(() => { tbOptFill(P); if (typeof tbLazy === "function") tbLazy(); }, 30);
}
