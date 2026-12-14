"use strict";
/* ===== NB-22 · Archivio stagioni nell'app =====
   Fase 2: sezione «Andamento per stagione» nelle schede giocatore (Carriera e simili) e squadra (Statistiche).
   Fase 3: scelta della stagione per ogni lato in Confronta giocatori, Confronta squadre e Confronta profili.
   I file dell'archivio (archive/…) si scaricano solo quando servono: l'indice di posizione archive/locate.json
   dice in quali file si trova un giocatore o una squadra. Dati mancanti = n.d., mai 0.
   Caricamento: .json locale → .json sul sito (CORS aperto) → copia .js locale (APK file:// senza rete) → .js sul sito. */
const AR_REMOTE="https://david-eight.github.io/calcio-stats-data/";
const AR_UEFA=new Set([42,73,10216]);
const ARC={loc:null,locP:null,files:{},wait:{}};
function ARCHLOC(j){ ARC.loc=j; }
function ARCHF(rel,j){ ARC.files[rel]=j; }
function arScript(src){ return new Promise((res,rej)=>{ const s=document.createElement("script"); s.src=src; s.async=true; s.onload=()=>{ s.remove(); res(); }; s.onerror=()=>{ s.remove(); rej(new Error("script")); }; document.head.appendChild(s); }); }
async function arJson(path){ try{ const r=await fetch(path); if(r.ok) return await r.json(); }catch(e){} return null; }
async function arLocate(){
  if(ARC.loc) return ARC.loc; if(ARC.locP) return ARC.locP;
  ARC.locP=(async()=>{
    let j=await arJson("data/archive/locate.json") || await arJson(AR_REMOTE+"archive/locate.json");
    if(!j){ try{ await arScript("data/archive/locate.js"); }catch(e){ try{ await arScript(AR_REMOTE+"archive/locate.js"); }catch(e2){} } j=ARC.loc; }
    if(!j){ ARC.locP=null; throw new Error("locate"); }
    ARC.loc=j; return j; })();
  return ARC.locP;
}
function arFile(key,lid){ const rel=key+"/"+lid; if(ARC.files[rel]) return Promise.resolve(ARC.files[rel]); if(ARC.wait[rel]) return ARC.wait[rel];
  ARC.wait[rel]=(async()=>{
    let j=await arJson("data/archive/"+rel+".json") || await arJson(AR_REMOTE+"archive/"+rel+".json");
    if(!j){ try{ await arScript("data/archive/"+rel+".js"); }catch(e){ try{ await arScript(AR_REMOTE+"archive/"+rel+".js"); }catch(e2){} } j=ARC.files[rel]; }
    delete ARC.wait[rel]; if(!j) throw new Error("file "+rel); ARC.files[rel]=j; return j; })();
  return ARC.wait[rel];
}
/* id → id FotMob e competizione della scheda (le coppe UEFA usano id spostati di lega*10.000.000) */
function arFm(id){ id=+id; if(id>=1e8){ const l=Math.floor(id/1e7); if(AR_UEFA.has(l)) return [id-l*1e7,l]; } return [id,null]; }
function arParseLoc(s){ const o={}; if(!s) return o; s.split(";").forEach(x=>{ const [k,l]=x.split(":"); o[k]=(l||"").split(",").filter(Boolean).map(Number); }); return o; }
function arFamily(lid){ lid=+lid; if(lid===112) return "arg"; if(lid===130||lid===268) return "cal"; return "eu"; }
function arShort(label){ label=String(label||""); let m=label.match(/^(\d{4})\/(\d{4})$/); if(m) return m[1].slice(2)+"/"+m[2].slice(2);
  m=label.match(/^(\d{4}) - (Apertura|Clausura)$/); if(m) return m[1].slice(2)+" "+(m[2]==="Apertura"?"Ap.":"Cl."); return label; }
function arCurLabel(lid){ const L=(typeof LBY!=="undefined"&&LBY[lid])||(typeof xInfo==="function"&&xInfo(lid)); return (typeof lgSeason==="function"?lgSeason(L):null)||D.meta.stagione; }
/* stagioni dalla più vecchia alla corrente, nella famiglia della competizione */
function arSeasons(lid,loc){ const fam=arFamily(lid); const keys=fam==="arg"?["2024","2025-Apertura","2025-Clausura"]:fam==="cal"?["2024","2025"]:["2024-25","2025-26"];
  const out=keys.filter(k=>loc.comps&&loc.comps[k]).map(k=>{ const c=loc.comps[k]; const lab=c[String(lid)]||Object.values(c)[0]||k; return {key:k,label:lab,short:arShort(lab)}; });
  const cl=arCurLabel(lid); out.push({key:"cur",label:cl,short:arShort(cl),cur:true}); return out; }
