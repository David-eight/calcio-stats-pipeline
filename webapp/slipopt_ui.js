"use strict";
/* ===== Ottimizza schedina (#/ottimizza, sezione Scommesse) =====
   Dati: slipopt.js (window.SLIPOPT), preparato dalla pipeline: probabilità del modello per le partite in programma
   di tutte le competizioni + migliori quote dei bookmaker italiani (Serie A e Premier League).
   Cerca la combinazione di N partite (un esito per partita) con la probabilità congiunta più alta
   la cui quota totale è almeno il moltiplicatore scelto. */
const SO = window.SLIPOPT || null;
const SO_MK = [["x", "1X2"], ["dc", "Doppia chance"], ["ou", "Gol Over/Under"], ["gg", "Goal / No Goal"], ["cor", "Corner Over/Under"]];
const SO_OUT = {
  x: [["1", "1"], ["X", "X"], ["2", "2"]],
  dc: [["1X", "1X"], ["12", "12"], ["X2", "X2"]],
  ou: [["o1.5", "Over 1,5"], ["u1.5", "Under 1,5"], ["o2.5", "Over 2,5"], ["u2.5", "Under 2,5"], ["o3.5", "Over 3,5"], ["u3.5", "Under 3,5"]],
  gg: [["gg", "Goal"], ["ng", "No Goal"]],
  cor: [["co8.5", "Corner Over 8,5"], ["cu8.5", "Corner Under 8,5"], ["co9.5", "Corner Over 9,5"], ["cu9.5", "Corner Under 9,5"], ["co10.5", "Corner Over 10,5"], ["cu10.5", "Corner Under 10,5"]],
};
const SOS = {lid: "55", src: "model", n: 4, target: 5, mk: {x: true, dc: true, ou: true, gg: true, cor: false}, margin: 0, res: null, msg: ""};
try { const s = JSON.parse(localStorage.getItem("cs_slipopt") || "null"); if (s) { Object.assign(SOS, s, {res: null, msg: ""}); SOS.mk = Object.assign({x: true, dc: true, ou: true, gg: true, cor: false}, s.mk || {}); } } catch (e) {}
function soSave() { try { const {res, msg, ...s} = SOS; localStorage.setItem("cs_slipopt", JSON.stringify(s)); } catch (e) {} }
const soQ = x => x == null ? "—" : Number(x).toLocaleString("it-IT", {minimumFractionDigits: 2, maximumFractionDigits: 2});
const soP = p => p == null ? "n.d." : (p * 100).toLocaleString("it-IT", {maximumFractionDigits: p < 0.1 ? 1 : 0}) + "%";
function soWhen(iso) { const d = new Date(iso); return d.toLocaleDateString("it-IT", {timeZone: "Europe/Rome", weekday: "short", day: "2-digit", month: "2-digit"}) + " " + d.toLocaleTimeString("it-IT", {timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit"}); }
function soLeague(lid) { return SO && SO.L[String(lid)] || null; }
function soUpcoming(lid) { const L = soLeague(lid); const now = Date.now(); return L ? L.m.filter(m => new Date(m.t) > now) : []; }
function soRealCount(lid) { return soUpcoming(lid).filter(m => m.o && Object.keys(m.o).length).length; }
function soHasCorner(lid) { return soUpcoming(lid).some(m => m.p && m.p["co9.5"] != null); }

function soLeagueOpts() {
  const groups = typeof bGroups === "function" ? bGroups() : [];
  const used = new Set(); let h = "";
  groups.forEach(([g, ids]) => { const xs = ids.filter(i => soLeague(i)); xs.forEach(i => used.add(+i));
    if (xs.length) h += "<optgroup label=\"" + esc(g) + "\">" + xs.map(i => "<option value=\"" + i + "\" " + (String(SOS.lid) === String(i) ? "selected" : "") + ">" + esc(soLeague(i).n) + " · " + soUpcoming(i).length + " partite</option>").join("") + "</optgroup>"; });
  const rest = (SO ? SO.ord : []).filter(i => !used.has(+i));
  if (rest.length) h += rest.map(i => "<option value=\"" + i + "\" " + (String(SOS.lid) === String(i) ? "selected" : "") + ">" + esc(soLeague(i).n) + "</option>").join("");
  return h;
}

/* candidati di una partita: [{k, lab, mk, p, q, bk}] */
function soCands(m, src, mk, margin) {
  const out = [];
  for (const [g] of SO_MK) {
    if (!mk[g]) continue;
    for (const [k, lab] of SO_OUT[g]) {
      const p = m.p[k]; if (!(p > 0.01)) continue;
      if (src === "real") { const o = m.o && m.o[k]; if (!o || !(o[0] > 1)) continue; out.push({k, lab, mk: g, p, q: o[0], bk: o[1]}); }
      else out.push({k, lab, mk: g, p, q: 1 / (p * (1 + margin)), bk: null});
    }
  }
  /* dominati: un altro esito della stessa partita con probabilità e quota entrambe non inferiori */
  return out.filter(c => !out.some(d => d !== c && d.p >= c.p && d.q >= c.q && (d.p > c.p || d.q > c.q)));
}

function soOptimize(lid, src, n, target, mk, margin, nAlt) {
  const ms = soUpcoming(lid).map(m => ({m, c: soCands(m, src, mk, margin)})).filter(x => x.c.length);
  if (ms.length < n) return {err: "In questo campionato ci sono solo " + ms.length + " partite utilizzabili" + (src === "real" ? " con quote dei bookmaker italiani" : "") + "."};
  const B = 400, T = Math.log(target);
  let states = new Map(); states.set("0", {k: 0, lp: 0, lq: 0, picks: []});
  for (const it of ms) {
    const next = new Map(states);
    const put = s => { const key = s.k + ":" + Math.round(s.lq * B); const prev = next.get(key); if (!prev || s.lp > prev.lp + 1e-12) next.set(key, s); };
    for (const s of states.values()) {
      if (s.k >= n) continue;
      for (const c of it.c) put({k: s.k + 1, lp: s.lp + Math.log(c.p), lq: s.lq + Math.log(c.q), picks: s.picks.concat([{m: it.m, c}])});
    }
    states = next;
  }
  const ok = [...states.values()].filter(s => s.k === n && s.lq >= T - 1e-9);
  if (!ok.length) {
    const best = [...states.values()].filter(s => s.k === n).sort((a, b) => b.lq - a.lq)[0];
    return {err: "Nessuna combinazione di " + n + " partite raggiunge la quota " + soQ(target) + (best ? " (la più alta possibile è " + soQ(Math.exp(best.lq)) + ")" : "") + ". Prova più partite o un moltiplicatore più basso."};
  }
  ok.sort((a, b) => b.lp - a.lp || a.lq - b.lq);
  const slips = [], seen = [];
  for (const s of ok) {
    const ids = new Set(s.picks.map(x => x.m.id + ":" + x.c.k));
    if (seen.some(prev => [...ids].filter(x => prev.has(x)).length > n - 2 && n > 1)) continue;   // alternative diverse per almeno 2 scelte
    seen.push(ids); slips.push(s);
    if (slips.length >= 1 + (nAlt || 0)) break;
  }
  return {slips: slips.map(s => ({picks: s.picks, p: Math.exp(s.lp), q: Math.exp(s.lq)})), pool: ms.length};
}

function soSet(f, v) {
  if (f === "lid") { SOS.lid = String(v); if (SOS.src === "real" && !soRealCount(SOS.lid)) SOS.src = "model"; }
  if (f === "src") { if (v === "real" && !soRealCount(SOS.lid)) return; SOS.src = v; }
  SOS.res = null; SOS.msg = ""; soSave(); viewOttimizza();
}
function soStep(d) { SOS.n = Math.max(1, Math.min(10, (+SOS.n || 1) + d)); SOS.res = null; SOS.msg = ""; soSave(); viewOttimizza(); }
function soNum(f, v) { const x = parseFloat(String(v).replace(",", ".")); if (f === "n") SOS.n = Math.max(1, Math.min(10, Math.round(x) || 1)); if (f === "target") SOS.target = x > 1 ? Math.round(x * 100) / 100 : 2; SOS.res = null; SOS.msg = ""; soSave(); }
function soGo() {
  const r = soOptimize(SOS.lid, SOS.src, +SOS.n, +SOS.target, SOS.mk, SOS.src === "model" ? SOS.margin : 0, 2);
  SOS.res = r.slips || null; SOS.msg = r.err || ""; SOS.pool = r.pool; viewOttimizza();
  const el = document.getElementById("sores"); if (el) el.scrollIntoView({behavior: "smooth", block: "start"});
}
function soMkOpen() {
  const hasCor = soHasCorner(SOS.lid);
  const body = SO_MK.map(([k, l]) => { const dis = k === "cor" && !hasCor; return "<label class=\"msrow\"><input type=\"checkbox\" " + (SOS.mk[k] && !dis ? "checked" : "") + " " + (dis ? "disabled" : "") + " onchange=\"soMkTog('" + k + "',this.checked)\"><span>" + esc(l) + (dis ? " <small class=\"muted\">· modello corner non disponibile</small>" : "") + "</span></label>"; }).join("");
  xsOpen("somk", "Mercati", "<div class=\"mslist\">" + body + "</div><div class=\"small\" style=\"padding:6px 4px\">Scegli uno o più mercati. Un esito per partita.</div>", "<div class=\"bff\"><button type=\"button\" class=\"bfd\" onclick=\"xsClose('somk')\">Fatto</button></div>");
}
function soMkTog(k, on) { SOS.mk[k] = !!on; SOS.res = null; SOS.msg = ""; soSave(); const b = document.getElementById("somkv"); if (b) b.textContent = soMkLabel(); }
function soMkLabel() { const on = SO_MK.filter(([k]) => SOS.mk[k] && (k !== "cor" || soHasCorner(SOS.lid))); return on.length === SO_MK.length ? "Tutti i mercati" : on.length ? on.map(x => x[1]).join(", ") : "Nessun mercato"; }

function soSlipHtml(s, i, src) {
  const rows = s.picks.map(({m, c}) => {
    const val = c.p * c.q > 1;
    return "<div class=\"sopr\"><div class=\"sopn\"><b>" + esc(c.lab) + "</b><span>" + esc(m.h) + " – " + esc(m.a) + "</span><small>" + esc(soWhen(m.t)) + (c.bk ? " · " + esc(c.bk) : "") + "</small></div>" +
      "<div class=\"sopv\"><small>Prob.</small><b>" + soP(c.p) + "</b></div>" +
      "<div class=\"sopq\"><small>" + (src === "real" ? "Quota" : "Equa") + "</small><b>" + soQ(c.q) + "</b>" + (src === "real" && val ? "<i class=\"soval\">valore</i>" : "") + "</div></div>";
  }).join("");
  const ev = s.p * s.q - 1;
  return "<div class=\"card soslip\"><div class=\"sohd\"><b>" + (i === 0 ? "Schedina suggerita" : "Alternativa " + i) + "</b><span>" + s.picks.length + " partite</span></div>" + rows +
    "<div class=\"sotot\"><div><small>Quota totale</small><b>" + soQ(s.q) + "</b></div><div><small>Probabilità complessiva</small><b>" + soP(s.p) + "</b></div><div><small>" + (src === "real" ? "Valore atteso" : "Quota equa") + "</small><b class=\"" + (src === "real" ? (ev > 0 ? "pos" : "neg") : "") + "\">" + (src === "real" ? (ev > 0 ? "+" : "") + (ev * 100).toLocaleString("it-IT", {maximumFractionDigits: 1}) + "%" : soQ(1 / s.p)) + "</b></div></div></div>";
}

function viewOttimizza() {
  subnav("scommesse");
  const app = document.getElementById("app");
  if (!SO) { app.innerHTML = "<div class=\"card\">Dati per Ottimizza schedina non disponibili.</div>"; return; }
  if (!soLeague(SOS.lid)) SOS.lid = SO.ord[0];
  const L = soLeague(SOS.lid), up = soUpcoming(SOS.lid), nr = soRealCount(SOS.lid);
  const realOk = !!L.real && nr > 0;
  if (SOS.src === "real" && !realOk) SOS.src = "model";
  const srcNote = !L.real ? "Quote reali: disponibili solo per Serie A e Premier League (bookmaker italiani)."
    : !nr ? "Quote reali: nessuna partita di " + esc(L.n) + " ha ancora quote dei bookmaker italiani (vengono lette nei giorni prima della partita)."
    : "Quote reali: " + nr + " partite di " + esc(L.n) + " con quote dei bookmaker italiani.";
  const res = SOS.res ? SOS.res.map((s, i) => soSlipHtml(s, i, SOS.src)).join("") : SOS.msg ? "<div class=\"card\"><div class=\"small\">" + esc(SOS.msg) + "</div></div>" : "";
  const cal = SO.cal && SO.cal.model && SO.cal.model.top5 && SO.cal.model.top5.x;
  app.innerHTML = "<h2>Ottimizza schedina</h2>" +
    "<div class=\"card soform\">" +
      "<div class=\"sogrid\">" + dsel("Campionato", "trophy", L.n, "<select aria-label=\"Campionato\" onchange=\"soSet('lid',this.value)\">" + soLeagueOpts() + "</select>", "full") +
      dsel("Quote", "ticket", SOS.src === "real" ? "Quote reali" : "Probabilità modello", "<select aria-label=\"Fonte delle quote\" onchange=\"soSet('src',this.value)\"><option value=\"model\" " + (SOS.src === "model" ? "selected" : "") + ">Probabilità modello</option><option value=\"real\" " + (SOS.src === "real" ? "selected" : "") + " " + (realOk ? "" : "disabled") + ">Quote reali" + (realOk ? "" : " (non disponibili)") + "</option></select>", "full") + "</div>" +
      "<div class=\"small sonote\">" + srcNote + "</div>" +
      "<div class=\"sogrid two\">" +
        "<div class=\"sostep\"><span class=\"seccap\">N. partite</span><div class=\"sostepw\"><button type=\"button\" onclick=\"soStep(-1)\" aria-label=\"Meno partite\">−</button><input id=\"son\" inputmode=\"numeric\" value=\"" + SOS.n + "\" onchange=\"soNum('n',this.value);viewOttimizza()\" aria-label=\"Numero di partite\"><button type=\"button\" onclick=\"soStep(1)\" aria-label=\"Più partite\">+</button></div></div>" +
        "<label class=\"sotarget\"><span class=\"seccap\">Moltiplicatore</span><input id=\"sot\" inputmode=\"decimal\" value=\"" + String(SOS.target).replace(".", ",") + "\" onchange=\"soNum('target',this.value)\" aria-label=\"Moltiplicatore obiettivo\"></label>" +
      "</div>" +
      "<div class=\"dsel full somkd\" role=\"button\" tabindex=\"0\" onclick=\"soMkOpen()\">" + ico("sliders", "dsi") + "<div class=\"secw\"><span class=\"seccap\">Mercati</span><b class=\"secv\" id=\"somkv\">" + esc(soMkLabel()) + "</b></div><span class=\"secchev\">▾</span></div>" +
      (SOS.src === "model" ? "<label class=\"somargin\"><input type=\"checkbox\" " + (SOS.margin ? "checked" : "") + " onchange=\"SOS.margin=this.checked?0.05:0;SOS.res=null;soSave()\"> Quote eque del modello (1/probabilità) con margine del 5%</label>" : "<div class=\"small sonote\">Si usa la migliore quota italiana di ogni esito; gli esiti si scelgono per probabilità del modello. «Valore» = probabilità × quota > 1.</div>") +
      "<button type=\"button\" class=\"btn sobtn\" onclick=\"soGo()\">Cerca la schedina</button>" +
      "<div class=\"small sonote\">" + up.length + " partite in programma in " + esc(L.n) + ". Cerca la combinazione con la probabilità più alta che raggiunge il moltiplicatore.</div>" +
    "</div>" +
    "<div id=\"sores\">" + res + "</div>" +
    "<div class=\"card sodisc\"><div class=\"small\">Stima statistica del modello" + (cal ? " (backtest Top 5: log-loss 1X2 " + String(cal.ll).replace(".", ",") + " contro " + String(cal.ll0).replace(".", ",") + " delle frequenze)" : "") + ", non un consiglio di gioco. Solo per curiosità e ricerca. 18+ · Gioca responsabilmente.</div></div>";
}
window.viewOttimizza = viewOttimizza;
