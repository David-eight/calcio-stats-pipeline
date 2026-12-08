"use strict";
/* ===== Navigazione senza scorrimento laterale =====
   - barra in alto: due menu a tendina affiancati [Competizione ▾] [Vista ▾]
   - schede (squadra, giocatore, partita, scommesse…): un unico menu «Sezione ▾» a tutta larghezza, fisso in alto
   - menu laterale: gruppi con intestazioni, icone, righe da 48px, voce attiva evidenziata, nessun doppione */
const NI={rank:"M3 21h18M5 21v-7h4v7M10 21V5h4v16M15 21v-10h4v10",home:"M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",bars:"M5 20V10M12 20V4M19 20v-7",chart:"M3 3v18h18M7 15l4-5 3 3 5-7",
 bolt:"M13 2L4 14h7l-1 8 9-12h-7z",arrow:"M5 12h14M13 6l6 6-6 6",flag:"M5 21V4h11l-2 4 2 4H5",dots:"M6 18a2 2 0 1 0 0-.1M12 9a2 2 0 1 0 0-.1M18 14a2 2 0 1 0 0-.1M9 5a2 2 0 1 0 0-.1",
 cal:"M4 6h16v14H4zM4 10h16M9 3v4M15 3v4",users:"M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 11a3 3 0 1 0 0-6M22 20c0-3-2-5-5-5",
 clock:"M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",info:"M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5v.1",list:"M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
 flask:"M9 3h6M10 3v6L4 19a1 1 0 0 0 1 2h14a1 1 0 0 0 1-2L14 9V3",layers:"M12 3l9 5-9 5-9-5zM3 13l9 5 9-5",trophy:"M8 4h8v5a4 4 0 0 1-8 0zM8 6H4a3 3 0 0 0 4 4M16 6h4a3 3 0 0 1-4 4M12 13v4M8 21h8M9 17h6",
 shield:"M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z",user:"M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.5-6 8-6s8 2 8 6",swap:"M7 7h13l-3-3M17 17H4l3 3",sliders:"M4 7h9M17 7h3M15 5v4M4 17h3M11 17h9M9 15v4",
 search:"M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5",ticket:"M3 8a2 2 0 0 0 0 4v4h18v-4a2 2 0 0 0 0-4V4H3zM13 4v16",ball:"M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7l4 3-1.5 4.5h-5L8 10z",
 target:"M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01",grid:"M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",filter:"M3 5h18l-7 8v6l-4 2v-8z",
 sort:"M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4",hash:"M5 9h14M5 15h14M10 3L8 21M16 3l-2 18",dot:"M12 13a1 1 0 1 0 0-.1"};
function ico(n,c){ return `<svg class="ic${c?" "+c:""}" viewBox="0 0 24 24" aria-hidden="true"><path d="${NI[n]||NI.dot}"/></svg>`; }
const SEC_IC={val:"bolt",map:"dots",top:"rank",pan:"home",fo:"chart",sim:"swap",stat:"bars",adv:"chart",imp:"bolt",pj:"arrow",cp:"flag",gr:"dots",cal:"cal",rosa:"users",car:"clock",sto:"clock",info:"info",list:"list",str:"bolt",met:"flask",combo:"layers",
 form:"users",h2h:"swap",odds:"ticket",pron:"target",stats:"bars",mk:"ticket",tab:"grid",grp:"grid",ko:"trophy",cls:"list",tl:"list"};
function secIc(id,l){ if(SEC_IC[id]) return SEC_IC[id]; l=(l||"").toLowerCase();
  return /classific/.test(l)?"list":/calend|giornat/.test(l)?"cal":/grafic/.test(l)?"dots":/statist/.test(l)?"bars":/formaz|rosa/.test(l)?"users":/tabell|giron/.test(l)?"grid":/quot|mercat/.test(l)?"ticket":/metod|backtest/.test(l)?"flask":"grid"; }

