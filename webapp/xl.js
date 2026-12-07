"use strict";
/* ===== Competizioni UEFA e Altre leghe =====
   Ogni competizione è un file a parte (data/lg/<id>.js) caricato solo quando serve; gli ambiti restano separati:
   D.L contiene solo i campionati dell'ambito corrente, quindi liste, pool, percentili e selettori non mescolano i Top 5 con le altre leghe. */
const XI=window.LG_INDEX||{leagues:[],groups:[],tl:{},coef:{}};
const LG_REMOTE="https://david-eight.github.io/calcio-stats-data/data/lg/";
const XL={}, XRAW={}, XWAIT={}, LBY={}; let TOPL=null, SCOPE="top5";
const SCOPES=[["top5","Top 5"],["uefa","Competizioni UEFA"],["eu","Altre leghe · Europa"],["row","Altre leghe · Resto del mondo"],["min","Altre leghe · Serie minori"]];
const TOP5IDS=new Set([55,47,87,54,53]);
const UEFA_IDS=new Set([42,73,10216]);
function xInfo(id){ return XI.leagues.find(l=>l.id===+id)||null; }
function scopeOf(id){ id=+id; if(TOP5IDS.has(id)) return "top5"; const x=xInfo(id); return x?x.grp:null; }
function scopeIds(s){ return s==="top5"?(TOPL||D.L).map(L=>L.id):XI.leagues.filter(l=>l.grp===s).map(l=>l.id); }
function scopeName(s){ return (SCOPES.find(x=>x[0]===s)||[0,""])[1]; }
function scopeLeagues(){ return scopeIds(SCOPE).map(id=>LBY[id]||xInfo(id)).filter(Boolean); }
function lgName(id){ const L=LBY[id]||xInfo(id); return L?L.n:"Lega "+id; }
function lgSeason(L){ return (L&&L.season)||D.meta.stagione; }
/* chiamata da init(): i Top 5 sono la base, i pacchetti già caricati vengono reinseriti (es. dopo l'aggiornamento remoto dei dati) */
function xAfterInit(){ TOPL=D.L.slice(); TOPL.forEach(L=>LBY[L.id]=L); const s=SCOPE; Object.keys(XRAW).forEach(id=>xMerge(+id,XRAW[id])); SCOPE="top5"; setScope(s); }
function setScope(s){ if(!s||!TOPL) return; const L=s==="top5"?TOPL:scopeIds(s).filter(id=>XL[id]).map(id=>XL[id]);
  if(!L.length) return; if(SCOPE!==s||D.L!==L){ SCOPE=s; D.L=L; } }
/* mappe giocatore/partita -> lega per riaprire un link diretto prima di aver caricato il pacchetto */
function xMap(){ try{ return JSON.parse(localStorage.getItem("cs_xmap")||"{}"); }catch(e){ return {}; } }
let XPM=null, XMM=null;
function xIdxMaps(){ if(XPM) return; XPM={}; XMM={}; for(const l in (XI.pl||{})) XI.pl[l].forEach(i=>XPM[i]=+l); for(const l in (XI.ml||{})) XI.ml[l].forEach(i=>XMM[i]=+l); }
function xPlg(pid){ const n=+pid; if(n>=1e8){ const l=Math.floor(n/1e7); if(UEFA_IDS.has(l)) return l; } xIdxMaps(); if(XPM[n]) return XPM[n]; const m=xMap(); return (m.p&&m.p[pid])||null; }
function xMlg(mid){ xIdxMaps(); if(XMM[+mid]) return XMM[+mid]; const m=xMap(); return (m.m&&m.m[mid])||null; }
function xSaveMap(id,pk){ if(UEFA_IDS.has(id)) return; try{ const m=xMap(); m.p=m.p||{}; m.m=m.m||{};
  Object.keys(m.p).forEach(k=>{ if(m.p[k]===id) delete m.p[k]; }); Object.keys(pk.P).forEach(k=>m.p[k]=id); pk.F.forEach(r=>m.m[r[0]]=id);
  localStorage.setItem("cs_xmap",JSON.stringify(m)); }catch(e){} }
