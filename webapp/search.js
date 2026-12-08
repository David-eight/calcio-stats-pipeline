"use strict";
/* ===== Ricerca in alto: giocatori + squadre (tutte le competizioni) =====
   - squadre: indice compatto search_teams.js (Top 5 + UEFA + altre leghe), unito alle squadre già caricate
   - ricerca senza accenti, per prefisso del nome o di una parola, sottostringa e piccola tolleranza agli errori di battitura
   - risultati divisi in «Squadre» e «Giocatori», con filtro segmentato Tutti / Giocatori / Squadre */
(function(){
const SRCH_CSS=`
.qres .qsf{display:flex;gap:2px;margin:8px 8px 4px;padding:3px;background:var(--bg);border:1px solid var(--line);border-radius:10px;position:sticky;top:0;z-index:1}
.qres .qsf button{flex:1 1 0;min-width:0;border:0;background:transparent;color:var(--muted);border-radius:7px;padding:6px 4px;font:inherit;font-size:13px;cursor:pointer;min-height:34px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.qres .qsf button.on{background:var(--panel);color:var(--text);font-weight:600;box-shadow:0 0 0 1px var(--line)}
.qres .qsf button span{opacity:.75;font-weight:400;font-variant-numeric:tabular-nums}
.qres .qgh{padding:8px 12px 4px;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);font-weight:650;border-bottom:1px solid var(--line)}
.qres a.qr{display:flex;align-items:center;gap:10px;justify-content:flex-start;padding:7px 12px;min-height:48px}
.qres a.qr .crest{flex:none}
.qres .qrt{min-width:0;flex:1;display:flex;flex-direction:column;line-height:1.3}
.qres .qrt b{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.qres .qrt small{color:var(--muted);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* su schermi stretti il campo è ~175px: il pannello risultati usa quasi tutta la larghezza dello schermo */
@media (max-width:760px){ .search .qres{position:fixed;left:8px;right:8px;top:calc(var(--srch-top,54px) + 4px);z-index:40;box-shadow:0 12px 30px rgba(0,0,0,.45)} }
/* pannello risultati portato in <body>: fuori dal contesto di sovrapposizione dell'header (z-index 5), sopra le barre sticky della pagina (#hubsec 6) e sotto la barra inferiore (30) */
.qmask{position:fixed;left:0;right:0;z-index:29;background:var(--bg);display:none}
#qres.qport{position:fixed;left:8px;right:8px;top:calc(var(--srch-top,54px) + 4px);bottom:calc(var(--srch-bot,0px) + 6px);max-height:none;z-index:29;box-shadow:0 12px 30px rgba(0,0,0,.45)}
#qres.qport.qdesk{bottom:auto;max-height:min(70vh,640px)}
#qres.qport.qempty{bottom:auto;border:0;box-shadow:none;background:transparent}
.qres .qnone{padding:12px;color:var(--muted);font-size:13px}
`;
const st=document.createElement("style"); st.id="srch-css"; st.textContent=SRCH_CSS; document.head.appendChild(st);

const oldQ=document.getElementById("q"); if(!oldQ) return;
const Q=oldQ.cloneNode(true); oldQ.parentNode.replaceChild(Q,oldQ);   // toglie il vecchio listener «solo giocatori»
Q.placeholder="Cerca giocatori o squadre"; Q.setAttribute("aria-label","Cerca giocatori o squadre");
Q.setAttribute("autocomplete","off"); Q.setAttribute("autocapitalize","off"); Q.setAttribute("spellcheck","false");
const box=document.getElementById("qres");
let FILT="all";

const snorm=s=>String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim();
/* distanza di Damerau (con trasposizioni di lettere adiacenti, es. «juventsu» → Juventus) ≤ max */
function near(a,b,max){ if(Math.abs(a.length-b.length)>max) return false; const n=a.length,m=b.length; const d=Array.from({length:n+1},()=>new Array(m+1).fill(0));
  for(let i=0;i<=n;i++) d[i][0]=i; for(let j=0;j<=m;j++) d[0][j]=j;
  for(let i=1;i<=n;i++){ let best=Infinity; for(let j=1;j<=m;j++){ const c=a[i-1]===b[j-1]?0:1;
      d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+c);
      if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1]) d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1);
      if(d[i][j]<best) best=d[i][j]; } if(best>max) return false; }
  return d[n][m]<=max; }
