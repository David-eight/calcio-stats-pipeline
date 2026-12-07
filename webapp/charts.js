"use strict";
/* ===== Grafici dentro le schede (solo preset) =====
   Unico controllo: «Confronta con». Il giocatore/la squadra della scheda è evidenziato, gli altri attenuati;
   etichette solo per lui e per ~5 casi estremi; linee tratteggiate = mediana del gruppo. */
const CHS={cmp:"ruolo"}, TCHS={cmp:"lega"};
const ACC="#5aa9ff";
const W90=["war90","WAR/90 (punti sopra il rimpiazzo)","min","Minuti giocati",0,"Contributo stimato per 90′ rispetto al minutaggio (stima nostra)"];
/* [y, titolo Y, x, titolo X, diagonale, nota] */
const PCH={
 A:[["npg90","Gol su azione /90","npxg90","npxG /90",1,"Sopra la diagonale segna più di quanto dicono gli npxG"],
    ["npxgsh","npxG per tiro","sh90","Tiri /90",0,"Volume di tiro vs qualità media dell'occasione"],
    ["kp90","Passaggi chiave /90","xa90","xA /90",0,"Creazione: occasioni create e loro valore atteso"],
    ["drp","Dribbling riusciti %","dr90","Dribbling riusciti /90",0,"Quanti dribbling riesce e con che percentuale"],W90],
 C:[["pasp","Precisione passaggi %","lbr90","Passaggi che rompono le linee /90",0,"Progressione vs sicurezza nel passaggio"],
    ["lbp","Precisione lanci lunghi %","lb90","Lanci lunghi riusciti /90",0,"Gioco lungo: volume e precisione"],
    ["kp90","Passaggi chiave /90","xa90","xA /90",0,"Creazione: occasioni create e loro valore atteso"],
    ["rec90","Recuperi /90","padj90","Contrasti + intercetti /90 (PAdj)",0,"Lavoro difensivo corretto per il possesso vs palloni recuperati"],W90],
 D:[["int90","Intercetti /90","tk90","Contrasti /90",0,"Difesa attiva: contrasti vs letture"],
    ["aep","Duelli aerei vinti %","ae90","Duelli aerei vinti /90",0,"Gioco aereo: volume e percentuale"],
    ["pasp","Precisione passaggi %","pas90","Passaggi riusciti /90",0,"Costruzione: volume e precisione"],
    ["rec90","Recuperi /90","padj90","Contrasti + intercetti /90 (PAdj)",0,"Lavoro difensivo corretto per il possesso"],W90],
 P:[["gp90","Gol evitati /90","svp","Parate %",0,"Gol evitati = xGOT subiti − gol subiti (FotMob)"],
    ["lbp","Precisione lanci lunghi %","pas90","Passaggi riusciti /90",0,"Partecipazione alla costruzione"],W90]};
const TCH=[["xga_pm","xG subiti a partita","xg_pm","xG fatti a partita",0,"In basso a destra le squadre che creano di più e concedono di meno",1],
  ["ppda","PPDA (più basso = pressing più alto)","poss_pm","Possesso medio %",0,"Stile: palla e pressing",1],
  ["sh_a_pm","Tiri concessi a partita","sh_pm","Tiri a partita",0,"Dominio territoriale",1],
  ["sp_xg_pm_a","xG da palla inattiva subiti a partita","sp_xg_pm","xG da palla inattiva a partita",0,"Calci piazzati: pericolosità vs protezione",1],
  ["pts","Punti","xpts","xPts (punti attesi)",1,"Sopra la diagonale più punti di quanto dicono gli xG",0],
  ["cor_a_pm","Calci d'angolo concessi a partita","cor_pm","Calci d'angolo a partita",0,"Pressione offensiva vs subita da corner",1]];
function chPool(id,p){ const L=LEAGUE_OF[p.t]; const mr=CHS.cmp==="mantra"?((typeof faOf==="function"&&faOf(p)&&fMantra(faOf(p)))||[])[0]:null;
  let Ls=CHS.cmp==="top5"?(TOPL||[]):[L]; const minM=CHS.cmp==="top5"?D.meta.minR:minR(L); const out=[];
  Ls.forEach(LL=>LL.t.forEach(t=>t.p.forEach(q=>{ const P=D.P[q]; if(!P||!P.v||q===id) return; if((sv(P,"min")||0)<minM) return;
    if(CHS.cmp==="lega"){ if((P.g==="P")!==(p.g==="P")) return; } else if(P.g!==p.g) return;
    if(mr){ const f=faOf(P); if(!f||!fMantra(f).includes(mr)) return; }
    out.push([q,P,LL]); })));
  return {pool:out,minM,mr,L}; }
