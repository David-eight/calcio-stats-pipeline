/* ===================== Cerca migliori: valutazione incrociata multi-statistica ===================== */
const BS={rg:{age:[null,null],h:[null,null],mv:[null,null]}, stats:[{k:"npxg90",w:1},{k:"xa90",w:1},{k:"dr90",w:1}], mode:"filtri", leagues:null, roles:new Set(["A","C"]), mr:"", teams:new Set(), players:new Set(), min:900, filters:[], base:"pool", sort:"score", dir:-1, sel:new Set(), name:""};
/* preset rapidi: [id, categoria, nome, [[stat,peso]...], ruoli, minuti minimi, campionato (opz.)] — solo metriche presenti nei dati */
const BPRESETS=[
 ["war","Impatto","Più impatto stimato (WAR)",[["war90",2],["war",1],["onoff",1]],[],900],
 ["vpm","Impatto","Miglior valore per milione €",[["vpm",2],["war",1]],[],900],
 ["young","Impatto","Sopra la curva d'età",[["agerel",2],["war90",1]],[],900],
 ["finsk","Impatto","Finalizzatori di qualità (skill)",[["finsk",2],["npxgsh",1],["npxg90",1]],["A","C"],900],
 ["sec","Impatto","Sicuri col pallone",[["pasoe",2],["to100",1.5],["pasp",0.5]],["C","D"],900],
 ["cons","Impatto","Più costanti",[["cons",2],["rt",1]],[],900],
 ["part","Impatto","Terminali offensivi (partecipazione)",[["oshare",2],["npxgxa90",1]],["A","C"],900],
 ["fanta","Impatto","Serie A: affari al fanta",[["warq",2],["fmq",1.5]],[],450],
 ["fin","Attacco","Finalizzatore",[["npg90",2],["npxg90",2],["npxgsh",1],["sotp",1],["gmxg",1],["tob90",1]],["A","C"],900],
 ["pp","Attacco","Prima punta completa",[["npxg90",2],["ga90",1],["ae90",1],["aep",1],["tob90",1],["kp90",0.5],["du90",1]],["A"],900],
 ["ala","Attacco","Ala dribblatrice",[["dr90",2],["drp",1],["xa90",1],["kp90",1],["cr90",0.5],["tob90",1]],["A","C"],900],
 ["rif","Creazione","Rifinitore / Trequartista",[["xa90",2],["kp90",2],["bcc90",1.5],["lbr90",1],["dr90",0.5],["npxgxa90",1]],["C","A"],900],
 ["reg","Creazione","Regista",[["pas90",1.5],["pasp",1.5],["lbr90",2],["lb90",1],["lbp",1],["kp90",0.5],["turn90",1]],["C"],900],
 ["b2b","Centrocampo","Mezzala box-to-box",[["npxgxa90",1],["kp90",1],["tkint90",1],["rec90",1],["du90",1],["dr90",0.5],["tob90",0.5]],["C"],900],
 ["inc","Centrocampo","Incontrista",[["padj90",2],["tk90",1],["int90",1],["rec90",1.5],["dup",1],["fo90",0.5]],["C","D"],900],
 ["press","Centrocampo","Pressing alto",[["pwf90",2],["rec90",1],["tk90",1],["da90",1],["dup",0.5]],["A","C"],900],
 ["tof","Difesa","Terzino offensivo",[["xa90",1.5],["cr90",1.5],["crp",1],["kp90",1],["dr90",1],["padj90",1]],["D"],900],
 ["dcos","Difesa","Difensore costruttore",[["lbr90",2],["pasp",1.5],["pas90",1],["lb90",1],["lbp",1],["padj90",1]],["D"],900],
 ["daer","Difesa","Difensore aereo",[["ae90",2],["aep",2],["clr90",1],["blk90",1],["dup",1]],["D"],900],
 ["dif","Difesa","Difensore solido",[["padj90",1.5],["dup",1.5],["xgaimp",1],["dp90",1],["err",0.5],["clr90",1]],["D"],900],
 ["por","Portieri","Portiere",[["gp90",3],["svp",2],["csp",1],["hc90",0.5],["swp90",0.5],["err",1]],["P"],900],
 ["por2","Portieri","Portiere costruttore",[["pasp",2],["lbp",1.5],["lb90",1],["swp90",1],["gp90",1]],["P"],900],
 ["sp","Calci piazzati","Specialista piazzati",[["spxg",2],["spg",1.5],["fkdsh",1],["pent",1],["penp",1]],["C","A","D"],450],
 ["spd","Calci piazzati","Saltatore sui piazzati",[["spxg",2],["spcorsh",1.5],["ae90",1],["aep",1]],["D","A"],450],
 ["disc","Disciplina","Pulito e affidabile",[["fo90",1],["yc",1],["risk90",1.5],["turn90",1],["pasp",1]],["D","C"],900],
 ["fbon","Fantacalcio","Fanta: top bonus",[["f_bon90",3],["f_fmv",2],["npxgxa90",1],["pent",0.5]],["C","A"],450,55],
 ["fafd","Fantacalcio","Fanta: affidabilità titolare",[["mp",1],["st",2],["min",2],["f_mv",1.5],["f_pv",1.5]],["P","D","C","A"],450,55],
 ["fval","Fantacalcio","Fanta: rendimento per credito",[["f_fmv",2],["f_qa",2],["f_bon90",1]],["D","C","A"],450,55]];
