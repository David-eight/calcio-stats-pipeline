/* ===================== Fantacalcio (solo Serie A) ===================== */
let FA = window.FANTA || null;
const FR = {p:"P",d:"D",c:"C",a:"A"}, FRN={p:"Portiere",d:"Difensore",c:"Centrocampista",a:"Attaccante"};
const FRC = {p:"#a2afc1",d:"#5fd4c6",c:"#f2c46d",a:"#5aa9ff"};
/* Moduli: ogni slot = [etichetta, ruoli Mantra indicativi, ruolo Classic]. Qualsiasi giocatore può andare in qualsiasi slot (avviso, mai blocco). */
const MR={por:"Por",dc:"Dc",dd:"Dd",ds:"Ds",b:"B",e:"E",m:"M",c:"C",t:"T",w:"W",a:"A",pc:"Pc"};
const MRC={por:"#a2afc1",dc:"#5fd4c6",dd:"#5fd4c6",ds:"#5fd4c6",b:"#5fd4c6",e:"#8fd18a",m:"#f2c46d",c:"#f2c46d",t:"#f0a35e",w:"#f0a35e",a:"#5aa9ff",pc:"#5aa9ff"};
/* Moduli Mantra ufficiali: dalla tabella sostituzioni per schema di Fantacalcio.it (FA.MANTRA), mai inventati */
const MCOL2K={Por:"por",Dd:"dd",Ds:"ds",Dc:"dc",B:"b",E:"e",M:"m",C:"c",T:"t",W:"w",A:"a",Pc:"pc"};
const CLS={"3-4-3":[3,4,3],"3-5-2":[3,5,2],"4-3-3":[4,3,3],"4-4-2":[4,4,2],"4-5-1":[4,5,1],"5-3-2":[5,3,2],"5-4-1":[5,4,1]};
const MODULI={};
function fBuildModuli(){ for(const k in MODULI) delete MODULI[k];
  const MM=FA&&FA.MANTRA&&FA.MANTRA.ok?FA.MANTRA.mods:null;
  if(MM) Object.entries(MM).forEach(([k,sl])=>{ MODULI["M "+k]={t:"Mantra",n:k,s:sl.map(([lab,mx])=>{ const ok=Object.keys(mx).filter(r=>mx[r]==="ok").map(r=>MCOL2K[r]); const r0=ok[0]; const c=r0==="por"?"p":["dc","dd","ds","b"].includes(r0)?"d":["a","pc"].includes(r0)?"a":"c";
    const m={}; Object.entries(mx).forEach(([r,v])=>m[MCOL2K[r]]=v); return [lab,ok,c,m]; })}; });
  Object.entries(CLS).forEach(([k,n])=>{ const s=[["P",["por"],"p"]]; for(let i=0;i<n[0];i++) s.push(["D",[],"d"]); for(let i=0;i<n[1];i++) s.push(["C",[],"c"]); for(let i=0;i<n[2];i++) s.push(["A",[],"a"]); MODULI["C "+k]={t:"Classic",n:k,s}; }); }
fBuildModuli();
const ELR={ok:3,"-1":2,"-1*":1,no:0};
/* idoneità ufficiale di un giocatore in uno slot: ok | -1 (malus) | -1* (malus, non schierabile in inserimento) | no | nd (ruolo Mantra non disponibile) */
function fElig(p,slot,mod){ if(mod.t==="Classic") return p.r===slot[2]?"ok":"no";
  const r=fMantra(p); if(!r.length) return "nd"; let best="no"; r.forEach(x=>{ const v=(slot[3]&&slot[3][x])||"no"; if(ELR[v]>ELR[best]) best=v; }); return best; }
function fSlotWarn(p,slot,mod){ const e=fElig(p,slot,mod); if(e==="ok") return "";
  if(mod.t==="Classic") return `Ruolo Classic ${FR[p.r]} in uno slot ${slot[0]} (consentito qui, non nel regolamento Classic)`;
  const rr=fMantra(p).map(x=>MR[x]).join("/");
  if(e==="nd") return "Ruolo Mantra n.d.: idoneità non verificabile";
  if(e==="-1") return `Fuori posizione (${rr} in ${slot[0]}): malus −1 da regolamento`;
  if(e==="-1*") return `${rr} in ${slot[0]}: da regolamento non schierabile in fase di formazione (solo da sostituzione, malus −1)`;
  return `${rr} in ${slot[0]}: non ammesso dal regolamento Mantra (consentito qui solo per simulazione)`; }
function fDefMod(){ return MODULI["M 3-4-2-1"]?"M 3-4-2-1":Object.keys(MODULI)[0]; }
function fModOf(L){ return MODULI[L.mod]||MODULI["C "+L.mod]||MODULI["M "+L.mod]||MODULI[fDefMod()]; }
function fMantra(p){ return (p.rm||"").split("|").filter(Boolean); }
function fMantraBadge(p){ const r=fMantra(p); return r.length?r.map(x=>`<span class="fmr" style="border-color:${MRC[x]||"#888"};color:${MRC[x]||"#ccc"}">${MR[x]||x}</span>`).join(""):""; }
function fMigrate(L){ // vecchie chiavi p_0/d_0… -> s0…s10
  if(!L||!L.slots) return L; const ks=Object.keys(L.slots); if(!ks.some(k=>k.includes("_"))) return L;
  const ord=["p","d","c","a"], out={}; let i=0; ord.forEach(r=>{ ks.filter(k=>k.startsWith(r+"_")).sort((a,b)=>+a.split("_")[1]-+b.split("_")[1]).forEach(k=>{ out["s"+(i++)]=L.slots[k]; }); });
  L.slots=out; if(!MODULI[L.mod]) L.mod=(CLS[L.mod]?"C ":"M ")+L.mod; return L; }
const STC = {titolare:"#3f7d5a", ballottaggio:"#a0782f", panchina:"#56637a", infortunato:"#8a4b4b", squalificato:"#8a4b4b", "non in lista":"#3a4860"};
const f1=(v,d=1)=>v==null||isNaN(v)?"n.d.":Number(v).toLocaleString("it-IT",{minimumFractionDigits:d,maximumFractionDigits:d});
const pc=(v,d=0)=>v==null||isNaN(v)?"n.d.":(v*100).toLocaleString("it-IT",{maximumFractionDigits:d})+"%";
function fT(tid){ const t=FA&&FA.T[tid]; return t?t.n:"n.d."; }
function fRole(r){ return `<span class="frole" style="background:${FRC[r]||"#888"}">${FR[r]||"?"}</span>`; }
function fStatus(p){ const s=p.st||{lab:"non in lista"}; let t=s.lab; if(s.lab==="ballottaggio"&&s.bal&&s.bal[1]) t+=` ${s.bal[0]}% vs ${s.bal[1]}`; else if(s.lab==="ballottaggio") t+=` ${Math.round((s.ps||0)*100)}%`;
  const tip=[`Titolare: ${pc(s.ps)}`, s.fc!=null?`Fantacalcio.it ${s.fc}%`:"Fantacalcio.it n.d.", s.sos!=null?`SOS Fanta ${s.sos}%`:"SOS Fanta n.d.", s.psub?`Ingresso dalla panchina ${pc(s.psub)}`:"", ...(s.note||[])].filter(Boolean).join(" · ");
  return `<span class="fst" style="background:${STC[s.lab]||"#3a4860"}" data-tip="${esc(tip)}">${esc(t)}</span>${s.dub?` <span class="fst" style="background:#6b5a2c" data-tip="In dubbio">dubbio</span>`:""}${s.diff?` <span class="fst" style="background:#6b4a2c" data-tip="Diffidato: al prossimo giallo salta una giornata">diffidato</span>`:""}`; }
function fBadges(p){ return (p.rig?`<span class="fbad" data-tip="Rigorista n. ${p.rig} (Fantacalcio.it)">R${p.rig}</span>`:"")+(p.cp?`<span class="fbad" data-tip="Calci piazzati n. ${p.cp} (Fantacalcio.it)">CP${p.cp}</span>`:""); }
function fOpp(p){ const j=p.pj; if(!j) return `<span class="muted">non gioca</span>`; return `${j.home?"vs":"@"} ${esc(fT(j.opp))}`; }
function fLink(fid,p){ return p.fm&&D.P[p.fm]?`<a href="#/p/${p.fm}" style="color:var(--text)">${esc(p.n)}</a>`:esc(p.n); }
function fExp(p,R){ if(!p.pj) return R; return p.pp*p.pj.fin+(1-p.pp)*R; }
function fRes(role){ const o=FST.opts.res; if(o==="0") return 0; if(o==="6") return 6; return FA.meta.ruoli[role].fm; }
function fMultTip(p){ const j=p.pj; if(!j) return ""; const b=FA.meta.beta;
  return `Moltiplicatore = 1 + ${f1(b[0],2)}×(O−1)×q + ${f1(b[1],2)}×casa + ${f1(b[2],2)}×forma, limitato a 0,8–1,2 · q (qualità vs media ruolo) = ${f1(j.q,2)} · O (forza avversario) = ${f1(j.O,2)} · casa = ${j.h>0?"+1 (in casa)":"−1 (in trasferta)"} · forma ultime 5 = ${f1(j.f,2)} → ×${f1(j.m,3)}`; }

/* ---------- stato e salvataggi ---------- */
const FST = { me:null, opts:{mod:true, res:"panchina", g0:66, step:4, nb:12}, sims:null };
function fLoad(){
  try{ FST.opts={...FST.opts, ...(JSON.parse(localStorage.getItem("fanta_opts")||"{}"))}; }catch(e){}
  delete FST.opts.home; delete FST.opts.thr; if(!["panchina","ruolo","6","0"].includes(FST.opts.res)) FST.opts.res="panchina";
  let v=null; try{ v=JSON.parse(localStorage.getItem("fanta_cur_me")||"null"); }catch(e){}
  FST.me=fMigrate(v)||{name:"La mia squadra", mod:fDefMod(), slots:{}}; if(!FST.me.slots) FST.me.slots={};
  if(!MODULI[FST.me.mod]) FST.me.mod=fDefMod(); if(!Array.isArray(FST.me.bench)) FST.me.bench=[]; if(FST.me.auto==null) FST.me.auto=!Object.keys(FST.me.slots).length;
  // migrazione t105u: la vecchia formazione avversaria diventa una formazione salvata (niente si perde)
  try{ const o=fMigrate(JSON.parse(localStorage.getItem("fanta_cur_opp")||"null")); if(o&&o.slots&&Object.keys(o.slots).length){ const all=fSaved();
      if(!Object.values(all).some(x=>JSON.stringify(x.slots)===JSON.stringify(o.slots))){ let k=o.name&&o.name!=="Avversario"?o.name:"Ex avversaria"; if(all[k]) k+=" (ex avversaria)"; all[k]={name:k, mod:o.mod, slots:o.slots, t:Date.now()}; localStorage.setItem("fanta_lineups",JSON.stringify(all)); } }
    localStorage.removeItem("fanta_cur_opp"); }catch(e){}
  fSaveCur(); }
function fSaveCur(){ localStorage.setItem("fanta_cur_me",JSON.stringify(FST.me)); localStorage.setItem("fanta_opts",JSON.stringify(FST.opts)); }
function fSaved(){ try{ return JSON.parse(localStorage.getItem("fanta_lineups")||"{}"); }catch(e){ return {}; } }
function fRe(){ if(location.hash.startsWith("#/fanta/sq")) viewFanta("sq"); if(FSH.open) fShRender(); if(FPC.open) fPCRender(); }
function fSaveAs(){ const inp=document.getElementById("fsvname"); const n=((inp&&inp.value)||FST.me.name||"").trim(); if(!n) return; const all=fSaved(); all[n]={name:n, mod:FST.me.mod, slots:FST.me.slots, bench:FST.me.bench, t:Date.now()}; localStorage.setItem("fanta_lineups",JSON.stringify(all)); FST.me.name=n; fSaveCur(); FST.msg=`Salvata «${n}»`; fRe(); }
function fLoadSaved(n){ const all=fSaved(); if(!all[n]) return; const L=fMigrate(JSON.parse(JSON.stringify(all[n]))); FST.me={name:L.name||n, mod:MODULI[L.mod]?L.mod:fDefMod(), slots:L.slots||{}, bench:Array.isArray(L.bench)?L.bench:[], auto:false}; fSaveCur(); FST.msg=`Caricata «${n}»`; fRe(); }
function fDelSaved(n){ const all=fSaved(); if(!all[n]) return; if(!(FST.del&&FST.del.n===n&&Date.now()-FST.del.t<6000)){ FST.del={n,t:Date.now()}; FST.msg=`Tocca di nuovo ✕ per eliminare «${n}»`; return fRe(); }
  delete all[n]; localStorage.setItem("fanta_lineups",JSON.stringify(all)); FST.del=null; FST.msg=`Eliminata «${n}»`; fRe(); }
function fFam(){ return FST.me.fam||fModOf(FST.me).t; }
function fSetFam(t){ FST.me.fam=t; FST.me.auto=true; if(!fAutoFill(null)){ const k=Object.keys(MODULI).find(k=>MODULI[k].t===t); if(k) FST.me.mod=k; } fSaveCur(); fRe(); }
function fSetMod(k){ if(k==="auto"){ FST.me.auto=true; fAutoFill(null); } else { FST.me.mod=k; FST.me.fam=MODULI[k].t; FST.me.auto=false; if(!fAutoFill(k)) FST.me.slots={}; } fSaveCur(); fRe(); }
function fSetSlot(side,key,fid){ fid=String(fid); const S=FST.me.slots, old=S[key]!=null?String(S[key]):null; const b=FST.me.bench.map(String);
  for(const k in S) if(k!==key&&String(S[k])===fid) delete S[k];
  const ix=b.indexOf(fid); if(ix>=0) b.splice(ix,1,...(old?[old]:[])); else if(old) b.unshift(old);
  S[key]=fid; FST.me.bench=b; FST.me.auto=false; fSaveCur(); fPickClose(); fRe(); }