/* punteggio: 0 esatto · 1 prefisso · 2 prefisso di parola · 3 sottostringa · 4 quasi-prefisso (1 errore, trasposizioni incluse) · -1 nessuno */
function score(keys,q){ let best=-1;
  for(const k of keys){ if(!k) continue; let s=-1;
    if(k===q) s=0; else if(k.startsWith(q)) s=1; else if(k.split(" ").some(w=>w.startsWith(q))) s=2; else if(k.includes(q)) s=3;
    else if(q.length>=5&&k[0]===q[0]){ const max=1; const ws=k.split(" ");
      const cand=[k.slice(0,q.length),k.slice(0,q.length+1)].concat(ws.map(w=>w.slice(0,q.length)),ws.map(w=>w.slice(0,q.length+1)));
      if(cand.some(c=>c.length>=q.length-max&&near(c,q,max))) s=4; }
    if(s>=0&&(best<0||s<best)) best=s; }
  return best; }

/* --- indici --- */
let TIDX=null, TIDX_N=-1;
function teamIndex(){ const base=window.SRCH_TEAMS||[]; const nT=Object.keys(TEAMS).length;
  if(TIDX&&TIDX_N===nT) return TIDX; const m=new Map();
  base.forEach(r=>m.set(+r[0],{id:+r[0],n:r[1],sn:r[2]||r[1],col:r[3]||"",lg:r[4]||""}));
  const UEFA=typeof UEFA_IDS!=="undefined"?UEFA_IDS:new Set([42,73,10216]);
  const byOrig=new Map(); m.forEach(t=>{ if(t.id<1e8) byOrig.set(t.id,t); });
  for(const id in TEAMS){ const t=TEAMS[id], L=LEAGUE_OF[id]||{}; const tid=+id;
    if(m.has(tid)) continue;
    if(UEFA.has(L.id)&&t.o&&byOrig.has(+t.o)){ const d=byOrig.get(+t.o); if(L.n&&!d.lg.includes(L.n)) d.lg=(d.lg?d.lg+" · ":"")+L.n; continue; }
    const e={id:tid,n:t.n,sn:t.sn||t.n,col:t.col||"",lg:L.n||""}; m.set(tid,e); if(tid<1e8) byOrig.set(tid,e); }
  TIDX=[...m.values()].map(t=>Object.assign(t,{k:[snorm(t.n),snorm(t.sn),snorm(t.lg)]})); TIDX_N=nT; return TIDX; }
let PIDX=null, PIDX_N=-1;
function playerIndex(){ const n=Object.keys(D.P).length; if(PIDX&&PIDX_N===n) return PIDX;
  PIDX=Object.entries(D.P).map(([id,p])=>[id,p,snorm(p.n)]); PIDX_N=n; return PIDX; }

function findTeams(q){ return teamIndex().map(t=>[score(t.k.slice(0,2),q),t]).filter(x=>x[0]>=0)
  .sort((a,b)=>a[0]-b[0]||(a[1].id<1e8?0:1)-(b[1].id<1e8?0:1)||a[1].n.localeCompare(b[1].n,"it")).map(x=>x[1]); }
function findPlayers(q){ return playerIndex().map(x=>[score([x[2]],q),x]).filter(x=>x[0]>=0)
  .sort((a,b)=>a[0]-b[0]||(sv(b[1][1],"min")||0)-(sv(a[1][1],"min")||0)).map(x=>x[1]); }