function bsPreset(id){ const p=BPRESETS.find(x=>x[0]===id); if(!p){ BS.preset=""; return viewBest(); }
  const C=cat(), ok=new Set(C.map(c=>c.k)); BS.stats=p[3].filter(([k])=>ok.has(k)).map(([k,w])=>({k,w})); BS.roles=new Set(p[4]); BS.min=p[5]; BS.mode="filtri"; BS.filters=[]; BS.mr=""; BS.teams=new Set();
  if(p[6]) BS.leagues=new Set([p[6]]); BS.preset=id; BS.sort="score"; BS.dir=-1; BS.msg=`Preset «${p[2]}» caricato: puoi modificare statistiche, pesi e filtri`; viewBest(); }
function bsLists(){ try{ return JSON.parse(localStorage.getItem("best_lists")||"{}"); }catch(e){ return {}; } }
function bsSave(){ const n=(document.getElementById("bsname")||{}).value||BS.name; if(!n.trim()) { BS.msg="Scrivi un nome per la lista"; return viewBest(); } const all=bsLists(); all[n.trim()]={stats:BS.stats, t:Date.now()}; localStorage.setItem("best_lists",JSON.stringify(all)); BS.name=n.trim(); BS.msg=`Lista «${BS.name}» salvata`; viewBest(); }
function bsLoad(n){ const all=bsLists(); if(!all[n]) return; BS.stats=JSON.parse(JSON.stringify(all[n].stats)); BS.name=n; BS.msg=`Lista «${n}» caricata`; viewBest(); }
function bsDel(){ const all=bsLists(); if(!all[BS.name]) return; if(!(BS.del&&Date.now()-BS.del<6000)){ BS.del=Date.now(); BS.msg=`Tocca di nuovo «Elimina» per eliminare «${BS.name}»`; return viewBest(); } delete all[BS.name]; localStorage.setItem("best_lists",JSON.stringify(all)); BS.msg=`Eliminata «${BS.name}»`; BS.name=""; BS.del=0; viewBest(); }
function bsAddStat(k){ BS.preset=""; if(k&&!BS.stats.some(s=>s.k===k)) BS.stats.push({k,w:1}); viewBest(); }
function bsDelStat(i){ BS.stats.splice(i,1); viewBest(); }
function bsW(i,v){ BS.stats[i].w=Math.max(0,Math.min(10,+v||0)); viewBest(); }
function bsSet(k,v){ BS[k]=v; viewBest(); }
function bsTog(set,v){ const s=BS[set]; s.has(v)?s.delete(v):s.add(v); viewBest(); }
function bsAddF(){ BS.filters.push({k:BS.stats[0]?BS.stats[0].k:"min",op:">=",v:""}); viewBest(); }
function bsF(i,f,v){ BS.filters[i][f]=v; viewBest(); }
function bsDelF(i){ BS.filters.splice(i,1); viewBest(); }
function bsSort(k){ if(BS.sort===k) BS.dir=-BS.dir; else { BS.sort=k; BS.dir=-1; } viewBest(); }
function bsSel(id){ BS.sel.has(id)?BS.sel.delete(id):BS.sel.add(id); viewBest(); }
function bsSearch(q){ const box=document.getElementById("bspr"); q=norm(q.trim()); if(!box) return; if(q.length<2){ box.innerHTML=""; return; }
  const r=Object.entries(D.P).filter(([id,p])=>p.v&&norm(p.n).includes(q)).sort((a,b)=>(sv(b[1],"min")||0)-(sv(a[1],"min")||0)).slice(0,15);
  box.innerHTML=r.map(([id,p])=>`<a href="javascript:void 0" onclick="BS.players.add('${id}');viewBest()"><span>${esc(p.n)}</span><span class="small">${esc((TEAMS[p.t]||{}).sn||"")} · ${esc(GRP[p.g]||"")}</span></a>`).join("")||`<div class="small" style="padding:6px">Nessun giocatore</div>`; }
