/* stili propri (iniettati: non tocca style.css, modificato in parallelo da altri) */
(function(){ const st=document.createElement("style"); st.id="ltscss"; st.textContent=`
.ltsctl{display:grid;gap:8px;margin:0 0 12px}
.ltsrow{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}
.ltsrow.one{grid-template-columns:minmax(0,1fr)}
.ltsrow.two .dsi{display:none}
.ltsrow.two .dsel{padding-left:10px}
.ltscard{padding:6px 8px 8px}
.ltsh,.ltsr{display:grid;grid-template-columns:24px 22px minmax(0,1fr) auto 78px;align-items:center;gap:7px}
.ltsh{padding:6px 4px 4px;font-size:10.5px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);font-weight:600;border-bottom:1px solid var(--line)}
.ltsh span:nth-child(4),.ltsh span:nth-child(5){text-align:right}
.ltsr{padding:7px 4px;border-bottom:1px solid rgba(255,255,255,.04)}
.ltsr:last-child{border-bottom:0}
.ltsr:nth-child(2) .lbk,.ltsr:nth-child(3) .lbk,.ltsr:nth-child(4) .lbk{color:var(--text);font-weight:700}
.ltsf{margin:8px 2px 0}
@media (max-width:359px){ .ltsh,.ltsr{grid-template-columns:22px 20px minmax(0,1fr) auto 64px;gap:5px} }
`; document.head.appendChild(st); })();
"use strict";
/* ===== Statistiche squadre di lega (NB-20) =====
   Vista «Statistiche squadre» del menu Vista in alto (Squadre): #/ts/<lega>/<statistica>.
   Scegli una statistica dal menu a tendina (foglio dal basso, gruppi come nella scheda squadra: D.meta.tgroups)
   e vedi la classifica di TUTTE le squadre della competizione: posizione, stemma, nome, valore, barra percentile colorata (pctCell).
   Opzioni: ordine (migliori/peggiori prima) e, dove i dati hanno sia il totale sia la media a partita, Totale / A partita.
   Nessun dato nuovo dalla pipeline: usa D.TS (tv) già presente per Top 5 e competizioni aggiuntive. */
const LTS={k:null, dir:null};
/* coppie totale ↔ a partita (solo dove esistono entrambe le chiavi nei dati) */
const LTS_PAIR={pts:"ppg",ppg:"pts", gf:"gf_pm",gf_pm:"gf", ga:"ga_pm",ga_pm:"ga", xg:"xg_pm",xg_pm:"xg", xga:"xga_pm",xga_pm:"xga",
  xgd:"xgd_pm",xgd_pm:"xgd", xpts:"xpts_pm",xpts_pm:"xpts", sp_xg:"sp_xg_pm",sp_xg_pm:"sp_xg", sp_xg_a:"sp_xg_pm_a",sp_xg_pm_a:"sp_xg_a"};
