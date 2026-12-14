"use strict";
/* ===== Costruisci rosa · NB-27 fase 2 =====
   Moneyball «1 contro molti», Modalità asta (stato in localStorage «tb_asta»), bonus della lega (TBS.bon, applicati in tbPrep).
   Usa da tb.js: TBP (ultimo tbPrep), tbOptimize(P, {slots, Bd, ex}), TBG/TBD, tbBestXI, tbRe. */

/* ---------- etichette (solo dati reali: gerarchie Fantacalcio.it, presenze attese, tiri FotMob) ---------- */
function tbTags(x) { const p = x.p, t = [], s = p.st || {}, p9 = p.p90 || {};
  if (p.rig === 1) t.push(["Rigorista", "Primo rigorista della squadra (gerarchie Fantacalcio.it)"]);
  if (p.cp === 1) t.push(["Piazzati", "Primo nella gerarchia dei calci piazzati (Fantacalcio.it)"]);
  if (x.pres >= 0.85 && s.lab === "titolare" && x.risk <= 30) t.push(["Titolare fisso", "Presenze attese almeno 85%, titolare nelle probabili, rischio basso"]);
  if (p.r === "d" && (p9.sh90 || 0) >= 1.2 && (p9.min || 0) >= 450) t.push(["Difensore che tira", "Almeno 1,2 tiri ogni 90 minuti (FotMob, minimo 450 minuti)"]);
  return t; }
function tbTagsHtml(x) { const t = tbTags(x); return t.length ? '<span class="tbtags">' + t.map(([l, d]) => '<i class="tbtag" title="' + esc(d) + '">' + esc(l) + "</i>").join("") + "</span>" : ""; }
const tbF1 = v => tbN(v, Math.abs(v % 1) > 0.001 ? 1 : 0);

/* ---------- profili di stile (Giocatori simili, data/sim.js) ---------- */
function tbSimPct(a, b) { const S = window.SIMV; if (!S || !a || !b) return null; const A = S.P[a], B = S.P[b]; if (!A || !B || A[0] !== B[0]) return null;
  const q = A[8], c = B[8]; let s = 0, n = 0; for (let j = 0; j < q.length; j++) { if (q[j] < 0 || c[j] < 0) continue; const e = q[j] - c[j]; s += e * e; n++; }
  return n < 4 ? null : Math.round(100 - Math.sqrt(s / n)); }
let TBSIMTRY = false;

/* ================= MONEYBALL ================= */
function tbDeptGroups(d) { return TBG.map((g, k) => g[3] === d && (+TBS.slots[g[0]] || 0) > 0 ? k : -1).filter(k => k >= 0); }
// migliore sistemazione dei giocatori negli slot del reparto (rispetta il numero di slot per gruppo Mantra)
function tbBestAssign(xs, gks) { let best = -1, bestA = null; const cap = {}; gks.forEach(k => cap[k] = +TBS.slots[TBG[k][0]] || 0);
  const rec = (i, acc, a) => { if (i === xs.length) { if (acc > best) { best = acc; bestA = a.slice(); } return; }
    for (const k of gks) { if (!cap[k] || !xs[i].gi.includes(k)) continue; cap[k]--; a.push(k); rec(i + 1, acc + xs[i].parg[k], a); a.pop(); cap[k]++; } };
  rec(0, 0, []); return bestA ? {v: best, a: bestA} : null; }
function tbMBCompute(P) {
  const tk = tbaTaken(); let star = P.L.find(x => x.fid === String(TBS.mbStar || ""));
  if (!star || tk.has(star.fid)) star = P.L.filter(x => !tk.has(x.fid)).sort((a, b) => b.price - a.price || b.par - a.par)[0];
  if (!star) return null;
  const d = star.dept, gks = tbDeptGroups(d), n = +TBS.mbN === 3 ? 3 : 2;
  const sk = gks.filter(k => star.gi.includes(k)), sv = sk.length ? Math.max(...sk.map(k => star.parg[k])) : 0;
  const slotsD = gks.reduce((a, k) => a + (+TBS.slots[TBG[k][0]] || 0), 0);
  const R = {star, d, n, sv, list: [], slotsD, nOk: 0, nCand: 0, starCost: star.price + (n - 1)};
  if (!(sv > 0) || slotsD < n) return R;
  const pmax = star.price * 0.8;
  const cand = P.L.filter(x => x !== star && !tk.has(x.fid) && x.price < star.price).map(x => { const ks = gks.filter(k => x.gi.includes(k)); return ks.length ? {x, pd: Math.max(...ks.map(k => x.parg[k]))} : null; })
    .filter(c => c && c.pd > 0).sort((a, b) => b.pd - a.pd).slice(0, n === 3 ? 70 : 120);
  R.nCand = cand.length;
  const out = [], thr = sv * 0.85;
  const consider = cs => { let price = 0, ub = 0; for (const c of cs) { price += c.x.price; ub += c.pd; } if (price > pmax || ub < thr) return;
    const as = tbBestAssign(cs.map(c => c.x), gks); if (!as || as.v < thr) return;
    out.push({xs: cs.map(c => c.x), g: as.a, v: as.v, price, risk: cs.reduce((a, c) => a + c.x.risk, 0) / cs.length, ok: as.v >= sv}); };
  for (let i = 0; i < cand.length; i++) for (let j = i + 1; j < cand.length; j++) { if (n === 2) consider([cand[i], cand[j]]); else for (let k = j + 1; k < cand.length; k++) consider([cand[i], cand[j], cand[k]]); }
  R.nOk = out.filter(c => c.ok).length;
  let L = R.nOk >= 3 ? out.filter(c => c.ok) : out;
  const key = {val: c => c.v / c.price, save: c => -c.price + c.v / 1e4, pts: c => c.v, risk: c => -c.risk + c.v / 1e4}[TBS.mbSort] || (c => c.v / c.price);
  L.sort((a, b) => key(b) - key(a));
  const seen = {}, pick = [];
  for (const c of L) { if (c.xs.some(x => (seen[x.fid] || 0) >= 2)) continue; c.xs.forEach(x => seen[x.fid] = (seen[x.fid] || 0) + 1); pick.push(c); if (pick.length >= 8) break; }
  R.list = pick; return R;
}
function tbFrac(r) { const F = [[1, 2], [1, 3], [1, 4], [1, 5], [1, 6], [2, 3], [3, 4], [2, 5], [3, 5]]; let b = null;
  for (const [u, w] of F) { const e = Math.abs(r - u / w) / (u / w); if (e < 0.08 && (!b || e < b[2])) b = [u, w, e]; }
  return b ? "≈ " + b[0] + "/" + b[1] + " del prezzo" : Math.round(r * 100) + "% del prezzo"; }