function loadPack(id){ id=+id; if(XL[id]) return Promise.resolve(XL[id]); if(XWAIT[id]) return XWAIT[id].p;
  let res,rej; const p=new Promise((a,b)=>{res=a;rej=b;}); XWAIT[id]={p,res,rej};
  const v=String(XI.agg||"").replace(/\D/g,"");
  const tryS=(src,next)=>{ const s=document.createElement("script"); s.src=src+"?v="+v; s.async=true;
    s.onerror=()=>{ s.remove(); if(next) next(); else { delete XWAIT[id]; rej(new Error("load")); } }; document.head.appendChild(s); };
  tryS("data/lg/"+id+".js",()=>tryS(LG_REMOTE+id+".js"));
  return p; }
function LGLOAD(id,pk){ XRAW[id]=pk; xMerge(id,pk); const w=XWAIT[id]; delete XWAIT[id]; if(w) w.res(XL[id]); }
function xMerge(id,pk){
  const base=D.S.length; (pk.S||[]).forEach(s=>D.S.push(s));
  for(const pid in pk.P){ const p=pk.P[pid]; if(p.hi||p.hi0){ p.hi0=p.hi0||p.hi; p.hi=p.hi0.map(r=>{ const x=r.slice(); if(x[1]!=null) x[1]+=base; if(x[13]!=null) x[13]+=base; return x; }); } D.P[pid]=p; }
  D.TS=D.TS||{}; Object.assign(D.TS,pk.TS||{});
  const L=pk.L; L.x=1; L.cov=pk.cov; L.agg=pk.agg; L.imp=pk.imp; L.t.forEach(t=>{TEAMS[t.id]=t; LEAGUE_OF[t.id]=L;}); XL[id]=L; LBY[id]=L;
  MD.F[id]=pk.F; Object.assign(MD.M,pk.M||{}); pk.F.forEach(r=>{MLEAGUE[r[0]]=id; MFIX[r[0]]=r;});
  if(pk.B&&typeof BD!=="undefined"&&BD){ Object.assign(BD.L,pk.B.L||{}); Object.assign(BD.U,pk.B.U||{}); if(typeof olMerge==="function") olMerge(); BD.P=BD.P||{}; Object.assign(BD.P,pk.B.P||{}); (BD.BTX=BD.BTX||{})[id]=pk.B.BT; (BD.SRCX=BD.SRCX||{})[id]=pk.B.src; }
  IDX=null; for(const k in POOL) delete POOL[k]; if(typeof CAT!=="undefined") CAT=null;
}
function xLoading(id){ const x=xInfo(id); $("#app").innerHTML=`<div class="card xload"><div class="spin"></div><div><b>Caricamento ${esc(x?x.n:"competizione")}…</b><div class="small">${x?`${x.kb>1024?fmt(x.kb/1024,"d1")+" MB":x.kb+" KB"} · `:""}i dati delle competizioni UEFA e delle altre leghe si scaricano solo quando li apri.</div></div></div>`; }
function xFail(id){ const x=xInfo(id); $("#app").innerHTML=`<div class="card bwarn"><b>Impossibile caricare ${esc(x?x.n:"la competizione")}.</b><div class="small" style="margin-top:4px">Serve la connessione: nell'APK sono inclusi solo i Top 5, le altre competizioni si scaricano da GitHub Pages al primo uso.</div><button class="chip act" style="margin-top:8px" onclick="route()">Riprova</button></div>`; }
/* aggancio al router: carica il pacchetto se serve e sceglie l'ambito giusto. true = gestito (attesa caricamento) */
function xRoute(h){
  const v=h[0], a=h[1]; let lid=null;
  const tl=x=>LEAGUE_OF[x]?LEAGUE_OF[x].id:(XI.tl[x]||null);
  if(["l","r","gioc","bet","ts"].includes(v)&&+a) lid=+a;
  else if(v==="t"&&+a) lid=tl(+a);
  else if(v==="tc"){ const ids=[+a,+h[2]].filter(Boolean); const need=ids.map(tl).filter(l=>l&&!TOP5IDS.has(l)&&!XL[l]);
    if(need.length){ xLoading(need[0]); Promise.all(need.map(loadPack)).then(route,()=>xFail(need[0])); return true; } if(ids.length) lid=tl(ids[0]); }
  else if(v==="p"&&a) lid=D.P[a]?(LEAGUE_OF[D.P[a].t]||{}).id:xPlg(a);
  else if(v==="m"&&a) lid=MLEAGUE[a]||xMlg(a);
  else if(v==="fanta") lid=55;
  else if(v==="c"){ const need=[h[1],h[2]].filter(x=>x&&!D.P[x]).map(xPlg).filter(l=>l&&!XL[l]);
    if(need.length){ xLoading(need[0]); Promise.all(need.map(loadPack)).then(route,()=>xFail(need[0])); return true; } return false; }
  if(lid==null) return false;
  if(!TOP5IDS.has(lid)&&!XL[lid]){ if(!xInfo(lid)) return false; xLoading(lid); loadPack(lid).then(()=>route(),()=>xFail(lid)); return true; }
  setScope(scopeOf(lid)); return false;
}
function scopeSel(){ const has=s=>s==="top5"||scopeIds(s).length;
  return `<label class="scsel"><span class="sr">Competizioni</span><select aria-label="Competizioni" onchange="goScope(this.value)">${SCOPES.filter(([s])=>has(s)).map(([s,l])=>`<option value="${s}" ${s===SCOPE?"selected":""}>${esc(l)}</option>`).join("")}</select></label>`; }
