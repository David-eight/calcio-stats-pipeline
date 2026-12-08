"use strict";
/* ===== Design system (fase 1): pila unica dei pannelli, menu a tendina unico, percentili, stati vuoti e di caricamento =====
   Caricato per primo: il suo gestore di «popstate» (in cattura) ha la precedenza su tutti gli altri. */

/* ---- pila unica dei pannelli · tasto Indietro di Android / browser ----
   ovPush(id, shut)   apre: una sola voce nella cronologia per pannello; shut(fromBack) lo chiude senza toccare la cronologia
   ovClose(id, after) chiude dall'interfaccia (✕, sfondo, scelta): torna indietro di una voce, poi esegue after
   ovForget(id)       il pannello si è chiuso da solo (cambio pagina, ridisegno)
   ovHand(id)         passa la propria voce di cronologia al prossimo pannello aperto subito dopo */
const OV={st:[],spare:false};
try{ history.scrollRestoration="manual"; }catch(e){}  /* lo scorrimento lo gestisce il router (in alto a ogni pagina) */
function ovIs(id){ return OV.st.some(x=>x.id===id); }
function ovPush(id,shut){ const ex=OV.st.find(x=>x.id===id); if(ex){ ex.shut=shut; return; }
  let pushed=false; if(OV.spare){ OV.spare=false; pushed=true; } else { try{ history.pushState(Object.assign({},history.state||{},{ov:id}),""); pushed=true; }catch(e){} }
  OV.st.push({id,shut,pushed}); }
function ovForget(id){ const i=OV.st.findIndex(x=>x.id===id); if(i>=0) OV.st.splice(i,1); }
function ovClose(id,after){ const i=OV.st.findIndex(x=>x.id===id);
  if(i<0){ if(after) after(); return; }
  const e=OV.st[i];
  if(e.pushed&&i===OV.st.length-1){ e.after=after; history.back(); return; }
  OV.st.splice(i,1); e.shut(false); if(after) after(); }
function ovDone(id,shut,after){ if(ovIs(id)) ovClose(id,after); else { shut(); if(after) after(); } }
function ovHand(id){ const i=OV.st.findIndex(x=>x.id===id); if(i<0) return; const e=OV.st.splice(i,1)[0]; if(e.pushed){ OV.spare=true; setTimeout(()=>{ OV.spare=false; },0); } }
window.addEventListener("popstate",e=>{ if(!OV.st.length) return; const x=OV.st.pop(); e.stopImmediatePropagation(); x.shut(true); if(x.after) setTimeout(x.after,0); },true);
window.addEventListener("hashchange",()=>{ while(OV.st.length) OV.st.pop().shut(true); OV.spare=false; });
/* un link #/… dentro un pannello: prima si chiude il pannello (consumando la sua voce), poi si naviga → nessun «Indietro» a vuoto */
document.addEventListener("click",e=>{ const a=e.target.closest&&e.target.closest('a[href^="#"]'); if(!a||e.defaultPrevented||e.button>0||e.metaKey||e.ctrlKey) return;
  const box=a.closest("[data-ov]"); if(!box) return; const id=box.dataset.ov, top=OV.st[OV.st.length-1]; if(!top||top.id!==id||!top.pushed) return;
  e.preventDefault(); e.stopPropagation(); const h=a.getAttribute("href"); ovClose(id,()=>{ location.hash=h; }); },true);

/* ---- percentili: 5 fasce fisse (0–19 rosso · 20–39 arancio · 40–59 giallo · 60–79 verde chiaro · 80–100 verde) ---- */
function pctBand(v){ return v==null?0:v<20?1:v<40?2:v<60?3:v<80?4:5; }
function pctColor(v,neutral){ return neutral||v==null?"var(--neutral)":`var(--p${pctBand(v)})`; }
function pctMini(v){ if(v==null) return ""; return `<span class="pcb pmini q${pctBand(v)}"><span class="pct"><i style="width:${Math.max(3,v)}%;background:${pctColor(v)}"></i></span><b>${v}</b></span>`; }

/* ---- stati vuoti e di caricamento ---- */
function emptyBox(icn,title,sub,action){ return `<div class="empty">${typeof ico==="function"?ico(icn||"info","emi"):""}<b>${title}</b>${sub?`<span>${sub}</span>`:""}${action||""}</div>`; }
function skelRows(n,label){ let h=""; for(let i=0;i<(n||4);i++) h+=`<div class="skr"><i class="skb" style="width:${[62,80,70,54,74][i%5]}%"></i></div>`; return `<div class="skbox" role="status" aria-label="${label||"Caricamento"}">${label?`<span class="skl">${label}</span>`:""}${h}</div>`; }