function chDesc(p,minM,mr,L){ const g=(GRP[p.g]||"").toLowerCase(); return CHS.cmp==="top5"?`${g} dei Top 5 con almeno ${minM}′`:CHS.cmp==="lega"?`${p.g==="P"?"portieri":"giocatori di movimento"} della ${L.n} con almeno ${minM}′`:CHS.cmp==="mantra"?`ruolo Mantra ${MR[mr]||mr} in Serie A, almeno ${minM}′`:`${g} della ${L.n} con almeno ${minM}′`; }
function chSet(k,v,id,isT){ (isT?TCHS:CHS)[k]=v; if(isT) viewTeam(+id,"gr"); else viewPlayer(id,"map"); }
function chSpec(pts,yk,yl,xk,xl,diag,title,legend){ const NAR=window.innerWidth<640;
  // etichette: il soggetto + i ~5 punti più estremi (distanza normalizzata dalla mediana)
  const xs=pts.map(q=>q.x), ys=pts.map(q=>q.y), mx=scMed(xs), my=scMed(ys), rx=(Math.max(...xs)-Math.min(...xs))||1, ry=(Math.max(...ys)-Math.min(...ys))||1;
  pts.forEach(q=>{ q.pri=q.hl?1e9:((q.x-mx)/rx)**2+((q.y-my)/ry)**2; });
  const top=new Set(pts.filter(q=>!q.hl).sort((a,b)=>b.pri-a.pri).slice(0,5)); pts.forEach(q=>{ if(!q.hl&&!top.has(q)) q.l=""; });
  return {pts,xl,yl,r:NAR?4.5:5,med:1,diag:!!diag,title,legend,maxLab:6,w:NAR?440:620,h:NAR?380:430}; }
function playerCharts(id,p){ if(!p.v) return ""; const L=LEAGUE_OF[p.t]; if(!L) return "";
  const {pool,minM,mr}=chPool(id,p); const isSA=L.id===55&&typeof FA!=="undefined"&&FA&&faOf(p)&&fMantra(faOf(p)).length;
  const o=(v,l)=>`<option value="${v}" ${CHS.cmp===v?"selected":""}>${l}</option>`;
  const opts=[["ruolo","Pari ruolo · "+L.n],["lega","Stessa lega · tutti i ruoli"],["top5","Top 5 · pari ruolo"]].concat(isSA?[["mantra","Serie A · stesso ruolo Mantra"]]:[]);
  const sel=`<div class="card chctl">${dsel("Confronta con","users",(opts.find(x=>x[0]===CHS.cmp)||opts[0])[1],`<select aria-label="Confronta con" onchange="chSet('cmp',this.value,'${id}')">${opts.map(([v,l])=>o(v,esc(l))).join("")}</select>`,"full")}
   <div class="small" style="margin-top:8px">Confronto con ${esc(chDesc(p,minM,mr,L))}${CHS.cmp==="top5"&&!TOP5IDS.has(L.id)?" · valori reali, non proiettati":""}. <b style="color:${ACC}">●</b> ${esc(p.n)} · linee tratteggiate = mediana · tocca un punto per aprire la scheda, il grafico per lo schermo intero.</div></div>`;
  const pre=PCH[p.g]||PCH.C; const mn=sv(p,"min")||0;
  const charts=pre.map(([yk,yl,xk,xl,diag,note])=>{ const vx=sv(p,xk), vy=sv(p,yk);
    const pts=pool.map(([q,P,LL])=>{ const x=sv(P,xk), y=sv(P,yk); if(x==null||y==null) return null;
      return {x,y,c:"#8b9ab0",o:.38,l:scShort(P.n),h:`#/p/${q}`,tip:`${P.n} (${(TEAMS[P.t]||{}).sn||""}${CHS.cmp==="top5"?" · "+LL.n:""}) · ${xl}: ${fmtT(x)} · ${yl}: ${fmtT(y)} · ${fmt(sv(P,"min"),"i")}′`}; }).filter(Boolean);
    if(vx==null||vy==null) return `<div class="card"><h3>${esc(yl)} <span class="muted">vs ${esc(xl)}</span></h3><div class="small">n.d. per ${esc(p.n)} (dato mancante).</div></div>`;
    if(pts.length<5) return `<div class="card"><h3>${esc(yl)} <span class="muted">vs ${esc(xl)}</span></h3><div class="small">Campione troppo piccolo per il confronto.</div></div>`;
    pts.push({x:vx,y:vy,c:ACC,o:1,hl:1,l:scShort(p.n),h:`#/p/${id}`,tip:`${p.n} · ${xl}: ${fmtT(vx)} · ${yl}: ${fmtT(vy)} · ${fmt(mn,"i")}′`});
    const leg=`<span><i style="background:${ACC}"></i>${esc(p.n)}</span><span><i style="background:#8b9ab0;opacity:.5"></i>${pts.length-1} confronti</span>`;
    return `<div class="card chc"><h3>${esc(yl)} <span class="muted">vs ${esc(xl)}</span></h3>${scInline(chSpec(pts,yk,yl,xk,xl,diag,`${p.n} · ${yl} vs ${xl}`,leg))}<div class="legend">${leg}</div><div class="small">${esc(note)}${mn<minM?` · ${esc(p.n)} ha meno di ${minM}′: valori poco stabili`:""}</div></div>`; }).join("");
  return sel+`<div class="grid g2">${charts}</div>`; }