function bsLow(k){ return LOWER_BETTER.has(k); }
function bsPool(){
  let ps=Object.entries(D.P).filter(([id,p])=>p.v);
  if(BS.mode==="giocatori") return ps.filter(([id])=>BS.players.has(id));
  if(!BS.leagues) BS.leagues=new Set([D.L[0].id]);
  ps=ps.filter(([id,p])=>LEAGUE_OF[p.t]&&BS.leagues.has(LEAGUE_OF[p.t].id));
  if(BS.roles.size) ps=ps.filter(([id,p])=>BS.roles.has(p.g));
  if(BS.mr) ps=ps.filter(([id,p])=>{ const f=faOf(p); return f&&fMantra(f).includes(BS.mr); });
  if(BS.teams.size) ps=ps.filter(([id,p])=>BS.teams.has(p.t));
  ps=ps.filter(([id,p])=>(sv(p,"min")||0)>=BS.min);
  /* età, altezza, valore di mercato: chi non ha il dato è escluso solo se il filtro è attivo (conteggio mostrato) */
  BS.unk={}; BS.cov={n:ps.length,age:0,h:0,mv:0};
  ps.forEach(([id,p])=>{ for(const k of ["age","h","mv"]) if(bsAttr(p,k)!=null) BS.cov[k]++; });
  for(const k of ["age","h","mv"]){ const r=BS.rg[k]; if(r[0]==null&&r[1]==null) continue; let u=0;
    ps=ps.filter(([id,p])=>{ const v=bsAttr(p,k); if(v==null){ u++; return false; } return (r[0]==null||v>=r[0])&&(r[1]==null||v<=r[1]); }); BS.unk[k]=u; }
  BS.filters.forEach(f=>{ const v=parseFloat(String(f.v).replace(",",".")); if(isNaN(v)) return; ps=ps.filter(([id,p])=>{ const x=sv(p,f.k); return x!=null&&(f.op===">="?x>=v:x<=v); }); });
  return ps;
}
function bsPct(arr,v,low){ if(v==null||arr.length<2) return null; let b=0,e=0; for(const a of arr){ if(a===v) e++; else if(low?a>v:a<v) b++; } return Math.round((b+0.5*(e-1))/(arr.length-1)*100); }
function viewBest(){
  if(BS.view==="cmp"&&typeof viewBestCmp==="function"){ const CL0=(typeof CURL!=="undefined"&&CURL&&LBY[CURL])?CURL:D.L[0].id; if(BS.cl!==CL0){ BS.cl=CL0; BS.leagues=new Set([CL0]); BS.teams=new Set(); BS.min=UEFA_IDS.has(CL0)?180:TOP5IDS.has(CL0)?900:450; } return viewBestCmp(); }
  const CL=(typeof CURL!=="undefined"&&CURL&&LBY[CURL])?CURL:D.L[0].id;
  if(BS.cl!==CL){ BS.cl=CL; BS.leagues=new Set([CL]); BS.teams=new Set(); BS.min=UEFA_IDS.has(CL)?180:TOP5IDS.has(CL)?900:450; }
  const C=cat(), CM={}; C.forEach(c=>CM[c.k]=c);
  BS.stats=BS.stats.filter(s=>CM[s.k]);
  const groups=[...new Set(C.map(c=>c.g))];
  const statOpts=(sel,skip)=>groups.map(g=>`<optgroup label="${esc(g)}">${C.filter(c=>c.g===g&&!(skip&&skip.has(c.k))).map(c=>`<option value="${c.k}" ${c.k===sel?"selected":""}>${esc(c.l)}</option>`).join("")}</optgroup>`).join("");
  const pool=bsPool();
  // percentili per statistica (nel pool o per ruolo nel pool)
  const PJ=BS.pj&&LBY[BS.pj]?+BS.pj:0;
  const rows=pool.map(([id,p])=>{ const vals=BS.stats.map(s=>PJ?pjVal(p,s.k,PJ):sv(p,s.k)); return {id,p,vals,pct:[],score:null}; });
  BS.stats.forEach((s,j)=>{ const low=bsLow(s.k); const by={};
    rows.forEach(r=>{ const key=BS.base==="ruolo"?r.p.g:"*"; (by[key]=by[key]||[]).push(r.vals[j]); });
    Object.keys(by).forEach(k=>by[k]=by[k].filter(x=>x!=null));
    rows.forEach(r=>{ r.pct[j]=bsPct(by[BS.base==="ruolo"?r.p.g:"*"],r.vals[j],low); }); });
  rows.forEach(r=>{ let sw=0,sx=0,n=0; BS.stats.forEach((s,j)=>{ if(r.pct[j]!=null&&s.w>0){ sw+=s.w; sx+=s.w*r.pct[j]; n++; } }); r.score=sw?sx/sw:null; r.cov=n; });
  const key=BS.sort==="score"?(r=>r.score):BS.sort==="min"?(r=>sv(r.p,"min")):(r=>{ const j=BS.stats.findIndex(s=>s.k===BS.sort); return j<0?null:r.vals[j]; });
  rows.sort((a,b)=>{ const x=key(a), y=key(b); if(x==null&&y==null) return 0; if(x==null) return 1; if(y==null) return -1; return BS.dir*(x-y); });
  const lists=bsLists();
  const th=(k,l,t)=>`<th class="click" onclick="bsSort('${k}')" ${t?`title="${esc(t)}"`:""} style="${BS.sort===k?"color:var(--acc)":""}">${l}${BS.sort===k?(BS.dir<0?" ↓":" ↑"):""}</th>`;
  const BL=[...D.L,...[...(BS.leagues||[])].filter(id=>LBY[id]&&!D.L.includes(LBY[id])).map(id=>LBY[id])];
  const allT=[]; BL.forEach(L=>{ if(BS.leagues&&BS.leagues.has(L.id)) L.t.forEach(t=>allT.push(t)); });
  const sel=[...BS.sel].filter(id=>D.P[id]);
  let overlay="";
  if(sel.length>=2&&BS.stats.length>=3){ const cols=["#5aa9ff","#f2c46d","#5fd4c6","#e07a9f","#a58cff","#9bd16b"]; const sr=sel.slice(0,6).map((id,i)=>{ const r=rows.find(x=>x.id===id); return {c:cols[i], v:BS.stats.map((s,j)=>r?r.pct[j]:null), n:D.P[id].n}; });
    overlay=`<div class="card" style="margin-top:12px;max-width:640px"><h3>Radar percentili sovrapposti <span class="muted">${BS.base==="ruolo"?"per ruolo nel pool":"nel pool"}</span></h3>${radarOverlay(sr,BS.stats.map(s=>CM[s.k].l))}<div class="legend">${sr.map(x=>`<span><i style="background:${x.c}"></i>${esc(x.n)}</span>`).join("")}</div></div>`; }
  BS.nPool=pool.length;
  const presetLab=(BPRESETS.find(x=>x[0]===BS.preset)||[0,0,"Lista personalizzata"])[2];
  const presetSel=`<select aria-label="Profilo pronto" onchange="bsPreset(this.value)"><option value="" data-ic="sliders">Lista personalizzata</option>${[...new Set(BPRESETS.map(x=>x[1]))].map(c=>`<optgroup label="${esc(c)}">${BPRESETS.filter(x=>x[1]===c).map(x=>`<option value="${x[0]}" data-ic="search" ${BS.preset===x[0]?"selected":""}>${esc(x[2])}</option>`).join("")}</optgroup>`).join("")}</select>`;
  const stepper=(s,i)=>`<div class="srow"><span class="srn"><b class="ell">${esc(CM[s.k].l)}</b><small class="ell">${esc(CM[s.k].g)}${bsLow(s.k)?" · più basso è meglio":""}</small></span><span class="stpr" role="group" aria-label="Peso ${esc(CM[s.k].l)}"><button type="button" aria-label="Meno peso" onclick="bsW(${i},${s.w-0.5})" ${s.w<=0?"disabled":""}>−</button><b>${String(s.w).replace(".",",")}</b><button type="button" aria-label="Più peso" onclick="bsW(${i},${s.w+0.5})" ${s.w>=10?"disabled":""}>+</button></span><button type="button" class="fx srx" aria-label="Togli ${esc(CM[s.k].l)}" onclick="bsDelStat(${i})">✕</button></div>`;
  const step1=`<section class="card stp"><div class="stph"><i class="stn">1</i><div><h3>Cosa cerchi</h3><small>Un profilo pronto, il ruolo e le statistiche che contano</small></div></div>
   <div class="stbody">${dsel("Profilo pronto · "+BPRESETS.length,"search",presetLab,presetSel,"full")}${bsRoleSel()}
   ${BS.msg?`<div class="small bsmsg">${esc(BS.msg)}</div>`:""}
   <div class="xsl">Statistiche e pesi <span>${BS.stats.length}</span></div>
   ${BS.stats.map(stepper).join("")||`<div class="small" style="padding:6px 2px">Aggiungi almeno una statistica.</div>`}
   ${dsel("Aggiungi statistica","plus","Scegli…",`<select aria-label="Aggiungi statistica" onchange="bsAddStat(this.value)"><option value="">Scegli…</option>${bsStatOpts(null,new Set(BS.stats.map(s=>s.k)))}</select>`,"full")}
   <details class="bslists"${lists[BS.name]||BS.name?" open":""}><summary>Salva o carica una lista</summary>
    ${Object.keys(lists).length?dsel("Liste salvate","list",BS.name&&lists[BS.name]?BS.name:"Carica…",`<select aria-label="Liste salvate" onchange="if(this.value) bsLoad(this.value)"><option value="">Carica…</option>${Object.keys(lists).sort().map(n=>`<option ${n===BS.name?"selected":""}>${esc(n)}</option>`).join("")}</select>`,"full"):""}
    <div class="bsnm"><input id="bsname" placeholder="Nome lista" aria-label="Nome lista" value="${esc(BS.name)}"><button type="button" class="xbtn" onclick="bsSave()">Salva</button>${lists[BS.name]?`<button type="button" class="xbtn" onclick="bsDel()">Elimina</button>`:""}</div></details></div></section>`;
  const nfs=bsfCount();
  const step2=`<section class="card stp"><div class="stph"><i class="stn">2</i><div><h3>Dove cercare</h3><small>Campionati, squadre, minuti, età e soglie in un solo foglio</small></div></div>
   <div class="stbody"><button type="button" class="bfbtn${nfs?" has":""}" onclick="bsfOpen()" aria-haspopup="dialog">${ico("sliders","bfi")}<span class="bfw"><b>Filtri${nfs?` <i class="bfn">${nfs}</i>`:""}</b><small class="ell">${esc(bsfSummary())}</small></span><span class="secchev">▾</span></button>
   ${PJ?pjNote(PJ):""}</div></section>`;
  const sortOpts=[["score","Punteggio"],["min","Minuti"],...BS.stats.map(s=>[s.k,CM[s.k].l])];
  const sortLab=(sortOpts.find(x=>x[0]===BS.sort)||sortOpts[0])[1];
  const lim=BS.lim||50;
  const rowH=(r,i)=>{ const sc=r.score==null?null:Math.round(r.score), on=BS.sel.has(r.id), t=TEAMS[r.p.t]||{};
    return `<div class="rrow${on?" on":""}"><button type="button" class="rsel" role="checkbox" aria-checked="${on}" aria-label="Seleziona ${esc(r.p.n)} per confrontare" onclick="bsSel('${r.id}')"><i></i></button><a class="rmain" href="#/p/${r.id}"><span class="rk">${i+1}</span><span class="rm"><b class="ell">${esc(r.p.n)}</b><small class="ell">${esc(t.sn||t.n||"")} · ${esc(GRP[r.p.g]||"")} · ${fmt(sv(r.p,"min"),"i")}′</small></span><span class="rsc"${sc==null?"":` style="--pc:var(--p${pctBand(sc)})"`}>${sc==null?"n.d.":sc}${r.cov<BS.stats.length?`<small>${r.cov}/${BS.stats.length}</small>`:""}</span></a>
     <div class="rst">${BS.stats.map((s,j)=>{ const pc=r.pct[j]; return `<span class="rcell${BS.sort===s.k?" srt":""}" style="--pc:${pc==null?"var(--line2)":`var(--p${pctBand(pc)})`}" title="${esc(CM[s.k].l)}${pc==null?"":" · percentile "+pc}"><small class="ell">${esc(CM[s.k].l)}${s.w!==1?` ×${String(s.w).replace(".",",")}`:""}</small><b>${fmt(r.vals[j],CM[s.k].f)}</b><i style="width:${pc==null?0:Math.max(4,pc)}%"></i></span>`; }).join("")}</div></div>`; };
  const step3=`<section class="card stp"><div class="stph"><i class="stn">3</i><div><h3>Classifica</h3><small>${rows.length} giocatori${PJ?` · valori proiettati in ${esc(lgName(PJ))}`:""}</small></div></div>
   <div class="stbody">${BS.stats.length?`<div class="rsort">${dsel("Ordina per","sort",sortLab,`<select aria-label="Ordina per" onchange="BS.sort=this.value;BS.dir=-1;BS.lim=50;viewBest()">${sortOpts.map(([k,l])=>`<option value="${esc(k)}" data-ic="sort" ${BS.sort===k?"selected":""}>${esc(l)}</option>`).join("")}</select>`)}<button type="button" class="rdir" onclick="BS.dir=-BS.dir;viewBest()" aria-label="Inverti ordine">${BS.dir<0?"↓":"↑"}</button></div>
    ${sel.length?`<div class="rbar"><span><b>${sel.length}</b> selezionat${sel.length===1?"o":"i"}</span>${sel.length===2?`<a class="xbtn pri" href="#/c/${sel[0]}/${sel[1]}">Confronta</a>`:""}${sel.length>=2?`<button type="button" class="xbtn" onclick="bsToCp()">Profili</button>`:""}<button type="button" class="xbtn" onclick="BS.sel.clear();viewBest()">Deseleziona</button></div>`:`<div class="small" style="margin:2px 0 6px">Tocca il cerchio a sinistra per selezionare 2 o più giocatori da confrontare.</div>`}
    <div class="rlist">${rows.slice(0,lim).map(rowH).join("")||`<div class="small" style="padding:10px 2px">Nessun giocatore con questi filtri: allarga il pool.</div>`}</div>
    ${rows.length>lim?`<button type="button" class="xmore" onclick="BS.lim=${lim+50};viewBest()">Mostra altri ${Math.min(50,rows.length-lim)} · ${lim}/${rows.length}</button>`:""}
    <details class="xnote"><summary>Come si calcola il punteggio</summary><div class="small">Punteggio = media pesata dei percentili (0–100) ${BS.base==="ruolo"?"rispetto allo stesso ruolo nel pool":"rispetto al pool"}; per le statistiche in cui «più basso è meglio» il percentile è invertito; valori mancanti esclusi dalla media. Il colore va dal rosso (basso) al verde (alto).</div></details>`
    :`<div class="small">Aggiungi una statistica al punto 1.</div>`}</div></section>`;
  $("#app").innerHTML=`${step1}${step2}${step3}${overlay}`;
  if(typeof bsfSync==="function") bsfSync();
  BS.msg=null;
}