/* ---- menu «Sezione» ---- */
function segTabs(key,tabs,active){ tabs=tabs.filter(t=>t&&t[2]); if(!tabs.length) return "";
  const cur=tabs.some(t=>t[0]===active)?active:(SEGS[key]&&tabs.some(t=>t[0]===SEGS[key])?SEGS[key]:tabs[0][0]); SEGS[key]=cur;
  const i=tabs.findIndex(t=>t[0]===cur), c=tabs[i];
  return `<div class="secbar" data-key="${key}">${ico(secIc(c[0],c[1]),"secic")}<div class="secw"><span class="seccap">Sezione <span class="secn">${i+1}/${tabs.length}</span></span><b class="secv">${esc(c[1])}</b></div><span class="secchev">▾</span>
   <select aria-label="Sezione" onchange="segGo('${key}',this.value)">${tabs.map(([id,l])=>`<option value="${id}" data-ic="${secIc(id,l)}" ${id===cur?"selected":""}>${esc(l)}</option>`).join("")}</select></div>
   ${tabs.map(([id,l,h])=>`<section class="tpane${id===cur?" on":""}" data-key="${key}" data-tab="${id}">${h}</section>`).join("")}`; }
function segLabel(key,id){ const o=document.querySelector(`.secbar[data-key="${key}"] option[value="${id}"]`); return o?o.textContent:id; }
function segGo(key,id,noScroll){ SEGS[key]=id;
  document.querySelectorAll(`.secbar[data-key="${key}"]`).forEach(b=>{ const s=b.querySelector("select"); if(!s) return; s.value=id; const ix=s.selectedIndex; if(ix<0) return; const o=s.options[ix];
    b.querySelector(".secv").textContent=o.textContent; b.querySelector(".secn").textContent=`${ix+1}/${s.options.length}`; b.querySelector(".secic path").setAttribute("d",NI[o.dataset.ic]||NI.dot); });
  document.querySelectorAll(`.tpane[data-key="${key}"]`).forEach(p=>p.classList.toggle("on",p.dataset.tab===id));
  const parts=location.hash.replace(/^#\/?/,"").split("/"); if(parts[0]==="t"||parts[0]==="p"||parts[0]==="m"){ parts[2]=id; try{ history.replaceState(history.state,"","#/"+parts.slice(0,3).join("/")); }catch(e){} }
  if(!noScroll){ const s=document.querySelector(`.secbar[data-key="${key}"]`); if(s){ const y=s.getBoundingClientRect().top+scrollY-topH(); if(scrollY>y) window.scrollTo(0,y); } }
}
function segCenter(){}

/* ---- barra in alto: Competizione + Vista ---- */
function dsel(cap,icn,label,sel,cls){ return `<div class="dsel${cls?" "+cls:""}">${ico(icn,"dsi")}<div class="secw"><span class="seccap">${cap}</span><b class="secv">${esc(label)}</b></div><span class="secchev">▾</span>${sel}</div>`; }
function compOpts(cur){ const top=(TOPL||D.L), o=(id,n)=>`<option value="${id}" ${+id===+cur?"selected":""}>${esc(n)}</option>`;
  let h=`<optgroup label="Top 5">${top.map(L=>o(L.id,L.n)).join("")}</optgroup>`;
  SCOPES.filter(([s])=>s!=="top5").forEach(([s,l])=>{ const ls=XI.leagues.filter(x=>x.grp===s); if(ls.length) h+=`<optgroup label="${esc(l)}">${ls.map(x=>o(x.id,x.n)).join("")}</optgroup>`; });
  return h; }
let NAVV="l", CURL=0; /* competizione scelta nel menu in alto: la seguono tutte le pagine */
/* fase 2: un solo schema di testata = titolo che è anche il selettore (campionato ▾) + un menu «Sezione» fisso (#hubsec) */
const NAV_V={comp:[["pan","Panoramica","home","Prossima giornata, classifica e migliori in breve"],["l","Classifica","list","Tocca una squadra per la scheda"],["r","Partite","cal","Risultati e calendario"],["ts","Statistiche squadre","bars","Una statistica alla volta, con percentili"],["gioc","Statistiche giocatori","trophy","Classifiche dei migliori, top 30"]],
 analisi:[["best","Cerca migliori","search","Classifica multi-statistica con pesi"],["cp","Confronta profili","layers","Profili statistici sovrapposti"],["c","Confronta giocatori","swap","Due giocatori, anche di campionati diversi"],["tc","Confronta squadre","shield","Due squadre a confronto"]]};
const BET_V=[["list","Partite","list","Pronostici partita per partita"],["top","Top 50 probabili","target","Le giocate più probabili del turno"],["slip","Schedina","ticket","Le tue selezioni e le schedine salvate"],["str","Forza squadre","bolt","Attacco e difesa stimati dal modello"],["met","Metodo e backtest","flask","Come funziona e quanto ha reso"]];
function hubBar(key,list,cur,onch,cap){ const i=Math.max(0,list.findIndex(x=>x[0]===cur)), c=list[i];
  return `<div class="secbar hubbar"${key?` data-key="${key}"`:""}>${ico(c[2],"secic")}<div class="secw"><span class="seccap">${cap||"Sezione"} <span class="secn">${i+1}/${list.length}</span></span><b class="secv">${esc(c[1])}</b></div><span class="secchev">▾</span>
   <select aria-label="${cap||"Sezione"}" onchange="${onch}">${list.map(([k,l,ic,d])=>`<option value="${k}" data-ic="${ic}"${d?` data-desc="${esc(d)}"`:""} ${k===c[0]?"selected":""}>${esc(l)}</option>`).join("")}</select></div>`; }
function hubTitle(t,sub,sel){ return `<div class="hubt${sel?" sw":""}"><div class="hubw"><b class="hubn"><span>${esc(t)}</span>${sel?`<span class="hubc" aria-hidden="true">▾</span>`:""}</b>${sub?`<small>${esc(sub)}</small>`:""}</div>${sel||""}</div>`; }
function isTop5(id){ return typeof TOP5IDS!=="undefined"?TOP5IDS.has(+id):!!(D.L.find(l=>l.id===+id)&&!D.L.find(l=>l.id===+id).x); }
function subnav(sec,lid){
  SECTION=sec; setTimeout(bnavUpdate,0); document.querySelectorAll("#tabs a").forEach(a=>a.classList.toggle("on",a.dataset.s===sec));
  const nav=$("#leagues"), hs=$("#hubsec"); nav.className="topsel"; if(hs) hs.innerHTML="";
  const hh=location.hash.replace(/^#\/?/,"").split("/"); const v=hh[0]||"pan";
  if(lid) CURL=lid; else if(!CURL&&D.L[0]) CURL=D.L[0].id;
  if(CURL&&sec==="comp") try{ localStorage.setItem("cs_lastl",String(CURL)); }catch(e){}
  /* schede giocatore/squadra/partita: riga compatta «‹ squadra · campionato» */
  if((v==="p"||v==="t"||v==="m")&&cardCrumb(nav,v,hh[1])) return;
  if(sec==="comp"){ const cur=lid||CURL||(D.L[0]&&D.L[0].id); const Lc=LBY[cur]||xInfo(cur)||D.L[0];
    const vs=NAV_V.comp.filter(x=>x[0]!=="pan"||isTop5(cur)); const vv=vs.some(x=>x[0]===v)?v:vs[0][0]; NAVV=vv;
    nav.className="hubtop";
    nav.innerHTML=hubTitle(Lc?Lc.n:"",[Lc&&Lc.c,lgSeason(Lc)].filter(Boolean).join(" · "),`<select aria-label="Competizione" onchange="navComp(+this.value)">${compOpts(cur)}</select>`);
    if(hs) hs.innerHTML=hubBar("",vs,vv,`navView(this.value,${+cur||0})`); }
  else if(sec==="analisi"){ const vv=NAV_V.analisi.some(x=>x[0]===v)?v:"best"; NAVV=vv; nav.className="hubtop";
    nav.innerHTML=hubTitle("Analisi","Ricerche e confronti su tutti i campionati");
    if(hs) hs.innerHTML=hubBar("",NAV_V.analisi,vv,`location.hash='#/'+this.value`); }
  else if(sec==="scommesse"){ const cur=v==="schedina"?"slip":(v==="bet"&&hh[2]?hh[2]:(SEGS.bet||"list")), ok=BET_V.some(x=>x[0]===cur)?cur:"list"; nav.className="hubtop";
    nav.innerHTML=typeof bfTitle==="function"?bfTitle(ok):"";
    if(hs) hs.innerHTML=(v==="bet"&&typeof bfBtn==="function")?bfBtn(ok):""; }
  else if(sec==="fanta"){ const cur=({calc:"sq",rosa:"sq"})[hh[1]]||hh[1]||"prob";
    const M=[["prob","Probabili formazioni","users","Titolari, ballottaggi e indisponibili, una partita alla volta"],["stats","Statistiche giocatori Fantacalcio","bars","Fantamedia, bonus, titolarità"],["sq","La mia squadra","user","Rosa, formazione suggerita, panchina e totale atteso"]], A=[["proj","Proiezioni prossima giornata","arrow","Fantavoto atteso per giocatore"],["voti","Voti","list","Voti e fantavoti per giornata e partita"],["cal","Calendario difficoltà","cal","Prossime giornate squadra per squadra"],["extra","Extra","flag","Rigoristi, porta inviolata, cartellini…"],["metodo","Metodo e backtest","flask","Come funzionano le stime e quanto sbagliano"]];
    const lab=([...M,...A].find(x=>x[0]===cur)||M[0])[1]; const o=a=>a.map(([k,l,ic,d])=>`<option value="${k}" data-ic="${ic}" data-desc="${esc(d)}" ${k===cur?"selected":""}>${l}</option>`).join("");
    const ic=([...M,...A].find(x=>x[0]===cur)||M[0])[2], n=[...M,...A].findIndex(x=>x[0]===cur);
    nav.className="hubtop"; nav.innerHTML=hubTitle("Fantacalcio","Serie A · "+(lgSeason(LBY[55])||""));
    if(hs) hs.innerHTML=`<div class="secbar hubbar">${ico(ic,"secic")}<div class="secw"><span class="seccap">Sezione <span class="secn">${Math.max(n,0)+1}/${M.length+A.length}</span></span><b class="secv">${esc(lab)}</b></div><span class="secchev">▾</span><select aria-label="Sezione" onchange="location.hash='#/fanta/'+this.value">${o(M)}<optgroup label="Altro">${o(A)}</optgroup></select></div>`; }
  else nav.innerHTML="";
}
function navComp(id){ const v=NAVV; location.hash=(v==="r"?"#/r/":v==="ts"?"#/ts/":v==="gioc"?"#/gioc/":v==="pan"&&isTop5(id)?"#/pan/":"#/l/")+id; }
function navView(v,lid){ location.hash=v==="tc"?"#/tc":v==="c"?"#/c":v==="best"?"#/best":`#/${v}/${lid||""}`; }
function betSec(v){ if(v==="slip"){ location.hash="#/schedina"; return; } if(/^#\/?bet(\/|$)/.test(location.hash)&&document.querySelector('.tpane[data-key="bet"]')){ segGo("bet",v,true); window.scrollTo(0,0); if(typeof bfSync==="function") bfSync(); } else location.hash="#/bet//"+v; }
function setLeagueChip(id){ if(!id) return; const s=document.querySelector('#leagues select[aria-label="Competizione"]'); if(s&&[...s.options].some(o=>+o.value===+id)&&+s.value!==+id){ s.value=id; const b=s.closest(".hubt,.dsel").querySelector(".hubn span,.secv"); if(b) b.textContent=s.options[s.selectedIndex].textContent; } }

/* ---- menu laterale ---- */
function dRow(icn,label,o){ o=o||{}; const sub=o.sub?`<small>${esc(o.sub)}</small>`:"";
  return `<a class="drow${o.on?" on":""}" href="${o.href||"javascript:void 0"}"${o.click?` onclick="${o.click}"`:o.href?` onclick="drawer(false)"`:""}>${ico(icn)}<span class="drl">${esc(label)}${sub}</span>${o.badge?`<em>${esc(o.badge)}</em>`:""}</a>`; }
function dGroup(t,rows){ rows=rows.filter(Boolean); return rows.length?`<section class="dgrp"><div class="dsec">${esc(t)}</div>${rows.join("")}</section>`:""; }
function dCtx(hh,lid){ const el=$("#dctx"); if(!el) return; let cap="", name="", sub="", icn="home";
  const h2=document.querySelector("#app h2"); const ht=h2?hText(h2):"";
  if(hh[0]==="p"&&D.P[hh[1]]){ const p=D.P[hh[1]], L=LEAGUE_OF[p.t]; cap="Scheda giocatore"; name=p.n; sub=[(TEAMS[p.t]||{}).n,L&&L.n].filter(Boolean).join(" · "); icn="user"; }
  else if(hh[0]==="t"&&TEAMS[+hh[1]]){ const L=LEAGUE_OF[+hh[1]]; cap="Scheda squadra"; name=TEAMS[+hh[1]].n; sub=L?L.n:""; icn="shield"; }
  else if(hh[0]==="m"){ cap="Partita"; name=ht; icn="ball"; }
  else if(SECTION==="squadre"||SECTION==="giocatori"){ const v=(NAV_V[SECTION].find(x=>x[0]===NAVV)||[])[1]||ht; cap=SECTION==="squadre"?"Squadre":"Giocatori"; name=v; sub=lid?lgName(lid):""; icn=SECTION==="squadre"?"shield":"user"; }
  else if(SECTION==="scommesse"){ cap="Scommesse"; name=ht||"Partite"; icn="ticket"; }
  else if(SECTION==="fanta"){ cap="Fantacalcio"; name=ht; icn="ball"; }
  else { cap="Calcio Stats"; name=ht||"Menu"; }
  el.innerHTML=`${ico(icn,"dci")}<div><span class="seccap">${esc(cap)}</span><b>${esc(name)}</b>${sub?`<small>${esc(sub)}</small>`:""}</div>`; }
function buildCtx(){ const box=$("#dtree"); if(!box) return;
  const hh=location.hash.replace(/^#\/?/,"").split("/"); const cur=location.hash;
  const lid=(SECTION==="squadre"||SECTION==="giocatori")?(+hh[1]&&(LBY[+hh[1]]||D.L.find(l=>l.id===+hh[1]))?+hh[1]:(hh[0]==="t"&&LEAGUE_OF[+hh[1]]?LEAGUE_OF[+hh[1]].id:hh[0]==="p"&&D.P[hh[1]]&&LEAGUE_OF[D.P[hh[1]].t]?LEAGUE_OF[D.P[hh[1]].t].id:D.L[0].id)):0;
  dCtx(hh,lid); const G=[]; const seen=new Set(); const uniq=l=>{ const k=l.toLowerCase(); if(seen.has(k)) return false; seen.add(k); return true; };
  // le sezioni sono già nel menu «Sezione»: qui solo i titoli della sezione aperta
  const bars=[...document.querySelectorAll("#app .secbar")]; const main=bars[0];
  if(main) [...main.querySelector("select").options].forEach(o=>uniq(o.textContent));
  // 2. titoli dentro la sezione aperta (o la pagina)
  const scope=main?document.querySelector(`#app .tpane.on[data-key="${main.dataset.key}"]`):document.getElementById("app"); let k=0;
  if(scope){ const hs=[...scope.querySelectorAll("h2, .card > h3, .card > .fhead > h3")].filter((h,i)=>!(h.tagName==="H2"&&!main&&i===0)&&!h.classList.contains("ph2"));
    const rows=[]; hs.forEach(h=>{ const t=hText(h); if(!t||t.length>60||!uniq(t)) return; if(!h.id) h.id="sez"+(k++); rows.push(dRow("hash",t,{click:`dGo('${h.id}')`})); });
    if(SECTION==="fanta"&&(hh[1]||"prob")==="prob"){ rows.length=0; document.querySelectorAll("#app .card").forEach((c,i)=>{ const h=c.querySelectorAll("h3"); if(h.length>=2){ if(!c.id) c.id="fm"+i; rows.push(dRow("ball",hText(h[0])+" – "+hText(h[1]),{click:`dGo('${c.id}')`})); } }); }
    G.push(dGroup(main?"In questa sezione":"In questa pagina",rows.slice(0,14))); }
  // 3. strumenti della sezione
  const T=(h,l,i,sub)=>uniq(l)?dRow(i,l,{href:h,on:h===cur,sub}):"";
  if(SECTION==="scommesse"){ cap="Scommesse"; name=ht||"Partite"; icn="ticket"; }
  else if(SECTION==="fanta"){ cap="Fantacalcio"; name=ht; icn="ball"; }
  else { cap="Calcio Stats"; name=ht||"Menu"; }
  el.innerHTML=`${ico(icn,"dci")}<div><span class="seccap">${esc(cap)}</span><b>${esc(name)}</b>${sub?`<small>${esc(sub)}</small>`:""}</div>`; }
function buildCtx(){ const box=$("#dtree"); if(!box) return;
  const hh=location.hash.replace(/^#\/?/,"").split("/"); const cur=location.hash;
  const lid=(SECTION==="squadre"||SECTION==="giocatori")?(+hh[1]&&(LBY[+hh[1]]||D.L.find(l=>l.id===+hh[1]))?+hh[1]:(hh[0]==="t"&&LEAGUE_OF[+hh[1]]?LEAGUE_OF[+hh[1]].id:hh[0]==="p"&&D.P[hh[1]]&&LEAGUE_OF[D.P[hh[1]].t]?LEAGUE_OF[D.P[hh[1]].t].id:D.L[0].id)):0;
  dCtx(hh,lid); const G=[]; const seen=new Set(); const uniq=l=>{ const k=l.toLowerCase(); if(seen.has(k)) return false; seen.add(k); return true; };
  // le sezioni sono già nel menu «Sezione»: qui solo i titoli della sezione aperta
  const bars=[...document.querySelectorAll("#app .secbar")]; const main=bars[0];
  if(main) [...main.querySelector("select").options].forEach(o=>uniq(o.textContent));
  // 2. titoli dentro la sezione aperta (o la pagina)
  const scope=main?document.querySelector(`#app .tpane.on[data-key="${main.dataset.key}"]`):document.getElementById("app"); let k=0;
  if(scope){ const hs=[...scope.querySelectorAll("h2, .card > h3, .card > .fhead > h3")].filter((h,i)=>!(h.tagName==="H2"&&!main&&i===0)&&!h.classList.contains("ph2"));
    const rows=[]; hs.forEach(h=>{ const t=hText(h); if(!t||t.length>60||!uniq(t)) return; if(!h.id) h.id="sez"+(k++); rows.push(dRow("hash",t,{click:`dGo('${h.id}')`})); });
    if(SECTION==="fanta"&&(hh[1]||"prob")==="prob"){ rows.length=0; document.querySelectorAll("#app .card").forEach((c,i)=>{ const h=c.querySelectorAll("h3"); if(h.length>=2){ if(!c.id) c.id="fm"+i; rows.push(dRow("ball",hText(h[0])+" – "+hText(h[1]),{click:`dGo('${c.id}')`})); } }); }
    G.push(dGroup(main?"In questa sezione":"In questa pagina",rows.slice(0,14))); }
  // 3. strumenti della sezione
  const T=(h,l,i,sub)=>uniq(l)?dRow(i,l,{href:h,on:h===cur,sub}):"";
  if(SECTION==="scommesse"){ G.push(dGroup("Scommesse",[T("#/schedina","Schedina","ticket",typeof SLIP!=="undefined"&&SLIP.sel.length?SLIP.sel.length+" selezioni":""),T("#/bet","Tutte le partite","list"),...Object.keys((typeof BD!=="undefined"&&BD&&BD.L)||{}).map(l=>T("#/bet/"+l,"Partite "+bLname(l),"ball"))]));
    if(typeof BMK!=="undefined") G.push(dGroup("Mercato mostrato",BMK.map(([k,l])=>dRow("ticket",l,{on:BTS.mk===k,click:`drawer(false);BTS.mk='${k}';if(location.hash.startsWith('#/bet'))viewBets(BTS.lid);else location.hash='#/bet'`})))); }
  else if(SECTION==="fanta"){
    if(hh[1]==="stats"){ G.push(dGroup("Filtri rapidi",[["","Tutti i ruoli"],["p","Portieri"],["d","Difensori"],["c","Centrocampisti"],["a","Attaccanti"]].map(([r,l])=>dRow("filter",l,{click:`drawer(false);fsSet('role','${r}')`}))));
      G.push(dGroup("Ordina per",[["fmv","Fantamedia"],["fin","Stima prossima giornata"],["bon","Bonus/malus"],["tr","Trend ultime 5"],["xg90","xG/90"],["pp","% titolarità"]].map(([kk,l])=>dRow("sort",l,{click:`drawer(false);FSS.dir=1;FSS.sort='${kk}';fsSet('sort','${kk}')`})))); } }
  // 4. contesto: giornate, squadre della lega
  if((hh[0]==="r"||hh[0]==="l")&&typeof MD!=="undefined"){ const rows=MD.F[lid]||[]; const rounds=[...new Set(rows.map(r=>r[1]))]; const lastP=[...rows].reverse().find(r=>r[7]===1), nxt=rows.find(r=>r[7]===0);
    if(rounds.length) G.push(`<section class="dgrp"><div class="dsec">Giornate</div>${lastP?dRow("clock",`Ultima giocata (${lastP[1]}ª)`,{href:`#/r/${lid}/${lastP[1]}`}):""}${nxt?dRow("cal",`Prossima (${nxt[1]}ª)`,{href:`#/r/${lid}/${nxt[1]}`}):""}</section>`); }
  if(hh[0]==="t"&&TEAMS[+hh[1]]){ const L=LEAGUE_OF[+hh[1]]; if(L) G.push(`<section class="dgrp"><div class="dsec">Squadre · ${esc(L.n)}</div><div class="dgrid wide">${L.t.map(t=>`<a href="#/t/${t.id}" class="${t.id===+hh[1]?"on":""}"><span class="sw" style="background:${t.col||"#888"}"></span>${esc(t.sn||t.n)}</a>`).join("")}</div></section>`); }
  if(SECTION!=="scommesse"&&typeof SLIP!=="undefined"&&SLIP.sel.length) G.push(dGroup("Scommesse",[T("#/schedina","Schedina","ticket",SLIP.sel.length+" selezioni")]));
  G.push(dGroup("Altro",[T("#/info","Info e fonti dei dati","info")]));
  box.innerHTML=G.join("");
}

/* ---- menu a scelta multipla (foglio dal basso): per gli strumenti di confronto ---- */
const MSX={};
function msel(id,cap,icn,summary,cfg){ MSX[id]=cfg; return `<div class="dsel full msel" role="button" tabindex="0" onclick="msOpen('${id}')">${ico(icn,"dsi")}<div class="secw"><span class="seccap">${esc(cap)}</span><b class="secv">${esc(summary)}</b></div><span class="secchev">▾</span></div>`; }
function msOpen(id){ const c=MSX[id]; if(!c) return; let m=document.getElementById("mssheet");
  if(!m){ m=document.createElement("div"); m.id="mssheet"; m.className="msheet"; document.body.appendChild(m); const k=document.createElement("div"); k.id="msmask"; k.className="dmask"; k.onclick=()=>msClose(); document.body.appendChild(k); }
  const S=new Set(c.sel); m.dataset.id=id;
  m.innerHTML=`<div class="msh-h"><b>${esc(c.title)}</b><button class="burger" onclick="msClose()" aria-label="Chiudi">&#10005;</button></div>${c.note?`<div class="small" style="padding:0 4px 8px">${esc(c.note)}</div>`:""}
   <div class="mslist">${c.groups.map(([g,o])=>`<div class="dsec">${esc(g)}</div>${o.map(([v,l])=>`<label class="msrow"><input type="checkbox" value="${esc(String(v))}" ${S.has(v)?"checked":""}><span>${esc(l)}</span></label>`).join("")}`).join("")}</div>
   <div class="msbtn">${c.reset?`<button class="chip" onclick="msReset()">${esc(c.reset[0])}</button>`:""}<button class="chip on" onclick="msApply()">Applica</button></div>`;
  ovPush("ms",()=>msShut());
  requestAnimationFrame(()=>{ m.classList.add("open"); document.getElementById("msmask").classList.add("open"); }); }
function msClose(after){ ovDone("ms",msShut,after); }
function msShut(){ ovForget("ms"); const m=document.getElementById("mssheet"); if(m) m.classList.remove("open"); const k=document.getElementById("msmask"); if(k) k.classList.remove("open"); }
function msVals(){ const m=document.getElementById("mssheet"), c=MSX[m.dataset.id]; return [c,[...m.querySelectorAll("input:checked")].map(i=>{ const raw=i.value; return c.num?+raw:raw; })]; }
function msApply(){ const [c,v]=msVals(); if(c.min&&v.length<c.min) return; msClose(()=>c.apply(v)); }
function msReset(){ const m=document.getElementById("mssheet"), c=MSX[m.dataset.id]; msClose(()=>c.apply(c.reset[1])); }


/* ---- NB-21: riga «indietro» compatta nelle schede giocatore e squadra ---- */
(function(){ if(document.getElementById("crbcss")) return; const st=document.createElement("style"); st.id="crbcss"; st.textContent=`
#leagues.crbar{display:flex;align-items:center;gap:0;padding:0 12px 0 2px;min-width:0;overflow:hidden}
.crback{flex:none;width:44px;height:42px;display:flex;align-items:center;justify-content:center;border:0;background:transparent;color:var(--text);cursor:pointer;border-radius:10px;padding:0}
.crback svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
.crback:active{background:var(--panel2)}
.crpath{display:flex;align-items:center;gap:7px;min-width:0;flex:1;font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden}
.crpath a,.crpath span.cri{color:var(--acc);text-decoration:none;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:10px 0}
.crpath a:active{opacity:.7}
.crsep{color:var(--muted);flex:none}
`; document.head.appendChild(st); })();
function cardCrumb(nav,v,id){
  let team=null, L=null;
  let tid=null;
  if(v==="p"){ const p=D.P[id]; if(!p) return false; tid=p.t; team=TEAMS[p.t]||null; L=LEAGUE_OF[p.t]||null; }
  else if(v==="m"){ const lm=(typeof MLEAGUE!=="undefined"&&MLEAGUE[id])||0; if(!lm) return false; L=LBY[lm]||D.L.find(l=>l.id===+lm)||(typeof xInfo==="function"?xInfo(lm):null); if(!L) return false; }
  else { team=TEAMS[+id]||null; if(!team) return false; L=LEAGUE_OF[+id]||null; }
  const lid=L?L.id:0, fb=lid?(v==="m"?`#/r/${lid}`:`#/l/${lid}`):"#/";
  const parts=[];
  if(v==="p"&&team&&tid!=null) parts.push(`<a class="cri" href="#/t/${tid}">${esc(team.n)}</a>`);
  if(L) parts.push(`<a class="cri" href="#/l/${L.id}">${esc(L.n)}</a>`);
  if(!parts.length) parts.push(`<span class="cri" style="color:var(--muted)">Indietro</span>`);
  nav.className="crbar";
  if(v==="m"&&L) parts[0]=`<a class="cri" href="#/r/${L.id}">${esc(L.n)} · Partite</a>`;
  /* scheda squadra: il selettore «Squadra ▾» a destra passa alle altre squadre dello stesso campionato */
  let sw=""; if(v==="t"&&L&&Array.isArray(L.t)&&L.t.length>1){ sw=`<div class="dsel crsw"><b class="secv">Squadra</b><span class="secchev">▾</span><select aria-label="Squadra" onchange="location.hash='#/t/'+this.value">${L.t.map(t=>`<option value="${t.id}" ${+t.id===+id?"selected":""}>${esc(t.n)}</option>`).join("")}</select></div>`; }
  nav.innerHTML=`<button type="button" class="crback" onclick="crumbBack('${fb}')" aria-label="Indietro"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><div class="crpath">${parts.join('<span class="crsep" aria-hidden="true">·</span>')}</div>${sw}`;
  return true;
}
/* stesso comportamento del tasto Indietro di Android/browser; se non c'è una pagina precedente nell'app, va al campionato */
/* voce d'ingresso nell'app = indice più basso ancora presente nella cronologia della sessione (Navigation API);
   senza Navigation API: pila di hash in sessionStorage (euristica: se il nuovo hash è quello precedente nella pila → Indietro) */
const CR_NAV=(typeof window!=="undefined"&&window.navigation&&typeof window.navigation.currentEntry!=="undefined")?window.navigation:null;
let CR_BASE=null;
function crNavBase(){ if(!CR_NAV||!CR_NAV.currentEntry) return null; const cur=CR_NAV.currentEntry.index;
  let idx=[]; try{ idx=CR_NAV.entries().map(e=>e.index); }catch(e){}
  if(CR_BASE==null||idx.indexOf(CR_BASE)<0) CR_BASE=idx.length?Math.min.apply(null,idx):cur;
  return cur-CR_BASE; }
const CR_SK="cs_crstack";
function crStack(){ let o=null; try{ o=JSON.parse(sessionStorage.getItem(CR_SK)||"null"); }catch(e){}
  if(!o||!Array.isArray(o.s)||typeof o.i!=="number") o={s:[location.hash],i:0}; return o; }
function crStackSave(o){ try{ sessionStorage.setItem(CR_SK,JSON.stringify(o)); }catch(e){} }
if(!CR_NAV){ const o=crStack(); if(o.s[o.i]!==location.hash){ o.s=[location.hash]; o.i=0; } crStackSave(o);
  window.addEventListener("hashchange",()=>{ const o=crStack(), h=location.hash; if(o.s[o.i]===h) return;
    if(o.i>0&&o.s[o.i-1]===h) o.i--; else if(o.i+1<o.s.length&&o.s[o.i+1]===h) o.i++; else { o.s=o.s.slice(0,o.i+1); o.s.push(h); o.i=o.s.length-1; }
    crStackSave(o); }); }
function crumbCanBack(){ if(CR_NAV){ const d=crNavBase(); if(d!=null) return d>0; }
  if(CR_NAV&&typeof CR_NAV.canGoBack==="boolean") return CR_NAV.canGoBack;
  return crStack().i>0; }
function crumbBack(fb){ if(crumbCanBack()) history.back(); else location.hash=fb||"#/"; }
