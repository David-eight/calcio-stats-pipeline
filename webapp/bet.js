/* ===================== Scommesse: pronostici del modello, quote pubbliche, backtest ===================== */
const BD=window.BETS||null;
/* gruppi del selettore campionati: pronti per le competizioni/leghe future (basta aggiungere gli id) */
const BGROUPS=[["Top 5 campionati",[55,47,87,54,53]],["Competizioni UEFA",[]],["Altre leghe · Europa",[]],["Altre leghe · Resto del mondo",[]],["Serie minori",[]]];
function bGroups(){ return typeof SCOPES==="undefined"?BGROUPS:[["Top 5 campionati",[55,47,87,54,53]],...SCOPES.slice(1).map(([s,l])=>[l,scopeIds(s)])]; }
const BTS={lid:"all",mk:"x",sort:"t",day:"",rl:null,rs:"net"};
const bpc=p=>p==null?"n.d.":(p*100).toLocaleString("it-IT",{maximumFractionDigits:p<0.1?1:0})+"%";
const fo=p=>p==null||p<0.005?"—":(1/p).toLocaleString("it-IT",{minimumFractionDigits:2,maximumFractionDigits:2});
const q2=x=>x==null?"—":Number(x).toLocaleString("it-IT",{minimumFractionDigits:2,maximumFractionDigits:2});
const evc=e=>e==null?"":`<span class="evc ${e>=0.05?"v":e>=0?"z":"n"}" title="Valore atteso con la quota media: probabilità modello × quota − 1">${e>=0?"+":""}${(e*100).toLocaleString("it-IT",{maximumFractionDigits:1})}%</span>`;
function bLname(lid){ const L=(typeof LBY!=="undefined"&&LBY[+lid])||D.L.find(l=>l.id===+lid)||(typeof xInfo==="function"&&xInfo(lid)); return L?L.n:(BD&&BD.L[lid]&&BD.L[lid].nm)||("Lega "+lid); }
function bLeagueOpts(cur,withAll){ const has=id=>(BD&&BD.L[id])||(typeof xInfo==="function"&&xInfo(id)); const used=new Set();
  let h=withAll?`<option value="all" ${cur==="all"?"selected":""}>Tutti · ${esc(scopeName(SCOPE))}</option>`:"";
  bGroups().forEach(([g,ids])=>{ const xs=ids.filter(has); xs.forEach(i=>used.add(i)); if(xs.length) h+=`<optgroup label="${esc(g)}">${xs.map(i=>`<option value="${i}" ${String(cur)===String(i)?"selected":""}>${esc(bLname(i))}</option>`).join("")}</optgroup>`; });
  const rest=Object.keys((BD&&BD.L)||{}).map(Number).filter(i=>!used.has(i)); if(rest.length) h+=`<optgroup label="Altre">${rest.map(i=>`<option value="${i}" ${String(cur)===String(i)?"selected":""}>${esc(bLname(i))}</option>`).join("")}</optgroup>`;
  return h; }
function bLeagueSelect(cur,onch,withAll){ return `<label>Campionato<select onchange="${onch}">${bLeagueOpts(cur,withAll)}</select></label>`; }
const BMK=[["x","1X2"],["dc","Doppia chance"],["ou25","Over/Under 2,5"],["gg","Goal / No goal"],["cs","Risultato esatto più probabile"],["cor","Corner totali (O/U 9,5)"],["card","Cartellini totali (O/U 4,5)"],["sp","Gol da palla inattiva"]];
function bCells(u){ const od=u.odds||{}; const c=(lab,p,o,ev)=>`<span class="bc${ev!=null&&ev>=0.05?" val":""}"><small>${lab}</small><b>${bpc(p)}</b><i>${o!=null?"q "+q2(o):"eq "+fo(p)}</i></span>`;
  const ou=p=>(u.ou.find(x=>x[0]===2.5)||[0,null])[1];
  switch(BTS.mk){
   case "x": return ["1","X","2"].map((l,i)=>c(l,u.x[i],od.x&&od.x.avg[i],od.x&&od.x.ev[i])).join("");
   case "dc": return ["1X","12","X2"].map((l,i)=>c(l,u.dc[i])).join("");
   case "ou25": return c("Over",ou(),od.ou25&&od.ou25.avg[0],od.ou25&&od.ou25.ev[0])+c("Under",1-ou(),od.ou25&&od.ou25.avg[1],od.ou25&&od.ou25.ev[1]);
   case "gg": return c("GG",u.gg)+c("NG",1-u.gg);
   case "cs": return u.cs.slice(0,2).map(([s,p])=>c(s,p)).join("");
   case "cor": { const p=u.cor&&(u.cor.tot.find(x=>x[0]===9.5)||[])[1]; return u.cor?`<span class="bc"><small>attesi</small><b>${q1(u.cor.e[0]+u.cor.e[1])}</b><i>${u.cor.e.map(q1).join("–")}</i></span>`+c("O 9,5",p)+c("U 9,5",1-p):`<span class="nd">n.d.</span>`; }
   case "card": { const p=u.card&&(u.card.tot.find(x=>x[0]===4.5)||[])[1]; return u.card?`<span class="bc"><small>attesi</small><b>${q1(u.card.e[0]+u.card.e[1])}</b><i>${u.card.e.map(q1).join("–")}</i></span>`+c("O 4,5",p)+c("U 4,5",1-p):`<span class="nd">n.d.</span>`; }
   case "sp": return u.sp?c("casa",u.sp.p[0])+c("osp.",u.sp.p[1])+c("almeno 1",u.sp.p[2]):`<span class="nd">n.d.</span>`;
  } return ""; }
const q1=x=>x==null?"n.d.":Number(x).toLocaleString("it-IT",{minimumFractionDigits:1,maximumFractionDigits:1});
function bSet(k,v){ if(k==="lid"&&v!=="all"){ BTS.day=""; BTS.lid=String(v); BTS.rl=null; location.hash="#/bet/"+v; return; } BTS[k]=v; if(k==="lid"){ BTS.day=""; } viewBets(BTS.lid,true); }
function bCornerLink(){ return `<a class="card cornl" href="https://david-eight.github.io/calcio-stats-data/corner/" target="_blank" rel="noopener"><span class="cornic">${typeof ico==="function"?ico("flag"):""}</span><span class="cornt"><b>Corner Premier League</b><small>Stime corner della prossima giornata · modello Laurens &amp; Pålsson</small></span><span class="cornar" aria-hidden="true">↗</span></a>`; }
function bNote(){ return `<div class="card rg"><b>18+ · Gioca responsabilmente.</b> Sono probabilità stimate da un modello statistico, non garanzie: anche un pronostico al 70% fallisce 3 volte su 10. Nessuna quota mostrata qui è un invito a scommettere. Aiuto: Telefono Verde Nazionale per le problematiche del gioco d'azzardo 800 558 822 (ISS).</div>`; }
function bOddsBanner(rows){ if(!BD) return ""; rows=rows||[]; const tot=rows.length;
  const live=rows.filter(u=>u.odds&&u.odds.live&&(u.odds.x||u.odds.ouL&&Object.keys(u.odds.ouL).length)).length;
  const fd=rows.filter(u=>u.odds&&!u.odds.live&&(u.odds.x||u.odds.ou25)).length;
  if(live||fd){ const at=live&&typeof OL!=="undefined"&&OL?olAt(OL.agg):"";
    return `<div class="small bsrc">${live?`Quote bookmaker reali per <b>${live} di ${tot}</b> partite da <b>The Odds API</b> (regione EU, «q» = quota media di più bookmaker su 1X2 e Over/Under; aggiornate ${at}, ora di Roma)`:""}${live&&fd?"; ":""}${fd?`quote per ${fd} partite da <a href="https://www.football-data.co.uk/matches.php" target="_blank" rel="noopener">football-data.co.uk</a> (media di più bookmaker)`:""}.${live+fd<tot?` Le altre ${tot-live-fd} partite: solo quote eque del modello («eq» = 1/probabilità).`:""} Doppia chance, GG, corner, cartellini e gli altri mercati: solo quote eque.</div>`; }
  const s=BD.src||{};
  return `<div class="card bwarn">Quote bookmaker <b>non disponibili</b> per queste partite. <b>The Odds API</b> viene interrogata ogni giorno solo per le competizioni con partite entro circa 36 ore (tetto di crediti giornaliero), quindi i turni più lontani arrivano a ridosso delle partite; la fonte gratuita <a href="https://www.football-data.co.uk/fixtures.csv" target="_blank" rel="noopener">football-data.co.uk</a> al momento copre ${s.fx_range?`solo le partite dal ${dateIt(s.fx_range[0])} al ${dateIt(s.fx_range[1])}`:"solo partite già giocate"}. Intanto mostriamo <b>solo le quote eque del modello</b> (1/probabilità). Nessuna quota è inventata.</div>`; }