function fClrSlot(key){ const old=FST.me.slots[key]; delete FST.me.slots[key]; if(old!=null) FST.me.bench.unshift(String(old)); FST.me.auto=false; fSaveCur(); fRe(); }
function fOpt(k,v){ FST.opts[k]=v; fSaveCur(); fRe(); }
/* selettore giocatore a tutto schermo (sopra a tutto, niente sovrapposizioni con gli slot) */
function fPick(side,key){
  const ros=side==="rosa", L=FST.me, mod=fModOf(L), slot=ros?["Rosa",[],""]:mod.s[+key.slice(1)], fromR=!ros&&fRosa().length>0;
  let el=document.getElementById("fpick"); if(!el){ el=document.createElement("div"); el.id="fpick"; document.body.appendChild(el); }
  el.innerHTML=`<div class="fpk-box"><div class="fpk-top"><b>${ros?"Aggiungi alla rosa":"Slot "+esc(slot[0])}</b><span class="small"> · ${ros?"tocca più giocatori, poi chiudi":(fromR?"dalla tua rosa":"qualsiasi giocatore")+" · "+esc(mod.t)+" "+esc(mod.n)}</span><span style="flex:1"></span><button onclick="fPickClose()" aria-label="Chiudi">✕</button></div>
   <input id="fpkq" type="search" placeholder="${fromR?"Cerca nella rosa (nome o squadra)…":"Cerca qualsiasi giocatore di Serie A (nome o squadra)…"}" autocomplete="off" oninput="fPickRes('${side}','${key}')">
   <label class="small" style="display:${ros?"none":"flex"};gap:6px;align-items:center;margin:6px 2px"><input type="checkbox" id="fpkfit" onchange="fPickRes('${side}','${key}')"> mostra prima i ruoli adatti allo slot</label>
   <div id="fpkres" class="fpk-res"></div></div>`;
  el.style.display="flex"; document.body.style.overflow="hidden"; ovPush("fpick",()=>fPickClose(true));
  fPickRes(side,key); setTimeout(()=>{ const q=document.getElementById("fpkq"); if(q) q.focus(); },30);
}
function fPickClose(fromPop){ if(!fromPop&&ovIs("fpick")){ ovClose("fpick"); return; } ovForget("fpick"); const el=document.getElementById("fpick"); if(!el||el.style.display==="none") return; el.style.display="none"; document.body.style.overflow=""; if(location.hash.startsWith("#/fanta/sq")) setTimeout(()=>viewFanta("sq"),0); }
function fPickRes(side,key){
  const q=norm((document.getElementById("fpkq")||{}).value||"").trim(), fit=(document.getElementById("fpkfit")||{}).checked;
  const ros=side==="rosa", L=FST.me, mod=fModOf(L), slot=ros?null:mod.s[+key.slice(1)], RS=new Set(fRosa());
  const used=new Set(ros?fRosa():Object.entries(L.slots).filter(([k])=>k!==key).map(([,v])=>String(v)));
  let res=Object.entries(FA.PJ).filter(([fid,p])=>!used.has(fid)&&(ros||!RS.size||RS.has(fid))&&(!q||norm(p.n).includes(q)||norm(fT(p.t)).includes(q)));
  const sc=p=>(p.pj?p.pj.fin*p.pp:0)+(!ros&&fit&&fElig(p,slot,mod)==="ok"?100:0);
  res.sort((a,b)=>sc(b[1])-sc(a[1])); res=res.slice(0,ros?40:60);
  const box=document.getElementById("fpkres"); if(!box) return;
  box.innerHTML=res.length?res.map(([fid,p])=>{ const w=ros?"":fSlotWarn(p,slot,mod);
    return `<a href="javascript:void 0" onclick="${ros?`fRosaAdd('${fid}');fPickRes('rosa','x');FST.rmsg='Aggiunto ${esc(p.n).replace(/'/g,"")}'`:`fSetSlot('${side}','${key}','${fid}')`}"><div class="fpk-l1">${fRole(p.r)}<b>${esc(p.n)}</b>${fMantraBadge(p)}<span class="small">${esc(fT(p.t))}</span></div>
     <div class="fpk-l2"><span class="small">${p.st?esc(p.st.lab):"n.d."} · gioca ${pc(p.pp)} · stima ${p.pj?f1(p.pj.fin,2):"n.d."} · FM ${f1(p.fmv,2)}</span>${w?`<span class="fwarn">⚠ ${esc(w)}</span>`:""}</div></a>`; }).join("")
    :`<div class="small" style="padding:12px">Nessun giocatore trovato</div>`;
}function fXI(){ const L=FST.me; return Object.entries(L.slots).map(([k,fid])=>[k,String(fid),FA.PJ[fid]]).filter(x=>x[2]); }

/* ---------- simulazione della mia giornata (i punteggi delle due squadre sono indipendenti: niente testa a testa) ---------- */
function randn(){ let u=0,v=0; while(!u) u=Math.random(); while(!v) v=Math.random(); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v); }
function fGS(){ const o=FST.opts||{}; const g=+o.g0, s=+o.step; return [g>=30&&g<=120?g:66, s>=1&&s<=20?s:4]; }
function fGoals(t){ const [g,s]=fGS(); return t<g?0:1+Math.floor((t-g)/s); }
function fGTxt(){ const [g,s]=fGS(); return `${g} = 1 gol, poi uno ogni ${s} punti (${g}, ${g+s}, ${g+2*s}, ${g+3*s}…)`; }
function fSetG(k,v){ v=Math.round(+String(v).replace(",",".")); const ok=k==="g0"?v>=30&&v<=120:v>=1&&v<=20; if(ok){ FST.opts[k]=v; FST.msg=null; } else FST.msg=k==="g0"?"Prima soglia: un numero tra 30 e 120":"Passo: un numero tra 1 e 20"; fSaveCur(); fRe(); }
function fModDif(vs){ // vs = [{r, v}] dei giocatori che hanno giocato
  const gk=vs.filter(x=>x.r==="p"), df=vs.filter(x=>x.r==="d"); if(gk.length<1||df.length<4) return 0;
  const best=df.map(x=>x.v).sort((a,b)=>b-a).slice(0,3); const m=(gk[0].v+best.reduce((a,b)=>a+b,0))/4;
  return m>=7?6:m>=6.5?3:m>=6?1:0; }
const fClip=v=>Math.max(1,Math.min(22,v));
function fDraw(p){ const RS=FA.meta.ruoli[p.r], z=randn(), z2=randn(); return [fClip(p.pj.fin+(p.sd!=null?p.sd:RS.sd)*z), Math.max(3,Math.min(9.5,(p.mvs!=null?p.mvs:RS.mv)+(p.sdv!=null?p.sdv:RS.sdv)*(0.7*z+0.71*z2)))]; }
function fThr(){ const [g,s]=fGS(); return [g,g+s,g+2*s]; }
function fBenchList(){ const xi=new Set(Object.values(FST.me.slots).map(String)); return (FST.me.bench||[]).map(String).filter(f=>FA.PJ[f]&&!xi.has(f)).slice(0,FST.opts.nb||12); }
function fSimTeam(){ const xi=fXI(); if(!xi.length) return null; const bench=fBenchList().map(f=>FA.PJ[f]), N=6000, T=new Array(N), o=FST.opts.res; let md=0, subs=0;
  for(let i=0;i<N;i++){ let tot=0; const vs=[], used=new Set(), bp=bench.map(p=>!!p.pj&&Math.random()<p.pp);
    for(const [k,fid,p] of xi){
      if(p.pj&&Math.random()<p.pp){ const [f,v]=fDraw(p); tot+=f; vs.push({r:p.r,v}); continue; }
      if(o==="panchina"){ const j=bench.findIndex((b,ix)=>!used.has(ix)&&bp[ix]&&b.r===p.r); if(j>=0){ used.add(j); subs++; const [f,v]=fDraw(bench[j]); tot+=f; vs.push({r:p.r,v}); } continue; }
      const RS=FA.meta.ruoli[p.r], R=fRes(p.r); tot+=o==="ruolo"?Math.max(1,R+RS.sd*randn()*0.8):R; if(o!=="0") vs.push({r:p.r, v:o==="6"?6:Math.max(3,Math.min(9,RS.mv+RS.sdv*randn()))}); }
    if(FST.opts.mod){ const m=fModDif(vs); md+=m; tot+=m; } T[i]=tot; }
  T.sort((a,b)=>a-b); const q=x=>T[Math.floor(x*(N-1))], G=[0,0,0,0]; T.forEach(t=>G[Math.min(3,fGoals(t))]++);
  return {N, m:T.reduce((a,b)=>a+b,0)/N, lo:q(.1), hi:q(.9), p:fThr().map(t=>[t,T.filter(x=>x>=t).length/N]), g:G.map(x=>x/N), md:md/N, subs:subs/N, n:xi.length}; }

/* ---------- viste ---------- */
function viewFanta(sub,args){
  if(!FA){ $("#app").innerHTML=`<div class="card"><h2>Fantacalcio</h2><p class="muted">Dati fantacalcio non disponibili.</p></div>`; return; }
  if(!FST.me) fLoad();
  const hdr=`<div class="small fstamp">Stagione ${esc(D.meta.stagione||"")} · dati fantacalcio aggiornati al ${esc(fDate(FA.meta.agg))} (ora di Roma)</div>`;
  if(sub==="prob") return fProb(hdr,args&&args[0]);
  if(sub==="proj") return fProj(hdr);
  if(sub==="voti") return fVoti(hdr,args&&args[0],args&&args[1]);
  if(sub==="cal") return fCal(hdr,args&&args[0]);
  if(sub==="extra") return fExtra(hdr);
  if(sub==="metodo") return fMetodo(hdr);
  if(sub==="stats") return fStats(hdr);
  if(sub==="rosa"||sub==="calc"){ location.replace("#/fanta/sq"); return; }
  if(sub==="sq") return fSquadra(hdr);
  return fProb(hdr);
}
function fDate(s){ if(!s) return "n.d."; const [d,t]=s.split(" "); const [y,m,g]=d.split("-"); return `${g}/${m}/${y}${t?", "+t:""}`; }

/* ---------- La mia rosa + Formazione suggerita ---------- */
function fRosa(){ if(!FST.rosa){ try{ FST.rosa=JSON.parse(localStorage.getItem("fanta_rosa")||"[]").map(String); }catch(e){ FST.rosa=[]; } } return FST.rosa; }
function fRosaSave(){ localStorage.setItem("fanta_rosa",JSON.stringify(FST.rosa||[])); }
function fRosaAdd(fid){ const r=fRosa(); fid=String(fid); if(!r.includes(fid)) r.push(fid); fRosaSave(); FST.sug=null; }
function fRosaDel(fid){ fid=String(fid); FST.rosa=fRosa().filter(x=>x!==fid); fRosaSave(); FST.me.bench=(FST.me.bench||[]).filter(x=>String(x)!==fid); for(const k in FST.me.slots) if(String(FST.me.slots[k])===fid) delete FST.me.slots[k]; fSaveCur(); fRe(); }
function fRosaClear(){ if(!(FST.rdel&&Date.now()-FST.rdel<6000)){ FST.rdel=Date.now(); FST.rmsg="Tocca di nuovo «Svuota» per confermare"; return fRe(); } FST.rosa=[]; FST.rdel=0; fRosaSave(); FST.sug=null; FST.rmsg="Rosa svuotata"; fRe(); }
function fRosaImport(){ const t=(document.getElementById("frimp")||{}).value||""; const toks=t.split(/[\n,;]+/).map(x=>x.trim()).filter(Boolean); const miss=[]; let n=0;
  const all=Object.entries(FA.PJ);
  toks.forEach(tok=>{ const tn=norm(tok.replace(/\(.*?\)/g," ")).replace(/[^a-z' .-]/g," ").replace(/\s+/g," ").trim(); if(!tn) return; const tt=norm(tok);
    let c=all.filter(([f,p])=>norm(p.n)===tn); if(!c.length) c=all.filter(([f,p])=>norm(p.n).includes(tn)||tn.includes(norm(p.n)));
    if(!c.length){ const w=tn.split(" ").filter(x=>x.length>2); c=all.filter(([f,p])=>w.some(x=>norm(p.n).split(/[ .]/).includes(x))); }
    if(c.length>1){ const ct=c.filter(([f,p])=>tt.includes(norm(fT(p.t)))); if(ct.length) c=ct; }
    c.sort((a,b)=>(b[1].qa||0)-(a[1].qa||0));
    if(c.length){ fRosaAdd(c[0][0]); n++; } else miss.push(tok); });
  FST.rmsg=`Importati ${n} giocatori`+(miss.length?` · non trovati: ${miss.slice(0,12).join(", ")}${miss.length>12?"…":""}`:""); FST.rimp=false; fRe(); }
function fRosaExport(){ const t=fRosa().map(f=>FA.PJ[f]).filter(Boolean).map(p=>`${p.n} (${fT(p.t)})`).join("\n"); FST.rimp=true; FST.rimpTxt=t; fRe(); }
function fVal(p){ return p&&p.pj?p.pp*p.pj.fin:0; }
/* assegnazione ottima (algoritmo ungherese, minimo costo) righe=slot, colonne=giocatori */
function fHung(C){ const n=C.length, m=C[0].length, INF=1e18, u=new Array(n+1).fill(0), v=new Array(m+1).fill(0), p=new Array(m+1).fill(0), way=new Array(m+1).fill(0);
  for(let i=1;i<=n;i++){ p[0]=i; let j0=0; const minv=new Array(m+1).fill(INF), used=new Array(m+1).fill(false);
    do{ used[j0]=true; const i0=p[j0]; let d=INF, j1=0; for(let j=1;j<=m;j++) if(!used[j]){ const cur=C[i0-1][j-1]-u[i0]-v[j]; if(cur<minv[j]){ minv[j]=cur; way[j]=j0; } if(minv[j]<d){ d=minv[j]; j1=j; } }
      for(let j=0;j<=m;j++){ if(used[j]){ u[p[j]]+=d; v[j]-=d; } else minv[j]-=d; } j0=j1; } while(p[j0]!==0);
    do{ const j1=way[j0]; p[j0]=p[j1]; j0=j1; } while(j0); }
  const a=new Array(n).fill(-1); for(let j=1;j<=m;j++) if(p[j]) a[p[j]-1]=j-1; return a; }
function fSugReason(p){ const r=[], s=p.st||{}, j=p.pj;
  if(s.lab==="infortunato"||s.lab==="squalificato") r.push(s.lab); else if(s.ps!=null) r.push(`${s.lab==="ballottaggio"?"ballottaggio":"titolare"} ${Math.round((s.ps||0)*100)}%`);
  if(j){ if(j.O>=1.06) r.push("avversario debole"); else if(j.O<=0.94) r.push("avversario forte"); if(j.h>0) r.push("in casa"); if(j.f>=0.1) r.push("in forma"); else if(j.f<=-0.1) r.push("forma in calo"); }
  if(p.rig) r.push(`rigorista${p.rig>1?" ("+p.rig+"°)":""}`); if(p.st&&p.st.diff) r.push("diffidato"); return r.join(", "); }
/* Probabili formazioni */
function fProb(hdr,mid){
  const by={}; Object.entries(FA.PJ).forEach(([fid,p])=>{ (by[p.t]=by[p.t]||[]).push([fid,p]); });
  const ord={p:0,d:1,c:2,a:3};
  const fx=Object.values(FA.CS).filter(c=>c.home).sort((a,b)=>a.utc.localeCompare(b.utc));
  const pr=FA.meta.fonti.probabili||{};
  const side=(tid)=>{ const all=(by[tid]||[]); const slug=FA.T[tid].s;
    const xi=all.filter(([f,p])=>p.st&&(p.st.lab==="titolare"||p.st.lab==="ballottaggio")).sort((a,b)=>ord[a[1].r]-ord[b[1].r]||b[1].st.ps-a[1].st.ps);
    const bench=all.filter(([f,p])=>p.st&&p.st.lab==="panchina"&&(p.st.psub>0||(p.st.sos||0)>=20||(p.st.ps||0)>0)).sort((a,b)=>(b[1].st.ps+b[1].st.psub)-(a[1].st.ps+a[1].st.psub));
    const out=all.filter(([f,p])=>p.st&&(p.st.lab==="infortunato"||p.st.lab==="squalificato"));
    const row=([f,p])=>`<div class="fpr">${fRole(p.r)}<span style="flex:1"><button type="button" class="fpl" onclick="fPC('${f}')">${esc(p.n)}</button> ${fBadges(p)}</span><span class="small" data-tip="Fantacalcio.it / SOS Fanta">${p.st.fc!=null?p.st.fc+"%":"–"} · ${p.st.sos!=null?p.st.sos+"%":"–"}</span> ${fStatus(p)}</div>`;
    const fm=[pr.fc_forms&&pr.fc_forms[slug]?`FC ${pr.fc_forms[slug]}`:"", pr.sos_forms&&pr.sos_forms[slug]?`SOS ${pr.sos_forms[slug]}`:""].filter(Boolean).join(" · ");
    return `<div><h3 style="margin:0 0 6px"><a href="#/t/${tid}" style="color:var(--text)">${esc(FA.T[tid].n)}</a> <span class="muted">${esc(fm)}</span></h3>
     <div class="small" style="margin-bottom:4px">Probabili titolari (${xi.length})</div>${xi.map(row).join("")||'<div class="small">n.d.</div>'}
     <details style="margin-top:6px"><summary class="small">Panchina (${bench.length})</summary>${bench.map(row).join("")}</details>
     ${out.length?`<div class="small" style="margin-top:6px">Indisponibili</div>${out.map(([f,p])=>`<div class="fpr">${fRole(p.r)}<span style="flex:1">${esc(p.n)}</span>${fStatus(p)}</div>`).join("")}`:""}</div>`; };
  $("#app").innerHTML=`${hdr}
   <div class="small" style="margin-bottom:10px">Fonti: SOS Fanta (${pr.sos?pr.sos.partite+" partite":"non disponibile"}) e Fantacalcio.it (${pr.fc?pr.fc.squadre+" squadre":"non disponibile"}). Per ogni giocatore: % titolare Fantacalcio.it · % SOS Fanta; lo stato usa la media delle due fonti (titolare ≥ 70%, ballottaggio 30–70%). Tocca un'etichetta per i dettagli.</div>
   ${(()=>{ if(!fx.length) return `<div class="card small">Nessuna partita in calendario.</div>`;
     const now=Date.now(); const T=c=>new Date(c.utc).getTime();
     const live=fx.find(c=>T(c)<=now&&now<T(c)+2.1*36e5), nxt=fx.find(c=>T(c)>now);
     const cur=fx.find(c=>String(c.mid)===String(mid))||live||nxt||fx[fx.length-1];
     const sideOf=(c,home)=>+Object.keys(FA.CS).find(k=>FA.CS[k].mid===c.mid&&!!FA.CS[k].home===home);
     const lab=c=>`${fT(sideOf(c,true))} – ${fT(sideOf(c,false))} · ${dIt(c.utc,true)}${c===live?" · in corso":""}`;
     const sel=`<select aria-label="Partita" onchange="location.hash='#/fanta/prob/'+this.value">${fx.map(c=>`<option value="${c.mid}" ${c===cur?"selected":""}>${esc(lab(c))}</option>`).join("")}</select>`;
     const i=fx.indexOf(cur);
     return `<div class="fmnav">${dsel(`Partita ${i+1}/${fx.length}`,"ball",lab(cur),sel,"full")}</div>
     <div class="card" style="margin-bottom:14px"><div class="small" style="margin-bottom:8px">${dIt(cur.utc,true)} · arbitro: ${cur.ref?esc(cur.ref):"n.d. (non ancora designato)"} · <a href="#/m/${cur.mid}">scheda partita</a></div><div class="grid g2">${side(sideOf(cur,true))}${side(sideOf(cur,false))}</div></div>`; })()}`;
}

/* Proiezioni */
const FPS={role:"", team:"", st:"prob", sort:"fin", q:""};
function fpSet(k,v){ FPS[k]=v; fProj(null,true); }
function fProj(hdr,keep){
  hdr=hdr||`<div class="small" style="margin:-4px 0 12px">Stime per la ${FA.meta.giornata}ª giornata</div>`;
  const y0=window.scrollY;
  let rows=Object.entries(FA.PJ).filter(([f,p])=>p.pj);
  if(FPS.role) rows=rows.filter(([f,p])=>p.r===FPS.role);
  if(FPS.team) rows=rows.filter(([f,p])=>String(p.t)===FPS.team);
  if(FPS.st==="prob") rows=rows.filter(([f,p])=>p.st&&(p.st.lab==="titolare"||p.st.lab==="ballottaggio"));
  if(FPS.q) rows=rows.filter(([f,p])=>norm(p.n).includes(norm(FPS.q)));
  const key={fin:p=>p.pj.fin, exp:p=>fExp(p,fRes(p.r)), B:p=>p.pj.B, m:p=>p.pj.m, fmv:p=>p.fmv??-9, pp:p=>p.pp, qa:p=>p.qa??-1, val:p=>p.qa?p.pj.fin/p.qa:-1, pyc:p=>p.pj.pyc??-1}[FPS.sort]||(p=>p.pj.fin);
  rows.sort((a,b)=>key(b[1])-key(a[1]));
  const th=(k,l,t)=>`<th class="click" onclick="fpSet('sort','${k}')" ${t?`data-tip="${esc(t)}"`:""} style="${FPS.sort===k?"color:var(--acc)":""}">${l}</th>`;
  $("#app").innerHTML=`${hdr}
  <div class="card"><div class="fctl">${fFiltBtn("proj")}${fSortRow("proj")}</div>
  <div class="scroll"><table class="fstat"><tr><th>Giocatore</th><th>Partita</th><th>Stato</th>${th("pp","Gioca","Probabilità di giocare (titolare o subentro)")}${th("B","Base","Stima base: fantamedia reale ridotta verso la media di ruolo, combinata con i bonus attesi da xG/xA/rigori")}${th("m","×Molt.","Moltiplicatore partita: qualità × avversario, casa/trasferta, forma; limitato a 0,8–1,2")}${th("fin","Stima","Stima finale = base × moltiplicatore (se gioca)")}${th("exp","Attesa","Stima × prob. di giocare + riserva × prob. di non giocare")}${th("fmv","FM reale","Fantamedia reale Fantacalcio.it (presenze con voto)")}<th>Pv</th>${th("qa","Quot.","Quotazione attuale Classic (Fantacalcio.it)")}${th("val","Stima/cr.","Stima finale per credito di quotazione")}${th("pyc","Giallo","Probabilità di ammonizione (gialli/90 FotMob × minuti attesi × fattore arbitro se designato)")}</tr>
   ${rows.slice(0,300).map(([f,p])=>`<tr><td>${fRole(p.r)} ${fLink(f,p)} ${fBadges(p)} <span class="small">${esc(fT(p.t))}</span></td><td class="small">${fOpp(p)}</td><td>${fStatus(p)}</td><td>${pc(p.pp)}</td><td>${f1(p.pj.B,2)}</td><td data-tip="${esc(fMultTip(p))}">${f1(p.pj.m,3)}</td><td><b class="facc">${f1(p.pj.fin,2)}</b></td><td>${f1(fExp(p,fRes(p.r)),2)}</td><td>${f1(p.fmv,2)}</td><td>${p.pv}</td><td>${p.qa??"n.d."}</td><td>${p.qa?f1(p.pj.fin/p.qa,2):"n.d."}</td><td>${p.pj.pyc!=null?pc(p.pj.pyc):"n.d."}</td></tr>`).join("")}</table></div>
  <div class="small" style="margin-top:6px">${rows.length} giocatori${rows.length>300?" (mostrati i primi 300)":""} · tocca l'intestazione per ordinare · R = rigorista, CP = calci piazzati (Fantacalcio.it).</div></div>`;
  fFiltSync(); if(keep) window.scrollTo(0,y0);
}