function goScope(s){ const id=scopeIds(s)[0]; if(!id) return; location.hash=NAVV==="gioc"?`#/gioc/${id}`:NAVV==="r"?`#/r/${id}`:NAVV==="ts"?`#/ts/${id}`:`#/l/${id}`; }

/* ---------- vista competizione: classifica / gironi / tabellone ---------- */
const KO_N={playoff:"Spareggi",final:"Finale"};
function koName(s){ if(KO_N[s]) return KO_N[s]; const m=String(s).match(/^1\/(\d+)$/); if(m) return {"8":"Ottavi","4":"Quarti","2":"Semifinali","16":"Sedicesimi"}[m[1]]||("1/"+m[1]); return s; }
function koBracket(L){ const ko=L.ko||[]; if(!ko.length) return `<div class="card"><div class="small">Tabellone non ancora disponibile.</div></div>`;
  const tnm=(id,n)=>id&&TEAMS[id]?TEAMS[id].n:(n||"Da definire");
  const side=(x)=>{ const a=x[1], b=x[3]; return b?`<span class="ko-or"><span class="ell">${esc(tnm(a,x[0]))}</span><small>o ${esc(tnm(b,x[2]))}</small></span>`:`<span class="ell">${a&&TEAMS[a]?`<a href="#/t/${a}">${esc(tnm(a,x[0]))}</a>`:esc(tnm(a,x[0]))}</span>`; };
  return ko.filter(([,mus])=>mus&&mus.length).map(([stage,mus])=>{ const seen=new Set(); const list=mus.filter(mu=>{ const k=[mu.h[1],mu.h[3],mu.a[1],mu.a[3]].sort().join(","); if(seen.has(k)) return false; seen.add(k); return true; });
    return `<div class="card"><h3>${esc(koName(stage))} <span class="muted">${list.length} accoppiamenti${list[0]&&list[0].dd?` · sorteggio/date dal ${new Date(list[0].dd).toLocaleDateString("it-IT",{day:"2-digit",month:"2-digit",year:"numeric"})}`:""}</span></h3>
    <div class="kol">${list.map(mu=>{ const done=mu.m.filter(x=>x[6]); const w=mu.w;
      return `<div class="kom"><div class="kor ${w&&w===mu.h[1]?"win":""}">${side(mu.h)}<b>${done.length?mu.hs:""}</b></div><div class="kor ${w&&w===mu.a[1]?"win":""}">${side(mu.a)}<b>${done.length?mu.as:""}</b></div>
       ${mu.m.length?`<div class="kos">${mu.m.map(x=>`<a href="#/m/${x[0]}">${x[6]?`${x[3]}–${x[4]}`:new Date(x[5]).toLocaleDateString("it-IT",{day:"2-digit",month:"2-digit"})}</a>`).join(" · ")}</div>`:""}</div>`; }).join("")}</div></div>`; }).join("")
   +`<div class="small" style="margin:0 2px">Accoppiamenti «A o B»: l'avversario dipende dal sorteggio/dalla posizione finale nella fase campionato (dati FotMob).</div>`; }
