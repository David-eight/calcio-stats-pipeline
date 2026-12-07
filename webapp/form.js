/* ===== t104u: Trend di forma (giocatore e squadra) + Giocatori simili =====
   Solo dati reali per partita: formazioni FotMob (voto, cambi), eventi (gol, assist), shot map (xG), voti Fantacalcio.it (Serie A). */
const FRS={n:5};
const nz=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9 ]/gi,"").toLowerCase().trim();
const frAb=t=>esc(nz((tName(t)||"").replace(/^(FC|AC|AS|SS|US|SC|RC|CF|1\. ?FC|VfL|VfB|SV|TSG|RB)\s+/i,"")).replace(/[^a-z]/g,"").slice(0,3).toUpperCase());
const frX=(m,cx,H,n)=>`<text x="${cx}" y="${H-17}" font-size="${n>6?8.5:9.5}" fill="#c7d1de" text-anchor="middle">${m.ab}</text><text x="${cx}" y="${H-6}" font-size="${n>6?7.5:8.5}" fill="#8b9ab0" text-anchor="middle">${m.res}</text>`;
function frRows(lid,t){ return (MD.F[lid]||[]).filter(r=>r[7]===1&&(r[3]===t||r[4]===t)).sort((a,b)=>a[2]<b[2]?1:-1); }
let FVIX=null;
function frFanta(id){ if(typeof FA==="undefined"||!FA||!FA.V) return null; if(!FVIX){ FVIX={fm:{},v:{}}; for(const f in FA.PJ) if(FA.PJ[f].fm) FVIX.fm[FA.PJ[f].fm]=+f; FA.V.forEach(r=>{ (FVIX.v[r[1]]=FVIX.v[r[1]]||{})[r[0]]=r; }); }
  const f=FVIX.fm[id]; return f==null?null:(FVIX.v[f]||{}); }
/* partite del giocatore (presenze con la squadra attuale nel suo campionato), dalla più recente */
function frPlayerApps(id,p){ const L=LEAGUE_OF[p.t]; if(!L) return {apps:[],team:0,det:0}; const rows=frRows(L.id,p.t), apps=[]; let det=0; const fv=L.id===55?frFanta(id):null;
  for(const r of rows){ const d=MD.M[r[0]]; if(!d||!d.lu) continue; det++; const side=r[3]===p.t?0:1, lu=d.lu[side]; if(!lu) continue;
    let x=(lu.s||[]).find(q=>String(q[4])===String(id)), st=1, mn=null;
    if(x) mn=x[3]!=null?x[3]:90; else { x=(lu.b||[]).find(q=>String(q[4])===String(id)); st=0; if(!x) continue; if(x[3]!=null) mn=Math.max(1,90-x[3]); else if(x[2]==null) continue; }
    const ev=d.e||[], hm=side===0?1:0, nm=nz(x[1]);
    const red=ev.find(e=>(e[2]==="R"||e[2]==="YR")&&String(e[6])===String(id)); if(red&&mn!=null) mn=Math.max(1,Math.min(mn,st?red[0]:red[0]-(90-mn)));
    const g=ev.filter(e=>(e[2]==="G"||e[2]==="P")&&String(e[6])===String(id)).length, a=ev.filter(e=>e[2]==="G"&&e[3]===hm&&e[5]&&nz(e[5])===nm).length;
    const xg=d.sm?d.sm.filter(s=>s[4]===hm&&nz(s[5])===nm).reduce((s,q)=>s+q[2]/100,0):null;
    const opp=side===0?r[4]:r[3], gf=side===0?r[5]:r[6], ga=side===0?r[6]:r[5], fr=fv&&fv[r[1]];
    apps.push({mid:r[0],utc:r[2],rd:r[1],opp,home:side===0,gf,ga,rt:x[2]!=null?+x[2]:null,min:mn,st,g,a,xg,fv:fr?fr[3]:null,vo:fr?fr[2]:null}); }
  return {apps,team:rows.length,det,L}; }
