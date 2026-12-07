"use strict";
/* ===== Scommesse · mercati combinati (dalla matrice del punteggio) e Schedina =====
   Selezione = congiunzione di condizioni atomiche "VAR op valore" separate da "&":
   T gol totali, H gol casa, A gol ospite, D = H − A, M = min(H, A) (GG/NG), HTD/HTT intervallo, C/CH/CA corner, K/KH/KA cartellini.
   op: > < = ! (diverso) e ":" (intervallo a-b inclusi). */
const CB=window.COMBO||null; const SMAX=10;
function sMx(u){ if(u._M) return u._M; const rho=(BD.par&&BD.par.rho)!=null?BD.par.rho:-0.08, lh=u.lam[0], la=u.lam[1];
  const po=l=>{ const a=[]; let x=Math.exp(-l); for(let k=0;k<=SMAX;k++){ a.push(x); x*=l/(k+1); } return a; };
  const ph=po(lh), pa=po(la); const M=ph.map(x=>pa.map(y=>x*y)); M[0][0]*=1-lh*la*rho; M[0][1]*=1+lh*rho; M[1][0]*=1+la*rho; M[1][1]*=1-rho;
  let s=0; M.forEach(r=>r.forEach(x=>s+=x)); M.forEach(r=>r.forEach((x,j)=>r[j]=x/s)); return u._M=M; }
function sHalf(u){ if(!CB||!CB.ht_ok) return null; return (CB.s&&CB.s[u.lid])||CB.s_pool||null; }
const SBIN=[]; for(let n=0;n<=SMAX;n++){ SBIN[n]=[]; for(let k=0;k<=n;k++) SBIN[n][k]=k===0||k===n?1:SBIN[n-1][k-1]+SBIN[n-1][k]; }
function sAtoms(id){ return id.split("&").map(a=>{ const m=a.match(/^([A-Z]+)([<>=!:])(.+)$/); if(!m) return null; let [,v,op,x]=m; if(op===":"){ const [lo,hi]=x.split("-").map(Number); return {v,op,lo,hi}; } return {v,op,x:+x}; }).filter(Boolean); }
function sTest(at,val){ const x=at.x; switch(at.op){ case ">": return val>x; case "<": return val<x; case "=": return val===x; case "!": return val!==x; case ":": return val>=at.lo&&val<=at.hi; } return false; }
const S_MV=new Set(["T","H","A","D","M"]), S_HV=new Set(["HTD","HTT","HTH","HTA"]);
function sVal(v,s){ switch(v){ case "T": return s.i+s.j; case "H": return s.i; case "A": return s.j; case "D": return s.i-s.j; case "M": return Math.min(s.i,s.j);
  case "HTD": return s.a-s.b; case "HTT": return s.a+s.b; case "HTH": return s.a; case "HTA": return s.b; case "C": return s.ch+s.ca; case "CH": return s.ch; case "CA": return s.ca; case "K": return s.kh+s.ka; case "KH": return s.kh; case "KA": return s.ka; } return NaN; }
/* NB/Poisson pmf per corner e cartellini (stessi parametri del modello del server) */
function sPmf(mu,r){ const a=[]; if(!r||r>200){ let x=Math.exp(-mu); for(let k=0;k<60;k++){ a.push(x); x*=mu/(k+1); } return a; }
  const p=r/(r+mu); const lg=x=>{ let s=0; /* lgamma (Lanczos) */ const g=7,c=[0.99999999999980993,676.5203681218851,-1259.1392167224028,771.32342877765313,-176.61502916214059,12.507343278686905,-0.13857109526572012,9.9843695780195716e-6,1.5056327351493116e-7]; x-=1; let t=c[0]; for(let i=1;i<9;i++) t+=c[i]/(x+i); const tt=x+g+0.5; return 0.5*Math.log(2*Math.PI)+(x+0.5)*Math.log(tt)-tt+Math.log(t); };
  for(let k=0;k<60;k++) a.push(Math.exp(lg(k+r)-lg(r)-lg(k+1)+r*Math.log(p)+k*Math.log(1-p))); return a; }