function arPosG(pos){ if(pos==null) return null; pos=+pos; if(pos===11) return "P"; if(pos>=30&&pos<40) return "D"; if(pos>=100) return "A"; if(pos>=80) return (pos===84||pos===85||pos===86)?"C":"A"; if(pos>=50) return "C"; return null; }
const ar90=(v,min)=>v==null||!min?null:Math.round(v/min*90*100)/100;

/* ---------- righe giocatore ---------- */
function arCurPlayer(id){ const p=D.P[id]; if(!p) return null; const L=LEAGUE_OF[p.t]||{}; const v=k=>sv(p,k);
  if(!p.v) return {none:true,lid:L.id,ln:L.n,team:(TEAMS[p.t]||{}).n,g:p.g};
  return {lid:L.id,ln:L.n,team:(TEAMS[p.t]||{}).n,g:p.g,min:v("min"),mp:v("mp"),st:v("st"),rt:v("rt"),g_:v("g"),gp:v("pg"),a:v("a"),xg:v("xg"),xa:v("xa"),
    sh:v("sh"),sot:v("sot"),kp:v("kp"),pas:v("pas"),pasp:v("pasp"),dr:v("dr"),tk:v("tk"),int:v("int"),rec:v("rec"),
    yc:v("yc"),rc:v("rc"),cs:v("cs"),gc:v("gc"),sv:v("sv"),svp:v("svp"),pw:v("pw")}; }
function arArchPlayerRow(d,fm){ const c=d.players.cols, ix={}; c.forEach((k,i)=>ix[k]=i); const r=d.players.rows.find(x=>x[0]===fm); if(!r) return null;
  const g=k=>ix[k]==null?null:(r[ix[k]]===undefined?null:r[ix[k]]);
  const tn=tid=>{ const t=d.teams.rows.find(x=>x[0]===tid); return t?t[1]:null; };
  let team=tn(g("t")); const more=g("teams"); if(Array.isArray(more)&&more.length>1){ const names=more.map(tn).filter(Boolean); if(names.length>1) team=names.join(" / "); }
  return {lid:d.lid,ln:d.name,team,g:arPosG(g("pos")),min:g("min"),mp:g("mp"),st:g("st"),rt:g("rt"),g_:g("g"),gp:g("gp"),a:g("a"),xg:g("xg"),xa:g("xa"),
    sh:g("sh"),sot:g("sot"),kp:g("kp"),pas:g("pas"),pasp:g("pasp"),dr:g("dr"),tk:g("tk"),int:g("int"),rec:g("rec"),
    yc:g("yc"),rc:g("rc"),cs:g("cs"),gc:g("gc"),sv:g("sv"),svp:g("svp"),pw:g("pw")}; }
function arPick(list,prefLid){ if(!list.length) return null; const same=list.find(x=>x.lid===prefLid); if(same) return same;
  return list.slice().sort((a,b)=>(b.min||0)-(a.min||0))[0]; }
async function arPlayerSeasons(id){
  const loc=await arLocate(); const [fm,uefa]=arFm(id); const p=D.P[id]; const lid=uefa||(p&&LEAGUE_OF[p.t]?LEAGUE_OF[p.t].id:null);
  const where=arParseLoc(loc.p[String(fm)]); const out=[];
  for(const s of arSeasons(lid,loc)){
    if(s.cur){ const row=p?arCurPlayer(id):null; out.push({s,rows:row&&!row.none?[row]:[],row:row&&!row.none?row:null,none:!!(row&&row.none)}); continue; }
    const rows=[]; let err=false;
    for(const l of (where[s.key]||[])){ try{ const d=await arFile(s.key,l); const r=arArchPlayerRow(d,fm); if(r) rows.push(r); }catch(e){ err=true; } }
    out.push({s,rows,row:arPick(rows,lid),err});
  }
  return {lid,fm,seasons:out,loc};
}

/* ---------- righe squadra ---------- */
function arCurTeam(id){ const t=TEAMS[id]; if(!t) return null; const L=LEAGUE_OF[id]||{}; const v=k=>tv(id,k);
  const tot=(k)=>{ const a=v(k+"_pm"); return a!=null&&t.pl?a*t.pl:null; };
  return {lid:L.id,ln:L.n,name:t.n,rk:t.rk,pl:t.pl,pts:t.pts,gf:t.gf,ga:t.ga,rt:v("rt"),poss:t.poss!=null?t.poss:v("poss_pm"),
    xg:v("xg"),xga:v("xga"),cs:v("cs"),sh_pm:v("sh_pm"),sot_pm:v("sot_pm"),cor_pm:v("cor_pm"),
    tk_pm:v("tk_pm"),int_pm:v("int_pm"),apas_pm:v("apas_pm"),yc:tot("yc")}; }