const avg=a=>{ const v=a.filter(x=>x!=null&&!isNaN(x)); return v.length?v.reduce((s,x)=>s+x,0)/v.length:null; };
function frArrow(d,th){ if(d==null) return `<span class="muted">n.d.</span>`; return d>=th?`<b class="frup">▲</b>`:d<=-th?`<b class="frdn">▼</b>`:`<b class="muted">=</b>`; }
const fN=(v,d=2)=>v==null||isNaN(v)?"n.d.":Number(v).toLocaleString("it-IT",{minimumFractionDigits:d,maximumFractionDigits:d});
/* grafico a barre compatto: una barra per partita, avversario sull'asse x */
function frBars(title,ms,vals,o){ o=o||{}; const n=ms.length, W=300, H=118, l=26, r=6, t=16, b=30, pw=W-l-r, ph=H-t-b, bw=pw/n;
  const lo=o.lo||0, vs=vals.filter(v=>v!=null); let hi=Math.max(o.hi||0,...vs,o.avg||0)*1.12; if(!(hi>lo)) hi=lo+1; const y=v=>t+ph-(Math.max(lo,Math.min(hi,v))-lo)/(hi-lo)*ph;
  let s=`<line x1="${l}" x2="${W-r}" y1="${t+ph}" y2="${t+ph}" stroke="#3a4860"/>`;
  [lo,(lo+hi)/2].forEach(v=>{ s+=`<text x="${l-4}" y="${y(v)+3}" font-size="9" fill="#8b9ab0" text-anchor="end">${fN(v,o.dy==null?1:o.dy)}</text>`; });
  vals.forEach((v,i)=>{ const x=l+i*bw, m=ms[i], cx=x+bw/2;
    if(v==null){ s+=`<text x="${cx}" y="${t+ph-4}" font-size="8.5" fill="#6e7c92" text-anchor="middle">n.d.</text>`; }
    else { const c=o.col?o.col(v,m):"#5aa9ff", yy=y(v); s+=`<rect x="${(x+bw*.17).toFixed(1)}" y="${yy.toFixed(1)}" width="${(bw*.66).toFixed(1)}" height="${Math.max(1,t+ph-yy).toFixed(1)}" rx="2" fill="${c}" data-tip="${esc(`${m.lab} · ${title}: ${fN(v,o.d==null?2:o.d)}`)}"/><text x="${cx}" y="${(yy-3).toFixed(1)}" font-size="${n>6?7.5:9}" fill="#dfe6ef" text-anchor="middle">${fN(v,n>6&&(o.d==null?2:o.d)>1?1:(o.d==null?2:o.d))}</text>`; }
    s+=`${frX(m,cx,H,n)}`; });
  if(o.avg!=null){ const ya=y(o.avg); s+=`<line x1="${l}" x2="${W-r}" y1="${ya}" y2="${ya}" stroke="#f2c46d" stroke-dasharray="4 3" opacity=".8"/>`; }
  return `<div class="frch"><div class="frct"><b>${esc(title)}</b>${o.avg!=null?`<span class="small"><i class="frleg"></i>media stagione ${fN(o.avg,o.ad==null?2:o.ad)}</span>`:""}</div><svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block">${s}</svg></div>`; }
