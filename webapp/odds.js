"use strict";
/* Quote bookmaker reali (The Odds API, data/odds_live.js) unite ai pronostici del modello.
   Nessuna quota inventata: dove l'API non copre un mercato si mostra solo la quota equa del modello (etichettata). */
let OL=window.ODDS_LIVE||null;
function olDevig(q){ const s=q.reduce((a,x)=>a+1/x,0); return [q.map(x=>Math.round(1/x/s*1e4)/1e4), Math.round((s-1)*1e4)/1e4]; }
function olMerge(){ if(!OL||!OL.M||typeof BD==="undefined"||!BD) return 0; let n=0;
  for(const [mid,o] of Object.entries(OL.M)){ const u=BD.U[mid]; if(!u) continue; n++;
    const od=Object.assign({},u.odds&&u.odds.src&&!u.odds.live?{ah:u.odds.ah}:{}); od.src="The Odds API"; od.live=1; od.at=o.at; od.bk=o.bk; od.nbk=o.n;
    if(o.x){ const [imp,mg]=olDevig(o.x.avg); od.x={avg:o.x.avg,max:o.x.max,mb:o.x.mb,n:o.x.n,imp,mg,ev:u.x.map((p,i)=>Math.round((p*o.x.avg[i]-1)*1e4)/1e4),evmax:u.x.map((p,i)=>Math.round((p*o.x.max[i]-1)*1e4)/1e4)}; }
    od.ouL={};
    for(const [ln,v] of Object.entries(o.ou||{})){ const l=+ln; const r=(u.ou||[]).find(z=>z[0]===l); if(!r) continue; const p=r[1]; const [imp,mg]=olDevig(v.avg);
      od.ouL[l]={line:l,avg:v.avg,max:v.max,mb:v.mb,n:v.n,imp,mg,ev:[p*v.avg[0]-1,(1-p)*v.avg[1]-1],evmax:[p*v.max[0]-1,(1-p)*v.max[1]-1]}; }
    if(od.ouL[2.5]) od.ou25=od.ouL[2.5];
    if(od.ah===undefined) delete od.ah;
    u.odds=od; }
  return n; }
function olAt(iso){ if(!iso) return "n.d."; const d=new Date(iso); return d.toLocaleDateString("it-IT",{timeZone:"Europe/Rome",day:"2-digit",month:"2-digit"})+" "+d.toLocaleTimeString("it-IT",{timeZone:"Europe/Rome",hour:"2-digit",minute:"2-digit"}); }
function olStamp(){ if(!OL) return `Quote bookmaker in tempo reale: non disponibili.`; const n=Object.keys(OL.M||{}).length;
  return `Quote bookmaker: <b>The Odds API</b> (regione EU, ${n} partite) · aggiornate ${olAt(OL.agg)} (ora di Roma)`; }
/* scheda partita: card con migliore e media */
function olCard(u){ const od=u.odds; if(!od||!od.live) return "";
  const row=(lab,p,avg,mx,mb,ev,evm)=>`<tr class="${evm!=null&&evm>=0.05?"olv":""}"><td class="ell">${esc(lab)}</td><td>${bpc(p)}<small>eq ${fo(p)}</small></td><td><b>${q2(mx)}</b><small class="ell">${esc(mb||"")}</small><small>media ${q2(avg)}</small></td><td>${evc(evm)}${evc(ev)?`<small>media ${(ev>=0?"+":"")+(ev*100).toLocaleString("it-IT",{maximumFractionDigits:1})}%</small>`:""}</td></tr>`;
  const x=od.x, o=od.ouL||{}; const H=tName(u.h), A=tName(u.a); let rows="";
  if(x) rows+=["1 · "+H,"X · pareggio","2 · "+A].map((l,i)=>row(l,u.x[i],x.avg[i],x.max[i],x.mb[i],x.ev[i],x.evmax[i])).join("");
  Object.keys(o).map(Number).sort((a,b)=>a-b).filter(l=>Math.abs(l*2%2-1)<1e-9).forEach(l=>{ const v=o[l], p=(u.ou.find(z=>z[0]===l)||[])[1]; const ln=String(l).replace(".",",");
    rows+=row("Over "+ln,p,v.avg[0],v.max[0],v.mb[0],v.ev[0],v.evmax[0])+row("Under "+ln,1-p,v.avg[1],v.max[1],v.mb[1],v.ev[1],v.evmax[1]); });
  return `<div class="card olc"><h3>Quote bookmaker <span class="muted">vs modello</span></h3><div><table class="olt"><tr><th>Esito</th><th>Modello</th><th>Quota</th><th>EV</th></tr>${rows}</table></div>
   <div class="small bsrc">Fonte: The Odds API · ${od.nbk} bookmaker (regione EU) · aggiornate ${olAt(od.at)} (ora di Roma). Quota = migliore tra i bookmaker (sotto: chi la offre e la media). EV = probabilità del modello × quota − 1, sulla migliore (sotto: sulla media). <span class="olvk">Evidenziate</span> le quote con EV ≥ +5%. Margine 1X2 medio: ${x?bpc(x.mg):"n.d."}.</div></div>`; }
/* schedina: quota migliore disponibile per 1X2 e Over/Under */
function olPre(u,id){ const od=u&&u.odds; if(!od||!od.live) return null; const m={"D>0":0,"D=0":1,"D<0":2}[id];
  if(m!=null&&od.x) return {q:od.x.max[m],b:od.x.mb[m]};
  const t=/^T([<>])(\d+(?:\.\d+)?)$/.exec(id); if(t&&od.ouL&&od.ouL[+t[2]]){ const v=od.ouL[+t[2]], k=t[1]===">"?0:1; return {q:v.max[k],b:v.mb[k]}; }
  return null; }

olMerge();
