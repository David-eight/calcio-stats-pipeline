"use strict";
/* ===== Menu a tendina personalizzati: ogni <select> si apre in un foglio dal basso =====
   Il <select> resta nel DOM (stile chiuso invariato, valore e onchange esistenti): intercettiamo l'apertura,
   mostriamo il foglio e alla scelta impostiamo il valore e lanciamo «change». Chiusura: sfondo, ✕, Esc, tasto Indietro di Android. */
const SSX={el:null, sel:null, pushed:false, pend:null};
function ssTitle(s){ if(s.getAttribute("aria-label")) return s.getAttribute("aria-label");
  const d=s.closest(".dsel,.secbar"); if(d){ const c=d.querySelector(".seccap"); if(c) return c.childNodes[0]?c.childNodes[0].textContent.trim():c.textContent.trim(); }
  const l=s.closest("label"); if(l){ let t=""; l.childNodes.forEach(n=>{ if(n.nodeType===3) t+=n.textContent; else if(n.nodeType===1&&n.tagName!=="SELECT"&&!n.classList.contains("sr")) t+=n.textContent; }); t=t.trim(); if(t) return t; }
  return "Scegli"; }
function ssIcon(o,title){ if(o.dataset.ic) return o.dataset.ic; const t=(o.textContent+" "+title).toLowerCase();
  return /giornata|calend|giorno|data/.test(t)?"cal":/partita| – /.test(t)?"ball":/serie|liga|league|premier|bundes|ligue|campionat|competiz|lig|mls|brasil|eredivisie|super|champ|primeira|segunda/.test(t)?"trophy":/ruolo|giocator|portier|difens|centrocamp|attacc/.test(t)?"user":/squadr/.test(t)?"shield":/quot|mercat|esito|over|under|1x2/.test(t)?"ticket":/ordin/.test(t)?"sort":/statist|media|per 90|\/90|%/.test(t)?"bars":/proie/.test(t)?"arrow":/preset|lista/.test(t)?"list":"list"; }
function ssRows(s){ const out=[]; let g=null;
  [...s.children].forEach(ch=>{ if(ch.tagName==="OPTGROUP"){ out.push({h:ch.label}); [...ch.children].forEach(o=>out.push({o})); } else if(ch.tagName==="OPTION") out.push({o:ch}); });
  return out; }
function ssOpen(s){ if(!s||s.disabled||s.multiple) return; SSX.sel=s; const title=ssTitle(s);
  let m=SSX.el; if(!m){ m=document.createElement("div"); m.id="ssheet"; m.className="ssheet"; m.setAttribute("role","dialog"); m.tabIndex=-1; m.setAttribute("aria-modal","true"); document.body.appendChild(m);
    const k=document.createElement("div"); k.id="ssmask"; k.className="dmask ssmask"; k.onclick=()=>ssClose(); document.body.appendChild(k); SSX.el=m;
    m.addEventListener("keydown",ssKey); }
  const rows=ssRows(s), n=rows.filter(r=>r.o).length;
  const body=rows.map(r=>{ if(r.h!=null) return `<div class="ssg">${esc(r.h)}</div>`; const o=r.o, on=o.selected, dis=o.disabled; const d=o.dataset.desc||o.title||"";
    return `<button type="button" class="ssr${on?" on":""}" role="option" aria-selected="${on}" ${dis?"disabled":""} data-v="${esc(o.value)}" data-i="${o.index}">${ico(ssIcon(o,title))}<span class="ssl"><b>${esc(o.textContent.trim())}</b>${d?`<small>${esc(d)}</small>`:""}</span>${on?`<span class="ssk" aria-hidden="true">✓</span>`:""}</button>`; }).join("");
  m.setAttribute("aria-label",title);
  m.innerHTML=`<div class="ssh"><i class="ssgrab"></i><div class="ssht"><b>${esc(title)}</b><button type="button" class="burger" onclick="ssClose()" aria-label="Chiudi">&#10005;</button></div>${n>12?`<label class="dsrch ssq">${ico("search")}<input type="search" placeholder="Cerca…" autocomplete="off" oninput="ssFilter(this.value)" aria-label="Cerca nell'elenco"></label>`:""}</div><div class="ssb" role="listbox">${body}</div>`;
  m.querySelectorAll(".ssr").forEach(b=>b.onclick=()=>ssPick(+b.dataset.i));
  document.body.classList.add("ssopen");
  requestAnimationFrame(()=>{ m.classList.add("open"); document.getElementById("ssmask").classList.add("open"); const a=m.querySelector(".ssr.on")||m.querySelector(".ssr:not([disabled])"); if(a){ a.scrollIntoView({block:"center"}); if(SSX.kb) a.focus({preventScroll:true}); else m.focus({preventScroll:true}); } SSX.kb=false; });
  try{ history.pushState(Object.assign({},history.state||{},{ss:1}),""); SSX.pushed=true; }catch(e){ SSX.pushed=false; } }
