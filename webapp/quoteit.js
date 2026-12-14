"use strict";
/* ===== Card «Quote» (bookmaker italiani, OddsPapi) nelle schede partita di Serie A e Premier League =====
   Dati: odds_it.js (window.ODDS_IT), solo partite non ancora iniziate. Mercato e linea si scelgono con i menu
   a tendina dell'app (dsel), che si aprono in un foglio dal basso (sheet.js). */
const QI = window.ODDS_IT || null;
const QI_LIDS = new Set([55, 47]);
const QI_MK = [["x", "1X2"], ["ou", "Gol: Over/Under"], ["gg", "Goal / No Goal"], ["cor", "Corner: Over/Under"]];
const QI_SEL = {};
const qiQ = v => v == null ? "—" : Number(v).toLocaleString("it-IT", {minimumFractionDigits: 2, maximumFractionDigits: 2});
const qiLn = l => String(l).replace(".", ",");
function qiAt(iso){ if(!iso) return ""; const d = new Date(iso); if(isNaN(d)) return "";
  return d.toLocaleDateString("it-IT", {timeZone:"Europe/Rome", day:"2-digit", month:"2-digit"}) + " " + d.toLocaleTimeString("it-IT", {timeZone:"Europe/Rome", hour:"2-digit", minute:"2-digit"}); }
function qiOrder(names){ const ord = (QI && QI.books) || []; return names.slice().sort((a,b)=> (a==="Sisal"?-1:b==="Sisal"?1:(ord.indexOf(a)+1||99)-(ord.indexOf(b)+1||99))); }

