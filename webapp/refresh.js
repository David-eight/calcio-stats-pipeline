"use strict";
/* ===== Aggiornamento manuale dei dati (GitHub Actions) =====
   Condiviso da Calcio Stats e Corner PL (stesso file in webapp/ e corner/: modificarli insieme).
   - La chiave (fine-grained personal access token, solo repo David-eight/calcio-stats-pipeline, permesso Actions: lettura e scrittura)
     resta SOLO nel localStorage di questo dispositivo ("cs_gh_token"): non viene mai scritta nei log né inviata
     a host diversi da api.github.com.
   - «Aggiorna dati ora»: prima legge le ultime esecuzioni di update.yml; se una è in coda o in corso non ne avvia un'altra.
     Altrimenti POST …/workflows/update.yml/dispatches con ref "main" (branch predefinito). Lo start manuale
     (workflow_dispatch) salta sempre il filtro delle fasce (ci/slot_gate.sh: "avvio manuale: parte sempre").
   - Poi controlla l'esecuzione ogni 30 s finché la schermata è aperta; alla riapertura riprende dall'esecuzione salvata. */
(function(g){
const CFG={repo:"David-eight/calcio-stats-pipeline",wf:"update.yml",ref:"main",key:"cs_gh_token",rk:"cs_gh_run",pollMs:30000,findMs:6000,host:"https://api.github.com"};
const TZ={timeZone:"Europe/Rome"};
const store=()=>{ try{ return g.localStorage; }catch(e){ return null; } };
function getToken(){ try{ return (store().getItem(CFG.key)||"").trim(); }catch(e){ return ""; } }
function setToken(t){ t=String(t||"").trim(); if(!/^[A-Za-z0-9_\-]{20,255}$/.test(t)) return false; try{ store().setItem(CFG.key,t); return true; }catch(e){ return false; } }
function delToken(){ try{ store().removeItem(CFG.key); store().removeItem(CFG.rk); }catch(e){} }
function hint(){ const t=getToken(); return t?"…"+t.slice(-4):""; }
function loadRun(){ try{ const o=JSON.parse(store().getItem(CFG.rk)||"null"); return o&&typeof o==="object"?o:null; }catch(e){ return null; } }
function saveRun(o){ try{ if(o) store().setItem(CFG.rk,JSON.stringify(o)); else store().removeItem(CFG.rk); }catch(e){} }

/* ---- richieste (costruite a parte: si possono verificare nei test) ---- */
function api(path){ const u=CFG.host+"/repos/"+CFG.repo+path; if(u.indexOf("https://api.github.com/repos/")!==0) throw new Error("host non consentito"); return u; }
function hdr(t){ return {"Authorization":"Bearer "+t,"Accept":"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"}; }
function reqRuns(t){ return {url:api("/actions/workflows/"+CFG.wf+"/runs?per_page=5"),init:{method:"GET",headers:hdr(t),cache:"no-store"}}; }
function reqRun(t,id){ return {url:api("/actions/runs/"+encodeURIComponent(id)),init:{method:"GET",headers:hdr(t),cache:"no-store"}}; }
function reqDispatch(t){ return {url:api("/actions/workflows/"+CFG.wf+"/dispatches"),init:{method:"POST",headers:Object.assign({"Content-Type":"application/json"},hdr(t)),body:JSON.stringify({ref:CFG.ref})}}; }

async function call(r){
  let res; try{ res=await g.fetch(r.url,r.init); }catch(e){ throw {kind:"net"}; }
  if(res.status===204) return null;
  if(res.ok){ try{ return await res.json(); }catch(e){ return null; } }
  const st=res.status; let kind="http";
  if(st===401) kind="auth";
  else if(st===403){ kind=(res.headers&&res.headers.get&&res.headers.get("x-ratelimit-remaining")==="0")?"rate":"perm"; }
  else if(st===404) kind="notfound";
  else if(st===422) kind="refused";
  throw {kind,status:st};
}
function errText(e){
  switch(e&&e.kind){
    case "auth": return "Chiave non valida o scaduta (401). Creane una nuova e salvala.";
    case "perm": return "La chiave non ha il permesso «Actions: lettura e scrittura» per questo repository, oppure è scaduta (403).";
    case "rate": return "Troppe richieste a GitHub: riprova tra qualche minuto.";
    case "notfound": return "Repository o workflow non trovati (404): controlla che la chiave sia limitata a David-eight/calcio-stats-pipeline, con permesso Actions.";
    case "refused": return "GitHub ha rifiutato la richiesta (422): il branch o il workflow non sono validi.";
    case "net": return "Rete non raggiungibile: controlla la connessione e riprova.";
    default: return "GitHub ha risposto con un errore"+(e&&e.status?" ("+e.status+")":"")+". Riprova tra poco.";
  }
}
const phase=r=>!r?"none":r.status==="completed"?(r.conclusion==="success"?"ok":"fail"):r.status==="in_progress"?"running":"queued";
const active=r=>r&&(r.status==="queued"||r.status==="in_progress"||r.status==="waiting"||r.status==="requested"||r.status==="pending");
const pack=r=>({id:r.id,url:r.html_url,status:r.status,conclusion:r.conclusion||null,started:Date.parse(r.run_started_at||r.created_at)||null,event:r.event||null});

/* 1) controlla se ne gira già una, altrimenti avvia */
async function start(){
  const t=getToken(); if(!t) throw {kind:"auth"};
  const list=await call(reqRuns(t)); const runs=(list&&list.workflow_runs)||[];
  const act=runs.find(active);
  if(act){ const p=pack(act); p.t0=Date.now(); saveRun(p); return {already:true,run:p}; }
  await call(reqDispatch(t)); const t0=Date.now(); const p={id:null,t0,status:"queued",url:null,started:null}; saveRun(p); return {already:false,run:p};
}
/* 2) un passo di controllo: trova l'esecuzione appena avviata, poi ne segue lo stato */
async function check(){
  const t=getToken(); if(!t) throw {kind:"auth"}; let p=loadRun(); if(!p) return null;
  if(!p.id){
    const list=await call(reqRuns(t)); const runs=(list&&list.workflow_runs)||[];
    const r=runs.filter(x=>x.event==="workflow_dispatch"&&Date.parse(x.created_at)>=p.t0-120000).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at))[0];
    if(!r){ if(Date.now()-p.t0>240000){ p.lost=true; saveRun(p); } return p; }
    p=Object.assign({t0:p.t0},pack(r));
  } else { const r=await call(reqRun(t,p.id)); if(r) p=Object.assign({t0:p.t0,reloaded:p.reloaded,already:p.already},pack(r)); }
  saveRun(p); return p;
}