function bsAddL(id){ id=+id; if(!id) return; const go=()=>{ BS.leagues=BS.leagues||new Set(); BS.leagues.add(id); viewBest(); };
  if(TOP5IDS.has(id)||XL[id]) return go(); xLoading(id); loadPack(id).then(()=>{ setScope(SCOPE); go(); },()=>xFail(id)); }
function bsPj(v){ BS.pj=v?+v:null; if(!v) return viewBest(); xLoading(+v); pjEnsure(v).then(viewBest,()=>xFail(+v)); }

/* Cerca migliori: campionati, ruoli e squadre con un menu a scelta multipla (predefinito: la competizione scelta in alto) */
function bsLeagueSel(){ const ids=[...(BS.leagues||[])]; const nm=ids.map(lgName);
  const sum=!ids.length?"Nessuno":ids.length===1?nm[0]:nm[0]+" + "+(ids.length-1)+(ids.length===2?" altro":" altri");
  const groups=[["Top 5",(TOPL||D.L).map(L=>[L.id,L.n])]].concat(SCOPES.filter(([s])=>s!=="top5").map(([s,l])=>[l,XI.leagues.filter(x=>x.grp===s).map(x=>[x.id,x.n])]).filter(g=>g[1].length));
  return msel("bsl","Campionati","trophy",sum,{title:"Campionati nel pool",note:"Per confrontare giocatori di più campionati. Le competizioni non ancora aperte si scaricano alla conferma.",groups,sel:ids,num:1,min:1,reset:["Solo "+lgName(BS.cl),[BS.cl]],apply:bsSetLeagues}); }