function sRng(seed){ let a=seed>>>0||1; return ()=>{ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
function sHash(s){ let h=2166136261; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); } return h>>>0; }
function sDraw(cdf,r){ let lo=0,hi=cdf.length-1; while(lo<hi){ const m=(lo+hi)>>1; if(cdf[m]<r) lo=m+1; else hi=m; } return lo; }
const SCACHE={};
/* probabilità congiunta di tutte le condizioni (stessa partita): esatta sulla matrice (con ripartizione binomiale dei gol nei tempi), Monte Carlo 20 000 se servono corner/cartellini */
function sProb(mid,ids){ const u=BD&&BD.U[mid]; if(!u) return null; const key=mid+"|"+ids.slice().sort().join("|"); if(key in SCACHE) return SCACHE[key];
  const ats=ids.flatMap(sAtoms); if(!ats.length) return null; const M=sMx(u);
  const needH=ats.some(a=>S_HV.has(a.v)), needX=ats.some(a=>!S_MV.has(a.v)&&!S_HV.has(a.v));
  const s=needH?sHalf(u):null; if(needH&&s==null) return SCACHE[key]=null;
  if(ats.some(a=>/^C/.test(a.v))&&!u.cor) return SCACHE[key]=null; if(ats.some(a=>/^K/.test(a.v))&&!u.card) return SCACHE[key]=null;
  let P=0;
  if(!needX){ const st={i:0,j:0,a:0,b:0};
    for(let i=0;i<=SMAX;i++) for(let j=0;j<=SMAX;j++){ const m=M[i][j]; if(m<1e-9) continue; st.i=i; st.j=j;
      if(!needH){ if(ats.every(a=>sTest(a,sVal(a.v,st)))) P+=m; continue; }
      for(let a=0;a<=i;a++){ const pa=SBIN[i][a]*Math.pow(s,a)*Math.pow(1-s,i-a); for(let b=0;b<=j;b++){ st.a=a; st.b=b; if(ats.every(x=>sTest(x,sVal(x.v,st)))) P+=m*pa*SBIN[j][b]*Math.pow(s,b)*Math.pow(1-s,j-b); } } }
    return SCACHE[key]={p:P,m:"esatta"}; }
  const flat=[], cell=[]; let c=0; for(let i=0;i<=SMAX;i++) for(let j=0;j<=SMAX;j++){ c+=M[i][j]; flat.push(c); cell.push([i,j]); }
  const cdf=a=>{ let t=0; return a.map(x=>t+=x); };
  const ch=u.cor?cdf(sPmf(u.cor.e[0],u.cor.r)):null, ca=u.cor?cdf(sPmf(u.cor.e[1],u.cor.r)):null, kh=u.card?cdf(sPmf(u.card.e[0],u.card.r)):null, ka=u.card?cdf(sPmf(u.card.e[1],u.card.r)):null;
  const R=sRng(sHash(key)); const N=20000; let w=0; const st={};
  for(let n=0;n<N;n++){ const [i,j]=cell[sDraw(flat,R()*c)]; st.i=i; st.j=j;
    if(needH){ let a=0,b=0; for(let k=0;k<i;k++) if(R()<s) a++; for(let k=0;k<j;k++) if(R()<s) b++; st.a=a; st.b=b; }
    st.ch=ch?sDraw(ch,R()*ch[ch.length-1]):0; st.ca=ca?sDraw(ca,R()*ca[ca.length-1]):0; st.kh=kh?sDraw(kh,R()*kh[kh.length-1]):0; st.ka=ka?sDraw(ka,R()*ka[ka.length-1]):0;
    if(ats.every(a=>sTest(a,sVal(a.v,st)))) w++; }
  return SCACHE[key]={p:w/N,m:"Monte Carlo 20 000",se:Math.sqrt(w/N*(1-w/N)/N)}; }
/* ---------- Schedina (localStorage) ---------- */
function slipLoad(){ try{ const s=JSON.parse(localStorage.getItem("cs_slip")||"null"); if(s&&Array.isArray(s.sel)) return s; }catch(e){} return {sel:[],stake:10,sys:0}; }
let SLIP=slipLoad();
function slipSave(){ try{ localStorage.setItem("cs_slip",JSON.stringify(SLIP)); }catch(e){} slipBadge(); }
function slipHas(mid,id){ return SLIP.sel.some(s=>s.mid===String(mid)&&s.id===id); }
function slipPre(u,id){ const od=u.odds||{}; const m={"D>0":["x",0],"D=0":["x",1],"D<0":["x",2],"T>2.5":["ou25",0],"T<2.5":["ou25",1]}[id]; if(!m||!od[m[0]]||!od[m[0]].avg) return null; const q=od[m[0]].avg[m[1]]; return q?+q:null; }
function slipTog(mid,id,lab){ mid=String(mid); const i=SLIP.sel.findIndex(s=>s.mid===mid&&s.id===id);
  if(i>=0) SLIP.sel.splice(i,1); else { const u=BD.U[mid]; if(!u) return; const L=typeof olPre==="function"?olPre(u,id):null; const q=L?L.q:slipPre(u,id); SLIP.sel.push({mid,id,lab,q,qs:L?"oa":q?"fd":"",qb:L?L.b:"",t:u.t,h:u.h,a:u.a}); }
  slipSave(); document.querySelectorAll(`[data-sl="${mid}|${CSS.escape?CSS.escape(id):id}"]`).forEach(e=>e.classList.toggle("on",slipHas(mid,id))); slipToast(i>=0?"Rimossa dalla schedina":"Aggiunta alla schedina"); }