function ltsIsPm(k){ return k==="ppg"||/_pm$/.test(k)||/_pm_a$/.test(k); }
function ltsLeague(lid){ return LBY[+lid]||D.L.find(l=>l.id===+lid)||null; }
function ltsHas(L,k){ return L.t.some(t=>tv(t.id,k)!=null); }
function ltsGroups(L){ return D.meta.tgroups.map(([g,its])=>[g,its.filter(it=>ltsHas(L,it[0]))]).filter(x=>x[1].length); }
function ltsItem(k){ for(const [g,its] of D.meta.tgroups) for(const it of its) if(it[0]===k) return {k,l:it[1],f:it[2],tip:it[3],g}; return null; }
function ltsAlt(L,k){ const a=LTS_PAIR[k]; return a&&ltsHas(L,a)?a:null; }
function ltsGo(lid,k){ LTS.k=k; const h=`#/ts/${lid}/${k}`; try{ history.replaceState(history.state,"",h); }catch(e){ location.hash=h; } ltsRender(lid); }
function ltsSetKey(lid,k){ LTS.dir=null; ltsGo(lid,k); }
function ltsSetAlt(lid,k){ if(k&&k!==LTS.k) ltsGo(lid,k); }
function ltsSetDir(lid,d){ LTS.dir=d==="rev"?"rev":null; const h=location.hash.replace(/^#\/?/,"").split("/"); ltsRender(+h[1]); }

function ltsRows(L,k){
  const low=T_LOWER.has(k), neutral=T_NEUTRAL.has(k);
  const out=[], nd=[];
  L.t.forEach(t=>{ const v=tv(t.id,k); if(v==null) nd.push(t); else out.push({t,v}); });
  const asc=low&&!neutral; const rev=LTS.dir==="rev";
  out.sort((a,b)=> (asc!==rev ? a.v-b.v : b.v-a.v) || (a.t.n||"").localeCompare(b.t.n||""));
  out.forEach((r,i)=>{ r.rk=i+1; if(i&&out[i].v===out[i-1].v) r.rk=out[i-1].rk; });
  return {out,nd,low,neutral,asc,rev};
}
function ltsRender(lid){
  const L=ltsLeague(lid)||D.L[0]; lid=L.id;
  subnav("squadre",lid);
  const groups=ltsGroups(L);
  let k=LTS.k; if(!k||!ltsItem(k)||!ltsHas(L,k)){ k=(ltsHas(L,"xg_pm")?"xg_pm":(groups[0]&&groups[0][1][0][0]))||"pts"; }
  LTS.k=k; const it=ltsItem(k)||{k,l:k,f:"d2",g:""};
  const {out,nd,low,neutral,rev}=ltsRows(L,k);
  const head=`<h2>Statistiche squadre <span class="muted">${esc(L.n)} · ${esc(lgSeason(L))}</span></h2>`;
  if(!groups.length){ $("#app").innerHTML=head+`<div class="card muted">Statistiche di squadra n.d. per questa competizione.</div>`; return; }
  const sel=`<select aria-label="Statistica" onchange="ltsSetKey(${lid},this.value)">${groups.map(([g,its])=>`<optgroup label="${esc(g)}">${its.map(x=>`<option value="${x[0]}" ${x[0]===k?"selected":""}>${esc(x[1])}</option>`).join("")}</optgroup>`).join("")}</select>`;
  const o1=neutral?"Valore più alto":"Migliori prima", o2=neutral?"Valore più basso":"Peggiori prima";
  const dselDir=`<select aria-label="Ordine" onchange="ltsSetDir(${lid},this.value)"><option value="" ${!rev?"selected":""}>${o1}</option><option value="rev" ${rev?"selected":""}>${o2}</option></select>`;
  const alt=ltsAlt(L,k);
  let modeCtl="";
  if(alt){ const pmK=ltsIsPm(k)?k:alt, totK=ltsIsPm(k)?alt:k;
    modeCtl=dsel("Valore","layers",ltsIsPm(k)?"A partita":"Totale",`<select aria-label="Valore" onchange="ltsSetAlt(${lid},this.value)"><option value="${totK}" ${!ltsIsPm(k)?"selected":""}>Totale</option><option value="${pmK}" ${ltsIsPm(k)?"selected":""}>A partita</option></select>`); }
  const ctl=`<div class="ltsctl">${dsel("Statistica","bars",it.l,sel,"full")}<div class="ltsrow${modeCtl?" two":" one"}">${dsel("Ordine","sort",rev?o2:o1,dselDir)}${modeCtl}</div></div>`;
  const row=r=>{ const t=r.t; const [pc,nt,pt]=tPct(t.id,k);
    return `<a class="lbr ltsr" href="#/t/${t.id}"><span class="lbk">${r.rk}</span>${crest(t.n,t.col,22,true)}<span class="lbn"><b>${esc(t.n)}</b><small>${t.rk?`${t.rk}° · `:""}${t.pl??0} partite</small></span><span class="lbv">${fmt(r.v,it.f)}</span>${pctCell(pc,nt,pt)}</a>`; };
  const ndRows=nd.map(t=>`<a class="lbr ltsr ndr" href="#/t/${t.id}"><span class="lbk">–</span>${crest(t.n,t.col,22,true)}<span class="lbn"><b>${esc(t.n)}</b><small>valore n.d.</small></span><span class="lbv">${ND}</span><span></span></a>`).join("");
  const dirTxt=neutral?(rev?"dal valore più basso":"dal valore più alto"):(low?(rev?"dal più alto (peggiore)":"dal più basso (migliore)"):(rev?"dal più basso (peggiore)":"dal più alto (migliore)"));
  const foot=`<div class="small ltsf">${out.length+nd.length} squadre della ${esc(L.n)} · <b>${esc(it.l)}</b>${it.g?` (${esc(it.g)})`:""}, ${dirTxt}${it.tip?`. ${esc(it.tip)}`:""}. Percentile tra le squadre della ${esc(L.n)}: 100 = migliore${low&&!neutral?", per questa statistica conta il valore più basso":""}${neutral?", statistica neutra (grigio)":""}. Tocca una squadra per la sua scheda.</div>`;
  $("#app").innerHTML=head+ctl+`<div class="card pad0 ltscard"><div class="ltsh"><span>#</span><span></span><span>Squadra</span><span>Valore</span><span>Pct.</span></div>${out.map(row).join("")}${ndRows}</div>${foot}`;
}
/* aggancio al router senza toccare app.js: _route è cercato per nome a ogni chiamata di route() */
(function(){
  if(typeof _route!=="function"||_route.__lts) return;
  const orig=_route;
  const wrapped=function(){
    const h=location.hash.replace(/^#\/?/,"").split("/");
    if(h[0]==="ts"){
      if(typeof xRoute==="function"&&xRoute(h)) return;
      const lid=+h[1]||(CURL||D.L[0].id);
      if(h[2]){ const kk=decodeURIComponent(h[2]); if(kk!==LTS.k){ LTS.k=kk; LTS.dir=null; } }
      window.scrollTo(0,0); drawer(false);
      return ltsRender(lid);
    }
    return orig.apply(this,arguments);
  };
  wrapped.__lts=1; _route=wrapped;
})();
/* il primo route() parte in fondo ad app.js, prima che questo file venga caricato: se il link diretto è #/ts/…, ripeti il routing */
if(/^#\/?ts(\/|$)/.test(location.hash)) route();