function tbMB(P) {
  const R = tbMBCompute(P); if (!R) return '<div class="card small">Nessun giocatore disponibile.</div>';
  const s = R.star, n = R.n;
  const sorts = [["val", "Valore (punti per credito)"], ["save", "Più crediti risparmiati"], ["pts", "Più punti di valore"], ["risk", "Rischio più basso"]];
  const ns = [[2, "2 giocatori"], [3, "3 giocatori"]];
  const srt = sorts.find(x => x[0] === TBS.mbSort) || sorts[0];
  const head = '<div class="card"><h3>Moneyball · 1 contro molti</h3>' +
    '<div class="dsel full tbstar" role="button" tabindex="0" onclick="tbMbPick()">' + ico("user", "dsi") + '<div class="secw"><span class="seccap">Stella · tocca per cambiare</span><b class="secv">' + esc(s.p.n) + " · " + s.price + ' cr</b></div><span class="secchev">▾</span></div>' +
    '<div class="sogrid two tbtop2">' + dsel("Contro", "users", n + " giocatori", '<select aria-label="Numero di giocatori" onchange="tbSet(\'mbN\',+this.value)">' + tbOpt(ns, n) + "</select>", "full") +
    dsel("Ordina per", "sort", srt[1], '<select aria-label="Ordina per" onchange="tbSet(\'mbSort\',this.value)">' + tbOpt(sorts, srt[0]) + "</select>", "full") + "</div>" +
    '<div class="tbr ws tbmbstar" role="button" tabindex="0" onclick="fPC(\'' + s.fid + '\',\'\')">' + tbWs(s.fid) + '<div class="tbn"><div class="tbn1">' + fMantraBadge(s.p) + '<b class="ell">' + esc(s.p.n) + '</b></div><small class="ell">' + esc(fT(s.p.t)) + " · FM attesa <b>" + tbN(s.fma, 2) + "</b> · Pres. " + pc(s.pres) + '</small><small class="ell">Punti di valore <b>' + Math.round(R.sv) + "</b> · Rischio " + s.risk + "</small>" + tbTagsHtml(s) + '</div><div class="tbv"><b>' + s.price + ' cr</b><small>max ' + s.max + "</small></div></div>" +
    '<div class="small tbhelp">Come confronto: la stella occupa 1 slot e ' + (n === 2 ? "l’altro" : "gli altri due") + " lo riempi con un giocatore da 1 credito, che vale circa il rimpiazzo (0 punti). Qui cerco " + n + " giocatori dello stesso reparto, negli slot Mantra della tua rosa, che insieme fanno almeno i <b>punti di valore</b> della stella (punti stagionali sopra il rimpiazzo del ruolo, già pesati per le presenze attese) spendendo al massimo l’80% del suo prezzo. Prezzi = FVM riportato al budget.</div></div>";
  let body;
  if (!(R.sv > 0)) body = '<div class="card small tbhelp">' + esc(s.p.n) + " non supera il rimpiazzo del suo ruolo: scegli una stella con più punti di valore.</div>";
  else if (R.slotsD < n) body = '<div class="card small tbhelp">La tua rosa ha solo ' + R.slotsD + " slot in questo reparto.</div>";
  else if (!R.list.length) body = '<div class="card small tbhelp">Nessuna combinazione di ' + n + " giocatori arriva vicino ai punti di " + esc(s.p.n) + " con meno dell’80% del prezzo." + (n === 2 ? " Prova con 3 giocatori." : "") + "</div>";
  else body = '<div class="card"><div class="sohd tbmbhd"><b>Le migliori combinazioni</b><span>' + R.list.length + (R.nOk >= 3 ? " alla pari o meglio" : " (poche alla pari: incluse le vicine)") + "</span></div>" + R.list.map(c => tbMBCombo(c, R)).join("") + "</div>";
  const sim = '<div class="card"><h3>Profilo simile, prezzo più basso</h3><div id="tbmbsim">' + tbMbSimHtml(P, s) + '</div><div class="small tbhelp">Stile di gioco simile (vettori di «Giocatori simili»: tiri, xG, passaggi, duelli… per 90 minuti) e prezzo al massimo il 60% della stella. Simile non vuol dire stessi punti: guarda anche la FM attesa.</div></div>';
  return head + body + sim;
}
function tbMBCombo(c, R) { const s = R.star, dv = c.v / R.sv - 1, save = R.starCost - c.price;
  const rows = c.xs.map((x, i) => { const sm = tbSimPct(s.p.fm, x.p.fm);
    return '<div class="tbr ws" role="button" tabindex="0" onclick="fPC(\'' + x.fid + '\',\'\')">' + tbWs(x.fid) + '<div class="tbn"><div class="tbn1">' + (fMantra(x.p).length > 1 ? '<span class="tbgl">' + esc(TBG[c.g[i]][1]) + "</span>" : "") + fMantraBadge(x.p) + '<b class="ell">' + esc(x.p.n) + '</b></div><small class="ell">' + esc(fT(x.p.t)) + " · FM attesa " + tbN(x.fma, 2) + " · Rischio " + x.risk + "</small>" + (sm != null ? '<small class="ell">Stile simile alla stella: ' + sm + "%</small>" : "") + tbTagsHtml(x) + '</div><div class="tbv"><b>' + x.price + ' cr</b><small>' + Math.round(x.parg[c.g[i]]) + " punti</small></div></div>"; }).join("");
  return '<div class="tbmbc"><div class="tbmbh"><b>' + tbFrac(c.price / s.price) + '</b><span class="pos">−' + save + " cr</span></div>" + rows +
    '<div class="tbmbs"><div><span>Prezzo totale</span><b>' + c.price + " vs " + s.price + " cr</b></div><div><span>Punti di valore</span><b>" + Math.round(c.v) + " vs " + Math.round(R.sv) + ' <em class="' + (dv >= 0 ? "pos" : "neg") + '">(' + tbSg(dv) + ")</em></b></div><div><span>Rischio medio</span><b>" + Math.round(c.risk) + " vs " + s.risk + "</b></div>" +
    (c.ok ? "" : '<div class="tbq"><span>Quasi alla pari: un po’ meno punti della stella</span></div>') + "</div></div>"; }
