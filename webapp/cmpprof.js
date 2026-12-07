"use strict";
/* ===== Cerca migliori › Confronta profili: 2–4 giocatori di qualsiasi campionato contro un pool definito con i filtri di Cerca migliori =====
   Percentili calcolati sul pool scelto (non sul campionato del giocatore). Opzione «Correggi per forza campionato» (predefinito: spento). */
const CPC=["#5aa9ff","#f2c46d","#5fd4c6","#e07a9f"];
Object.assign(BS,{view:"rank",cp:[],cpAdj:false,cpRole:"",cpX:"",cpY:""});
/* --- correzione per forza campionato (indice 100 = media Top 5) ---
   Statistiche offensive e creative (per 90′): valore × e^(−k), con k = coefficiente di traduzione della lega per quella statistica
   (stimato dai giocatori trasferiti e dalle partite UEFA, già usato da «Proietta in»). Il fattore è limitato nella direzione dell'indice:
   lega più debole (indice < 100) → mai aumentato, lega più forte → mai ridotto. Azioni difensive, percentuali e portieri: invariati. */
const CP_ATT=new Set(["npxg90","xa90","g90","a90","sh90","sot90","kp90","bcc90","tob90","dr90","cr90","lbr90","pas90"]);
function cpLid(p){ const L=LEAGUE_OF[p.t]; return L?L.id:null; }
function cpF1(lid,kk){ const c=(XI.coef||{})[lid]; if(!c) return null; const k=pjK(lid,kk); if(k==null) return null; let f=Math.exp(-k);
  if(c.idx<100) f=Math.min(1,f); else if(c.idx>100) f=Math.max(1,f); return f; }
function cpFactor(p,k){ if(!BS.cpAdj||p.g==="P") return 1; const lid=cpLid(p); if(!lid||UEFA_IDS.has(lid)) return null;
  const kk=typeof pjKey==="function"?pjKey(k):null; if(!kk) return 1;
  if(Array.isArray(kk)){ if(!kk.every(x=>CP_ATT.has(x))) return 1; const a=kk.map(x=>cpF1(lid,x)); return a.some(x=>x==null)?null:(a[0]+a[1])/2; }
  if(typeof kk!=="string"||!CP_ATT.has(kk)) return 1; return cpF1(lid,kk); }
function cpVal(p,k){ const v=sv(p,k); if(v==null) return null; if(!BS.cpAdj) return v; const f=cpFactor(p,k); return f==null?null:Math.round(v*f*1000)/1000; }
function cpPct(arr,v,low,inPool){ if(v==null||arr.length<5) return null; let b=0,e=0; for(const a of arr){ if(a===v) e++; else if(low?a>v:a<v) b++; }
  if(inPool) return arr.length<2?null:Math.round((b+0.5*(e-1))/(arr.length-1)*100); return Math.round((b+0.5*e)/arr.length*100); }
function cpSet(k,v){ BS[k]=v; viewBest(); }
function cpAdd(id){ if(!D.P[id]||BS.cp.includes(id)||BS.cp.length>=4) return; BS.cp.push(id); viewBest(); }
function cpDel(i){ BS.cp.splice(i,1); viewBest(); }
function cpSearch(q){ const box=document.getElementById("cppr"); if(!box) return; q=norm(q.trim()); if(q.length<2){ box.innerHTML=""; return; }
  const r=Object.entries(D.P).filter(([id,p])=>p.v&&+id<1e8&&!BS.cp.includes(id)&&norm(p.n).includes(q)).sort((a,b)=>(sv(b[1],"min")||0)-(sv(a[1],"min")||0)).slice(0,12);
  box.innerHTML=r.map(([id,p])=>`<button type="button" class="cpres" onclick="cpAdd('${id}')"><b class="ell">${esc(p.n)}</b><span class="small ell">${esc((TEAMS[p.t]||{}).sn||"")} · ${esc(lgName(cpLid(p)))} · ${esc(GRP[p.g]||"")} · ${fmt(sv(p,"min"),"i")}′</span></button>`).join("")||`<div class="small" style="padding:6px">Nessun giocatore nei campionati caricati: aggiungi un campionato qui sotto.</div>`; }