function teamCharts(t){ const L=LEAGUE_OF[t.id]; if(!L||!D.TS||!D.TS[t.id]) return "";
  const Ls=TCHS.cmp==="top5"?(TOPL||[]):[L]; const pool=[]; Ls.forEach(LL=>LL.t.forEach(x=>{ if(x.id!==t.id) pool.push([x,LL]); }));
  const o=(v,l)=>`<option value="${v}" ${TCHS.cmp===v?"selected":""}>${l}</option>`;
  const opts=[["lega","Stessa lega · "+L.n],["top5","Top 5 · tutte le squadre"]];
  const sel=`<div class="card chctl">${dsel("Confronta con","users",(opts.find(x=>x[0]===TCHS.cmp)||opts[0])[1],`<select aria-label="Confronta con" onchange="chSet('cmp',this.value,${t.id},1)">${opts.map(([v,l])=>o(v,esc(l))).join("")}</select>`,"full")}
   <div class="small" style="margin-top:8px"><b style="color:${ACC}">●</b> ${esc(t.n)} · linee tratteggiate = mediana · valori a partita (90′) · tocca un punto per la scheda, il grafico per lo schermo intero.</div></div>`;
  const charts=TCH.map(([yk,yl,xk,xl,diag,note])=>{ const vx=tv(t.id,xk), vy=tv(t.id,yk);
    const pts=pool.map(([x,LL])=>{ const a=tv(x.id,xk), b=tv(x.id,yk); if(a==null||b==null) return null; return {x:a,y:b,c:"#8b9ab0",o:.45,l:x.sn||x.n,h:`#/t/${x.id}`,tip:`${x.n}${TCHS.cmp==="top5"?" · "+LL.n:""} · ${xl}: ${fmtT(a)} · ${yl}: ${fmtT(b)}`}; }).filter(Boolean);
    if(vx==null||vy==null||pts.length<4) return `<div class="card"><h3>${esc(yl)} <span class="muted">vs ${esc(xl)}</span></h3><div class="small">n.d.</div></div>`;
    pts.push({x:vx,y:vy,c:ACC,o:1,hl:1,l:t.sn||t.n,h:`#/t/${t.id}`,tip:`${t.n} · ${xl}: ${fmtT(vx)} · ${yl}: ${fmtT(vy)}`});
    const leg=`<span><i style="background:${ACC}"></i>${esc(t.n)}</span><span><i style="background:#8b9ab0;opacity:.5"></i>${pts.length-1} squadre</span>`;
    return `<div class="card chc"><h3>${esc(yl)} <span class="muted">vs ${esc(xl)}</span></h3>${scInline(chSpec(pts,yk,yl,xk,xl,diag,`${t.n} · ${yl} vs ${xl}`,leg))}<div class="legend">${leg}</div><div class="small">${esc(note)}</div></div>`; }).join("");
  return sel+`<div class="grid g2">${charts}</div>`; }