/* Statistiche giocatori Fantacalcio */
const FSS={sort:"fmv",dir:-1,role:"",mr:"",team:"",minp:3,q:""};
function fsSet(k,v){ if(k==="sort"){ if(FSS.sort===v) FSS.dir=-FSS.dir; else { FSS.sort=v; FSS.dir=-1; } } else FSS[k]=k==="minp"?+v:v; fStats(null,true); }
function fTrend(p){ const l=p.l5||[]; if(!l.length||p.fmv==null) return null; return l.reduce((a,x)=>a+x[1],0)/l.length-p.fmv; }
function fSpark(p){ const l=p.l5||[]; if(!l.length) return "n.d."; return `<span class="fspark">${l.map(x=>{ const c=x[1]>=7?"#4fbf86":x[1]>=6?"#a2afc1":"#d0605e"; return `<i style="background:${c}" title="${x[0]}ª: FV ${f1(x[1],1)} (voto ${f1(x[2],1)})">${f1(x[1],1)}</i>`; }).join("")}</span>`; }
const FLBK={fmv:"f_fmv",mv:"f_mv",pres:"f_pres",pv:"f_pv",gol:"f_gol",ass:"f_ass",amm:"f_amm",esp:"f_esp",bon:"f_bon",qa:"f_qa",fvm:"f_fvm",xg90:"xg90",xa90:"xa90",min:"min"};
function fStats(hdr,keep){
  hdr=hdr||""; const y0=window.scrollY;
  let rows=Object.entries(FA.PJ).filter(([f,p])=>(p.pres||0)>=FSS.minp);
  if(FSS.role) rows=rows.filter(([f,p])=>p.r===FSS.role);
  if(FSS.mr) rows=rows.filter(([f,p])=>fMantra(p).includes(FSS.mr));
  if(FSS.team) rows=rows.filter(([f,p])=>String(p.t)===FSS.team);
  if(FSS.q) rows=rows.filter(([f,p])=>norm(p.n).includes(norm(FSS.q)));
  const P9=(p,k)=>p.p90&&p.p90[k]!=null?p.p90[k]:null;
  const C=[ // [chiave, etichetta, valore, formato, spiegazione]
    ["fmv","FM",p=>p.fmv,v=>f1(v,2),"Fantamedia reale (Fantacalcio.it, solo partite con voto)"],
    ["mv","MV",p=>p.mv,v=>f1(v,2),"Media voto in pagella"],
    ["pres","Pres.",p=>p.pres,v=>v,"Presenze a referto Fantacalcio.it (con o senza voto)"],
    ["pv","PV",p=>p.pv,v=>v,"Partite con voto"],
    ["gol","Gol",p=>p.gol,v=>v,"Gol segnati (per i portieri: n.d. qui, vedi Gs)"],
    ["ass","Ass",p=>p.ass,v=>v,"Assist"],
    ["rc","Rig. c/s",p=>(p.rs||0)+(p.rsb||0),(v,p)=>`${v}/${p.rs||0}`,"Rigori calciati / segnati (calciati = segnati + sbagliati)"],
    ["amm","Amm",p=>p.amm,v=>v,"Ammonizioni"],["esp","Esp",p=>p.esp,v=>v,"Espulsioni"],
    ["bon","Bonus/malus",p=>p.bon,v=>(v>0?"+":"")+f1(v,1),"Somma di (fantavoto − voto) nelle partite con voto"],
    ["xg90","xG/90",p=>P9(p,"xg90"),v=>f1(v,2),"Gol attesi per 90′ (FotMob)"],
    ["xa90","xA/90",p=>P9(p,"xa90"),v=>f1(v,2),"Assist attesi per 90′ (FotMob)"],
    ["min","Min",p=>P9(p,"min"),v=>v==null?"n.d.":Math.round(v),"Minuti giocati in Serie A (FotMob)"],
    ["qa","Qt.",p=>p.qa,v=>v,"Quotazione attuale Classic (Fantacalcio.it)"],
    ["fvm","FVM",p=>p.fvm,v=>v,"Fantavalore di mercato (Fantacalcio.it)"],
    ["fin","Stima",p=>p.pj?p.pj.fin:null,v=>f1(v,2),`Stima fantavoto per la ${FA.meta.giornata}ª giornata (se gioca)`],
    ["pp","% tit.",p=>p.st?p.st.ps:null,v=>pc(v),"Probabilità di partire titolare (media Fantacalcio.it / SOS Fanta)"],
    ["tr","Trend",p=>fTrend(p),v=>(v>0?"+":"")+f1(v,2),"Media fantavoto ultime 5 con voto − fantamedia stagionale"]];
  const col=C.find(c=>c[0]===FSS.sort)||C[0];
  rows.sort((a,b)=>{ const x=col[2](a[1]), y=col[2](b[1]); if(x==null&&y==null) return 0; if(x==null) return 1; if(y==null) return -1; return FSS.dir*(x-y); });
  const fmt=(c,p)=>{ const v=c[2](p); return v==null?"n.d.":c[3](v,p); };
  const th=c=>`<th class="click" onclick="fsSet('sort','${c[0]}')" data-tip="${esc(c[4])}" style="${FSS.sort===c[0]?"color:var(--acc)":""}">${c[1]}${FSS.sort===c[0]?(FSS.dir<0?" ↓":" ↑"):""}</th>`;
  const sel=(k,opts,cur)=>`<select onchange="fsSet('${k}',this.value)">${opts.map(([v,l])=>`<option value="${v}" ${String(cur)===String(v)?"selected":""}>${esc(l)}</option>`).join("")}</select>`;
  $("#app").innerHTML=`${hdr}
  <div class="card"><div class="fctl">${fFiltBtn("stats")}${fSortRow("stats",C)}</div>
  <div class="scroll"><table class="fstat"><tr><th>Giocatore</th>${C.map(th).join("")}<th data-tip="Fantavoti delle ultime 5 partite con voto">Ultime 5</th></tr>
   ${rows.slice(0,400).map(([f,p])=>{ const ok=p.fm&&D.P[p.fm]; return `<tr${ok?' class="rowlink"':""}><td>${fRole(p.r)}${fMantraBadge(p)} ${ok?`<a href="#/p/${p.fm}"><b>${esc(p.n)}</b></a>`:`<b>${esc(p.n)}</b>`} ${fBadges(p)} <span class="small">${esc(fT(p.t))}</span></td>${C.map(c=>{ const lk=ok&&FLBK[c[0]]&&c[2](p)!=null; return `<td${lk?` class="lbcell" data-lb="p|${p.fm}|${FLBK[c[0]]}"`:""}${c[0]===FSS.sort?' style="color:var(--acc)"':""}>${fmt(c,p)}</td>`; }).join("")}<td>${fSpark(p)}</td></tr>`; }).join("")}</table></div>
  <div class="small" style="margin-top:6px">${rows.length} giocatori${rows.length>400?" (mostrati i primi 400)":""} · tocca un'intestazione per ordinare (di nuovo per invertire) · tocca un nome per la scheda giocatore, un valore per la top 30 in quella statistica · fonti: voti, quotazioni, ruoli Mantra Fantacalcio.it; xG/xA e minuti FotMob · R = rigorista, CP = calci piazzati.</div></div>`;
  fFiltSync(); if(keep) window.scrollTo(0,y0);
}

