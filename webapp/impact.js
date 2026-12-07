"use strict";
/* ===== Impatto e valore (stime proprie): WAR, on/off, finalizzazione, sicurezza, costanza, curva età, valore ===== */
const IMPG="Impatto e valore", BASEG=new Set(["Generale","Attacco","Disciplina"]);
function impMeta(L){ if(!L) return null; return L.x?L.imp:((D.meta.imp||{}).L||{})[L.id]; }
function impMini(id,p){ const w=sv(p,"war"); if(w==null) return "";
  const [pc]=pPct(p,"war","war90");
  return `<div class="card imini" onclick="segGo('player','imp')"><h3>Impatto e valore <span class="muted">stima</span></h3><div class="imh"><div><b class="iwar">${fmt(w,"d2")}</b><small>WAR · punti sopra il rimpiazzo</small></div><div><b>${fmt(sv(p,"war90"),"d3")}</b><small>per 90′</small></div></div>${pc!=null?`<div class="small">Percentile vs ${esc(GRP[p.g].toLowerCase())}: <b>${pc}</b></div>${pctCell(pc,false)}`:""}<div class="small" style="margin-top:6px;color:var(--acc)">Apri Impatto e valore ›</div></div>`; }
function impTab(id,p){
  const L=LEAGUE_OF[p.t]; const w=sv(p,"war");
  if(!p.v||w==null) return `<div class="card"><h3>Impatto e valore</h3><div class="small">n.d.: nessun minuto in questa competizione o dati insufficienti.</div></div>`;
  const M=impMeta(L)||{}; const [pc,,tip]=pPct(p,"war","war90");
  const gav=sv(p,"gav"), gar=sv(p,"gar"), goff=sv(p,"goff"), gdef=sv(p,"gdef"); const rep=gav!=null&&gar!=null?gav-gar:null;
  const mx=Math.max(Math.abs(goff||0),Math.abs(gdef||0),Math.abs(rep||0),0.01);
  const bar=(l,v,c)=>`<div class="ibr"><span>${l}</span><div class="ibar"><i style="width:${Math.min(100,Math.abs(v||0)/mx*100)}%;background:${c}"></i></div><b>${v==null?"n.d.":(v>0?"+":"")+fmt(v,"d2")}</b></div>`;
  const hero=`<div class="card ihero"><h3>WAR calcistico <span class="muted">${esc(L?L.n:"")} · stima propria</span></h3>
   <div class="imh"><div><b class="iwar">${fmt(w,"d2")}</b><small>punti sopra il rimpiazzo</small></div><div><b>${fmt(sv(p,"war90"),"d3")}</b><small>per 90′</small></div><div><b>${pc==null?"n.d.":pc}</b><small>percentile ruolo</small></div></div>
   ${pc!=null?pctCell(pc,false,tip):""}
   <div class="ibrs">${bar("Attacco",goff,"#6fb7ff")}${bar("Difesa",gdef,"#5fd4c6")}${bar("− rimpiazzo",rep==null?null:-rep,"#93a1b5")}${bar("= gol sopra rimpiazzo",gar,"#f2c46d")}</div>
   <div class="small">Gol → punti: ${M.gpp?`1 punto ogni ${fmt(M.gpp,"d2")} gol di differenza (pendenza stimata sul campionato)`:"n.d."}. Rimpiazzo = 20° percentile del ruolo per 90′.</div></div>`;
  const tab=stgTools("player-imp")+statTables(p,x=>x===IMPG,"player-imp");
  const curve=ageCurve(p);
  const note=`<div class="card small mtxt"><p><b>Come leggerlo.</b> Sono stime nostre costruite sui dati FotMob/Opta della stagione: misurano il contributo alle occasioni (npxG, xA), al possesso (passaggi che rompono le linee, dribbling, palle perse) e alla difesa (azioni individuali + quota per ruolo degli xG concessi in meno della media mentre è in campo; portieri: gol evitati ridotti verso 0). Non contano posizionamento senza palla, pressing non registrato, qualità degli avversari.</p>
   <p><b>Verifica.</b> Somma dei WAR per squadra vs punti in classifica in questo campionato: r = ${M.r_pts==null?"n.d.":fmt(M.r_pts,"d2")} (riferimento: differenza npxG di squadra r = ${M.r_xgd==null?"n.d.":fmt(M.r_xgd,"d2")}). Dettagli in <a href="#/info" style="color:var(--acc)">Metodo e copertura</a>.</p></div>`;
  return hero+`<div class="grid g2">${tab}${curve}</div>`+note; }
