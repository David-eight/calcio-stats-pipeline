"use strict";
/* ===== Scheda giocatore · Proiezione in campionato ===== */
let PJTO=null;
const PJ_SKIP=new Set(["min","mp","st","dist","spr","tsp","minga"]);
const PJ_TOTK=new Set(["gar","gav","goff","gdef","gmxg","npgmxg","xgotmxg","amxa","spxg","fkxg"]);
function pjDefTo(p){ const L=LEAGUE_OF[p.t]; const id=L&&L.id; return id===55?47:55; }
function pjRowKey(it){ const [k,l,f,k90]=it; if(PJ_SKIP.has(k)) return null; if(k90) return k90; if(k==="war") return "war90"; if((f==="i"&&!NEUTRAL.has(k))||PJ_TOTK.has(k)) return k+"~"; return k; }
function pjChange(id,v){ PJTO=+v; SEGS.player="pj"; pjEnsure(PJTO).then(()=>viewPlayer(id,"pj"),()=>viewPlayer(id,"pj")); }
function pjTab(id,p){
  const L=LEAGUE_OF[p.t]; if(!p.v||!L) return "";
  if(UEFA_IDS.has(L.id)) return `<div class="card small">Le statistiche di coppa (UEFA) non si proiettano: apri la scheda del giocatore nel suo campionato per la proiezione.</div>`;
  if(!(XI.coef||{})[L.id]) return `<div class="card small">Coefficienti n.d. per ${esc(L.n)}.</div>`;
  let to=PJTO&&+PJTO!==L.id&&(XI.coef||{})[PJTO]?+PJTO:pjDefTo(p);
  const T=pjTargets().filter(([x])=>x!==L.id);
  const o=(x,n)=>`<option value="${x}" ${x===to?"selected":""}>${esc(n)}</option>`;
  const sel=`<label class="pjsel">Proietta in<select onchange="pjChange('${id}',this.value)">${[["top5","Top 5"],["eu","Altre leghe · Europa"],["row","Altre leghe · Resto del mondo"],["min","Altre leghe · Serie minori"]].map(([g,n])=>{ const xs=T.filter(([x])=>(scopeOf(x))===g); return xs.length?`<optgroup label="${n}">${xs.map(([x,nn])=>o(x,nn)).join("")}</optgroup>`:""; }).join("")}</select></label>`;
  if(!LBY[to]){ pjEnsure(to).then(()=>{ if(location.hash.startsWith("#/p/"+id)) viewPlayer(id,"pj"); }); return `<div class="card">${sel}<div class="lbload"><div class="spin"></div><span class="small">Caricamento ${esc(lgName(to))}…</span></div></div>`; }
  const C=pjConf(p,to), mn=sv(p,"min")||0, mr=minR(LBY[to]);
  const bar=(x,c)=>`<span class="pct"><i style="width:${Math.max(3,Math.round((x||0)*100))}%;background:${c}"></i></span>`;
  const head=`<div class="card pjh">${sel}
   <div class="pjc"><div><span class="small">Affidabilità</span><b class="pjl ${C.lab}">${C.lab}</b></div>
    <div><span class="small">Coppia di campionati</span><span class="pcb">${bar(C.pair,"#6fb7ff")}<b>${C.pair==null?"n.d.":fmt(C.pair*100,"i")+"%"}</b></span></div>
    <div><span class="small">Peso minuti (${fmt(mn,"i")}′)</span><span class="pcb">${bar(C.w,"#5fd4c6")}<b>${fmt(C.w*100,"i")}%</b></span></div></div>
   <div class="small">Forza: ${esc(L.n)} ${fmt(C.idxF,"d1")} → ${esc(lgName(to))} ${fmt(C.idxT,"d1")} (100 = media Top 5). Metodo: valore per 90′ × fattore della statistica stimato dai giocatori trasferiti e dalle partite UEFA (tiri e dribbling cambiano più dei passaggi); percentuali tra 0 e 100; WAR ricalcolato con rimpiazzo e punti per gol del campionato di destinazione. Percentile vs ${esc((GRP[p.g]||"").toLowerCase())} della ${esc(lgName(to))} con almeno ${mr}′. Stima nostra.</div></div>`;
  const from=L.id; let nT=0, nN=0;
  const groups=D.meta.groups.filter(([g])=>!(g==="Portiere"&&p.g!=="P")&&!(p.g==="P"&&["Attacco","Tiri","Dribbling e possesso","Duelli","Difesa"].includes(g))).map(([g,items])=>{
    const prev=[], pcts=[]; let nRows=0;
    const rows=items.map(it=>{ const key=pjRowKey(it); if(!key) return ""; const v=sv(p,key); if(v==null) return "";
      nRows++;
      const pv=pjVal(p,key,to); const mode=pjMode(key,from,to); const tr=mode!=="none"; if(tr) nT++; else nN++;
      const low=LOWER_BETTER.has(it[0])||LOWER_BETTER.has(key), neutral=NEUTRAL.has(it[0]);
      const raw=pjPct(p,key,to); const pc=raw==null?null:(low&&!neutral?100-raw:raw);
      const f=key===it[0]?it[2]:(it[2]==="i"||key.endsWith("~")||key.endsWith("90")?"d2":it[2]);
      let arr=`<span class="pja eq" title="non tradotta: valore originale">=</span>`;
      if(tr&&pv!=null){ const d=pv-v, rel=Math.abs(v)>1e-9?Math.abs(d/v):Math.abs(d); if(rel<0.005) arr=`<span class="pja eq" title="invariata">=</span>`; else { const good=neutral?null:(low?d<0:d>0); arr=`<span class="pja ${good==null?"eq":good?"up":"dn"}" title="${d>0?"+":""}${fmt(d,"d2")}">${d>0?"▲":"▼"}</span>`; } }
            if(prev.length<3) prev.push(`${it[1]} ${pv!=null?fmt(pv,f):fmt(v,f)}`);
      if(pc!=null && !neutral) pcts.push(pc);
return `<tr class="lbrow" data-lb="p|${id}|${key}|${to}|x"><td>${esc(it[1])}${key.endsWith("~")?" /90":key!==it[0]&&key===it[3]?" /90":""}${tr?"":` <span class="muted small">(non tradotta)</span>`}${info(it[4])}</td><td>${fmt(v,f)}</td><td class="pjv">${pv==null?ND:fmt(pv,f)}${arr}</td><td>${pctCell(pc,neutral,`Percentile del valore proiettato vs ${(GRP[p.g]||"").toLowerCase()} della ${lgName(to)} (min. ${mr}′)${low&&!neutral?" · più basso = meglio":""}`)}</td></tr>`; }).join("");
    if(!rows) return "";
    const table=`<table class="pjt"><tr><th>Statistica /90′</th><th>Reale</th><th>Proiez.</th><th>Pct.</th></tr>${rows}</table>`;
    return stgCard("player-pj", g, table, stgPreview(prev, pcts), nRows);
  }).join("");
  return head+stgTools("player-pj")+`<div class="grid g2">${groups}</div><div class="small" style="margin:6px 2px">${nT} statistiche tradotte, ${nN} non tradotte (nessun coefficiente: valore originale, percentile comunque nel campionato di destinazione). Tocca una riga per la top 30 della ${esc(lgName(to))} con il giocatore inserito al suo posto.</div>`+(typeof pjCharts==="function"?pjCharts(id,p,to):""); }