const GRSEL={};
function grSet(lid,i){ GRSEL[lid]=+i; const p=document.querySelector(`.tpane[data-tab="gir"]`); if(p){ p.innerHTML=groupTables(LBY[lid]); } }
function groupTables(L){ if(!L.tg||!L.tg.length) return "";
  const many=L.tg.length>2; const gi=Math.min(GRSEL[L.id]||0,L.tg.length-1);
  const pick=many?`<div class="fmnav">${dsel(`Girone ${gi+1}/${L.tg.length}`,"grid",L.tg[gi][0]||"Gruppo",`<select aria-label="Girone" onchange="grSet(${L.id},this.value)">${L.tg.map(([nm],i)=>`<option value="${i}" ${i===gi?"selected":""}>${esc(nm||"Gruppo "+(i+1))}</option>`).join("")}</select>`,"full")}</div>`:"";
  return pick+`<div class="grid g2">${(many?[L.tg[gi]]:L.tg).map(([nm,rows])=>`<div class="card"><h3>${esc(nm||"Gruppo")}</h3><div class="scroll"><table><tr><th>#</th><th style="text-align:left">Squadra</th><th>G</th><th>V</th><th>N</th><th>P</th><th>GF</th><th>GS</th><th>Pt</th></tr>
   ${rows.map(r=>{ const t=TEAMS[r[0]]||{n:"?"}; return `<tr class="click" onclick="location.hash='#/t/${r[0]}'"><td style="white-space:nowrap">${r[9]?`<span class="qbar" style="background:${r[9]}"></span>`:""}${r[1]}</td><td style="text-align:left"><span class="tm"><span class="sw" style="background:${t.col||"#888"}"></span><span class="ell">${esc(t.n)}</span></span></td><td>${r[2]??ND}</td><td>${r[3]??ND}</td><td>${r[4]??ND}</td><td>${r[5]??ND}</td><td>${r[6]??ND}</td><td>${r[7]??ND}</td><td><b>${r[8]??ND}</b></td></tr>`; }).join("")}</table></div></div>`).join("")}</div>`; }
function xLeagueTabs(L){
  const isU=UEFA_IDS.has(L.id);
  const tabs=[["cl",isU?"Fase campionato":(L.tg&&L.tg.length?"Classifica generale":"Classifica"),`<div class="card"><h3>${isU?"Classifica fase campionato":"Classifica"} <span class="muted">tocca una squadra</span></h3>${standings(L)}${isU?`<div class="small" style="margin-top:8px"><span class="qbar" style="background:#2AD572"></span>1–8 ottavi · <span class="qbar" style="background:#0046A7"></span>9–24 spareggi · resto eliminato</div>`:""}</div>`]];
  if(L.tg&&L.tg.length) tabs.push(["gir","Gironi",groupTables(L)]);
  if(L.ko&&L.ko.length) tabs.push(["ko","Tabellone",koBracket(L)]);
  tabs.push(["cov","Copertura",xCoverage(L)]);
  return segTabs("lg"+L.id,tabs,null); }
