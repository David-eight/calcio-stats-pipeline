"use strict";
/* ===== Costruisci rosa · La mia lista (NB-27) =====
   Stato in localStorage «tb_lista»: {fid: {pr: 1|2|3|4, note, t}}. Prezzo equo e max si ricalcolano da tbPrep() (budget, reparti, modulo, bonus).
   Stella ★ su tutte le righe giocatore della pagina (tbW). Export PDF con pdfkit_app.js. */
const TBW = {L: {}, cur: null};
try { const s = JSON.parse(localStorage.getItem("tb_lista") || "null"); if (s && typeof s === "object") TBW.L = s; } catch (e) {}
const TBW_PR = [[1, "1ª scelta", "Il giocatore che vuoi davvero"], [2, "2ª scelta", "Se il primo va via"], [3, "3ª scelta", "Alternativa di riserva"], [4, "Scommessa", "Pochi crediti, potenziale alto"]];
const TBW_CR = {p: "P", d: "D", c: "C", a: "A"};
function tbwSave() { try { localStorage.setItem("tb_lista", JSON.stringify(TBW.L)); } catch (e) {} }
function tbwOn(fid) { return !!TBW.L[fid]; }
function tbW(fid) { const on = tbwOn(fid); return '<button type="button" class="tbstarb' + (on ? " on" : "") + '" data-f="' + esc(fid) + '" aria-pressed="' + on + '" aria-label="' + (on ? "Togli dalla mia lista" : "Aggiungi alla mia lista") + '" onclick="event.stopPropagation();tbwTog(\'' + esc(fid) + '\')">' + (on ? "★" : "☆") + "</button>"; }
function tbwTog(fid) { if (TBW.L[fid]) delete TBW.L[fid]; else TBW.L[fid] = {pr: 2, note: "", t: Date.now()}; tbwSave();
  const on = tbwOn(fid); document.querySelectorAll('.tbstarb[data-f="' + fid + '"]').forEach(b => { b.classList.toggle("on", on); b.textContent = on ? "★" : "☆"; b.setAttribute("aria-pressed", on); b.setAttribute("aria-label", on ? "Togli dalla mia lista" : "Aggiungi alla mia lista"); });
  const n = document.getElementById("tbwcount"); if (n) n.textContent = Object.keys(TBW.L).length;
  if (document.querySelector('.tpane.on[data-key="tb"][data-tab="lista"]')) tbRe(); else tbwPaneRefresh(); }
function tbwPaneRefresh() { const el = document.querySelector('.tpane[data-key="tb"][data-tab="lista"]'); if (el && TBP) el.innerHTML = tbwView(TBP); }
function tbwData(P) { const by = new Map(P.L.map(x => [x.fid, x])); return Object.keys(TBW.L).map(f => by.get(f)).filter(Boolean); }
function tbwBd(P, d) { return Math.floor(P.B * (TBS.pct[d] || 0) / 100); }
function tbwTot(P, xs) { const o = {fair: 0, max: 0, dep: {}, cov: TBG.map(() => 0)}; TBD.forEach(([d]) => o.dep[d] = {fair: 0, max: 0, n: 0});
  xs.forEach(x => { const f = Math.round(x.fair); o.fair += f; o.max += x.max; o.dep[x.dept].fair += f; o.dep[x.dept].max += x.max; o.dep[x.dept].n++; o.cov[x.g]++; }); return o; }