function tbMbSimHtml(P, star) { const S = window.SIMV;
  if (!S) return '<div class="small tbhelp">Caricamento dei profili di stile…</div>';
  if (!star.p.fm || !S.P[star.p.fm]) return '<div class="small tbhelp">Profilo di stile della stella non disponibile (servono almeno ' + S.minR + "′ in campionato).</div>";
  const tk = tbaTaken(), res = [];
  for (const x of P.L) { if (x === star || tk.has(x.fid) || x.price > star.price * 0.6) continue; const sm = tbSimPct(star.p.fm, x.p.fm); if (sm != null) res.push([sm, x]); }
  res.sort((a, b) => b[0] - a[0]);
  return res.slice(0, 6).map(([sm, x]) => '<div class="tbr ws" role="button" tabindex="0" onclick="fPC(\'' + x.fid + '\',\'\')">' + tbWs(x.fid) + '<div class="tbn"><div class="tbn1">' + fMantraBadge(x.p) + '<b class="ell">' + esc(x.p.n) + '</b></div><small class="ell">' + esc(fT(x.p.t)) + " · FM attesa " + tbN(x.fma, 2) + " · Rischio " + x.risk + "</small>" + tbTagsHtml(x) + '</div><div class="tbv"><b>' + sm + '% simile</b><small>' + x.price + " cr</small></div></div>").join("") || '<div class="small tbhelp">Nessun profilo simile sotto il 60% del prezzo.</div>'; }
function tbMbSimKick() { if (window.SIMV || TBSIMTRY || typeof simLoad !== "function") return; if (!document.querySelector('.tpane.on[data-key="tb"][data-tab="mb"]')) return;
  TBSIMTRY = true; simLoad().then(() => tbRe(), () => { const e = document.getElementById("tbmbsim"); if (e) e.innerHTML = '<div class="small tbhelp">Profili di stile non disponibili.</div>'; }); }
// scelta della stella: foglio dal basso con ricerca
function tbMbPick() { xsOpen("tbmbs", "Scegli la stella", '<div class="xpq"><input id="tbmbq" type="search" placeholder="Cerca giocatore o squadra…" aria-label="Cerca giocatore" autocomplete="off" oninput="tbMbQ(this.value)"></div><div id="tbmbres" class="xpres">' + tbMbRes("") + "</div>", "");
  setTimeout(() => { const e = document.getElementById("tbmbq"); if (e && xsIs("tbmbs")) e.focus(); }, 320); }