function viewBets(lid,keep){
  if(!BD){ $("#app").innerHTML=`<div class="card">Dati scommesse non disponibili (esegui pipeline/betting.py).</div>`; return; }
  if(typeof CURL!=="undefined"&&CURL&&BTS.cl!==CURL){ BTS.cl=CURL; if(BD.L&&BD.L[CURL]) BTS.lid=String(CURL); } /* segue la competizione scelta in alto */
  if(lid!=null&&lid!=="") BTS.lid=String(lid);
  const U=Object.entries(BD.U).map(([id,u])=>({id,...u})).filter(u=>BTS.lid==="all"?scopeIds(SCOPE).includes(+u.lid):String(u.lid)===BTS.lid);
  const days=[...new Set(U.map(u=>new Date(u.t).toLocaleDateString("sv-SE",tz)))].sort();
  let rows=U.filter(u=>!BTS.day||new Date(u.t).toLocaleDateString("sv-SE",tz)===BTS.day);
  const anyOdds=rows.some(u=>u.odds&&u.odds.x);
  const ou=u=>(u.ou.find(x=>x[0]===2.5)||[0,0])[1];
  const S={t:u=>+new Date(u.t), ev:u=>-(u.odds&&u.odds.x?Math.max(...u.odds.x.ev,...(u.odds.ou25?u.odds.ou25.ev:[])):-9), o25:u=>-ou(u), gg:u=>-u.gg, cor:u=>-(u.cor?u.cor.e[0]+u.cor.e[1]:0), card:u=>-(u.card?u.card.e[0]+u.card.e[1]:0), bal:u=>Math.abs(u.x[0]-u.x[2]), fav:u=>-Math.max(u.x[0],u.x[2]), lam:u=>-(u.lam[0]+u.lam[1])};
  rows.sort((a,b)=>(S[BTS.sort]||S.t)(a)-(S[BTS.sort]||S.t)(b));
  const grouped=BTS.sort==="t";
  let list="", lastD="";
  rows.forEach(u=>{ const d=new Date(u.t), dk=d.toLocaleDateString("it-IT",{...tz,weekday:"long",day:"numeric",month:"long"});
    if(grouped&&dk!==lastD){ list+=`<div class="bday">${esc(dk)}</div>`; lastD=dk; }
    const side=id=>`<div class="mr-s">${crest(tName(id),(TEAMS[id]||{}).col,20,true)}<span class="ell">${esc(tName(id))}</span></div>`;
    list+=`<a class="mrow brow" href="#/m/${u.id}/pron"><div class="mr-t"><span>${d.toLocaleDateString("it-IT",{...tz,day:"2-digit",month:"2-digit"})}</span><span>${d.toLocaleTimeString("it-IT",{...tz,hour:"2-digit",minute:"2-digit"})}</span>${BTS.lid==="all"?`<span class="muted ell">${esc(bLname(u.lid).split(" ")[0])}</span>`:""}</div><div class="mr-teams">${side(u.h)}${side(u.a)}</div><div class="bcs">${bCells(u)}</div><span class="chev">›</span></a>`; });
  const pane1=`${bOddsBanner(rows)}${bCornerLink()}<div class="card">
    <div class="small" style="margin:0 0 8px">Per ogni esito: probabilità del modello e quota equa (eq = 1/probabilità)${anyOdds?"; con «q» la quota media dei bookmaker, bordo verde = valore atteso ≥ +5%":""}. Tocca una partita per tutti i mercati.</div>
    <div class="mlist">${list||emptyBox("cal","Nessuna partita","Nei prossimi giorni non ci sono partite in programma.")}</div></div>${bNote()}`;
  if(BTS.lid!=="all"&&scopeOf(BTS.lid)!==SCOPE) BTS.lid="all";
  const rl=BTS.rl&&BD.L[BTS.rl]&&scopeOf(BTS.rl)===SCOPE?BTS.rl:(BTS.lid!=="all"?BTS.lid:String(D.L[0].id));
  $("#app").innerHTML=(typeof olStamp==="function"?`<div class="small olst">${olStamp()}</div>`:"")+segTabs("bet",[["list","Partite",pane1],["str","Forza squadre",bStrength(rl)],["met","Metodo e backtest",BTS.lid!=="all"&&BD.BTX&&BD.BTX[BTS.lid]?bMethod(BD.BTX[BTS.lid],BTS.lid):(SCOPE==="top5"?bMethod():bMethodX())+(typeof sCalCard==="function"?sCalCard():"")],["top","Top 50 probabili",bTop()]],SEGS.bet);
  const sb=document.querySelector('.secbar[data-key="bet"]'); if(sb) sb.remove();   /* fase 4: il menu Sezione è il titolo della pagina */
  if(typeof bfSync==="function") bfSync();
  if(keep) window.scrollTo(0,0);
}
function bRat(lid){ const L=BD.L[lid]; return L?L.rat.map(r=>({t:r[0],att:r[1],def:r[2],net:r[1]!=null&&r[2]!=null?r[1]-r[2]:null,cor:r[3],cora:r[4],card:r[5],carda:r[6],sh:r[7],sha:r[8],fo:r[9],foa:r[10],sp:r[11],spa:r[12],n:r[13]})):[]; }
function bStrength(lid){ const R=bRat(lid); if(!R.length) return `<div class="card">n.d.</div>`;
  const low=new Set(["def","cora","spa","card"]); const keys=[["net","Netto","npxG attesi fatti − subiti contro una squadra media"],["att","Att.","npxG attesi a favore"],["def","Dif.","npxG attesi concessi (più basso è meglio)"],["cor","Corner +",""],["cora","Corner −","Corner concessi attesi"],["card","Cart.","Cartellini ricevuti attesi"],["sp","Piazz.","xG da palla inattiva attesi"]];
  const rank=(k,v)=>{ const a=R.map(r=>r[k]).filter(x=>x!=null).sort((x,y)=>x-y); if(v==null||a.length<3) return null; let p=a.filter(x=>x<v).length/(a.length-1); return low.has(k)?1-p:p; };
  const col=p=>p==null?"transparent":`color-mix(in srgb, var(--p${pctBand(Math.round(p*100))}) 52%, var(--s1))`;
  const s=BTS.rs; R.sort((a,b)=>(low.has(s)?1:-1)*((a[s]??99)-(b[s]??99)));
  return `<div class="card">
   <div class="small" style="margin:-4px 0 8px">Forze stimate congiuntamente (ogni partita pesa in base alla forza dell'avversario), campo neutro, contro una squadra media del campionato; le partite recenti pesano di più (emivita ${BD.par.half} giorni). Colore: verde = meglio della media, rosso = peggio.</div>
   <div class="scroll"><table class="btab"><tr><th>#</th><th>Squadra</th>${keys.map(([k,l,t])=>`<th title="${esc(t||l)}" class="${k===s?"on":""}">${l}</th>`).join("")}<th title="Partite usate">PG</th></tr>
   ${R.map((r,i)=>`<tr><td>${i+1}</td><td class="tn"><a href="#/t/${r.t}">${crest(tName(r.t),(TEAMS[r.t]||{}).col,18,true)}<span class="ell">${esc(tName(r.t))}</span></a></td>${keys.map(([k])=>`<td><span class="rk" style="background:${col(rank(k,r[k]))}">${q2(r[k])}</span></td>`).join("")}<td>${r.n}</td></tr>`).join("")}</table></div></div>`; }
