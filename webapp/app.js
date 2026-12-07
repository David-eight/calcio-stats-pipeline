"use strict";
// Indirizzo predefinito del file dati aggiornato (GitHub Pages). Se non raggiungibile si usano i dati inclusi.
const DEFAULT_URL = "https://david-eight.github.io/calcio-stats-data/app_data.json";
let D = window.APP_DATA, K = {}, TEAMS = {}, LEAGUE_OF = {};
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const GRP = {P:"Portieri",D:"Difensori",C:"Centrocampisti",A:"Attaccanti"};
const ND = '<span class="nd">n.d.</span>';

function init(data){
  D = data; K = {}; TEAMS = {}; LEAGUE_OF = {}; IDX = null; CAT = null; for(const k in POOL) delete POOL[k];
  D.keys.forEach((k,i)=>K[k]=i);
  D.L.forEach(L=>L.t.forEach(t=>{TEAMS[t.id]=t; LEAGUE_OF[t.id]=L;}));
  if(typeof xAfterInit==="function") xAfterInit();
  $("#foot").innerHTML = `Dati: ${esc(D.meta.fonte)} · aggiornati il ${esc(D.meta.agg)} (ora di Roma) · uso personale. <a href="#/info" style="color:var(--acc)">Metodo, formule e copertura</a>`;
  route();
}
let FAMAP=null;
function faOf(p){ if(typeof FA==="undefined"||!FA) return null; if(!FAMAP){ FAMAP=new Map(); Object.values(FA.PJ).forEach(x=>{ if(x.fm&&D.P[x.fm]) FAMAP.set(D.P[x.fm],x); }); } return FAMAP.get(p)||null; }
function sv(p,k){ if(k[1]==="_"&&k[0]==="f"){ const f=faOf(p); if(!f) return null; if(k==="f_bon90"){ const m=f.p90&&f.p90.min; return m&&f.pv?Math.round(f.bon/m*90*100)/100:null; } const v=f[k.slice(2)]; return v==null?null:v; }
  if(!p.v) return null; if(k.charCodeAt(k.length-1)===126){ const v=sv(p,k.slice(0,-1)), m=sv(p,"min"); return v==null||!m?null:Math.round(v/m*90*1000)/1000; }
  const i=K[k]; const x=p.v[i]; return x===undefined?null:x; }
function fmt(x,f){
  if(x==null||x===""||Number.isNaN(x)) return ND;
  if(f==="i") return Math.round(x).toLocaleString("it-IT");
  if(f==="p") return (Math.round(x*10)/10).toLocaleString("it-IT")+"%";
  const d = f==="d1"?1:f==="d3"?3:2; return Number(x).toLocaleString("it-IT",{minimumFractionDigits:d,maximumFractionDigits:d});
}
function age(b){ if(!b) return null; const d=new Date(b), n=new Date(); let a=n.getFullYear()-d.getFullYear(); if(n<new Date(n.getFullYear(),d.getMonth(),d.getDate())) a--; return a; }
function dateIt(b){ if(!b) return null; const [y,m,d]=b.split("-"); return `${d}/${m}/${y}`; }
function info(t){ return t?`<i class="info" data-tip="${esc(t)}">i</i>`:""; }

/* ---------- Avatar senza volto, generato dal codice giocatore ---------- */
function rnd(seed){ let s = seed>>>0 || 1; return ()=>{ s^=s<<13; s>>>=0; s^=s>>17; s^=s<<5; s>>>=0; return (s%10000)/10000; }; }
function avatar(id,p){
  const r = rnd(id*2654435761), t = TEAMS[p.t]||{}; const shirt = t.col || `hsl(${Math.floor(r()*360)},55%,45%)`;
  const bgH = Math.floor(r()*360), skin = ["#c99a7a","#a8775a","#7a5238","#e0b896","#5b3a26","#d3a585"][Math.floor(r()*6)];
  const hairC = ["#1d1a18","#3b2a1e","#6b4a2e","#c9a45c","#2a2a2a","#8a5a3a"][Math.floor(r()*6)];
  const hs = Math.floor(r()*5), neck = 14+Math.floor(r()*6), headR = 30+Math.floor(r()*6);
  let hair = "";
  if(hs===0) hair = `<path d="M${100-headR} 78 a${headR} ${headR} 0 0 1 ${headR*2} 0 q-8 -14 -${headR} -16 q-${headR-6} 2 -${headR} 16z" fill="${hairC}"/>`;
  if(hs===1) hair = `<path d="M${100-headR-2} 84 a${headR+2} ${headR+4} 0 0 1 ${headR*2+4} 0 l0 -6 q-${headR} -26 -${headR*2+4} 0z" fill="${hairC}"/>`;
  if(hs===2) hair = `<circle cx="100" cy="66" r="${headR+6}" fill="${hairC}"/>`;
  if(hs===3) hair = `<path d="M${100-headR+4} 62 q${headR-4} -18 ${headR*2-8} 0 q-${headR-4} -8 -${headR*2-8} 0z" fill="${hairC}"/>`;
  return `<svg viewBox="0 0 200 200" role="img" aria-label="Avatar generico senza volto">
  <defs><linearGradient id="g${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${bgH},28%,34%)"/><stop offset="1" stop-color="hsl(${(bgH+40)%360},30%,22%)"/></linearGradient></defs>
  <rect width="200" height="200" fill="url(#g${id})"/>
  <path d="M30 200 q8 -62 70 -66 q62 4 70 66z" fill="${shirt}"/>
  <path d="M88 134 l12 16 l12 -16" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="3"/>
  <rect x="${100-neck/2}" y="104" width="${neck}" height="${26}" rx="5" fill="${skin}"/>
  ${hs===2?hair:""}<ellipse cx="100" cy="80" rx="${headR-3}" ry="${headR}" fill="${skin}"/>${hs!==2?hair:""}
  <text x="100" y="186" text-anchor="middle" font-size="26" font-weight="700" fill="rgba(255,255,255,.85)" font-family="system-ui">${p.sh||""}</text></svg>`;
}

/* ---------- Campo ---------- */
function pitch(w,h,inner){ // campo orizzontale 105x68 in coordinate
  return `<svg viewBox="-2 -2 109 72" width="100%" style="display:block">
  <rect x="0" y="0" width="105" height="68" rx="1.5" fill="#22303f" stroke="#40536b" stroke-width=".4"/>
  ${inner}
  <g fill="none" stroke="rgba(220,232,245,.28)" stroke-width=".35">
   <rect x="0" y="0" width="105" height="68"/><line x1="52.5" y1="0" x2="52.5" y2="68"/><circle cx="52.5" cy="34" r="9.15"/>
   <rect x="0" y="13.84" width="16.5" height="40.32"/><rect x="88.5" y="13.84" width="16.5" height="40.32"/>
   <rect x="0" y="24.84" width="5.5" height="18.32"/><rect x="99.5" y="24.84" width="5.5" height="18.32"/>
   <path d="M16.5 26.7 a9.15 9.15 0 0 1 0 14.6"/><path d="M88.5 26.7 a9.15 9.15 0 0 0 0 14.6"/></g></svg>`;
}
function heatSvg(hm){
  const W=12,H=8,cw=105/W,ch=68/H; let s="";
  const col = v => { const t=v/9; return `rgba(${Math.round(80+175*t)},${Math.round(160+40*(1-t))},${Math.round(255-200*t)},${0.08+0.75*t})`; };
  for(let y=0;y<H;y++) for(let x=0;x<W;x++){ const v=+hm[y*W+x]; if(v>0) s+=`<rect x="${x*cw-1}" y="${y*ch-1}" width="${cw+2}" height="${ch+2}" fill="${col(v)}"/>`; }
  return pitch(0,0,`<defs><filter id="bl" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="3.2"/></filter><clipPath id="cp"><rect width="105" height="68"/></clipPath></defs><g clip-path="url(#cp)"><g filter="url(#bl)">${s}</g></g>`);
}
function posSvg(pp){
  const mx = Math.max(...pp.map(x=>x[2]),1);
  const dots = pp.map(x=>{ // right: 0..1 laterale, top: 0..1 (0 = porta avversaria). Campo orizzontale: attacco a destra
    const X = (1-x[4])*105, Y = x[3]*68, r = 3+5*(x[2]/mx);
    return `<circle cx="${X}" cy="${Y}" r="${r}" fill="var(--acc)" fill-opacity="${0.35+0.6*(x[2]/mx)}"/><text x="${X}" y="${Y+1.3}" font-size="3.6" text-anchor="middle" fill="#0b1420" font-weight="700">${esc(x[0])}</text>`;}).join("");
  return pitch(0,0,dots);
}
function shotSvg(sm){
  const C=["#3fbf7f","#5aa9ff","#a2afc1","#f2c46d"];
  const dots = sm.map(s=>`<circle cx="${s[0]}" cy="${s[1]}" r="${1+Math.sqrt(s[2]/100)*4.5}" fill="${C[s[3]]}" fill-opacity="${s[3]===0?.95:.6}" stroke="${s[3]===0?"#fff":"none"}" stroke-width=".3"><title>xG ${(s[2]/100).toFixed(2)}</title></circle>`).join("");
  return `<svg viewBox="50 -2 57 72" width="100%" style="display:block"><rect x="52.5" y="0" width="52.5" height="68" fill="#22303f"/>
  <g fill="none" stroke="rgba(220,232,245,.28)" stroke-width=".35"><rect x="52.5" y="0" width="52.5" height="68"/><rect x="88.5" y="13.84" width="16.5" height="40.32"/><rect x="99.5" y="24.84" width="5.5" height="18.32"/><path d="M88.5 26.7 a9.15 9.15 0 0 0 0 14.6"/><path d="M52.5 24.85 a9.15 9.15 0 0 1 0 18.3"/></g>${dots}</svg>
  <div class="legend"><span><i style="background:${C[0]}"></i>Gol</span><span><i style="background:${C[1]}"></i>Parato</span><span><i style="background:${C[2]}"></i>Fuori</span><span><i style="background:${C[3]}"></i>Murato</span><span>Dimensione = xG</span></div>`;
}
function radarSvg(vals,labels){
  const n=labels.length, cx=150, cy=135, R=95; const pt=(i,v)=>{const a=-Math.PI/2+i*2*Math.PI/n; return [cx+Math.cos(a)*R*v, cy+Math.sin(a)*R*v];};
  let g=""; [0.25,.5,.75,1].forEach(f=>{g+=`<polygon points="${labels.map((_,i)=>pt(i,f).join(",")).join(" ")}" fill="none" stroke="#3a4a61" stroke-width="1"/>`;});
  labels.forEach((l,i)=>{const [x,y]=pt(i,1); g+=`<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="#3a4a61"/>`;
    const [lx,ly]=pt(i,1.2); const v=vals[i]; g+=`<text x="${lx}" y="${ly}" font-size="10.5" fill="#c7d1de" text-anchor="${lx<cx-5?"end":lx>cx+5?"start":"middle"}" dominant-baseline="middle">${esc(l)} <tspan fill="#5aa9ff" font-weight="700">${v==null?"n.d.":v}</tspan></text>`;});
  const poly = labels.map((_,i)=>pt(i,(vals[i]||0)/100).join(",")).join(" ");
  return `<svg viewBox="-70 0 440 270" width="100%">${g}<polygon points="${poly}" fill="rgba(90,169,255,.28)" stroke="#5aa9ff" stroke-width="2"/></svg>`;
}

