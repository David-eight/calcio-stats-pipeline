"use strict";
const C = window.CORNERS || {matches:[], model:{}, half:{}};
const TZ = {timeZone:"Europe/Rome"};
const $ = s => document.querySelector(s);
const esc = s => String(s??"").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
const pc = p => p==null?"n.d.":(p*100).toLocaleString("it-IT",{maximumFractionDigits:p<0.1?1:0})+"%";
const q2 = x => x==null?"n.d.":Number(x).toLocaleString("it-IT",{minimumFractionDigits:2,maximumFractionDigits:2});
const n1 = x => x==null?"n.d.":Number(x).toLocaleString("it-IT",{maximumFractionDigits:1});
const evTxt = e => { if(e==null) return "n.d."; if(Math.abs(e)<0.005) return "0%"; return (e>=0?"+":"−")+((Math.abs(e)*100).toLocaleString("it-IT",{maximumFractionDigits:0}))+"%"; };
const crest = (t,s) => {
  const col = (t&&t.col)||"#5b8fd0";
  const ini = ((t&& (t.sn||t.n))||"?").slice(0,2).toUpperCase();
  return `<span class="crest" style="background:${esc(col)}">${esc(ini)}</span>`;
};
function aggRome(s){
  if(!s) return "n.d.";
  const iso = /T/.test(s) && /Z$|[+-]\d\d:\d\d$/.test(s);
  const d = new Date(iso?s:s.replace(" ","T")+"Z");
  if(isNaN(d)) return s;
  return d.toLocaleString("it-IT",{...TZ,day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})+" (ora di Roma)";
}
function when(iso){
  const d = new Date(iso);
  return {
    day: d.toLocaleDateString("it-IT",{...TZ,weekday:"long",day:"numeric",month:"long"}),
    dk: d.toLocaleDateString("sv-SE",TZ),
    hm: d.toLocaleTimeString("it-IT",{...TZ,hour:"2-digit",minute:"2-digit"}),
    short: d.toLocaleDateString("it-IT",{...TZ,weekday:"short",day:"2-digit",month:"2-digit"})
  };
}
function nWithRealOdds(){
  return (C.matches||[]).filter(m => (m.lines||[]).some(L => L.odd_over>1 || L.odd_under>1)).length;
}
function oddsStatus(){
  const o=C.odds||{};
  const n=nWithRealOdds();
  const when=o.agg?aggRome(o.agg):null;
  const it=o.it||{};
  if((it.ok||0)>0){ const wi=it.at?aggRome(it.at):when; return {n, html:`Quote dei bookmaker italiani su <b>${it.ok}</b> di ${(C.matches||[]).length} partite (OddsPapi${(it.books||[]).length?`, ${(it.books||[]).length} bookmaker`:""})${wi?` · ${esc(wi)}`:""}. EV = probabilità × quota − 1, sulla quota migliore tra i bookmaker italiani.`}; }
  if(n>0) return {n, html:`Quote reali su <b>${n}</b> di ${(C.matches||[]).length} partite (The Odds API, EU)${when?` · ${esc(when)}`:""}. EV = probabilità × quota − 1, sulla quota migliore.`};
  if(o.note || o.ok===0) return {n:0, html:`Le quote corner sui bookmaker EU non risultano ancora pubblicate${when?` (controllo del ${esc(when)})`:""}. Le ricalcoliamo la mattina del primo giorno di giornata, quando le partite sono entro 36 ore.`};
  return {n:0, html:"Quote bookmaker non disponibili in app per questo turno."};
}

/* ---------- schedina (una linea per partita) ---------- */
const SK = "cs_corner_slip";
function slipLoad(){ try{ const s=JSON.parse(localStorage.getItem(SK)||"null"); if(s&&Array.isArray(s.picks)) return s; }catch(e){} return {picks:[]}; }
let SLIP = slipLoad();
function slipSave(){ try{ localStorage.setItem(SK, JSON.stringify(SLIP)); }catch(e){} slipPaint(); }
function slipOf(id){ return SLIP.picks.find(p=>String(p.id)===String(id)); }
function slipProd(){ if(!SLIP.picks.length) return null; return SLIP.picks.reduce((a,p)=>a*p.p, 1); }
function slipOddsProd(){
  if(!SLIP.picks.length || SLIP.picks.some(p=>!(p.odd>1))) return null;
  return SLIP.picks.reduce((a,p)=>a*p.odd, 1);
}
function slipToast(t){ const e=$("#sltoast"); e.textContent=t; e.classList.add("on"); clearTimeout(e._t); e._t=setTimeout(()=>e.classList.remove("on"),1600); }
function pickFromLine(m, side, line){
  const L = (m.lines||[]).find(x=>x.l===line); if(!L) return null;
  const p = side==="over"?L.p_over:L.p_under;
  const odd = side==="over"?L.odd_over:L.odd_under;
  const bk = side==="over"?L.bk_over:L.bk_under;
  const lab = (side==="over"?"Over":"Under")+" "+String(line).replace(".",",");
  return {id:m.id,t:m.t,h:m.h.sn||m.h.n,a:m.a.sn||m.a.n,side,line,lab,p,
    odd: odd>1?odd:null, bk: odd>1?bk:null, src: odd>1?"reale":null};
}
function slipAdd(m, side, line){
  const pk = pickFromLine(m, side, line); if(!pk) return;
  const prev = slipOf(m.id);
  SLIP.picks = SLIP.picks.filter(x=>String(x.id)!==String(m.id));
  SLIP.picks.push(pk);
  SLIP.picks.sort((a,b)=>new Date(a.t)-new Date(b.t));
  slipSave();
  slipToast(prev?"Sostituita nella schedina":"Aggiunta alla schedina");
  if(location.hash.startsWith("#/m/")) viewMatch(m.id);
}
function slipDel(id){ SLIP.picks=SLIP.picks.filter(p=>String(p.id)!==String(id)); slipSave(); if(location.hash.startsWith("#/m/")) viewMatch(id); }
function slipClear(){ SLIP={picks:[]}; slipSave(); if(location.hash.startsWith("#/m/")||location.hash.startsWith("#/ottimizza")) route(); }
function slipReplace(picks){
  SLIP.picks = picks.map(p=>({id:p.id,t:p.t,h:p.h,a:p.a,side:p.side,line:p.line,lab:p.lab,p:p.p,odd:p.odd,bk:p.bk,src:p.src}));
  SLIP.picks.sort((a,b)=>new Date(a.t)-new Date(b.t));
  slipSave();
  slipToast("Schedina sostituita");
  slipOpen(true);
}
function slipOpen(on){
  const sh=$("#slsheet"), mk=$("#slmask");
  if(!on){ sh.hidden=mk.hidden=true; return; }
  const P=SLIP.picks, pr=slipProd(), qq=slipOddsProd();
  const ev = pr!=null && qq!=null ? pr*qq-1 : null;
  sh.innerHTML=`<div class="grab"></div><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">Schedina angoli</h3><button class="burger" onclick="slipOpen(false)" aria-label="Chiudi" style="background:none;border:0;color:var(--text);font-size:20px;cursor:pointer">✕</button></div>
    <div class="small" style="margin:6px 0 8px">Una linea per partita. La probabilità congiunta è il prodotto delle singole (partite considerate indipendenti).</div>
    ${P.map(p=>`<div class="slr"><div class="lab"><b>${esc(p.lab)}</b><span>${esc(p.h)} – ${esc(p.a)}${p.odd?` · q ${q2(p.odd)}${p.src==="equa"?" (equa)":""}`:""}</span></div><div class="pp">${pc(p.p)}</div><button class="rm" aria-label="Togli" onclick="slipDel(${p.id})">✕</button></div>`).join("")}
    <div class="sltot"><span>Probabilità congiunta</span><b>${pr==null?"—":pc(pr)}</b></div>
    ${qq!=null?`<div class="sltot" style="padding-top:0"><span>Quota totale${P.some(x=>x.src==="equa")?" (include eque)":""}</span><b>${q2(qq)}</b></div>
      <div class="sltot" style="padding-top:0"><span>EV</span><b class="${P.every(x=>x.src==="equa")||Math.abs(ev)<0.005?"":ev>=0?"up":"dn"}">${P.every(x=>x.src==="equa")?"0 (quote eque)":evTxt(ev)}</b></div>`:""}
    ${P.length?`<button class="btn" onclick="slipClear()">Svuota la schedina</button>`:`<div class="small">Nessuna giocata. Tocca Over o Under in una partita, oppure usa Ottimizza.</div>`}`;
  sh.hidden=mk.hidden=false;
}
function slipPaint(){
  const b=$("#slbar"), n=SLIP.picks.length, pr=slipProd();
  document.body.classList.toggle("slon", n>0);
  if(!n){ b.hidden=true; const sh=$("#slsheet"); if(sh && !sh.hidden){ sh.hidden=true; const mk=$("#slmask"); if(mk) mk.hidden=true; } return; }
  b.hidden=false;
  b.innerHTML=`<div><b>${n}</b></div><span>Schedina angoli<small>Prob. congiunta ${pc(pr)} · tocca per aprire</small></span>`;
  b.onclick=()=>slipOpen(true);
  const sh=$("#slsheet"); if(sh && !sh.hidden) slipOpen(true);
}
window.addEventListener("click", e=>{ if(e.target.id==="slmask"){ const sh=$("#slsheet"); if(sh&&sh.dataset.kind==="it") itSheet(false); else slipOpen(false); } });