function qiRows(mid, d){
  const sel = QI_SEL[mid] || (QI_SEL[mid] = {mk:null, ln:{}});
  const avail = QI_MK.filter(([k]) => d[k] && Object.keys(d[k]).length);
  if(!avail.length) return "";
  if(!sel.mk || !avail.some(([k]) => k===sel.mk)) sel.mk = avail[0][0];
  const mk = sel.mk;
  const u = (typeof BD !== "undefined" && BD && BD.U) ? BD.U[mid] : null;
  const H = u ? tName(u.h) : "Casa", A = u ? tName(u.a) : "Ospite";
  let lines = [], ln = null, data = null, outs = [];
  if(mk === "x"){ data = d.x; outs = ["1 · " + H, "X", "2 · " + A]; }
  else if(mk === "gg"){ data = d.gg; outs = ["Goal", "No Goal"]; }
  else {
    lines = Object.keys(d[mk]).sort((a,b)=>parseFloat(a)-parseFloat(b));
    const def = mk === "ou" ? "2.5" : "9.5";
    ln = (sel.ln[mk] && lines.includes(sel.ln[mk])) ? sel.ln[mk] : (lines.includes(def) ? def : lines[Math.floor(lines.length/2)]);
    data = d[mk][ln]; outs = ["Over " + qiLn(ln), "Under " + qiLn(ln)];
  }
  const names = qiOrder(Object.keys(data || {}));
  const best = outs.map((_, i) => { const v = names.map(n => data[n][i]).filter(x => x != null); return v.length ? Math.max(...v) : null; });
  const bestBk = outs.map((_, i) => names.filter(n => data[n][i] != null && best[i] != null && data[n][i] >= best[i]));
  const mkLab = (QI_MK.find(([k]) => k===mk) || [])[1];
  const selMk = `<select aria-label="Mercato" onchange="qiSet('${mid}','mk',this.value)">${avail.map(([k,l]) => `<option value="${k}" ${k===mk?"selected":""}>${esc(l)}</option>`).join("")}</select>`;
  let ctl = `<div class="qisel${lines.length ? " two" : ""}">${typeof dsel==="function" ? dsel("Mercato", "ticket", mkLab, selMk, "") : selMk}`;
  if(lines.length){
    const selLn = `<select aria-label="Linea" onchange="qiSet('${mid}','ln',this.value)">${lines.map(l => `<option value="${l}" ${l===ln?"selected":""}>${qiLn(l)}</option>`).join("")}</select>`;
    ctl += typeof dsel==="function" ? dsel("Linea", "sort", qiLn(ln), selLn, "") : selLn;
  }
  ctl += `</div>`;
  const head = `<div class="qiout">${outs.map((o,i) => `<div class="qio"><span>${esc(o)}</span><b>${qiQ(best[i])}</b><small>${esc(bestBk[i].join(", ") || "—")}</small></div>`).join("")}</div>`;
  const rows = names.map(n => `<tr class="${n==="Sisal"?"sisal":""}"><td class="ell">${esc(n)}</td>${outs.map((_, i) => { const v = data[n][i]; return `<td class="${v!=null && best[i]!=null && v>=best[i] ? "best":""}">${qiQ(v)}</td>`; }).join("")}</tr>`).join("");
  const shortO = outs.map(o => mk==="x" ? o.split(" ")[0] : o);
  const table = `<table class="qit"><thead><tr><th>Bookmaker</th>${shortO.map(o => `<th>${esc(o)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>`;
  return ctl + `<div class="small qi서브">Migliore quota italiana per esito:</div>`.replace("qi서브","qicap") + head + table;
}

function qiCard(mid){
  const u = (typeof BD !== "undefined" && BD && BD.U) ? BD.U[mid] : null;
  const lid = u ? +u.lid : (typeof MLEAGUE !== "undefined" ? +MLEAGUE[mid] : null);
  if(!QI_LIDS.has(lid)) return "";
  if(!u) return "";   // partita già giocata o senza pronostico: niente card
  const d = QI && QI.M ? QI.M[mid] : null;
  let body;
  if(d) body = qiRows(mid, d);
  if(!d || !body){
    const hrs = u.t ? (new Date(u.t) - Date.now())/36e5 : null;
    const win = QI && QI.win ? (lid===55 ? QI.win.sa : QI.win.pl) : (lid===55 ? 24 : 66);
    const note = hrs != null && hrs > win
      ? `Quote dei bookmaker italiani non ancora disponibili: vengono lette ${lid===55 ? "nelle 24 ore" : "nei 2-3 giorni"} prima della partita.`
      : `Quote dei bookmaker italiani non ancora disponibili per questa partita.`;
    body = `<div class="small qiempty">${esc(note)}</div>`;
  }
  const foot = d ? `<div class="small qisrc">Fonte: OddsPapi · bookmaker italiani${d.at ? " · aggiornate " + esc(qiAt(d.at)) + " (ora di Roma)" : ""}. Sisal in cima; in verde la quota migliore. Solo a scopo informativo.</div>` : "";
  return `<div class="card qicard" id="qicard" data-mid="${esc(mid)}"><h3>Quote <span class="muted">bookmaker italiani</span></h3>${body}${foot}</div>`;
}
function qiSet(mid, what, v){
  const sel = QI_SEL[mid] || (QI_SEL[mid] = {mk:null, ln:{}});
  if(what === "mk") sel.mk = v; else sel.ln[sel.mk] = v;
  const c = document.getElementById("qicard");
  if(c) c.outerHTML = qiCard(mid);
}
window.qiSet = qiSet;
function qiInject(){
  const h = (location.hash || "").replace(/^#\/?/, "").split("/");
  if(h[0] !== "m" || !h[1]) return;
  const app = document.getElementById("app"); if(!app || document.getElementById("qicard")) return;
  const html = qiCard(String(h[1])); if(!html) return;
  const anchor = app.querySelector(".sbcard");
  if(anchor) anchor.insertAdjacentHTML("afterend", html); else app.insertAdjacentHTML("beforeend", html);
}
(function(){
  if(typeof _route === "function" && !_route.__qi){ const orig = _route; const w = function(){ const r = orig.apply(this, arguments); try{ qiInject(); }catch(e){} return r; }; w.__qi = 1; _route = w; }
  try{ qiInject(); }catch(e){}
})();