/* ---------- Viste ---------- */
let SECTION="", SQV="l";
function route(){ _route(); if(typeof slipBadge==="function") slipBadge(); hubDup(); if(typeof lbAfterRoute==="function") lbAfterRoute(); bnavUpdate(); segCenter(); const a=$("#app"); a.classList.remove("fade"); void a.offsetWidth; a.classList.add("fade"); }
function hubDup(){ const v=location.hash.replace(/^#\/?/,"").split("/")[0]; if(["t","p","m","info","bet"].includes(v)) return; if(!["comp","analisi","scommesse"].includes(SECTION)) return;
  const f=$("#app").firstElementChild; if(f&&f.tagName==="H2") f.classList.add("hubdup"); }
function _route(){
  const h = location.hash.replace(/^#\/?/,"").split("/");
  window.scrollTo(0,0);
  drawer(false);
  if(typeof xRoute==="function"&&xRoute(h)) return;
  if(h[0]==="l"){ SQV="l"; const L=D.L.find(l=>l.id===(+h[1]||CURL))||D.L[0]; subnav("comp",L.id); viewLeague(L.id); return setLeagueChip(L.id,"l",true); }
  if(h[0]==="t"){ SQV="l"; subnav("comp",(LEAGUE_OF[+h[1]]||D.L[0]).id); return viewTeam(+h[1],h[2]); }
  if(h[0]==="r"){ SQV="r"; const L=D.L.find(l=>l.id===(+h[1]||CURL))||D.L[0]; subnav("comp",L.id); viewResults(L.id,h[2]); return setLeagueChip(L.id,"r",true); }
  if(h[0]==="tg"||h[0]==="g"||h[0]==="grafici"){ location.replace("#/"); return; }
  if(h[0]==="tc"){ SQV="l"; subnav("analisi"); return viewTeamCompare(h[1]||"",h[2]||""); }
  if(h[0]==="m"){ subnav(MD.M[h[1]]||!(typeof BD!=="undefined"&&BD&&BD.U[h[1]])?"comp":"scommesse",MLEAGUE[h[1]]); return viewMatch(h[1],h[2]); }
  if(h[0]==="bet"){ if(h[2]) SEGS.bet=h[2]; subnav("scommesse"); return viewBets(h[1]||null); }
  if(h[0]==="p"){ const p=D.P[h[1]]; subnav("comp", p&&LEAGUE_OF[p.t]?LEAGUE_OF[p.t].id:0); return viewPlayer(h[1],h[2]); }
  if(h[0]==="info"){ subnav(""); return viewInfo(); }
  if(h[0]==="schedina"){ subnav("scommesse"); return typeof viewSlip==="function"?viewSlip():viewBets(); }
  if(h[0]==="best"||h[0]==="cp"){ if(typeof BS!=="undefined") BS.view=h[0]==="cp"?"cmp":"rank"; subnav("analisi"); return viewBest(); }
  if(h[0]==="c"){ subnav("analisi"); return viewCompare(h[1]||"", h[2]||""); }
  if(h[0]==="gioc"){ const L=D.L.find(l=>l.id===+h[1])||LBY[CURL]&&D.L.find(l=>l.id===CURL)||D.L[0]; subnav("comp",L.id); return viewPlayersHome(L.id); }
  if(h[0]==="fanta"){ subnav("fanta"); return viewFanta(h[1]||"prob", h.slice(2)); }
  /* Panoramica = pagina iniziale di Campionati (#/ e #/pan/<lega>); per le competizioni extra va alla classifica */
  let pl=+h[1]||CURL||+(localStorage.getItem("cs_lastl")||0)||D.L[0].id; if(!D.L.find(l=>l.id===pl&&!l.x)){ if(isTop5(pl)===false&&(LBY[pl]||xInfo(pl))){ location.replace("#/l/"+pl); return; } pl=D.L[0].id; }
  subnav("comp",pl); return viewPan(pl);
}
function standings(L){
  return `<div class="scroll"><table><tr><th>#</th><th style="text-align:left">Squadra</th><th>G</th><th>V</th><th>N</th><th>P</th><th>GF</th><th>GS</th><th>DR</th><th>Pt</th><th>Poss.</th><th>xGA/g</th></tr>
  ${L.t.map(t=>`<tr class="click" onclick="location.hash='#/t/${t.id}'"><td style="white-space:nowrap">${t.qc&&L.x?`<span class="qbar" style="background:${t.qc}"></span>`:""}${t.rk}</td><td style="text-align:left"><span class="tm"><span class="sw" style="background:${t.col||"#888"}"></span>${esc(t.n)}</span></td><td>${t.pl}</td><td>${t.w}</td><td>${t.d}</td><td>${t.l}</td><td>${t.gf}</td><td>${t.ga}</td><td>${t.gf-t.ga}</td><td><b>${t.pts}</b></td><td>${t.poss!=null?fmt(t.poss,"d1")+"%":ND}</td><td>${t.xga!=null&&t.pl?fmt(t.xga/t.pl,"d2"):ND}</td></tr>`).join("")}</table></div>`;
}
/* classifiche giocatori: un solo menu «Statistica» (niente muro di pulsanti) */
const BOARDS=[["Base",[["g","Gol","i"],["a","Assist","i"],["rt","Voto medio","d2"],["min","Minuti giocati","i"],["sh90","Tiri /90","d2"],["sot90","Tiri in porta /90","d2"],["yc","Ammonizioni","i"],["cs","Porte inviolate (portieri)","i","P"]]],
 ["Avanzate",[["npxg90","npxG /90","d2"],["xa90","xA /90","d2"],["npxgxa90","npxG + xA /90","d2"],["gmxg","Gol − xG","d2"],["kp90","Occasioni create /90","d2"],["bcc90","Grandi occasioni create /90","d2"],["dr90","Dribbling riusciti /90","d2"],["lbr90","Passaggi che rompono le linee /90","d2"],["padj90","Contrasti + intercetti /90 (PAdj)","d2"],["rec90","Recuperi /90","d2"],["ae90","Duelli aerei vinti /90","d2"],["gp","Gol evitati (portieri)","d2","P"],["svp","Parate % (portieri)","p","P"]]],
 ["Impatto e valore",[["war","WAR (punti sopra il rimpiazzo)","d2"],["war90","WAR /90","d2"],["gar","Gol sopra il rimpiazzo","d2"],["goff","Gol aggiunti · attacco","d2"],["gdef","Gol aggiunti · difesa","d2"],["finsk","Finalizzazione (gol − npxG, corretta)","d2"],["cons","Costanza dei voti","d1"]]]];
const BOARDL=BOARDS.flatMap(g=>g[1]); const BRATE=new Set(["rt","svp","cons","goff","gdef","war90"]);
let boardKey="npxg90";
function leaders(L,fn,n){ fn=fn||"viewPlayersHome"; n=n||30;
  const b=BOARDL.find(b=>b[0]===boardKey)||BOARDL[0]; boardKey=b[0]; const rate=b[0].endsWith("90")||BRATE.has(b[0]); const mm=rate?minR(L):1;
  const ps=[]; L.t.forEach(t=>t.p.forEach(id=>{const p=D.P[id]; if(p&&p.v&&(!b[3]||p.g===b[3])&&(sv(p,"min")||0)>=mm) ps.push([id,p,sv(p,b[0])]);}));
  const top=ps.filter(x=>x[2]!=null).sort((a,c)=>c[2]-a[2]).slice(0,n); const mx=top.length?Math.max(...top.map(x=>Math.abs(x[2])),0.0001):1;
  const sel=`<select aria-label="Statistica" onchange="boardKey=this.value;${fn}(${L.id})">${BOARDS.map(([g,a])=>`<optgroup label="${esc(g)}">${a.map(x=>`<option value="${x[0]}" ${x[0]===b[0]?"selected":""}>${esc(x[1])}</option>`).join("")}</optgroup>`).join("")}</select>`;
  return `<div style="margin-bottom:10px">${dsel("Statistica","bars",b[1],sel,"full")}</div>
  ${top.length?`<table>${top.map((x,i)=>`<tr class="click" onclick="location.hash='#/p/${x[0]}'"><td>${i+1}. ${esc(x[1].n)} <span class="small">${esc((TEAMS[x[1].t]||{}).sn)}</span></td><td style="width:34%"><div class="bar"><i style="width:${Math.max(2,Math.abs(x[2])/mx*100)}%"></i></div></td><td><b>${fmt(x[2],b[2])}</b></td></tr>`).join("")}</table>`:`<div class="small">n.d. per questa competizione.</div>`}
  <div class="small" style="margin-top:8px">Top ${n}${rate?` · minimo ${mm} minuti giocati`:""}${b[3]?" · solo portieri":""}. Tocca un giocatore per la scheda.</div>`;
}
function viewLeague(id){
  const L = D.L.find(l=>l.id===id)||D.L[0]; setLeagueChip(L.id,"l",true);
  if(L.x){ $("#app").innerHTML = `<h2>${esc(L.n)} <span class="muted">${esc(L.c)} · ${esc(lgSeason(L))}</span></h2>`+xLeagueTabs(L); return; }
  $("#app").innerHTML = `<h2>${esc(L.n)} <span class="muted">${esc(L.c)} · ${esc(D.meta.stagione)}</span> </h2>
  <div class="card"><h3>Classifica <span class="muted">tocca una squadra per la rosa</span></h3>${standings(L)}</div>`;
}
/* ===== fase 3 · schede: alias delle vecchie sezioni (link #/t/id/gr, #/p/id/adv…) ===== */
const TEAM_ALIAS={pan:"pan",fo:"fo",stat:"stat",cp:"stat",gr:"stat",cal:"cal",rosa:"rosa"};
const PLAYER_ALIAS={pan:"pan",fo:"fo",stat:"stat",adv:"stat",cp:"stat",val:"val",imp:"val",pj:"val",map:"map",gr:"map",car:"car",sim:"car",sto:"car"};
const TEAM_GSEC=["team-stat","team-cp","team-ov"];
function stgOpenLater(sec,title){ setTimeout(()=>{ document.querySelectorAll(`.stg[data-sec="${sec}"]`).forEach(c=>{ if(title==null||c.dataset.g===title){ c.classList.add("open"); const b=c.querySelector(".stg-h"); if(b) b.setAttribute("aria-expanded","true"); const d=c.querySelector(".stg-b"); if(d) d.removeAttribute("inert"); } }); },0); }
function scrollLater(sel){ setTimeout(()=>{ const e=document.querySelector(sel); if(e){ const y=e.getBoundingClientRect().top+scrollY-(parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--hh"))||0)-8; window.scrollTo(0,Math.max(0,y)); } },60); }
function cmpIcon(href,label){ return `<a class="cmpi" href="${href}" aria-label="${esc(label)}" title="${esc(label)}">${ico("swap")}</a>`; }
function viewTeam(id,tab){
  const t=TEAMS[id], L=LEAGUE_OF[id]; if(!t) return viewLeague();
  setLeagueChip(L.id);
  const raw=tab||""; if(raw==="gr") TMODE[id]="graf"; else if(raw==="stat"||raw==="cp") TMODE[id]="list";
  const by={P:[],D:[],C:[],A:[]}; t.p.forEach(pid=>{const p=D.P[pid]; if(p) by[p.g||"C"].push([pid,p]);});
  const cols = Object.entries(by).filter(([g,a])=>a.length).map(([g,a])=>{
    a.sort((x,y)=>(sv(y[1],"min")||0)-(sv(x[1],"min")||0));
    return `<div class="card"><h3>${GRP[g]} <span class="muted">${a.length}</span></h3><div class="plist">${a.map(([pid,p])=>`<a href="#/p/${pid}"><span class="pl-n"><span class="num">${p.sh||""}</span><span class="ell">${esc(p.n)}</span></span><span class="pl-r">${sv(p,"rt")!=null?rtBadge(sv(p,"rt")):""}<span class="small">${sv(p,"min")?fmt(sv(p,"min"),"i")+"′ · "+(sv(p,"g")||0)+"G "+(sv(p,"a")||0)+"A":"nessun minuto"}</span></span></a>`).join("")}</div></div>`;}).join("");
  const T=D.TS&&D.TS[t.id];
  const xl=xTeamLinks(t);
  const head=`<div class="c3hd"><div class="c3hd-top">${crest(t.n,t.col,48)}<div class="c3hd-t"><div class="c3hd-n" title="${esc(t.n)}">${esc(t.n)}</div><div class="c3hd-s">${esc(L.n)} · ${t.rk}° · ${t.pts} pt${t.coach?` · <span title="Allenatore">All. ${esc(t.coach)}</span>`:""}</div>${xl?`<div class="c3hd-x">${xl}</div>`:""}</div>${cmpIcon(`#/tc/${t.id}/`,"Confronta con un'altra squadra")}</div>${T&&T.f5&&T.f5.length?`<div class="c3hd-f" aria-label="Forma ultime 5"><span class="small">Forma</span>${formChips(T.f5)}</div>`:""}
   <div class="ckpis k4">${[[t.pts,"Punti"],[`${t.gf}-${t.ga}`,"Gol F-S"],[T?fmt(tv(t.id,"xg"),"d1"):ND,"xG fatti"],[t.poss!=null?fmt(t.poss,"d1")+"%":ND,"Possesso"]].map(k=>`<div class="ckpi"><b>${k[0]}</b><span>${k[1]}</span></div>`).join("")}</div>`;
  const ntab=TEAM_ALIAS[raw]||null;
  $("#app").innerHTML = head + segTabs("team",[["pan","Panoramica",teamPan(t,L)],["fo","Forma",typeof frTeamTab==="function"?frTeamTab(t):""],["stat","Statistiche",teamStatsMerged(t)],["cal","Partite",teamCalendar(t,L)],["rosa","Rosa",`<div class="grid g2">${cols}</div>`]],ntab);
  if(raw==="cp") stgOpenLater("team-cp","Calci piazzati");
}
const TMODE={};
function teamStatsMerged(t){
  const T=D.TS&&D.TS[t.id]; const graf=TMODE[t.id]==="graf"; const charts=typeof teamCharts==="function"?teamCharts(t):"";
  const sw=charts?`<div class="segsw" role="tablist" aria-label="Lista o grafici"><button type="button" role="tab" aria-selected="${!graf}" class="${graf?"":"on"}" onclick="teamMode(${t.id},'list')">Lista</button><button type="button" role="tab" aria-selected="${graf}" class="${graf?"on":""}" onclick="teamMode(${t.id},'graf')">Grafici</button></div>`:"";
  if(graf&&charts) return `<div class="stgbar">${sw}</div><div id="tstatbox">${charts}</div>`;
  return `<div class="stgbar">${sw}${stgTools(TEAM_GSEC.join(","))}</div><div id="tstatbox">${teamStatsHTML(t,null,"team-stat")}</div>`;
}
function teamMode(id,m){ TMODE[id]=m; const box=document.getElementById("tstatbox"); if(!box) return viewTeam(id,"stat");
  const t=TEAMS[id]; const pane=box.closest(".tpane")||box.parentElement; const wrap=pane.querySelector(".stgbar");
  const tmp=document.createElement("div"); tmp.innerHTML=teamStatsMerged(t); const nb=tmp.querySelector(".stgbar"), nx=tmp.querySelector("#tstatbox");
  if(wrap&&nb) wrap.replaceWith(nb); box.replaceWith(nx); }
function statTables(p,flt,sec,split){
  sec=sec||"player-stat";
  const isGK = p.g==="P";
  return D.meta.groups.filter(([title])=>!flt||flt(title)).map(([title,items])=>{
    const gsec=split?(BASEG.has(title)?"player-stat":title==="Calci piazzati"?"player-cp":"player-adv"):sec; /* fase 3: memoria cs_stg_open conservata */
    if(title==="Portiere" && !isGK) return "";
    const prev=[], pcts=[]; let nRows=0;
    const rows = items.map(([k,l,f,k90,tip])=>{ const v=sv(p,k), v90=k90?sv(p,k90):null; const [pc,nt,pt]=pPct(p,k,k90); 
      if(!(v==null&&v90==null)){
        nRows++;
        if(prev.length<3){
          const shown=v!=null?fmt(v,f):(k90?fmt(v90,"d2"):"");
          prev.push(`${l} ${shown}`.trim());
        }
        if(pc!=null && !nt) pcts.push(pc);
      }
      return [v,v90,`<tr${v==null&&v90==null?"":` class="lbrow" data-lb="p|${pidOf(p)}|${k}"`}><td>${esc(l)}${info(tip)}</td><td>${fmt(v,f)}</td><td>${k90?(k==="dist"?fmt(v90,"d2")+" km":fmt(v90,"d2")):""}</td><td>${v==null&&v90==null?"":pctCell(pc,nt,pt)}</td></tr>`]; });
    if(rows.every(r=>r[0]==null&&r[1]==null)) return "";
    if(isGK && ["Attacco","Tiri","Dribbling e possesso","Duelli","Difesa"].includes(title)) return "";
    const table=`<table><tr><th>Statistica</th><th>Totale</th><th>Per 90′</th><th title="Percentile vs stesso ruolo nello stesso campionato (minimo ${D.meta.minR}′); per 90′ quando disponibile">Pct.</th></tr>${rows.map(r=>r[2]).join("")}</table>`;
    return stgCard(gsec, title, table, stgPreview(prev, pcts), nRows);
  }).join("");
}
function careerHistory(p){
  if(!p.hi||!p.hi.length) return "";
  const n=v=>v==null?ND:v;
  return `<div class="card"><h3>Storico <span class="muted">per stagione e competizione</span></h3><div class="scroll"><table>
  <tr><th>Stagione</th><th style="text-align:left">Competizione</th><th style="text-align:left">Squadra</th><th>Pres.</th><th>Tit.</th><th>Min</th><th>Min/p</th><th>Gol</th><th>Ass.</th><th>Gialli</th><th>Rossi</th><th>Voto</th><th>xG</th><th>xA</th></tr>
  ${p.hi.map(r=>`<tr><td>${esc(r[0])}</td><td style="text-align:left">${esc(D.S[r[1]])}</td><td style="text-align:left">${r[13]!=null?esc(D.S[r[13]]):(r[0]===lgSeason(LEAGUE_OF[p.t])?esc((TEAMS[p.t]||{}).n):ND)}</td><td>${n(r[2])}</td><td>${n(r[3])}</td><td>${r[4]==null?ND:fmt(r[4],"i")}</td><td>${n(r[5])}</td><td>${n(r[6])}</td><td>${n(r[7])}</td><td>${n(r[8])}</td><td>${n(r[9])}</td><td>${r[10]==null?ND:fmt(r[10],"d2")}</td><td>${r[11]==null?ND:fmt(r[11],"d2")}</td><td>${r[12]==null?ND:fmt(r[12],"d2")}</td></tr>`).join("")}
  </table></div><div class="small" style="margin-top:8px">Titolarità, minuti e cartellini sono disponibili per il campionato principale delle ultime stagioni; per le altre competizioni FotMob fornisce solo presenze, gol, assist e voto.</div></div>`;
}
function viewPlayer(id,tab){
  const p=D.P[id]; if(!p) return viewLeague(); const t=TEAMS[p.t]||{}, L=LEAGUE_OF[p.t]; setLeagueChip(L&&L.id);
  const raw=tab||""; const ntab=PLAYER_ALIAS[raw]||null;
  const a=p.b?age(p.b):(p.ag||null), mn=sv(p,"min");
  const facts=[["Data di nascita",p.b?dateIt(p.b)+(a!=null?` (${a} anni)`:""):null],["Nazionalità",p.nat],["Altezza",p.h?p.h+" cm":null],["Piede",p.ft],["Ruolo",p.pos||GRP[p.g]],["Valore di mercato",p.mv]];
  const radar = p.r && D.meta.radar[p.g] ? `<div class="card"><h3>Radar percentili <span class="muted">vs ${esc(GRP[p.g].toLowerCase())} della ${esc(L.n)} (${p.rn})</span>${info(D.meta.radarNote)}</h3>${(mn||0)<D.meta.minR?`<div class="small">Meno di ${D.meta.minR} minuti: percentili indicativi.</div>`:""}${radarSvg(p.r,D.meta.radar[p.g])}</div>`:"";
  const rt=sv(p,"rt");
  const sub=[t.n,p.pos||GRP[p.g],p.sh?"n. "+p.sh:null,a!=null?a+" anni":null,p.nat].filter(Boolean).map(esc).join(" · ");
  const ga=`${sv(p,"g")??0} gol · ${sv(p,"a")??0} assist`;
  const head=`<div class="c3hd"><div class="c3hd-top"><span class="pav">${avatar(+id,p)}</span><div class="c3hd-t"><div class="c3hd-n" title="${esc(p.n)}">${esc(p.n)}</div><div class="c3hd-s">${sub}</div></div>${rt!=null?`<div class="c3hd-rt" title="Voto medio">${rtBadge(rt,true)}</div>`:""}${cmpIcon(`#/c/${id}/`,"Confronta con un altro giocatore")}</div>
   <div class="ckpis k3">${[[fmt(sv(p,"mp"),"i"),"Presenze"],[fmt(mn,"i"),"Minuti"],[ga,""]].map((k,i)=>i<2?`<div class="ckpi"><b>${k[0]}</b><span>${k[1]}</span></div>`:`<div class="ckpi"><b>${sv(p,"g")??ND}</b><span>Gol · <b class="inl">${sv(p,"a")??ND}</b> assist</span></div>`).join("")}${``}</div>`;
  /* Panoramica: impatto (riassunto) + percentili del radar in righe + giocatori simili (anteprima) + anagrafica */
  const pan=impMini(id,p)+pPctList(id,p,L)+simPreview(id,p)
   +`<div class="card"><h3>Anagrafica</h3><div class="facts">${facts.map(f=>`<div><span>${f[0]}</span><b>${f[1]==null?ND:esc(f[1])}</b></div>`).join("")}</div>
    <div class="kpis">${[["xg","xG","d2"],["xa","xA","d2"],["st","Da titolare","i"]].map(k=>`<div class="kpi"><b>${fmt(sv(p,k[0]),k[2])}</b><span>${k[1]}</span></div>`).join("")}</div></div>`;
  const maps=(p.pp&&p.pp.length?`<div class="card"><h3>Posizioni più giocate${info("Ruoli occupati e numero di partite in ciascuno (FotMob, ultime stagioni). Attacco verso destra.")}</h3>${posSvg(p.pp)}<div class="legend">${p.pp.slice().sort((a,b)=>b[2]-a[2]).map(x=>`<span>${esc(x[1])}: ${x[2]}</span>`).join("")}</div></div>`:"")
   +(p.hm?`<div class="card"><h3>Heat map ${esc(lgSeason(L))}${info("Densità dei tocchi in campionato, attacco verso destra.")}</h3>${heatSvg(p.hm)}</div>`:`<div class="card"><h3>Heat map</h3><div class="small">Non disponibile per questo giocatore.</div></div>`)
   +(p.sm&&p.sm.length?`<div class="card"><h3>Shot map <span class="muted">${p.sm.length} tiri</span></h3>${shotSvg(p.sm)}</div>`:"")
   +radar;
  const charts=typeof playerCharts==="function"?playerCharts(id,p):"";
  const map=`<div class="grid g2">${maps}</div>${charts?`<h3 class="subh">Grafici di confronto</h3>${charts}`:""}`;
  const BH=p.v?`<div class="small" style="margin:0 2px 8px">${esc(L.n)} ${esc(lgSeason(L))} · percentile vs ${esc((GRP[p.g]||"").toLowerCase())} della competizione</div>`:"";
  const stat=p.v?BH+`<div class="stgbar">${stgTools("player-stat,player-adv,player-cp")}</div><div class="grid g2">${statTables(p,x=>x!==IMPG,null,true)}</div>`:`<div class="card">Nessuna presenza in ${esc(L.n)} in questa stagione.</div>`;
  const val=`<div id="pval-imp">${impTab(id,p)}</div>`+(typeof pjTab==="function"?`<h3 class="subh" id="pval-pj">Proiezione in campionato</h3>${pjTab(id,p)}`:"");
  const car=(typeof simTab==="function"?simTab(id,p):"")+(careerHistory(p)||`<div class="card small">Storico n.d. per questo giocatore.</div>`);
  $("#app").innerHTML = head + segTabs("player",[["pan","Panoramica",pan],["fo","Forma",typeof frPlayerTab==="function"?frPlayerTab(id,p):""],["stat","Statistiche",stat],["val","Valore",val],["map","Mappe e grafici",map],["car","Carriera e simili",car]],ntab);
  if(raw==="cp") stgOpenLater("player-cp","Calci piazzati");
  if(raw==="pj") scrollLater("#pval-pj");
  if(raw==="sto") scrollLater('.tpane[data-key="player"][data-tab="car"] .card h3');
  if(ntab==="car") setTimeout(()=>{ if(document.querySelector(".tpane.on #simbox")) simKick(); },0);
}
/* righe percentile (assi del radar) con valore e barra colorata */
function pPctList(id,p,L){
  const keys=D.meta.radarK&&D.meta.radarK[p.g], labels=D.meta.radar&&D.meta.radar[p.g]; if(!keys||!labels||!p.r||!p.v) return "";
  const rows=keys.map((k,i)=>{ const pc=p.r[i]; if(pc==null) return ""; const v=sv(p,k);
    return `<div class="ppl"><span class="ppl-n ell">${esc(labels[i])}</span><b class="ppl-v">${v==null?ND:fmtT(v)}</b>${pctCell(pc,false)}</div>`; }).join("");
  if(!rows) return "";
  return `<div class="card"><div class="pch"><h3>Percentili <span class="muted">vs ${esc((GRP[p.g]||"").toLowerCase())}</span></h3><a class="pmore" href="javascript:void 0" onclick="segGo('player','stat')">Statistiche ›</a></div>${(sv(p,"min")||0)<D.meta.minR?`<div class="small">Meno di ${D.meta.minR} minuti: percentili indicativi.</div>`:""}<div class="ppls">${rows}</div></div>`;
}
function simPreview(id,p){ setTimeout(()=>simPrevKick(id),0);
  return `<div class="card" id="simprev" data-id="${esc(id)}"><div class="pch"><h3>Giocatori simili</h3><a class="pmore" href="javascript:void 0" onclick="segGo('player','car')">Tutti ›</a></div><div class="small">Caricamento…</div></div>`; }
function simPrevKick(id){ const el=document.getElementById("simprev"); if(!el||String(el.dataset.id)!==String(id)) return;
  const body=h=>{ const e=document.getElementById("simprev"); if(e&&String(e.dataset.id)===String(id)){ const old=e.querySelector(".small,.simpv"); if(old) old.remove(); e.insertAdjacentHTML("beforeend",h); } };
  if(!window.SIMV){ if(typeof simLoad==="function") simLoad().then(()=>simPrevKick(id),()=>body(`<div class="small">Giocatori simili n.d.</div>`)); return; }
  const S=window.SIMV, me=S.P[id]; if(!me){ body(`<div class="small">Giocatori simili n.d.: servono almeno ${S.minR}′ in campionato.</div>`); return; }
  const [g,lid]=me, ks=S.roles[g], q=me[8], dims=ks.map((k,j)=>q[j]>=0?j:-1).filter(j=>j>=0); const res=[];
  for(const cid in S.P){ if(cid===String(id)) continue; const c=S.P[cid]; if(c[0]!==g) continue; let s=0,n=0; for(const j of dims){ const b=c[8][j]; if(b<0) continue; const e=q[j]-b; s+=e*e; n++; } if(n<Math.max(4,Math.ceil(dims.length*0.7))) continue; res.push([100-Math.sqrt(s/n),cid,c]); }
  res.sort((a,b)=>b[0]-a[0]);
  body(`<div class="simpv">${res.slice(0,3).map(([sm,cid,c])=>`<a class="ppr" href="#/p/${cid}"><span class="pav sm">${typeof avatar==="function"?avatar(+cid,D.P[cid]||{n:c[2]}):""}</span><span class="ppn"><b class="ell">${esc(c[2])}</b><small class="ell">${esc(c[3]||"")} · ${esc(S.L[c[1]]||"")}</small></span><b class="ppv">${Math.round(sm)}%</b></a>`).join("")||`<div class="small">Nessun giocatore simile.</div>`}</div>`);
}
function viewInfo(){
  const cov=D.meta.copertura;
  $("#app").innerHTML=`<h2>Metodo e copertura</h2><div class="grid g2">${typeof xInfoCard==="function"?xCovCard()+xInfoCard():""}${typeof impInfoCard==="function"?impInfoCard():""}
  <div class="card"><h3>Copertura dati</h3><div class="scroll"><table><tr><th>Campionato</th><th>Giocatori</th><th>Con minuti</th><th>Stat. avanzate</th><th>Heat map</th><th>Shot map</th><th>Storico</th></tr>${Object.entries(cov).map(([k,c])=>`<tr><td>${esc(k)}</td><td>${c.giocatori_rosa}</td><td>${c.con_minuti}</td><td>${c.con_stat_avanzate}</td><td>${c.con_heatmap}</td><td>${c.con_shotmap}</td><td>${c.con_storico}</td></tr>`).join("")}</table></div></div>
  <div class="card"><h3>Non disponibili (n.d.)</h3>${D.meta.nd.map(x=>`<p class="small" style="margin:0 0 8px">• ${esc(x)}</p>`).join("")}</div>
  <div class="card" style="grid-column:1/-1"><h3>Formule delle metriche calcolate</h3><table>${D.meta.groups.flatMap(g=>g[1]).filter(x=>x[4]).map(x=>`<tr><td>${esc(x[1])}</td><td style="text-align:left;white-space:normal">${esc(x[4])}</td></tr>`).join("")}<tr><td>Per 90′</td><td style="text-align:left;white-space:normal">Valore / Minuti giocati × 90</td></tr><tr><td>Radar</td><td style="text-align:left;white-space:normal">${esc(D.meta.radarNote)}</td></tr></table></div>
  <div class="card"><h3>Aggiornamento dati</h3><p class="small">Dati inclusi nell'app: ${esc(D.meta.agg)}. Puoi indicare un indirizzo da cui scaricare il file aggiornato <code>app_data.json</code> (es. GitHub Pages).</p>
  <input id="rurl" style="width:100%;background:var(--panel2);border:1px solid var(--line);color:var(--text);border-radius:8px;padding:8px" placeholder="https://…/app_data.json" value="${esc(localStorage.getItem("remoteUrl")||DEFAULT_URL)}">
  <div style="margin-top:8px"><button class="chip" onclick="localStorage.setItem('remoteUrl',document.getElementById('rurl').value.trim());loadRemote(true)">Salva e aggiorna</button> <span id="rmsg" class="small"></span></div></div></div>`;
}

/* ---------- Ricerca e tooltip ---------- */
let IDX=null;
$("#q").addEventListener("input",e=>{
  const q=e.target.value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,""); const box=$("#qres");
  if(q.length<2){box.style.display="none";return;}
  if(!IDX) IDX=Object.entries(D.P).map(([id,p])=>[id,p,p.n.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"")]);
  const r=IDX.filter(x=>x[2].includes(q)).slice(0,12);
  box.innerHTML=r.map(([id,p])=>`<a href="#/p/${id}" onclick="document.getElementById('qres').style.display='none'"><span>${esc(p.n)}</span><span class="small">${esc((TEAMS[p.t]||{}).sn)}</span></a>`).join("")||`<a><span class="small">Nessun risultato</span></a>`;
  box.style.display="block";
});
const tip=document.createElement("div"); tip.className="tip"; document.body.appendChild(tip);
document.addEventListener("mouseover",e=>{const t=e.target.closest&&e.target.closest("[data-tip]"); if(!t){tip.style.display="none";return;} tip.textContent=t.dataset.tip; const r=t.getBoundingClientRect(); tip.style.display="block"; tip.style.left=Math.min(window.innerWidth-290,Math.max(8,r.left-10))+"px"; tip.style.top=(r.bottom+6)+"px";});
document.addEventListener("click",e=>{const t=e.target.closest&&e.target.closest("[data-tip]"); if(t){e.preventDefault(); tip.textContent=t.dataset.tip; const r=t.getBoundingClientRect(); tip.style.display="block"; tip.style.left=Math.min(window.innerWidth-290,Math.max(8,r.left-10))+"px"; tip.style.top=(r.bottom+6)+"px";} else if(!e.target.closest(".tip")) tip.style.display="none";});
window.addEventListener("hashchange",route);

/* ---------- Dati: incorporati + aggiornamento remoto opzionale ---------- */
async function loadRemote(force){
  const url=localStorage.getItem("remoteUrl")||DEFAULT_URL; const msg=document.getElementById("rmsg");
  if(!url) { if(msg) msg.textContent="Nessun indirizzo impostato."; return; }
  try{ const r=await fetch(url,{cache:"no-store"}); if(!r.ok) throw new Error(r.status); const j=await r.json();
    if(j&&j.meta&&(force||j.meta.agg>D.meta.agg)){
      try{ const r2=await fetch(url.replace(/app_data\.json$/,"matches.json"),{cache:"no-store"}); if(r2.ok) initMatches(await r2.json()); }catch(e){}
      init(j); if(msg) msg.textContent="Dati aggiornati al "+j.meta.agg; }
    try{ const r3=await fetch(url.replace(/app_data\.json$/,"odds_live.json"),{cache:"no-store"}); if(r3.ok){ const o=await r3.json(); if(o&&o.agg&&(!OL||o.agg>OL.agg)){ OL=o; olMerge(); } } }catch(e){}
  }catch(err){ if(msg) msg.textContent="Aggiornamento non riuscito, uso i dati inclusi."; }
}

/* ===================== Utilità per percentili e catalogo statistiche ===================== */
const LOWER_BETTER = new Set(["to100","dis","turn90","dp","dp90","fo","fo90","yc","rc","pc","gaop","gaop90","xgaop","xgaop90","gc","gc90","err","risk90","minga","pgc"]);
const NEUTRAL = new Set(["min","mp","st","to","hsh","shdist","dist","spr","tsp"]);
function statCatalog(){
  const out=[]; D.meta.groups.forEach(([g,items])=>items.forEach(([k,l,f,k90])=>{ out.push({k,l,f,g}); if(k90) out.push({k:k90,l:l+" /90",f:"d2",g}); }));
  if(typeof FA!=="undefined"&&FA) [["f_fmv","Fantamedia (FC.it)"],["f_mv","Media voto (FC.it)"],["f_bon90","Bonus/malus per 90′"],["f_pv","Partite con voto"],["f_qa","Quotazione"],["f_fvm","FVM"]].forEach(([k,l])=>out.push({k,l,f:"d2",g:"Fantacalcio (solo Serie A)"}));
  const seen=new Set(); return out.filter(x=>!seen.has(x.k)&&seen.add(x.k));
}
let CAT=null; const cat=()=>CAT||(CAT=statCatalog());
const POOL={};
function pool(lid,g){ const key=lid+g; if(POOL[key]) return POOL[key]; const L=LBY[lid]||D.L.find(l=>l.id===lid); if(!L) return []; const a=[];
  L.t.forEach(t=>t.p.forEach(id=>{const p=D.P[id]; if(p&&p.g===g&&p.v&&(sv(p,"min")||0)>=minR(L)) a.push(p);})); return POOL[key]=a; }

/* gruppi statistiche richiudibili, chiusi di default; stato per sezione in localStorage */
const STG_KEY="cs_stg_open";
let STG_SEQ=0;
function stgLoad(){ try{ const o=JSON.parse(localStorage.getItem(STG_KEY)||"{}"); return o&&typeof o==="object"&&!Array.isArray(o)?o:{}; }catch(e){ return {}; } }
function stgSave(o){ try{ localStorage.setItem(STG_KEY, JSON.stringify(o)); }catch(e){} }
function stgIsOpen(sec, title){ const arr=stgLoad()[sec]; return Array.isArray(arr)&&arr.includes(title); }
function stgSet(sec, title, open){
  const o=stgLoad(); const arr=new Set(Array.isArray(o[sec])?o[sec]:[]);
  if(open) arr.add(title); else arr.delete(title);
  o[sec]=[...arr]; stgSave(o);
}
function stgPreview(bits, pcts){
  const parts=[];
  if(pcts&&pcts.length){
    const avg=Math.round(pcts.reduce((a,b)=>a+b,0)/pcts.length);
    parts.push(pctMini(avg)+"pct. medio "+avg);
  }
  parts.push(...bits.slice(0,2).map(x=>esc(x)));
  return parts.join(" · ");
}
function stgCard(sec, title, bodyHtml, preview, nRows){
  const open=stgIsOpen(sec, title);
  const id="stg"+(++STG_SEQ);
  return `<div class="card stg${open?" open":""}" data-sec="${esc(sec)}" data-g="${esc(title)}">
    <button type="button" class="stg-h" aria-expanded="${open?"true":"false"}" aria-controls="${id}">
      <span class="stg-top"><span class="stg-t">${esc(title)}</span><span class="stg-n">${nRows}</span><span class="stg-chev" aria-hidden="true">▾</span></span>
      ${preview?`<span class="stg-prev">${preview}</span>`:""}
    </button>
    <div class="stg-b" id="${id}"${open?"":" inert"}>
      <div class="stg-in">${bodyHtml}</div>
    </div>
  </div>`;
}
function stgTools(sec){
  return `<div class="stg-tools"><button type="button" data-stg-all="1" data-sec="${esc(sec)}">Espandi tutto</button><button type="button" data-stg-all="0" data-sec="${esc(sec)}">Chiudi tutto</button></div>`;
}
function stgApply(card, open){
  card.classList.toggle("open", open);
  const btn=card.querySelector(".stg-h");
  if(btn) btn.setAttribute("aria-expanded", open?"true":"false");
  const body=card.querySelector(".stg-b");
  if(body){ if(open) body.removeAttribute("inert"); else body.setAttribute("inert",""); }
  stgSet(card.dataset.sec, card.dataset.g, open);
}
document.addEventListener("click", e=>{
  if(!e.target.closest) return;
  const all=e.target.closest("[data-stg-all]");
  if(all){
    const sec=all.getAttribute("data-sec"), secs=sec.split(",");
    const open=all.getAttribute("data-stg-all")==="1";
    document.querySelectorAll(".stg").forEach(card=>{ if(secs.includes(card.dataset.sec)) stgApply(card, open); });
    return;
  }
  const h=e.target.closest(".stg-h");
  if(!h) return;
  const card=h.closest(".stg");
  if(card) stgApply(card, !card.classList.contains("open"));
});

/* percentile come numero piccolo + barra colorata (0 rosso → 100 verde; grigio = statistica neutra) */
function pctCell(v,neutral,tip){
  if(v==null) return `<span class="pcb nd" title="Percentile n.d. (campione troppo piccolo o valore mancante)"><span class="pct"></span><b>n.d.</b></span>`;
  const col=pctColor(v,neutral);
  return `<span class="pcb${neutral?"":" q"+pctBand(v)}" title="${esc(tip||"")}"><span class="pct"><i style="width:${Math.max(3,v)}%;background:${col}"></i></span><b>${v}</b></span>`; }
function pPct(p,k,k90){ const L=LEAGUE_OF[p.t]; if(!L) return [null,false,""]; const key=k90&&sv(p,k90)!=null?k90:k;
  const raw=pctOf(p,key,L.id,p.g); const neutral=NEUTRAL.has(k)||NEUTRAL.has(key); const low=LOWER_BETTER.has(k)||LOWER_BETTER.has(key);
  return [raw==null?null:(low&&!neutral?100-raw:raw), neutral, `Percentile${key!==k?" (per 90′)":""} vs ${GRP[p.g].toLowerCase()} della ${L.n} con almeno ${D.meta.minR}′${low&&!neutral?" · più basso = meglio":""}${neutral?" · statistica neutra":""}`]; }
const TPOOL={};
function tPct(id,k){ const L=LEAGUE_OF[id]; const v=tv(id,k); if(!L||v==null) return [null,false,""];
  const arr=L.t.map(t=>tv(t.id,k)).filter(x=>x!=null); if(arr.length<5) return [null,false,""];
  let b=0,e=0; arr.forEach(x=>{ if(x<v) b++; else if(x===v) e++; }); let r=Math.round((b+0.5*(e-1))/(arr.length-1||1)*100); r=Math.max(0,Math.min(100,r));
  const neutral=T_NEUTRAL.has(k), low=T_LOWER.has(k);
  return [low&&!neutral?100-r:r, neutral, `Percentile vs squadre della ${L.n}${low&&!neutral?" · più basso = meglio":""}${neutral?" · statistica neutra":""}`]; }
function pctOf(p,k,lid,g){ const v=sv(p,k); if(v==null) return null; const arr=pool(lid,g).map(q=>sv(q,k)).filter(x=>x!=null); if(arr.length<5) return null;
  let b=0,e=0; arr.forEach(x=>{if(x<v)b++; else if(x===v)e++;}); return Math.round((b+0.5*e)/arr.length*100); }

/* ===================== Confronta ===================== */
function picker(id,slot,other){
  return `<div class="picker"><input id="pk${slot}" placeholder="Cerca giocatore (${esc(scopeName(CPS||SCOPE))})…" autocomplete="off" oninput="pickSearch(${slot},this.value,'${other}')" value="${id&&D.P[id]?esc(D.P[id].n):""}"><div class="qres" id="pr${slot}"></div></div>`;
}
function norm(s){return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");}
function pickSearch(slot,q,other){
  const box=document.getElementById("pr"+slot); q=norm(q.trim()); if(q.length<2){box.style.display="none";return;}
  if(!IDX) IDX=Object.entries(D.P).map(([id,p])=>[id,p,norm(p.n)]);
  const sc=CPS||SCOPE; const r=IDX.filter(x=>x[2].includes(q)&&LEAGUE_OF[x[1].t]&&scopeOf(LEAGUE_OF[x[1].t].id)===sc).slice(0,12);
  box.innerHTML=r.map(([id,p])=>`<a href="${slot===0?`#/c/${id}/${other}`:`#/c/${other}/${id}`}"><span>${esc(p.n)}</span><span class="small">${esc((TEAMS[p.t]||{}).sn)} · ${esc((LEAGUE_OF[p.t]||{}).n)}</span></a>`).join("")||`<a><span class="small">Nessun risultato</span></a>`;
  box.style.display="block";
}
function radarOverlay(series,labels){
  const n=labels.length, cx=150, cy=135, R=95; const pt=(i,v)=>{const a=-Math.PI/2+i*2*Math.PI/n; return [cx+Math.cos(a)*R*v, cy+Math.sin(a)*R*v];};
  let g=""; [0.25,.5,.75,1].forEach(f=>{g+=`<polygon points="${labels.map((_,i)=>pt(i,f).join(",")).join(" ")}" fill="none" stroke="#3a4a61"/>`;});
  labels.forEach((l,i)=>{const [x,y]=pt(i,1); g+=`<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="#3a4a61"/>`; const [lx,ly]=pt(i,1.2);
    g+=`<text x="${lx}" y="${ly}" font-size="10.5" fill="#c7d1de" text-anchor="${lx<cx-5?"end":lx>cx+5?"start":"middle"}" dominant-baseline="middle">${esc(l)} <tspan fill="${series[0].c}" font-weight="700">${series[0].v[i]==null?"–":series[0].v[i]}</tspan><tspan fill="#a2afc1">/</tspan><tspan fill="${series[1].c}" font-weight="700">${series[1].v[i]==null?"–":series[1].v[i]}</tspan></text>`;});
  series.forEach(s=>{ g+=`<polygon points="${labels.map((_,i)=>pt(i,(s.v[i]||0)/100).join(",")).join(" ")}" fill="${s.c}" fill-opacity=".2" stroke="${s.c}" stroke-width="2"/>`; });
  return `<svg viewBox="-70 0 440 270" width="100%">${g}</svg>`;
}
function miniCard(id,p,col){
  const t=TEAMS[p.t]||{}, L=LEAGUE_OF[p.t]||{}; const a=age(p.b);
  return `<div class="card" style="border-top:3px solid ${col}"><div class="hero" style="grid-template-columns:96px 1fr;gap:14px"><div class="av">${avatar(+id,p)}</div><div>
   <a href="#/p/${id}" class="pname" style="font-size:20px;display:block">${esc(p.n)}</a><p class="psub" style="margin-bottom:8px">${esc(t.n)} · ${esc(L.n)} · ${esc(p.pos||GRP[p.g])}</p>
   <div class="small">${p.b?dateIt(p.b)+(a!=null?` (${a} anni)`:""):"n.d."} · ${esc(p.nat||"n.d.")} · ${p.h?p.h+" cm":"altezza n.d."}</div>
   <div class="kpis" style="margin-top:10px">${[["min","Minuti","i"],["g","Gol","i"],["a","Assist","i"],["rt","Voto","d2"]].map(k=>`<div class="kpi"><b>${fmt(sv(p,k[0]),k[2])}</b><span>${k[1]}</span></div>`).join("")}</div></div></div></div>`;
}
function viewCompare(a,b){
  setLeagueChip(null,"c");
  const A=D.P[a], B=D.P[b], CA="#5aa9ff", CB="#f2c46d";
  let body="";
  if(A&&B){
    const la=LEAGUE_OF[A.t].id, lb=LEAGUE_OF[B.t].id, g=A.g; const PJ=CMPJ&&LBY[CMPJ]?+CMPJ:0;
    const sv=(P,k)=>PJ?pjVal(P,k,PJ):window.sv(P,k);
    const pctOf=(P,k,l,gg)=>PJ?pjPct(P,k,PJ):window.pctOf(P,k,l,gg);
    const pPct=(P,k,k90)=>{ if(!PJ) return window.pPct(P,k,k90); const key=k90&&sv(P,k90)!=null?k90:k; const raw=pjPct(P,key,PJ); const neutral=NEUTRAL.has(k)||NEUTRAL.has(key), low=LOWER_BETTER.has(k)||LOWER_BETTER.has(key); return [raw==null?null:(low&&!neutral?100-raw:raw),neutral,`Percentile del valore proiettato vs ${GRP[P.g].toLowerCase()} della ${lgName(PJ)}`]; };
    const keys=D.meta.radarK[g], labels=D.meta.radar[g];
    const note = PJ ? `Valori proiettati in ${esc(lgName(PJ))} (stima) e confrontati con i ${esc(GRP[g].toLowerCase())} di quel campionato.` : A.g!==B.g ? `Ruoli diversi: assi del radar di ${esc(A.n)} (${esc(GRP[A.g].toLowerCase())}); ogni giocatore è confrontato con il proprio reparto nel proprio campionato.` : `Ogni giocatore è confrontato con i ${esc(GRP[g].toLowerCase())} del proprio campionato (min. ${D.meta.minR}′).`;
    const radar = `<div class="card"><h3>Radar percentili sovrapposti${info(D.meta.radarNote)}</h3>${radarOverlay([{c:CA,v:keys.map(k=>pctOf(A,k,la,A.g))},{c:CB,v:keys.map(k=>pctOf(B,k,lb,B.g))}],labels)}
      <div class="legend"><span><i style="background:${CA}"></i>${esc(A.n)}</span><span><i style="background:${CB}"></i>${esc(B.n)}</span></div><div class="small" style="margin-top:6px">${note}</div></div>`;
    const tables = D.meta.groups.map(([title,items])=>{
      if(title==="Portiere" && A.g!=="P" && B.g!=="P") return "";
      const rows=items.map(([k,l,f,k90,tip])=>{
        const va=sv(A,k), vb=sv(B,k), pa=k90?sv(A,k90):null, pb=k90?sv(B,k90):null;
        if(va==null&&vb==null) return "";
        const ca=k90?pa:va, cb=k90?pb:vb; let wa=false, wb=false;
        if(!NEUTRAL.has(k)&&ca!=null&&cb!=null&&ca!==cb){ const hi=LOWER_BETTER.has(k)?ca<cb:ca>cb; wa=hi; wb=!hi; }
        const cell=(P,v,p90,w)=>{ const [pc,nt,pt]=pPct(P,k,k90); return `<td class="${w?"win":""}">${fmt(v,f)}${k90?`<span class="small"> · ${fmt(p90,"d2")}/90</span>`:""}<div>${pctCell(pc,nt,pt)}</div></td>`; };
        return `<tr class="lbrow" data-lb="p|${a},${b}|${k}|${PJ||""}"><td>${esc(l)}${info(tip)}</td>${cell(A,va,pa,wa)}${cell(B,vb,pb,wb)}</tr>`;}).join("");
      return rows?`<div class="card"><h3>${esc(title)}</h3><table><tr><th>Statistica</th><th style="color:${CA}">${esc(A.n)}</th><th style="color:${CB}">${esc(B.n)}</th></tr>${rows}</table></div>`:"";
    }).join("");
    body = `${PJ?pjNote(PJ):""}<div class="grid g2" style="margin-top:14px">${miniCard(a,A,CA)}${miniCard(b,B,CB)}</div><div style="margin-top:14px;max-width:640px">${radar}</div>
      <p class="small" style="margin:14px 0 8px">In evidenza il valore migliore (per 90′ quando disponibile; per falli, palle perse, cartellini e gol subiti vince il valore più basso; minuti e presenze non sono evidenziati).</p>
      <div class="grid g2">${tables}</div>`;
  } else body = `<div class="card" style="margin-top:14px">${emptyBox("swap","Scegli due giocatori","Vedrai schede, radar sovrapposti e statistiche a confronto.")}</div>`;
  $("#app").innerHTML = `<h2>Confronta giocatori <a class="chip" style="font-size:12px;vertical-align:middle" href="#/best">Cerca migliori per più statistiche →</a></h2><div class="ctl"><label style="flex:1;min-width:220px">Trova giocatori simili a un profilo<select onchange="if(this.value){location.hash='#/best';setTimeout(()=>bsPreset(this.value),0);}"><option value="">Preset Cerca migliori…</option>${[...new Set(BPRESETS.map(p=>p[1]))].map(c=>`<optgroup label="${esc(c)}">${BPRESETS.filter(p=>p[1]===c).map(p=>`<option value="${p[0]}">${esc(p[2])}</option>`).join("")}</optgroup>`).join("")}</select></label>${pjSelect(CMPJ,`cmPj(this.value,'${a}','${b}')`)}<label>Cerca giocatori in<select onchange="cmScope(this.value,'${a}','${b}')">${SCOPES.filter(([x])=>x==="top5"||scopeIds(x).length).map(([x,l])=>`<option value="${x}" ${x===(CPS||SCOPE)?"selected":""}>${esc(l)}</option>`).join("")}</select></label></div><h2 style="display:none"></h2><div class="grid g2"><div><div class="small" style="margin-bottom:4px;color:#5aa9ff">Giocatore 1</div>${picker(a,0,b)}</div><div><div class="small" style="margin-bottom:4px;color:#f2c46d">Giocatore 2</div>${picker(b,1,a)}</div></div>${body}`;
}

/* Grafici: ora solo dentro le schede (charts.js). Le vecchie pagine #/g e #/tg sono state rimosse. */
function fmtT(v){ const a=Math.abs(v); return Number(v).toLocaleString("it-IT",{maximumFractionDigits:a>=100?0:a>=10?1:2}); }
/* ===================== Giocatori home, Fantacalcio, drawer ===================== */
function viewPlayersHome(lid){
  const L=D.L.find(l=>l.id===lid)||D.L[0];
  $("#app").innerHTML=`<h2>Classifiche giocatori <span class="muted">${esc(L.n)} · ${esc(lgSeason(L))}</span></h2>
   <div class="card ldc">${leaders(L,"viewPlayersHome",30)}</div>`;
}
function drawer(open){ const d=$("#drawer"), m=$("#dmask"); if(!d) return; if(!open&&ovIs("drawer")){ ovClose("drawer"); return; }
  if(open){ const q=$("#dq"); if(q) q.value=""; buildCtx(); ovPush("drawer",()=>drawer(false)); } else ovForget("drawer"); d.classList.toggle("open",!!open); m.classList.toggle("open",!!open); }
/* menu laterale contestuale: sezioni della pagina corrente + strumenti della sezione (niente doppioni del menu in alto) */
function hText(h){ let t=""; h.childNodes.forEach(n=>{ if(n.nodeType===3) t+=n.textContent; else if(n.nodeType===1&&!n.classList.contains("muted")&&!n.classList.contains("info")&&n.tagName!=="BUTTON"&&n.tagName!=="SPAN") t+=n.textContent; else if(n.nodeType===1&&n.classList.contains("tm")) t+=n.textContent; }); return t.replace(/\s+/g," ").trim(); }
function dGo(id){ drawer(false); if(id.startsWith("seg:")){ const [,k,t]=id.split(":"); segGo(k,t); return; } const e=document.getElementById(id); revealPane(e); if(e) setTimeout(()=>e.scrollIntoView({behavior:"smooth",block:"start"}),30); }
function buildTree(q){
  q=norm(q||""); const box=$("#dtree"); if(!box) return; const hit=s=>!q||norm(s).includes(q);
  box.innerHTML=D.L.map(L=>{
    const teams=L.t.map(t=>{
      const ps=t.p.map(id=>[id,D.P[id]]).filter(x=>x[1]); const pm=ps.filter(([id,p])=>hit(p.n));
      if(q&&!hit(t.n)&&!hit(L.n)&&!pm.length) return "";
      const list=(q&&!hit(t.n)&&!hit(L.n)?pm:ps).sort((a,b)=>(sv(b[1],"min")||0)-(sv(a[1],"min")||0));
      return `<details class="lv2" ${q&&pm.length&&!hit(t.n)?"open":""}><summary><span class="tm" style="display:inline-flex"><span class="sw" style="background:${t.col||"#888"}"></span>${esc(t.n)}</span></summary>
        <a class="dl" href="#/t/${t.id}">Rosa e classifica squadra</a><div class="lv3">${list.map(([id,p])=>`<a href="#/p/${id}"><span>${esc(p.n)}</span><span class="small">${esc(p.g==="P"?"POR":p.g==="D"?"DIF":p.g==="C"?"CEN":"ATT")}</span></a>`).join("")}</div></details>`;}).join("");
    if(!teams) return "";
    return `<details ${q?"open":""}><summary><b>${esc(L.n)}</b></summary><a class="dl" href="#/l/${L.id}">Classifica</a><a class="dl" href="#/r/${L.id}">Risultati</a>${teams}</details>`;
  }).join("")||`<div class="small" style="padding:10px">Nessun risultato</div>`;
}
let _dqT=null; document.addEventListener("input",e=>{ if(e.target&&e.target.id==="dq"){ clearTimeout(_dqT); const v=e.target.value; _dqT=setTimeout(()=>{ if(v.trim().length>=2) buildTree(v); else buildCtx(); },150); } });
document.addEventListener("keydown",e=>{ if(e.key==="Escape") drawer(false); });

/* ===================== Risultati e partite ===================== */
let MD = window.MATCH_DATA || {F:{},M:{}}; const MLEAGUE={}; const MFIX={};
function initMatches(m){ MD=m||MD; for(const lid in MD.F) MD.F[lid].forEach(r=>{MLEAGUE[r[0]]=+lid; MFIX[r[0]]=r;}); }
const tz={timeZone:"Europe/Rome"};
function dIt(u,withTime){ if(!u) return ""; const d=new Date(u); return d.toLocaleDateString("it-IT",{...tz,weekday:"short",day:"2-digit",month:"2-digit"})+(withTime?" "+d.toLocaleTimeString("it-IT",{...tz,hour:"2-digit",minute:"2-digit"}):""); }
function tName(id){ const t=TEAMS[id]; return t?t.sn||t.n:"Squadra "+id; }
function plink(name,pid){ return pid&&D.P[pid]?`<a href="#/p/${pid}" style="color:var(--text)">${esc(name)}</a>`:esc(name||""); }
function viewResults(lid,round){
  const L=D.L.find(l=>l.id===lid)||D.L[0]; const rows=(MD.F[L.id]||[]);
  if(!rows.length){ $("#app").innerHTML=`<div class="card">Calendario non disponibile.</div>`; return; }
  const rounds=[...new Set(rows.map(r=>r[1]))];
  const firstUn=rows.find(r=>r[7]===0); let cur=round?(isNaN(+round)?round:+round):(firstUn?firstUn[1]:rounds[rounds.length-1]);
  // se la giornata corrente non ha ancora partite giocate, mostra quella precedente
  if(!round){ const rr=rows.filter(r=>r[1]===cur); if(!rr.some(r=>r[7]===1)){ const i=rounds.indexOf(cur); if(i>0) cur=rounds[i-1]; } }
  const list=rows.filter(r=>r[1]===cur).sort((a,b)=>(a[2]||"").localeCompare(b[2]||""));
  const i=rounds.indexOf(cur);
  $("#app").innerHTML=`<h2>Risultati <span class="muted">${esc(L.n)} · ${esc(lgSeason(L))}</span></h2>
   <div class="card"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px">
     <button class="chip sq" aria-label="Giornata precedente" ${i<=0?"disabled":""} onclick="location.hash='#/r/${L.id}/${rounds[i-1]}'">‹</button>
     <select style="flex:1;min-width:0" onchange="location.hash='#/r/${L.id}/'+this.value">${rounds.map(r=>`<option value="${r}" ${r===cur?"selected":""}>Giornata ${r}</option>`).join("")}</select>
     <button class="chip sq" aria-label="Giornata successiva" ${i>=rounds.length-1?"disabled":""} onclick="location.hash='#/r/${L.id}/${rounds[i+1]}'">›</button></div>
   <div class="mlist">${list.map(r=>mrow(r)).join("")}</div>
   <div class="small" style="margin-top:8px">Orari in ora di Roma. Tocca una partita giocata per il riepilogo statistico.</div></div>`;
}
function matchShotSvg(sm,m){
  const C=["#3fbf7f","#5aa9ff","#a2afc1","#f2c46d"];
  // ogni squadra attacca verso x=105 nei dati: la squadra di casa viene ribaltata sulla metà sinistra
  const dots=sm.map(s=>{ const x=s[4]?105-s[0]:s[0], y=s[4]?68-s[1]:s[1]; return `<circle cx="${x}" cy="${y}" r="${1+Math.sqrt(s[2]/100)*4.5}" fill="${C[s[3]]}" fill-opacity="${s[3]===0?.95:.6}" stroke="${s[3]===0?"#fff":"none"}" stroke-width=".3" data-tip="${esc((s[5]||"")+" · "+s[6]+"′ · xG "+(s[2]/100).toFixed(2))}"></circle>`; }).join("");
  return pitch(0,0,dots)+`<div class="legend"><span>← ${esc(tName(m[3]))}</span><span>${esc(tName(m[4]))} →</span><span><i style="background:${C[0]}"></i>Gol</span><span><i style="background:${C[1]}"></i>Parato</span><span><i style="background:${C[2]}"></i>Fuori</span><span><i style="background:${C[3]}"></i>Murato</span><span>Dimensione = xG</span></div>`;
}
function lineupSvg(lu){
  let s="";
  lu.forEach((t,i)=>{ if(!t) return; t.s.forEach(p=>{ if(p[5]==null) return; let x=p[5]*52.5, y=p[6]*68; if(i===1){x=105-x; y=68-y;}
    s+=`<circle cx="${x}" cy="${y}" r="3.2" fill="${i?"#f2c46d":"#5aa9ff"}"/><text x="${x}" y="${y+1.2}" font-size="2.8" text-anchor="middle" fill="#0b1420" font-weight="700">${esc(p[0]||"")}</text><text x="${x}" y="${y+6.2}" font-size="2.5" text-anchor="middle" fill="#e9eef5">${esc((p[1]||"").split(" ").slice(-1)[0])}</text>`; }); });
  return pitch(0,0,s);
}
function viewMatch(mid,tab){
  const m=MFIX[mid], d=MD.M[mid]; const L=LBY[MLEAGUE[mid]]||D.L.find(l=>l.id===MLEAGUE[mid]);
  if(m&&!d&&typeof BD!=="undefined"&&BD&&BD.U[mid]){ const tabs=bPron(mid);
    $("#app").innerHTML=`<div class="crumbs"><a href="#/bet/${L.id}">‹ Scommesse · ${esc(L.n)}</a> · <a href="#/r/${L.id}/${m[1]}">Giornata ${m[1]}</a></div>
     <div class="card sbcard" style="text-align:center"><div class="small">${dIt(m[2],true)}</div>
     <div class="scoreb"><a href="#/t/${m[3]}">${crest(tName(m[3]),(TEAMS[m[3]]||{}).col,48,true)}<span>${esc(tName(m[3]))}</span></a><div class="sb-sc up">${new Date(m[2]).toLocaleTimeString("it-IT",{...tz,hour:"2-digit",minute:"2-digit"})}<small>da giocare</small></div><a href="#/t/${m[4]}">${crest(tName(m[4]),(TEAMS[m[4]]||{}).col,48,true)}<span>${esc(tName(m[4]))}</span></a></div></div>`+segTabs("match",tabs,tab||"pron"); return; }
  if(!m||!d){ $("#app").innerHTML=`<div class="card">Dettagli non disponibili.</div>`; return; }
  const icon={G:"⚽",P:"⚽ (rig.)",OG:"⚽ (aut.)",Y:"🟨",R:"🟥",YR:"🟨🟥",S:"⇄",MP:"✕ rig. sbagliato"};
  const ev=d.e.filter(e=>e[2]!=="S").map(e=>{ const txt=`<span class="small">${e[0]}${e[1]?"+"+e[1]:""}′</span> ${icon[e[2]]||""} ${plink(e[4],e[6])}${e[5]&&e[2]!=="S"?` <span class="small">(assist ${esc(e[5])})</span>`:""}`;
    return `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:5px 0;border-bottom:1px solid var(--line)"><div style="text-align:right">${e[3]?txt:""}</div><div>${e[3]?"":txt}</div></div>`; }).join("");
  const subs=d.e.filter(e=>e[2]==="S").map(e=>`<div class="small" style="padding:3px 0">${e[0]}′ ${e[3]?esc(tName(m[3])):esc(tName(m[4]))}: entra ${esc(e[4])}, esce ${esc(e[5]||"")}</div>`).join("");
  const num=v=>parseFloat(String(v).replace(",","."))||0;
  const stats=d.st.map(([lab,h,a])=>{ const hv=num(h), av=num(a), tot=hv+av||1;
    return `<div style="padding:6px 0;border-bottom:1px solid var(--line)"><div style="display:flex;justify-content:space-between"><b class="${hv>av?"":""}" style="color:${hv>av?"var(--acc)":"var(--text)"}">${esc(h)}${lab==="Possesso palla"?"%":""}</b><span class="small">${esc(lab)}</span><b style="color:${av>hv?"#f2c46d":"var(--text)"}">${esc(a)}${lab==="Possesso palla"?"%":""}</b></div>
     <div style="display:flex;gap:4px;margin-top:4px"><div class="bar" style="flex:1;direction:rtl"><i style="width:${hv/tot*100}%;background:#5aa9ff"></i></div><div class="bar" style="flex:1"><i style="width:${av/tot*100}%;background:#f2c46d"></i></div></div></div>`; }).join("");
  const luList=(t,i)=>t?`<div><h3 style="margin:0 0 6px;font-size:13px">${esc(tName(i?m[4]:m[3]))} <span class="muted">${esc(t.f||"")}${t.c?" · all. "+esc(t.c):""}</span></h3><table>${t.s.map(p=>`<tr><td>${esc(p[0]||"")} ${plink(p[1],p[4])}${p[3]?` <span class="small">↓${p[3]}′</span>`:""}</td><td>${p[2]?fmt(+p[2],"d1"):""}</td></tr>`).join("")}
     <tr><td colspan="2" class="small" style="padding-top:10px">Panchina</td></tr>${t.b.filter(p=>p[3]||p[2]).map(p=>`<tr><td>${esc(p[0]||"")} ${plink(p[1],p[4])} <span class="small">↑${p[3]||""}′</span></td><td>${p[2]?fmt(+p[2],"d1"):""}</td></tr>`).join("")}</table></div>`:"";
  $("#app").innerHTML=`<div class="crumbs"><a href="#/r/${L.id}/${m[1]}">‹ ${esc(L.n)} · Giornata ${m[1]}</a></div>
   <div class="card sbcard" style="text-align:center"><div class="small">${dIt(m[2],true)}</div>
    <div class="scoreb"><a href="#/t/${m[3]}">${crest(tName(m[3]),(TEAMS[m[3]]||{}).col,48,true)}<span>${esc(tName(m[3]))}</span></a><div class="sb-sc">${m[5]}<i>–</i>${m[6]}<small>Finale</small></div><a href="#/t/${m[4]}">${crest(tName(m[4]),(TEAMS[m[4]]||{}).col,48,true)}<span>${esc(tName(m[4]))}</span></a></div>
    ${d.pom?`<div class="small" style="margin-top:8px">Migliore in campo: ${esc(d.pom[0])} (${esc(d.pom[1])}) · ${esc(d.pom[2])}</div>`:""}</div>
   ${segTabs("match",[["info","Partita",`<div class="grid g2">
    <div class="card"><h3>Cronologia</h3>${ev||'<div class="small">Nessun evento.</div>'}${subs?`<div style="margin-top:10px">${subs}</div>`:""}</div>
    <div class="card"><h3>Statistiche</h3>${stats}</div>
    ${d.sm&&d.sm.length?`<div class="card"><h3>Shot map</h3>${matchShotSvg(d.sm,m)}</div>`:""}
    ${d.top&&d.top.length?`<div class="card"><h3>Migliori per voto</h3><table>${d.top.map(p=>`<tr><td>${plink(p[0],p[3])} <span class="small">${esc(tName(p[1]?m[4]:m[3]))}</span></td><td>${rtBadge(+p[2])}</td></tr>`).join("")}</table></div>`:""}
    ${d.lu&&(d.lu[0]||d.lu[1])?`<div class="card" style="grid-column:1/-1"><h3>Formazioni</h3><div style="max-width:760px;margin:0 auto">${lineupSvg(d.lu)}</div><div class="grid g2" style="margin-top:12px">${luList(d.lu[0],0)}${luList(d.lu[1],1)}</div></div>`:""}
   </div>`],["pron","Pronostico",typeof bPost==="function"?bPost(mid,m):""]],tab==="pron"?"pron":"info")}`;
}

/* ===================== Statistiche squadra ===================== */
const T_LOWER=new Set(["m_def","m_cora","m_card","b_kf","sp_xg_a","sp_xg_pm_a","sp_g_a","sp_sh_a","cor_a_pm","xg_cor_a","spcor_g_a","spfk_g_a","spfkd_g_a","sppen_sh_a","pen_pct_a","l","npxga","ga","ga_pm","xga","xga_pm","sh_a_pm","sot_a_pm","bc_a_pm","xgsh_a","tob_a_pm","ppda","pasp_a_pm","fo_pm","yc_pm","rc_pm","spga","penc","gamxga","bcm_pm","off_pm","xg_a_pm"]);
const T_NEUTRAL=new Set(["b_o15","b_o25","b_o35","b_gg","b_gtot","b_ctot","b_c95","b_ktot","b_k45","b_ka","sp_share","sp_share_a","spisp_xg","spti_xg","pl","d","sv_pm","clr_pm","blk_pm"]);
function tv(id,k){ const x=D.TS&&D.TS[id]; return x&&x.v[k]!=null?x.v[k]:null; }
function teamCalendar(t,L){
  const rows=(MD.F[L.id]||[]).filter(r=>r[3]===t.id||r[4]===t.id).slice().sort((a,b)=>(a[2]||"").localeCompare(b[2]||""));
  if(!rows.length) return `<div class="card muted">Calendario n.d.</div>`;
  const played=rows.filter(r=>r[7]===1).length;
  return `<h2 class="ph2">Calendario <span class="muted">${esc(L.n)} · ${played} giocate su ${rows.length}</span></h2><div class="card pad0"><div class="mlist">${rows.map(r=>mrow(r,t.id)).join("")}</div>
  <div class="small muted" style="padding:10px 14px">Orari in ora di Roma. Tocca una partita giocata per il riepilogo. Gli orari delle giornate lontane possono essere provvisori.</div></div>`;
}
/* riga partita stile app: data/ora a sinistra, squadre una sotto l'altra con punteggio, esito a destra */
function mrow(r,me){ const played=r[7]===1, live=r[7]===2, canc=r[7]===3, link=((played||live)&&MD.M[r[0]])||(r[7]===0&&typeof BD!=="undefined"&&BD&&BD.U[r[0]]);
  const tz={timeZone:"Europe/Rome"}; const d=r[2]?new Date(r[2]):null;
  const day=d?d.toLocaleDateString("it-IT",{...tz,day:"2-digit",month:"2-digit"}):"n.d.", hr=d?d.toLocaleTimeString("it-IT",{...tz,hour:"2-digit",minute:"2-digit"}):"";
  const side=(id,g,og)=>{ const tm=TEAMS[id]||{}; const w=(played||live)&&g>og; return `<div class="mr-s${w?" w":""}${me===id?" me":""}">${crest(tName(id),tm.col,20,true)}<span class="ell">${esc(tName(id))}</span><b>${played||live?g:""}</b></div>`; };
  let res="";
  if(me&&played){ const gf=r[3]===me?r[5]:r[6], ga=r[3]===me?r[6]:r[5]; const o=gf>ga?"V":gf===ga?"N":"P"; res=`<span class="fpill ${o==="V"?"w":o==="N"?"d":"l"} sm"><b>${o}</b></span>`; }
  const tcol=`<div class="mr-t"><span>${day}</span><span class="${live?"live":""}">${canc?"rinv.":live?"live":played?"Finale":hr}</span>${me?`<span class="muted">${r[1]}ª</span>`:""}</div>`;
  const inner=`${tcol}<div class="mr-teams">${side(r[3],r[5],r[6])}${side(r[4],r[6],r[5])}</div><div class="mr-r">${res}${link?`<span class="chev">›</span>`:""}</div>`;
  return link?`<a class="mrow" href="#/m/${r[0]}">${inner}</a>`:`<div class="mrow">${inner}</div>`; }
function formChips(f){ return (f||[]).map(r=>`<a class="fpill ${r[5]==="V"?"w":r[5]==="N"?"d":"l"}" href="#/m/${r[0]}" title="${esc((r[2]?"vs ":"@ ")+tName(r[1])+" "+r[3]+"-"+r[4])}"><b>${r[5]}</b><span>${r[3]}-${r[4]}</span></a>`).join(""); }
function teamStatTables(ids,cols,flt,sec,split){
  sec=sec||(ids.length>1?"team-compare":"team-stat");
  return D.meta.tgroups.filter(([title])=>!flt||flt(title)).map(([title,items])=>{
    const gsec=split?(title==="Calci piazzati"?"team-cp":"team-stat"):sec; /* fase 3: memoria cs_stg_open delle vecchie sezioni conservata */
    const prev=[], pcts=[]; let nRows=0;
    const rows=items.map(([k,l,f,tip])=>{ const vals=ids.map(id=>tv(id,k)); if(vals.every(v=>v==null)) return "";
      nRows++;
      const pcs=ids.map(id=>tPct(id,k));
      if(prev.length<3){
        const bits=vals.map(v=>fmt(v,f));
        prev.push(`${l} ${bits.join(" / ")}`);
      }
      pcs.forEach(([pc,nt])=>{ if(pc!=null && !nt) pcts.push(pc); });
      let win=-1; if(ids.length===2&&!T_NEUTRAL.has(k)&&vals[0]!=null&&vals[1]!=null&&vals[0]!==vals[1]) win=(T_LOWER.has(k)?vals[0]<vals[1]:vals[0]>vals[1])?0:1;
      return `<tr class="lbrow" data-lb="t|${ids.join(",")}|${k}"><td>${esc(l)}${info(tip)}</td>${vals.map((v,i)=>{ const [pc,nt,pt]=pcs[i]; return ids.length===1?`<td>${fmt(v,f)}</td><td>${v==null?"":pctCell(pc,nt,pt)}</td>`:`<td class="${i===win?"win":""}">${fmt(v,f)}<div>${v==null?"":pctCell(pc,nt,pt)}</div></td>`; }).join("")}</tr>`; }).join("");
    if(!rows) return "";
    const table=`<table><tr><th>Statistica</th>${cols.map(c=>`<th>${c}</th>`).join("")}${ids.length===1?`<th title="Percentile vs squadre dello stesso campionato">Pct.</th>`:""}</tr>${rows}</table>`;
    return stgCard(gsec, title, table, stgPreview(prev, pcts), nRows);
  }).join("");
}
function teamPan(t,L){
  const rows=(MD.F[L.id]||[]).filter(r=>(r[3]===t.id||r[4]===t.id)).slice().sort((a,b)=>(a[2]||"").localeCompare(b[2]||""));
  const nx=rows.filter(r=>r[7]===0).slice(0,3), last=rows.filter(r=>r[7]===1).slice(-3).reverse();
  const blk=(title,arr)=>arr.length?`<div class="card pad0"><div class="pch" style="padding:12px 14px 0"><h3>${title}</h3><a class="pmore" href="javascript:void 0" onclick="segGo('team','cal')">Tutte ›</a></div><div class="mlist">${arr.map(r=>mrow(r,t.id)).join("")}</div></div>`:"";
  return blk("Prossime partite",nx)+blk("Ultime partite",last)+teamOverview(t,L);
}
function teamOverview(t,L){
  const T=D.TS&&D.TS[t.id]; if(!T) return "";
  const ha=T.ha, row=(n,x)=>`<tr><td>${n}</td><td>${x[0]}</td><td>${x[1]}</td><td>${x[2]==null?ND:fmt(x[2],"d2")}</td><td>${x[3]}-${x[4]}</td><td>${x[5]==null?ND:fmt(x[5],"d2")}</td><td>${x[6]==null?ND:fmt(x[6],"d2")}</td></tr>`;
  return `<div class="grid g3" style="margin-top:12px">
   <div class="card"><h3>xG e punti attesi</h3>
     <div class="kpis" style="margin-top:0">${[["xg","xG fatti","d2"],["xga","xG subiti","d2"],["xgd","Diff. xG","d2"],["xpts","xPts","d2"],["ptsmxp","Punti − xPts","d2"]].map(k=>`<div class="kpi"><b>${fmt(tv(t.id,k[0]),k[2])}</b><span>${k[1]}</span></div>`).join("")}</div></div>
   <div class="card"><h3>Casa e trasferta</h3><table><tr><th></th><th>G</th><th>Pt</th><th>Pt/g</th><th>Gol</th><th>xG</th><th>xGA</th></tr>${row("Casa",ha[0])}${row("Trasferta",ha[1])}</table></div>
   <div class="card"><h3>Radar percentili <span class="muted">vs squadre della ${esc(L.n)}</span>${info("Percentile tra le squadre dello stesso campionato (0 = peggiore, 100 = migliore; per xGA e PPDA conta il valore più basso).")}</h3>${radarSvg(T.r,D.meta.tradar)}</div>
  </div>`;
}
function teamStatsHTML(t,flt,sec){ const T=D.TS&&D.TS[t.id]; if(!T) return `<div class="card muted">Statistiche squadra n.d.</div>`; sec=sec||"team-stat"; const h=teamStatTables([t.id],["Valore"],flt,sec,true); if(!h) return "";
  return `<div class="grid g2">${h}</div><p class="small">Medie a partita calcolate dalle statistiche partita FotMob. Calci piazzati dalle situazioni di tiro delle shot map FotMob. Non disponibili: ${esc(D.meta.tnd.join("; "))}.</p>`;
}
function teamPicker(id,slot,other){
  return `<div class="picker"><input placeholder="Cerca squadra (tutti i campionati)…" autocomplete="off" oninput="teamPick(${slot},this.value,'${other}')" value="${id&&TEAMS[id]?esc(TEAMS[id].n):""}"><div class="qres" id="tpr${slot}"></div></div>`;
}
function teamPick(slot,q,other){
  const box=document.getElementById("tpr"+slot); q=norm(q.trim()); if(q.length<2){box.style.display="none";return;}
  const r=Object.values(TEAMS).filter(t=>norm(t.n).includes(q)).slice(0,12);
  box.innerHTML=r.map(t=>`<a href="${slot===0?`#/tc/${t.id}/${other}`:`#/tc/${other}/${t.id}`}"><span>${esc(t.n)}</span><span class="small">${esc(LEAGUE_OF[t.id].n)}</span></a>`).join("")||`<a><span class="small">Nessun risultato</span></a>`;
  box.style.display="block";
}
function viewTeamCompare(a,b){
  setLeagueChip(null,"tc"); const A=TEAMS[a], B=TEAMS[b], CA="#5aa9ff", CB="#f2c46d"; let body="";
  if(A&&B&&D.TS[a]&&D.TS[b]){
    const card=(t,c)=>{ const L=LEAGUE_OF[t.id]; return `<div class="card" style="border-top:3px solid ${c}"><a href="#/t/${t.id}" class="pname" style="font-size:20px;display:block"><span class="tm"><span class="sw" style="background:${t.col||"#888"}"></span>${esc(t.n)}</span></a><p class="psub">${esc(L.n)} · ${t.rk}° · ${t.pts} punti</p><div>${formChips(D.TS[t.id].f5)}</div></div>`; };
    body=`<div class="grid g2" style="margin-top:14px">${card(A,CA)}${card(B,CB)}</div>
     <div style="margin-top:14px;max-width:640px"><div class="card"><h3>Radar percentili sovrapposti${info("Ogni squadra è confrontata con le squadre del proprio campionato.")}</h3>${radarOverlay([{c:CA,v:D.TS[a].r},{c:CB,v:D.TS[b].r}],D.meta.tradar)}<div class="legend"><span><i style="background:${CA}"></i>${esc(A.n)}</span><span><i style="background:${CB}"></i>${esc(B.n)}</span></div></div></div>
     <p class="small" style="margin:14px 0 8px">In evidenza il valore migliore (per gol e xG subiti, PPDA, falli e cartellini vince il più basso).</p>
     ${stgTools("team-compare")}<div class="grid g2">${teamStatTables([a,b],[`<span style="color:${CA}">${esc(A.sn||A.n)}</span>`,`<span style="color:${CB}">${esc(B.sn||B.n)}</span>`],null,"team-compare")}</div>`;
  } else body=`<div class="card" style="margin-top:14px">${emptyBox("swap","Scegli due squadre","Anche di campionati diversi.")}</div>`;
  $("#app").innerHTML=`<h2>Confronta squadre</h2><div class="grid g2"><div><div class="small" style="margin-bottom:4px;color:${CA}">Squadra 1</div>${teamPicker(a,0,b)}</div><div><div class="small" style="margin-bottom:4px;color:${CB}">Squadra 2</div>${teamPicker(b,1,a)}</div></div>${body}`;
}
initMatches();
init(D); loadRemote(false);
/* ===================== Panoramica (fase 2): pagina iniziale di Campionati ===================== */
function panHead(t,href,more){ return `<div class="pch"><h3>${esc(t)}</h3>${href?`<a class="pmore" href="${href}">${esc(more||"Vedi tutto")} <span aria-hidden="true">›</span></a>`:""}</div>`; }
function viewPan(lid){
  const L=D.L.find(l=>l.id===lid)||D.L[0]; lid=L.id; const tzr={timeZone:"Europe/Rome"};
  const F=(typeof MD!=="undefined"&&MD&&MD.F&&MD.F[lid])||[]; const nx=F.find(r=>r[7]===0); const rnd=nx?nx[1]:null;
  let ms=rnd!=null?F.filter(r=>r[1]===rnd&&r[7]===0):[];
  /* giornata quasi finita: aggiungi anche la successiva */
  if(ms.length&&ms.length<5){ const r2=F.filter(r=>r[1]===rnd+1&&r[7]===0); ms=ms.concat(r2); }
  const bu=id=>(typeof BD!=="undefined"&&BD&&BD.U)?BD.U[id]:null;
  const pc0=x=>x==null?"–":Math.round(x*100)+"%";
  const mrow=r=>{ const d=r[2]?new Date(r[2]):null, u=bu(r[0]); const p=u&&u.x;
    const side=id=>`<span class="pms">${crest(tName(id),(TEAMS[id]||{}).col,20,true)}<span class="ell">${esc(tName(id))}</span></span>`;
    return `<a class="pmr" href="#/m/${r[0]}"><span class="pmt">${d?`<span>${esc(d.toLocaleDateString("it-IT",{...tzr,weekday:"short",day:"2-digit"}))}</span><b>${d.toLocaleTimeString("it-IT",{...tzr,hour:"2-digit",minute:"2-digit"})}</b>`:"<span>n.d.</span>"}</span><span class="pmn">${side(r[3])}${side(r[4])}</span>${p?`<span class="pmp" aria-label="Probabilità 1 X 2"><i><small>1</small>${pc0(p[0])}</i><i><small>X</small>${pc0(p[1])}</i><i><small>2</small>${pc0(p[2])}</i></span>`:""}</a>`; };
  const rset=[...new Set(ms.map(r=>r[1]))]; let lr=null;
  const ml=ms.map(r=>{ let g=""; if(rset.length>1&&r[1]!==lr){ lr=r[1]; g=`<div class="pcap pgr">${r[1]}ª giornata</div>`; } return g+mrow(r); }).join("");
  const c1=`<div class="card pcard">${panHead(rset.length>1?"Prossime partite":rnd!=null?`Prossima giornata · ${rnd}ª`:"Prossima giornata",`#/r/${lid}`,"Partite")}${ms.length?`<div class="pml">${ml}</div>${ms.some(r=>bu(r[0]))?`<div class="small pnote">Probabilità 1 X 2 del modello. Tocca una partita per tutti i mercati.</div>`:""}`:emptyBox("cal","Nessuna partita in programma","Il calendario della prossima giornata non è ancora disponibile.")}</div>`;
  const tb=L.t.slice().sort((a,b)=>(a.rk||99)-(b.rk||99)).slice(0,5);
  const c2=`<div class="card pcard">${panHead("Classifica",`#/l/${lid}`,"Completa")}<div class="pst"><div class="psh"><span>#</span><span>Squadra</span><span>G</span><span>DR</span><span>Pt</span></div>${tb.map(t=>`<a class="psr" href="#/t/${t.id}"><span class="psk">${t.rk}</span><span class="psn">${crest(t.n,t.col,20,true)}<span class="ell">${esc(t.n)}</span></span><span>${t.pl??0}</span><span>${(t.gf-t.ga)>0?"+":""}${t.gf-t.ga}</span><b>${t.pts}</b></a>`).join("")}</div></div>`;
  const top=(k,n)=>{ const ps=[]; L.t.forEach(t=>t.p.forEach(id=>{ const p=D.P[id]; const v=p&&p.v?sv(p,k):null; if(v!=null&&v>0) ps.push([id,p,v]); })); return ps.sort((a,b)=>b[2]-a[2]).slice(0,n); };
  const prow=([id,p,v],i,f)=>`<a class="ppr" href="#/p/${id}"><span class="psk">${i+1}</span><span class="ppn"><b class="ell">${esc(p.n)}</b><small class="ell">${esc((TEAMS[p.t]||{}).n||"")}</small></span><b class="ppv">${fmt(v,f)}</b></a>`;
  const g=top("g",3), a=top("a",3);
  const c3=g.length?`<div class="card pcard">${panHead("Migliori giocatori",`#/gioc/${lid}`,"Classifiche")}<div class="pg2"><div><div class="pcap">Gol</div>${g.map((x,i)=>prow(x,i,"i")).join("")}</div>${a.length?`<div><div class="pcap">Assist</div>${a.map((x,i)=>prow(x,i,"i")).join("")}</div>`:""}</div></div>`:"";
  let c4=""; if(typeof ltsRows==="function"&&typeof ltsHas==="function"&&ltsHas(L,"xg_pm")){ const {out}=ltsRows(L,"xg_pm"); const t3=out.slice(0,3);
    if(t3.length) c4=`<div class="card pcard">${panHead("Statistiche squadre · xG a partita",`#/ts/${lid}/xg_pm`,"Tutte")}${t3.map((r,i)=>`<a class="ppr" href="#/t/${r.t.id}"><span class="psk">${i+1}</span><span class="ppn psn">${crest(r.t.n,r.t.col,20,true)}<b class="ell">${esc(r.t.n)}</b></span><b class="ppv">${fmt(r.v,"d2")}</b></a>`).join("")}</div>`; }
  $("#app").innerHTML=`<h2 class="hubdup">${esc(L.n)}</h2>${c1}${c2}${c3}${c4}`;
}