function tbwPrLab(pr) { return (TBW_PR.find(p => p[0] === pr) || TBW_PR[1])[1]; }
function tbwView(P) {
  const xs = tbwData(P), B = P.B, T = tbwTot(P, xs), tk = typeof tbaTaken === "function" ? tbaTaken() : new Set();
  const over = T.fair > B, overD = TBD.filter(([d]) => T.dep[d].fair > tbwBd(P, d));
  const head = '<div class="card"><div class="sohd"><b>La mia lista</b><span><b id="tbwcount">' + xs.length + "</b> giocatori</span></div>" +
    '<div class="sotot tbtot"><div><small>Prezzo equo totale</small><b class="' + (over ? "neg" : "") + '">' + T.fair + " / " + B + "</b></div><div><small>Max totale</small><b>" + T.max + "</b></div><div><small>Restano</small><b>" + (B - T.fair) + " cr</b></div></div>" +
    (over ? '<div class="small tbwarn">Sopra il budget di ' + (T.fair - B) + " crediti (prezzi equi): normale se tieni alternative, ma scegli le priorità.</div>" : "") +
    '<div class="tbdeps">' + TBD.map(([d, l]) => { const bd = tbwBd(P, d), o = T.dep[d]; return '<div class="tbdep"><i style="background:' + TBDC[d] + '"></i><span class="ell">' + l + " · " + o.n + '</span><b class="' + (o.fair > bd ? "neg" : "") + '">' + o.fair + " / " + bd + " cr</b></div>"; }).join("") + "</div>" +
    (overD.length && !over ? '<div class="small tbwarn">Sopra il budget di reparto: ' + overD.map(([, l]) => l).join(", ") + ".</div>" : "") +
    '<div class="small tbhelp tbat">Ruoli coperti dalla lista / rosa per ruolo:</div><div class="tbaroles">' + TBG.map((g, k) => (+TBS.slots[g[0]] || 0) || T.cov[k] ? '<div class="tbarl"><span class="ell">' + esc(g[1]) + '</span><b class="' + (T.cov[k] < (+TBS.slots[g[0]] || 0) ? "" : "pos") + '">' + T.cov[k] + " / " + (+TBS.slots[g[0]] || 0) + "</b></div>" : "").join("") + "</div>" +
    '<button type="button" class="btn sobtn tbsec tbpdf" onclick="tbwPdf()"' + (xs.length ? "" : " disabled") + ">Esporta PDF · guida asta</button>" +
    '<div class="small tbhelp" id="tbwmsg">Aggiungi giocatori con la stella ☆ nelle liste (Valore, Fasce, Moneyball, asta). Tocca un giocatore qui per priorità e nota. Prezzo equo e max seguono budget, reparti, modulo e bonus attuali.</div></div>';
  if (!xs.length) return head;
  const body = TBD.map(([d, l]) => { const ds = xs.filter(x => x.dept === d); if (!ds.length) return "";
    const gs = TBG.map((g, k) => [g, k]).filter(([, k]) => ds.some(x => x.g === k));
    return '<div class="card tbg"><h3>' + l + ' <span class="muted small">· equo ' + T.dep[d].fair + " / " + tbwBd(P, d) + " cr</span></h3>" + gs.map(([g, k]) => '<div class="tbwg">' + esc(g[1]) + "</div>" +
      ds.filter(x => x.g === k).sort((a, b) => (TBW.L[a.fid].pr - TBW.L[b.fid].pr) || b.fair - a.fair).map(x => tbwRow(x, tk)).join("")).join("") + "</div>"; }).join("");
  return head + body; }
function tbwRow(x, tk) { const w = TBW.L[x.fid] || {}, p = x.p;
  return '<div class="tbr ws" role="button" tabindex="0" onclick="tbwEdit(\'' + x.fid + '\')">' + tbW(x.fid) + '<div class="tbn"><div class="tbn1">' + fMantraBadge(p) + '<b class="ell">' + esc(p.n) + "</b></div>" +
    '<small class="ell">' + esc(fT(p.t)) + " · FVM " + tbN(x.fvm || 0) + " (" + x.price + " cr)</small>" +
    '<small class="ell">Ruolo ' + (TBW_CR[p.r] || "?") + " · Rischio " + x.risk + "</small>" +
    '<small class="ell">' + tbLabel(x) + (tk.has(x.fid) ? ' <i class="tbl sop">già preso</i>' : "") + "</small>" +
    '<small class="ell tbwp"><b>' + esc(tbwPrLab(w.pr)) + "</b>" + (w.note ? " · " + esc(w.note) : "") + "</small></div>" +
    '<div class="tbv"><b>equo ' + Math.round(x.fair) + " cr</b><small>max " + x.max + " cr</small></div></div>"; }
function tbwEdit(fid) { TBW.cur = fid; const p = FA.PJ[fid]; xsOpen("tbwpr", p ? p.n : "Giocatore", tbwEditBody(), '<div class="bff"><button type="button" class="bfr tbred" onclick="tbwDel()">Togli dalla lista</button><button type="button" class="bfd" onclick="tbwOk()">Salva</button></div>'); }
function tbwEditBody() { const w = TBW.L[TBW.cur] || {pr: 2, note: ""};
  return '<div class="small tbhelp tbmodh">Priorità all’asta</div><div class="xpres">' + TBW_PR.map(([v, l, d]) => '<button type="button" class="ssr xpr' + (w.pr === v ? " on" : "") + '" onclick="tbwPr(' + v + ')"><span class="xpl"><b>' + esc(l) + "</b><small>" + esc(d) + '</small></span><span class="tbck">' + (w.pr === v ? "✓" : "") + "</span></button>").join("") +
    '</div><div class="xpq tbwnote"><input id="tbwn" type="text" maxlength="60" placeholder="Nota breve (facoltativa)" aria-label="Nota" value="' + esc(w.note || "") + '"></div>'; }