function slipToast(t){ let e=document.getElementById("sltoast"); if(!e){ e=document.createElement("div"); e.id="sltoast"; e.className="sltoast"; document.body.appendChild(e); } e.textContent=t; e.classList.add("on"); clearTimeout(e._t); e._t=setTimeout(()=>e.classList.remove("on"),1400); }
let SLBBAR_KEY=null;
function slipBadge(){ let b=document.getElementById("slbadge"); if(!b){ b=document.createElement("a"); b.id="slbadge"; b.className="slbadge"; b.href="#/schedina"; b.setAttribute("aria-label","Apri la schedina"); document.body.appendChild(b); }
  /* t171u: barra «Schedina» fissa sopra la navigazione, in tutte le pagine Scommesse tranne la schedina stessa */
  const show=(typeof SECTION!=="undefined"&&SECTION==="scommesse")&&!/^#\/?schedina(\/|$)/.test(location.hash);
  b.classList.toggle("on",show); document.body.classList.toggle("slb-on",show);
  const n=SLIP.sel.length;
  if(!n){ b.classList.add("empty"); SLBBAR_KEY=null;
    b.innerHTML=`<span class="slbi">${ico("ticket")}</span><span class="slbn"><b>Schedina vuota</b></span>`; return; }
  b.classList.remove("empty"); const {P,Q,QM,nf}=slipCalc(); const q=Q||QM;
  const key=[n,P,q,nf].join("|"); if(key===SLBBAR_KEY&&b.firstChild) return; SLBBAR_KEY=key;
  const ng=Object.keys(slipGroups()).length;
  b.innerHTML=`<span class="slbc">${n}</span><span class="slbn"><b>Schedina</b><small>${ng===1?"1 partita":ng+" partite"}</small></span>
   <span class="slbm"><small>Prob.</small><b>${P==null?"n.d.":bpc(P)}</b></span>${q?`<span class="slbm"><small>Quota${QM&&!Q&&nf?" mista":""}</small><b>${q2(q)}</b></span>`:""}<span class="slbar" aria-hidden="true">›</span>`;
  b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop"); }
document.addEventListener("DOMContentLoaded",()=>setTimeout(slipBadge,0)); setTimeout(slipBadge,300);
document.addEventListener("click",e=>{ const c=e.target.closest&&e.target.closest("[data-sl]"); if(!c) return; e.preventDefault(); e.stopPropagation(); const [mid,...r]=c.dataset.sl.split("|"); slipTog(mid,r.join("|"),c.dataset.lab||""); },true);
/* cella prezzo: probabilità + quota equa, tocca per aggiungere */
function sCell(mid,id,lab,p,short){ const on=slipHas(mid,id); return `<button class="slc${on?" on":""}" data-sl="${mid}|${esc(id)}" data-lab="${esc(lab)}" title="Tocca per aggiungere o togliere dalla schedina"><small>${esc(short||lab)}</small><b>${p==null?"n.d.":bpc(p)}</b><i>${p==null?"":fo(p)}</i></button>`; }
function sGrid(mid,items,cols){ return `<div class="slg" style="--c:${cols||3}">${items.map(([id,lab,short])=>{ const r=sProb(mid,[id]); return sCell(mid,id,lab,r&&r.p,short); }).join("")}</div>`; }
const SBASE=[["D>0","1"],["D=0","X"],["D<0","2"],["D>-1","1X"],["D!0","12"],["D<1","X2"]];
let SCB="D>0";
function sComboTab(mid){ const u=BD.U[mid]; if(!u) return ""; const H=tName(u.h), A=tName(u.a); const bl=(SBASE.find(b=>b[0]===SCB)||SBASE[0])[1];
  const lines=[0.5,1.5,2.5,3.5,4.5], MG=[[1,2],[1,3],[1,4],[1,5],[2,3],[2,4],[2,5],[3,4],[3,5],[3,6],[4,5],[4,6],[5,6]], MGT=[[1,2],[1,3],[1,4],[1,5],[2,3],[2,4],[2,5],[3,5],[4,6]];
  const nl=l=>String(l).replace(".",",");
  const base=`<div class="card"><h3>Combo con esito</h3><div style="margin-bottom:8px">${dsel("Esito","target",(SBASE.find(x=>x[0]===SCB)||SBASE[0])[1],`<select aria-label="Esito" onchange="SCB=this.value;viewMatch('${mid}','combo')">${SBASE.map(([id,l])=>`<option value="${id}" ${id===SCB?"selected":""}>${l}</option>`).join("")}</select>`,"full")}</div>
   <div class="small">Esito scelto: <b>${bl}</b> (${bl==="1"?esc(H):bl==="2"?esc(A):bl==="X"?"pareggio":"doppia chance"}). Ogni cella = probabilità congiunta dalla matrice del punteggio e quota equa (1/p). Tocca per aggiungere alla schedina.</div></div>`;
  const ou=`<div class="card"><h3>${bl} + Over/Under</h3>${sGrid(mid,lines.flatMap(l=>[[`${SCB}&T>${l}`,`${bl} + Over ${nl(l)}`,`Over ${nl(l)}`],[`${SCB}&T<${l}`,`${bl} + Under ${nl(l)}`,`Under ${nl(l)}`]]),2)}</div>`;
  const gg=`<div class="card"><h3>${bl} + Goal/No goal</h3>${sGrid(mid,[[`${SCB}&M>0.5`,`${bl} + GG`,"Goal"],[`${SCB}&M<0.5`,`${bl} + NG`,"No goal"]],2)}</div>`;
  const mgc=`<div class="card"><h3>${bl} + Multigol</h3>${sGrid(mid,MGT.map(([a,b])=>[`${SCB}&T:${a}-${b}`,`${bl} + Multigol ${a}-${b}`,`${a}-${b}`]),3)}</div>`;
  const mg=`<div class="card"><h3>Multigol totale</h3>${sGrid(mid,MG.map(([a,b])=>[`T:${a}-${b}`,`Multigol ${a}-${b}`,`${a}-${b}`]),3)}</div>`;
  const mgh=`<div class="card"><h3>Multigol ${esc(H)}</h3>${sGrid(mid,[[1,2],[1,3],[1,4],[1,5],[2,3],[2,4],[2,5],[3,5]].map(([a,b])=>[`H:${a}-${b}`,`Multigol ${H} ${a}-${b}`,`${a}-${b}`]),4)}</div>`;
  const mga=`<div class="card"><h3>Multigol ${esc(A)}</h3>${sGrid(mid,[[1,2],[1,3],[1,4],[1,5],[2,3],[2,4],[2,5],[3,5]].map(([a,b])=>[`A:${a}-${b}`,`Multigol ${A} ${a}-${b}`,`${a}-${b}`]),4)}</div>`;
  const ex=`<div class="card"><h3>Gol totali esatti</h3>${sGrid(mid,[0,1,2,3,4,5].map(k=>[`T=${k}`,`Gol totali ${k}`,String(k)]).concat([["T>5.5","Gol totali 6+","6+"]]),4)}</div>`;
  const ts=`<div class="card"><h3>Segna / porta inviolata</h3>${sGrid(mid,[["H>0.5",`${H} segna`,`${H} segna`],["A>0.5",`${A} segna`,`${A} segna`],["A=0",`${H} porta inviolata`,`${H} inviolata`],["H=0",`${A} porta inviolata`,`${A} inviolata`],["D>0&A=0",`${H} vince a zero`,`${H} vince a zero`],["D<0&H=0",`${A} vince a zero`,`${A} vince a zero`]],2)}</div>`;
  const mr=`<div class="card"><h3>Margine di vittoria</h3>${sGrid(mid,[["D=1",`${H} di 1`,`${H} +1`],["D=2",`${H} di 2`,`${H} +2`],["D>2.5",`${H} di 3+`,`${H} +3`],["D=0","Pareggio","X"],["D=-1",`${A} di 1`,`${A} +1`],["D=-2",`${A} di 2`,`${A} +2`],["D<-2.5",`${A} di 3+`,`${A} +3`]],3)}</div>`;
  const s=sHalf(u); const htl=x=>x==="1"?"HTD>0":x==="X"?"HTD=0":"HTD<0", ftl=x=>x==="1"?"D>0":x==="X"?"D=0":"D<0";
  const htft=s==null?`<div class="card"><h3>Primo tempo / Finale</h3><span class="nd">n.d.</span> <span class="small">Modello a tempi non verificato su questi dati.</span></div>`:
   `<div class="card"><h3>Primo tempo / Finale</h3>${sGrid(mid,["1","X","2"].flatMap(a=>["1","X","2"].map(b=>[`${htl(a)}&${ftl(b)}`,`P.T./Finale ${a}/${b}`,`${a}/${b}`])),3)}
    <h3 style="margin-top:10px">Primo tempo 1X2 · Over/Under 1° tempo</h3>${sGrid(mid,[["HTD>0","1° tempo 1","1 P.T."],["HTD=0","1° tempo X","X P.T."],["HTD<0","1° tempo 2","2 P.T."],["HTT>0.5","Over 0,5 1° tempo","O 0,5 P.T."],["HTT>1.5","Over 1,5 1° tempo","O 1,5 P.T."],["HTT<1.5","Under 1,5 1° tempo","U 1,5 P.T."]],3)}
    <div class="small" style="margin-top:6px">Gol del 1° tempo: ogni gol della matrice finale cade nel 1° tempo con probabilità ${bpc(s)} (stimata sui punteggi all'intervallo FotMob${CB&&CB.ht?`, ${CB.ht.n} partite; log-loss HT/FT ${fmt(CB.ht.ll9,"d3")} contro ${fmt(CB.ht.ll90,"d3")} delle frequenze`:""}).</div></div>`;
  const cr=CB&&CB.cor; const corL=u.cor?[8.5,9.5,10.5]:[];
  const cor=u.cor?`<div class="card"><h3>${bl} + corner totali</h3>${sGrid(mid,corL.flatMap(l=>[[`${SCB}&C>${l}`,`${bl} + corner Over ${nl(l)}`,`Corner O ${nl(l)}`],[`${SCB}&C<${l}`,`${bl} + corner Under ${nl(l)}`,`Corner U ${nl(l)}`]]),2)}
   <div class="small" style="margin-top:6px">Corner trattati come <b>indipendenti</b> dai gol${cr?` (correlazione dei residui gol–corner ${fmt(cr.r_res,"d2")} ± ${fmt(cr.se,"d2")} su ${cr.n} partite; congiunta Over 2,5 + corner Over 9,5 osservata ${bpc(cr.joint_emp)}, prevista ${bpc(cr.joint_ind)}, scarto dovuto ai marginali)`:""}. Calcolo Monte Carlo 20 000 simulazioni.</div></div>`:"";
  return base+`<div class="grid g2">${ou}${gg}${mgc}${cor}</div><div class="grid g2">${mg}${ex}${mgh}${mga}${ts}${mr}${htft}</div>`+bNote(); }
/* ---------- pagina Schedina ---------- */
function slipGroups(){ const g={}; SLIP.sel.forEach((s,i)=>{ (g[s.mid]=g[s.mid]||[]).push(Object.assign({i},s)); }); return g; }
function slipCalc(){ const G=slipGroups(); const ev=Object.entries(G).map(([mid,ss])=>{ const u=BD&&BD.U[mid]; const r=u?sProb(mid,ss.map(s=>s.id)):null;
    const ind=ss.reduce((a,s)=>{ const q=u?sProb(mid,[s.id]):null; return a==null||!q?null:a*q.p; },1);
    const q=ss.every(s=>s.q>1)?ss.reduce((a,s)=>a*s.q,1):null; return {mid,ss,u,p:r&&r.p,m:r&&r.m,se:r&&r.se,ind,q}; });
  const P=ev.every(e=>e.p!=null)?ev.reduce((a,e)=>a*e.p,1):null, Q=ev.length&&ev.every(e=>e.q)?ev.reduce((a,e)=>a*e.q,1):null;
  /* quota mista: dove il bookmaker non quota (combo, multigol, corner…) si usa la quota equa del modello, dichiarata */
  let QM=1, nf=0; SLIP.sel.forEach(s=>{ if(s.q>1){ QM*=s.q; return; } const r=BD&&BD.U[s.mid]?sProb(s.mid,[s.id]):null; if(r&&r.p>0){ QM*=1/r.p; nf++; } else QM=null; });
  return {ev,P,Q,QM:SLIP.sel.length&&QM?QM:null,nf}; }
function slipSys(ev,k,stake){ const n=ev.length; const idx=[...Array(n).keys()]; const out={c:0,er:0,pAny:0}; const rec=(st,pick)=>{ if(pick.length===k){ out.c++; let p=1,q=1; pick.forEach(i=>{ p*=ev[i].p; q=q==null||!ev[i].q?null:q*ev[i].q; }); if(q!=null&&out.er!=null) out.er+=p*q*stake; else out.er=null; return; } for(let i=st;i<n;i++){ pick.push(i); rec(i+1,pick); pick.pop(); } }; rec(0,[]);
  // P(almeno k esiti vincenti), eventi indipendenti (partite diverse)
  let dp=[1]; ev.forEach(e=>{ const nx=Array(dp.length+1).fill(0); dp.forEach((x,i)=>{ nx[i]+=x*(1-e.p); nx[i+1]+=x*e.p; }); dp=nx; }); out.pAny=dp.slice(k).reduce((a,x)=>a+x,0); return out; }
function slipSet(i,f,v){ const s=SLIP.sel[i]; if(!s) return; if(f==="q"){ const x=parseFloat(String(v).replace(",",".")); s.q=x>1?x:null; s.qs=s.q?"user":""; } slipSave(); viewSlip(); }
function slipDel(i){ SLIP.sel.splice(i,1); slipSave(); viewSlip(); }
function slipStake(v){ const x=parseFloat(String(v).replace(",",".")); SLIP.stake=x>0?x:0; slipSave(); viewSlip(); }
function slipSysSet(v){ SLIP.sys=+v||0; slipSave(); viewSlip(); }
function slipAll(){ try{ return JSON.parse(localStorage.getItem("cs_slips")||"{}"); }catch(e){ return {}; } }
function slipStore(){ const n=((document.getElementById("slname")||{}).value||"").trim(); if(!n){ slipToast("Scrivi un nome"); return; } const a=slipAll(); a[n]={sel:SLIP.sel,stake:SLIP.stake,sys:SLIP.sys,t:Date.now()}; localStorage.setItem("cs_slips",JSON.stringify(a)); slipToast("Schedina salvata"); viewSlip(); }
function slipOpen(n){ const a=slipAll(); if(!a[n]) return; SLIP={sel:JSON.parse(JSON.stringify(a[n].sel)),stake:a[n].stake||10,sys:a[n].sys||0}; slipSave(); viewSlip(); }
function slipRm(n){ const a=slipAll(); delete a[n]; localStorage.setItem("cs_slips",JSON.stringify(a)); viewSlip(); }
function slipClear(){ SLIP={sel:[],stake:SLIP.stake||10,sys:0}; slipSave(); viewSlip(); }
function slipLive(){ if(typeof olPre!=="function") return; let ch=0; SLIP.sel.forEach(s=>{ if(s.qs==="user") return; const u=BD&&BD.U[s.mid]; const L=u?olPre(u,s.id):null; if(L&&(s.q!==L.q||s.qs!=="oa")){ s.q=L.q; s.qs="oa"; s.qb=L.b; ch=1; } }); if(ch) slipSave(); }
function viewSlip(){ slipLive(); const {ev,P,Q,QM,nf}=slipCalc(); const st=SLIP.stake||0; const euro=x=>x==null?"n.d.":x.toLocaleString("it-IT",{style:"currency",currency:"EUR"});
  const same=ev.filter(e=>e.ss.length>1);
  const rows=ev.map(e=>{ const u=e.u; const head=u?`<a href="#/m/${e.mid}">${esc(tName(u.h))} – ${esc(tName(u.a))}</a> <span class="small">${dIt(u.t,true)}</span>`:`<span>${esc(tName(e.ss[0].h)||"Partita")} – ${esc(tName(e.ss[0].a)||"")}</span> <span class="small">partita non più in calendario: probabilità n.d.</span>`;
    const sel=e.ss.map(s=>{ const r=u?sProb(e.mid,[s.id]):null; return `<div class="slr"><div class="sll"><b>${esc(s.lab)}</b><small>modello ${r?bpc(r.p):"n.d."} · equa ${r?fo(r.p):"—"}${r&&r.m!=="esatta"?" · MC":""}${!s.q&&r?` · <i>non quotato dai bookmaker: vale la quota equa del modello</i>`:""}</small></div>
      <label class="slq"><small>${s.qs==="oa"?`Migliore · ${esc(s.qb||"")}`:s.qs==="fd"?"Quota (football-data)":s.qs==="user"?"Quota (tua)":"Quota"}</small><input inputmode="decimal" value="${s.q?String(s.q).replace(".",","):""}" placeholder="—" onchange="slipSet(${s.i},'q',this.value)"></label><button class="burger sm" onclick="slipDel(${s.i})" aria-label="Rimuovi">&#10005;</button></div>`; }).join("");
    const corr=e.ss.length>1&&e.p!=null&&e.ind!=null?`<div class="small bwarn slw">Stessa partita: selezioni correlate. Probabilità congiunta ${bpc(e.p)} (${e.m}) contro ${bpc(e.ind)} se fossero indipendenti. Molti bookmaker non accettano selezioni della stessa partita in multipla o le prezzano a parte (bet builder): il prodotto delle quote non è la quota reale.</div>`:"";
    return `<div class="card slm"><div class="slmh">${head}</div>${sel}${e.ss.length>1?`<div class="small">Esito partita: ${e.p!=null?bpc(e.p):"n.d."} · equa ${e.p!=null?fo(e.p):"—"}</div>`:""}${corr}</div>`; }).join("");
  const n=ev.length; let sys="";
  if(n>=3&&ev.every(e=>e.p!=null)){ const opts=[]; for(let k=2;k<n;k++) opts.push(k); const k=SLIP.sys&&SLIP.sys<n?SLIP.sys:0;
    const S=k?slipSys(ev,k,st):null;
    sys=`<div class="card"><h3>Sistema</h3><label class="slsys">Sistema<select onchange="slipSysSet(this.value)"><option value="0">Nessuno (multipla)</option>${opts.map(x=>`<option value="${x}" ${x===k?"selected":""}>${x}/${n}</option>`).join("")}</select></label>
     ${S?`<div class="slt"><div><span>Combinazioni</span><b>${S.c}</b></div><div><span>P(almeno ${k} su ${n})</span><b>${bpc(S.pAny)}</b></div><div><span>Puntata totale</span><b>${euro(st*S.c)}</b><small>${euro(st)} per combinazione</small></div><div><span>Ritorno atteso</span><b>${euro(S.er)}</b>${S.er!=null&&st?`<small>EV ${fmt((S.er/(st*S.c)-1)*100,"d1")}%</small>`:"<small>servono le quote</small>"}</div></div>`:`<div class="small">Scegli k/n: si giocano tutte le combinazioni di k partite; vince ogni combinazione con tutte le partite indovinate.</div>`}</div>`; }
  const ev_=P!=null&&(Q||QM)?P*(Q||QM)-1:null;
  const tot=n?`<div class="card slsum"><h3>Totale ${n>1?`multipla (${n} partite, ${SLIP.sel.length} selezioni)`:"singola"}</h3><div class="slt">
     <div><span>Probabilità di vincita</span><b>${P==null?"n.d.":bpc(P)}</b><small>${n>1?"prodotto tra partite diverse":""}</small></div>
     <div><span>Quota equa totale</span><b>${P?fo(P):"—"}</b></div>
     <div><span>Quota bookmaker totale</span><b>${Q?q2(Q):QM?q2(QM):"—"}</b><small>${Q?"prodotto delle quote (migliori disponibili o tue)":QM?`mista: ${nf} ${nf===1?"selezione":"selezioni"} a quota equa del modello (non quotate dai bookmaker)`:"servono le quote"}</small></div>
     <div><span>Prob. implicita vs modello</span><b>${Q?bpc(1/Q):QM?bpc(1/QM):"—"}</b><small>modello ${P==null?"n.d.":bpc(P)}</small></div>
     <div><span>EV</span><b class="${ev_!=null?(ev_>=0?"pos":"neg"):""}">${ev_==null?"n.d.":(ev_>0?"+":"")+fmt(ev_*100,"d1")+"%"}</b><small>prob. × quota − 1${!Q&&QM?" (quota mista)":""}</small></div></div>
    <div class="slst"><label>Puntata €<input inputmode="decimal" value="${String(st).replace(".",",")}" onchange="slipStake(this.value)"></label><div><span class="small">Vincita potenziale</span><b>${Q?euro(st*Q):"—"}</b></div><div><span class="small">Ritorno atteso</span><b>${P!=null&&Q?euro(st*Q*P):"—"}</b></div></div>
    ${same.length?`<div class="small bwarn slw">${same.length===1?"Una partita ha":"Alcune partite hanno"} più selezioni: probabilità calcolata sulla congiunta della stessa partita (matrice del punteggio; Monte Carlo se ci sono corner/cartellini).</div>`:""}</div>`:"";
  const saved=slipAll(); const sv=Object.keys(saved);
  const store=`<div class="card"><h3>Schedine salvate</h3><div class="slsv"><input id="slname" placeholder="Nome schedina"><button class="chip act" onclick="slipStore()">Salva</button>${n?`<button class="chip" onclick="slipClear()">Svuota</button>`:""}</div>
    ${sv.length?sv.map(k=>`<div class="slsr"><span class="ell">${esc(k)} <small class="muted">${saved[k].sel.length} sel.</small></span><button class="chip" onclick="slipOpen('${esc(k).replace(/'/g,"\\'")}')">Apri</button><button class="chip" onclick="slipRm('${esc(k).replace(/'/g,"\\'")}')">Elimina</button></div>`).join(""):`<div class="small">Nessuna schedina salvata (rimangono solo su questo dispositivo).</div>`}</div>`;
  $("#app").innerHTML=`<h2>Schedina</h2>${n?"":`<div class="card">${emptyBox("ticket","Schedina vuota","Apri una partita in Scommesse e tocca una probabilità o una quota (anche nella scheda «Combo») per aggiungerla.",'<a href="#/bet">Vai a Scommesse</a>')}</div>`}${rows}${tot}${sys}${store}
   <div class="small" style="margin:6px 2px">Probabilità del modello (Poisson con correzione Dixon-Coles); quote eque = 1/p, senza margine. Quote bookmaker: medie football-data.co.uk quando disponibili, altrimenti inserite da te. Non è un consiglio di gioco.</div>${bNote()}`;
  slipBadge(); }