function tbMbQ(q) { const e = document.getElementById("tbmbres"); if (e) e.innerHTML = tbMbRes(q); }
function tbMbRes(q) { const P = TBP || tbPrep(); if (!P) return ""; q = norm((q || "").trim()); const tk = tbaTaken();
  let L = P.L.filter(x => !tk.has(x.fid) && x.par > 0); if (q) L = L.filter(x => norm(x.p.n).includes(q) || norm(fT(x.p.t)).includes(q));
  L.sort((a, b) => b.price - a.price || b.par - a.par);
  return L.slice(0, 40).map(x => '<button type="button" class="ssr xpr tbpk' + (x.fid === String(TBS.mbStar) ? " on" : "") + '" onclick="tbMbSet(\'' + x.fid + '\')"><span class="xpl"><span class="tbn1">' + fMantraBadge(x.p) + '<b class="ell">' + esc(x.p.n) + '</b></span><small class="ell">' + esc(fT(x.p.t)) + " · FM attesa " + tbN(x.fma, 2) + '</small></span><b class="tbpkp">' + x.price + " cr</b></button>").join("") || '<div class="small xhint">Nessun giocatore trovato.</div>'; }
function tbMbSet(fid) { TBS.mbStar = fid; tbSave(); xsClose("tbmbs", () => tbRe()); }

/* ================= MODALITÀ ASTA ================= */
const TBA = {me: {}, ot: {}, log: [], q: "", pf: null, pp: 1, S: null, allOt: false};
try { const s = JSON.parse(localStorage.getItem("tb_asta") || "null"); if (s) { TBA.me = s.me || {}; TBA.ot = s.ot || {}; TBA.log = s.log || []; } } catch (e) {}
function tbaSave() { try { localStorage.setItem("tb_asta", JSON.stringify({me: TBA.me, ot: TBA.ot, log: TBA.log.slice(-600)})); } catch (e) {} }
function tbaTaken() { return new Set(Object.keys(TBA.me).concat(Object.keys(TBA.ot))); }
function tbaN() { return Object.keys(TBA.me).length + Object.keys(TBA.ot).length; }
function tbaMine(fid, price) { delete TBA.ot[fid]; TBA.me[fid] = Math.max(1, Math.round(+price || 1)); TBA.log = TBA.log.filter(f => f !== fid); TBA.log.push(fid); TBA.q = ""; tbaSave(); tbRe(); }
function tbaOther(fid) { delete TBA.me[fid]; TBA.ot[fid] = 1; TBA.log = TBA.log.filter(f => f !== fid); TBA.log.push(fid); TBA.q = ""; tbaSave(); tbRe(); }
function tbaUndo(fid) {
  if (!fid) { while (TBA.log.length) { const f = TBA.log.pop(); if (TBA.me[f] != null || TBA.ot[f]) { fid = f; break; } } if (!fid) return; }
  else TBA.log = TBA.log.filter(f => f !== fid);
  delete TBA.me[fid]; delete TBA.ot[fid]; tbaSave(); tbRe(); }
function tbaReset() { xsOpen("tbareset", "Azzerare l’asta?", '<div class="small tbhelp tbpad">Cancella tutti i giocatori segnati (' + tbaN() + ") e i prezzi pagati. Non si può annullare.</div>",
  '<div class="bff"><button type="button" class="bfr" onclick="xsClose(\'tbareset\')">Annulla</button><button type="button" class="bfd tbred" onclick="tbaResetGo()">Azzera</button></div>'); }