const teamCrest=(t,s)=>typeof crest==="function"?crest(t.sn||t.n,t.col,s):"";
function render(){
  const q=snorm(Q.value); if(q.length<2){ box.style.display="none"; box.innerHTML=""; syncPortal(); return; }
  const T=findTeams(q), P=findPlayers(q);
  const limT=FILT==="t"?20:5, limP=FILT==="p"?20:8;
  const seg=`<div class="qsf" role="tablist" aria-label="Tipo di risultato">${[["all","Tutti",T.length+P.length],["p","Giocatori",P.length],["t","Squadre",T.length]].map(([k,l,n])=>`<button type="button" role="tab" aria-selected="${FILT===k}" class="${FILT===k?"on":""}" data-f="${k}">${l} <span>${n}</span></button>`).join("")}</div>`;
  let h="";
  if(FILT!=="p"&&T.length) h+=`<div class="qgh">Squadre</div>`+T.slice(0,limT).map(t=>`<a class="qr" href="#/t/${t.id}">${teamCrest(t,30)}<span class="qrt"><b>${esc(t.n)}</b><small>${esc(t.lg)}</small></span></a>`).join("");
  if(FILT!=="t"&&P.length) h+=`<div class="qgh">Giocatori</div>`+P.slice(0,limP).map(([id,p])=>{ const t=TEAMS[p.t]||{}; const L=LEAGUE_OF[p.t];
    return `<a class="qr" href="#/p/${id}">${teamCrest({sn:t.sn||t.n,col:t.col},30)}<span class="qrt"><b>${esc(p.n)}</b><small>${esc([t.sn||t.n,L&&L.n].filter(Boolean).join(" · "))}</small></span></a>`; }).join("");
  if(!h) h=`<div class="qnone">${FILT==="t"?"Nessuna squadra trovata":FILT==="p"?"Nessun giocatore trovato":"Nessun risultato"}</div>`;
  box.innerHTML=seg+h; box.style.display="block"; syncPortal();
}
const PORT=document.createElement("div"); PORT.id="qmask"; PORT.className="qmask"; PORT.setAttribute("aria-hidden","true"); document.body.appendChild(PORT);
const HOME=box.parentNode;
const mobile=()=>window.matchMedia("(max-width:760px)").matches;
function fitBox(){ const t=document.querySelector("header.top"); const top=t?Math.round(t.getBoundingClientRect().bottom):54; document.documentElement.style.setProperty("--srch-top",top+"px");
  const bn=document.querySelector(".bn"); let bot=0; if(bn){ const r=bn.getBoundingClientRect(); if(r.height>0&&getComputedStyle(bn).display!=="none") bot=Math.max(0,Math.round(innerHeight-r.top)); }
  const vv=window.visualViewport; if(vv){ const kb=Math.round(innerHeight-(vv.height+vv.offsetTop)); if(kb>bot) bot=kb; }
  document.documentElement.style.setProperty("--srch-bot",bot+"px");
  PORT.style.top=top+"px"; PORT.style.bottom=bot+"px";
  if(!mobile()){ const r=HOME.getBoundingClientRect(); box.style.top=Math.round(r.bottom+6)+"px"; box.style.left=Math.round(r.left)+"px"; box.style.width=Math.round(r.width)+"px"; box.style.right="auto"; }
  else { box.style.top=box.style.left=box.style.width=box.style.right=""; } }
function syncPortal(){ const srchOn=document.querySelector("header.top").classList.contains("srch"); const open=mobile()?((box.style.display==="block")||srchOn):(box.style.display==="block");
  if(open){ /* sempre in fondo al <body>: a parità di z-index (29) sta sopra la barra schedina (29) e sotto la barra inferiore (30) */
    if(PORT.nextSibling) document.body.appendChild(PORT);
    if(box.parentNode!==document.body) box.setAttribute("data-ov","srch");
    if(box.nextSibling||box.parentNode!==document.body) document.body.appendChild(box); box.classList.add("qport"); box.classList.toggle("qdesk",!mobile()); box.classList.toggle("qempty",snorm(Q.value).length<2); PORT.style.display=mobile()?"block":"none"; fitBox(); document.body.classList.add("qopen"); }
  else { if(box.parentNode!==HOME) HOME.appendChild(box); box.classList.remove("qport","qempty","qdesk"); PORT.style.display="none"; document.body.classList.remove("qopen"); } }
function placeBox(){ fitBox(); }
Q.addEventListener("input",()=>{ placeBox(); render(); });
Q.addEventListener("focus",()=>{ placeBox(); if(snorm(Q.value).length>=2&&box.style.display==="none") render(); });
Q.addEventListener("keydown",e=>{ if(e.key==="Escape"){ box.style.display="none"; syncPortal(); Q.blur(); } if(e.key==="Enter"){ const a=box.querySelector("a.qr"); if(a&&box.style.display!=="none"){ box.style.display="none"; syncPortal(); location.hash=a.getAttribute("href"); } } });
box.addEventListener("mousedown",e=>{ if(e.target.closest(".qsf")) e.preventDefault(); });   // non togliere il focus dal campo
box.addEventListener("click",e=>{ e.stopPropagation(); const b=e.target.closest(".qsf button"); if(b){ FILT=b.dataset.f; render(); Q.focus({preventScroll:true}); return; }
  if(e.target.closest("a.qr")){ box.style.display="none"; syncPortal(); } });
document.addEventListener("click",e=>{ if(e.target.closest(".search")||e.target.closest("#qres")) return; box.style.display="none"; if(e.target===PORT&&typeof srchClose==="function") srchClose(); syncPortal(); });
PORT.addEventListener("touchmove",e=>e.preventDefault(),{passive:false});
const onVV=()=>{ if(box.classList.contains("qport")) fitBox(); };
window.addEventListener("resize",onVV); window.addEventListener("scroll",onVV,{passive:true});
if(window.visualViewport){ visualViewport.addEventListener("resize",onVV); visualViewport.addEventListener("scroll",onVV); }
new MutationObserver(syncPortal).observe(document.querySelector("header.top"),{attributes:true,attributeFilter:["class"]});
new MutationObserver(()=>{ if(box.style.display!=="block") syncPortal(); }).observe(box,{attributes:true,attributeFilter:["style"]});
})();