/* calibrazione walk-forward dei mercati combinati (pipeline/combo.py) */
function sCalCard(){ if(!CB||!CB.bt) return ""; const f3=x=>fmt(x,"d3"), pc=x=>fmt(x*100,"d1")+"%";
  const rows=Object.values(CB.bt).map(b=>`<tr><td style="text-align:left">${esc(b.l)}</td><td>${pc(b.p)}</td><td>${pc(b.y)}</td><td><b>${f3(b.br)}</b></td><td>${f3(b.br0)}</td><td class="small">${b.cal.map(c=>`${Math.round(c[0]*100)}→${Math.round(c[1]*100)}`).join(" · ")}</td></tr>`).join("");
  const H=CB.ht; const cr=CB.cor;
  return `<div class="card"><h3>Mercati combinati · calibrazione <span class="muted">${CB.n} partite, walk-forward</span></h3><div class="scroll"><table><tr><th style="text-align:left">Mercato</th><th>Prevista</th><th>Osservata</th><th>Brier</th><th>Brier base</th><th>Quintili prev.→oss. (%)</th></tr>${rows}</table></div>
   <div class="small" style="margin-top:6px">Base = frequenza osservata fino al giorno prima. Probabilità dalla matrice del punteggio pre-partita salvata per ogni gara (solo dati precedenti).</div>
   ${H?`<div class="small" style="margin-top:6px"><b>Primo tempo / Finale</b> (${CB.ht_ok?"attivo":"n.d."}): quota di gol nel 1° tempo ${pc(CB.s_pool)} (per campionato con shrinkage); ${H.n} partite: log-loss HT/FT ${f3(H.ll9)} vs ${f3(H.ll90)} frequenze, HT 1X2 ${f3(H.ll3)} vs ${f3(H.ll30)}; gol 1° tempo previsti ${fmt(H.g1e,"d2")} vs osservati ${fmt(H.g1o,"d2")} a partita. Scarto massimo tra esiti HT/FT previsti e osservati: ${pc(Math.max(...H.cal9.map(c=>Math.abs(c[1]-c[2]))))} (X/X ${pc(H.cal9[4][1])} previsto, ${pc(H.cal9[4][2])} osservato).</div>`:""}
   ${cr?`<div class="small" style="margin-top:6px"><b>Corner e gol</b>: correlazione dei residui ${fmt(cr.r_res,"d3")} (± ${fmt(cr.se,"d3")}, ${cr.n} partite) → trattati come indipendenti. Over 2,5 + corner Over 9,5: osservata ${pc(cr.joint_emp)}, prevista ${pc(cr.joint_ind)}; lo scarto viene dai marginali (corner Over 9,5 previsti ${pc(cr.m_c95)}, osservati ${pc(cr.y_c95)}).</div>`:""}</div>`; }