/* Voti */
function fVoti(hdr,g,hm){
  const gs=FA.meta.giornate_voti; const fbG=[...new Set(FA.VFB.map(r=>r[0]))];
  const all=[...new Set([...gs,...fbG])].sort((a,b)=>a-b); g=+g||all[all.length-1];
  const isFC=gs.includes(g);
  let body="";
  if(isFC){
    const rows=FA.V.filter(r=>r[0]===g); const byT={};
    rows.forEach(r=>{ (byT[r[16]]=byT[r[16]]||[]).push(r); });
    const seen=new Set(); const matches=[];
    Object.keys(byT).forEach(t=>{ const r=byT[t][0]; const key=[+t,r[17]].sort().join("-"); if(seen.has(key)) return; seen.add(key); matches.push(r[15]?[+t,r[17]]:[r[17],+t]); });
    const tbl=(tid)=>{ const rs=(byT[tid]||[]).slice().sort((a,b)=>"pdca".indexOf((FA.PJ[a[1]]||{}).r||"c")-"pdca".indexOf((FA.PJ[b[1]]||{}).r||"c"));
      return `<div><h3 style="margin:0 0 6px">${esc(fT(tid))}</h3><table><tr><th>Giocatore</th><th>V</th><th>FV</th><th>Bonus/malus</th></tr>${rs.map(r=>{ const p=FA.PJ[r[1]]||{n:"#"+r[1],r:"c"};
        const tg=(t,c,tip)=>`<span class="ftag" style="background:${c}" title="${tip}">${t}</span>`;
        const b=[r[6]?tg("Gol"+(r[6]>1?" ×"+r[6]:""),"#3f7d5a","Gol segnati"):"", r[12]?tg("Assist"+(r[12]>1?" ×"+r[12]:""),"#2f6a8a","Assist"):"", r[4]?tg("&nbsp;","#d9b838","Ammonito"):"", r[5]?tg("&nbsp;","#c0392b","Espulso"):"", r[7]?tg("−"+r[7]+" GS","#6b4a4a","Gol subiti"):"", r[9]?tg("Rig. ✓"+(r[9]>1?r[9]:""),"#3f7d5a","Rigore segnato"):"", r[10]?tg("Rig. ✗","#8a4b4b","Rigore sbagliato"):"", r[11]?tg("Rig. parato","#2f6a8a","Rigore parato"):"", r[8]?tg("Autogol","#8a4b4b","Autogol"):"", r[13]?tg("MVP","#a0782f","Migliore in campo"):"", r[14]?`<span class="small">↑ entrato</span>`:""].filter(Boolean).join(" ");
        return `<tr><td>${fRole(p.r)} ${fLink(r[1],p)}</td><td>${r[2]==null?"s.v.":f1(r[2],1)}</td><td><b>${r[3]==null?"s.v.":f1(r[3],1)}</b></td><td class="small" style="white-space:normal">${b}</td></tr>`; }).join("")}</table></div>`; };
    const fxr=((typeof MD!=="undefined"&&MD.F[55])||[]).filter(x=>x[1]===g); const utcOf=(h,a)=>{ const x=fxr.find(x=>(x[3]===h&&x[4]===a)||(x[3]===a&&x[4]===h)); return x?x[2]:""; };
    matches.sort((m1,m2)=>(utcOf(...m1)||"").localeCompare(utcOf(...m2)||""));
    const now=Date.now(); const live=matches.find(m=>{ const u=utcOf(...m); return u&&new Date(u).getTime()<=now&&now<new Date(u).getTime()+2.1*36e5; });
    const done=matches.filter(m=>{ const u=utcOf(...m); return u&&new Date(u).getTime()<now; });
    const cur=matches.find(m=>String(m[0])===String(hm))||live||done[done.length-1]||matches[0];
    const sc=h=>{ const r=(byT[h]||[])[0]; return r?`${r[18]}–${r[19]}`:"–"; };
    const lab=m=>`${fT(m[0])} ${sc(m[0])} ${fT(m[1])}${utcOf(...m)?" · "+dIt(utcOf(...m),true):""}${m===live?" · in corso":""}`;
    body=cur?`<div class="fmnav">${dsel(`Partita ${matches.indexOf(cur)+1}/${matches.length}`,"ball",lab(cur),`<select aria-label="Partita" onchange="location.hash='#/fanta/voti/${g}/'+this.value">${matches.map(m=>`<option value="${m[0]}" ${m===cur?"selected":""}>${esc(lab(m))}</option>`).join("")}</select>`,"full")}</div>
      <div class="card" style="margin-bottom:14px"><div class="grid g2">${tbl(cur[0])}${tbl(cur[1])}</div></div>`:`<div class="card small">Nessun voto per questa giornata.</div>`;
    body=`<div class="small" style="margin-bottom:10px">Fonte: <b>Fantacalcio.it</b> · voto della redazione (V) e fantavoto (FV) · s.v. = senza voto. Uso personale.</div>`+body;
  } else {
    const rows=FA.VFB.filter(r=>r[0]===g); const byT={}; rows.forEach(r=>{ (byT[r[4]]=byT[r[4]]||[]).push(r); });
    body=`<div class="card" style="margin-bottom:10px;border-color:#a0782f"><b>Voti Fantacalcio.it non ancora disponibili per la ${g}ª giornata.</b> <span class="small">Mostro il <b>voto FotMob</b> (scala diversa, non ufficiale per il fantacalcio).</span></div>`+
      `<div class="grid g3">${Object.keys(byT).map(t=>`<div class="card"><h3>${esc(fT(+t))}</h3><table><tr><th>Giocatore</th><th>Voto FotMob</th></tr>${byT[t].sort((a,b)=>b[3]-a[3]).map(r=>`<tr><td>${plink(r[2],r[1])}</td><td>${f1(r[3],1)}</td></tr>`).join("")}</table></div>`).join("")}</div>`;
  }
  // classifica fantamedia
  const fmTop=Object.entries(FA.PJ).filter(([f,p])=>p.pv>=Math.max(3,Math.floor(gs.length/2))).sort((a,b)=>b[1].fmv-a[1].fmv);
  const top=r=>fmTop.filter(([f,p])=>p.r===r).slice(0,8).map(([f,p])=>`<tr><td>${fLink(f,p)} <span class="small">${esc(fT(p.t))}</span></td><td>${p.pv}</td><td>${f1(p.mv,2)}</td><td><b>${f1(p.fmv,2)}</b></td></tr>`).join("");
  $("#app").innerHTML=`${hdr}
   <div style="margin-bottom:12px">${dsel("Giornata","cal",g+"ª giornata"+(gs.includes(g)?"":" (FotMob)"),`<select aria-label="Giornata" onchange="location.hash='#/fanta/voti/'+this.value">${all.map(x=>`<option value="${x}" ${x===g?"selected":""}>${x}ª giornata${gs.includes(x)?"":" (FotMob)"}</option>`).join("")}</select>`,"full")}</div>${body}
   <h3 class="fsh">Migliori fantamedie <span class="muted">minimo ${Math.max(3,Math.floor(gs.length/2))} voti</span></h3>
   <div class="grid g2">${"pdca".split("").map(r=>`<div class="card"><h3>${FRN[r]}</h3><table><tr><th>Giocatore</th><th>Pv</th><th>MV</th><th>FM</th></tr>${top(r)}</table></div>`).join("")}</div>`;
}

/* Calendario difficoltà */
function fCal(hdr,mode){
  mode=mode||"tot"; const idx={att:6,dif:7,tot:8}[mode]; const COLS=["","#2f7a52","#5b9a6b","#56637a","#a0603a","#8a3b3b"];
  const rounds=[...new Set(Object.values(FA.CAL).flat().map(c=>c[0]))].sort((a,b)=>a-b);
  const teams=Object.keys(FA.CAL).map(t=>[t,FA.CAL[t]]).sort((a,b)=>a[1].reduce((s,c)=>s+c[idx],0)-b[1].reduce((s,c)=>s+c[idx],0));
  $("#app").innerHTML=`<div class="fsub">Difficoltà · prossime ${rounds.length} giornate</div>${hdr}
   ${(()=>{ const O=[["tot","Complessiva"],["att","Per gli attaccanti"],["dif","Per difesa e portiere"]]; return `<div style="margin-bottom:12px">${dsel("Difficoltà","target",(O.find(o=>o[0]===mode)||O[0])[1],`<select aria-label="Difficoltà" onchange="location.hash='#/fanta/cal/'+this.value">${O.map(([k,l])=>`<option value="${k}" ${k===mode?"selected":""}>${l}</option>`).join("")}</select>`,"full")}</div>`; })()}
   <div class="card scroll"><table><tr><th>Squadra</th>${rounds.map(r=>`<th style="text-align:center">${r}ª</th>`).join("")}<th>Media</th></tr>
   ${teams.map(([t,cs])=>`<tr><td><a href="#/t/${t}" style="color:var(--text)">${esc(fT(t))}</a></td>${rounds.map(r=>{ const c=cs.find(x=>x[0]===r); if(!c) return "<td></td>"; return `<td style="text-align:center"><span class="fcal" style="background:${COLS[c[idx]]}" data-tip="${esc(`${c[2]?"In casa":"In trasferta"} vs ${fT(c[1])} · ${dIt(c[5],true)} · attacco: xGA avversario ×${f1(1/c[3],2)} della media · difesa: xG avversario ×${f1(c[4],2)} della media`)}">${esc((fT(c[1])||"").slice(0,3).toUpperCase())} ${c[2]?"C":"T"}</span></td>`; }).join("")}<td>${f1(cs.reduce((s,c)=>s+c[idx],0)/cs.length,1)}</td></tr>`).join("")}</table>
   <div class="legend" style="margin-top:8px">${[1,2,3,4,5].map(i=>`<span><i style="background:${COLS[i]};border-radius:3px"></i>${["","molto facile","facile","media","difficile","molto difficile"][i]}</span>`).join("")}</div>
   <div class="small" style="margin-top:6px">Difficoltà da xG FotMob a partita (ridotti verso la media lega): per gli attaccanti conta quanto concede l'avversario (xG subiti), per difesa/portiere quanto produce (xG fatti); in trasferta ×1,08, in casa ×0,92.</div></div>`;
}