/* ---- interfaccia ---- */
const CSS=`
.rfx h3{margin:0 0 4px}
.rfx .rfx-p{margin:0 0 10px;font-size:12.5px;line-height:1.45;color:var(--t3,var(--muted))}
.rfx-row{display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:44px;border-bottom:1px solid var(--line,#35445a);font-size:14px}
.rfx-row span{color:var(--t3,var(--muted));min-width:0}.rfx-row b{font-weight:600;text-align:right;min-width:0;overflow-wrap:anywhere}
.rfx-sec{margin:14px 0 6px;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--t3,var(--muted))}
.rfx input{display:block;width:100%;min-width:0;min-height:48px;box-sizing:border-box;background:var(--s2,var(--panel2));color:var(--t1,var(--text));border:1px solid var(--line2,var(--line));border-radius:var(--r-menu,12px);padding:0 14px;font:inherit;font-size:16px;outline:none}
.rfx input:focus{border-color:var(--acc,#6fb7ff)}
.rfx-btn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:48px;margin-top:8px;box-sizing:border-box;border-radius:var(--r-menu,12px);border:1px solid var(--line2,var(--line));background:var(--s2,var(--panel2));color:var(--t1,var(--text));font:inherit;font-size:15px;font-weight:600;cursor:pointer;padding:0 14px}
.rfx-btn.pri{background:var(--acc,#6fb7ff);border-color:var(--acc,#6fb7ff);color:var(--acc-ink,#0b1220)}
.rfx-btn.warn{border-color:var(--neg,var(--bad,#f07f7f));color:var(--neg,var(--bad,#f07f7f))}
.rfx-btn:disabled{opacity:.5;cursor:default}.rfx-btn[hidden]{display:none}
.rfx-btn:focus-visible,.rfx summary:focus-visible{outline:2px solid var(--acc,#6fb7ff);outline-offset:2px}
.rfx-key{display:flex;align-items:center;gap:10px;min-height:48px;padding:6px 12px;border-radius:var(--r-menu,12px);background:var(--s2,var(--panel2));border:1px solid var(--line2,var(--line));min-width:0}
.rfx-key i{flex:none;width:9px;height:9px;border-radius:50%;background:var(--pos,var(--good,#7ed69b))}
.rfx-key span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rfx-st{display:flex;gap:10px;align-items:flex-start;margin-top:10px;padding:10px 12px;border-radius:var(--r-menu,12px);background:var(--s2,var(--panel2));border:1px solid var(--line2,var(--line));font-size:14px;line-height:1.4;min-width:0}
.rfx-st[hidden]{display:none}
.rfx-st i{flex:none;width:10px;height:10px;margin-top:5px;border-radius:50%;background:var(--t3,var(--muted))}
.rfx-st.run i{background:var(--acc,#6fb7ff);animation:rfxp 1.2s ease-in-out infinite}.rfx-st.ok i{background:var(--pos,var(--good,#7ed69b))}.rfx-st.bad i{background:var(--neg,var(--bad,#f07f7f))}
.rfx-st>div{min-width:0;overflow-wrap:anywhere}.rfx-st small{display:block;color:var(--t3,var(--muted));font-size:12.5px}
.rfx-st a{color:var(--acc,#6fb7ff);text-decoration:underline}
@keyframes rfxp{50%{opacity:.35}}@media (prefers-reduced-motion:reduce){.rfx-st.run i{animation:none}}
.rfx details{margin-top:12px}.rfx summary{min-height:44px;display:flex;align-items:center;color:var(--acc,#6fb7ff);cursor:pointer;font-size:14px}
.rfx ol{margin:0 0 4px;padding-left:20px;font-size:13px;line-height:1.55;color:var(--t2,var(--text))}.rfx ol a{color:var(--acc,#6fb7ff)}
`;
function injectCss(){ if(typeof document==="undefined"||document.getElementById("rfx-css")) return; const s=document.createElement("style"); s.id="rfx-css"; s.textContent=CSS; document.head.appendChild(s); }
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
const hm=ms=>new Date(ms).toLocaleTimeString("it-IT",{...TZ,hour:"2-digit",minute:"2-digit"});
const dm=ms=>new Date(ms).toLocaleDateString("it-IT",{...TZ,day:"2-digit",month:"2-digit"});
const mins=ms=>{ const m=Math.floor(Math.max(0,ms)/60000); return m<1?"meno di 1 min":m+" min"; };