function frSel(kind,id){ const O=[[5,"Ultime 5 partite"],[10,"Ultime 10 partite"]]; return `<div style="margin-bottom:12px">${dsel("Periodo","clock",(O.find(o=>o[0]===FRS.n)||O[0])[1],`<select aria-label="Periodo" onchange="FRS.n=+this.value;frRedraw('${kind}','${id}')">${O.map(([k,l])=>`<option value="${k}" ${k===FRS.n?"selected":""}>${l}</option>`).join("")}</select>`,"full")}</div>`; }
function frRedraw(kind,id){ const el=document.getElementById("fr_"+kind); if(!el) return; el.innerHTML=kind==="p"?frPlayerInner(id,D.P[id]):frTeamInner(+id); }
function frPlayerTab(id,p){ return `<div id="fr_p">${frPlayerInner(id,p)}</div>`; }
function frPlayerInner(id,p){ const R=frPlayerApps(id,p); const sel=frSel("p",id);
  if(!R.L) return sel+`<div class="card small">Trend n.d.: squadra fuori dai campionati coperti.</div>`;
  if(!R.det) return sel+`<div class="card small">Trend n.d.: per la ${esc(R.L.n)} non ci sono dati partita per partita.</div>`;
  const all=R.apps; if(!all.length) return sel+`<div class="card small">Nessuna presenza in ${esc(R.L.n)} con ${esc(tName(p.t))} nelle ${R.det} partite con formazioni disponibili.</div>`;
  const ms=all.slice(0,FRS.n).reverse(), sea=all; const lab=m=>`${m.home?"vs":"@"} ${tName(m.opp)} ${m.gf}-${m.ga}`;
  ms.forEach(m=>{ m.ab=frAb(m.opp); m.res=`${m.home?"C":"T"} ${m.gf}-${m.ga}`; m.lab=`${dIt(m.utc)} ${lab(m)}`; });
  const GK=p.g==="P", isSA=R.L.id===55, rtS=sv(p,"rt")!=null?sv(p,"rt"):avg(sea.map(m=>m.rt));
  const p90=(arr,f)=>{ const mm=arr.reduce((s,m)=>s+(m.min||0),0); return mm?arr.reduce((s,m)=>s+f(m),0)/mm*90:null; };
  const rtN=avg(ms.map(m=>m.rt)), gaN=p90(ms,m=>m.g+m.a), gaS=p90(sea,m=>m.g+m.a), xgOk=ms.every(m=>m.xg!=null), xgN=xgOk?p90(ms,m=>m.xg):null, xgS=p90(sea.filter(m=>m.xg!=null),m=>m.xg);
  const fvN=isSA?avg(ms.map(m=>m.fv)):null, fvS=isSA?avg(sea.map(m=>m.fv)):null, d=rtN!=null&&rtS!=null?rtN-rtS:null;
  const verdict=d==null?"n.d.":d>=0.15?"in crescita":d<=-0.15?"in calo":"stabile";
  const cov=[["voto FotMob",ms.filter(m=>m.rt!=null).length],...(isSA?[["fantavoto",ms.filter(m=>m.fv!=null).length]]:[]),...(GK?[]:[["xG",ms.filter(m=>m.xg!=null).length]])];
  const rc=v=>v>=7.5?"#3f9a68":v>=6.5?"#5b8fd0":v>=6?"#6e7c92":"#b4534f";
  const kp=`<div class="card"><div class="frhd"><span>Forma ${frArrow(d,0.15)} <b>${verdict}</b></span><span class="small">ultime ${ms.length} presenze vs stagione</span></div>
    <div class="frkp"><div><b>${fN(rtN)}</b><span>voto medio (stag. ${fN(rtS)}) ${frArrow(d,0.15)}</span></div>
    ${isSA?`<div><b>${fN(fvN)}</b><span>fantavoto medio (stag. ${fN(fvS)}) ${frArrow(fvN!=null&&fvS!=null?fvN-fvS:null,0.4)}</span></div>`:""}
    ${GK?"":`<div><b>${fN(gaN)}</b><span>G+A /90 (stag. ${fN(gaS)}) ${frArrow(gaN!=null&&gaS!=null?gaN-gaS:null,0.1)}</span></div><div><b>${fN(xgN)}</b><span>xG /90 (stag. ${fN(xgS)}) ${frArrow(xgN!=null&&xgS!=null?xgN-xgS:null,0.08)}</span></div>`}
    <div><b>${fN(avg(ms.map(m=>m.min)),0)}′</b><span>minuti medi · ${ms.filter(m=>m.st).length}/${ms.length} da titolare</span></div></div></div>`;
  const ch=[frBars("Voto FotMob",ms,ms.map(m=>m.rt),{lo:4,hi:9,avg:rtS,col:rc,d:1,dy:0,ad:2}),
    isSA?frBars("Fantavoto",ms,ms.map(m=>m.fv),{lo:0,avg:fvS,col:v=>v>=7?"#3f9a68":v>=6?"#6e7c92":"#b4534f",d:1,dy:0}):"",
    GK?"":frBars("Gol + assist",ms,ms.map(m=>m.g+m.a),{hi:2,col:v=>v>0?"#3f9a68":"#3a4860",d:0,dy:0}),
    GK?"":frBars("xG (shot map)",ms,ms.map(m=>m.xg),{hi:0.6,col:()=>"#5aa9ff",d:2}),
    frBars("Minuti",ms,ms.map(m=>m.min),{hi:90,col:(v,m)=>m.st?"#5b8fd0":"#a0782f",d:0,dy:0})].filter(Boolean);
  return sel+kp+`<div class="grid g2" style="margin-top:12px">${ch.map(c=>`<div class="card">${c}</div>`).join("")}</div>
   <div class="small" style="margin-top:8px">Solo partite di ${esc(R.L.n)} con ${esc(tName(p.t))} (${all.length} presenze su ${R.team} partite giocate dalla squadra; formazioni disponibili per ${R.det}). Copertura nelle ultime ${ms.length}: ${cov.map(([k,v])=>`${k} ${v}/${ms.length}`).join(" · ")}. xA per singola partita non disponibile (n.d.). Minuti stimati da cambi ed espulsioni su 90′ regolamentari; barre arancioni = entrato dalla panchina. Linea tratteggiata = media stagione.</div>`; }