function bMethodX(){ const ids=scopeIds(SCOPE).filter(id=>BD.BTX&&BD.BTX[id]); return ids.length?ids.map(id=>bMethod(BD.BTX[id],id)).join(""):`<div class="card small">Apri un campionato di questa sezione per vedere il suo backtest.</div>`; }
function bMethod(bt0,lid){ const bt=bt0||BD.BT||{}; const f=x=>x==null?"n.d.":Number(x).toLocaleString("it-IT",{minimumFractionDigits:3,maximumFractionDigits:3});
  if(lid) return bBtX(bt,lid,f);
  const row=(lab,s,multi)=>!s?"":`<tr><td>${lab}</td><td>${s.n}</td><td><b>${f(s.ll)}</b></td><td>${f(s.ll0)}</td><td>${s.llm!=null?f(s.llm):"—"}</td><td><b>${f(s.br)}</b></td><td>${f(s.br0)}</td><td>${s.brm!=null?f(s.brm):"—"}</td></tr>`;
  const imp=(a,b)=>a!=null&&b?((1-a/b)*100).toLocaleString("it-IT",{maximumFractionDigits:1})+"%":"n.d.";
  const cal=(bt.cal||[]).map(([p,o,n])=>`<div class="calr"><span>${Math.round(p*100)}%</span><div class="calb"><i style="width:${p*100}%" class="cp"></i><i style="width:${o*100}%" class="co"></i></div><span>${Math.round(o*100)}% <small>(${n})</small></span></div>`).join("");
  const x=bt.x||{}, o=bt.ou||{};
  return `<div class="card"><h3>Come funziona il modello</h3><div class="small mtxt">
   <p><b>Forza delle squadre.</b> Per ogni campionato stimiamo insieme, per ogni squadra, un fattore d'attacco e uno di difesa più il vantaggio del campo (modello di Poisson log-lineare: valore atteso = media casa/trasferta × attacco × difesa avversaria; stima di massima verosimiglianza con prior che equivale a ${BD.par.k} partite alla media). Così una partita contro una big pesa diversamente da una contro un'ultima in classifica. Le partite più recenti pesano di più (peso dimezzato ogni ${BD.par.half} giorni).</p>
   <p><b>Gol.</b> La forza offensiva usa gli npxG (xG senza rigori) per ${Math.round((1-BD.par.wg)*100)}% e i gol reali non su rigore per ${Math.round(BD.par.wg*100)}%; si aggiunge la media dei rigori del campionato. I gol attesi alimentano una matrice di Poisson con la correzione Dixon-Coles (ρ = ${String(BD.par.rho).replace(".",",")}) per i risultati bassi: da lì 1X2, doppia chance, Over/Under, Goal/No goal, risultato esatto, gol per squadra e handicap asiatico.</p>
   <p><b>Corner, cartellini, tiri, falli, palle inattive.</b> Stesso modello congiunto (attacco = ciò che una squadra produce, difesa = ciò che concede), con distribuzione binomiale negativa per la varianza in eccesso e più shrinkage per i cartellini (dipendono molto dall'arbitro, che non conosciamo). Il gol da palla inattiva usa gli xG da piazzato attesi.</p>
   <p><b>Quote.</b> Quota equa = 1 / probabilità. Se football-data.co.uk pubblica quote bookmaker per la partita: probabilità implicita senza margine (normalizzazione proporzionale), margine del bookmaker, valore atteso = probabilità × quota − 1 e bordo verde se ≥ +5%. I parametri sono fissati a priori, non ottimizzati su questi risultati.</p></div></div>
  <div class="card" style="margin-top:12px"><h3>Backtest stagione 2026/27 <span class="muted">walk-forward, solo dati precedenti a ogni partita</span></h3>
   <div class="small" style="margin-bottom:8px">Partite dalla 4ª presenza di entrambe le squadre. Log loss e Brier: <b>più basso è meglio</b>. «Ingenuo» = frequenze del campionato fino a quel giorno. «Mercato» = quote medie di chiusura dei bookmaker (football-data.co.uk) senza margine.</div>
   <div class="scroll"><table class="btab bt2"><tr><th>Mercato</th><th>N</th><th>Log loss modello</th><th>ingenuo</th><th>mercato</th><th>Brier modello</th><th>ingenuo</th><th>mercato</th></tr>
   ${row("1X2",bt.x,1)}${row("Over/Under 2,5",bt.ou)}${row("Goal/No goal",bt.gg)}${row("Corner O/U 9,5",bt.cor)}${row("Cartellini O/U 4,5",bt.card)}</table></div>
   <div class="small mtxt" style="margin-top:8px"><p><b>In sintesi, onestamente:</b> sull'1X2 il modello è migliore della baseline ingenua (log loss −${imp(x.ll,x.ll0)}), azzecca l'esito più probabile nel ${bpc(x.acc)} dei casi, ma è <b>peggiore del mercato</b> (${f(x.llmod)} contro ${f(x.llm)} sulle stesse ${x.nm||0} partite). Lo stesso vale per l'Over/Under 2,5 (${f(o.llmod)} contro ${f(o.llm)} del mercato). Goal/No goal e cartellini sono praticamente al livello della baseline: le probabilità su questi mercati vanno prese con molta cautela. Corner: meglio della baseline (errore medio sul totale ${q2(bt.cor&&bt.cor.mae)} contro ${q2(bt.cor&&bt.cor.mae0)}). Cartellini: errore medio ${q2(bt.card&&bt.card.mae)} contro ${q2(bt.card&&bt.card.mae0)}. Un «valore» segnalato dal modello quindi è più spesso un errore del modello che del bookmaker.</p></div>
   <h3 style="margin-top:12px">Per campionato (1X2)</h3><div class="scroll"><table class="btab"><tr><th>Campionato</th><th>N</th><th>Log loss</th><th>ingenuo</th><th>mercato</th><th>Esito più prob. azzeccato</th></tr>${Object.entries(bt.byL||{}).filter(([,s])=>s).map(([l,s])=>`<tr><td>${esc(bLname(l))}</td><td>${s.n}</td><td><b>${f(s.ll)}</b></td><td>${f(s.ll0)}</td><td>${f(s.llm)}</td><td>${bpc(s.acc)}</td></tr>`).join("")}</table></div>
   <h3 style="margin-top:12px">Calibrazione 1X2</h3><div class="small" style="margin-bottom:6px">Per fasce di probabilità prevista: barra blu = probabilità media prevista, barra gialla = frequenza reale (tra parentesi il numero di esiti). Se coincidono il modello è ben calibrato.</div>${cal}</div>
  <div class="card" style="margin-top:12px"><h3>Fonti</h3><div class="small mtxt"><p>Statistiche partita: ${esc(BD.src.stats)}.</p><p>Quote pre-partita: <a href="${BD.src.odds}" target="_blank" rel="noopener">${esc(BD.src.odds)}</a> (gratuito, pubblico; ${BD.src.n_odds} partite con quote in questo aggiornamento). Quote di chiusura per il backtest: ${esc(BD.src.hist)}.</p><p>Non usate: quote FotMob (il widget restituisce solo promozioni dei bookmaker senza quote), siti tipo OddsPortal (nessun accesso pubblico consentito), The Odds API (richiede una chiave: con una chiave gratuita si potrebbero aggiungere quote live e più bookmaker per 1X2 e totali).</p></div></div>${bNote()}`; }