function bsSetLeagues(v){ const need=v.filter(id=>!TOP5IDS.has(id)&&!XL[id]); const go=()=>{ BS.leagues=new Set(v); BS.teams=new Set([...BS.teams].filter(t=>v.includes((LEAGUE_OF[t]||{}).id))); viewBest(); };
  if(!need.length) return go(); xLoading(need[0]); Promise.all(need.map(id=>loadPack(id))).then(()=>{ setScope(SCOPE); go(); },()=>xFail(need[0])); }
function bsRoleSel(){ const r=[...BS.roles]; const sum=!r.length||r.length===4?"Tutti i ruoli":r.map(g=>GRP[g]).join(", ");
  return msel("bsr","Ruoli","users",sum,{title:"Ruoli",groups:[["Reparto",Object.entries(GRP)]],sel:r,reset:["Tutti",[]],apply:v=>{ BS.roles=new Set(v); viewBest(); }}); }
function bsTeamSel(allT){ const s=[...BS.teams]; const sum=!s.length?"Tutte le squadre":s.length<=2?s.map(t=>(TEAMS[t]||{}).sn||(TEAMS[t]||{}).n||t).join(", "):s.length+" squadre";
  const by={}; allT.forEach(t=>{ const L=LEAGUE_OF[t.id]; const k=L?L.n:""; (by[k]=by[k]||[]).push([t.id,t.n]); });
  return msel("bst","Squadre","shield",sum,{title:"Squadre",groups:Object.entries(by),sel:s,num:1,reset:["Tutte",[]],apply:v=>{ BS.teams=new Set(v); viewBest(); }}); }