/* ----- squadra ----- */
function frTeamTab(t){ return `<div id="fr_t">${frTeamInner(t.id)}</div>`; }
function frXg(d,side){ const r=d&&d.st&&d.st.find(x=>x[0]==="xG"); if(!r) return null; const v=parseFloat(String(r[1+side]).replace(",",".")); return isNaN(v)?null:v; }
function frTeamInner(tid){ const L=LEAGUE_OF[tid], sel=frSel("t",tid); if(!L) return sel+`<div class="card small">Trend n.d.</div>`;
  const all=frRows(L.id,tid).map(r=>{ const side=r[3]===tid?0:1, gf=side?r[6]:r[5], ga=side?r[5]:r[6], d=MD.M[r[0]];
    return {mid:r[0],utc:r[2],opp:side?r[3]:r[4],home:!side,gf,ga,pts:gf>ga?3:gf===ga?1:0,xf:frXg(d,side),xa:frXg(d,1-side)}; });
  if(!all.length) return sel+`<div class="card small">Nessuna partita giocata.</div>`;
  const ms=all.slice(0,FRS.n).reverse(); ms.forEach(m=>{ m.ab=frAb(m.opp); m.res=`${m.home?"C":"T"} ${m.gf}-${m.ga}`; m.lab=`${dIt(m.utc)} ${m.home?"vs":"@"} ${tName(m.opp)} ${m.gf}-${m.ga}`; });
  const ppN=avg(ms.map(m=>m.pts)), ppS=avg(all.map(m=>m.pts)), xfN=avg(ms.map(m=>m.xf)), xaN=avg(ms.map(m=>m.xa)), xfS=avg(all.map(m=>m.xf)), xaS=avg(all.map(m=>m.xa));
  const d=ppN-ppS, verdict=d>=0.3?"in crescita":d<=-0.3?"in calo":"stabile", xc=ms.filter(m=>m.xf!=null).length;
  const RC={3:"#3f7d5a",1:"#56637a",0:"#8a4b4b"}, RL={3:"V",1:"N",0:"P"};
  const kp=`<div class="card"><div class="frhd"><span>Forma ${frArrow(d,0.3)} <b>${verdict}</b></span><span class="small">ultime ${ms.length} vs stagione</span></div>
    <div class="frkp"><div><b>${fN(ppN)}</b><span>punti a partita (stag. ${fN(ppS)}) ${frArrow(d,0.3)}</span></div><div><b>${fN(xfN)}</b><span>xG fatti (stag. ${fN(xfS)}) ${frArrow(xfN!=null&&xfS!=null?xfN-xfS:null,0.15)}</span></div>
    <div><b>${fN(xaN)}</b><span>xG subiti (stag. ${fN(xaS)}) ${frArrow(xaN!=null&&xaS!=null?xaS-xaN:null,0.15)}</span></div><div><b>${ms.reduce((s,m)=>s+m.gf,0)}-${ms.reduce((s,m)=>s+m.ga,0)}</b><span>gol fatti-subiti</span></div></div>
    <div class="small">Per gli xG subiti la freccia ▲ indica un miglioramento (ne concede meno).</div></div>`;
  const xgCh=(()=>{ const n=ms.length, W=300, H=124, l=26, r=6, t=16, b=30, pw=W-l-r, ph=H-t-b, bw=pw/n, hi=Math.max(1,...ms.map(m=>Math.max(m.xf||0,m.xa||0)))*1.12, y=v=>t+ph-v/hi*ph; let s=`<line x1="${l}" x2="${W-r}" y1="${t+ph}" y2="${t+ph}" stroke="#3a4860"/>`;
    [0,hi/2].forEach(v=>s+=`<text x="${l-4}" y="${y(v)+3}" font-size="9" fill="#8b9ab0" text-anchor="end">${fN(v,1)}</text>`);
    ms.forEach((m,i)=>{ const x=l+i*bw, cx=x+bw/2, w=bw*.33; if(m.xf==null) s+=`<text x="${cx}" y="${t+ph-4}" font-size="8.5" fill="#6e7c92" text-anchor="middle">n.d.</text>`; else [[m.xf,"#5aa9ff",-1,"xG fatti"],[m.xa,"#d0605e",0,"xG subiti"]].forEach(([v,c,k,lb])=>{ const yy=y(v); s+=`<rect x="${(cx+k*w).toFixed(1)}" y="${yy.toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(1,t+ph-yy).toFixed(1)}" rx="2" fill="${c}" data-tip="${esc(m.lab+" · "+lb+" "+fN(v))}"/>`; });
      s+=`${frX(m,cx,H,n)}`; });
    return `<div class="frch"><div class="frct"><b>xG fatti e subiti</b><span class="small"><i class="frleg" style="background:#5aa9ff"></i>fatti <i class="frleg" style="background:#d0605e"></i>subiti</span></div><svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block">${s}</svg></div>`; })();
  const ch=[frBars("Punti",ms,ms.map(m=>m.pts),{hi:3,avg:ppS,col:v=>RC[v],d:0,dy:0}),xgCh,frDiff("Differenza xG (fatti − subiti)",ms,ms.map(m=>m.xf!=null&&m.xa!=null?m.xf-m.xa:null))];
  return sel+kp+`<div class="grid g2" style="margin-top:12px">${ch.map(c=>`<div class="card">${c}</div>`).join("")}</div>
   <div class="small" style="margin-top:8px">Partite di ${esc(L.n)} (${all.length} giocate). xG FotMob disponibili per ${xc}/${ms.length} delle ultime ${ms.length}${all.filter(m=>m.xf!=null).length<all.length?` e ${all.filter(m=>m.xf!=null).length}/${all.length} in stagione (medie stagionali solo su quelle)`:""}. Tocca una barra per i dettagli della partita.</div>`; }