function cpLoadL(id){ id=+id; if(!id) return; if(TOP5IDS.has(id)||XL[id]) return viewBest(); xLoading(id); loadPack(id).then(()=>{ setScope(SCOPE); viewBest(); },()=>xFail(id)); }
function cpModeSel(){ return dsel("Modalità","layers",BS.view==="cmp"?"Confronta profili":"Classifica",`<select aria-label="Modalità di Cerca migliori" onchange="cpSet('view',this.value)"><option value="rank" data-ic="list" data-desc="Classifica pesata su più statistiche" ${BS.view!=="cmp"?"selected":""}>Classifica</option><option value="cmp" data-ic="users" data-desc="2–4 giocatori contro un pool a scelta" ${BS.view==="cmp"?"selected":""}>Confronta profili</option></select>`,"full"); }
function viewBestCmp(){
  const C=cat(), CM={}; C.forEach(c=>CM[c.k]=c);
  const m0=BS.mode; BS.mode="filtri"; const pool=bsPool(); BS.mode=m0;
  const poolIds=new Set(pool.map(([id])=>id)); const prof=BS.cp.filter(id=>D.P[id]).map((id,i)=>({id,p:D.P[id],c:CPC[i],in:poolIds.has(id)}));
  const role=BS.cpRole||(BS.roles.size===1?[...BS.roles][0]:prof[0]?prof[0].p.g:"C");
  const keys=((D.meta.radarK||{})[role]||[]).filter(k=>CM[k]);
  const statOpts=sel=>[...new Set(C.map(c=>c.g))].map(g=>`<optgroup label="${esc(g)}">${C.filter(c=>c.g===g).map(c=>`<option value="${c.k}" ${c.k===sel?"selected":""}>${esc(c.l)}</option>`).join("")}</optgroup>`).join("");
  /* percentili */
  const arr={}; keys.forEach(k=>{ arr[k]=pool.map(([id,p])=>cpVal(p,k)).filter(x=>x!=null); });
  const P=prof.map(r=>({...r,v:keys.map(k=>cpVal(r.p,k)),pc:keys.map(k=>cpPct(arr[k],cpVal(r.p,k),bsLow(k),r.in))}));
  const short=n=>typeof scShort==="function"?scShort(n):n;
  /* profili */
  const notL=XI.leagues.filter(l=>!XL[l.id]&&!UEFA_IDS.has(l.id));
  const profCard=`<div class="card"><h3>Profili <span class="muted">${prof.length}/4</span></h3>
   ${prof.map((r,i)=>`<div class="cprow"><i class="cpdot" style="background:${r.c}"></i><a class="cpn" href="#/p/${r.id}"><b class="ell">${esc(r.p.n)}</b><span class="small ell">${esc((TEAMS[r.p.t]||{}).sn||"")} · ${esc(lgName(cpLid(r.p)))} · ${esc(GRP[r.p.g]||"")} · ${fmt(sv(r.p,"min"),"i")}′${r.in?"":` · <span class="cpout">fuori dal pool</span>`}</span></a><button type="button" class="fx" aria-label="Togli ${esc(r.p.n)}" onclick="cpDel(${i})">✕</button></div>`).join("")||`<div class="small">Scegli da 2 a 4 giocatori, anche di campionati diversi.</div>`}
   ${prof.length<4?`<input class="bsin" style="margin-top:8px" placeholder="Cerca e aggiungi un giocatore…" oninput="cpSearch(this.value)" autocomplete="off" aria-label="Cerca un giocatore da confrontare"><div id="cppr" class="cplist"></div>
   ${notL.length?`<div class="ctl" style="margin-top:8px">${dsel("Cerca anche in","trophy","Aggiungi un campionato alla ricerca…",`<select aria-label="Aggiungi un campionato alla ricerca" onchange="cpLoadL(this.value)"><option value="">Aggiungi un campionato alla ricerca…</option>${notL.map(l=>`<option value="${l.id}" data-ic="trophy">${esc(l.n)}</option>`).join("")}</select>`,"full")}</div>`:""}`:""}</div>`;
  /* pool */
  const nf=BS.filters.length;
  const poolCard=`<div class="card" style="margin-top:12px"><h3>Pool di riferimento <span class="cppool">${pool.length} giocatori</span></h3>
   <div class="bsms">${bsLeagueSel()}${bsRoleSel()}</div>${bsRangeUI()}
   <div class="rgrow"><div class="rgl"><b>Minuti minimi</b></div><div class="rgi"><input type="number" min="0" step="90" inputmode="numeric" aria-label="Minuti minimi" value="${BS.min}" onchange="bsSet('min',+this.value||0)"></div></div>
   <div class="small" style="margin:8px 0 4px">Soglie statistiche (max 3)</div>
   ${BS.filters.map((f,i)=>`<div class="cpf">${dsel("Statistica","filter",(CM[f.k]||{}).l||f.k,`<select aria-label="Statistica della soglia" onchange="bsF(${i},'k',this.value)">${statOpts(f.k)}</select>`)}<div class="cpfr"><select class="cpop" aria-label="Condizione" onchange="bsF(${i},'op',this.value)"><option value=">=" ${f.op===">="?"selected":""}>almeno</option><option value="<=" ${f.op==="<="?"selected":""}>al massimo</option></select><input value="${esc(f.v)}" inputmode="decimal" placeholder="valore" aria-label="Valore della soglia" onchange="bsF(${i},'v',this.value)"><button type="button" class="fx" aria-label="Togli soglia" onclick="bsDelF(${i})">✕</button></div></div>`).join("")}
   ${nf<3?`<button type="button" class="chip" onclick="BS.filters.push({k:'${keys[0]||"npxg90"}',op:'>=',v:''});viewBest()">+ Soglia</button>`:""}
   <div class="small muted" style="margin-top:8px">Soglie sui valori originali del pool. ${BS.roles.size!==1?"Consiglio: scegli un solo ruolo, così i percentili confrontano pari ruolo.":""}</div></div>`;
  /* correzione */
  const adjNote=BS.cpAdj?`<div class="small cpadj">${prof.map(r=>{ const lid=cpLid(r.p), c=(XI.coef||{})[lid]; const f1=k=>{ const f=cpFactor(r.p,k); return f==null?"n.d.":"×"+f.toLocaleString("it-IT",{minimumFractionDigits:2,maximumFractionDigits:2}); };
     return `<span><i class="cpdot" style="background:${r.c}"></i><b>${esc(short(r.p.n))}</b>: ${esc(lgName(lid))} ${c?`indice ${c.idx.toLocaleString("it-IT")}`:"indice n.d."}${r.p.g==="P"?" · portiere: invariato":` · npxG ${f1("npxg90")} · xA ${f1("xa90")} · dribbling ${f1("dr90")}`}</span>`; }).join("")}
     <span class="muted">Offensive e creative: × e<sup>−k</sup> (coefficiente per statistica della lega, mai oltre la direzione dell'indice: lega più debole → mai aumentate). Difensive (contrasti, intercetti, recuperi, respinte, duelli), percentuali e portieri: invariate, perché il volume difensivo dipende soprattutto dal possesso e i coefficienti stimati sono vicini a zero e rumorosi. Applicata anche a tutto il pool.</span></div>`:"";
  const adjCard=`<div class="card" style="margin-top:12px"><label class="cptog"><span><b>Correggi per forza campionato</b><small class="muted">Indice forza: Top 5 = 100</small></span><input type="checkbox" role="switch" ${BS.cpAdj?"checked":""} onchange="cpSet('cpAdj',this.checked)" aria-label="Correggi per forza campionato"><i aria-hidden="true"></i></label>${adjNote}</div>`;
  let out="";
  if(prof.length<2) out=`<div class="card" style="margin-top:12px"><div class="small">Aggiungi almeno 2 profili per vedere percentili, grafico e tabella.</div></div>`;
  else if(pool.length<5) out=`<div class="card" style="margin-top:12px"><div class="small">Pool troppo piccolo (${pool.length}): servono almeno 5 giocatori. Allarga i filtri.</div></div>`;
  else {
    const rsel=dsel("Statistiche chiave del ruolo","users",GRP[role],`<select aria-label="Statistiche chiave del ruolo" onchange="cpSet('cpRole',this.value)">${Object.entries(GRP).map(([g,l])=>`<option value="${g}" data-ic="users" ${g===role?"selected":""}>${esc(l)}</option>`).join("")}</select>`,"full");
    const leg=`<div class="legend">${P.map(r=>`<span><i style="background:${r.c}"></i>${esc(short(r.p.n))}${r.in?"":" *"}</span>`).join("")}</div>`;
    const bars=keys.map((k,j)=>`<div class="cpstat"><div class="cpsl">${esc(CM[k].l)}${bsLow(k)?' <span class="muted small">(più basso è meglio)</span>':""}</div>${P.map(r=>{ const pc=r.pc[j]; return `<div class="cpbar"><span class="cpbn ell" style="color:${r.c}">${esc(short(r.p.n))}${r.in?"":" *"}</span><span class="cpbt"><i style="width:${pc==null?0:Math.max(2,pc)}%;background:${r.c}"></i></span><b>${pc==null?"n.d.":pc}</b></div>`; }).join("")}</div>`).join("");
    const out1=P.some(r=>!r.in)?`<div class="small" style="margin-top:6px"><b>*</b> fuori dal pool (non passa i filtri): percentile calcolato confrontando il suo valore con tutti i ${pool.length} giocatori del pool.</div>`:"";
    const pctCard=`<div class="card" style="margin-top:12px"><h3>Percentili nel pool</h3><div class="ctl">${rsel}</div>${leg}${bars}${out1}<div class="small muted" style="margin-top:6px">0 = peggiore del pool, 100 = migliore${BS.cpAdj?" · valori corretti per forza campionato":""}. n.d. = dato mancante.</div></div>`;
    /* scatter */
    const X=CM[BS.cpX]?BS.cpX:keys[0], Y=CM[BS.cpY]?BS.cpY:(keys[1]||keys[0]);
    const pts=pool.filter(([id])=>!BS.cp.includes(id)).map(([id,p])=>{ const x=cpVal(p,X), y=cpVal(p,Y); return x==null||y==null?null:{x,y,c:"#8b9ab0",o:.35,l:"",h:`#/p/${id}`,tip:`${p.n} (${(TEAMS[p.t]||{}).sn||""} · ${lgName(cpLid(p))}) · ${CM[X].l}: ${fmtT(x)} · ${CM[Y].l}: ${fmtT(y)}`}; }).filter(Boolean);
    P.forEach(r=>{ const x=cpVal(r.p,X), y=cpVal(r.p,Y); if(x!=null&&y!=null) pts.push({x,y,c:r.c,o:1,hl:1,l:short(r.p.n),h:`#/p/${r.id}`,tip:`${r.p.n} · ${CM[X].l}: ${fmtT(x)} · ${CM[Y].l}: ${fmtT(y)}`}); });
    const NAR=window.innerWidth<640;
    const spec={pts,xl:CM[X].l,yl:CM[Y].l,r:NAR?4.5:5,med:1,diag:false,title:`${CM[Y].l} vs ${CM[X].l} · pool ${pool.length}`,legend:"",maxLab:6,w:NAR?440:620,h:NAR?380:430};
    const scCard=`<div class="card" style="margin-top:12px"><h3>Dispersione</h3><div class="cpxy">${dsel("Asse X","chart",CM[X].l,`<select aria-label="Statistica asse X" onchange="cpSet('cpX',this.value)">${statOpts(X)}</select>`)}${dsel("Asse Y","chart",CM[Y].l,`<select aria-label="Statistica asse Y" onchange="cpSet('cpY',this.value)">${statOpts(Y)}</select>`)}</div>${pts.length>=5?scInline(spec):'<div class="small">Dati insufficienti per queste due statistiche.</div>'}<div class="legend">${P.map(r=>`<span><i style="background:${r.c}"></i>${esc(short(r.p.n))}</span>`).join("")}<span><i style="background:#8b9ab0;opacity:.5"></i>pool (${pts.filter(q=>!q.hl).length})</span></div><div class="small muted">Linee tratteggiate = mediana del pool · tocca il grafico per lo schermo intero.</div></div>`;
    /* tabella valori */
    const tab=`<div class="card" style="margin-top:12px"><h3>Valori${BS.cpAdj?' <span class="muted">corretti</span>':""}</h3><table class="cptab"><thead><tr><th>Statistica</th>${P.map(r=>`<th style="color:${r.c}"><span class="ell">${esc(short(r.p.n))}</span></th>`).join("")}</tr></thead><tbody>
     <tr><td>Minuti</td>${P.map(r=>`<td>${fmt(sv(r.p,"min"),"i")}</td>`).join("")}</tr>
     ${keys.map(k=>{ const vs=P.map(r=>cpVal(r.p,k)); const ok=vs.filter(x=>x!=null); const best=ok.length?(bsLow(k)?Math.min(...ok):Math.max(...ok)):null; return `<tr><td class="ell">${esc(CM[k].l)}</td>${vs.map(v=>`<td${v!=null&&v===best&&ok.length>1?' class="cpbest"':""}>${fmt(v,CM[k].f)}</td>`).join("")}</tr>`; }).join("")}
     <tr><td>Mediana pool</td><td colspan="${P.length}" class="muted cpmed ell">${keys.slice(0,3).map(k=>{ const a=arr[k].slice().sort((x,y)=>x-y); return a.length?esc(CM[k].l.split("/")[0])+" "+fmt(a[Math.floor(a.length/2)],CM[k].f):""; }).join(" · ")}</td></tr></tbody></table><div class="small muted" style="margin-top:6px">In evidenza il valore migliore tra i profili.</div></div>`;
    out=pctCard+scCard+tab; }
  $("#app").innerHTML=`<h2>Cerca migliori <span class="muted">confronta profili</span></h2><div class="ctl cpmode">${cpModeSel()}</div>${profCard}${poolCard}${adjCard}${out}`;
}