function arArchTeamRow(d,fm){ const c=d.teams.cols, ix={}; c.forEach((k,i)=>ix[k]=i); const r=d.teams.rows.find(x=>x[0]===fm); if(!r) return null;
  const g=k=>ix[k]==null?null:(r[ix[k]]===undefined?null:r[ix[k]]); const pl=g("pl"); const per=k=>{ const v=g(k); return v==null||!pl?null:v/pl; };
  return {lid:d.lid,ln:d.name,name:g("n"),rk:g("rk"),pl,pts:g("pts"),gf:g("gf"),ga:g("ga"),rt:g("rt"),poss:g("poss"),
    xg:g("xg"),xga:g("xga"),cs:g("cs"),sh_pm:per("sh"),sot_pm:g("sot"),cor_pm:per("cor"),
    tk_pm:g("tk"),int_pm:g("int"),apas_pm:g("apas"),yc:g("yc")}; }
async function arTeamSeasons(id){
  const loc=await arLocate(); const [fm,uefa]=arFm(id); const lid=uefa||(LEAGUE_OF[id]?LEAGUE_OF[id].id:null);
  const where=arParseLoc(loc.t[String(fm)]); const out=[];
  for(const s of arSeasons(lid,loc)){
    if(s.cur){ const row=arCurTeam(id); out.push({s,rows:row?[row]:[],row}); continue; }
    const rows=[]; let err=false;
    for(const l of (where[s.key]||[])){ try{ const d=await arFile(s.key,l); const r=arArchTeamRow(d,fm); if(r) rows.push(r); }catch(e){ err=true; } }
    const row=rows.find(x=>x.lid===lid)||rows.slice().sort((a,b)=>(b.pl||0)-(a.pl||0))[0]||null;
    out.push({s,rows,row,err});
  }
  return {lid,fm,seasons:out,loc};
}

/* ---------- statistiche mostrate ---------- */
/* [chiave, etichetta, formato, tipo]: "tot" = conteggio (per 90′ / a partita se richiesto), "avg" = media o %, "int" = conteggio sempre totale */
const ARP_GEN=[["min","Minuti","i","int"],["mp","Presenze","i","int"],["st","Da titolare","i","int"],["rt","Voto medio","d2","avg"]];
const ARP_OUT=[["g_","Gol","i","tot"],["a","Assist","i","tot"],["xg","xG","d2","tot"],["xa","xA","d2","tot"],["sh","Tiri","i","tot"],["sot","Tiri in porta","i","tot"],
  ["kp","Occasioni create","i","tot"],["pas","Passaggi riusciti","i","tot"],["pasp","Precisione passaggi","p","avg"],["dr","Dribbling riusciti","i","tot"],
  ["tk","Contrasti","i","tot"],["int","Intercetti","i","tot"],["rec","Palloni recuperati","i","tot"],["yc","Ammonizioni","i","int"],["rc","Espulsioni","i","int"],
  ["gp","Gol su rigore","i","int"],["pw","Rigori procurati","i","int"]];
const ARP_GK=[["gc","Gol subiti","i","tot"],["cs","Clean sheet","i","int"],["sv","Parate","i","tot"],["svp","Parate %","p","avg"],
  ["pas","Passaggi riusciti","i","tot"],["pasp","Precisione passaggi","p","avg"],["yc","Ammonizioni","i","int"],["rc","Espulsioni","i","int"]];
const ART=[["pl","Partite","i","int"],["rk","Posizione","i","int"],["pts","Punti","i","int"],["gf","Gol fatti","i","tot"],["ga","Gol subiti","i","tot"],
  ["xg","xG fatti","d2","tot"],["xga","xG subiti","d2","tot"],["sh_pm","Tiri a partita","d1","avg"],["sot_pm","Tiri in porta a partita","d1","avg"],
  ["cor_pm","Calci d'angolo a partita","d1","avg"],["poss","Possesso medio","p","avg"],["apas_pm","Passaggi riusciti a partita","d1","avg"],
  ["tk_pm","Contrasti a partita","d1","avg"],["int_pm","Intercetti a partita","d1","avg"],["cs","Clean sheet","i","int"],["rt","Voto medio","d2","avg"],
  ["yc","Ammonizioni","i","tot"]];