function frDiff(title,ms,vals){ const n=ms.length, W=300, H=124, l=26, r=6, t=14, b=30, pw=W-l-r, ph=H-t-b, bw=pw/n, m0=Math.max(1,...vals.filter(v=>v!=null).map(Math.abs))*1.15, y=v=>t+ph/2-v/m0*ph/2;
  let s=`<line x1="${l}" x2="${W-r}" y1="${y(0)}" y2="${y(0)}" stroke="#3a4860"/>`; [m0*.8,-m0*.8].forEach(v=>s+=`<text x="${l-4}" y="${y(v)+3}" font-size="9" fill="#8b9ab0" text-anchor="end">${v>0?"+":""}${fN(v,1)}</text>`);
  vals.forEach((v,i)=>{ const m=ms[i], cx=l+i*bw+bw/2; if(v==null) s+=`<text x="${cx}" y="${y(0)-4}" font-size="8.5" fill="#6e7c92" text-anchor="middle">n.d.</text>`; else { const a=y(Math.max(0,v)), h=Math.abs(y(v)-y(0)); s+=`<rect x="${(cx-bw*.33).toFixed(1)}" y="${a.toFixed(1)}" width="${(bw*.66).toFixed(1)}" height="${Math.max(1,h).toFixed(1)}" rx="2" fill="${v>=0?"#3f9a68":"#b4534f"}" data-tip="${esc(m.lab+" · "+title+": "+fN(v))}"/>`; }
    s+=`${frX(m,cx,H,n)}`; });
  return `<div class="frch"><div class="frct"><b>${esc(title)}</b></div><svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block">${s}</svg></div>`; }

