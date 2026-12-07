"use strict";
/* ===== Classifiche collegate: tocca una riga statistica → top 30 in quella statistica =====
   Bottom sheet su mobile, pannello laterale su desktop. Lo stato vive in history.state.lb, così
   il tasto Indietro (anche Android) chiude il pannello e, tornando da una scheda aperta dal pannello, lo riapre. */
let LBS=null; const PIDM=new WeakMap(); let PIDN=-1;
function pidOf(p){ if(!PIDM.has(p)){ const ks=Object.keys(D.P); if(ks.length!==PIDN){ PIDN=ks.length; ks.forEach(id=>PIDM.set(D.P[id],id)); } } return PIDM.get(p)||""; }
const LB_N=30;
function lbItem(kind,k){ // [k,l,f,k90,tip,gruppo]
  if(kind==="p"&&k.endsWith("~")){ const b=lbItem(kind,k.slice(0,-1)); return {k,l:b.l+" /90",f:"d2",tip:b.tip,g:b.g}; }
  if(kind==="t"){ for(const [g,its] of D.meta.tgroups) for(const it of its) if(it[0]===k) return {k,l:it[1],f:it[2],tip:it[3],g}; return {k,l:k,f:"d2",g:""}; }
  for(const [g,its] of D.meta.groups) for(const it of its){ if(it[0]===k) return {k,l:it[1],f:it[2],k90:it[3]||null,tip:it[4],g}; if(it[3]===k) return {k:it[0],l:it[1],f:it[2],k90:k,tip:it[4],g,m90:1}; }
  const F={f_fmv:"Fantamedia",f_mv:"Media voto",f_pres:"Presenze (FC.it)",f_pv:"Partite con voto",f_gol:"Gol (FC.it)",f_ass:"Assist (FC.it)",f_amm:"Ammonizioni",f_esp:"Espulsioni",f_bon:"Bonus/malus",f_qa:"Quotazione",f_fvm:"FVM",f_bon90:"Bonus/malus per 90′"};
  if(F[k]) return {k,l:F[k],f:/fmv|mv|bon/.test(k)?"d2":"i",g:"Fantacalcio",fa:1};
  return {k,l:k,f:"d2",g:""}; }
function lbLow(kind,k){ return kind==="t"?T_LOWER.has(k):(LOWER_BETTER.has(k)||/^f_(amm|esp)$/.test(k)); }
function lbNeutral(kind,k){ return kind==="t"?T_NEUTRAL.has(k):NEUTRAL.has(k); }
function lbLeagues(src){ // src: "top5" | "uefa" | id
  if(src==="top5") return TOPL||[]; if(src==="uefa") return [...UEFA_IDS].map(id=>XL[id]).filter(Boolean); return LBY[+src]?[LBY[+src]]:[]; }
function lbNeed(src){ const ids=src==="top5"?[]:src==="uefa"?[...UEFA_IDS]:[+src]; return ids.filter(id=>!TOP5IDS.has(id)&&!XL[id]&&xInfo(id)); }
function lbSrcName(src){ return src==="top5"?"Top 5 (insieme)":src==="uefa"?"Competizioni UEFA (insieme)":lgName(src); }
function lbMinDef(src){ return src==="uefa"||UEFA_IDS.has(+src)?180:D.meta.minR; }
/* apertura da una riga: data-lb="p|id1,id2|k" oppure "t|id1,id2|k" */
function lbFromRow(tr){ const [kind,ids,k,pj,pl]=tr.dataset.lb.split("|"); const cur=ids.split(",").filter(Boolean); const it=lbItem(kind,k);
  let src;
  if(kind==="t"){ const L=LEAGUE_OF[+cur[0]]; src=L?L.id:"top5"; }
  else { const p=D.P[cur[0]]; const L=p&&LEAGUE_OF[p.t]; src=it.fa?55:(L?L.id:"top5"); }
  const g=kind==="p"&&D.P[cur[0]]?D.P[cur[0]].g:"";
  const S={kind,k:it.k,cur,src,role:kind==="p"&&!it.fa?g:"",min:kind==="p"?lbMinDef(src):0,mode:it.m90?"p90":lbDefMode(it),pj:pj||""};
  if(pl==="x"&&pj){ S.src=+pj; S.pj=""; S.place=cur[0]; S.min=lbMinDef(+pj); }
  lbOpen(S,true); }