/* ---------- pagina partita: scheda Pronostico ---------- */
function bMk(title,rows,cols){ // rows: [label,p,oddsAvg,ev,imp]
  const hasO=rows.some(r=>r[2]!=null);
  return `<div class="card bmk"><h3>${title}</h3><div class="bgrid${hasO?" o":""}"><span class="bh">Esito</span><span class="bh">Prob.</span><span class="bh">Equa</span>${hasO?`<span class="bh">Media</span><span class="bh">Edge</span>`:""}
   ${rows.map(([l,p,o,ev,imp,sl])=>`<span class="bl ell" title="${esc(l)}">${esc(l)}</span><span class="bp"><b>${bpc(p)}</b><i class="bar"><i style="width:${Math.min(100,(p||0)*100)}%"></i></i></span>${sl&&SMID&&typeof slipHas==="function"?`<button class="bq slq1${slipHas(SMID,sl)?" on":""}" data-sl="${SMID}|${esc(sl)}" data-lab="${esc((title.replace(/<[^>]+>/g,"")+" · "+l).replace(/^1X2 · |^Doppia chance · /,""))}" title="Tocca per aggiungere alla schedina">${fo(p)}<small>+</small></button>`:`<span class="bq">${fo(p)}</span>`}${hasO?`<span class="bq">${o!=null?q2(o):"—"}${imp!=null?`<small>${bpc(imp)}</small>`:""}</span><span>${evc(ev)}</span>`:""}`).join("")}</div></div>`; }
function bLines(title,arr,odds,pre){ // odds: {line, avg:[over,under], ev:[..]}; pre = variabile per la schedina (T, H, A, C, CH, CA, K, KH, KA)
  const cell=(p,o,ev,id,lab)=>`<span class="ouc${id?" slq2"+(slipHas(SMID,id)?" on":""):""}"${id?` data-sl="${SMID}|${esc(id)}" data-lab="${esc(lab)}" role="button" title="Tocca per aggiungere alla schedina"`:""}><b>${bpc(p)}</b><small>eq ${fo(p)}${o!=null?` · q ${q2(o)}`:""}</small>${ev!=null?evc(ev):""}<i class="bar"><i style="width:${Math.min(100,p*100)}%"></i></i></span>`;
  return `<div class="card bmk"><h3>${title}</h3><div class="ougrid"><span class="bh">Linea</span><span class="bh">Over</span><span class="bh">Under</span>${arr.map(([l,p])=>{ const od=odds?(odds.lines?odds.lines[l]||null:odds.line===l?odds:null):null; const ok=pre&&SMID&&typeof slipHas==="function", T=title.replace(/<[^>]+>/g,"").replace(/ · Over\/Under$/,""), ln=String(l).replace(".",",");
    return `<span class="oul">${ln}</span>${cell(p,od&&od.avg[0],od&&od.ev[0],ok&&`${pre}>${l}`,`${T} Over ${ln}`)}${cell(1-p,od&&od.avg[1],od&&od.ev[1],ok&&`${pre}<${l}`,`${T} Under ${ln}`)}`; }).join("")}</div></div>`; }
let SMID=null;
function bCount(name,c,h,a,unit,pre){ if(!c) return `<div class="card"><h3>${name}</h3><span class="nd">n.d.</span></div>`;
  return `<div class="card"><h3>${name} <span class="muted">attesi</span></h3><div class="bexp"><div><b>${q1(c.e[0])}</b><small>${esc(tName(h))}</small></div><div class="tot"><b>${q1(c.e[0]+c.e[1])}</b><small>totale · 80%: ${c.rg[0]}–${c.rg[1]}</small></div><div><b>${q1(c.e[1])}</b><small>${esc(tName(a))}</small></div></div></div>`
   +bLines(`${name} totali · Over/Under`,c.tot,null,pre)+bLines(`${name} ${esc(tName(h))}`,c.h,null,pre&&pre+"H")+bLines(`${name} ${esc(tName(a))}`,c.a,null,pre&&pre+"A"); }
function bPron(mid){ const u=BD&&BD.U[mid]; if(!u) return null; SMID=String(mid); const h=u.h,a=u.a,od=u.odds||{};
  const L=BD.L[u.lid]; const rr={}; bRat(u.lid).forEach(r=>rr[r.t]=r);
  const mx=u.mx; const best=Math.max(...mx.flat());
  const grid=`<div class="card"><h3>Risultato esatto <span class="muted">probabilità %</span></h3><div class="scroll"><table class="csm"><tr><th>${esc(tName(h)).slice(0,3)}↓ ${esc(tName(a)).slice(0,3)}→</th>${[0,1,2,3,4,5].map(j=>`<th>${j}</th>`).join("")}</tr>${mx.map((r,i)=>`<tr><th>${i}</th>${r.map(p=>`<td style="background:rgba(90,169,255,${(p/best*0.55).toFixed(2)})">${(p*100).toLocaleString("it-IT",{maximumFractionDigits:1})}</td>`).join("")}</tr>`).join("")}</table></div><div class="small">Altri risultati (6+ gol di una squadra): ${bpc(u.cs_other)}</div></div>`
   +bMk("Risultati più probabili",u.cs.slice(0,8).map(([s,p])=>[s,p]));
  const x=od.x, o25=od.ou25, ah=od.ah; const live=od.live&&typeof olCard==="function";
  const esito=bMk("1X2",[["1 · "+tName(h),u.x[0],x&&x.avg[0],x&&x.ev[0],x&&x.imp[0],"D>0"],["X · pareggio",u.x[1],x&&x.avg[1],x&&x.ev[1],x&&x.imp[1],"D=0"],["2 · "+tName(a),u.x[2],x&&x.avg[2],x&&x.ev[2],x&&x.imp[2],"D<0"]])
   +bMk("Doppia chance",[["1X",u.dc[0],null,null,null,"D>-1"],["12",u.dc[1],null,null,null,"D!0"],["X2",u.dc[2],null,null,null,"D<1"]])
   +(ah?`<div class="card"><h3>Handicap asiatico ${esc(tName(h))} ${ah.line>0?"+":""}${String(ah.line).replace(".",",")}</h3><div class="bgrid o"><span class="bh">Esito</span><span class="bh">Equa</span><span class="bh"></span><span class="bh">Media</span><span class="bh">Edge</span>${[0,1].map(i=>`<span class="bl ell">${esc(tName(i?a:h))}</span><span class="bq">${q2(ah.fair[i])}</span><span></span><span class="bq">${q2(ah.avg[i])}<small>${bpc(ah.imp[i])}</small></span><span>${evc(ah.ev[i])}</span>`).join("")}</div></div>`:"")
   +(live?olCard(u):x?`<div class="small bsrc">Quote: media (e massimo ${x.max?x.max.map(q2).join(" / "):"n.d."}) di più bookmaker, fonte football-data.co.uk. Margine bookmaker 1X2: ${bpc(x.mg)}. «Media» sotto mostra anche la probabilità implicita senza margine.</div>`:`<div class="small bsrc">Quote bookmaker non disponibili per questa partita: solo quote eque del modello.</div>`);
  const gol=`<div class="card"><h3>Gol attesi</h3><div class="bexp"><div><b>${q2(u.lam[0])}</b><small>${esc(tName(h))}</small></div><div class="tot"><b>${q2(u.lam[0]+u.lam[1])}</b><small>totale</small></div><div><b>${q2(u.lam[1])}</b><small>${esc(tName(a))}</small></div></div></div>`
   +bLines("Gol totali · Over/Under",u.ou,od.ouL?{lines:od.ouL}:o25?{line:2.5,avg:o25.avg,ev:o25.ev}:null,"T")+bMk("Goal / No goal",[["Goal (GG)",u.gg,null,null,null,"M>0.5"],["No goal (NG)",1-u.gg,null,null,null,"M<0.5"]])
   +bLines("Gol "+tName(h),u.tt[0],null,"H")+bLines("Gol "+tName(a),u.tt[1],null,"A");
  const sp=u.sp?bMk("Palle inattive",[[`${tName(h)} segna da piazzato`,u.sp.p[0]],[`${tName(a)} segna da piazzato`,u.sp.p[1]],["Almeno un gol da piazzato",u.sp.p[2]]])+`<div class="small bsrc">xG da palla inattiva attesi: ${q2(u.sp.xg[0])} – ${q2(u.sp.xg[1])} (corner, punizioni, rimesse; esclusi i rigori se FotMob li classifica a parte).</div>`:"";
  const cmp=(lab,k,low)=>{ const A=rr[h]&&rr[h][k], Bv=rr[a]&&rr[a][k]; const w=A!=null&&Bv!=null&&A!==Bv?((low?A<Bv:A>Bv)?0:1):-1; return `<tr><td class="${w===0?"win":""}">${q2(A)}</td><td>${lab}</td><td class="${w===1?"win":""}">${q2(Bv)}</td></tr>`; };
  const forza=`<div class="card"><h3>Forza delle squadre <span class="muted">modello, campo neutro vs squadra media</span></h3><table class="cmpt"><tr><th>${esc(tName(h))}</th><th></th><th>${esc(tName(a))}</th></tr>${cmp("Netto (npxG)","net")}${cmp("Attacco (npxG)","att")}${cmp("Difesa (npxG subiti)","def",1)}${cmp("Corner a favore","cor")}${cmp("Corner concessi","cora",1)}${cmp("Tiri","sh")}${cmp("Tiri concessi","sha",1)}${cmp("Cartellini","card",1)}${cmp("Falli","fo",1)}${cmp("xG da piazzato","sp")}${cmp("xG da piazzato concessi","spa",1)}<tr><td>${u.n[0]}</td><td>partite usate</td><td>${u.n[1]}</td></tr></table>
   <div class="small" style="margin-top:6px">Media campionato: casa ${q2(L.bh)} npxG, trasferta ${q2(L.ba)}. Le forze tengono conto degli avversari affrontati e pesano di più le partite recenti. <a href="javascript:void 0" onclick="location.hash='#/bet/${u.lid}';setTimeout(()=>segGo('bet','str'),50)">Classifica forze ›</a></div></div>`;
  return [["pron","Pronostico",esito+bMk("Gol in sintesi",[["Over 2,5",(u.ou.find(z=>z[0]===2.5)||[])[1]],["Goal",u.gg]])+bNote()],["gol","Gol e risultato",gol+grid],["combo","Combo",typeof sComboTab==="function"?sComboTab(mid):""],["cor","Corner",bCount("Corner",u.cor,h,a,null,"C")],["card","Cartellini",bCount("Cartellini",u.card,h,a,null,"K")],["tiri","Tiri e falli",bCount("Tiri",u.sh,h,a)+bCount("Tiri in porta",u.sot,h,a)+bCount("Falli",u.fo,h,a)],["sp","Palle inattive",sp||'<div class="card"><span class="nd">n.d.</span></div>'],["forza","Forza squadre",forza]]; }