/* filtri a intervallo: età (anni), altezza (cm), valore di mercato (milioni di €, da Transfermarkt via FotMob) */
function bsMv(s){ if(s==null||s==="") return null; const m=String(s).replace(",",".").match(/([0-9.]+)\s*([mk])?/i); if(!m) return null; const v=parseFloat(m[1]); if(isNaN(v)) return null; return (m[2]||"").toLowerCase()==="k"?v/1000:(m[2]||"").toLowerCase()==="m"?v:v/1e6; }
function bsAttr(p,k){ return k==="age"?age(p.b):k==="h"?(p.h||null):bsMv(p.mv); }
function bsRg(k,i,v){ const x=String(v).trim().replace(",","."); BS.rg[k][i]=x===""||isNaN(+x)?null:+x; viewBest(); }
function bsRangeUI(){ const R=[["age","Età","anni",1,14,45],["h","Altezza","cm",1,150,210],["mv","Valore di mercato","mln €",0.5,0,250]];
  const c=BS.cov||{n:0}; const nd=k=>c.n?c.n-c[k]:0;
  const row=([k,l,u,st,lo,hi])=>{ const r=BS.rg[k], on=r[0]!=null||r[1]!=null;
    return `<div class="rgrow"><div class="rgl"><b>${l}</b> <span class="small">${u}</span>${on&&BS.unk&&BS.unk[k]?`<span class="small rgx">${BS.unk[k]} esclusi (dato n.d.)</span>`:nd(k)?`<span class="small muted rgx">n.d. per ${nd(k)} su ${c.n}</span>`:""}</div>
     <div class="rgi"><input type="number" inputmode="decimal" step="${st}" min="${lo}" max="${hi}" placeholder="da" aria-label="${l} minima" value="${r[0]??""}" onchange="bsRg('${k}',0,this.value)"><span class="muted">–</span><input type="number" inputmode="decimal" step="${st}" min="${lo}" max="${hi}" placeholder="a" aria-label="${l} massima" value="${r[1]??""}" onchange="bsRg('${k}',1,this.value)">${on?`<button class="fx" aria-label="Azzera ${l}" onclick="BS.rg.${k}=[null,null];viewBest()">✕</button>`:""}</div></div>`; };
  return `<div class="rgbox"><div class="small" style="margin-bottom:2px">Età, altezza e valore (lascia vuoto per non filtrare)</div>${R.map(row).join("")}${c.n&&c.mv===0?`<div class="small">Valore di mercato non disponibile per i giocatori del pool.</div>`:""}</div>`; }