function lbDefMode(it){ return it.k90&&!NEUTRAL.has(it.k)?"p90":"tot"; }
function lbOpen(S,push){ LBS=S; if(push) history.pushState({lb:S},"",location.href); else history.replaceState({lb:S},"",location.href); lbRender(); }
function lbSet(f,v){ if(!LBS) return; LBS[f]=f==="min"?Math.max(0,+v||0):v;
  if(f==="src"){ v=/^\d+$/.test(v)?+v:v; LBS.src=v; LBS.min=LBS.kind==="p"?lbMinDef(v):0; if(LBS.role&&LBS.role[0]==="m"&&String(v)!=="55") LBS.role=""; if(+LBS.pj===+v) LBS.pj=""; }
  history.replaceState({lb:LBS},"",location.href); lbRender(); }
function lbClose(){ if(history.state&&history.state.lb) history.back(); else lbHide(); }
function lbHide(){ LBS=null; const s=document.getElementById("lbs"), m=document.getElementById("lbm"); if(s) s.classList.remove("open"); if(m) m.classList.remove("open"); document.body.classList.remove("lbon"); }
function lbGo(h){ const s=document.getElementById("lbs"); if(s) s.classList.remove("open"); location.hash=h; }
function lbEl(){ let s=document.getElementById("lbs"); if(!s){ s=document.createElement("aside"); s.id="lbs"; s.className="lbs"; s.setAttribute("role","dialog"); s.setAttribute("aria-label","Classifica statistica"); document.body.appendChild(s);
  const m=document.createElement("div"); m.id="lbm"; m.className="dmask lbm"; m.onclick=lbClose; document.body.appendChild(m); } return s; }
function lbRows(S,it){
  const Ls=lbLeagues(S.src), key=S.mode==="p90"&&it.k90?it.k90:it.k, low=lbLow(S.kind,key)||lbLow(S.kind,it.k), neutral=lbNeutral(S.kind,it.k)&&lbNeutral(S.kind,key);
  const out=[], skip={};
  if(S.kind==="t"){ Ls.forEach(L=>L.t.forEach(t=>{ const v=tv(t.id,key); if(v==null){ skip[t.id]="n.d."; return; } out.push({id:t.id,v,t,L}); })); }
  else { const PJ=S.pj&&LBY[S.pj]?+S.pj:0; const mr=S.role&&S.role[0]==="m"?S.role.slice(2):"";
    Ls.forEach(L=>L.t.forEach(t=>t.p.forEach(id=>{ const p=D.P[id]; if(!p||!p.v){ skip[id]="nessuna presenza"; return; }
      if(S.role&&!mr&&p.g!==S.role){ skip[id]="altro ruolo"; return; }
      if(mr){ const f=faOf(p); if(!f||!fMantra(f).includes(mr)){ skip[id]="altro ruolo Mantra"; return; } }
      if((sv(p,"min")||0)<S.min){ skip[id]=`meno di ${S.min}′`; return; }
      const v=PJ?pjVal(p,key,PJ):sv(p,key); if(v==null){ skip[id]="n.d."; return; } out.push({id,v,p,t,L}); }))); }
  if(S.kind==="p"&&S.place&&D.P[S.place]&&typeof S.src==="number"){ const p=D.P[S.place], Lp=LEAGUE_OF[p.t];
    if(Lp&&Lp.id!==S.src&&!out.some(r=>String(r.id)===String(S.place))){ const mr=S.role&&S.role[0]==="m";
      if(S.role&&!mr&&p.g!==S.role) skip[S.place]="altro ruolo"; else if(mr) skip[S.place]="ruolo Mantra solo Serie A"; else if((sv(p,"min")||0)<S.min) skip[S.place]=`meno di ${S.min}′`;
      else { const v=pjVal(p,key,S.src); if(v==null) skip[S.place]="n.d."; else out.push({id:S.place,v,p,t:TEAMS[p.t]||{},L:Lp,proj:1}); } } }
  out.sort((a,b)=>low&&!neutral?a.v-b.v:b.v-a.v);
  const n=out.length; out.forEach((r,i)=>{ r.rk=i+1; });
  // percentile nel pool mostrato (0 = peggiore); ex aequo → stesso rango
  for(let i=0;i<n;i++){ if(i&&out[i].v===out[i-1].v) out[i].rk=out[i-1].rk; let worse=0,eq=0; for(const r of out){ if(r.v===out[i].v) eq++; else if(low&&!neutral?r.v>out[i].v:r.v<out[i].v) worse++; } out[i].pc=n>1?Math.round((worse+0.5*(eq-1))/(n-1)*100):null; }
  return {out,skip,key,low,neutral}; }