function arVal(row,k,kind,per,team){ if(!row) return null; const v=row[k]; if(v==null) return null;
  if(per&&kind==="tot"){ if(team) return row.pl?v/row.pl:null; return ar90(v,row.min); } return v; }
function arFmtV(v,f,kind,per){ if(v==null) return ND; if(per&&kind==="tot") return fmt(v,"d2"); return fmt(v,f); }

/* ---------- grafico a barre per stagione ---------- */
function arChart(items,label){ const vals=items.map(x=>x.v).filter(v=>v!=null); if(!vals.length) return '<div class="small">Nessun dato per questa statistica.</div>';
  const mx=Math.max(...vals.map(v=>Math.abs(v)),0.0001); const W=320,H=136,n=items.length, bw=Math.min(46,(W-20)/n*0.55), step=(W-20)/n;
  let g=""; items.forEach((x,i)=>{ const cx=10+step*i+step/2; const h=x.v==null?0:Math.max(2,Math.abs(x.v)/mx*84);
    g+=x.v==null?'<text x="'+cx+'" y="'+(H-26)+'" text-anchor="middle" font-size="11" fill="#6e7c92">n.d.</text>'
      :'<rect x="'+(cx-bw/2)+'" y="'+(H-22-h)+'" width="'+bw+'" height="'+h+'" rx="4" fill="'+(x.cur?"#5aa9ff":"#3f6fa8")+'"/><text x="'+cx+'" y="'+(H-27-h)+'" text-anchor="middle" font-size="11" font-weight="700" fill="#e9eef5">'+esc(x.txt)+'</text>';
    g+='<text x="'+cx+'" y="'+(H-7)+'" text-anchor="middle" font-size="11" fill="#a2afc1">'+esc(x.short)+'</text>'; });
  return '<svg class="archart" viewBox="0 0 '+W+' '+H+'" width="100%" role="img" aria-label="'+esc(label)+' per stagione">'+g+'</svg>'; }

/* ---------- sezione nelle schede ---------- */
const ARS={};
function arState(key,def){ return ARS[key]||(ARS[key]={mode:"90",stat:def}); }
function arPlaceholder(kind,id){ setTimeout(()=>arKick(kind,id),0);
  return '<div class="card arcard" id="ar-'+kind+esc(id)+'"><h3>Andamento per stagione</h3>'+skelRows(4,"Caricamento archivio stagioni")+'</div>'; }
async function arKick(kind,id){ const el=document.getElementById("ar-"+kind+id); if(!el) return;
  try{ const data=kind==="p"?await arPlayerSeasons(id):await arTeamSeasons(id); const e2=document.getElementById("ar-"+kind+id); if(!e2) return;
      e2.outerHTML=arRender(kind,id,data); const e3=document.getElementById("ar-"+kind+id); if(e3) e3._data=data; if(typeof ddQueue==="function") ddQueue(); }
  catch(e){ const e2=document.getElementById("ar-"+kind+id); if(e2) e2.innerHTML='<h3>Andamento per stagione</h3><div class="small">Archivio stagioni non disponibile adesso. <button type="button" class="chip" onclick="arKick(\''+kind+'\',\''+esc(id)+'\')">Riprova</button></div>'; } }
function arSet(kind,id,k,v){ const st=arState(kind+id); st[k]=v; const el=document.getElementById("ar-"+kind+id); if(!el||!el._data) return; const data=el._data;
  el.outerHTML=arRender(kind,id,data); const e3=document.getElementById("ar-"+kind+id); if(e3) e3._data=data; if(typeof ddEnhance==="function") ddEnhance(); }