function nav(p){ document.querySelectorAll(".bn a").forEach(a=>a.classList.toggle("on", a.dataset.p===p)); const g=document.getElementById("hset"); if(g) g.classList.toggle("on", p==="set"); }

function viewHome(){
  nav("cal");
  const M=C.matches||[];
  const rd=C.round, from=M[0]&&when(M[0].t), to=M.length&&when(M[M.length-1].t);
  const rdTxt = rd?`Prossima giornata · Premier League G${rd}`:"Prossima giornata";
  const dateTxt = from? (from.short+(to && to.dk!==from.dk?" – "+to.short:""))+" · "+M.length+" partite":"";
  let last="", list="";
  M.forEach(m=>{
    const w=when(m.t);
    if(w.day!==last){ list+=`<div class="bday">${esc(w.day)}</div>`; last=w.day; }
    const side=t=>`<div class="mr-s">${crest(t)}<span>${esc(t.sn||t.n)}</span></div>`;
    list+=`<a class="mrow" href="#/m/${m.id}"><div class="mr-t"><span>${w.short}</span><span>${w.hm}</span></div><div class="mr-teams">${side(m.h)}${side(m.a)}</div><div class="mu"><b>${n1(m.mu)}</b><small>attesi</small></div></a>`;
  });
  const st=oddsStatus();
  $("#app").innerHTML=`<h2>Corner della settimana</h2>
    <p class="sub">${esc(rdTxt)}${dateTxt?`<br>${esc(dateTxt)}`:""}</p>
    <div class="card mlist">${list||`<div class="small">Nessuna partita in programma.</div>`}</div>
    <a class="btn" href="#/ottimizza" style="margin-bottom:12px">Ottimizza schedina</a>
    <div class="small">Tocca una partita per le probabilità Over/Under. Aggiornato ${esc(aggRome(C.agg))}.</div>
    <div class="small" style="margin-top:6px">${st.html}</div>
    <div class="card rg"><b>18+ · Gioca responsabilmente.</b> Sono stime di un modello statistico, non certezze e non un invito a scommettere. Telefono Verde 800 558 822.</div>`;
}