/* Extra */
function fExtra(hdr){
  const P=Object.entries(FA.PJ);
  const likely=([f,p])=>p.st&&(p.st.lab==="titolare"||p.st.lab==="ballottaggio");
  const tr=(rows,cols)=>`<table>${rows.map(r=>`<tr>${cols.map(c=>`<td>${c(r)}</td>`).join("")}</tr>`).join("")||`<tr><td class="small">Nessun dato</td></tr>`}</table>`;
  const nm=([f,p])=>`${fRole(p.r)} ${fLink(f,p)} <span class="small">${esc(fT(p.t))}</span>`;
  // rigoristi
  const byT={}; P.forEach(([f,p])=>{ if(p.rig||p.cp) (byT[p.t]=byT[p.t]||[]).push([f,p]); });
  const rig=Object.keys(byT).sort((a,b)=>fT(a).localeCompare(fT(b))).map(t=>{ const L=byT[t]; const r=L.filter(x=>x[1].rig).sort((a,b)=>a[1].rig-b[1].rig), c=L.filter(x=>x[1].cp).sort((a,b)=>a[1].cp-b[1].cp);
    return `<tr><td>${esc(fT(t))}</td><td style="white-space:normal">${r.map(x=>`${x[1].rig}. ${esc(x[1].n)}`).join(", ")}</td><td style="white-space:normal">${c.map(x=>`${x[1].cp}. ${esc(x[1].n)}`).join(", ")}</td></tr>`; }).join("");
  // porta inviolata
  const cs=Object.entries(FA.CS).sort((a,b)=>b[1].cs-a[1].cs);
  // cartellini
  const cards=P.filter(likely).filter(([f,p])=>p.pj&&p.pj.pyc!=null).sort((a,b)=>b[1].pj.pyc-a[1].pj.pyc).slice(0,15);
  const diff=P.filter(([f,p])=>p.st&&p.st.diff);
  // trend forma
  const tr5=P.filter(([f,p])=>p.l5&&p.l5.length>=3&&p.fmv!=null).map(([f,p])=>[f,p,p.l5.reduce((s,x)=>s+x[1],0)/p.l5.length-p.fmv]);
  const up=tr5.slice().sort((a,b)=>b[2]-a[2]).slice(0,10), dn=tr5.slice().sort((a,b)=>a[2]-b[2]).slice(0,10);
  // sopra/sotto xG
  const gx=P.filter(([f,p])=>p.gmxg!=null&&p.p90&&p.p90.min>=450);
  const over=gx.slice().sort((a,b)=>b[1].gmxg-a[1].gmxg).slice(0,10), under=gx.slice().sort((a,b)=>a[1].gmxg-b[1].gmxg).slice(0,10);
  // differenziali e valore
  const med=FA.meta.fvm_med||{};
  const dif=P.filter(([f,p])=>p.pj&&p.st&&p.st.ps>=0.7&&p.fvm!=null&&p.fvm<=(med[p.r]||0)).sort((a,b)=>(b[1].pj.fin-FA.meta.ruoli[b[1].r].fm)-(a[1].pj.fin-FA.meta.ruoli[a[1].r].fm)).slice(0,12);
  const val=r=>P.filter(([f,p])=>p.r===r&&p.pj&&p.qa&&p.pv>=3&&p.st&&p.st.ps>=0.6).map(([f,p])=>[f,p,(p.pj.B-FA.meta.ruoli[r].fm)/p.qa]).sort((a,b)=>b[2]-a[2]).slice(0,6);
  $("#app").innerHTML=`${hdr}<div class="grid g2">
   <div class="card"><h3>Porta inviolata · ${FA.meta.giornata}ª giornata</h3><table><tr><th>Squadra</th><th>Avversario</th><th>Gol attesi subiti</th><th>P(inviolata)</th></tr>${cs.map(([t,c])=>`<tr><td>${esc(fT(t))}</td><td class="small">${c.home?"vs":"@"} ${esc(fT(c.opp))}</td><td>${f1(c.lam,2)}</td><td><b>${pc(c.cs)}</b></td></tr>`).join("")}</table><div class="small" style="margin-top:6px">P = e^(−gol attesi), Poisson. Calibrazione nel <a href="#/fanta/metodo">backtest</a>.</div></div>
   <div class="card"><h3>Rischio cartellino <span class="muted">probabili titolari</span></h3>${tr(cards,[nm,([f,p])=>`<span class="small">${fOpp(p)}</span>`,([f,p])=>`<b>${pc(p.pj.pyc)}</b>`,([f,p])=>`<span class="small">${p.pj.reff!=null?"arbitro ×"+f1(p.pj.reff,2):"arbitro n.d."}</span>`])}
    <div class="small" style="margin-top:6px">Gialli/90 FotMob (prior 0,2/90 su 450′) × minuti attesi; fattore arbitro = media gialli dell'arbitro in Serie A / media lega (${f1(FA.meta.lgy,2)} a partita) quando è designato.</div>
    ${diff.length?`<h3 style="margin-top:12px">Diffidati</h3><div class="small">${diff.map(([f,p])=>`${esc(p.n)} (${esc(fT(p.t))})`).join(", ")}</div>`:""}</div>
   <div class="card"><h3>In forma <span class="muted">media ultimi 5 FV − fantamedia</span></h3>${tr(up,[nm,r=>`<b style="color:#6fd49a">+${f1(r[2],2)}</b>`,r=>`<span class="small">${r[1].l5.map(x=>f1(x[1],1)).join(" · ")}</span>`])}</div>
   <div class="card"><h3>In calo</h3>${tr(dn,[nm,r=>`<b style="color:#e08a8a">${f1(r[2],2)}</b>`,r=>`<span class="small">${r[1].l5.map(x=>f1(x[1],1)).join(" · ")}</span>`])}</div>
   <div class="card"><h3>Sopra gli xG <span class="muted">gol − xG (FotMob, ≥450′)</span></h3>${tr(over,[nm,([f,p])=>`${p.g_fm} gol / ${f1(p.xg_fm,2)} xG`,([f,p])=>`<b>+${f1(p.gmxg,2)}</b>`])}<div class="small">Possibile calo: la finalizzazione oltre gli xG tende a non durare.</div></div>
   <div class="card"><h3>Sotto gli xG</h3>${tr(under,[nm,([f,p])=>`${p.g_fm} gol / ${f1(p.xg_fm,2)} xG`,([f,p])=>`<b>${f1(p.gmxg,2)}</b>`])}<div class="small">Possibile risalita: crea occasioni ma segna meno del previsto.</div></div>
   <div class="card"><h3>Scelte differenzianti <span class="muted">titolari probabili con FVM sotto la mediana di ruolo</span></h3>${tr(dif,[nm,([f,p])=>`<span class="small">${fOpp(p)}</span>`,([f,p])=>`stima <b>${f1(p.pj.fin,2)}</b>`,([f,p])=>`<span class="small">FVM ${p.fvm}</span>`])}<div class="small">Il FVM (Fanta Valore di Mercato, Fantacalcio.it) riflette quanto un giocatore è ambito: è usato come indicatore di diffusione, i dati reali sulle formazioni schierate non sono pubblici.</div></div>
   <div class="card"><h3>Valore vs quotazione <span class="muted">(stima base − media ruolo) per credito</span></h3>${"pdca".split("").map(r=>`<div class="small" style="margin-top:6px">${FRN[r]}</div>${tr(val(r),[nm,x=>`base ${f1(x[1].pj.B,2)}`,x=>`quot. ${x[1].qa}`,x=>`<b>${f1(x[2]*10,2)}</b>/10 cr.`])}`).join("")}</div>
   <div class="card"><h3>Rigoristi e calci piazzati <span class="muted">gerarchie Fantacalcio.it</span></h3><table><tr><th>Squadra</th><th>Rigori</th><th>Calci piazzati</th></tr>${rig}</table></div>
  </div>`;
}