function xCoverage(L){ const c=L.cov||{}; const x=xInfo(L.id)||{}; const cf=(XI.coef||{})[L.id];
  return `<div class="card"><h3>Dati disponibili</h3><div class="facts">${[["Squadre",c.squadre],["Giocatori",c.giocatori],["Con minuti",c.con_minuti],["Con scheda giocatore",c.con_scheda],["Partite giocate",c.partite_giocate],["Con statistiche partita",c.con_dettaglio],["Quote bookmaker",x.odds?"sì (football-data.co.uk)":"no · solo modello"],["Aggiornato",L.agg]].map(f=>`<div><span>${f[0]}</span><b>${f[1]==null?ND:esc(f[1])}</b></div>`).join("")}</div>
   <div class="small" style="margin-top:8px">Statistiche di squadra e dei giocatori aggregate dalle singole partite FotMob (minuti, xG, passaggi, duelli…); dati anagrafici e storico dalle schede giocatore, aggiornate a rotazione circa una volta a settimana. Dove FotMob non fornisce un dato si mostra n.d.</div>
   ${cf?`<div class="small" style="margin-top:6px">Indice di forza stimato: <b>${fmt(cf.idx,"d1")}</b> (100 = media Top 5) · <a href="#/info" style="color:var(--acc)">metodo</a></div>`:""}</div>`; }

/* ---------- proiezione tra campionati (stime) ---------- */
/* Ogni statistica per 90′ è tradotta con il proprio coefficiente di campionato (log-differenza stimata dai trasferiti
   e dalle partite UEFA); per i campionati con pochi trasferiti il coefficiente è unito a un valore a priori ricavato
   dalla forza del campionato (pendenza per statistica stimata sui campionati ad alta confidenza).
   Fino al 1/12 il valore veniva anche tirato verso la media del ruolo nel campionato di destinazione: per un attaccante
   faceva salire contrasti e passaggi andando in un campionato più forte. Ora il valore proiettato è solo tradotto;
   il peso dei minuti è mostrato come indicatore di affidabilità. */
const PJ_TOT={g:"g90",a:"a90",xg:"npxg90",npxg:"npxg90",xa:"xa90",sh:"sh90",sot:"sot90",kp:"kp90",bcc:"bcc90",tob:"tob90",dr:"dr90",pas:"pas90",lbr:"lbr90",cr:"cr90",tk:"tkint90",int:"tkint90",rec:"rec90",clr:"clr90",ae:"ae90",du:"du90",lb:"pas90",da:"tkint90",blk:"clr90",pwf:"rec90"};
const PJ_TOTS=new Set(Object.keys(PJ_TOT));
/* mappa estesa: chiave -> coefficiente | [media di due] | {r:[numeratore,denominatore]} (rapporti, es. tiri in porta %) */
const PJ_X={npg90:"g90",ga90:["g90","a90"],xgsh:{r:["npxg90","sh90"]},npxgsh:{r:["npxg90","sh90"]},sotp:{r:["sot90","sh90"]},conv:{r:["g90","sh90"]},
  "spsh~":"sh90","fksh~":"sh90","fkdsh~":"sh90","spcorsh~":"sh90","spg~":"g90","fkg~":"g90","fkdg~":"g90","spcorg~":"g90","spxg~":"npxg90","fkxg~":"npxg90",
  "goff~":["npxg90","xa90"],"pg~":null};
const PJ_PCT=/^(pasp|dup|aep|sotp|conv|drp|crp|lbp|svp|csp|penp|tsp)$/;
let PJB=null;
function pjBeta(){ if(PJB) return PJB; PJB={}; const C=XI.coef||{}; const ids=Object.keys(C).filter(id=>C[id].conf>=0.95);
  const keys=new Set(); ids.forEach(id=>Object.keys(C[id].k||{}).forEach(k=>keys.add(k)));
  keys.forEach(k=>{ let sx=0,sy=0; ids.forEach(id=>{ const c=C[id]; if(c.k[k]==null) return; sx+=c.s*c.s; sy+=c.s*c.k[k]; }); PJB[k]=sx>0?sy/sx:0; }); return PJB; }