function viewMatch(id){
  nav("cal");
  const m=(C.matches||[]).find(x=>String(x.id)===String(id));
  if(!m){ $("#app").innerHTML=`<div class="card">Partita non trovata.</div>`; return; }
  const w=when(m.t), on=slipOf(m.id);
  const max=Math.max(...(m.dist||[1]));
  const lo=m.range80?m.range80[0]:0, hi=m.range80?m.range80[1]:0;
  const bars=(m.dist||[]).map((p,k)=>`<i class="${k>=lo&&k<=hi?"on":""}" style="height:${Math.max(3,p/max*100)}%" title="${k}: ${pc(p)}"></i>`).join("");
  const hasReal=(m.lines||[]).some(L=>L.odd_over>1||L.odd_under>1);
  const rows=(m.lines||[]).map(L=>{
    const oOn=on&&on.side==="over"&&on.line===L.l, uOn=on&&on.side==="under"&&on.line===L.l;
    const ln=String(L.l).replace(".",",");
    const cell=(side,p,fair,odd,ev)=>{
      const real=odd>1;
      const bk=side==="over"?L.bk_over:L.bk_under;
      const sub=real?`q ${q2(odd)}`:`eq ${q2(fair)}`;
      const bks=real&&m.it&&bk?`<small class="bk">${esc(bk)}</small>`:"";
      const evs=real?`<span class="ev ${ev>=0?"up":"dn"}">EV ${evTxt(ev)}</span>`:`<small>${sub}</small>`;
      return `<button type="button" class="${side=== (oOn?"over":uOn?"under":"") ?"on":""}" onclick='slipAdd(window._CM,"${side}",${L.l})'><b>${pc(p)}</b>${real?`<small>${sub}</small>${bks}${evs}`:evs}</button>`;
    };
    return `<tr>
      <td>${ln}</td>
      <td>${cell("over",L.p_over,L.fair_over,L.odd_over,L.ev_over)}</td>
      <td>${cell("under",L.p_under,L.fair_under,L.odd_under,L.ev_under)}</td>
    </tr>`;
  }).join("");
  window._CM=m;
  const delta=(l5,se)=>l5==null||se==null?"":(l5>se+0.15?`<span class="up">↑ vs stagione ${n1(se)}</span>`:l5<se-0.15?`<span class="dn">↓ vs stagione ${n1(se)}</span>`:`<span>in linea con la stagione ${n1(se)}</span>`);
  const half=m.half?`<div class="ex" style="margin-top:10px"><div class="cell"><span>Attesi 1° tempo</span><b>${n1(m.half.e1)}</b></div><div class="cell"><span>Attesi 2° tempo</span><b>${n1(m.half.e2)}</b></div></div>
    <div class="small" style="margin-top:6px">Ripartizione con la quota di lega del 1° tempo (${pc(m.half.share1)}, ${m.half.n} partite FotMob di questa stagione).</div>`:"";
  const st=oddsStatus();
  const qNote=hasReal
    ?(m.it?`Tocca Over o Under per metterlo in schedina (una linea per partita). «q» è la quota migliore tra i bookmaker italiani (OddsPapi, ${m.it.books.length} bookmaker${m.it.sisal?", Sisal incluso":""}), indicati sotto la quota. EV = p×q − 1. Aggiornate ${esc(aggRome(m.it.at))}.`
      :`Tocca Over o Under per metterlo in schedina (una linea per partita). «q» è la quota migliore tra i bookmaker EU (The Odds API${m.odds&&m.odds.n?`, ${m.odds.n} book`:""}). EV = p×q − 1. Aggiornate ${esc(aggRome((m.odds&&m.odds.at)||(C.odds&&C.odds.agg)))}.`)
    :`Tocca Over o Under per metterlo in schedina (una linea per partita). «eq» è la quota equa del modello (1/probabilità): non è una quota bookmaker. ${st.html}`;
  const kHas=hasReal && (m.lines||[]).some(L=>L.l===10.5 && (L.odd_over>1||L.odd_under>1));
  $("#app").innerHTML=`<div class="crumbs"><a href="#/">‹ Calendario</a> · G${m.rd||C.round} · ${esc(w.short)} ${esc(w.hm)}</div>
    <div class="card">
      <div class="hero">
        <div class="teams">
          <div class="tline">${crest(m.h,22)}<b>${esc(m.h.n)}</b></div>
          <div class="tline">${crest(m.a,22)}<b>${esc(m.a.n)}</b></div>
        </div>
        <div class="big"><b>${n1(m.mu)}</b><small>corner attesi</small></div>
      </div>
      <div><span class="tag">${esc(m.tipo||"")}</span><span class="tag ${esc(m.rel||"")}">affidabilità ${esc(m.rel||"n.d.")}</span></div>
      <div class="small">${esc(m.tipo_why||"")} ${esc(m.rel_why||"")}</div>
    </div>
    <div class="card">
      <h3>Over / Under</h3>
      <div class="small" style="margin:-4px 0 8px">${qNote}</div>
      <table class="ltab"><thead><tr><th>Linea</th><th>Over</th><th>Under</th></tr></thead><tbody>${rows}</tbody></table>
    </div>
    ${itCard(m)}
    <div class="card">
      <h3>Distribuzione</h3>
      <div class="small">Intervallo 80% più centrale: da ${m.range80?m.range80[0]:"n.d."} a ${m.range80?m.range80[1]:"n.d."} corner (barre chiare).</div>
      <div class="dist">${bars}</div>
      <div class="distlab"><span>0</span><span>${(m.dist||[]).length-1}</span></div>
    </div>
    <div class="card">
      <h3>Dettagli</h3>
      <div class="ex">
        <div class="cell"><span>Attesi ${esc(m.h.sn)}</span><b>${n1(m.mu_h)}</b></div>
        <div class="cell"><span>Attesi ${esc(m.a.sn)}</span><b>${n1(m.mu_a)}</b></div>
      </div>
      ${half}
      <div style="margin-top:12px">
        <div class="small"><b>${esc(m.h.sn)}</b> · ultimi 5: ${n1(m.h.l5_for)} fatti, ${n1(m.h.l5_ag)} subiti. ${delta(m.h.l5_for,m.h.seas_for)} (fatti).</div>
        <div class="small" style="margin-top:6px"><b>${esc(m.a.sn)}</b> · ultimi 5: ${n1(m.a.l5_for)} fatti, ${n1(m.a.l5_ag)} subiti. ${delta(m.a.l5_for,m.a.seas_for)} (fatti).</div>
      </div>
    </div>
    <div class="card">
      <h3>Kelly (opzionale)</h3>
      <div class="small" style="margin:-4px 0 8px">${kHas?"Puoi usare la quota reale migliore di Under/Over 10,5 o inserirne un'altra.":"Solo se inserisci tu una quota bookmaker. In questo turno le quote corner EU non risultano ancora pubblicate. La formula è quella di Kelly usata nello studio, spiegata in Metodo."}</div>
      <div class="kel">
        <label>Quota inserita<input id="kq" type="number" step="0.01" min="1.01" placeholder="es. 1,85"></label>
      </div>
      <div class="kel" style="margin-top:8px">
        <button type="button" class="btn ks on" data-ks="under" onclick="kSide(this,'under')">Under 10,5</button>
        <button type="button" class="btn ks" data-ks="over" onclick="kSide(this,'over')">Over 10,5</button>
      </div>
      <div class="small" id="kout" style="margin-top:8px">Inserisci una quota per vedere la frazione suggerita.</div>
    </div>
    <div class="card rg"><b>18+ · Gioca responsabilmente.</b> Stime del modello, non certezze. Telefono Verde 800 558 822.</div>`;
  window._KS="under";
  window.kSide=(el,s)=>{ window._KS=s; document.querySelectorAll(".ks").forEach(b=>b.classList.toggle("on",b.dataset.ks===s)); prefillK(); upd(); };
  const prefillK=()=>{
    const inp=$("#kq"); if(!inp || inp.dataset.touched==="1") return;
    const L=(m.lines||[]).find(x=>x.l===10.5);
    const odd=L?(window._KS==="over"?L.odd_over:L.odd_under):null;
    if(odd>1) inp.value=String(odd);
  };
  const upd=()=>{
    const q=parseFloat(String(($("#kq")||{}).value||"").replace(",","."));
    const side=window._KS||"under";
    const L=(m.lines||[]).find(x=>x.l===10.5);
    const p=L?(side==="over"?L.p_over:L.p_under):null;
    const out=$("#kout"); if(!out) return;
    if(!p||!(q>1)){ out.textContent="Inserisci una quota per vedere la frazione suggerita."; return; }
    const wgt=Math.max(p-(1-p)/(q-1),0);
    out.innerHTML= wgt<=0?`Nessun valore secondo il modello (p=${pc(p)}, q=${q2(q)}).`:`Frazione di cassa suggerita: <b>${(wgt*100).toLocaleString("it-IT",{maximumFractionDigits:1})}%</b> (p=${pc(p)}, q=${q2(q)}). È un criterio teorico, non un consiglio di scommessa.`;
  };
  $("#kq").addEventListener("input",()=>{ $("#kq").dataset.touched="1"; upd(); });
  prefillK(); upd();
}

/* ---------- quote bookmaker italiani (OddsPapi) ---------- */
const lnTxt = l => String(l).replace(".",",");
function itLineKeys(m){ return Object.keys((m.it&&m.it.lines)||{}).sort((a,b)=>parseFloat(a)-parseFloat(b)); }
function itDefaultLine(m){ const ks=itLineKeys(m); return ks.includes("9.5")?"9.5":(ks[0]||null); }
function itTable(m, k){
  const d=(m.it&&m.it.lines&&m.it.lines[k])||{};
  const names=[];
  for(const b of (m.it&&m.it.books)||[]) if(!names.includes(b)) names.push(b);
  for(const side of ["over","under"]) for(const [b] of d[side]||[]) if(!names.includes(b)) names.push(b);
  const get=(side,b)=>{ const x=(d[side]||[]).find(y=>y[0]===b); return x?x[1]:null; };
  const best=side=>{ const v=(d[side]||[]).map(y=>y[1]); return v.length?Math.max(...v):null; };
  const bo=best("over"), bu=best("under");
  const rows=names.map(b=>{
    const o=get("over",b), u=get("under",b);
    if(o==null&&u==null) return "";
    const cell=(v,bst)=>v==null?`<td class="na">—</td>`:`<td class="${bst!=null&&v>=bst?"best":""}">${q2(v)}</td>`;
    return `<tr class="${b==="Sisal"?"sisal":""}"><td>${esc(b)}</td>${cell(o,bo)}${cell(u,bu)}</tr>`;
  }).join("");
  return `<table class="ltab ittab"><thead><tr><th>Bookmaker</th><th>Over ${lnTxt(k)}</th><th>Under ${lnTxt(k)}</th></tr></thead><tbody>${rows}</tbody></table>`;
}
function itCard(m){
  if(!m.it || !itLineKeys(m).length) return "";
  const k=(window._ITLINE&&window._ITLINE.id===String(m.id)&&itLineKeys(m).includes(window._ITLINE.k))?window._ITLINE.k:itDefaultLine(m);
  window._ITM=m;
  return `<div class="card" id="itcard">
    <h3>Bookmaker italiani</h3>
    <div class="small" style="margin:-4px 0 10px">Quote Over/Under corner da OddsPapi, ${m.it.books.length} bookmaker${m.it.sisal?" (Sisal incluso)":""}. In verde la quota migliore. Aggiornate ${esc(aggRome(m.it.at))}.</div>
    <button type="button" class="selbtn" onclick="itSheet(true)" aria-haspopup="dialog"><span>Linea <b>${lnTxt(k)}</b></span><span class="chev" aria-hidden="true">▾</span></button>
    <div id="itbody">${itTable(m,k)}</div>
  </div>`;
}
function itSheet(on){
  const sh=$("#slsheet"), mk=$("#slmask"), m=window._ITM;
  if(!on || !m){ sh.hidden=mk.hidden=true; sh.dataset.kind=""; return; }
  const ks=itLineKeys(m);
  const cur=(window._ITLINE&&window._ITLINE.id===String(m.id))?window._ITLINE.k:itDefaultLine(m);
  sh.dataset.kind="it";
  sh.innerHTML=`<div class="grab"></div><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">Linea corner</h3><button onclick="itSheet(false)" aria-label="Chiudi" style="background:none;border:0;color:var(--text);font-size:20px;cursor:pointer">✕</button></div>
    <div class="itopts">${ks.map(k=>`<button type="button" class="btn itopt ${k===cur?"on":""}" onclick="itPick('${k}')">Over / Under ${lnTxt(k)}${k===cur?" ✓":""}</button>`).join("")}</div>`;
  sh.hidden=mk.hidden=false;
}
function itPick(k){
  const m=window._ITM; if(!m) return;
  window._ITLINE={id:String(m.id), k};
  itSheet(false);
  const card=$("#itcard"); if(card){ card.outerHTML=itCard(m); }
}
window.itSheet=itSheet; window.itPick=itPick;

