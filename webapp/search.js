"use strict";
/* ===== Ricerca in alto: giocatori + squadre (tutte le competizioni) =====
   - squadre: indice compatto search_teams.js (Top 5 + UEFA + altre leghe), unito alle squadre già caricate
   - ricerca senza accenti, per prefisso del nome o di una parola, sottostringa e piccola tolleranza agli errori di battitura
   - risultati divisi in «Squadre» e «Giocatori», con filtro segmentato Tutti / Giocatori / Squadre */
(function(){
const SRCH_CSS=`
.qres .qsf{display:flex;gap:2px;margin:8px 8px 4px;padding:3px;background:var(--bg);border:1px solid var(--line);border-radius:10px;position:sticky;top:0;z-index:1}
.qres .qsf button{flex:1 1 0;min-width:0;border:0;background:transparent;color:var(--muted);border-radius:7px;padding:6px 4px;font:inherit;font-size:12.5px;cursor:pointer;min-height:34px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.qres .qsf button.on{background:var(--panel);color:var(--text);font-weight:600;box-shadow:0 0 0 1px var(--line)}
.qres .qsf button span{opacity:.75;font-weight:400;font-variant-numeric:tabular-nums}
.qres .qgh{padding:8px 12px 4px;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);font-weight:650;border-bottom:1px solid var(--line)}
.qres a.qr{display:flex;align-items:center;gap:10px;justify-content:flex-start;padding:7px 12px;min-height:46px}
.qres a.qr .crest{flex:none}
.qres .qrt{min-width:0;flex:1;display:flex;flex-direction:column;line-height:1.3}
.qres .qrt b{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.qres .qrt small{color:var(--muted);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* su schermi stretti il campo è ~175px: il pannello risultati usa quasi tutta la larghezza dello schermo */
@media (max-width:760px){ .search .qres{position:fixed;left:8px;right:8px;top:calc(var(--srch-top,54px) + 4px);max-height:calc(100vh - var(--srch-top,54px) - 80px);z-index:40;box-shadow:0 12px 30px rgba(0,0,0,.45)} }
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
  const q=snorm(Q.value); if(q.length<2){ box.style.display="none"; box.innerHTML=""; return; }
  const T=findTeams(q), P=findPlayers(q);
  const limT=FILT==="t"?20:5, limP=FILT==="p"?20:8;
  const seg=`<div class="qsf" role="tablist" aria-label="Tipo di risultato">${[["all","Tutti",T.length+P.length],["p","Giocatori",P.length],["t","Squadre",T.length]].map(([k,l,n])=>`<button type="button" role="tab" aria-selected="${FILT===k}" class="${FILT===k?"on":""}" data-f="${k}">${l} <span>${n}</span></button>`).join("")}</div>`;
  let h="";
  if(FILT!=="p"&&T.length) h+=`<div class="qgh">Squadre</div>`+T.slice(0,limT).map(t=>`<a class="qr" href="#/t/${t.id}">${teamCrest(t,30)}<span class="qrt"><b>${esc(t.n)}</b><small>${esc(t.lg)}</small></span></a>`).join("");
  if(FILT!=="t"&&P.length) h+=`<div class="qgh">Giocatori</div>`+P.slice(0,limP).map(([id,p])=>{ const t=TEAMS[p.t]||{}; const L=LEAGUE_OF[p.t];
    return `<a class="qr" href="#/p/${id}">${teamCrest({sn:t.sn||t.n,col:t.col},30)}<span class="qrt"><b>${esc(p.n)}</b><small>${esc([t.sn||t.n,L&&L.n].filter(Boolean).join(" · "))}</small></span></a>`; }).join("");
  if(!h) h=`<div class="qnone">${FILT==="t"?"Nessuna squadra trovata":FILT==="p"?"Nessun giocatore trovato":"Nessun risultato"}</div>`;
  box.innerHTML=seg+h; box.style.display="block";
}
function placeBox(){ const t=document.querySelector("header.top"); if(t) document.documentElement.style.setProperty("--srch-top",Math.round(t.getBoundingClientRect().bottom)+"px"); }
Q.addEventListener("input",()=>{ placeBox(); render(); });
Q.addEventListener("focus",()=>{ placeBox(); if(snorm(Q.value).length>=2&&box.style.display==="none") render(); });
Q.addEventListener("keydown",e=>{ if(e.key==="Escape"){ box.style.display="none"; Q.blur(); } if(e.key==="Enter"){ const a=box.querySelector("a.qr"); if(a&&box.style.display!=="none"){ box.style.display="none"; location.hash=a.getAttribute("href"); } } });
box.addEventListener("mousedown",e=>{ if(e.target.closest(".qsf")) e.preventDefault(); });   // non togliere il focus dal campo
box.addEventListener("click",e=>{ e.stopPropagation(); const b=e.target.closest(".qsf button"); if(b){ FILT=b.dataset.f; render(); Q.focus({preventScroll:true}); return; }
  if(e.target.closest("a.qr")) box.style.display="none"; });
document.addEventListener("click",e=>{ if(!e.target.closest(".search")) box.style.display="none"; });
})();