/* ---- menu a tendina unico: ogni <select> chiuso diventa lo stesso pulsante (etichetta piccola + valore + ▾);
   si apre sempre nel foglio dal basso di sheet.js. Il <select> resta nel DOM (valori e onchange invariati). */
let DD_Q=false;
function ddEnhance(root){ DD_Q=false; (root||document).querySelectorAll("select:not([multiple]):not([data-native])").forEach(s=>{
  if(s.closest(".dsel,.secbar,.dd,.hubt,[data-native]")) return;
  const l=s.parentElement; let box, cap=document.createElement("span"); cap.className="seccap";
  if(l&&l.tagName==="LABEL"&&l.querySelectorAll("select,input,textarea,button").length===1){ box=l; [...l.childNodes].forEach(n=>{ if(n!==s) cap.appendChild(n); }); }
  else { box=document.createElement("span"); s.parentNode.insertBefore(box,s); box.appendChild(s); }
  const capT=cap.textContent.replace(/\u00a0/g," ").trim();
  if(!capT&&s.getAttribute("aria-label")&&!box.closest(".lbc,.ftop,.scsel")) cap.textContent=s.getAttribute("aria-label");
  box.classList.add("dsel","dd"); const has=cap.textContent.trim(); if(!has) box.classList.add("nocap");
  const w=document.createElement("span"); w.className="secw"; if(has) w.appendChild(cap); const v=document.createElement("b"); v.className="secv"; w.appendChild(v);
  box.insertBefore(w,s); const ch=document.createElement("span"); ch.className="secchev"; ch.setAttribute("aria-hidden","true"); ch.textContent="▾"; box.insertBefore(ch,s);
  ddSync(s); }); }
function ddSync(s){ const b=s.closest(".dd"); if(!b) return; const o=s.options[s.selectedIndex]; const v=b.querySelector(".secv"); if(v) v.textContent=o?o.textContent.trim():""; }
document.addEventListener("change",e=>{ if(e.target&&e.target.tagName==="SELECT") ddSync(e.target); },true);
document.addEventListener("input",e=>{ if(e.target&&e.target.tagName==="SELECT") ddSync(e.target); },true);
function ddQueue(){ if(DD_Q) return; DD_Q=true; Promise.resolve().then(()=>ddEnhance()); }
(function(){ const start=()=>{ ddEnhance(); new MutationObserver(ms=>{ for(const m of ms) for(const n of m.addedNodes) if(n.nodeType===1&&(n.tagName==="SELECT"||(n.querySelector&&n.querySelector("select")))){ ddQueue(); return; } }).observe(document.body,{childList:true,subtree:true}); };
  if(document.body) start(); else document.addEventListener("DOMContentLoaded",start); })();

/* ===== Fase 5 · foglio generico dal basso (xs*): stesso comportamento di sheet.js/ovPush (indietro lo chiude) ===== */
function xsOpen(id,title,body,foot){ let m=document.getElementById(id);
  if(!m){ m=document.createElement("div"); m.id=id; m.className="ssheet xsheet"; m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.tabIndex=-1;
    m.innerHTML=`<div class="ssh"><i class="ssgrab"></i><div class="ssht"><b class="xst"></b><button type="button" class="burger" aria-label="Chiudi" onclick="xsClose('${id}')">&#10005;</button></div></div><div class="ssb xsb"></div><div class="xsf"></div>`;
    document.body.appendChild(m); const k=document.createElement("div"); k.id=id+"-k"; k.className="dmask xsmask"; k.onclick=()=>xsClose(id); document.body.appendChild(k); }
  m.dataset.on="1"; xsSet(id,title,body,foot); document.body.classList.add("xsopen");
  requestAnimationFrame(()=>{ m.classList.add("open"); const k=document.getElementById(id+"-k"); if(k) k.classList.add("open"); });
  ovPush(id,()=>xsShut(id)); }
function xsSet(id,title,body,foot){ const m=document.getElementById(id); if(!m) return; if(title!=null) m.querySelector(".xst").textContent=title;
  if(body!=null){ const b=m.querySelector(".xsb"), t=b.scrollTop; b.innerHTML=body; b.scrollTop=t; }
  if(foot!=null){ const f=m.querySelector(".xsf"); f.innerHTML=foot; f.style.display=foot?"":"none"; } }
function xsIs(id){ const m=document.getElementById(id); return !!(m&&m.dataset.on); }
function xsShut(id){ ovForget(id); const m=document.getElementById(id); if(m){ m.classList.remove("open"); delete m.dataset.on; } const k=document.getElementById(id+"-k"); if(k) k.classList.remove("open");
  if(!document.querySelector(".xsheet[data-on]")) document.body.classList.remove("xsopen"); }
function xsClose(id,after){ ovDone(id,()=>xsShut(id),after); }