/* ===== Giocatori simili ===== */
const SIMF={pool:"all",age:0,mv:0};
let SIMP=null;
function simLoad(){ if(window.SIMV) return Promise.resolve(); if(SIMP) return SIMP;
  SIMP=new Promise((res,rej)=>{ const add=(src,fb)=>{ const s=document.createElement("script"); s.src=src; s.onload=()=>window.SIMV?res():fb?add(fb):rej(); s.onerror=()=>fb?add(fb):rej(); document.head.appendChild(s); };
    add("data/sim.js","https://david-eight.github.io/calcio-stats-data/data/sim.js"); }); SIMP.catch(()=>{ SIMP=null; }); return SIMP; }
function simTab(id,p){ setTimeout(()=>{ if(document.querySelector(".tpane.on #simbox")) simKick(); },0); return `<div id="simbox" data-id="${esc(id)}"><div class="card small">Caricamento dei vettori di stile…</div></div>`; }
function simKick(){ const el=document.getElementById("simbox"); if(!el) return; if(window.SIMV){ el.innerHTML=simHTML(el.dataset.id); return; }
  simLoad().then(simKick,()=>{ el.innerHTML=`<div class="card small">Dati «Giocatori simili» non disponibili (file non caricato). Riprova più tardi.</div>`; }); }