function arRender(kind,id,data){
  const team=kind==="t"; const gk0=!team&&D.P[id]&&D.P[id].g==="P"; const st=arState(kind+id,team?"gf":gk0?"sv":"g_");
  const rows=data.seasons; const anyArch=rows.some(x=>!x.s.cur&&x.row);
  const gk=!team&&((D.P[id]&&D.P[id].g==="P")||rows.some(x=>x.row&&x.row.g==="P"));
  const stats=team?ART:ARP_GEN.concat(gk?ARP_GK:ARP_OUT);
  const per=st.mode!=="tot";
  const head=rows.map(x=>'<th>'+esc(x.s.short)+(x.s.cur?'<small>in corso</small>':"")+'</th>').join("");
  const comp=rows.map(x=>{ const r=x.row; if(!r) return '<td class="arcmp">'+(x.err?ND:x.none?"nessuna presenza":"non presente")+'</td>';
    let t="";
    if(team) t=esc(r.ln||ND);
    else { t=r.team?esc(r.team):ND; if(r.lid!==data.lid) t+='<small>'+esc(r.ln||"")+'</small>'; }
    const oth=x.rows.filter(y=>y!==r); if(oth.length) t+='<small>+ '+oth.map(y=>esc(y.ln||"")).join(", ")+'</small>';
    return '<td class="arcmp">'+t+'</td>'; }).join("");
  const body=stats.map(([k,l,f,kind2])=>{ const cells=rows.map(x=>'<td>'+arFmtV(arVal(x.row,k,kind2,per,team),f,kind2,per)+'</td>').join("");
    const unit=per&&kind2==="tot"?'<small>'+(team?"a partita":"/90′")+'</small>':"";
    return '<tr><td class="arst">'+esc(l)+unit+'</td>'+cells+'</tr>'; }).join("");
  const chartStats=stats.filter(s=>s[0]!=="rk"&&s[0]!=="pl"); const sk=chartStats.some(s=>s[0]===st.stat)?st.stat:chartStats[0][0]; const sd=chartStats.find(s=>s[0]===sk);
  const items=rows.map(x=>{ const v=arVal(x.row,sd[0],sd[3],per,team); return {v,txt:v==null?"":arFmtV(v,sd[2],sd[3],per).replace(/<[^>]+>/g,""),short:x.s.short,cur:x.s.cur}; });
  const modeSw='<div class="segsw" role="tablist" aria-label="Valori totali o '+(team?"a partita":"per 90 minuti")+'"><button type="button" role="tab" aria-selected="'+per+'" class="'+(per?"on":"")+'" onclick="arSet(\''+kind+'\',\''+esc(id)+'\',\'mode\',\'90\')">'+(team?"A partita":"Per 90′")+'</button><button type="button" role="tab" aria-selected="'+(!per)+'" class="'+(per?"":"on")+'" onclick="arSet(\''+kind+'\',\''+esc(id)+'\',\'mode\',\'tot\')">Totali</button></div>';
  const sel='<label>Grafico<select aria-label="Statistica del grafico" onchange="arSet(\''+kind+'\',\''+esc(id)+'\',\'stat\',this.value)">'+chartStats.map(s=>'<option value="'+s[0]+'" '+(s[0]===sk?"selected":"")+'>'+esc(s[1])+'</option>').join("")+'</select></label>';
  const notes=[];
  if(!anyArch) notes.push(team?"Nessuna stagione passata in archivio per questa squadra.":"Nessuna stagione passata in archivio per questo giocatore.");
  if(!team&&rows.some(x=>x.s.cur&&x.row)) notes.push("La stagione in corso non è finita: per confrontarla usa i valori per 90′.");
  if(team&&rows.some(x=>x.s.cur&&x.row)) notes.push("La stagione in corso non è finita: per confrontarla usa i valori a partita.");
  notes.push("n.d. = dato non disponibile per quella stagione (non è uno zero).");
  return '<div class="card arcard" id="ar-'+kind+esc(id)+'"><h3>Andamento per stagione <span class="muted">'+rows.length+' stagioni</span></h3>'
   +'<div class="artools">'+modeSw+'</div>'
   +'<table class="artab"><tr><th class="arst">Stagione</th>'+head+'</tr><tr><td class="arst">'+(team?"Campionato":"Squadra")+'</td>'+comp+'</tr>'+body+'</table>'
   +'<div class="archw"><div class="cmpo">'+sel+'</div>'+arChart(items,sd[1]+(per&&sd[3]==="tot"?(team?" a partita":" per 90′"):""))+'</div>'
   +'<div class="small arnote">'+notes.map(esc).join(" ")+' Stagioni passate: archivio FotMob.</div></div>';
}

/* ===================== Fase 3 · scelta della stagione in Confronta ===================== */
const ARCS={p:{},t:{},c:{}};   /* stagione scelta per lato: {indice: "cur"|chiave archivio} */
const ARC_COL=["#5aa9ff","#f2c46d","#5fd4c6","#e07a9f"];
function arcIds(kind){ if(kind==="c") return BS.cp.filter(id=>D.P[id]).map(String); const ids=CMX.ids[kind]||[]; return ids.map(x=>x?String(x):""); }
function arcSeason(kind,i){ return ARCS[kind][i]||"cur"; }
function arcLidOf(kind,id){ if(!id) return null; if(kind==="t"){ const [,u]=arFm(id); return u||(LEAGUE_OF[id]?LEAGUE_OF[id].id:null); } const p=D.P[id]; const [,u]=arFm(id); return u||(p&&LEAGUE_OF[p.t]?LEAGUE_OF[p.t].id:null); }
function arcSet(kind,i,v){ ARCS[kind][i]=v||"cur";
  if(kind==="p"||kind==="t"){ const ids=arcIds(kind); const s=[0,1].map(j=>arcSeason(kind,j)); const base=kind==="p"?"#/c/":"#/tc/";
    const h=base+(ids[0]||"")+"/"+(ids[1]||"")+(s[0]!=="cur"||s[1]!=="cur"?"/"+s[0]+"/"+s[1]:""); try{ history.replaceState(history.state,"",h); }catch(e){} }
  arcRerender(kind); }