/* ---------- Ottimizza schedina ---------- */
function candsFor(m, fairOk){
  const out=[];
  for(const L of m.lines||[]){
    for(const side of ["over","under"]){
      const p=side==="over"?L.p_over:L.p_under;
      if(!(p>0)) continue;
      const real=side==="over"?L.odd_over:L.odd_under;
      const o = real>1 ? {odd:real, src:"reale", bk: side==="over"?L.bk_over:L.bk_under}
        : (fairOk ? {odd:1/p, src:"equa", bk:null} : null);
      if(!o) continue;
      out.push({id:m.id,t:m.t,h:m.h.sn||m.h.n,a:m.a.sn||m.a.n,side,line:L.l,
        lab:(side==="over"?"Over":"Under")+" "+String(L.l).replace(".",","),
        p, odd:o.odd, src:o.src, bk:o.bk, ev:p*o.odd-1});
    }
  }
  return out;
}
function optimizeSlip(kmin, kmax, qmin, qmax, fairOk){
  kmin=Math.max(1, Math.min(10, kmin|0));
  kmax=Math.max(kmin, Math.min(10, kmax|0));
  const items=(C.matches||[]).map(m=>({id:m.id, c:candsFor(m, fairOk)})).filter(x=>x.c.length);
  let states=[{k:0,p:1,q:1,picks:[]}];
  const best=[];
  const BQ=50;
  for(const it of items){
    const next=new Map();
    const put=s=>{
      if(s.k>kmax || s.q>qmax+1e-9) return;
      const key=s.k+":"+Math.round(s.q*BQ);
      const prev=next.get(key);
      const ev=s.p*s.q-1, pev=prev?prev.p*prev.q-1:-Infinity;
      if(!prev || s.p>prev.p+1e-15 || (Math.abs(s.p-prev.p)<1e-15 && ev>pev)) next.set(key,s);
    };
    for(const s of states){
      put(s);
      if(s.k===kmax) continue;
      for(const c of it.c){
        const ns={k:s.k+1, p:s.p*c.p, q:s.q*c.odd, picks:s.picks.concat(c)};
        put(ns);
        if(ns.k>=kmin && ns.k<=kmax && ns.q>=qmin-1e-12 && ns.q<=qmax+1e-12) best.push(ns);
      }
    }
    states=[...next.values()];
  }
  best.sort((a,b)=> b.p-a.p || (b.p*b.q-1)-(a.p*a.q-1));
  const seen=new Set(), out=[];
  for(const s of best){
    const sig=s.picks.map(x=>x.id+":"+x.side+":"+x.line).sort().join("|");
    if(seen.has(sig)) continue;
    seen.add(sig);
    out.push({picks:s.picks, p:s.p, q:s.q, ev:s.p*s.q-1, k:s.k});
    if(out.length===5) break;
  }
  return {ok:out, nWith:items.length, fairOk, kmin, kmax, qmin, qmax};
}
function optNum(id, def){
  const v=parseFloat(String(($(id)||{}).value||"").replace(",","."));
  return Number.isFinite(v)?v:def;
}
function viewOttimizza(){
  nav("opt");
  const nReal=nWithRealOdds();
  const need=5;
  const canReal=nReal>=need;
  const st=oddsStatus();
  window._OPT=window._OPT||null;
  const render=(res, fairOk)=>{
    window._OPT=res?res.ok:[];
    const box=$("#optres"); if(!box) return;
    if(!res){ box.innerHTML=""; return; }
    if(!res.ok.length){
      box.innerHTML=`<div class="small">Nessuna combinazione con ${res.kmin}–${res.kmax} partite e quota totale tra ${q2(res.qmin)} e ${q2(res.qmax)}. Prova ad allargare gli intervalli.</div>`;
      return;
    }
    box.innerHTML=res.ok.map((s,i)=>{
      const rows=s.picks.map(p=>`<div class="pr"><div class="nm"><b>${esc(p.lab)}</b><span>${esc(p.h)} – ${esc(p.a)}${p.src==="equa"?" · quota equa":p.bk?" · "+p.bk:""}</span></div><div class="q">${q2(p.odd)}</div><div class="pv">${pc(p.p)}</div></div>`).join("");
      return `<div class="sug">
        <div class="hd"><b>${pc(s.p)}</b><span>quota ${q2(s.q)} · ${s.picks.every(x=>x.src==="equa")?"EV 0 (quote eque)":"EV "+evTxt(s.ev)} · ${s.k} partite</span></div>
        ${rows}
        <button type="button" class="btn" style="margin-top:10px" onclick="slipReplace(window._OPT[${i}].picks)">Aggiungi alla schedina</button>
      </div>`;
    }).join("");
  };
  $("#app").innerHTML=`<h2>Ottimizza schedina</h2>
    <p class="sub">Cerca combinazioni di una linea Over/Under per partita, nel turno, con la probabilità congiunta più alta la cui quota totale cade nell'intervallo. A parità, vince l'EV (p × quota − 1).</p>
    <div class="card">
      <div class="small" style="margin-bottom:10px">${st.html}</div>
      ${canReal?`<div class="small" id="optmode" style="margin-bottom:10px">Uso le quote reali migliori (${(C.odds&&C.odds.it&&C.odds.it.ok>0)?"bookmaker italiani, OddsPapi":"EU"}). Se una linea non è quotata viene esclusa.</div>`:
        `<div class="small" id="optmode" style="margin-bottom:10px">Modalità <b>quote eque</b> del modello (1/probabilità): non sono quote bookmaker. Con le quote eque la quota totale è esattamente 1 / probabilità congiunta e l'EV è 0 per costruzione. Serve a montare una schedina con una quota-obiettivo, non a cercare un vantaggio. Quando le quote reali saranno disponibili, la ricerca le userà in automatico.</div>`}
      <div class="optf">
        <label>N. partite
          <span class="pair"><input id="kmin" type="number" min="1" max="10" step="1" value="5" inputmode="numeric"><span>–</span><input id="kmax" type="number" min="1" max="10" step="1" value="6" inputmode="numeric"></span>
        </label>
        <label>Quota totale
          <span class="pair"><input id="qmin" type="number" min="1.01" step="0.1" value="18" inputmode="decimal"><span>–</span><input id="qmax" type="number" min="1.01" step="0.1" value="22" inputmode="decimal"></span>
        </label>
      </div>
      <button type="button" class="btn" id="optgo">Cerca</button>
      <div class="small" style="margin-top:10px">Il vantaggio del modello sul backtest è piccolo (MAE e log-loss solo un filo meglio della baseline). Non è un invito a scommettere.</div>
    </div>
    <div id="optres"></div>
    <div class="card rg"><b>18+ · Gioca responsabilmente.</b> Sono stime di un modello statistico, non certezze. Telefono Verde Nazionale per le problematiche del gioco d'azzardo 800 558 822 (ISS).</div>`;
  const go=()=>{
    const kmin=Math.round(optNum("#kmin",5)), kmax=Math.round(optNum("#kmax",6));
    const qmin=optNum("#qmin",18), qmax=optNum("#qmax",22);
    if(!(kmin>=1&&kmax>=kmin&&qmin>1&&qmax>=qmin)){
      $("#optres").innerHTML=`<div class="small">Controlla gli intervalli: min ≤ max, quota &gt; 1.</div>`;
      return;
    }
    if(!canReal && kmax>(C.matches||[]).length){
      $("#optres").innerHTML=`<div class="small">In questo turno ci sono solo ${(C.matches||[]).length} partite.</div>`;
      return;
    }
    const res=optimizeSlip(kmin,kmax,qmin,qmax, !canReal);
    render(res, !canReal);
  };
  $("#optgo").addEventListener("click", go);
  go(); // default 5–6, 18–22
}
window.slipReplace = slipReplace;
window.optimizeSlip = optimizeSlip;