function mount(el,opts){
  opts=opts||{}; injectCss();
  let timer=null, busy=false, confirmDel=false, flash="", last=null;
  const q=s=>el.querySelector(s);
  const stop=()=>{ if(timer){ clearTimeout(timer); timer=null; } };
  const open=()=>typeof document!=="undefined"&&document.body.contains(el);
  const html=()=>{
    const has=!!getToken();
    const key=has?`<div class="rfx-key"><i></i><span>Chiave salvata · <b>${esc(hint())}</b></span></div>
      <button type="button" class="rfx-btn ${confirmDel?"warn":""}" data-a="del">${confirmDel?"Tocca ancora per rimuovere la chiave":"Rimuovi chiave"}</button>`
      :`<input type="password" data-k autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Incolla qui la chiave GitHub" aria-label="Chiave GitHub">
      <button type="button" class="rfx-btn" data-a="save">Salva</button>`;
    return `<div class="rfx-row"><span>Dati aggiornati</span><b>${esc(opts.agg||"n.d.")}</b></div>
      <div class="rfx-sec">Chiave GitHub</div>${key}
      ${flash?`<p class="rfx-p" style="margin-top:8px" role="status">${esc(flash)}</p>`:""}
      <div class="rfx-sec">Aggiornamento</div>
      <button type="button" class="rfx-btn pri" data-a="go" ${(!has||busy)?"disabled":""}>Aggiorna dati ora</button>
      ${has?"":`<p class="rfx-p" style="margin-top:8px">Salva prima la chiave per poter avviare l'aggiornamento.</p>`}
      <div class="rfx-st" data-st hidden role="status" aria-live="polite"></div>
      <button type="button" class="rfx-btn" data-a="reload" hidden>Ricarica dati</button>
      <details><summary>Come creare la chiave</summary><ol>
        <li>Apri <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">github.com/settings/personal-access-tokens/new</a> (Settings › Developer settings › Fine-grained tokens).</li>
        <li>Nome: «Calcio Stats». Scadenza: 1 anno. Resource owner: David-eight.</li>
        <li>Repository access: «Only select repositories» › calcio-stats-pipeline.</li>
        <li>Permissions › Repository › Actions: «Read and write». Nessun altro permesso.</li>
        <li>Generate token, copia il valore (inizia con github_pat_) e incollalo qui.</li></ol></details>`;
  };
  const paint=()=>{ el.innerHTML=`<h3>Aggiornamento dati</h3><p class="rfx-p">Avvia tu l'aggiornamento se quello automatico (ore 03:17, 18:17 e 23:17) è saltato o in ritardo.</p>`+html(); wire(); showState(last); };
  function showState(p){
    const st=q("[data-st]"), rl=q('[data-a="reload"]'); if(!st) return; rl.hidden=true;
    if(!p){ st.hidden=true; return; }
    const ph=p.id?phase(p):"queued"; const link=p.url?`<a href="${esc(p.url)}" target="_blank" rel="noopener">Apri su GitHub</a>`:"";
    let cls="run",title="",sub="";
    if(p.err){ cls="bad"; title=p.err; }
    else if(p.lost){ cls="bad"; title="Non trovo l'esecuzione avviata: controlla su GitHub."; }
    else if(!p.id){ title="Avviato"; sub="Attendo che GitHub crei l'esecuzione…"; }
    else if(ph==="queued"){ title="Avviato · in coda"; sub=(p.already?"Era già in coda: non ne ho avviata un'altra. ":"")+"Creata alle "+hm(p.started)+" (ora di Roma)."; }
    else if(ph==="running"){ title="In corso · "+mins(Date.now()-p.started); sub=(p.already?"Un aggiornamento era già in corso: non ne ho avviato un altro. ":"")+"Partito alle "+hm(p.started)+" (ora di Roma)."; }
    else if(ph==="ok"){ cls="ok"; title="Completato"; sub="Terminato correttamente. "+(p.reloaded?"Dati già ricaricati.":"Ricarica i dati per vedere le novità."); rl.hidden=!!p.reloaded; }
    else { cls="bad"; title="Errore"; sub="L'aggiornamento non è riuscito ("+esc(p.conclusion||p.status)+")."; }
    st.className="rfx-st "+cls; st.hidden=false;
    st.innerHTML=`<i></i><div>${p.err?esc(title):"<b>"+esc(title)+"</b>"}${sub?`<small>${sub}</small>`:""}${link?`<small>${link}</small>`:""}</div>`;
  }
  function schedule(ms){ stop(); timer=setTimeout(tick,ms); }
  async function tick(){
    timer=null; if(!open()) return;
    try{ const p=await check(); last=p; showState(p);
      if(p&&(p.lost||(p.id&&phase(p)!=="queued"&&phase(p)!=="running"))) return;   /* finale */
      schedule(p&&!p.id?CFG.findMs:CFG.pollMs);
    }catch(e){ last=Object.assign({},loadRun()||{},{err:errText(e)}); showState(last); if(e&&(e.kind==="auth"||e.kind==="perm"||e.kind==="notfound")) return; schedule(CFG.pollMs); }
  }
  async function go(){
    if(busy) return; busy=true; flash=""; const b=q('[data-a="go"]'); if(b) b.disabled=true;
    try{ const r=await start(); last=r.run; showState(last); schedule(r.already?CFG.pollMs:CFG.findMs); if(!r.already) setTimeout(()=>{ if(open()&&!timer) tick(); },0); }
    catch(e){ last={err:errText(e)}; showState(last); }
    busy=false; const b2=q('[data-a="go"]'); if(b2) b2.disabled=!getToken();
  }
  function wire(){
    el.onclick=ev=>{ const a=ev.target.closest&&ev.target.closest("[data-a]"); if(!a) return; const k=a.dataset.a;
      if(k==="save"){ const inp=q("[data-k]"); const ok=setToken(inp&&inp.value); if(inp) inp.value=""; flash=ok?"Chiave salvata su questo dispositivo.":"La chiave non sembra valida: incolla il valore completo (inizia con github_pat_)."; paint(); }
      else if(k==="del"){ if(!confirmDel){ confirmDel=true; paint(); setTimeout(()=>{ if(confirmDel){ confirmDel=false; if(open()) paint(); } },4000); } else { confirmDel=false; delToken(); stop(); last=null; flash="Chiave rimossa da questo dispositivo."; paint(); } }
      else if(k==="go") go();
      else if(k==="reload"){ const p=loadRun(); if(p){ p.reloaded=true; saveRun(p); } if(typeof opts.reload==="function") opts.reload(); }
    };
  }
  /* alla riapertura riprende dall'esecuzione salvata (se recente) */
  const saved=loadRun(); if(saved&&Date.now()-(saved.t0||0)>8*3600*1000){ saveRun(null); } else last=saved;
  paint();
  if(last&&getToken()&&!(last.id&&phase(last)!=="queued"&&phase(last)!=="running")&&!last.lost) tick();
  return {stop};
}
g.CSR={cfg:CFG,getToken,setToken,delToken,hint,reqRuns,reqRun,reqDispatch,errText,phase,start,check,mount,loadRun};
})(typeof window!=="undefined"?window:globalThis);