function arcRerender(kind){ if(kind==="c") return viewBest(); const ids=arcIds(kind); return kind==="p"?viewCompare(ids[0]||"",ids[1]||""):viewTeamCompare(ids[0]||"",ids[1]||""); }
/* barra con un menu «Stagione» per lato (menu a tendina → foglio dal basso) */
function arcBar(kind){ const ids=arcIds(kind); const slots=kind==="c"?ids.map((x,i)=>i):[0,1];
  const cells=slots.filter(i=>ids[i]).map(i=>{ const id=ids[i]; const lid=arcLidOf(kind,i==null?null:id); const nm=kind==="t"?(TEAMS[id]||{}).sn||(TEAMS[id]||{}).n:(D.P[id]||{}).n;
    const cur=arcSeason(kind,i); const loc=ARC.loc; const opts=loc?arSeasons(lid,loc).slice().reverse():[{key:"cur",label:arCurLabel(lid),cur:true}];
    const ok=opts.some(o=>o.key===cur); const sel='<select aria-label="Stagione di '+esc(nm||"") +'" onchange="arcSet(\''+kind+'\','+i+',this.value)">'+opts.map(o=>'<option value="'+o.key+'" '+(o.key===cur?"selected":"")+'>'+esc(o.short||arShort(o.label))+(o.cur?" · in corso":"")+'</option>').join("")+(ok?"":'<option value="'+esc(cur)+'" selected>'+esc(cur)+'</option>')+'</select>';
    return '<label class="arsl" style="--c:'+ARC_COL[i]+'"><span class="arsln ell"><i class="cmpd"></i>'+esc(nm||"")+'</span>'+sel+'</label>'; }).join("");
  if(!cells) return "";
  if(!ARC.loc){ arLocate().then(()=>{ const b=document.getElementById("arseas-"+kind); if(b){ b.outerHTML=arcBar(kind); if(typeof ddQueue==="function") ddQueue(); } },()=>{}); }
  const n=slots.filter(i=>ids[i]).length;
  return '<section class="card arseas'+(n<2?" one":"")+'" id="arseas-'+kind+'">'+cells+'</section>'; }
/* dati del lato nella stagione scelta */
async function arcPlayerSide(kind,i,id){ const s=arcSeason(kind,i); const p=D.P[id];
  if(s==="cur"){ const r=arCurPlayer(id); return {s,label:arCurLabel(arcLidOf(kind,id)),row:r&&!r.none?r:null,none:!!(r&&r.none),p}; }
  const loc=await arLocate(); const [fm]=arFm(id); const where=arParseLoc(loc.p[String(fm)]); const rows=[];
  for(const l of (where[s]||[])){ try{ const d=await arFile(s,l); const r=arArchPlayerRow(d,fm); if(r) rows.push(r); }catch(e){} }
  const row=arPick(rows,arcLidOf(kind,id)); const lab=((loc.comps||{})[s]||{}); return {s,label:(row&&lab[String(row.lid)])||Object.values(lab)[0]||s,row,rows,p}; }
async function arcTeamSide(i,id){ const s=arcSeason("t",i);
  if(s==="cur"){ return {s,label:arCurLabel(arcLidOf("t",id)),row:arCurTeam(id)}; }
  const loc=await arLocate(); const [fm]=arFm(id); const where=arParseLoc(loc.t[String(fm)]); const rows=[];
  for(const l of (where[s]||[])){ try{ const d=await arFile(s,l); const r=arArchTeamRow(d,fm); if(r) rows.push(r); }catch(e){} }
  const lid=arcLidOf("t",id); const row=rows.find(x=>x.lid===lid)||rows.slice().sort((a,b)=>(b.pl||0)-(a.pl||0))[0]||null;
  const lab=((loc.comps||{})[s]||{}); return {s,label:(row&&lab[String(row.lid)])||Object.values(lab)[0]||s,row}; }