function tbaResetGo() { TBA.me = {}; TBA.ot = {}; TBA.log = []; TBA.q = ""; tbaSave(); xsClose("tbareset", () => tbRe()); }
// stato: i miei giocatori negli slot Mantra, budget e slot rimasti, budget per reparto per completare
function tbaState(P) {
  const byF = new Map(P.L.map(x => [x.fid, x])), B = P.B, cap = {};
  TBG.forEach((g, k) => cap[k] = +TBS.slots[g[0]] || 0);
  const mineX = Object.keys(TBA.me).map(f => byF.get(f)).filter(Boolean).sort((a, b) => a.gi.length - b.gi.length || b.par - a.par);
  const asg = [], over = [];
  for (const x of mineX) { const ks = x.gi.filter(k => cap[k] > 0).sort((a, b) => x.parg[b] - x.parg[a]);
    if (ks.length) { cap[ks[0]]--; asg.push({x, g: ks[0], d: TBG[ks[0]][3], paid: TBA.me[x.fid]}); } else over.push({x, g: null, d: x.dept, paid: TBA.me[x.fid]}); }
  const spent = Object.values(TBA.me).reduce((a, v) => a + (+v || 0), 0), remB = B - spent;
  const slotsLeft = Object.values(cap).reduce((a, v) => a + v, 0);
  const need = {}, spD = {}, Bd = {}, start = {}, st0 = {};
  TBD.forEach(([d]) => { need[d] = 0; spD[d] = 0; st0[d] = 0; });
  TBG.forEach((g, k) => { need[g[3]] += cap[k]; st0[g[3]] += +TBS.slots[g[0]] || 0; });
  asg.concat(over).forEach(a => spD[a.d] += a.paid);
  TBD.forEach(([d]) => { start[d] = Math.floor(B * (TBS.pct[d] || 0) / 100); Bd[d] = need[d] ? Math.max(need[d], start[d] - spD[d]) : 0; });
  const sumNeed = TBD.reduce((a, [d]) => a + need[d], 0), avail = Math.max(0, remB); let tot = TBD.reduce((a, [d]) => a + Bd[d], 0);
  if (tot > avail && tot > sumNeed) { const f = Math.max(0, avail - sumNeed) / (tot - sumNeed); TBD.forEach(([d]) => { if (need[d]) Bd[d] = need[d] + Math.floor((Bd[d] - need[d]) * f); }); }
  else if (tot < avail) { const act = TBD.filter(([d]) => need[d]), w = act.reduce((a, [d]) => a + (TBS.pct[d] || 1), 0); const extra = avail - tot; act.forEach(([d]) => { Bd[d] += Math.floor(extra * (TBS.pct[d] || 1) / w); }); }
  // pressione di reparto: crediti per slot ancora libero rispetto all'inizio (0,6–1,6)
  const fD = {}; TBD.forEach(([d]) => { fD[d] = need[d] && st0[d] && start[d] ? Math.max(0.6, Math.min(1.6, (Bd[d] / need[d]) / (start[d] / st0[d]))) : 1; });
  return {byF, cap, asg, over, spent, remB, slotsLeft, need, Bd, spD, fD, sumNeed, short: remB < sumNeed};
}
// offerta massima adesso: prezzo equo × pressione del reparto (radice), senza mai lasciare meno di 1 credito per ogni slot ancora vuoto
function tbaMax(S, x) { const ks = x.gi.filter(k => S.cap[k] > 0); if (!ks.length) return null;
  const k = ks.sort((a, b) => x.parg[b] - x.parg[a])[0], afford = S.remB - (S.slotsLeft - 1);
  return Math.max(0, Math.min(afford, Math.round(x.max * Math.sqrt(S.fD[TBG[k][3]])))); }
function tbaRow(x, S) { const mx = tbaMax(S, x), plan = TBAC.res && TBAC.res.chosen && TBAC.res.chosen.has(x.fid);
  return '<div class="tbar"><div class="tbr ws" role="button" tabindex="0" onclick="fPC(\'' + x.fid + '\',\'\')">' + tbWs(x.fid) + '<div class="tbn"><div class="tbn1">' + fMantraBadge(x.p) + '<b class="ell">' + esc(x.p.n) + '</b></div><small class="ell">' + esc(fT(x.p.t)) + " · FM attesa " + tbN(x.fma, 2) + '</small><small class="ell">Rischio ' + x.risk + (plan ? ' · <b class="tbplan">nella rosa consigliata</b>' : "") + "</small>" + tbTagsHtml(x) +
    '</div><div class="tbv"><b>' + (mx == null ? "ruolo pieno" : "max " + mx + " cr") + "</b><small>listino " + x.price + " cr</small></div></div>" +
    '<div class="tbabt"><button type="button" class="tbab me" onclick="tbaBuy(\'' + x.fid + '\')">Preso da me</button><button type="button" class="tbab ot" onclick="tbaOther(\'' + x.fid + '\')">Preso da altri</button></div></div>'; }
function tbaRes(P, S, q) { q = norm((q || "").trim()); const tk = tbaTaken(); let L = P.L.filter(x => !tk.has(x.fid)), title = "";
  if (q) L = L.filter(x => norm(x.p.n).includes(q) || norm(fT(x.p.t)).includes(q)).sort((a, b) => b.par - a.par || b.price - a.price).slice(0, 12);
  else { const plan = TBAC.res && TBAC.res.chosen;
    L = L.filter(x => x.gi.some(k => S.cap[k] > 0)).sort((a, b) => (plan ? (plan.has(b.fid) ? 1 : 0) - (plan.has(a.fid) ? 1 : 0) : 0) || b.par - a.par).slice(0, 8);
    title = '<div class="small tbhelp tbat">' + (plan ? "Suggeriti: prima la rosa consigliata, poi i migliori liberi nei ruoli che ti mancano." : "I migliori liberi nei ruoli che ti mancano.") + "</div>"; }
  return title + (L.map(x => tbaRow(x, S)).join("") || '<div class="small tbhelp">Nessun giocatore libero con questo nome.</div>'); }