/* coefficiente usato: confidenza × stima + (1 − confidenza) × pendenza × forza */
function pjK(lid,k){ const c=(XI.coef||{})[lid]; if(!c) return null; const raw=c.k?c.k[k]:null, pr=(pjBeta()[k]||0)*c.s, w=Math.max(0,Math.min(1,c.conf==null?1:c.conf));
  return raw==null?pr:w*raw+(1-w)*pr; }
function pjKey(k){ if(XI.tk&&XI.tk[k]) return k; if(Object.prototype.hasOwnProperty.call(PJ_X,k)) return PJ_X[k]; if(XI.fam&&Object.prototype.hasOwnProperty.call(XI.fam,k)) return XI.fam[k]; return PJ_TOT[k]||null; }
function pjFactor(k,from,to){ const kk=pjKey(k); if(!kk||!(XI.coef||{})[from]||!(XI.coef||{})[to]) return null;
  const one=x=>{ const a=pjK(to,x), b=pjK(from,x); return a==null||b==null?1:Math.exp(a-b); };
  if(kk.r) return one(kk.r[0])/one(kk.r[1]);
  return Array.isArray(kk)?(one(kk[0])+one(kk[1]))/2:one(kk); }
function pjTargets(){ return [...(TOPL||[]).map(L=>[L.id,L.n]),...XI.leagues.filter(l=>!UEFA_IDS.has(l.id)).map(l=>[l.id,l.n])].filter(([id])=>(XI.coef||{})[id]); }
function pjSelect(cur,onch){ return `<label>Proietta in<select onchange="${onch}"><option value="">Nessuna proiezione</option><optgroup label="Top 5">${pjTargets().filter(x=>TOP5IDS.has(x[0])).map(([id,n])=>`<option value="${id}" ${+cur===id?"selected":""}>${esc(n)}</option>`).join("")}</optgroup><optgroup label="Altre leghe">${pjTargets().filter(x=>!TOP5IDS.has(x[0])).map(([id,n])=>`<option value="${id}" ${+cur===id?"selected":""}>${esc(n)}</option>`).join("")}</optgroup></select></label>`; }
const PJMEAN={};
function pjMean(to,g,k){ const key=to+g+k; if(key in PJMEAN) return PJMEAN[key]; if(!LBY[to]) return PJMEAN[key]=null; const a=pool(to,g).map(q=>sv(q,k)).filter(x=>x!=null); return PJMEAN[key]=a.length>=5?a.reduce((s,x)=>s+x,0)/a.length:null; }
function impL(lid){ return (XI.imp||{})[lid]||((D.meta.imp||{}).L||{})[lid]||null; }
/* WAR proiettato: valore offensivo × fattore (npxG, xA), difensivo × fattore (contrasti+intercetti; portieri invariato),
   meno il rimpiazzo del ruolo nel campionato di destinazione, × punti per gol del campionato di destinazione */
function pjWar(p,from,to){ const mn=sv(p,"min"), go=sv(p,"goff"), gd=sv(p,"gdef"); const I=impL(to); if(!mn||go==null||gd==null||!I||!I.repl||I.repl[p.g]==null) return null;
  const fa=p.g==="P"?1:(pjFactor("goff~",from,to)||1), fd=p.g==="P"?1:(pjFactor("tkint90",from,to)||1);
  const gav90=(go*fa+gd*fd)/mn*90; return {gav90, gar90:gav90-I.repl[p.g], war90:(gav90-I.repl[p.g])*I.b, fa, fd}; }