const ARCLOW=new Set(["gc","yc","rc","ga"]);
const AR_PCMP_GEN=[["min","Minuti","i","int"],["mp","Presenze","i","int"],["st","Da titolare","i","int"],["rt","Voto medio","d2","avg"]];
const AR_PCMP=[["g_","Gol","i","tot"],["gp","Gol su rigore","i","int"],["a","Assist","i","tot"],["xg","xG","d2","tot"],["xa","xA","d2","tot"],["sh","Tiri","i","tot"],["sot","Tiri in porta","i","tot"],
  ["kp","Occasioni create","i","tot"],["pas","Passaggi riusciti","i","tot"],["pasp","Precisione passaggi","p","avg"],["dr","Dribbling riusciti","i","tot"],
  ["tk","Contrasti","i","tot"],["int","Intercetti","i","tot"],["rec","Palloni recuperati","i","tot"],["cs","Clean sheet (in campo)","i","int"],["yc","Ammonizioni","i","int"],["rc","Espulsioni","i","int"],["pw","Rigori procurati","i","int"]];
const AR_PCMP_GK=[["gc","Gol subiti","i","tot"],["cs","Clean sheet","i","int"],["sv","Parate","i","tot"],["svp","Parate %","p","avg"],["pas","Passaggi riusciti","i","tot"],["pasp","Precisione passaggi","p","avg"],["yc","Ammonizioni","i","int"],["rc","Espulsioni","i","int"]];
function arcPStats(sides){ const gk=sides.some(x=>x.p&&x.p.g==="P"); return AR_PCMP_GEN.concat(gk?AR_PCMP_GK:AR_PCMP); }
function arcCell(v,f,kind,per){ return arFmtV(v,f,kind,per); }
function arcSideHead(kind,i,side,id){ const col=ARC_COL[i]; const p=kind==="t"?null:D.P[id]; const t=kind==="t"?TEAMS[id]:null;
  const name=kind==="t"?(t?t.n:"Squadra"):(p?p.n:"Giocatore"); const r=side.row;
  const sub=r?[r.ln,kind==="t"?(r.rk!=null?r.rk+"°":null):r.team].filter(Boolean).map(esc).join(" · "):(side.none?"nessuna presenza":"non presente in questa stagione");
  return '<div class="card mcard" style="border-top:3px solid '+col+'"><div class="arss"><a href="#'+(kind==="t"?"/t/":"/p/")+esc(id)+'" class="pname ell">'+esc(name)+'</a><small>'+esc(side.label)+(side.s==="cur"?" (in corso)":"")+'</small><div class="psub ell">'+sub+'</div></div>'
    +'<div class="mck">'+(kind==="t"?[[r&&r.pl,"Partite","i"],[r&&r.pts,"Punti","i"],[r&&r.gf,"Gol fatti","i"],[r&&r.ga,"Gol subiti","i"]]:[[r&&r.min,"Minuti","i"],[r&&r.g_,"Gol","i"],[r&&r.a,"Assist","i"],[r&&r.rt,"Voto","d2"]]).map(k=>'<div><b>'+(k[0]==null?ND:fmt(k[0],k[2]))+'</b><span>'+k[1]+'</span></div>').join("")+'</div></div>'; }
function arcTable(sides,stats,team,per){
  const head='<tr><th>Statistica</th>'+sides.map((x,i)=>'<th style="color:'+ARC_COL[i]+'"><span class="ell">'+esc(x.name)+'</span><small style="display:block;font-weight:500;color:var(--t3)">'+esc(arShort(x.side.label))+'</small></th>').join("")+'</tr>';
  const body=stats.map(([k,l,f,kind])=>{ const vs=sides.map(x=>arVal(x.side.row,k,kind,per,team)); const ok=vs.filter(v=>v!=null);
    let best=null; if(ok.length>1&&!["min","mp","st","pl","rk","pts"].includes(k)){ best=ARCLOW.has(k)?Math.min(...ok):Math.max(...ok); if(ok.every(v=>v===ok[0])) best=null; }
    const unit=per&&kind==="tot"?'<small style="display:block;color:var(--t3);font-size:10px">'+(team?"a partita":"/90′")+'</small>':"";
    return '<tr><td>'+esc(l)+unit+'</td>'+vs.map(v=>'<td class="'+(best!=null&&v===best?"win":"")+'">'+arcCell(v,f,kind,per)+'</td>').join("")+'</tr>'; }).join("");
  return '<table class="cmpt arcmp">'+head+body+'</table>'; }