/* ===================== Fase 5 · Cerca migliori in 3 passi: foglio «Filtri» unico (anche per Confronta profili) ===================== */
function bsStatOpts(sel,skip){ const C=cat(); return [...new Set(C.map(c=>c.g))].map(g=>`<optgroup label="${esc(g)}">${C.filter(c=>c.g===g&&!(skip&&skip.has(c.k))).map(c=>`<option value="${c.k}" data-ic="stat" ${c.k===sel?"selected":""}>${esc(c.l)}</option>`).join("")}</optgroup>`).join(""); }
function bsAllT(){ const BL=[...D.L,...[...(BS.leagues||[])].filter(id=>LBY[id]&&!D.L.includes(LBY[id])).map(id=>LBY[id])]; const a=[]; BL.forEach(L=>{ if(BS.leagues&&BS.leagues.has(L.id)) L.t.forEach(t=>a.push(t)); }); return a; }
function bsMinDef(){ return UEFA_IDS.has(BS.cl)?180:TOP5IDS.has(BS.cl)?900:450; }
function bsToCp(){ BS.cp=[...BS.sel].filter(id=>D.P[id]).slice(0,4); location.hash="#/cp"; }
function bsRgOn(){ return ["age","h","mv"].filter(k=>BS.rg[k][0]!=null||BS.rg[k][1]!=null); }
function bsThrOn(){ return BS.filters.filter(f=>!isNaN(parseFloat(String(f.v).replace(",",".")))).length; }
function bsfCount(){ const cmp=BS.view==="cmp"; let n=0; if(!cmp&&BS.mode==="giocatori") n++;
  const ids=[...(BS.leagues||[])]; if(ids.length!==1||String(ids[0])!==String(BS.cl)) n++;
  if(BS.teams.size) n++; if(BS.mr) n++; if(+BS.min!==bsMinDef()) n++; n+=bsRgOn().length+bsThrOn(); if(!cmp&&BS.base==="ruolo") n++; if(!cmp&&BS.pj) n++; if(cmp&&BS.roles.size) n++; return n; }
function bsfSummary(){ const cmp=BS.view==="cmp"; if(!cmp&&BS.mode==="giocatori") return BS.players.size?`${BS.players.size} giocatori scelti a mano`:"Giocatori scelti a mano";
  const p=[], ids=[...(BS.leagues||[])]; p.push(ids.length===1?lgName(ids[0]):ids.length+" campionati");
  if(cmp&&BS.roles.size&&BS.roles.size<4) p.push([...BS.roles].map(g=>GRP[g]).join(", "));
  if(BS.teams.size) p.push(BS.teams.size+(BS.teams.size===1?" squadra":" squadre")); if(BS.mr&&typeof MR!=="undefined") p.push(MR[BS.mr]||BS.mr);
  p.push("≥ "+BS.min+"′"); const L={age:"età",h:"altezza",mv:"valore"}; bsRgOn().forEach(k=>p.push(L[k])); const t=bsThrOn(); if(t) p.push(t+(t===1?" soglia":" soglie"));
  if(!cmp&&BS.base==="ruolo") p.push("percentili per ruolo"); if(!cmp&&BS.pj) p.push("→ "+lgName(BS.pj)); return p.join(" · "); }