function pjMode(k,from,to){ if(from===+to) return "same"; if(["war","war90","gar~","gav~","agerel","vpm","gdef~"].includes(k)) return "war"; return pjFactor(k,from,+to)==null?"none":"f"; }
function pjVal(p,k,to){ const v=sv(p,k); if(v==null||!to) return v; const L=LEAGUE_OF[p.t]; if(!L) return v; const from=L.id; if(from===+to) return v;
  if(UEFA_IDS.has(from)) return null; const mode=pjMode(k,from,+to);
  if(mode==="war"){ const W=pjWar(p,from,+to); if(!W) return null; const mn=sv(p,"min");
    let x= k==="war90"?W.war90 : k==="war"?W.war90*mn/90 : k==="gav~"?W.gav90 : k==="gar~"?W.gar90 : k==="gdef~"?(sv(p,"gdef")*(p.g==="P"?1:W.fd))/mn*90
      : k==="agerel"?v+(W.war90-(sv(p,"war90")||0)) : /* vpm */ (sv(p,"war")?v*W.war90*mn/90/sv(p,"war"):null);
    return x==null?null:Math.round(x*1000)/1000; }
  const f=mode==="f"?pjFactor(k,from,+to):null; if(f==null) return v;
  let x=v*f; if(PJ_PCT.test(k)) x=Math.max(0,Math.min(100,x)); if(k==="rt") x=Math.max(3,Math.min(10,x)); return Math.round(x*1000)/1000; }
/* percentile grezzo (0 = valore più basso) del valore proiettato tra i giocatori dello stesso ruolo nel campionato di destinazione (stessa soglia minuti dei percentili) */
function pjPct(p,k,to){ const v=pjVal(p,k,to); if(v==null||!LBY[to]) return null; const arr=pool(+to,p.g).map(q=>sv(q,k)).filter(x=>x!=null); if(arr.length<5) return null;
  let b=0,e=0; arr.forEach(x=>{if(x<v)b++; else if(x===v)e++;}); return Math.round((b+0.5*e)/arr.length*100); }
/* affidabilità: confidenza della coppia di campionati (minimo delle due) × peso dei minuti min/(min+600) */
function pjConf(p,to){ const L=LEAGUE_OF[p.t]; const C=XI.coef||{}; const cf=L&&C[L.id], ct=C[to]; const pair=cf&&ct?Math.min(cf.conf==null?1:cf.conf,ct.conf==null?1:ct.conf):null;
  const mn=sv(p,"min")||0, w=mn/(mn+600); const tot=pair==null?null:pair*w; return {pair,w,tot,lab:tot==null?"n.d.":tot>=0.5?"alta":tot>=0.3?"media":"bassa", idxF:cf&&cf.idx, idxT:ct&&ct.idx}; }
function pjNote(to){ return `<div class="card bwarn small">Proiezione in <b>${esc(lgName(to))}</b> (stima): ogni statistica tradotta con il coefficiente del campionato stimato dai giocatori trasferiti e dalle partite UEFA, per i campionati con pochi trasferiti unito a un valore a priori dalla forza del campionato; percentuali limitate a 0–100. Nessuno spostamento verso la media del ruolo: l'affidabilità per i minuti giocati è indicata a parte (peso minuti/(minuti+600)). Non tradotte (valore originale): statistiche senza coefficiente. Percentili rispetto al ruolo nel campionato di destinazione. Statistiche di coppa (UEFA) non proiettabili: n.d.</div>`; }
function pjEnsure(to){ to=+to; if(!to||TOP5IDS.has(to)||XL[to]) return Promise.resolve(); return loadPack(to).then(()=>{ setScope(SCOPE); }); }