function viewMetodo(){
  nav("met");
  const bt=C.model&&C.model.backtest||{};
  const mae=bt.mae||{};
  const u=(bt.under_logistic||{})["10.5"]||{};
  const nb=C.model&&C.model.nb||{};
  const rf=bt.rf||{};
  const dev=(C.model&&C.model.deviations||[]).map(d=>`<li>${esc(d)}</li>`).join("");
  const rows=Object.entries(bt.under_logistic||{}).map(([ln,v])=>`<tr><td>${ln.replace(".",",")}</td><td>${v.model_logloss}</td><td>${v.base_logloss}</td><td>${v.model_brier}</td><td>${v.base_brier}</td></tr>`).join("");
  const od=C.odds||{};
  const qPara = od.ok>0
    ? `<p><b>Quote reali:</b> The Odds API, mercato <code>alternate_totals_corners</code>, regione EU, endpoint per singolo evento. Costo: 1 credito × mercato restituito × regione (circa 10 a giornata da 10 partite). Aggiornamento una volta a giornata, la mattina del primo matchday, solo se le partite sono entro 36 ore. Ultimo controllo: ${esc(aggRome(od.agg))}, ${od.ok} partite con quote, ${od.n_books|| (od.books||[]).length} bookmaker.</p>`
    : `<p><b>Quote reali:</b> The Odds API, mercato <code>alternate_totals_corners</code>, regione EU, endpoint per singolo evento. Costo: 1 credito × mercato restituito × regione (circa 10 a giornata da 10 partite se il mercato c'è; le risposte vuote non consumano crediti). Aggiornamento una volta a giornata, la mattina del primo matchday, solo se le partite sono entro 36 ore. Controllo del ${esc(aggRome(od.agg))}: nessuna quota corner ancora pubblicata sui bookmaker EU (0 crediti spesi). Riproveremo in quella finestra.</p>`;
  const itO=od.it||{};
  const itPara=`<p><b>Bookmaker italiani:</b> OddsPapi (oddspapi.io), mercati Over/Under corner a fine partita. Una lettura per partita restituisce tutti i bookmaker italiani (Sisal, SNAI, Eurobet, GoldBet, Lottomatica, Planetwin365, Betflag, bet365, PokerStars, AdmiralBet, NetBet, 888sport, LeoVegas, QuiGioco…). Ogni partita viene letta quando mancano meno di circa 66 ore al calcio d'inizio (i mercati corner aprono 2-3 giorni prima) e aggiornata nelle 14 ore prima. Piano gratuito: 250 richieste al mese${itO.used_month!=null?`, usate finora ${itO.used_month}`:""}. Per ogni linea l'app mostra la quota migliore tra i bookmaker italiani e il nome del bookmaker; la scheda «Bookmaker italiani» confronta tutte le quote. Se mancano le quote italiane restano quelle EU di The Odds API.</p>`;
  $("#app").innerHTML=`<h2>Metodo</h2>
    <p class="sub">Ricalco dello studio Laurens &amp; Pålsson, Lund 2023, «Forecasting football corner odds».</p>
    <div class="card">
      <h3>Cosa fa il modello</h3>
      <div class="small" style="color:var(--text)">
        <p>Il numero totale di corner è trattato come un conteggio con sovradispersione. Usiamo una regressione binomiale negativa con link log, come nel cap. 5 e in §4.1: la media attesa è μ = exp(Xβ). Le probabilità Over/Under sulle linee 7,5–12,5 arrivano da regressioni logistiche (nello studio la linea era 10,5; §5 e tab. 6.3). La selezione delle variabili segue lo studio: prima si sceglie, in ogni famiglia, la media (stagione / 3 / 4 / 5, e le medie casa/trasferta) con il p-value più basso; poi una backward stepwise con AIC per la NB e BIC per la logistica (§5.3–5.4).</p>
        <p>Variabili costruite come in §5.1.2–5.1.3: medie mobili e di stagione di corner fatti e subiti, gol, gol nel 1° tempo, tiri in porta e fuori, falli, punti, forma; giornata, quote 1X2 e motivazione a fine campionato. La forma è punti partita × 1,3 se si gioca fuori casa (eq. 5.1–5.2). Manca il «FIFA compensation» (eq. 5.3): non abbiamo i rating FIFA/EA usati nello studio.</p>
      </div>
    </div>
    <div class="card">
      <h3>Dati e riallenamento</h3>
      <div class="small" style="color:var(--text)">
        <p>Source: football-data.co.uk, file E0 (HC/AC e le altre colonne di tiri, falli, gol, 1X2). Integrazione FotMob per le partite appena giocate non ancora nel CSV e per i corner per tempo. ${esc(bt.train_seasons||"")}. Backtest sulla stagione tenuta fuori: ${esc(bt.test_season||"")} (${bt.n_test||"n.d."} partite). Il modello usato in app è riallenato su tutte le partite ammesse fino a oggi (${nb.n||"n.d."} osservazioni). Coefficienti del 2023 non copiati.</p>
        <p>NB, variabili tenute: ${(nb.vars||[]).map(esc).join(", ")||"n.d."}.</p>
      </div>
    </div>
    <div class="card">
      <h3>Backtest vs baseline ingenua</h3>
      <div class="small" style="margin-bottom:8px">Baseline numerica: media dei corner nelle stagioni di stime. Baseline Under: frequenza storica sul train. MAE più basso è meglio; log-loss e Brier più bassi sono meglio.</div>
      <p>MAE: modello NB <b>${mae.nb??"n.d."}</b> · baseline <b>${mae.naive??"n.d."}</b> ${mae.nb!=null&&mae.naive!=null?(mae.nb<mae.naive?"(il modello è un po' migliore)":mae.nb>mae.naive?"(il modello non batte la baseline)":"(pari)"):""}.</p>
      <div class="scroll"><table class="ltab"><tr><th>Under</th><th>Log-loss</th><th>base</th><th>Brier</th><th>base</th></tr>${rows}</table></div>
      <div class="small" style="margin-top:8px">Sulla linea 10,5 (la principale dello studio): log-loss ${u.model_logloss??"n.d."} contro ${u.base_logloss??"n.d."}, Brier ${u.model_brier??"n.d."} contro ${u.base_brier??"n.d."}. Il guadagno è piccolo. ROI: ${esc(bt.roi||"n.d.")}.</div>
      ${rf.mae?`<div class="small" style="margin-top:8px">Random forest di confronto (200 alberi, non usata in app): MAE ${rf.mae}; Under 10,5 log-loss ${rf["u10.5_logloss"]} (baseline ${rf.base_logloss}). ${rf["u10.5_logloss"]>rf.base_logloss?"Non batte la baseline su questa metrica.":""}</div>`:""}
    </div>
    <div class="card">
      <h3>Scostamenti dallo studio</h3>
      <ul class="small" style="color:var(--text);padding-left:18px">${dev}</ul>
    </div>
    <div class="card">
      <h3>Come leggere gli extra</h3>
      <div class="small" style="color:var(--text)">
        <p><b>Intervallo 80%:</b> 10°–90° percentile della binomiale negativa (μ, θ).</p>
        <p><b>Tipo di partita:</b> dalle probabilità 1X2 del nostro modello gol (non da questo modello corner): «sbilanciata» se una tra 1 e 2 arriva almeno al 60%, «un po' sbilanciata» dal 50%, altrimenti «equilibrata».</p>
        <p><b>Affidabilità:</b> <i>bassa</i> se siamo entro la 5ª giornata o una squadra ha meno di 5 partite in stagione (le medie usano ancora i valori iniziali); <i>media</i> fino alla 10ª o se una squadra è stata promossa; <i>alta</i> altrimenti.</p>
        <p><b>1° / 2° tempo:</b> ${C.half&&C.half.n?`i corner per tempo ci sono nei dettagli FotMob (${C.half.n} partite di questa stagione, quota 1° tempo ${pc(C.half.share1)}). Applichiamo quella quota di lega al totale atteso; non è un modello per tempo a sé.`:"dati per tempo non disponibili."}</p>
        ${itPara}
        ${qPara}
        <p><b>Ottimizza schedina:</b> cerca, tra le combinazioni di una linea per partita, quelle con probabilità congiunta più alta (prodotto, partite indipendenti) la cui quota totale è nell'intervallo scelto; a parità, EV più alto. Se le quote reali mancano, è disponibile solo la modalità quote eque (1/p), in cui EV = 0 per costruzione.</p>
        <p><b>Verifica:</b> ogni mattina, prima del calcio d'inizio, congeliamo un snapshot delle previsioni (totale atteso, attesi per squadra, P Over/Under, intervallo 80%, quote se ci sono) in un file append-only. Dopo la partita lo confrontiamo con i corner reali (football-data o FotMob). Lo «storico 2025/26» è il backtest tenuto fuori, etichettato come non live.</p>
      </div>
    </div>
    <div class="card rg"><b>18+ · Gioca responsabilmente.</b> Telefono Verde Nazionale per le problematiche del gioco d'azzardo 800 558 822 (ISS).</div>`;
}