function bsfThr(max){ const C=cat(), CM={}; C.forEach(c=>CM[c.k]=c); const nf=BS.filters.length;
  return `<div class="xsl">Soglie sui valori <span>${nf}/${max}</span></div>${BS.filters.map((f,i)=>`<div class="cpf">${dsel("Statistica","filter",(CM[f.k]||{}).l||f.k,`<select aria-label="Statistica della soglia" onchange="bsF(${i},'k',this.value)">${bsStatOpts(f.k)}</select>`,"full")}<div class="cpfr"><select class="cpop" aria-label="Condizione" onchange="bsF(${i},'op',this.value)"><option value=">=" ${f.op===">="?"selected":""}>almeno</option><option value="<=" ${f.op==="<="?"selected":""}>al massimo</option></select><input value="${esc(f.v)}" inputmode="decimal" placeholder="valore" aria-label="Valore della soglia" onchange="bsF(${i},'v',this.value)"><button type="button" class="fx" aria-label="Togli soglia" onclick="bsDelF(${i})">✕</button></div></div>`).join("")}${nf<max?`<button type="button" class="xadd" onclick="bsAddF()">${ico("plus","dsi")}Aggiungi soglia</button>`:""}`; }
function bsfBody(){ const cmp=BS.view==="cmp"; let h="";
  const minRow=`<div class="rgrow"><div class="rgl"><b>Minuti minimi</b></div><div class="rgi"><input type="number" min="0" step="90" inputmode="numeric" aria-label="Minuti minimi" value="${BS.min}" onchange="bsSet('min',+this.value||0)"></div></div>`;
  if(cmp){ h=`${bsLeagueSel()}${bsRoleSel()}${minRow}${bsRangeUI()}${bsfThr(3)}<div class="small muted" style="margin-top:8px">Soglie sui valori originali del pool. ${BS.roles.size!==1?"Consiglio: scegli un solo ruolo, così i percentili confrontano pari ruolo.":""}</div>`; return h; }
  h+=dsel("Pool","users",BS.mode==="filtri"?"Per campionato, ruolo e squadra":"Giocatori scelti a mano",`<select aria-label="Pool" onchange="bsSet('mode',this.value)"><option value="filtri" data-ic="filter" ${BS.mode==="filtri"?"selected":""}>Per campionato, ruolo e squadra</option><option value="giocatori" data-ic="user" ${BS.mode==="giocatori"?"selected":""}>Giocatori scelti a mano</option></select>`,"full");
  if(BS.mode==="giocatori") return h+`<input placeholder="Cerca e aggiungi un giocatore…" aria-label="Cerca giocatore" oninput="bsSearch(this.value)" autocomplete="off" class="bsin" style="margin-top:8px"><div id="bspr" class="bslist"></div><div class="xchips">${[...BS.players].map(id=>D.P[id]?`<button type="button" class="xchip" onclick="bsTog('players','${id}')">${esc(D.P[id].n)} ✕</button>`:"").join("")}</div>`;
  h+=bsLeagueSel()+bsTeamSel(bsAllT());
  if(BS.leagues&&BS.leagues.has(55)&&typeof MR!=="undefined") h+=dsel("Ruolo Mantra (Serie A)","users",BS.mr?(MR[BS.mr]||BS.mr):"Tutti",`<select aria-label="Ruolo Mantra" onchange="bsSet('mr',this.value)"><option value="" data-ic="users">Tutti</option>${Object.entries(MR).map(([k,l])=>`<option value="${k}" data-ic="users" ${BS.mr===k?"selected":""}>${l}</option>`).join("")}</select>`,"full");
  h+=minRow+bsRangeUI()+dsel("Percentili","bars",BS.base==="ruolo"?"Rispetto allo stesso ruolo nel pool":"Rispetto a tutto il pool",`<select aria-label="Percentili" onchange="bsSet('base',this.value)"><option value="pool" data-ic="bars" ${BS.base==="pool"?"selected":""}>Rispetto a tutto il pool</option><option value="ruolo" data-ic="users" ${BS.base==="ruolo"?"selected":""}>Rispetto allo stesso ruolo nel pool</option></select>`,"full");
  h+=`<div class="pjw">${pjSelect(BS.pj||"","bsPj(this.value)")}</div>`+bsfThr(5);
  return h; }
function bsfFoot(){ const n=bsfCount(); return `<div class="bff"><button type="button" class="bfr" onclick="bsfReset()" ${n?"":"disabled"}>${n?`Azzera filtri (${n})`:"Nessun filtro"}</button><button type="button" class="bfd" onclick="xsClose('bsf')">${BS.nPool==null?"Fatto":"Mostra "+BS.nPool}</button></div>`; }
function bsfOpen(){ xsOpen("bsf",BS.view==="cmp"?"Pool di riferimento":"Filtri · Cerca migliori",bsfBody(),bsfFoot()); }
function bsfSync(){ if(xsIs("bsf")) xsSet("bsf",null,bsfBody(),bsfFoot()); }
function bsfReset(){ BS.leagues=new Set([BS.cl]); BS.teams=new Set(); BS.mr=""; BS.min=bsMinDef(); BS.rg={age:[null,null],h:[null,null],mv:[null,null]}; BS.filters=[]; BS.base="pool"; BS.pj=null; BS.mode="filtri"; if(BS.view==="cmp") BS.roles=new Set(); BS.lim=50; viewBest(); }