/* partite già giocate: pronostico pre-partita (walk-forward) vs risultato */
function bPost(mid,m){ const P=BD&&BD.P&&BD.P[mid]; if(!P) return `<div class="card small">Pronostico pre-partita n.d. (servono almeno 3 partite di entrambe le squadre prima di questa).</div>`;
  const [x,o25,gg,lam,cor,card,cs,mk]=P; const k=m[5]>m[6]?0:m[5]===m[6]?1:2; const d=MD.M[mid]||{}; const st=lab=>{ const r=(d.st||[]).find(z=>z[0]===lab); return r?(+r[1]||0)+(+r[2]||0):null; };
  const ok=b=>b?`<span class="evc v">✓</span>`:`<span class="evc n">✗</span>`;
  const ct=st("Calci d'angolo"), yc=st("Ammonizioni"), rc=st("Espulsioni");
  return `<div class="card"><h3>Pronostico pre-partita <span class="muted">calcolato solo con i dati precedenti</span></h3><table class="cmpt post"><tr><th>Mercato</th><th>Modello</th><th>Esito</th></tr>
   <tr><td>1 / X / 2</td><td>${x.map(bpc).join(" · ")}${mk&&mk.x?`<small>bookmaker: ${mk.x.map(bpc).join(" · ")}</small>`:""}</td><td>${["1","X","2"][k]} ${ok(x[k]===Math.max(...x))}</td></tr>
   <tr><td>Over 2,5</td><td>${bpc(o25)}${mk&&mk.ou!=null?`<small>bookmaker: ${bpc(mk.ou)}</small>`:""}</td><td>${m[5]+m[6]} gol ${ok((m[5]+m[6]>2.5)===(o25>0.5))}</td></tr>
   <tr><td>Goal</td><td>${bpc(gg)}</td><td>${m[5]&&m[6]?"GG":"NG"} ${ok((m[5]&&m[6]?1:0)===(gg>0.5?1:0))}</td></tr>
   <tr><td>Gol attesi</td><td>${q2(lam[0])} – ${q2(lam[1])}</td><td>${m[5]} – ${m[6]}</td></tr>
   <tr><td>Risultati più probabili</td><td>${cs.map(([s,p])=>s+" ("+bpc(p)+")").join(", ")}</td><td>${m[5]}-${m[6]}</td></tr>
   ${cor?`<tr><td>Corner attesi</td><td>${q1(cor[0]+cor[1])}</td><td>${ct??"n.d."}</td></tr>`:""}${card?`<tr><td>Cartellini attesi</td><td>${q1(card[0]+card[1])}</td><td>${yc!=null?yc+(rc||0):"n.d."}</td></tr>`:""}</table>
   <div class="small" style="margin-top:6px">Bookmaker = quote medie di chiusura senza margine (football-data.co.uk). Accuratezza complessiva nella scheda <a href="javascript:void 0" onclick="location.hash='#/bet';setTimeout(()=>segGo('bet','met'),50)">Metodo e backtest</a>.</div></div>${bNote()}`; }

/* backtest compatto per una competizione aggiuntiva */
function bBtX(bt,lid,f){ const row=(lab,s)=>!s?"":`<tr><td>${lab}</td><td>${s.n}</td><td><b>${f(s.ll)}</b></td><td>${f(s.ll0)}</td><td>${s.llm!=null?f(s.llm):"—"}</td><td><b>${f(s.br)}</b></td><td>${f(s.br0)}</td></tr>`;
  const x=bt.x||{}; const src=(BD.SRCX||{})[lid]||{}; const uefa=typeof UEFA_IDS!=="undefined"&&UEFA_IDS.has(+lid);
  return `<div class="card" style="margin-bottom:12px"><h3>Backtest ${esc(bLname(lid))} <span class="muted">walk-forward</span></h3>
   ${bt.x?`<div class="scroll"><table class="btab bt2"><tr><th>Mercato</th><th>N</th><th>Log loss</th><th>ingenuo</th><th>mercato</th><th>Brier</th><th>ingenuo</th></tr>${row("1X2",bt.x)}${row("Over/Under 2,5",bt.ou)}${row("Goal/No goal",bt.gg)}${row("Corner O/U 9,5",bt.cor)}${row("Cartellini O/U 4,5",bt.card)}</table></div>
   <div class="small" style="margin-top:6px">Esito più probabile azzeccato: ${bpc(x.acc)}. ${x.nm?`Quote di chiusura disponibili per ${x.nm} partite (football-data.co.uk).`:"Nessuna quota bookmaker per questa competizione: confronto solo con la baseline ingenua."}</div>`:`<div class="small">Troppe poche partite per un backtest (servono almeno 3 partite per squadra).</div>`}
   ${uefa?`<div class="small mtxt" style="margin-top:6px"><p><b>Coppe europee:</b> la forza di ogni squadra parte dalla sua forza relativa nel proprio campionato moltiplicata per il fattore di quel campionato stimato sulle partite UEFA (vedi Metodo e copertura), poi si aggiorna con le partite di coppa (prior pari a 6 partite). Squadre di campionati non coperti: fattore «altre leghe».</p></div>`:""}</div>`; }
/* ===== Top 50 probabili: le giocate singole con la probabilità di vincita più alta (modello), top 5 campionati, prossima giornata di ciascuno =====
   Soglia anti-scontate: probabilità ≤ 90% e, se c'è una quota reale, quota ≥ 1,10. «Tutte»: max 2 giocate per partita di famiglie diverse; per tipo: max 2 linee per partita.
   Cartellini/falli esclusi: nel backtest (452 partite) il modello cartellini O/U 4,5 non batte la baseline ingenua e i falli non hanno backtest né mercato in schedina. */