async function arcRenderCompare(kind,ids){
  const tok=(ARC.tok=(ARC.tok||0)+1);
  try{
    const sides=[]; for(let i=0;i<ids.length;i++){ if(!ids[i]) continue; const side=kind==="t"?await arcTeamSide(i,ids[i]):await arcPlayerSide(kind,i,ids[i]);
      const name=kind==="t"?((TEAMS[ids[i]]||{}).sn||(TEAMS[ids[i]]||{}).n):((D.P[ids[i]]||{}).n); sides.push({i,id:ids[i],side,name}); }
    if(tok!==ARC.tok) return; const box=document.getElementById("arcmp-body"); if(!box) return;
    const team=kind==="t"; const st=arState("cmp"+kind,""); const per=st.mode!=="tot";
    const stats=team?ART.filter(s=>s[0]!=="rk"):arcPStats(sides.map(x=>x.side));
    const sw='<div class="artools"><div class="segsw" role="tablist" aria-label="Valori"><button type="button" role="tab" aria-selected="'+per+'" class="'+(per?"on":"")+'" onclick="arcMode(\''+kind+'\',\'90\')">'+(team?"A partita":"Per 90′")+'</button><button type="button" role="tab" aria-selected="'+(!per)+'" class="'+(per?"":"on")+'" onclick="arcMode(\''+kind+'\',\'tot\')">Totali</button></div></div>';
    box.innerHTML='<div class="cmpcards">'+sides.map(x=>arcSideHead(kind,x.i,x.side,x.id)).join("")+'</div><div class="card">'+sw+arcTable(sides,stats,team,per)
      +'<div class="small arnote">Stagioni passate dall\'archivio. In evidenza il valore migliore'+(team?"":" (per falli e cartellini, e gol subiti dei portieri, vince il più basso)")+'. Minuti, presenze, partite e punti non sono evidenziati. n.d. = dato non disponibile (non è uno zero). Percentili e radar sono disponibili solo confrontando la stagione in corso.</div></div>';
  }catch(e){ const box=document.getElementById("arcmp-body"); if(box) box.innerHTML='<div class="card small">Archivio stagioni non disponibile adesso.</div>'; }
}
function arcMode(kind,m){ arState("cmp"+kind,"").mode=m; arcRerender(kind); }
/* aggancio: sostituisce il confronto standard quando almeno un lato usa una stagione passata */
function arcApply(kind,ids){
  const any=ids.some((id,i)=>id&&arcSeason(kind,i)!=="cur");
  const shell=document.querySelector("#app .cmpc");
  const bar=arcBar(kind); if(shell&&bar) shell.insertAdjacentHTML("afterend",bar);
  if(!any) return false;
  const old=shell?shell.nextElementSibling:null; let n=old; while(n){ const nx=n.nextElementSibling; if(!n.classList.contains("arseas")) n.remove(); n=nx; }
  (shell||document.getElementById("app")).insertAdjacentHTML(shell?"afterend":"beforeend",'<div id="arcmp-body"><div class="card">'+skelRows(4,"Caricamento archivio stagioni")+'</div></div>');
  const b=document.getElementById("arseas-"+kind); const body=document.getElementById("arcmp-body"); if(b&&body) b.insertAdjacentElement("afterend",body);
  arcRenderCompare(kind,ids); return true; }


/* --- stato delle stagioni scelte in Confronta --- */
function arcRoute(kind,h){ ARCS[kind]={}; if(h[3]) ARCS[kind][0]=decodeURIComponent(h[3]); if(h[4]) ARCS[kind][1]=decodeURIComponent(h[4]); }
function arcSameOk(kind){ return kind==="p"||kind==="t"; }
function arcReset(kind,slot){ if(kind==="c"){ const ids=BS.cp.filter(id=>D.P[id]); if(slot>=ids.length) slot=ids.length; } ARCS[kind][slot]="cur"; }
function arcDel(kind,i){ const o=ARCS[kind], n={}; Object.keys(o).map(Number).sort((a,b)=>a-b).forEach(j=>{ if(j<i) n[j]=o[j]; else if(j>i) n[j-1]=o[j]; }); ARCS[kind]=n; }
function arcProfApply(){ const ids=arcIds("c"); if(!ids.length) return; const shell=document.querySelector("#app .cmpc"); const bar=arcBar("c"); if(shell&&bar) shell.insertAdjacentHTML("afterend",bar);
  if(!ids.some((id,i)=>arcSeason("c",i)!=="cur")) return;
  const b=document.getElementById("arseas-c"); let n=b?b.nextElementSibling:null; while(n){ const nx=n.nextElementSibling; n.remove(); n=nx; }
  if(b) b.insertAdjacentHTML("afterend",'<div id="arcmp-body"><div class="card">'+skelRows(4,"Caricamento archivio stagioni")+'</div></div>');
  arcRenderCompare("c",ids); }