/* Metodo e backtest */
function fMetodo(hdr){
  const bt=FA.BT, a=bt.all, o=bt.oos, c=FA.CSB, m=FA.meta, st=(m.fonti||{}).stato||{}, pr=(m.fonti||{}).probabili||{};
  const row=(l,s)=>s?`<tr><td>${l}</td><td>${s.n}</td><td>${f1(s.rmse_final,3)}</td><td>${f1(s.rmse_base,3)}</td><td>${f1(s.rmse_6,3)}</td><td>${f1(s.mae_final,3)}</td><td>${f1(s.mae_6,3)}</td><td>${f1(s.r_final,3)}</td><td>${f1(s.r_base,3)}</td><td>${s.pair!=null?pc(s.pair,1):"n.d."}</td><td>${s.pair_base!=null?pc(s.pair_base,1):"n.d."}</td></tr>`:"";
  const ok=v=>v?'<b style="color:#6fd49a">funziona</b>':'<b style="color:#e08a8a">non disponibile</b>';
  $("#app").innerHTML=`${hdr}<div class="grid g2">
  <div class="card"><h3>Fonti (ultimo aggiornamento)</h3><table>
   <tr><td>SOS Fanta · probabili formazioni</td><td>${ok(st.sos)}</td></tr><tr><td>Fantacalcio.it · probabili formazioni</td><td>${ok(st.fc_prob)}</td></tr>
   <tr><td>Fantacalcio.it · voti e fantavoti</td><td>${st.voti_last?`<b style="color:#6fd49a">giornate 1–${st.voti_last}</b>`:ok(false)}</td></tr><tr><td>Fantacalcio.it · quotazioni e FVM</td><td>${ok(st.fc_quot)}</td></tr>
   <tr><td>Fantacalcio.it · rigoristi e calci piazzati</td><td>${ok(st.fc_rig)}</td></tr><tr><td>FotMob · arbitri prossima giornata</td><td>${st.arbitri?st.arbitri+" designati":"non ancora designati (n.d.)"}</td></tr>
   <tr><td>FotMob · statistiche, xG, partite</td><td><b style="color:#6fd49a">funziona</b></td></tr></table>
   <div class="small" style="margin-top:6px">Giocatori Fantacalcio.it abbinati a FotMob: ${m.abbinati_fotmob[0]} su ${m.abbinati_fotmob[1]}. Pagine scaricate una volta al giorno con pause di 2,5 s; uso personale.</div></div>
  <div class="card"><h3>Stima del fantavoto</h3><div class="small" style="line-height:1.6">
   <b>Base</b> = ${f1(1-m.w,2)} × [media voto ridotta + bonus attesi] + ${f1(m.w,2)} × fantamedia ridotta. "Ridotta" = (n·media + ${m.kfm}·media di ruolo)/(n+${m.kfm}), n = presenze con voto.
   Bonus attesi a partita = 3·npxG + 1·xA + rigori (quota del rigorista × rigori/partita della squadra × ${f1(0.78*3-0.22*3,2)}) − 0,5·gialli − 1·rossi; per il portiere: − gol attesi subiti (xGA a partita della squadra).<br>
   <b>Moltiplicatore</b> = 1 + ${f1(m.beta[0],2)}×(O−1)×q + ${f1(m.beta[1],2)}×casa + ${f1(m.beta[2],2)}×forma, limitato a 0,8–1,2. q = base/media ruolo (0,7–1,4); O = forza avversario: per centrocampisti e attaccanti xG concessi dall'avversario / media lega, per difensori e portieri media lega / xG prodotti dall'avversario (0,6–1,6); casa = +1/−1; forma = (media ultimi 5 FV − base)/media ruolo × n5/(n5+2).
   Coefficienti scelti con una ricerca a griglia che minimizza l'errore quadratico nel backtest.<br>
   <b>Stima finale</b> = base × moltiplicatore. <b>Attesa</b> = stima × P(gioca) + riserva × (1 − P(gioca)).<br>
   <b>P(gioca)</b> = P(titolare) + (1 − P(titolare)) × P(subentro). P(titolare) = media delle % di Fantacalcio.it e SOS Fanta (0 se la fonte copre la squadra ma non elenca il giocatore; 0 se squalificato); P(subentro) = % panchina Fantacalcio.it (25% se solo SOS lo dà in panchina).
   Minuti attesi = P(titolare) × minuti medi da titolare (FotMob) + (1 − P(titolare)) × P(subentro) × 20′.</div></div>
  <div class="card"><h3>La mia squadra · totale atteso</h3><div class="small" style="line-height:1.6">Simulazione Monte Carlo (6.000 giornate) della sola tua squadra: in fantacalcio i punteggi delle due squadre sono eventi indipendenti, quindi non serve la formazione avversaria. Ogni titolare gioca con probabilità P(gioca); se gioca il fantavoto è estratto da una normale con media = stima finale e deviazione = deviazione storica del giocatore ridotta verso quella di ruolo; il voto puro (per il modificatore) è correlato al fantavoto (ρ ≈ 0,7). Se non gioca entra il primo panchinaro dello stesso ruolo (P/D/C/A) che gioca, in ordine di panchina (oppure, a scelta, media di ruolo, 6 d'ufficio o 0). Le sostituzioni Mantra per casella non sono modellate.
   Modificatore difesa (opzionale, con almeno 4 difensori): media voto di portiere + 3 migliori difensori: ≥6 → +1, ≥6,5 → +3, ≥7 → +6.
   Dal totale: intervallo 80% (10°–90° percentile), probabilità di superare le soglie scelte e distribuzione dei gol fantacalcio (${fGTxt()}, impostabile in La mia squadra). Range del singolo giocatore = stima ± 1,28 deviazioni, se gioca. I giocatori sono trattati come indipendenti: la correlazione tra compagni di squadra non è modellata.</div></div>
  <div class="card"><h3>Porta inviolata</h3><div class="small" style="line-height:1.6">Gol attesi subiti = xGA/partita della squadra × (xG/partita dell'avversario ÷ media lega) × fattore campo (xG medi in casa/fuori ÷ media); P = e^(−gol attesi).</div>
   ${c?`<table style="margin-top:8px"><tr><th>Prob. prevista</th><th>Partite</th><th>Media prevista</th><th>Inviolate reali</th></tr>${c.bins.map(b=>`<tr><td>${b[0]}</td><td>${b[1]}</td><td>${f1(b[2],1)}%</td><td>${f1(b[3],1)}%</td></tr>`).join("")}</table><div class="small" style="margin-top:6px">${c.n} partite (dalla 4ª giornata, solo dati precedenti). Brier ${f1(c.brier,4)} contro ${f1(c.brier_base,4)} usando sempre la media (${f1(c.tasso,1)}%).</div>`:""}</div>
  </div>
  <div class="card" style="margin-top:14px"><h3>Backtest della stima fantavoto <span class="muted">giornate ${bt.gmin}–${m.giornate_voti[m.giornate_voti.length-1]}, solo dati precedenti alla giornata stimata</span></h3>
   <div class="scroll"><table><tr><th>Campione</th><th>Voti</th><th data-tip="Errore quadratico medio">RMSE finale</th><th>RMSE base</th><th>RMSE "6 fisso"</th><th>MAE finale</th><th>MAE "6 fisso"</th><th>Correlazione finale</th><th>Corr. base</th><th data-tip="Coppie di giocatori dello stesso ruolo nella stessa giornata con stima diversa di almeno 0,5: quante volte il migliore stimato ha preso il fantavoto più alto">Scelta giusta tra due</th><th>idem base</th></tr>
   ${row("Tutte le giornate",a)}${o?row(`Fuori campione (coeff. stimati prima della ${o.giornate[0]}ª, misurati ${o.giornate[0]}ª–${o.giornate[1]}ª)`,o):""}${"pdca".split("").map(r=>row(FRN[r],bt.ruoli[r])).join("")}</table></div>
   <div class="small" style="margin-top:8px;line-height:1.6">Il moltiplicatore riduce l'errore quadratico (${f1(a.rmse_base,3)} → ${f1(a.rmse_final,3)}) e aumenta la correlazione (${f1(a.r_base,3)} → ${f1(a.r_final,3)}); fuori campione ${o?`${f1(o.rmse_base,3)} → ${f1(o.rmse_final,3)}`:"n.d."}. Il moltiplicatore va nella direzione giusta nel ${pc(a.dir_ok,1)} dei casi in cui sposta la stima.
   L'errore assoluto medio resta vicino a quello di "6 fisso" perché il fantavoto è asimmetrico (molti 6, pochi bonus grandi): la stima è una media, pensata per sommare punteggi e confrontare giocatori, non per indovinare il voto esatto. Il backtest misura i fantavoti dei giocatori che hanno preso voto; l'accuratezza delle probabili formazioni non è verificabile a ritroso (gli archivi storici delle probabili non sono disponibili) e la gerarchia dei rigoristi usata è quella attuale.</div>
   <div class="scroll" style="margin-top:8px"><table><tr><th>Giornata</th><th>Voti</th><th>MAE finale</th><th>MAE base</th><th>MAE 6 fisso</th></tr>${bt.giornate.map(g=>`<tr><td>${g[0]}ª</td><td>${g[1]}</td><td>${f1(g[2],3)}</td><td>${f1(g[3],3)}</td><td>${f1(g[4],3)}</td></tr>`).join("")}</table></div></div>
  <div class="card" style="margin-top:14px"><h3>Moduli e ruoli Mantra</h3><div class="small" style="line-height:1.6">${FA.MANTRA&&FA.MANTRA.ok?`Moduli e idoneità per casella dalla tabella ufficiale «sostituzioni per schema» di Fantacalcio.it (<a href="${esc(FA.MANTRA.pdf)}" target="_blank" rel="noopener">PDF</a>, linkata nel <a href="${esc(FA.MANTRA.src)}" target="_blank" rel="noopener">regolamento Mantra</a>; scaricata il ${esc(fDate(FA.MANTRA.agg))}). ${FA.MANTRA.note.map(esc).join(" ")} Ruoli Mantra dei giocatori: listone quotazioni Fantacalcio.it. Nell'app puoi comunque mettere chiunque in qualsiasi casella: le caselle fuori ruolo vengono segnalate; la «Formazione suggerita» usa solo caselle ammesse (ok), e solo se nessun modulo è completabile ammette fuori posizione con malus −1.`:`Tabella moduli Mantra n.d. (download non riuscito): disponibili solo i moduli Classic.`}</div></div>
  <div class="card" style="margin-top:14px"><h3>Non disponibile (n.d.)</h3><div class="small" style="line-height:1.6">Percentuali di possesso reali nelle leghe (chi schiera chi): non pubbliche, sostituite dal FVM come indicatore. Arbitro: n.d. finché non è designato (di solito 2–3 giorni prima). Storico delle probabili formazioni: non disponibile, quindi niente backtest delle titolarità. Bonus porta inviolata per il portiere: non incluso perché il fantavoto ufficiale Fantacalcio.it non lo prevede (la probabilità è mostrata a parte).</div></div>`;
}
/* aggiornamento remoto dei dati fantacalcio */
async function loadFantaRemote(){
  try{ const base=(localStorage.getItem("remoteUrl")||(typeof DEFAULT_URL!=="undefined"?DEFAULT_URL:"")).replace(/app_data\.json$/,"fanta.json"); if(!base) return;
    const r=await fetch(base,{cache:"no-store"}); if(!r.ok) return; const j=await r.json();
    if(j&&j.meta&&(!FA||j.meta.agg>FA.meta.agg)){ FA=j; fBuildModuli(); if(typeof FAMAP!=="undefined") FAMAP=null; if(location.hash.startsWith("#/fanta")) route(); } }catch(e){}
}
setTimeout(loadFantaRemote,1500);

/* ===================== La mia squadra (t105u/t107u/t108u): una sola pagina =====================
   In alto Modo + Modulo + impostazioni; poi il riepilogo (totale atteso e gol), l'XI, la panchina e il resto della rosa.
   Dettagli del giocatore, impostazioni e modifica rosa si aprono in un foglio dal basso. */
const FRP={p:"Portieri",d:"Difensori",c:"Centrocampisti",a:"Attaccanti"};
const FCOLS=["","#2f7a52","#5b9a6b","#56637a","#a0603a","#8a3b3b"], FDIFF=["","molto facile","facile","media","difficile","molto difficile"];
function fRisk(p){ const s=p.st||{}, r=[];
  if(s.lab==="infortunato") r.push(["infortunato",3]); if(s.lab==="squalificato") r.push(["squalificato",3]);
  if(s.dub) r.push(["in dubbio",2]); if(s.diff) r.push(["diffidato: al prossimo giallo salta una giornata",2]);
  if(s.lab==="ballottaggio") r.push([`ballottaggio${s.bal&&s.bal[1]?" con "+s.bal[1]:""}`,1]); if(s.lab==="panchina") r.push(["partirebbe dalla panchina",1]);
  if(!p.st) r.push(["non nelle probabili formazioni",1]); if(!p.pj) r.push(["la sua squadra non gioca",3]); return r; }
function fRiskLv(p){ return fRisk(p).reduce((a,x)=>Math.max(a,x[1]),0); }
function fRiskIc(p){ const r=fRisk(p), lv=fRiskLv(p); return lv?`<span class="frk r${lv}" aria-label="${esc(r.map(x=>x[0]).join(", "))}">${lv>=3?"✕":"!"}</span>`:`<span class="frk r0"></span>`; }
function fNext3(p){ const cs=(FA.CAL&&FA.CAL[p.t])||[], ix=p.r==="p"||p.r==="d"?7:6; return cs.slice(0,3).map(c=>[c,c[ix]]); }
/* assegnazione dei titolari da rosa per un modulo (ungherese) */
function fAssign(k,ids){ const mod=MODULI[k], BIG=1e6; if(!mod||ids.length<mod.s.length) return null;
  for(const strict of [true,false]){ const C=mod.s.map(slot=>ids.map(f=>{ const p=FA.PJ[f], e=fElig(p,slot,mod), v=fVal(p);
      if(e==="ok") return -v; if(e==="nd") return p.r===slot[2]?-v+0.01:BIG; if(!strict&&e==="-1") return -(v-1); return BIG; }));
    const a=fHung(C); let tot=0, bad=false; const xi=a.map((j,i)=>{ const c=C[i][j]; if(c>=BIG/2) bad=true; tot+=-c; return {slot:i, fid:ids[j]}; });
    if(!bad) return {k,mod,tot,xi,strict}; } return null; }
function fBenchSug(ids,inXI){ const nb=FST.opts.nb||12; let b=ids.filter(f=>!inXI.has(f)).sort((x,y)=>fVal(FA.PJ[y])-fVal(FA.PJ[x]));
  const gi=b.findIndex(f=>FA.PJ[f].r==="p"); if(gi>=Math.min(nb,b.length)) { const g=b.splice(gi,1)[0]; b.splice(Math.min(nb,b.length+1)-1,0,g); } return b; }
function fAutoFill(k){ const ids=fRosa().filter(f=>FA.PJ[f]); if(ids.length<11) return false; let best;
  if(k) best=fAssign(k,ids); else { const fam=fFam(); const r=Object.keys(MODULI).filter(x=>MODULI[x].t===fam).map(x=>fAssign(x,ids)).filter(Boolean).sort((a,b)=>b.tot-a.tot); best=r[0]; FST.alt=r.slice(1,3).map(x=>[x.k,x.tot]); }
  if(!best){ FST.msg="Nessun modulo completabile con i ruoli della rosa"; return false; }
  FST.me.mod=best.k; FST.me.slots={}; best.xi.forEach(x=>FST.me.slots["s"+x.slot]=x.fid); FST.me.strict=best.strict;
  FST.me.bench=fBenchSug(ids,new Set(best.xi.map(x=>x.fid))); FST.me.rh=ids.slice().sort().join(","); fSaveCur(); return true; }
function fEnsure(){ const ids=fRosa().filter(f=>FA.PJ[f]), h=ids.slice().sort().join(",");
  if(ids.length>=11&&(!Object.keys(FST.me.slots).length||(FST.me.auto&&FST.me.rh!==h))) fAutoFill(FST.me.auto?null:FST.me.mod);
  const xi=new Set(Object.values(FST.me.slots).map(String)); let b=(FST.me.bench||[]).map(String).filter((f,i,a)=>FA.PJ[f]&&!xi.has(f)&&a.indexOf(f)===i);
  const miss=ids.filter(f=>!xi.has(f)&&!b.includes(f)).sort((x,y)=>fVal(FA.PJ[y])-fVal(FA.PJ[x])); FST.me.bench=b.concat(miss); }
function fBenchMove(i,d){ const b=FST.me.bench, j=i+d; if(j<0||j>=b.length) return; [b[i],b[j]]=[b[j],b[i]]; FST.me.auto=false; fSaveCur(); fRe(); }
function fToBench(fid,where){ const b=FST.me.bench.map(String).filter(x=>x!==String(fid)), nb=FST.opts.nb||12; b.splice(where==="tri"?Math.min(nb,b.length):Math.min(nb-1,b.length),0,String(fid)); FST.me.bench=b; FST.me.auto=false; fSaveCur(); fRe(); }
function fResuggest(){ FST.me.auto=true; FST.me.rh=""; fShShut(); fEnsure(); fSaveCur(); fRe(); }
/* ---- foglio dal basso generico ---- */
const FSH={fn:null,open:false,pushed:false};
function fShOpen(fn){ FSH.fn=fn; let m=document.getElementById("fsheet"); if(!m){ m=document.createElement("div"); m.id="fsheet"; m.className="ssheet fsheet"; m.setAttribute("role","dialog"); m.setAttribute("aria-modal","true"); m.tabIndex=-1; document.body.appendChild(m);
    const k=document.createElement("div"); k.id="fsmask"; k.className="dmask fsmask"; k.onclick=()=>fShClose(); document.body.appendChild(k);
    m.addEventListener("keydown",e=>{ if(e.key==="Escape") fShClose(); }); }
  fShRender(); requestAnimationFrame(()=>{ m.classList.add("open"); document.getElementById("fsmask").classList.add("open"); try{ m.focus({preventScroll:true}); }catch(e){} });
  if(!FSH.open){ FSH.open=true; ovPush("fsh",()=>fShShut()); } }
function fShRender(){ const m=document.getElementById("fsheet"); if(!m||!FSH.fn) return; const r=FSH.fn(); if(!r) return fShClose();
  const sc=m.querySelector(".ssb"), y=sc?sc.scrollTop:0;
  m.innerHTML=`<div class="ssh"><span class="ssgrab"></span><div class="ssht"><b>${r[0]}</b><button type="button" class="burger" onclick="fShClose()" aria-label="Chiudi">✕</button></div></div><div class="ssb">${r[1]}</div>`; const n=m.querySelector(".ssb"); if(n) n.scrollTop=y; }
function fShShut(){ ovForget("fsh"); FSH.open=false; FSH.fn=null; const m=document.getElementById("fsheet"), k=document.getElementById("fsmask"); if(m) m.classList.remove("open"); if(k) k.classList.remove("open"); }
function fShClose(){ if(!FSH.open) return; if(ovIs("fsh")) ovClose("fsh"); else fShShut(); }
function fShThen(fn){ ovHand("fsh"); fShShut(); fn(); }  // per aprire un altro pannello (es. selettore giocatore)

const fOptRow=(on,lab,desc,act)=>`<button type="button" class="ssr${on?" on":""}" onclick="${act}"><span class="ssl"><b>${lab}</b>${desc?`<small>${desc}</small>`:""}</span>${on?'<span class="ssk">✓</span>':""}</button>`;
function fWhere(fid){ fid=String(fid); for(const k in FST.me.slots) if(String(FST.me.slots[k])===fid) return ["xi",k]; const i=FST.me.bench.map(String).indexOf(fid), nb=FST.opts.nb||12; return i<0?["out",-1]:i<nb?["b",i]:["tri",i]; }
/* ---- card giocatore in stile Football Manager: sovrapposta alla pagina (che resta sotto, scroll invariato) ---- */
const FPC={open:false,pushed:false,fid:null,ctx:""};
function fPC(fid,ctx){ FPC.fid=String(fid); FPC.ctx=ctx||""; let o=document.getElementById("pcard");
  if(!o){ o=document.createElement("div"); o.id="pcard"; o.className="pcov"; o.dataset.ov="fpc"; o.innerHTML='<div class="pcbk" onclick="fPCClose()"></div><div class="pcc" role="dialog" aria-modal="true" aria-label="Scheda rapida giocatore" tabindex="-1"></div>'; document.body.appendChild(o); o.addEventListener("keydown",e=>{ if(e.key==="Escape") fPCClose(); }); }
  if(!fPCRender()) return; o.style.display="flex"; document.body.classList.add("pcopen"); requestAnimationFrame(()=>requestAnimationFrame(()=>o.classList.add("open"))); try{ o.querySelector(".pcc").focus({preventScroll:true}); }catch(e){}
  if(!FPC.open){ FPC.open=true; ovPush("fpc",()=>fPCShut()); } }
function fPCRender(){ const o=document.getElementById("pcard"); if(!o) return false; const h=fPCHtml(FPC.fid,FPC.ctx); if(!h){ fPCClose(); return false; } const c=o.querySelector(".pcc"), y=c.scrollTop; c.innerHTML=h; c.scrollTop=y; return true; }
function fPCShut(){ ovForget("fpc"); FPC.open=false; const o=document.getElementById("pcard"); document.body.classList.remove("pcopen"); if(!o) return; o.classList.remove("open"); setTimeout(()=>{ if(!FPC.open) o.style.display="none"; },220); }
function fPCClose(){ if(!FPC.open) return; if(ovIs("fpc")) ovClose("fpc"); else fPCShut(); }
function fPCThen(fn){ ovHand("fpc"); fPCShut(); fn(); }

function fShP(fid){ fPC(fid,"sq"); }
function fPCBar(l,v,txt,tip){ const w=v==null?0:Math.max(2,Math.min(100,v*100)), c=v==null?"#3a4860":v>=.66?"#3f9a68":v>=.33?"#5b8fd0":v>=.12?"#a0782f":"#6e7c92";
  return `<div class="pcbar" data-tip="${esc(tip||"")}"><span>${l}</span><i><em style="width:${w}%;background:${c}"></em></i><b>${txt}</b></div>`; }
function fPCHtml(fid,ctx){ const p=FA.PJ[fid]; if(!p) return null; const s=p.st||{}, RS=FA.meta.ruoli[p.r], sd=p.sd!=null?p.sd:RS.sd, j=p.pj, sq=ctx==="sq";
  const [w,k]=sq?fWhere(fid):["",-1], mod=fModOf(FST.me);
  const lo=j?Math.max(1,j.fin-1.2816*sd):null, hi=j?j.fin+1.2816*sd:null, rs=fRisk(p), warn=w==="xi"?fSlotWarn(p,mod.s[+k.slice(1)],mod):"";
  const nx=(FA.CAL&&FA.CAL[p.t]||[]).find(c=>c[0]===FA.meta.giornata)||null, dI=p.r==="p"||p.r==="d"?7:6, cs=FA.CS&&FA.CS[p.t], P9=p.p90||{}, xm=p.xmin;
  const Of=j&&(p.r==="c"||p.r==="a")&&j.O?j.O:1, lamG=j&&P9.npxg90!=null&&xm!=null?P9.npxg90*xm/90*Of:null, lamA=j&&P9.xa90!=null&&xm!=null?P9.xa90*xm/90*Of:null;
  const pG=lamG!=null?1-Math.exp(-lamG):null, pA=lamA!=null?1-Math.exp(-lamA):null, pY=j&&j.pyc!=null?j.pyc:null, pCS=(p.r==="p"||p.r==="d")&&j&&cs?cs.cs:null;
  const fp=p.fm&&D.P[p.fm], av=fp?`<span class="pcav">${avatar(+p.fm,D.P[p.fm])}</span>`:`<span class="pcav pcini">${esc(p.n.split(/\s+/).map(x=>x[0]).join("").slice(0,2).toUpperCase())}</span>`;
  const bars=[fPCBar("Titolare",s.ps,pc(s.ps),"media Fantacalcio.it e SOS Fanta"),fPCBar("Minuti",xm!=null?xm/90:null,xm!=null?Math.round(xm)+"′":"n.d.","minuti attesi"),
    fPCBar("Gol",pG,pG!=null?pc(pG):"n.d.","Poisson su npxG/90 × minuti attesi"+(Of!==1?" × forza avversario":"")+", rigori esclusi"),fPCBar("Assist",pA,pA!=null?pc(pA):"n.d.","Poisson su xA/90 × minuti attesi"+(Of!==1?" × forza avversario":"")),
    fPCBar("Giallo",pY,pY!=null?pc(pY):"n.d.","modello cartellini (falli, arbitro se designato)"),fPCBar("Rosso",null,"n.d.","nessun modello per i rossi"),...(p.r==="p"||p.r==="d"?[fPCBar("Imbattuta",pCS,pCS!=null?pc(pCS):"n.d.",cs?`porta inviolata · gol attesi subiti ${f1(cs.lam,2)}`:"")]:[])].join("");
  const l5=(p.l5||[]).map(x=>`<span class="pcfv" style="background:${x[1]>=7?"#3f9a68":x[1]>=6?"#56637a":"#b4534f"}" data-tip="${x[0]}ª: FV ${f1(x[1],1)} (voto ${f1(x[2],1)})">${f1(x[1],1)}</span>`).join("");
  const act=[]; if(sq){ if(w==="xi") act.push(`<button class="fbt pri" onclick="fPCThen(()=>fPick('me','${k}'))">⇄ Cambia</button>`,`<button class="fbt" onclick="fClrSlot('${k}')">In panchina</button>`);
    if(w==="b") act.push(`<button class="fbt" onclick="fBenchMove(${k},-1)" ${k===0?"disabled":""} aria-label="Prima in panchina">↑ Prima</button>`,`<button class="fbt" onclick="fBenchMove(${k},1)" aria-label="Dopo in panchina">↓ Dopo</button>`,`<button class="fbt" onclick="fToBench('${fid}','tri')">In tribuna</button>`);
    if(w==="tri") act.push(`<button class="fbt pri" onclick="fToBench('${fid}','b')">In panchina</button>`);
    if(fRosa().includes(String(fid))) act.push(`<button class="fbt warn" onclick="fRosaDel('${fid}');fPCClose()">Togli dalla rosa</button>`); }
  const where=w==="xi"?"titolare · "+esc(mod.s[+k.slice(1)][0]):w==="b"?`${k+1}° in panchina`:w==="tri"?"tribuna":"";
  return `<button class="pcx burger" onclick="fPCClose()" aria-label="Chiudi">✕</button>
   <div class="pch">${av}<div class="pchn"><b>${esc(p.n)}</b><div>${fRole(p.r)}${fMantraBadge(p)}</div><small>${esc(fT(p.t))}${where?" · "+where:""}</small></div>
    <div class="pcfvx"><b>${j?f1(j.fin,1):"n.d."}</b><small>FV atteso</small><small>${j?`${f1(lo,1)}–${f1(hi,1)}`:""}</small></div></div>
   <div class="pct pcnx"><span class="pccap">Prossima partita · ${FA.meta.giornata}ª</span>${nx?`<div><b>${nx[2]?"vs":"@"} ${esc(fT(nx[1]))}</b> <span class="fcal" style="background:${FCOLS[nx[dI]]}">${FDIFF[nx[dI]]}</span></div><small>${esc(dIt(nx[5],true))} · ${nx[2]?"in casa":"in trasferta"}</small>`:`<div><b>${j?fOpp(p):"non gioca"}</b></div>`}</div>
   <div class="pct"><span class="pccap">Probabilità nella prossima partita</span>${bars}</div>
   <div class="pct"><span class="pccap">Forma · ultimi 5 fantavoti</span><div class="pcl5">${l5||'<span class="small">n.d.</span>'}<span class="small">FM ${f1(p.fmv,2)}</span></div></div>
   <div class="pct"><span class="pccap">Stato e rischi</span><div class="fpd3">${p.st?fStatus(p):'<span class="fst" style="background:#3a4860">non in lista</span>'} ${fBadges(p)}</div>${rs.length?`<div class="small">${rs.map(x=>`<span class="${x[1]>=2?"frhi":""}">${esc(x[0])}</span>`).join(" · ")}</div>`:'<div class="small">Nessun allarme.</div>'}${warn?`<div class="fwarn">⚠ ${esc(warn)}</div>`:""}</div>
   ${act.length?`<div class="pcact">${act.join("")}</div>`:""}
   <div class="pcf">${fp?`<a href="#/p/${p.fm}">Scheda completa →</a>`:'<span class="muted">Scheda completa n.d.</span>'}<span class="small">Range 80% se gioca · stime ${FA.meta.giornata}ª</span></div>`; }