const BT5=[55,47,87,54,53], BT_PMAX=0.90, BT_QMIN=1.10, BT_PER=2, BT_DAYS=7, BT_N=50;
const BTK=[["all","Tutte","Classifica mista, max 2 giocate per partita di mercati diversi"],["esito","Esito","1X2 e doppia chance"],["gg","Gol / No gol","Entrambe segnano sì o no"],["over","Over","Gol totali Over 0,5–3,5 e gol di squadra Over 0,5/1,5"],["under","Under","Gol totali Under 0,5–3,5 e gol di squadra Under 0,5/1,5"],["cor","Calci d'angolo","Corner totali Over/Under 7,5–12,5"]];
const BTOP={l:"all",k:"all",c:{}};
function bTopCands(mid,u){ const H=tName(u.h), A=tName(u.a), nl=x=>String(x).replace(".",","), out=[];
  const sp=id=>{ const r=typeof sProb==="function"?sProb(mid,[id]):null; return r&&r.p!=null?r.p:null; };
  const add=(id,lab,f,k,p)=>{ if(p!=null&&isFinite(p)) out.push({id,lab,f,k,p}); };
  [["D>0","1 · "+H,u.x[0]],["D=0","X · pareggio",u.x[1]],["D<0","2 · "+A,u.x[2]]].forEach(([id,l,p])=>add(id,l,"esito","esito",p));
  [["D>-1","1X · "+H+" o pareggio",u.dc[0]],["D!0","12 · niente pareggio",u.dc[1]],["D<1","X2 · "+A+" o pareggio",u.dc[2]]].forEach(([id,l,p])=>add(id,l,"esito","esito",p));
  (u.ou||[]).filter(r=>r[0]<=3.5).forEach(([l,p])=>{ add("T>"+l,"Over "+nl(l)+" gol","gol","over",p); add("T<"+l,"Under "+nl(l)+" gol","gol","under",1-p); });
  add("M>0.5","Goal (entrambe segnano)","gg","gg",u.gg); add("M<0.5","No goal","gg","gg",1-u.gg);
  [[1,3],[2,4]].forEach(([a,b])=>add(`T:${a}-${b}`,`Multigol ${a}-${b}`,"gol","mg",sp(`T:${a}-${b}`)));
  [["H",H,"sqh"],["A",A,"sqa"]].forEach(([v,n,f])=>[0.5,1.5].forEach(l=>{ add(`${v}>${l}`,`${n} Over ${nl(l)} gol`,f,"over",sp(`${v}>${l}`)); add(`${v}<${l}`,`${n} Under ${nl(l)} gol`,f,"under",sp(`${v}<${l}`)); }));
  if(u.cor&&u.cor.tot) u.cor.tot.forEach(([l,p])=>{ add(`C>${l}`,`Corner Over ${nl(l)}`,"cor","cor",p); add(`C<${l}`,`Corner Under ${nl(l)}`,"cor","cor",1-p); });
  out.forEach(c=>{ const L=typeof olPre==="function"?olPre(u,c.id):null; if(L&&L.q){ c.q=+L.q; c.qb=L.b||""; c.qs="The Odds API"; } else { const q=typeof slipPre==="function"?slipPre(u,c.id):null; if(q){ c.q=q; c.qs="football-data.co.uk"; } }
    if(c.q) c.ev=c.p*c.q-1; });
  return out; }
/* prossima giornata per campionato: tra i turni con partite non ancora iniziate e almeno metà delle partite di un turno completo
   (esclude i recuperi isolati), quello con il primo calcio d'inizio; tutte le sue partite non iniziate, anche su più giorni */
function bTopRounds(){ if(BTOP.rd) return BTOP.rd; const now=Date.now(), R={};
  BT5.forEach(l=>{ const L=BD.L[l]; if(!L) return; const full=Math.floor(((L.rat||[]).length||20)/2); const g={};
    Object.values(BD.U).forEach(u=>{ if(+u.lid!==l||u.rd==null) return; (g[u.rd]=g[u.rd]||[]).push(u); });
    const ok=Object.entries(g).map(([rd,us])=>({rd:+rd,us,up:us.filter(u=>+new Date(u.t)>now)})).filter(x=>x.up.length&&x.us.length>=Math.ceil(full/2));
    ok.sort((a,b)=>Math.min(...a.up.map(u=>+new Date(u.t)))-Math.min(...b.up.map(u=>+new Date(u.t))));
    const x=ok[0]; if(!x) return; const ts=x.up.map(u=>+new Date(u.t)); R[l]={rd:x.rd,n:x.up.length,tot:x.us.length,from:Math.min(...ts),to:Math.max(...ts)}; });
  return BTOP.rd=R; }
function bTopRdTxt(){ const R=bTopRounds(); const dd=t=>new Date(t).toLocaleDateString("it-IT",{...tz,day:"numeric",month:"short"});
  if(BTOP.l!=="all"){ const r=R[BTOP.l]; return r?`<b>Prossima giornata</b> · ${esc(bLname(BTOP.l))} G${r.rd} · ${dd(r.from)}${dd(r.to)!==dd(r.from)?"–"+dd(r.to):""} · ${r.n} partite${r.n<r.tot?` (${r.tot-r.n} già iniziate o giocate)`:""}`:`<b>Prossima giornata</b> · n.d.`; }
  return `<b>Prossima giornata</b> · `+BT5.filter(l=>R[l]).map(l=>`${esc(bLname(l))} G${R[l].rd}`).join(" · "); }
function bTopCalc(k){ k=k||BTOP.k; if(BTOP.c[k]) return BTOP.c[k]; const now=Date.now(), end=now+BT_DAYS*864e5; const M=[], picks=[]; let nCand=0, nJunk=0;
  const RD=bTopRounds(); Object.entries(BD.U).forEach(([mid,u])=>{ if(!BT5.includes(+u.lid)) return; const R=RD[u.lid]; if(!R||u.rd!==R.rd||!(+new Date(u.t)>now)) return; M.push({mid,u});
    const cs=bTopCands(mid,u).filter(c=>k==="all"||c.k===k); nCand+=cs.length; const ok=cs.filter(c=>{ const j=c.p>BT_PMAX||(c.q&&c.q<BT_QMIN); if(j) nJunk++; return !j; }).sort((a,b)=>b.p-a.p);
    const fam=new Set(); let n=0; for(const c of ok){ if(n>=(k==="gg"?1:BT_PER)) break; if(k==="all"){ if(fam.has(c.f)) continue; fam.add(c.f); } n++; picks.push(Object.assign({mid,u},c)); } });
  picks.sort((a,b)=>b.p-a.p||(+new Date(a.u.t))-(+new Date(b.u.t)));
  const cov={}; M.forEach(({u})=>{ const l=u.lid; cov[l]=cov[l]||{n:0,live:0}; cov[l].n++; if(u.odds&&(u.odds.live||u.odds.x)) cov[l].live++; });
  return BTOP.c[k]={picks,M,cov,nCand,nJunk}; }