const SIM_LAB={npxg90:"npxG/90",sh90:"tiri/90",npxgsh:"npxG per tiro",xa90:"xA/90",kp90:"occasioni create/90",dr90:"dribbling/90",tob90:"tocchi in area/90",pas90:"passaggi/90",pasp:"precisione passaggi",du90:"duelli/90",aep:"duelli aerei %",padj90:"contrasti+intercetti (PAdj)",lbr90:"passaggi filtranti/90",lb90:"lanci riusciti/90",cr90:"cross/90",rec90:"recuperi/90 (PAdj)",dup:"duelli vinti %",clr90:"respinte/90 (PAdj)",blk90:"tiri bloccati/90 (PAdj)",svp:"parate %",xgaimp:"gol evitati",sv90:"parate/90",gc90:"gol subiti/90",swp90:"uscite/90",hc90:"prese alte/90",lbp:"precisione lanci"};
function simHTML(id){ const S=window.SIMV, me=S.P[id], p=D.P[id];
  if(!me) return `<div class="card small">Giocatori simili n.d.: servono almeno ${S.minR}′ in campionato (coppe UEFA escluse) e un ruolo di movimento o portiere con statistiche avanzate.</div>`;
  const [g,lid]=me, ks=S.roles[g], q=me[8], dims=ks.map((k,j)=>q[j]>=0?j:-1).filter(j=>j>=0);
  const top5=new Set([55,47,87,54,53]); const pools=[["all",`Tutte le leghe (${Object.keys(S.L).length})`],["top5","Solo Top 5"],["same",`Solo ${S.L[lid]||"stessa lega"}`]];
  const AG=[[0,"Qualsiasi"],[21,"≤ 21 anni"],[23,"≤ 23 anni"],[25,"≤ 25 anni"],[28,"≤ 28 anni"],[31,"≤ 31 anni"]], MV=[[0,"Qualsiasi"],[2,"≤ 2 mln €"],[5,"≤ 5 mln €"],[10,"≤ 10 mln €"],[20,"≤ 20 mln €"],[40,"≤ 40 mln €"]];
  const sel=(cap,ic,O,k,full)=>dsel(cap,ic,(O.find(o=>String(o[0])===String(SIMF[k]))||O[0])[1],`<select aria-label="${cap}" onchange="SIMF.${k}=${k==="pool"?"this.value":"+this.value"};simKick()">${O.map(([v,l])=>`<option value="${v}" ${String(v)===String(SIMF[k])?"selected":""}>${esc(l)}</option>`).join("")}</select>`,full?"full":"");
  let nAge=0,nMv=0; const res=[];
  for(const cid in S.P){ if(cid===String(id)) continue; const c=S.P[cid]; if(c[0]!==g) continue;
    if(SIMF.pool==="top5"&&!top5.has(c[1])) continue; if(SIMF.pool==="same"&&c[1]!==lid) continue;
    if(SIMF.age){ if(c[5]==null){ nAge++; continue; } if(c[5]>SIMF.age) continue; }
    if(SIMF.mv){ if(c[6]==null){ nMv++; continue; } if(c[6]>SIMF.mv) continue; }
    let s=0,n=0; const dd=[]; for(const j of dims){ const b=c[8][j]; if(b<0) continue; const e=q[j]-b; s+=e*e; n++; dd.push([Math.abs(e),j]); }
    if(n<Math.max(4,Math.ceil(dims.length*0.7))) continue; res.push([100-Math.sqrt(s/n),cid,c,dd]); }
  res.sort((a,b)=>b[0]-a[0]); const top=res.slice(0,10);
  const rows=top.map(([sm,cid,c,dd])=>{ const close=dd.sort((a,b)=>a[0]-b[0]).slice(0,2).map(([,j])=>SIM_LAB[ks[j]]||ks[j]);
    return `<div class="simr"><a class="siml" href="#/p/${cid}"><div class="simn"><b>${esc(c[2])}</b><span class="simp" style="--w:${Math.max(0,Math.min(100,sm)).toFixed(0)}%">${fN(sm,0)}%</span></div>
     <div class="small simm">${esc(c[3])} · ${esc(S.L[c[1]]||"")} · ${c[5]!=null?c[5]+" anni":"età n.d."} · ${c[6]!=null?fN(c[6],c[6]<10?1:0)+" mln €":"valore n.d."}</div><div class="small muted simm">più vicino in: ${esc(close.join(", "))}</div></a>
     <a class="chip simc" href="#/c/${id}/${cid}" title="Confronta">Confronta</a></div>`; }).join("");
  const ex=[SIMF.age&&nAge?`${nAge} senza età`:"",SIMF.mv&&nMv?`${nMv} senza valore di mercato`:""].filter(Boolean).join(" e ");
  return `<div style="margin-bottom:8px">${sel("Bacino","trophy",pools,"pool",1)}</div><div class="dgrid2">${sel("Età massima","user",AG,"age")}${sel("Valore massimo","ticket",MV,"mv")}</div>
   <div class="card"><h3>10 più simili a ${esc(p?p.n:me[2])} <span class="muted">${esc(GRP[g]||"")} · ${res.length} candidati</span></h3>${rows||emptyBox("filter","Nessun giocatore","Nessun giocatore con questi filtri: prova ad allargarli.")}
   ${ex?`<div class="small" style="margin-top:6px">Esclusi ${ex}.</div>`:""}</div>
   <div class="small" style="margin-top:8px">Metodo: percentili per ruolo su tutte le leghe nazionali (≥ ${S.minR}′, coppe UEFA escluse) di ${ks.length} statistiche per 90′ (azioni difensive aggiustate per il possesso); somiglianza = 100 − scarto quadratico medio tra i percentili. Dati del ${esc(fDate(S.agg))}.</div>`; }

/* il caricamento dei vettori parte solo quando si apre la sezione */
(function(){ const g=window.segGo; window.segGo=function(k,id,ns){ g(k,id,ns); if(k==="player"&&id==="sim") simKick(); }; })();