/* ---------- Verifica ---------- */
const V = window.CORNER_VERIFY || {live:{}, storico:{}};
window._VRMODE = window._VRMODE || (V.n_scored>0?"live":"storico");
function vrMode(){ return window._VRMODE || "storico"; }
function vrSetMode(m){ window._VRMODE=m; viewVerifica(); }
function scTap(el){
  const tip=el&&el.getAttribute("data-tip"), h=el&&el.getAttribute("data-h");
  let box=document.getElementById("dotip");
  if(!box){ box=document.createElement("div"); box.id="dotip"; box.className="dotip"; document.body.appendChild(box); }
  box.innerHTML=`<b>${esc((tip||"").split(" · ")[0]||"Partita")}</b><div class="small">${esc(tip||"")}</div>${h?`<a class="btn" style="margin-top:8px" href="${esc(h)}" onclick="document.getElementById('dotip').remove()">Apri</a>`:""}<button type="button" class="btn" style="margin-top:8px" onclick="this.parentNode.remove()">Chiudi</button>`;
  box.onclick=e=>e.stopPropagation();
}
window.scTap=scTap;
function vrRoundOpen(on, sel){
  const sh=$("#slsheet"), mk=$("#slmask");
  if(!on){ sh.hidden=mk.hidden=true; return; }
  const live=(V.live&&V.live.rounds)||[];
  sh.innerHTML=`<div class="grab"></div><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">Giornata</h3><button onclick="vrRoundOpen(false)" aria-label="Chiudi" style="background:none;border:0;color:var(--text);font-size:20px;cursor:pointer">✕</button></div>
    ${live.length?live.map(r=>{
      const n=r.n_scored||0, p=r.n_pending||0, tot=n+p;
      return `<button class="btn" style="margin:8px 0;text-align:left" onclick="location.hash='#/verifica/${r.rd}';vrRoundOpen(false)">G${r.rd} · ${n}/${tot} confrontate${p?` · ${p} in attesa`:""}</button>`;
    }).join(""):`<div class="small">Nessuna giornata in tracciamento live. Le previsioni di G15 sono congelate; i confronti compariranno dopo i match.</div>`}`;
  sh.hidden=mk.hidden=false;
}
window.vrRoundOpen=vrRoundOpen;
function vrHitChips(m){
  const lines=m.lines||m.lines_pred||[];
  if(!lines.length) return "";
  if(!m.actual){
    return `<div class="chips">${lines.map(L=>{
      const side=L.pick|| (L.p_under>=L.p_over?"under":"over");
      const lab=(side==="under"?"U":"O")+" "+String(L.l??L.line).toString().replace(".",",");
      return `<span class="chip wait">${lab}</span>`;
    }).join("")}</div>`;
  }
  return `<div class="chips">${lines.map(L=>{
    const side=L.pick, lab=(side==="under"?"U":"O")+" "+String(L.l).toString().replace(".",",");
    return `<span class="chip ${L.hit?"ok":"no"}">${lab} ${L.hit?"✓":"✗"}</span>`;
  }).join("")}</div>`;
}
function vrMatchRow(m){
  const h=(m.h&&(m.h.sn||m.h.n))||m.h, a=(m.a&&(m.a.sn||m.a.n))||m.a;
  const act=m.actual, tot=act&&act.tot, mu=m.mu;
  const w=m.t?when(m.t):null;
  const nums=act?`<span class="nums"><b>${n1(tot)}</b> reali · ${n1(mu)} attesi</span>`:`<span class="nums">${n1(mu)} attesi · in attesa</span>`;
  const rng=m.range80?`intervallo 80%: ${m.range80[0]}–${m.range80[1]}${act? (m.in80?" · dentro":" · fuori"):""}`:"";
  const link = act?"":(m.id?` href="#/m/${m.id}"`:"");
  const tag=act?"":"a";
  return `<${tag} class="vrow"${link}><div class="vh"><b>${esc(h)} – ${esc(a)}</b>${nums}</div>
    <div class="small">${w?esc(w.short)+" "+esc(w.hm)+" · ":""}${rng}${act?` · casa ${n1(act.hc)} / trasferta ${n1(act.ac)}`:""}${m.err!=null?` · errore ${n1(m.err)} (naive ${n1(m.naive_err)})`:""}</div>
    ${vrHitChips(m)}</${tag}>`;
}
function vrMaeChart(series, label){
  if(!series||!series.length) return `<div class="small">Il grafico del MAE comparirà dopo le prime partite confrontate.</div>`;
  const S=[
    {name:"Modello, giornata", c:"#6fb7ff", pts:series.map(r=>({x:r.rd,y:r.mae,tip:`G${r.rd} · modello ${n1(r.mae)}`}))},
    {name:"Naive, giornata", c:"#93a1b5", dash:"5 4", pts:series.map(r=>({x:r.rd,y:r.naive,tip:`G${r.rd} · naive ${n1(r.naive)}`}))},
    {name:"Modello, cumulato", c:"#f2c46d", pts:series.map(r=>({x:r.rd,y:r.cum,tip:`fino a G${r.rd} · modello ${n1(r.cum)}`}))},
    {name:"Naive, cumulato", c:"#c7a36a", dash:"5 4", pts:series.map(r=>({x:r.rd,y:r.cum_naive,tip:`fino a G${r.rd} · naive ${n1(r.cum_naive)}`}))},
  ];
  const leg=S.map(s=>`<span><i style="background:${s.c};${s.dash?"border-radius:0;height:2px;width:14px;vertical-align:middle":""}"></i>${esc(s.name)}</span>`).join("");
  return `${lineChart({series:S, xl:"Giornata", yl:"MAE", xInt:1, h:window.innerWidth<640?230:260})}
    <div class="legend">${leg}</div>
    <div class="small">${esc(label||"")}</div>`;
}
function vrScatter(pts, live){
  if(!pts||!pts.length) return `<div class="small">Il grafico attesi vs reali comparirà dopo le prime partite confrontate. Tocca un punto per vedere la partita.</div>`;
  const acc="#6fb7ff", mut="#8b9ab0";
  const data=pts.map(p=>{
    const lab=(p.h||"")+" – "+(p.a||"");
    const tip=`${lab} · G${p.rd||"?"} · attesi ${n1(p.mu)} · reali ${n1(p.tot)}`;
    return {x:p.mu,y:p.tot,c:live?acc:mut,o:live?0.9:0.45,l:live?((p.h||"").slice(0,3)):"", hl:!!live,
      h: live&&p.id?`#/m/${p.id}`:"", tip, pri:Math.abs((p.mu||0)-(p.tot||0))};
  });
  const spec={pts:data, xl:"Corner attesi (modello)", yl:"Corner reali", r:window.innerWidth<640?4:5, diag:1, med:0,
    title:"Attesi vs reali"+(live?"":" · storico 2025/26"), maxLab:live?8:6, w:window.innerWidth<640?440:620, h:window.innerWidth<640?280:340};
  return `${scInline(spec)}<div class="legend"><span><i style="background:${live?acc:mut}"></i>${pts.length} partite</span><span>diagonale = previsione perfetta</span></div>
    <div class="small">Tocca un punto per la partita, il grafico per lo schermo intero.</div>`;
}
function vrCal(cal){
  const pts=(cal||[]).filter(b=>b.n>0 && b.p!=null && b.y!=null);
  if(!pts.length) return `<div class="small">La calibrazione (probabilità previste vs frequenze osservate) comparirà dopo le prime partite.</div>`;
  const data=pts.map(b=>({
    x:b.p, y:b.y, c:"#6fb7ff", o:1, hl:0,
    l:`n=${b.n}`, tip:`Bucket ${String(b.lo).replace(".",",")}–${String(Math.min(b.hi,1)).replace(".",",")} · p media ${n1(b.p)} · osservato ${n1(b.y)} · ${b.n} linee`,
    h:"", pri:b.n
  }));
  // include corners of the unit square so the diagonal and axes stay 0–1
  data.push({x:0,y:0,c:"transparent",o:0,l:"",tip:"",h:"",pri:-1});
  data.push({x:1,y:1,c:"transparent",o:0,l:"",tip:"",h:"",pri:-1});
  const spec={pts:data, xl:"Probabilità prevista (Under)", yl:"Frequenza osservata", r:6, diag:1, med:0,
    title:"Calibrazione", maxLab:6, w:window.innerWidth<640?440:620, h:window.innerWidth<640?260:300};
  return `${scInline(spec)}<div class="legend"><span><i style="background:#6fb7ff"></i>bucket (n = linee nell'intervallo)</span><span>diagonale = calibrazione perfetta</span></div>
    <div class="small">Ogni punto è un intervallo di probabilità Under (ampiezza 0,2) su tutte le linee 7,5–12,5.</div>`;
}
function vrProfit(curve){
  if(!curve||!curve.length) return `<div class="small">La curva di profitto (puntata unitaria sulle giocate +EV) comparirà quando ci saranno quote reali e almeno una giocata con EV positivo. Il backtest 2025/26 non ha quote corner: qui non c'è uno storico.</div>`;
  const pts=curve.map((p,i)=>({x:p.n, y:p.profit, tip:`#${p.n} · ${p.lab||""} · profitto ${n1(p.profit)}`}));
  return `${lineChart({series:[{name:"Profitto cumulato", c:"#6fb7ff", pts}], xl:"Giocate +EV", yl:"Profitto (u)", xInt:1, h:window.innerWidth<640?220:250})}
    <div class="legend"><span><i style="background:#6fb7ff"></i>profitto cumulato a puntata unitaria</span></div>`;
}
function vrOptBlock(opt){
  if(!opt||!opt.length) return `<div class="card"><h3>Ottimizza (congelata)</h3><div class="small">Le suggerite di default (5–6 partite, quota 18–22) vengono congelate prima del primo calcio d'inizio del turno. Gli esiti compariranno a turno finito.</div></div>`;
  return opt.map(o=>{
    const done=o.n_done||0, ok=o.n_all_hit||0;
    const rows=(o.suggestions||[]).map((s,i)=>{
      if(s.status!=="done") return `<div class="small" style="margin:6px 0">#${i+1} · p ${pc(s.p)} · q ${q2(s.q)} · in attesa</div>`;
      return `<div class="small" style="margin:6px 0">#${i+1} · p ${pc(s.p)} · q ${q2(s.q)} · ${s.hits}/${s.n} linee ${s.all?"· schedina intera ✓":"✗"}</div>`;
    }).join("");
    return `<div class="card"><h3>Ottimizza · G${o.rd}</h3>
      <div class="small">${done?`Schedine complete: ${ok}/${done} intere indovinate.`: "In attesa della fine del turno."} Modalità ${o.mode==="equa"?"quote eque":"quote reali"} (congelata ${esc(aggRome(o.frozen_at))}).</div>
      ${rows}</div>`;
  }).join("");
}
function viewVerifica(rdArg){
  nav("vr");
  const live=V.live||{}, st=V.storico||{};
  const nS=V.n_scored||live.n_scored||0, nP=V.n_pending||live.n_pending||0, nF=V.n_frozen||live.n_frozen||0;
  const mode=vrMode();
  const useLive=mode==="live";
  const rounds=live.rounds||[];
  const rdWant=rdArg?+rdArg:null;
  const rdBlock=rounds.find(r=>r.rd===rdWant)||rounds[0];
  const hasSt=st&&st.n>0;
  const emptyLive=nS===0;
  const maeBox=useLive?(emptyLive
    ?`<div class="small">Nessuna partita live ancora confrontata. Le ${nF||nP} previsioni di G15 sono già congelate; i MAE compariranno dopo i match del 12–14 dicembre.</div>${hasSt?vrMaeChart(st.mae_series,"Riferimento visivo: backtest 2025/26 (storico, non live)."):""}`
    :vrMaeChart(live.mae_series,"MAE del tracciamento live, per giornata e cumulato, rispetto alla baseline ingenua congelata (media storica)."))
    :vrMaeChart(st.mae_series,"Storico 2025/26: MAE del backtest per giornata e cumulato (modello vs media del train).");
  const scBox=useLive?(emptyLive
    ?`<div class="small">Nessun esito live. Tocca un punto nello storico per vedere attesi e reali di quella partita 2025/26.</div>${hasSt?vrScatter(st.scatter,false):""}`
    :vrScatter(live.scatter,true))
    :vrScatter(st.scatter,false);
  const calBox=useLive?(emptyLive
    ?`<div class="small">Calibrazione live non ancora disponibile.</div>${hasSt?vrCal(st.calibration):""}`
    :vrCal(live.calibration))
    :vrCal(st.calibration);
  const prBox=useLive?vrProfit(live.profit):`<div class="small">Il backtest 2025/26 non ha quote corner: niente curva di profitto sullo storico. Comparirà in live, a puntata unitaria, sulle giocate Over/Under con EV positivo.</div>`;
  const kpi=emptyLive?`
    <div class="kpi">
      <div class="cell"><span>Previsioni congelate</span><b>${nF}</b></div>
      <div class="cell"><span>Confrontate</span><b>0</b></div>
      <div class="cell"><span>In attesa</span><b>${nP}</b></div>
      <div class="cell"><span>ROI live</span><b>n.d.</b></div>
    </div>
    <div class="small">Finché G15 non è giocata la scheda resta vuota sul live. Sotto trovi lo storico 2025/26, chiaramente etichettato: è il backtest, non il tracciamento in corso.</div>`:`
    <div class="kpi">
      <div class="cell"><span>Partite confrontate</span><b>${nS}</b></div>
      <div class="cell"><span>MAE modello</span><b>${live.mae&&live.mae.model!=null?n1(live.mae.model):"n.d."}</b></div>
      <div class="cell"><span>MAE naive</span><b>${live.mae&&live.mae.naive!=null?n1(live.mae.naive):"n.d."}</b></div>
      <div class="cell"><span>ROI +EV</span><b>${live.roi&&live.roi.roi!=null?(live.roi.roi*100).toLocaleString("it-IT",{maximumFractionDigits:0})+"%":"n.d."}</b></div>
    </div>
    <div class="small">${live.hit&&live.hit.n?`Hit rate (lato più probabile, linee 7,5–12,5): ${pc(live.hit.rate)} (${live.hit.ok}/${live.hit.n}). `:""}${live.logloss?`Log-loss ${live.logloss.model} vs baseline ${live.logloss.base??"n.d."}; Brier ${live.logloss.brier} vs ${live.logloss.base_brier??"n.d."}.`:""}${live.roi?` ${live.roi.note}`:" ROI: n.d. (niente quote reali +EV)."}</div>`;
  const list=rdBlock?rdBlock.matches.map(vrMatchRow).join(""):`<div class="small">Nessuna partita in elenco.</div>`;
  const rdLab=rdBlock?`G${rdBlock.rd} · ${rdBlock.n_scored||0}/${(rdBlock.n_scored||0)+(rdBlock.n_pending||0)} confrontate`:"Giornata";
  $("#app").innerHTML=`<h2>Verifica</h2>
    <p class="sub">Confronta le previsioni congelate prima del calcio d'inizio con i corner reali. Aggiornato ${esc(aggRome(V.agg))}.</p>
    <div class="card">
      <h3>Sintesi live</h3>
      ${kpi}
    </div>
    <div class="seg" role="tablist">
      <button type="button" class="${useLive?"on":""}" onclick="vrSetMode('live')">Live</button>
      <button type="button" class="${!useLive?"on":""}" onclick="vrSetMode('storico')">Storico 2025/26</button>
    </div>
    ${!useLive||emptyLive?`<div class="storico-banner"><b>Storico 2025/26 · non è live.</b> ${esc(st.note||"Backtest sulla stagione tenuta fuori dalla stima.")} ${st.mae?` MAE: modello ${n1(st.mae.nb)} · naive ${n1(st.mae.naive)} (${st.n} partite).`:""}</div>`:""}
    <div class="card">
      <h3>MAE per giornata e cumulato</h3>
      ${maeBox}
    </div>
    <div class="card chc">
      <h3>Attesi vs reali</h3>
      ${scBox}
    </div>
    <div class="card chc">
      <h3>Calibrazione</h3>
      ${calBox}
    </div>
    <div class="card">
      <h3>Profitto +EV (puntata unitaria)</h3>
      ${prBox}
    </div>
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <h3 style="margin:0">Partite live</h3>
        <button type="button" class="btn" style="width:auto;padding:8px 12px" onclick="vrRoundOpen(true)">${esc(rdLab)}</button>
      </div>
      <div class="small" style="margin:8px 0">${nS||nP?`Previsioni congelate: ${nF}. Tocca «${esc(rdLab)}» per cambiare giornata.`:"In attesa del primo turno tracciato."}</div>
      ${list}
    </div>
    ${vrOptBlock(live.opt)}
    <div class="card rg"><b>18+ · Gioca responsabilmente.</b> È un controllo del modello, non un invito a scommettere. Telefono Verde 800 558 822.</div>`;
}
window.viewVerifica=viewVerifica;
window.vrSetMode=vrSetMode;