function lbRender(){ const S=LBS; if(!S) return; const s=lbEl(); const it=lbItem(S.kind,S.k);
  const need=lbNeed(S.src);
  const head=`<div class="lbh"><div class="lbt"><b>${esc(it.l)}${S.mode==="p90"&&it.k90?" · per 90′":""}</b><small>${esc(it.g||"")}${S.kind==="t"?" · squadre":""}</small></div><button class="burger" onclick="lbClose()" aria-label="Chiudi">&#10005;</button></div>`;
  const o=(v,l,c)=>`<option value="${v}" ${String(c)===String(v)?"selected":""}>${esc(l)}</option>`;
  const lgOpts=S.kind==="p"&&it.fa?o(55,"Serie A",S.src):`${o("top5","Top 5 (insieme)",S.src)}<optgroup label="Top 5">${(TOPL||[]).map(L=>o(L.id,L.n,S.src)).join("")}</optgroup>`+
    (S.kind==="p"?`<optgroup label="Competizioni UEFA">${o("uefa","UEFA (tutte e tre insieme)",S.src)}${XI.leagues.filter(l=>l.grp==="uefa").map(l=>o(l.id,l.n,S.src)).join("")}</optgroup>`:`<optgroup label="Competizioni UEFA">${XI.leagues.filter(l=>l.grp==="uefa").map(l=>o(l.id,l.n,S.src)).join("")}</optgroup>`)+
    [["eu","Altre leghe · Europa"],["row","Altre leghe · Resto del mondo"],["min","Altre leghe · Serie minori"]].map(([g,n])=>`<optgroup label="${n}">${XI.leagues.filter(l=>l.grp===g).map(l=>o(l.id,l.n,S.src)).join("")}</optgroup>`).join("");
  let ctl=`<label>Campionato<select onchange="lbSet('src',this.value)">${lgOpts}</select></label>`;
  if(S.kind==="p"){
    const isSA=String(S.src)==="55"&&typeof FA!=="undefined"&&FA;
    ctl+=`<label>Ruolo<select onchange="lbSet('role',this.value)">${o("","Tutti",S.role)}${Object.entries(GRP).map(([g,n])=>o(g,n,S.role)).join("")}${isSA?`<optgroup label="Mantra (Serie A)">${Object.entries(MR).map(([k,n])=>o("m:"+k,n,S.role)).join("")}</optgroup>`:""}</select></label>`;
    ctl+=`<label>Min. minuti<select onchange="lbSet('min',this.value)">${[...new Set([0,90,180,270,450,900,1350,S.min])].sort((a,b)=>a-b).map(m=>o(m,m+"′",S.min)).join("")}</select></label>`;
    if(it.k90) ctl+=`<label>Valore<select onchange="lbSet('mode',this.value)">${o("tot","Totale",S.mode)}${o("p90","Per 90′",S.mode)}</select></label>`;
    if(!it.fa&&!S.place&&S.src!=="uefa"&&!UEFA_IDS.has(+S.src)&&typeof pjTargets==="function") ctl+=`<label>Proietta in<select onchange="lbSet('pj',this.value)">${o("","Nessuna proiezione",S.pj)}${pjTargets().filter(([id])=>String(id)!==String(S.src)).map(([id,n])=>o(id,n,S.pj)).join("")}</select></label>`;
  }
  if(need.length){ s.innerHTML=head+`<div class="lbc">${ctl}</div><div class="lbload"><div class="spin"></div><span class="small">Caricamento ${esc(lbSrcName(S.src))}…</span></div>`;
    lbShowEl(); Promise.all(need.map(loadPack)).then(()=>{ if(LBS===S) lbRender(); },()=>{ if(LBS===S) s.querySelector(".lbload").innerHTML=`<span class="small">Impossibile caricare ${esc(lbSrcName(S.src))}: serve la connessione.</span>`; }); return; }
  if(S.pj&&!LBY[S.pj]&&xInfo(S.pj)&&!XL[S.pj]){ loadPack(+S.pj).then(()=>{ if(LBS===S) lbRender(); }); }
  const {out,skip,key,low,neutral}=lbRows(S,it);
  const fv=v=>key==="dist90"?fmt(v,"d2")+" km":fmt(v,S.mode==="p90"&&it.k90?"d2":it.f);
  const curSet=new Set(S.cur.map(String));
  const multi=S.src==="top5"||S.src==="uefa";
  const row=(r,pin)=>{ const t=r.t, nm=S.kind==="t"?t.n:r.p.n, h=S.kind==="t"?`#/t/${r.id}`:`#/p/${r.id}`;
    const sub=r.proj?`proiezione da ${r.L.n} · ${t.sn||t.n}`:S.kind==="t"?(multi?r.L.n:`${t.rk}° · ${t.pts} pt`):`${t.sn||t.n}${multi?" · "+r.L.n:""}${!S.role?" · "+(GRP[r.p.g]||"").slice(0,3):""}`;
    return `<a class="lbr${curSet.has(String(r.id))?" me":""}${pin?" pin":""}" href="javascript:void 0" onclick="lbGo('${h}')"><span class="lbk">${r.rk}</span>${crest(t.n,t.col,22,true)}<span class="lbn"><b>${esc(nm)}</b><small>${esc(sub)}</small></span><span class="lbv">${fv(r.v)}</span>${pctCell(r.pc,neutral,`Percentile in questa classifica${low&&!neutral?" · più basso = meglio":""}`)}</a>`; };
  const top=out.slice(0,LB_N);
  const pins=S.cur.map(String).filter(id=>!top.some(r=>String(r.id)===id)).map(id=>{ const r=out.find(x=>String(x.id)===id); if(r) return row(r,1);
    const P=S.kind==="t"?TEAMS[id]:D.P[id]; if(!P) return ""; const why=skip[id]||"non in questo campionato";
    return `<div class="lbr me pin out"><span class="lbk">–</span><span class="lbn"><b>${esc(P.n)}</b><small>non in classifica: ${esc(why)}</small></span></div>`; }).join("");
  const PJ=S.pj&&LBY[S.pj]?+S.pj:0;
  const foot=`<div class="small lbf">${out.length} ${S.kind==="t"?"squadre":"giocatori"} con valore${S.kind==="p"?` · min. ${S.min}′`:""} · ${low&&!neutral?"più basso = meglio":neutral?"statistica neutra (ordinata dal valore più alto)":"più alto = meglio"} · esclusi i valori n.d.${PJ?` · valori proiettati in ${esc(lgName(PJ))} (stima)`:""}${it.g==="Impatto e valore"?" · stime nostre":""}${S.place&&out.some(r=>r.proj)?" · il giocatore evidenziato è inserito con il valore proiettato (stima)":""}. Tocca un nome per aprire la scheda; Indietro torna qui.</div>`;
  s.innerHTML=head+`<div class="lbc">${ctl}</div><div class="lbl">${top.map(r=>row(r)).join("")||`<div class="small" style="padding:12px">Nessun valore disponibile con questi filtri.</div>`}</div>${pins?`<div class="lbpins">${pins}</div>`:""}${foot}`;
  lbShowEl(); }
function lbShowEl(){ const s=lbEl(); document.body.classList.add("lbon"); requestAnimationFrame(()=>{ s.classList.add("open"); document.getElementById("lbm").classList.add("open"); }); }
function lbAfterRoute(){ const st=history.state; if(st&&st.lb){ LBS=st.lb; lbRender(); } else if(LBS||document.body.classList.contains("lbon")) lbHide(); }
window.addEventListener("popstate",e=>{ const st=e.state; if(st&&st.lb){ LBS=st.lb; lbRender(); } else lbHide(); });
document.addEventListener("keydown",e=>{ if(e.key==="Escape"&&LBS) lbClose(); });
document.addEventListener("click",e=>{ if(!e.target.closest) return; if(e.target.closest("[data-tip]")||e.target.closest("a,button,select,input")) return;
  const c=e.target.closest("[data-lb]"); if(c) lbFromRow(c); });