/* ---- foglio impostazioni (modificatore, riserve, soglie, panchina, formazioni salvate) ---- */
function fShSet(){ fShOpen(()=>{ const O=FST.opts, saved=fSaved(), ks=Object.keys(saved).sort();
  return ["Impostazioni",`<div class="ssg">Modificatore difesa</div>${fOptRow(O.mod,"Attivo","portiere + 3 migliori difensori: ≥6 +1, ≥6,5 +3, ≥7 +6","fOpt('mod',true)")}${fOptRow(!O.mod,"Disattivo","","fOpt('mod',false)")}
   <div class="ssg">Se un titolare non gioca</div>${[["panchina","Entra la panchina, in ordine","il primo panchinaro dello stesso ruolo che gioca"],["ruolo","Media di ruolo","una riserva generica"],["6","6 d'ufficio",""],["0","Nessuna riserva (0)",""]].map(([v,l,d])=>fOptRow(O.res===v,l,d,`fOpt('res','${v}')`)).join("")}
   <div class="ssg">Gol fantacalcio</div><div class="fgset"><label>Prima soglia<input type="number" inputmode="numeric" min="30" max="120" step="1" value="${fGS()[0]}" onchange="fSetG('g0',this.value)"></label><label>Passo<input type="number" inputmode="numeric" min="1" max="20" step="1" value="${fGS()[1]}" onchange="fSetG('step',this.value)"></label></div><div class="small" style="padding:2px 12px 6px">${esc(fGTxt())}</div>
   <div class="ssg">Panchinari</div>${[[7,"7"],[9,"9"],[12,"12"],[99,"Tutta la rosa"]].map(([v,l])=>fOptRow(O.nb===v,l,"","fOpt('nb',"+v+")")).join("")}
   <div class="ssg">Formazioni salvate</div>
   <div class="fsv"><input id="fsvname" value="${esc(FST.me.name||"")}" aria-label="Nome formazione" placeholder="Nome"><button class="fbt pri" onclick="fSaveAs()">Salva</button></div>
   ${FST.msg?`<div class="small facc" style="padding:4px 12px">${esc(FST.msg)}</div>`:""}
   ${ks.length?ks.map(k=>`<div class="fsvr"><button type="button" class="ssr${k===FST.me.name?" on":""}" onclick="fLoadSaved('${esc(k).replace(/'/g,"\\'")}')"><span class="ssl"><b>${esc(k)}</b><small>${esc((MODULI[saved[k].mod]||{}).n||saved[k].mod||"")} · ${Object.keys(saved[k].slots||{}).length}/11</small></span></button><button class="fx" onclick="fDelSaved('${esc(k).replace(/'/g,"\\'")}')" aria-label="Elimina">✕</button></div>`).join(""):`<div class="small" style="padding:4px 12px">Nessuna formazione salvata.</div>`}
   <div class="ssg">Formazione</div>${fOptRow(false,"Rifai la formazione suggerita","modulo migliore, titolari e panchina dalla rosa","fResuggest()")}`]; }); }
/* ---- foglio modifica rosa ---- */
function fShRosa(){ fShOpen(()=>{ const ps=fRosa().map(f=>[f,FA.PJ[f]]).filter(x=>x[1]).sort((a,b)=>"pdca".indexOf(a[1].r)-"pdca".indexOf(b[1].r)||a[1].n.localeCompare(b[1].n));
  return [`Modifica rosa <span class="muted">${ps.length}</span>`,`<div class="fbts" style="margin:6px 4px 10px"><button class="fbt pri" onclick="fShThen(()=>fPick('rosa','x'))">+ Aggiungi giocatori</button><button class="fbt" onclick="FST.rimp=!FST.rimp;FST.rimpTxt='';fShRender()">Importa elenco</button><button class="fbt" onclick="fRosaExport()">Esporta</button>${ps.length?`<button class="fbt warn" onclick="fRosaClear()">Svuota</button>`:""}</div>
   ${FST.rmsg?`<div class="small facc" style="padding:0 8px 8px">${esc(FST.rmsg)}</div>`:""}
   ${FST.rimp?`<div style="padding:0 6px 10px"><textarea id="frimp" rows="6" class="fta" placeholder="Un giocatore per riga (o separati da virgola), es.&#10;Maignan&#10;Lautaro Martinez (Inter)">${esc(FST.rimpTxt||"")}</textarea><button class="fbt pri" onclick="fRosaImport()">Importa nella rosa</button></div>`:""}
   ${["p","d","c","a"].map(r=>{ const g=ps.filter(x=>x[1].r===r); return g.length?`<div class="ssg">${FRP[r]} (${g.length})</div>${g.map(([f,p])=>`<div class="fsvr"><div class="ssr" style="cursor:default">${fRole(p.r)}<span class="ssl"><b>${esc(p.n)}</b><small>${esc(fT(p.t))}</small></span></div><button class="fx" onclick="fRosaDel('${f}')" aria-label="Togli ${esc(p.n)}">✕</button></div>`).join("")}`:""; }).join("")||`<div class="small" style="padding:8px">La rosa è vuota: aggiungi i tuoi giocatori (anche 25-30) o importa un elenco.</div>`}`]; }); }
/* ---- riga giocatore ---- */
function fRow(fid,p,lab,i){ const mod=fModOf(FST.me), w=lab&&lab[1]!=null?fSlotWarn(p,mod.s[lab[1]],mod):"";
  return `<button type="button" class="fxr" onclick="fShP('${fid}')">${lab?`<span class="fslab">${esc(lab[0])}</span>`:i!=null?`<span class="fxi">${i}</span>`:""}${fRole(p.r)}<span class="fxn"><b>${esc(p.n)}</b><small>${esc(fT(p.t))} · ${fOpp(p)}${w?' · <span class="fwarnt">fuori ruolo</span>':""}</small></span><span class="fxv">${p.pj?f1(p.pj.fin,1):"–"}</span>${fRiskIc(p)}</button>`; }
function fSquadra(hdr){ const ids=fRosa().filter(f=>FA.PJ[f]);
  if(!ids.length){ $("#app").innerHTML=`${hdr}<div class="card fhero"><h3>Crea la tua rosa</h3><p class="small">Aggiungi i giocatori della tua rosa (anche 25-30). Da lì la pagina sceglie modulo, titolari e panchina e calcola il totale atteso della giornata.</p><div class="fbts"><button class="fbt pri" onclick="fShThen(()=>fPick('rosa','x'))">+ Aggiungi giocatori</button><button class="fbt" onclick="FST.rimp=true;fShRosa()">Importa elenco</button></div></div>`; return; }
  fEnsure(); const mod=fModOf(FST.me), fam=mod.t, sim=fSimTeam(), xi=mod.s.map((sl,i)=>[i,sl,FST.me.slots["s"+i]]), nb=FST.opts.nb||12;
  const famSel=dsel("Modo","layers",fam,`<select aria-label="Modo" onchange="fSetFam(this.value)">${["Mantra","Classic"].map(t=>`<option value="${t}" data-desc="${t==="Mantra"?"ruoli e moduli ufficiali Mantra":"P, D, C, A"}" ${t===fam?"selected":""}>${t}</option>`).join("")}</select>`);
  const modSel=dsel("Modulo","grid",(FST.me.auto?"Auto · ":"")+mod.n,`<select aria-label="Modulo" onchange="fSetMod(this.value)"><option value="auto" data-desc="il modulo che rende di più con la tua rosa" ${FST.me.auto?"selected":""}>Migliore per la rosa</option><optgroup label="Moduli ${fam}">${Object.entries(MODULI).filter(([k,m])=>m.t===fam).map(([k,m])=>`<option value="${k}" ${!FST.me.auto&&k===FST.me.mod?"selected":""}>${m.n}</option>`).join("")}</optgroup></select>`);
  const top=`<div class="ftop">${famSel}${modSel}<button class="ficb" onclick="fShSet()" aria-label="Impostazioni">${ico("sliders","")}</button></div>`;
  const risky=Object.values(FST.me.slots).map(f=>FA.PJ[f]).filter(p=>p&&fRiskLv(p)>=2);
  const GL=["0 gol","1 gol","2 gol","3+ gol"], GC=["#3a4860","#3f6f9a","#4f8fd0","#5aa9ff"];
  const hero=sim?`<div class="card fhero"><div class="fh1"><div><span class="seccap">Totale atteso</span><b class="fhtot">${f1(sim.m,1)}</b><small>80%: ${f1(sim.lo,0)}–${f1(sim.hi,0)} · ${sim.n}/11 schierati</small></div>
     <div class="fhthr">${sim.p.map(([t,v])=>`<div><span>≥ ${t}</span><b>${pc(v)}</b></div>`).join("")}</div></div>
     <div class="fhg">${sim.g.map((v,i)=>v>0.005?`<div style="flex:${v};background:${GC[i]}" title="${GL[i]} (${(([g,st])=>[`sotto ${g}`,`da ${g} a meno di ${g+st}`,`da ${g+st} a meno di ${g+2*st}`,`da ${g+2*st} in su`])(fGS())[i]} punti) ${pc(v)}">${v>=0.12?`<span>${GL[i]}</span><b>${pc(v)}</b>`:""}</div>`:"").join("")}</div>
     <div class="small fhn">Gol fantacalcio: ${esc(fGTxt())}.${FST.opts.mod?` Modificatore medio +${f1(sim.md,1)}.`:""}${risky.length?` <span class="frhi">${risky.length} titolar${risky.length>1?"i":"e"} a rischio</span>: ${esc(risky.map(p=>p.n).join(", "))}.`:""}</div></div>`
    :`<div class="card fhero"><h3>Servono 11 giocatori</h3><p class="small">La rosa ne ha ${ids.length}: aggiungine altri per la formazione suggerita, oppure scegli gli slot a mano.</p><button class="fbt pri" onclick="fShRosa()">Modifica rosa</button></div>`;
  const xiH=`<div class="card"><h3>Formazione <span class="muted">${esc(mod.t)} ${esc(mod.n)}${FST.me.auto?" · suggerita":""}</span></h3>${xi.map(([i,sl,f])=>{ const p=f&&FA.PJ[f]; return p?fRow(f,p,[sl[0],i]):`<button type="button" class="fxr empty" onclick="fPick('me','s${i}')"><span class="fslab">${esc(sl[0])}</span><span class="fxn"><b>+ Scegli dalla rosa</b></span></button>`; }).join("")}
    ${FST.me.auto&&FST.alt&&FST.alt.length?`<div class="small" style="margin-top:6px">Altri moduli: ${FST.alt.map(([k,t])=>`${esc(MODULI[k].n)} ${f1(t,1)}`).join(" · ")}</div>`:""}</div>`;
  const B=FST.me.bench.map(String), bench=B.slice(0,nb), tri=B.slice(nb);
  const bH=`<div class="card"><h3>Panchina <span class="muted">in ordine di ingresso · ${bench.length}</span></h3>${bench.map((f,i)=>fRow(f,FA.PJ[f],null,i+1)).join("")||'<div class="small">Nessun panchinaro.</div>'}</div>`;
  const R=FA.meta.ruoli, roles=["p","d","c","a"].map(r=>{ const fm=ids.map(f=>FA.PJ[f]).filter(p=>p.r===r&&p.fmv!=null).map(p=>p.fmv); const m=fm.length?fm.reduce((a,b)=>a+b,0)/fm.length:null; return {r,d:m!=null?m-R[r].fm:null}; }).filter(x=>x.d!=null).sort((a,b)=>b.d-a.d);
  const tH=`<div class="card"><div class="fhead"><h3 style="margin:0">Resto della rosa <span class="muted">${ids.length} in rosa · ${tri.length} in tribuna</span></h3><button class="fbt" onclick="FST.rmsg=null;FST.rimp=false;fShRosa()">Modifica rosa</button></div>
    ${roles.length>1?`<div class="small" style="margin:6px 0">Reparto più forte: <b>${FRP[roles[0].r]}</b> · più debole: <b>${FRP[roles[roles.length-1].r]}</b> (fantamedia vs media di ruolo).</div>`:""}
    ${tri.map(f=>fRow(f,FA.PJ[f])).join("")||'<div class="small">Tutta la rosa è tra titolari e panchina.</div>'}</div>`;
  $("#app").innerHTML=`${hdr}${top}${hero}${xiH}${bH}${tH}
   <div class="small" style="margin-top:8px">Numero = fantavoto atteso se gioca (tocca un giocatore per range, titolarità, forma e prossimi avversari). Totale da ${sim?sim.N.toLocaleString("it-IT"):"6.000"} simulazioni: chi non gioca è sostituito ${FST.opts.res==="panchina"?"dal primo panchinaro dello stesso ruolo (P/D/C/A) che gioca":FST.opts.res==="ruolo"?"da una riserva con la media di ruolo":FST.opts.res==="6"?"da un 6 d'ufficio":"da nessuno (0)"}. Metodo in <a href="#/fanta/metodo">Metodo e backtest</a>.</div>`;
  if(!FSH.open) FST.msg=null; }


/* ===================== Fase 5 · Fanta: filtri e ordinamento nei componenti nuovi (un foglio «Filtri», «Ordina per») ===================== */
const FXH={id:""};
const FPSORT=[["fin","Stima fantavoto"],["exp","Attesa"],["pp","Probabilità di giocare"],["B","Base"],["m","Moltiplicatore partita"],["fmv","Fantamedia reale"],["qa","Quotazione"],["val","Stima per credito"],["pyc","Probabilità di ammonizione"]];
function fTeamOpts(){ return [["","Tutte"],...Object.entries(FA.T).sort((a,b)=>a[1].n.localeCompare(b[1].n)).map(([id,t])=>[id,t.n])]; }
const FSF={
 proj:{title:"Filtri · Proiezioni",S:()=>FPS,set:"fpSet",def:{role:"",team:"",st:"prob",q:""},re:()=>fProj(null,true),
   fields:()=>[["role","Ruolo","users",[["","Tutti"],...["p","d","c","a"].map(r=>[r,FRN[r]])]],["team","Squadra","shield",fTeamOpts()],["st","Giocatori","user",[["prob","Probabili titolari e ballottaggi"],["all","Tutti"]]],["q","Cerca"]]},
 stats:{title:"Filtri · Statistiche",S:()=>FSS,set:"fsSet",def:{role:"",mr:"",team:"",minp:3,q:""},re:()=>fStats(null,true),
   fields:()=>[["role","Ruolo Classic","users",[["","Tutti"],...["p","d","c","a"].map(r=>[r,FRN[r]])]],["mr","Ruolo Mantra","users",[["","Tutti"],...Object.entries(MR)]],["team","Squadra","shield",fTeamOpts()],["minp","Presenze minime","hash",[0,1,3,5,8,10].map(n=>[n,n+(n===1?" presenza":" presenze")])],["q","Cerca"]]}};
function fFiltN(id){ const F=FSF[id], S=F.S(); return F.fields().filter(f=>String(S[f[0]]||"")!==String(F.def[f[0]]??"")).length; }
function fFiltSum(id){ const F=FSF[id], S=F.S(); const a=F.fields().filter(f=>String(S[f[0]]||"")!==String(F.def[f[0]]??"")).map(f=>f[0]==="q"?`«${S.q}»`:(f[3].find(o=>String(o[0])===String(S[f[0]]))||[0,S[f[0]]])[1]); return a.length?a.join(" · "):(id==="proj"?"Probabili titolari e ballottaggi":"Nessun filtro"); }
function fFiltBtn(id){ const n=fFiltN(id); return `<button type="button" class="bfbtn${n?" has":""}" onclick="fFiltOpen('${id}')" aria-haspopup="dialog">${ico("sliders","bfi")}<span class="bfw"><b>Filtri${n?` <i class="bfn">${n}</i>`:""}</b><small class="ell">${esc(fFiltSum(id))}</small></span><span class="secchev">▾</span></button>`; }
function fSortRow(id,C){ if(id==="proj"){ const lab=(FPSORT.find(x=>x[0]===FPS.sort)||FPSORT[0])[1]; return `<div class="fsort">${dsel("Ordina per","sort",lab,`<select aria-label="Ordina per" onchange="fpSet('sort',this.value)">${FPSORT.map(([k,l])=>`<option value="${k}" data-ic="sort" ${FPS.sort===k?"selected":""}>${esc(l)}</option>`).join("")}</select>`)}</div>`; }
  const col=C.find(c=>c[0]===FSS.sort)||C[0]; return `<div class="fsort">${dsel("Ordina per","sort",col[1],`<select aria-label="Ordina per" onchange="fsSet('sort',this.value)">${C.map(c=>`<option value="${c[0]}" data-ic="sort" data-desc="${esc(c[4])}" ${FSS.sort===c[0]?"selected":""}>${esc(c[1])}</option>`).join("")}</select>`)}<button type="button" class="rdir" onclick="FSS.dir=-FSS.dir;fStats(null,true)" aria-label="Inverti ordine">${FSS.dir<0?"↓":"↑"}</button></div>`; }
function fFiltBody(){ const F=FSF[FXH.id], S=F.S(); return F.fields().map(f=>f[0]==="q"?`<div class="xpq"><input type="search" placeholder="Cerca giocatore…" aria-label="Cerca giocatore" value="${esc(S.q)}" onchange="${F.set}('q',this.value)"></div>`
    :dsel(f[1],f[2],(f[3].find(o=>String(o[0])===String(S[f[0]]))||f[3][0])[1],`<select aria-label="${esc(f[1])}" onchange="${F.set}('${f[0]}',this.value)">${f[3].map(([v,l])=>`<option value="${esc(String(v))}" data-ic="${f[2]}" ${String(S[f[0]])===String(v)?"selected":""}>${esc(l)}</option>`).join("")}</select>`,"full")).join(""); }
function fFiltFoot(){ const n=fFiltN(FXH.id); return `<div class="bff"><button type="button" class="bfr" onclick="fFiltReset()" ${n?"":"disabled"}>${n?`Azzera filtri (${n})`:"Nessun filtro"}</button><button type="button" class="bfd" onclick="xsClose('fsh')">Fatto</button></div>`; }
function fFiltOpen(id){ FXH.id=id; xsOpen("fsh",FSF[id].title,fFiltBody(),fFiltFoot()); }
function fFiltSync(){ if(xsIs("fsh")&&FXH.id) xsSet("fsh",null,fFiltBody(),fFiltFoot()); }
function fFiltReset(){ const F=FSF[FXH.id], S=F.S(); Object.assign(S,F.def); F.re(); }