function ssFilter(q){ q=norm(q.trim()); const m=SSX.el; let lastH=null, any=false;
  m.querySelectorAll(".ssb > *").forEach(e=>{ if(e.classList.contains("ssg")){ if(lastH) lastH.style.display=any?"":"none"; lastH=e; any=false; return; } const hit=!q||norm(e.textContent).includes(q); e.style.display=hit?"":"none"; if(hit) any=true; });
  if(lastH) lastH.style.display=any?"":"none"; }
function ssShut(){ const m=SSX.el; if(!m) return; m.classList.remove("open"); const k=document.getElementById("ssmask"); if(k) k.classList.remove("open"); document.body.classList.remove("ssopen"); const s=SSX.sel; SSX.sel=null; if(s&&s.focus) try{ s.focus({preventScroll:true}); }catch(e){} return s; }
function ssApply(s,i){ if(!s||i==null||s.selectedIndex===i) return; s.selectedIndex=i; s.dispatchEvent(new Event("input",{bubbles:true})); s.dispatchEvent(new Event("change",{bubbles:true})); }
function ssPick(i){ const s=SSX.sel; if(SSX.pushed){ SSX.pend=[s,i]; SSX.pushed=false; history.back(); } else { ssShut(); ssApply(s,i); } }
function ssClose(){ if(!SSX.sel) return; if(SSX.pushed){ SSX.pend=null; SSX.pushed=false; history.back(); } else ssShut(); }
window.addEventListener("popstate",e=>{ if(!SSX.sel) return; e.stopImmediatePropagation(); const p=SSX.pend; SSX.pend=null; SSX.pushed=false; ssShut(); if(p) setTimeout(()=>ssApply(p[0],p[1]),0); },true);
window.addEventListener("hashchange",()=>{ if(SSX.sel){ SSX.pushed=false; ssShut(); } });
function ssKey(e){ const m=SSX.el; const items=[...m.querySelectorAll(".ssr:not([disabled])")].filter(b=>b.style.display!=="none");
  if(e.key==="Escape"){ e.preventDefault(); ssClose(); return; }
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){ e.preventDefault(); let i=items.indexOf(document.activeElement); i=e.key==="ArrowDown"?Math.min(items.length-1,i+1):Math.max(0,i-1); if(items[i]) items[i].focus(); }
  if(e.key==="Home"&&items[0]){ e.preventDefault(); items[0].focus(); } if(e.key==="End"&&items.length){ e.preventDefault(); items[items.length-1].focus(); }
  if(e.key==="Tab"){ const f=[...m.querySelectorAll("button:not([disabled]),input")].filter(b=>b.offsetParent); if(!f.length) return; const a=f.indexOf(document.activeElement); if(e.shiftKey&&a<=0){ e.preventDefault(); f[f.length-1].focus(); } else if(!e.shiftKey&&a===f.length-1){ e.preventDefault(); f[0].focus(); } } }
/* intercetta l'apertura nativa */
const ssOK=s=>s&&s.tagName==="SELECT"&&!s.multiple&&!s.disabled&&!s.closest("[data-native]");
document.addEventListener("mousedown",e=>{ const s=e.target; if(ssOK(s)){ e.preventDefault(); } },true);
document.addEventListener("pointerdown",e=>{ const s=e.target; if(ssOK(s)&&e.pointerType!=="mouse"){ e.preventDefault(); } },true);
document.addEventListener("click",e=>{ const s=e.target; if(ssOK(s)){ e.preventDefault(); ssOpen(s); } },true);
document.addEventListener("keydown",e=>{ const s=e.target; if(ssOK(s)&&(e.key==="Enter"||e.key===" "||e.key==="ArrowDown"||e.key==="ArrowUp"||(e.altKey&&e.key==="ArrowDown"))){ e.preventDefault(); SSX.kb=true; ssOpen(s); } },true);