/* ---------- info: coefficienti ---------- */
function xInfoCard(){ const C=XI.coef||{}; const ids=Object.keys(C).map(Number).sort((a,b)=>C[b].s-C[a].s); if(!ids.length) return "";
  const ks=[["npxg90","npxG/90"],["xa90","xA/90"],["sh90","Tiri/90"],["dr90","Dribbling/90"],["tkint90","Tkl+Int/90"],["pasp","Pass. %"]];
  return `<div class="card" style="grid-column:1/-1"><h3>Forza dei campionati e traduzione delle statistiche (stime)</h3>
  <div class="small" style="margin-bottom:8px">Indice: 100 = media Top 5, più alto = più forte. Combina (1) i giocatori che hanno cambiato campionato (stesso giocatore, stagioni vicine, ≥900′; variazione per 90′ corretta per età e per il «clima» offensivo del campionato) e (2) le partite UEFA (Poisson sugli npxG con la forza relativa delle squadre nel proprio campionato) e (3) un valore di partenza per gruppo (Altre leghe ≈ 82, Serie minori ≈ 78) che pesa poco quando i dati sono tanti. «Affid.» = quanto pesano i dati rispetto al valore di partenza. Fattore di traduzione = quanto cambia la statistica di un giocatore che passa dalla media Top 5 a quel campionato (×1,10 = +10%). ${XI.mov?`Coppie di stagioni usate: ${XI.mov.npairs}.`:""} ${XI.ue?`Partite UEFA usate: ${XI.ue.nmatch}.`:""}</div>
  <div class="scroll"><table><tr><th style="text-align:left">Campionato</th><th>Indice</th><th>Trasf.</th><th>UEFA</th><th>Affid.</th>${ks.map(k=>`<th>${k[1]}</th>`).join("")}</tr>
  ${ids.map(id=>{ const c=C[id]; return `<tr><td style="text-align:left">${esc(c.n)}</td><td><b>${fmt(c.idx,"d1")}</b></td><td>${c.nm||0}</td><td>${c.nu||0}</td><td>${fmt(c.conf*100,"i")}%</td>${ks.map(([k])=>`<td>×${fmt(Math.exp(c.k[k]||0),"d2")}</td>`).join("")}</tr>`; }).join("")}</table></div></div>`; }
/* collegamenti tra la stessa squadra in campionato e nelle coppe (schede separate) */
function xTeamLinks(t){ const out=[];
  if(t.o&&t.o!==t.id){ const d=TEAMS[t.o]?LEAGUE_OF[t.o]:null, dl=d?d.id:XI.tl[t.o]; if(dl) out.push([t.o,lgName(dl)]); }
  else UEFA_IDS.forEach(ul=>{ const u=ul*1e7+t.id; if(XI.tl[u]) out.push([u,lgName(ul)]); });
  return out.map(([id,n])=>`<a class="kc lnk" href="#/t/${id}">${esc(n)} ›</a>`).join(""); }
let CMPJ="", CPS=null;
function cmPj(v,a,b){ CMPJ=v; const go=()=>viewCompare(a,b); if(v){ xLoading(+v); pjEnsure(v).then(go,()=>xFail(+v)); } else go(); }
function cmScope(s,a,b){ CPS=s; IDX=null; const need=scopeIds(s).filter(id=>!TOP5IDS.has(id)&&!XL[id]); if(!need.length) return viewCompare(a,b);
  xLoading(need[0]); Promise.all(need.map(loadPack)).then(()=>{ setScope(SCOPE); viewCompare(a,b); },()=>xFail(need[0])); }
function minR(L){ return L&&UEFA_IDS.has(L.id)?180:D.meta.minR; }
function xCovCard(){ if(!XI.leagues.length) return "";
  return `<div class="card" style="grid-column:1/-1"><h3>Competizioni UEFA e altre leghe · copertura</h3><div class="small" style="margin-bottom:6px">File separati scaricati solo quando apri la competizione (aggiornati ${esc(XI.agg||"")}). Percentili sempre calcolati dentro la propria competizione.</div>
  <div class="scroll"><table><tr><th style="text-align:left">Competizione</th><th>Sezione</th><th>Squadre</th><th>Giocatori</th><th>Con scheda</th><th>Partite</th><th>Con stat.</th><th>Quote</th><th>Peso</th></tr>
  ${XI.leagues.map(l=>{ const c=l.cov||{}; return `<tr><td style="text-align:left"><a href="#/l/${l.id}" style="color:var(--text)">${esc(l.n)}</a></td><td>${esc(scopeName(l.grp).replace("Altre leghe · ",""))}</td><td>${c.squadre??ND}</td><td>${c.giocatori??ND}</td><td>${c.con_scheda??ND}</td><td>${c.partite_giocate??ND}</td><td>${c.con_dettaglio??ND}</td><td>${l.odds?"sì":"no"}</td><td>${l.kb>1024?fmt(l.kb/1024,"d1")+" MB":l.kb+" KB"}</td></tr>`; }).join("")}</table></div></div>`; }