function tbaQ(v) { TBA.q = v; const e = document.getElementById("tbares"); if (e && TBP && TBA.S) e.innerHTML = tbaRes(TBP, TBA.S, v); }
// prezzo pagato: foglio dal basso con passi grandi
function tbaBuy(fid) { const P = TBP, x = P && P.L.find(y => y.fid === fid); if (!x || !TBA.S) return; TBA.pf = fid; TBA.pp = x.price;
  const mx = tbaMax(TBA.S, x);
  xsOpen("tbabuy", "Preso da me", '<div class="tbbuy"><div class="tbn1">' + fMantraBadge(x.p) + '<b class="ell">' + esc(x.p.n) + '</b></div><div class="small tbhelp">' + esc(fT(x.p.t)) + " · listino " + x.price + " cr · max consigliato ora " + (mx == null ? "n.d. (ruolo pieno)" : mx + " cr") + " · budget rimasto " + TBA.S.remB + " cr</div>" +
    '<div class="tbbst"><button type="button" onclick="tbaPP(-5)" aria-label="Meno 5">−5</button><button type="button" onclick="tbaPP(-1)" aria-label="Meno 1">−1</button><input id="tbapp" type="number" inputmode="numeric" min="1" value="' + TBA.pp + '" aria-label="Prezzo pagato" oninput="tbaPPset(this.value)"><button type="button" onclick="tbaPP(1)" aria-label="Più 1">+1</button><button type="button" onclick="tbaPP(5)" aria-label="Più 5">+5</button></div>' +
    '<div class="small tbhelp" id="tbabw"></div></div>',
    '<div class="bff"><button type="button" class="bfr" onclick="xsClose(\'tbabuy\')">Annulla</button><button type="button" class="bfd" id="tbaok" onclick="tbaBuyOk()">Conferma</button></div>');
  tbaPPui(); }
function tbaPP(d) { TBA.pp = Math.max(1, (+TBA.pp || 1) + d); const e = document.getElementById("tbapp"); if (e) e.value = TBA.pp; tbaPPui(); }
function tbaPPset(v) { TBA.pp = Math.max(1, Math.round(+v || 1)); tbaPPui(); }
function tbaPPui() { const b = document.getElementById("tbaok"); if (b) b.textContent = "Salva " + TBA.pp + " cr"; const w = document.getElementById("tbabw"), S = TBA.S;
  if (w && S) { const left = S.remB - TBA.pp, sl = Math.max(0, S.slotsLeft - 1), bad = left < sl; w.textContent = (bad ? "Attenzione: resterebbero " : "Resterebbero ") + left + " cr per " + sl + " slot."; w.classList.toggle("tbwarn", bad); } }
function tbaBuyOk() { const f = TBA.pf, v = TBA.pp; xsClose("tbabuy", () => tbaMine(f, v)); }
const TBAC = {key: "", res: null};
function tbAsta(P) {
  const S = tbaState(P); TBA.S = S; const ros = tbRoster(), mx1 = Math.max(0, S.remB - Math.max(0, S.slotsLeft - 1));
  const head = '<div class="card"><div class="sohd"><b>Modalità asta</b><span>' + (ros - S.slotsLeft) + "/" + ros + " in rosa</span></div>" +
    '<div class="sotot tbtot tbabig"><div><small>Budget rimasto</small><b>' + S.remB + '</b></div><div><small>Slot liberi</small><b>' + S.slotsLeft + "</b></div><div><small>Max su 1 giocatore</small><b>" + mx1 + "</b></div></div>" +
    (S.short ? '<div class="small tbwarn">Budget insufficiente: servono almeno ' + S.sumNeed + " crediti (1 per slot).</div>" : "") +
    (S.over.length ? '<div class="small tbwarn">' + S.over.length + " giocatori fuori dagli slot della rosa: controlla «Rosa per ruolo Mantra».</div>" : "") +
    '<div class="tbdeps">' + TBD.map(([d, l]) => '<div class="tbdep"><i style="background:' + TBDC[d] + '"></i><span class="ell">' + l + "</span><b>" + S.need[d] + " liberi · " + S.Bd[d] + " cr</b></div>").join("") + "</div>" +
    '<div class="tbaroles">' + TBG.map((g, k) => (+TBS.slots[g[0]] || 0) ? '<div class="tbarl"><span class="ell">' + esc(g[1]) + "</span><b>" + S.cap[k] + " / " + (+TBS.slots[g[0]]) + "</b></div>" : "").join("") + "</div>" +
    '<div class="tbabtns"><button type="button" class="btn sobtn tbsec" onclick="tbaUndo()"' + (TBA.log.length ? "" : " disabled") + '>Annulla ultimo</button><button type="button" class="btn sobtn tbsec tbred" onclick="tbaReset()"' + (tbaN() ? "" : " disabled") + ">Azzera asta</button></div>" +
    '<div class="small tbhelp">Slot per ruolo: liberi / totali. Segna ogni giocatore assegnato: «Preso da me» con il prezzo pagato, «Preso da altri» se va a un altro. Resta salvato su questo telefono. Il budget di ogni reparto è la tua divisione meno quanto hai già speso lì.</div></div>';
  const srch = '<div class="card"><h3>Cerca e segna</h3><div class="xpq tbaq"><input id="tbaq" type="search" placeholder="Nome o squadra…" aria-label="Cerca giocatore" autocomplete="off" oninput="tbaQ(this.value)" value="' + esc(TBA.q) + '"></div><div id="tbares">' + tbaRes(P, S, TBA.q) + "</div></div>";
  const ord = {P: 0, D: 1, C: 2, A: 3}, mine = S.asg.concat(S.over).sort((a, b) => ord[a.d] - ord[b.d] || (a.g == null ? 99 : a.g) - (b.g == null ? 99 : b.g) || b.paid - a.paid);
  const myc = '<div class="card"><div class="sohd"><b>La mia rosa</b><span>' + S.spent + " cr spesi</span></div>" + (mine.length ? mine.map(a =>
    '<div class="tbmine"><div class="tbn"><div class="tbn1">' + (a.g == null ? '<span class="tbgl neg">fuori slot</span>' : fMantra(a.x.p).length > 1 ? '<span class="tbgl">' + esc(TBG[a.g][1]) + "</span>" : "") + fMantraBadge(a.x.p) + '<b class="ell">' + esc(a.x.p.n) + '</b></div><small class="ell">' + esc(fT(a.x.p.t)) + " · listino " + a.x.price + " · max " + a.x.max + '</small></div><b class="tbpaid">' + a.paid + ' cr</b><button type="button" class="tbx" aria-label="Annulla ' + esc(a.x.p.n) + '" onclick="tbaUndo(\'' + a.x.fid + '\')">✕</button></div>').join("") : '<div class="small tbhelp">Ancora nessuno: cerca un giocatore e tocca «Preso da me».</div>') + "</div>";
  const ot = TBA.log.slice().reverse().filter(f => TBA.ot[f] && S.byF.has(f)); Object.keys(TBA.ot).forEach(f => { if (!ot.includes(f) && S.byF.has(f)) ot.push(f); });
  const shown = TBA.allOt ? ot : ot.slice(0, 5);
  const otc = '<div class="card"><div class="sohd"><b>Presi da altri</b><span>' + ot.length + "</span></div>" + (ot.length ? shown.map(f => { const x = S.byF.get(f);
    return '<div class="tbmine"><div class="tbn"><div class="tbn1">' + fMantraBadge(x.p) + '<b class="ell">' + esc(x.p.n) + '</b></div><small class="ell">' + esc(fT(x.p.t)) + " · listino " + x.price + ' cr</small></div><span></span><button type="button" class="tbx" aria-label="Annulla ' + esc(x.p.n) + '" onclick="tbaUndo(\'' + f + '\')">✕</button></div>'; }).join("") +
    (ot.length > 5 ? '<button type="button" class="btn sobtn tbmore" onclick="TBA.allOt=!TBA.allOt;tbRe()">' + (TBA.allOt ? "Mostra solo gli ultimi 5" : "Mostra tutti (" + ot.length + ")") + "</button>" : "") : '<div class="small tbhelp">Nessuno. Spariscono da tutte le liste di questa pagina.</div>') + "</div>";
  return head + srch + '<div id="tbacomp"><div class="card"><div class="small">Calcolo della rosa consigliata…</div></div></div>' + myc + otc;
}
function tbaFill() { const el = document.getElementById("tbacomp"); if (!el || !TBP) return; if (!document.querySelector('.tpane.on[data-key="tb"][data-tab="asta"]')) return;
  const P = TBP, S = TBA.S || tbaState(P);
  const key = JSON.stringify([TBA.me, TBA.ot, TBS.budget, TBS.teams, TBS.strat, TBS.slots, TBS.pct, TBS.bon, FA.TB.meta.agg]);
  if (TBAC.key !== key) { const slots = {}; TBG.forEach((g, k) => slots[g[0]] = S.cap[k]);
    TBAC.res = S.slotsLeft && !S.short ? tbOptimize(P, {slots, Bd: S.Bd, ex: tbaTaken()}) : {picks: [], dept: {}, used: 0, chosen: new Set()}; TBAC.key = key; }
  el.innerHTML = tbaCompView(P, S, TBAC.res);
  const r = document.getElementById("tbares"); if (r) r.innerHTML = tbaRes(P, S, TBA.q); }