function bTopSet(v){ BTOP.l=String(v); bTopRe(); }
function bTopK(v){ BTOP.k=String(v); bTopRe(); }
function bTopRe(){ const g=document.getElementById("btoprd"); if(g) g.innerHTML=bTopRdTxt(); const e=document.getElementById("btopl"); if(e) e.innerHTML=bTopList(); const n=document.getElementById("btopn"); if(n) n.innerHTML=bTopNote(); }
function bTopList(){ const C=bTopCalc(); const all=C.picks.filter(r=>BTOP.l==="all"||String(r.u.lid)===BTOP.l), P=all.slice(0,BT_N);
  if(!P.length) return `<div class="small" style="padding:10px 0">Nessuna giocata valida per questa scelta nella prossima giornata.</div>`;
  const pc=x=>(x*100).toLocaleString("it-IT",{maximumFractionDigits:0})+"%";
  return (P.length<BT_N?`<div class="small muted" style="padding:4px 0 2px">${P.length} giocate valide (meno di ${BT_N}).</div>`:"")+P.map((r,i)=>{ const u=r.u, d=new Date(u.t); const on=typeof slipHas==="function"&&slipHas(r.mid,r.id);
    const lab=`${r.lab} (${tName(u.h)} – ${tName(u.a)})`;
    const odd=r.q?`<i class="tq" title="Migliore quota reale (${esc(r.qs)}${r.qb?" · "+esc(r.qb):""})">reale ${q2(r.q)}</i>${r.ev!=null?`<i class="tev ${r.ev>=0.05?"v":r.ev>=0?"z":"n"}">EV ${r.ev>=0?"+":"−"}${Math.abs(r.ev*100).toLocaleString("it-IT",{maximumFractionDigits:0})}%</i>`:""}`:`<i class="tq eq" title="Quota equa del modello = 1/probabilità (nessuna quota reale)">equa ${fo(r.p)}</i>`;
    return `<div class="t5r${on?" on":""}"><a class="t5a" href="#/m/${r.mid}/pron"><span class="t5n">${i+1}</span><span class="t5m"><b class="ell">${esc(r.lab)}</b><span class="ell">${esc(tName(u.h))} – ${esc(tName(u.a))}</span><small class="ell">${esc(bLname(u.lid))} · ${d.toLocaleDateString("it-IT",{...tz,weekday:"short",day:"2-digit",month:"2-digit"})} ${d.toLocaleTimeString("it-IT",{...tz,hour:"2-digit",minute:"2-digit"})}</small></span><span class="t5p"><b>${pc(r.p)}</b>${odd}</span></a><button type="button" class="t5add${on?" on":""}" data-t5="${r.mid}|${esc(r.id)}" data-lab="${esc(lab)}" aria-pressed="${on}" aria-label="${on?"Togli dalla schedina":"Aggiungi alla schedina"}: ${esc(lab)}" onclick="bTopTog(this)"><span class="t5pl" aria-hidden="true">+</span><span class="t5ck" aria-hidden="true">✓</span></button></div>`; }).join(""); }
/* aggiunta esplicita alla schedina: + / ✓, blocco delle selezioni incompatibili della stessa partita (probabilità congiunta ≈ 0) */
function bTopSync(){ document.querySelectorAll(".t5add[data-t5]").forEach(b=>{ const [mid,...r]=b.dataset.t5.split("|"); const on=slipHas(mid,r.join("|")); b.classList.toggle("on",on); b.setAttribute("aria-pressed",on); b.closest(".t5r").classList.toggle("on",on); }); }
function bTopTog(b){ const [mid,...r]=b.dataset.t5.split("|"), id=r.join("|"), lab=b.dataset.lab||"";
  if(!slipHas(mid,id)){ const same=SLIP.sel.filter(s=>s.mid===String(mid));
    if(same.length){ const j=sProb(mid,same.map(s=>s.id).concat(id)); if(j&&j.p!=null&&j.p<0.005){ slipToast("In conflitto con «"+same.map(s=>s.lab.replace(/ \(.*\)$/,"")).join(", ")+"»: stessa partita"); return; } }
    slipTog(mid,id,lab); bTopSync(); if(same.length) slipToast("Aggiunta · stessa partita: in schedina la probabilità congiunta"); return; }
  slipTog(mid,id,lab); bTopSync(); }
window.addEventListener("hashchange",()=>{ if(location.hash.startsWith("#/bet")) setTimeout(bTopSync,0); });
function bTopNote(){ const C=bTopCalc(); const nLive=Object.values(C.cov).reduce((a,c)=>a+c.live,0), lgLive=Object.keys(C.cov).filter(l=>C.cov[l].live);
  const k=BTOP.k, per=k==="all"?`Al massimo ${BT_PER} giocate per partita, di mercati diversi.`:(k==="gg"?"Una sola giocata per partita (Goal e No goal si escludono).":`Al massimo ${BT_PER} linee per partita.`);
  const mk=k==="all"?"1X2, doppia chance, Over/Under 0,5–3,5, Goal/No goal, Multigol 1-3 e 2-4, gol di squadra Over/Under 0,5 e 1,5, corner totali Over/Under 7,5–12,5":(BTK.find(x=>x[0]===k)||[])[2];
  const rq=k==="all"||k==="esito"||k==="over"||k==="under";
  return `Mercati: ${mk}. Esclusi gli esiti quasi scontati: probabilità oltre il ${Math.round(BT_PMAX*100)}% o quota reale sotto ${q2(BT_QMIN)}. ${per} <b>reale</b> = migliore quota bookmaker (The Odds API: solo 1X2 e Over/Under gol totali), con EV = probabilità × quota − 1; <b>equa</b> = quota equa del modello (1/probabilità), mostrata dove la quota reale manca${rq?"":" (per questo mercato non ci sono quote reali)"}. ${k==="cor"?"Corner: modello binomiale negativo sulle medie corner per squadra (FotMob); nel backtest batte la baseline ingenua. ":""}Cartellini e falli non sono inclusi: nel backtest il modello cartellini non batte la baseline ingenua. Quote reali oggi: ${nLive} partite su ${C.M.length}${lgLive.length?` (${lgLive.map(bLname).join(", ")})`:""}.`; }
function bTop(){ if(!BD) return ""; const C=bTopCalc("all"); const lids=BT5.filter(l=>C.cov[l]);
  return `<div class="card"><h3>Le 50 giocate più probabili</h3><div class="small" style="margin:2px 0 10px">Giocate singole ordinate per <b>probabilità di vincita</b> del modello, partite della prossima giornata di ogni campionato (escluse quelle già iniziate). Tocca <b>+</b> per aggiungere la giocata alla schedina (diventa ✓; tocca di nuovo per toglierla), la riga per aprire la partita.</div>
   <div class="small t5rd" id="btoprd">${bTopRdTxt()}</div><div class="t5l" id="btopl">${bTopList()}</div>
   <div class="small bsrc" id="btopn" style="margin-top:10px">${bTopNote()}</div></div>
   <div class="card rg"><b>Stime del modello, non certezze.</b> Le probabilità vengono dal modello Poisson/Dixon-Coles (corner: binomiale negativa) e possono sbagliare: una giocata all'85% perde in media 3 volte su 20, e più giocate in multipla si moltiplicano. 18+ · Gioca responsabilmente · Telefono Verde 800 558 822.</div>`; }

/* ===================== Fase 4 · Scommesse: titolo-selettore + un solo foglio «Filtri» ===================== */
const BSO=[["t","Orario"],["ev","Valore (edge) · solo con quote"],["fav","Favorita più netta"],["bal","Partite più equilibrate"],["lam","Più gol attesi"],["o25","Prob. Over 2,5"],["gg","Prob. Goal"],["cor","Più corner attesi"],["card","Più cartellini attesi"]];
const BSTR=[["net","Netto"],["att","Attacco"],["def","Difesa (meno è meglio)"],["cor","Corner a favore"],["cora","Corner concessi"],["card","Cartellini"],["sp","Piazzati"]];
function bAggTxt(){ try{ return "agg. "+new Date(BD.agg.replace(" ","T")+":00Z").toLocaleString("it-IT",{...tz,day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}); }catch(e){ return ""; } }
function bDays(){ const U=Object.entries(BD.U).map(([id,u])=>u).filter(u=>BTS.lid==="all"?scopeIds(SCOPE).includes(+u.lid):String(u.lid)===BTS.lid);
  return [...new Set(U.map(u=>new Date(u.t).toLocaleDateString("sv-SE",tz)))].sort(); }