/* ===== Grafici proiezione (in fondo alla sezione «Proiezione in campionato») =====
   Punto blu = valori proiettati nel campionato scelto; anello vuoto = valori reali; freccia = spostamento.
   Confronto con i pari ruolo del campionato di destinazione (stessa soglia dei percentili: minR). */
function pjCharts(id,p,to){ const T=LBY[to], L=LEAGUE_OF[p.t]; if(!T||!L||!p.v) return "";
  const minM=minR(T), pre=PCH[p.g]||PCH.C, others=[];
  T.t.forEach(t=>t.p.forEach(q=>{ const P=D.P[q]; if(!P||!P.v||q===id||P.g!==p.g) return; if((sv(P,"min")||0)<minM) return; others.push([q,P]); }));
  const g=(GRP[p.g]||"").toLowerCase(), mn=sv(p,"min")||0;
  const charts=pre.map(([yk,yl,xk,xl,diag,note])=>{ const head=`<h3>${esc(yl)} <span class="muted">vs ${esc(xl)}</span></h3>`;
    const rx=sv(p,xk), ry=sv(p,yk), px=xk==="min"?rx:pjVal(p,xk,to), py=yk==="min"?ry:pjVal(p,yk,to);
    if(px==null||py==null) return `<div class="card">${head}<div class="small">n.d. per ${esc(p.n)} (dato mancante).</div></div>`;
    const pts=others.map(([q,P])=>{ const x=sv(P,xk), y=sv(P,yk); if(x==null||y==null) return null;
      return {x,y,c:"#8b9ab0",o:.38,l:scShort(P.n),h:`#/p/${q}`,tip:`${P.n} (${(TEAMS[P.t]||{}).sn||""}) · ${xl}: ${fmtT(x)} · ${yl}: ${fmtT(y)} · ${fmt(sv(P,"min"),"i")}′`}; }).filter(Boolean);
    if(pts.length<5) return `<div class="card">${head}<div class="small">Campione troppo piccolo nella ${esc(T.n)}.</div></div>`;
    pts.push({x:px,y:py,c:ACC,o:1,hl:1,l:scShort(p.n),h:`#/p/${id}`,tip:`${p.n} proiettato in ${T.n} · ${xl}: ${fmtT(px)} · ${yl}: ${fmtT(py)} (reale: ${fmtT(rx)} · ${fmtT(ry)})`});
    const leg=`<span><i style="background:${ACC}"></i>${esc(p.n)} · proiettato</span><span><i class="ring"></i>valore reale (${esc(L.n)})</span><span><i style="background:#8b9ab0;opacity:.5"></i>${pts.length-1} ${esc(g)}</span>`;
    const spec=chSpec(pts,yk,yl,xk,xl,diag,`${p.n} in ${T.n} · ${yl} vs ${xl}`,leg); spec.ghost={x:rx,y:ry,tip:`${p.n} reale (${L.n}) · ${xl}: ${fmtT(rx)} · ${yl}: ${fmtT(ry)}`};
    return `<div class="card chc">${head}${scInline(spec)}<div class="legend">${leg}</div><div class="small">${esc(note)}</div></div>`; }).join("");
  return `<h2 class="pjgh" style="margin-top:18px">Grafici proiezione <span class="muted">${esc(p.n)} nella ${esc(T.n)}</span></h2>
   <div class="card chctl"><div class="small"><b style="color:${ACC}">●</b> valore proiettato · <b>◌</b> valore reale, la freccia mostra lo spostamento. Confronto con ${esc(g)} della ${esc(T.n)} con almeno ${minM}′ (stessa soglia dei percentili) · linee tratteggiate = mediana · tocca il grafico per lo schermo intero, un punto per la scheda.${mn<minR(L)?` ${esc(p.n)} ha meno di ${minR(L)}′: proiezione poco stabile.`:""}</div></div>
   <div class="grid g2">${charts}</div>`; }