/* ---------- Impostazioni: aggiornamento manuale dei dati (refresh.js) ---------- */
function viewSettings(){
  nav("set");
  $("#app").innerHTML=`<h2>Impostazioni</h2><div class="card rfx" id="rfx"></div>`;
  if(window.CSR) CSR.mount($("#rfx"),{agg:C.agg||"n.d.",reload:reloadFresh});
}
/* «Ricarica dati»: browser = rinfresca la cache dei file e ricarica; APK (file://) = scarica i dati dal sito e ridisegna */
async function reloadFresh(){
  if(location.protocol==="file:"){
    const base="https://david-eight.github.io/calcio-stats-data/corner/data/";
    const swap=(o,n)=>{ if(!n||typeof n!=="object") return; Object.keys(o).forEach(k=>delete o[k]); Object.assign(o,n); };
    try{ const [a,b]=await Promise.all([fetch(base+"corners.json",{cache:"no-store"}).then(r=>r.ok?r.json():null),fetch(base+"verify.json",{cache:"no-store"}).then(r=>r.ok?r.json():null)]); swap(C,a); swap(V,b); }catch(e){}
    route(); return;
  }
  const urls=[location.pathname,...[...document.querySelectorAll("script[src],link[rel=stylesheet]")].map(e=>e.getAttribute("src")||e.getAttribute("href")).filter(u=>u&&!/^https?:/.test(u))];
  try{ await Promise.all(urls.map(u=>fetch(u,{cache:"reload"}).catch(()=>0))); }catch(e){}
  location.reload();
}
function route(){
  const h=location.hash.replace(/^#\/?/,"").split("/");
  if(h[0]==="metodo") return viewMetodo();
  if(h[0]==="impostazioni") return viewSettings();
  if(h[0]==="ottimizza") return viewOttimizza();
  if(h[0]==="verifica") return viewVerifica(h[1]);
  if(h[0]==="m"&&h[1]) return viewMatch(h[1]);
  return viewHome();
}
window.addEventListener("hashchange", route);
document.addEventListener("DOMContentLoaded", ()=>{ slipPaint(); route(); });
if(document.readyState!=="loading"){ slipPaint(); route(); }
