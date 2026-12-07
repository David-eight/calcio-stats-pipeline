/* Genera l'indice squadre per la ricerca in alto (webapp/search_teams.js) dai Top 5 + pacchetti delle altre competizioni.
   Le squadre UEFA già presenti in un campionato nazionale (t.o) vengono unite: si usa la scheda del campionato nazionale,
   e le coppe compaiono come competizioni aggiuntive. Uso: node tools/build_search_teams.js */
const fs=require("fs"), vm=require("vm");
const W="/workspace/football-app/webapp";
const ctx={window:{}}; ctx.global=ctx; vm.createContext(ctx);
const packs={}; ctx.LGLOAD=(id,pk)=>packs[id]=pk;
vm.runInContext(fs.readFileSync(W+"/data/app_data.js","utf8"),ctx);
vm.runInContext(fs.readFileSync(W+"/data/lg/index.js","utf8"),ctx);
for(const f of fs.readdirSync(W+"/data/lg")) if(/^\d+\.js$/.test(f)) vm.runInContext(fs.readFileSync(W+"/data/lg/"+f,"utf8"),ctx);
const D=ctx.window.APP_DATA, XI=ctx.window.LG_INDEX;
const UEFA=new Set([42,73,10216]);
const dom={}, uefa=[];
D.L.forEach(L=>L.t.forEach(t=>dom[t.id]={id:t.id,n:t.n,sn:t.sn||t.n,col:t.col||"",lg:[L.n],cup:[]}));
for(const id in packs){ const L=packs[id].L; if(UEFA.has(L.id)) continue; L.t.forEach(t=>{ if(!dom[t.id]) dom[t.id]={id:t.id,n:t.n,sn:t.sn||t.n,col:t.col||"",lg:[L.n],cup:[]}; }); }
for(const id of [42,73,10216]){ const L=packs[id]&&packs[id].L; if(!L) continue; L.t.forEach(t=>{ if(t.o&&dom[t.o]){ if(!dom[t.o].cup.includes(L.n)) dom[t.o].cup.push(L.n); } else uefa.push({id:t.id,n:t.n,sn:t.sn||t.n,col:t.col||"",lg:[L.n],cup:[]}); }); }
const rows=[...Object.values(dom),...uefa];
const out=rows.map(r=>[r.id,r.n,r.sn!==r.n?r.sn:"",r.col,r.lg.concat(r.cup).join(" · ")]);
const txt="/* indice squadre per la ricerca (generato da tools/build_search_teams.js, dati del "+(D.meta.agg||"")+") */\nwindow.SRCH_TEAMS="+JSON.stringify(out)+";\n";
fs.writeFileSync(W+"/search_teams.js",txt);
console.log("teams",out.length,"(nazionali",Object.keys(dom).length,", solo UEFA",uefa.length,") bytes",txt.length);