function tbwPr(v) { const w = TBW.L[TBW.cur]; if (!w) return; const n = document.getElementById("tbwn"); if (n) w.note = n.value.slice(0, 60); w.pr = v; tbwSave(); xsSet("tbwpr", null, tbwEditBody(), null); }
function tbwOk() { const w = TBW.L[TBW.cur], n = document.getElementById("tbwn"); if (w && n) w.note = n.value.trim().slice(0, 60); tbwSave(); xsClose("tbwpr", () => tbRe()); }
function tbwDel() { delete TBW.L[TBW.cur]; tbwSave(); xsClose("tbwpr", () => tbRe()); }
// PDF: guida asta A4 (testo scuro su bianco)
function tbwPdfBuild(P) {
  const xs = tbwData(P), T = tbwTot(P, xs), B = P.B, now = new Date(), pad = v => String(v).padStart(2, "0");
  const ds = pad(now.getDate()) + "/" + pad(now.getMonth() + 1) + "/" + now.getFullYear() + " " + pad(now.getHours()) + ":" + pad(now.getMinutes());
  const R = PDFK.create({title: "Guida asta · La mia lista", sub: "Calcio Stats · Fantacalcio Mantra · creata il " + ds + " · dati del " + (FA.TB.meta.agg || "")});
  const strat = TBS.strat === "equi" ? "Equilibrata" : "Stelle + low cost";
  R.kv([["Budget", B + " crediti"], ["Partecipanti", TBS.teams + ""], ["Strategia", strat], ["Modulo", tbModLabel()], ["Rosa", tbRoster() + " giocatori · " + (+TBS.slots.por || 0) + " portieri"], ["Bonus", typeof tbBonLabel === "function" ? tbBonLabel() : "Standard"]]);
  R.kv(TBD.map(([d, l]) => [l, (TBS.pct[d] || 0) + "% · " + tbwBd(P, d) + " cr"]), 4);
  const cols = [{h: "Giocatore", w: 40}, {h: "Squadra", w: 26}, {h: "Ruoli", w: 20}, {h: "Priorità", w: 20}, {h: "FVM", w: 13, a: "r"}, {h: "Listino", w: 15, a: "r"}, {h: "Equo", w: 14, a: "r"}, {h: "Max", w: 13, a: "r"}, {h: "Rischio", w: 15, a: "r"}];
  TBD.forEach(([d, l]) => { const dx = xs.filter(x => x.dept === d).sort((a, b) => a.g - b.g || TBW.L[a.fid].pr - TBW.L[b.fid].pr || b.fair - a.fair); if (!dx.length) return;
    R.h2(l, "budget " + tbwBd(P, d) + " cr · equo in lista " + T.dep[d].fair + " cr · max " + T.dep[d].max + " cr");
    R.table(cols, dx.map(x => [x.p.n, fT(x.p.t), fMantra(x.p).map(r => (typeof MR !== "undefined" && MR[r]) || r.toUpperCase()).join("/") || TBW_CR[x.p.r], tbwPrLab(TBW.L[x.fid].pr), tbN(x.fvm || 0), x.price + " cr", Math.round(x.fair) + " cr", x.max + " cr", x.risk + ""])); });
  R.h2("Totali");
  R.table([{h: "Reparto", w: 40}, {h: "Giocatori", w: 22, a: "r"}, {h: "Budget reparto", w: 32, a: "r"}, {h: "Equo in lista", w: 32, a: "r"}, {h: "Max in lista", w: 32, a: "r"}],
    TBD.map(([d, l]) => [l, T.dep[d].n + "", tbwBd(P, d) + " cr", T.dep[d].fair + " cr", T.dep[d].max + " cr"]).concat([["Totale", xs.length + "", B + " cr", T.fair + " cr", T.max + " cr"]]), {bold: i => i === TBD.length});
  if (T.fair > B) R.para("Attenzione: la somma dei prezzi equi supera il budget di " + (T.fair - B) + " crediti.", {bold: true, color: [170, 30, 30]});
  R.para("Ruoli coperti (lista / rosa): " + TBG.filter((g, k) => (+TBS.slots[g[0]] || 0) || T.cov[TBG.indexOf(g)]).map(g => g[1] + " " + T.cov[TBG.indexOf(g)] + "/" + (+TBS.slots[g[0]] || 0)).join(" · "));
  const notes = xs.filter(x => TBW.L[x.fid].note); if (notes.length) { R.h2("Note"); notes.forEach(x => R.para(x.p.n + ": " + TBW.L[x.fid].note)); }
  R.space(2); R.para("FVM = fantavalore di mercato Mantra di Fantacalcio.it (base 1000). Listino = FVM riportato al tuo budget. Equo = prezzo stimato dal modello (punti sopra il rimpiazzo del ruolo, 60% modello e 40% mercato). Max = offerta massima consigliata con la strategia scelta. Rischio 0-100: titolarità, minuti, infortuni, poche partite.", {size: 7.5, color: [90, 98, 110]});
  R.finish("Calcio Stats · guida asta · uso personale"); return R; }
async function tbwPdf() { const m = document.getElementById("tbwmsg"); const say = t => { const e = document.getElementById("tbwmsg"); if (e) e.textContent = t; };
  try { say("Preparo il PDF…"); await PDFK.load(); const R = tbwPdfBuild(TBP || tbPrep()); const d = new Date(); const name = "lista-asta-" + d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0") + ".pdf";
    say(await PDFK.save(R, name)); } catch (e) { say("PDF non riuscito: " + (e && e.message ? e.message : e)); } }