function tbaCompView(P, S, R) {
  const mine = S.asg.map(a => ({x: a.x, d: a.d})), all = mine.concat(R.picks.map(pk => ({x: pk.x, d: pk.d})));
  const xi = tbBestXI(all), [g0, st] = typeof fGS === "function" ? fGS() : [66, 4], goals = typeof fGoals === "function" ? fGoals(xi.t) : null;
  if (!S.slotsLeft) return '<div class="card"><div class="sohd"><b>Rosa completa</b><span>' + S.spent + " cr</span></div>" + '<div class="sotot tbtot"><div><small>Crediti rimasti</small><b>' + S.remB + "</b></div><div><small>Miglior 11 a giornata</small><b>" + tbN(xi.t, 1) + "</b></div><div><small>Gol (" + g0 + "/" + st + ")</small><b>" + (goals != null ? goals : "n.d.") + "</b></div></div></div>";
  if (S.short) return '<div class="card small tbwarn">Con ' + S.remB + " crediti non riesci a riempire " + S.slotsLeft + " slot: annulla un acquisto o correggi il prezzo.</div>";
  const errs = TBD.filter(([d]) => R.dept[d] && R.dept[d].err).map(([d, l]) => l + ": " + R.dept[d].err);
  const head = '<div class="card"><div class="sohd"><b>Rosa consigliata per completare</b><span>' + R.picks.length + "/" + S.slotsLeft + " slot</span></div>" +
    '<div class="sotot tbtot"><div><small>Crediti previsti</small><b>' + R.used + " / " + S.remB + "</b></div><div><small>Miglior 11 con i tuoi</small><b>" + tbN(xi.t, 1) + "</b></div><div><small>Gol (" + g0 + "/" + st + ")</small><b>" + (goals != null ? goals : "n.d.") + "</b></div></div>" +
    (errs.length ? '<div class="small tbwarn">' + errs.map(esc).join("<br>") + "</div>" : "") +
    '<div class="small tbhelp">Ricalcolata a ogni giocatore segnato: stessi criteri della rosa ottimale, solo con i giocatori ancora liberi, gli slot che ti mancano e i crediti che ti restano. «Max» = offerta massima consigliata adesso.</div></div>';
  const body = TBD.map(([d, l]) => { const ps = R.picks.filter(pk => pk.d === d); if (!ps.length) return ""; ps.sort((a, b) => a.g - b.g || b.x.price - a.x.price);
    return '<div class="card tbg"><h3>' + l + ' <span class="muted small">· ' + ps.length + " da prendere · " + ps.reduce((a, pk) => a + pk.x.price, 0) + " cr</span></h3>" + ps.map(pk => { const x = pk.x, mx = tbaMax(S, x);
      return '<div class="tbslot"><div class="tbr ws" role="button" tabindex="0" onclick="fPC(\'' + x.fid + '\',\'\')">' + tbWs(x.fid) + '<div class="tbn"><div class="tbn1">' + (fMantra(x.p).length > 1 ? '<span class="tbgl">' + esc(TBG[pk.g][1]) + "</span>" : "") + fMantraBadge(x.p) + '<b class="ell">' + esc(x.p.n) + '</b></div><small class="ell">' + esc(fT(x.p.t)) + " · FM attesa " + tbN(x.fma, 2) + " · Rischio " + x.risk + '</small></div><div class="tbv"><b>' + x.price + " cr</b><small>max " + (mx == null ? "n.d." : mx) + "</small></div></div>" +
        (pk.alt.length ? '<div class="small tbalt">Se va via: ' + pk.alt.map(y => esc(y.p.n) + " (" + y.price + " cr)").join(" · ") + "</div>" : "") + "</div>"; }).join("") + "</div>"; }).join("");
  return head + body; }