function ageCurve(p){ const C0=((D.meta.imp||{}).agec||{})[p.g]; if(!C0||!C0.length) return "";
  // solo le età con abbastanza giocatori (almeno 8 entro ±2 anni)
  const C=C0.filter(c=>C0.filter(d=>Math.abs(d[0]-c[0])<=2).reduce((s,d)=>s+d[2],0)>=8); if(C.length<3) return "";
  const a=p.b?age(p.b):p.ag, yv=sv(p,"war90");
  const x0=17,x1=37; const cy=C.map(c=>c[1]); let y0=Math.min(0,...cy,yv!=null&&yv>-0.3?yv*1.1:0), y1=Math.max(0.2,2*Math.max(...cy),yv!=null&&yv<0.5?yv*1.1:0); const pad=0;
  const y=yv==null?null:Math.max(y0,Math.min(y1,yv)), clip=yv!=null&&(yv>y1||yv<y0);
  const W=300,H=170,l=34,r=8,t=10,b=26; const X=v=>l+(v-x0)/(x1-x0)*(W-l-r), Y=v=>t+(1-(v-y0)/(y1-y0))*(H-t-b);
  const line=C.map((c,i)=>`${i?"L":"M"}${X(c[0]).toFixed(1)},${Y(c[1]).toFixed(1)}`).join("");
  const ticks=[18,21,24,27,30,33,36].filter(v=>v>=x0&&v<=x1).map(v=>`<text x="${X(v)}" y="${H-8}" class="ax" text-anchor="middle">${v}</text>`).join("");
  const yt=[y0,(y0+y1)/2,y1].filter((v,i,ar)=>ar.indexOf(v)===i).map(v=>`<text x="${l-4}" y="${Y(v)+3}" class="ax" text-anchor="end">${fmt(v,"d2")}</text><line x1="${l}" x2="${W-r}" y1="${Y(v)}" y2="${Y(v)}" class="gl"/>`).join("");
  const dot=y!=null&&a!=null&&a>=17&&a<=37?(clip?`<path d="M${X(a)-6},${Y(y)+(yv>y1?8:-8)} L${X(a)+6},${Y(y)+(yv>y1?8:-8)} L${X(a)},${Y(y)} Z" fill="#f2c46d"/>`:`<circle cx="${X(a)}" cy="${Y(y)}" r="5" fill="#f2c46d" stroke="#18202b" stroke-width="2"/>`):"";
  return `<div class="card"><h3>Curva d'età · ${esc(GRP[p.g].toLowerCase())}${LEAGUE_OF[p.t]&&LEAGUE_OF[p.t].x?' <span class="muted">curva Top 5</span>':""}${info("Media del WAR per 90′ per età dei giocatori dello stesso ruolo nei Top 5 (almeno 450′, media mobile di ±1,5 anni pesata per minuti). Il punto giallo è il giocatore.")}</h3>
   <svg viewBox="0 0 ${W} ${H}" width="100%" class="agec">${yt}${ticks}<path d="${line}" fill="none" stroke="#6fb7ff" stroke-width="2.5"/>${dot}</svg>
   <div class="small">${dot?`${clip?"(fuori scala) ":""}${a} anni: ${fmt(yv,"d3")} WAR/90 contro ${fmt(sv(p,"agerel")!=null?yv-sv(p,"agerel"):null,"d3")} della curva (${sv(p,"agerel")==null?"n.d.":(sv(p,"agerel")>=0?"+":"")+fmt(sv(p,"agerel"),"d3")}).`:"Età o minuti insufficienti: n.d."}</div></div>`; }
function impInfoCard(){ const I=D.meta.imp; if(!I) return "";
  const rows=[...TOPL||D.L].map(L=>[L.n,I.L[L.id]]).concat((XI.leagues||[]).map(l=>[l.n,(XI.imp||{})[l.id]])).filter(x=>x[1]);
  const f=v=>v==null?ND:fmt(v,"d2");
  return `<div class="card" style="grid-column:1/-1"><h3>Impatto e valore · WAR calcistico (stime proprie)</h3><div class="small mtxt" style="margin-bottom:8px">
   <p><b>Gol aggiunti</b> = attacco (npxG + xA + 0,012 × passaggi che rompono le linee + 0,02 × dribbling riusciti − 0,02 × palle perse) + difesa (0,025 × contrasti+intercetti corretti per il possesso + 0,006 × recuperi + 0,008 × aerei vinti + 0,03 × tiri respinti + 0,004 × spazzate − 0,6 × errori da gol + quota per ruolo degli npxG concessi in meno della media mentre è in campo: P 16%, D 12%, C 8%, A 4% ciascuno) + per i portieri gol evitati vs xGOT ridotti con peso tiri/(tiri+40). Pesi fissati a priori.</p>
   <p><b>Rimpiazzo</b> = 20° percentile per 90′ del ruolo nel campionato (≥450′; coppe ≥180′). <b>WAR</b> = (gol per 90 − rimpiazzo) × minuti/90 × punti per gol; punti per gol = pendenza punti ~ differenza reti delle squadre del campionato (ridge verso 1/3).</p>
   <p><b>Verifica</b>: correlazione tra somma dei WAR per squadra e punti in classifica; confronto con la differenza npxG di squadra. Complessiva Top 5 (standardizzata per lega): r = ${f(I.pooled)}.</p></div>
   <div class="scroll"><table><tr><th style="text-align:left">Competizione</th><th>r WAR–punti</th><th>r npxGD–punti</th><th>r WAR–diff. reti</th><th>Gol per punto</th><th>Giocatori</th></tr>${rows.map(([n,m])=>`<tr><td style="text-align:left">${esc(n)}</td><td><b>${f(m.r_pts)}</b></td><td>${f(m.r_xgd)}</td><td>${f(m.r_gd)}</td><td>${f(m.gpp)}</td><td>${m.n}</td></tr>`).join("")}</table></div></div>`; }