function bSecNow(){ const h=location.hash.replace(/^#\/?/,"").split("/"); if(h[0]==="schedina") return "slip"; const c=SEGS.bet||"list"; return BET_V.some(x=>x[0]===c)?c:"list"; }
function bStrDef(){ return BTS.lid!=="all"&&BD.L[BTS.lid]?BTS.lid:String(D.L[0].id); }
function bTopLids(){ const C=bTopCalc("all"); return {C,lids:BT5.filter(l=>C.cov[l])}; }
/* definizioni dei filtri per sezione: [chiave, titolo, icona, valore, valore-predefinito, opzioni html, etichetta] */
function bfDefs(sec){
  const opt=(arr,cur)=>arr.map(([v,l,d])=>`<option value="${esc(v)}"${d?` data-desc="${esc(d)}"`:""} ${String(cur)===String(v)?"selected":""}>${esc(l)}</option>`).join("");
  const lab=(arr,cur)=>(arr.find(x=>String(x[0])===String(cur))||arr[0])[1];
  const lgLab=v=>v==="all"?`Tutti · ${scopeName(SCOPE)}`:bLname(v);
  if(sec==="list"){ const days=bDays().map(d=>[d,new Date(d+"T12:00:00").toLocaleDateString("it-IT",{weekday:"short",day:"2-digit",month:"2-digit"})]), D0=[["","Tutti i giorni"],...days];
    return [["lid","Campionato","trophy",BTS.lid,"all",bLeagueOpts(BTS.lid,true),lgLab(BTS.lid)],
      ["mk","Mercato","ticket",BTS.mk,"x",opt(BMK,BTS.mk),lab(BMK,BTS.mk)],
      ["day","Giorno","cal",BTS.day,"",opt(D0,BTS.day),lab(D0,BTS.day)],
      ["sort","Ordina per","sort",BTS.sort,"t",opt(BSO,BTS.sort),lab(BSO,BTS.sort)]]; }
  if(sec==="top"){ const {C,lids}=bTopLids(); const L0=[["all","Tutti i top 5"],...lids.map(l=>[String(l),bLname(l),`${C.cov[l].n} partite · quote reali ${C.cov[l].live}`])];
    return [["tk","Tipo di giocata","ticket",BTOP.k,"all",opt(BTK,BTOP.k),lab(BTK,BTOP.k)],
      ["tl","Campionato","trophy",BTOP.l,"all",opt(L0,BTOP.l),lab(L0,BTOP.l)]]; }
  if(sec==="str"){ const rl=BTS.rl&&BD.L[BTS.rl]&&scopeOf(BTS.rl)===SCOPE?BTS.rl:bStrDef();
    return [["rl","Campionato","trophy",rl,bStrDef(),bLeagueOpts(rl,false),bLname(rl)],["rs","Ordina per","sort",BTS.rs,"net",opt(BSTR,BTS.rs),lab(BSTR,BTS.rs)]]; }
  if(sec==="met") return [["lid","Campionato","trophy",BTS.lid,"all",bLeagueOpts(BTS.lid,true),lgLab(BTS.lid)]];
  return []; }
function bfActive(sec){ return bfDefs(sec).filter(d=>String(d[3])!==String(d[4])); }
function bfHash(){ const t=SEGS.bet||"list"; return "#/bet/"+(BTS.lid==="all"?"":BTS.lid)+"/"+t; }
function bfSet(k,v){
  if(k==="lid"){ BTS.lid=String(v); BTS.day=""; BTS.rl=null; try{ history.replaceState(history.state,"",bfHash()); }catch(e){} viewBets(null); }
  else if(k==="mk"||k==="sort"||k==="day"){ BTS[k]=v; viewBets(null); }
  else if(k==="rl"||k==="rs"){ BTS[k]=v; viewBets(null); }
  else if(k==="tk"){ bTopK(v); }
  else if(k==="tl"){ bTopSet(v); }
  bfSync(); bfBody(); }
function bfReset(){ const sec=bSecNow(); bfDefs(sec).forEach(d=>{ const k=d[0], v=d[4]; if(String(d[3])===String(v)) return;
    if(k==="lid"){ BTS.lid="all"; BTS.day=""; BTS.rl=null; } else if(k==="mk"||k==="sort"||k==="day"||k==="rs") BTS[k]=v; else if(k==="rl") BTS.rl=null; else if(k==="tk") BTOP.k=v; else if(k==="tl") BTOP.l=v; });
  try{ history.replaceState(history.state,"",bfHash()); }catch(e){}
  if(sec==="top") bTopRe(); else viewBets(null);
  bfSync(); bfBody(); }
/* testata: titolo = sezione ▾ (apre il foglio Sezione) + pulsante unico «Filtri» */
function bfTitle(cur){ const c=BET_V.find(x=>x[0]===cur)||BET_V[0]; return hubTitle(c[1],"Scommesse · "+(BD?bAggTxt():"pronostici del modello"),`<select aria-label="Sezione" onchange="betSec(this.value)">${BET_V.map(([k,l,ic,d])=>`<option value="${k}" data-ic="${ic}" data-desc="${esc(d||"")}" ${k===cur?"selected":""}>${esc(l)}</option>`).join("")}</select>`); }
function bfBtn(sec){ const defs=BD?bfDefs(sec):[]; if(!defs.length) return "";
  const act=defs.filter(d=>String(d[3])!==String(d[4])); const sum=act.length?act.map(d=>d[6]).join(" · "):"Nessun filtro";
  return `<button type="button" class="bfbtn${act.length?" has":""}" onclick="bfOpen()" aria-haspopup="dialog">${ico("sliders","bfi")}<span class="bfw"><b>Filtri${act.length?` <i class="bfn">${act.length}</i>`:""}</b><small class="ell">${esc(sum)}</small></span><span class="secchev">▾</span></button>`; }
function bfSync(){ const sec=bSecNow(); const nav=document.getElementById("leagues"), hs=document.getElementById("hubsec"); if(!nav||!hs||SECTION!=="scommesse"||!/^#\/?(bet|schedina)(\/|$)/.test(location.hash)) return;
  const t=nav.querySelector(".hubn span"); const c=BET_V.find(x=>x[0]===sec)||BET_V[0]; if(t) t.textContent=c[1];
  const s=nav.querySelector("select"); if(s) s.value=sec;
  hs.innerHTML=bfBtn(sec); if(typeof bnavUpdate==="function") bnavUpdate(); }
function bfBody(){ const m=document.getElementById("bfsheet"); if(!m||!m.classList.contains("open")&&!m.dataset.keep) return; const sec=bSecNow(); const defs=bfDefs(sec); const n=bfActive(sec).length;
  const c=BET_V.find(x=>x[0]===sec)||BET_V[0];
  m.querySelector(".bfb").innerHTML=defs.map(d=>dsel(d[1],d[2],d[6],`<select aria-label="${esc(d[1])}" onchange="bfSet('${d[0]}',this.value)">${d[5]}</select>`,"full")).join("")+(sec==="met"?`<div class="small bfnote">Il backtest mostra un campionato alla volta; «Tutti» è la somma del gruppo.</div>`:"");
  m.querySelector(".bfr").disabled=!n; m.querySelector(".bfr").textContent=n?`Azzera filtri (${n})`:"Nessun filtro attivo"; m.querySelector(".bft").textContent="Filtri · "+c[1]; }
function bfOpen(){ if(!BD||!bfDefs(bSecNow()).length) return; let m=document.getElementById("bfsheet");
  if(!m){ m=document.createElement("div"); m.id="bfsheet"; m.className="ssheet bfsheet"; m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.setAttribute("aria-label","Filtri"); m.tabIndex=-1;
    m.innerHTML=`<div class="ssh"><i class="ssgrab"></i><div class="ssht"><b class="bft">Filtri</b><button type="button" class="burger" onclick="bfClose()" aria-label="Chiudi">&#10005;</button></div></div><div class="ssb bfb"></div><div class="bff"><button type="button" class="bfr" onclick="bfReset()">Azzera filtri</button><button type="button" class="bfd" onclick="bfClose()">Fatto</button></div>`;
    document.body.appendChild(m); const k=document.createElement("div"); k.id="bfmask"; k.className="dmask bfmask"; k.onclick=()=>bfClose(); document.body.appendChild(k); }
  m.dataset.keep="1"; bfBody(); document.body.classList.add("bfopen");
  requestAnimationFrame(()=>{ m.classList.add("open"); document.getElementById("bfmask").classList.add("open"); });
  ovPush("bf",()=>bfShut()); }
function bfShut(){ ovForget("bf"); const m=document.getElementById("bfsheet"); if(m){ m.classList.remove("open"); delete m.dataset.keep; } const k=document.getElementById("bfmask"); if(k) k.classList.remove("open"); document.body.classList.remove("bfopen"); }
function bfClose(){ if(ovIs("bf")) ovClose("bf"); else bfShut(); }