/* ================= BONUS DELLA LEGA ================= */
const TB_BON = [["g", "Gol", 0.5, 1, 6, 3, "Movimento: si applica ai gol attesi (rigori compresi)"], ["a", "Assist", 0.5, 0, 3, 1, "Si applica agli assist attesi (xA)"], ["rp", "Rigore parato", 0.5, 0, 6, 3, "Portieri: rigori parati attesi"], ["cs", "Porta inviolata", 0.5, 0, 3, 1, "Portieri: probabilità di non subire gol"]];
function tbBon() { return Object.assign({g: 3, a: 1, rp: 3, cs: 1}, TBS.bon || {}); }
function tbBonStd() { const b = tbBon(); return TB_BON.every(r => b[r[0]] === r[5]); }
function tbBonLabel() { const b = tbBon(); return tbBonStd() ? "Standard Mantra" : "Gol +" + tbF1(b.g) + " · Assist +" + tbF1(b.a) + " · Por " + tbF1(b.cs) + "/" + tbF1(b.rp); }
function tbBonSet(k, d) { const r = TB_BON.find(x => x[0] === k), b = tbBon(); b[k] = Math.max(r[3], Math.min(r[4], Math.round((b[k] + d * r[2]) * 2) / 2)); TBS.bon = b; tbSave(); tbRe(); }
function tbBonBody() { const b = tbBon(); return '<div class="tbsl">' + TB_BON.map(r => '<div class="tbslr"><span class="tbsln"><b>' + esc(r[1]) + " (std +" + tbF1(r[5]) + ")</b><small>" + esc(r[6]) + '</small></span><div class="sostepw"><button type="button" onclick="tbBonSet(\'' + r[0] + '\',-1)" aria-label="Meno ' + esc(r[1]) + '">−</button><input readonly value="+' + tbF1(b[r[0]]) + '" aria-label="' + esc(r[1]) + '"><button type="button" onclick="tbBonSet(\'' + r[0] + '\',1)" aria-label="Più ' + esc(r[1]) + '">+</button></div></div>').join("") +
  '</div><div class="small tbhelp">Cambiano la fantamedia attesa di tutti (stima: differenza dal bonus standard × gol, assist, rigori parati o porte inviolate attesi a partita), quindi valori, prezzi equi e rose. <b>Modificatore difesa: non incluso.</b> Dipende dai voti dei difensori schierati ogni giornata e il modello non lo stima in modo affidabile.</div>'; }
function tbBonOpen() { xsOpen("tbbon", "Bonus della lega", tbBonBody(), '<div class="bff"><button type="button" class="bfr" onclick="TBS.bon=null;tbSave();tbRe()">Standard</button><button type="button" class="bfd" onclick="xsClose(\'tbbon\')">Fatto</button></div>'); }

/* ---------- aggancio: cambio sezione e ridisegno ---------- */
function tbRe2() { if (xsIs("tbbon")) xsSet("tbbon", null, tbBonBody(), null); }
function tbLazy() { tbaFill(); tbMbSimKick(); }
if (typeof segGo === "function") { const _sg = segGo; segGo = function (key, id, ns) { _sg(key, id, ns); if (key === "tb") { TBS.tab = id; tbSave(); setTimeout(tbLazy, 20); } }; }
