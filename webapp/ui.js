/* ===================== UI condivisa: header compatti, schede segmentate, stemmi, badge voto ===================== */
function initials(n){ const w=String(n||"?").replace(/[^\p{L}\s.-]/gu,"").split(/[\s.-]+/).filter(Boolean); return ((w[0]||"?")[0]+(w.length>1?w[w.length-1][0]:(w[0]||"")[1]||"")).toUpperCase(); }
function lum(hex){ const m=/^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})/i.exec(hex||""); if(!m) return 0.3; const [r,g,b]=[1,2,3].map(i=>parseInt(m[i],16)/255); return 0.2126*r+0.7152*g+0.0722*b; }
function crest(name,col,size,round){ col=col||"#4a5a72"; size=size||40; const fg=lum(col)>0.6?"#16202c":"#fff";
  return `<span class="crest${round?" round":""}" style="width:${size}px;height:${size}px;background:${col};color:${fg};font-size:${Math.round(size*0.38)}px" aria-hidden="true">${esc(initials(name))}</span>`; }
function rtCol(v){ if(v==null) return "#56637a"; return v>=8?"#2f7fd6":v>=7.5?"#1f9d6a":v>=7?"#3fae63":v>=6.5?"#b8a333":v>=6?"#d98b2b":"#d0524f"; }
function rtBadge(v,big){ return v==null?`<span class="rtb nd">–</span>`:`<span class="rtb${big?" big":""}" style="background:${rtCol(v)}">${Number(v).toLocaleString("it-IT",{minimumFractionDigits:1,maximumFractionDigits:1})}</span>`; }
/* header di pagina compatto e appiccicoso */
function pageHead(o){ return `<div class="phd">${o.crest||""}<div class="phd-t"><div class="phd-n" title="${esc(o.title)}">${esc(o.title)}</div>${o.sub?`<div class="phd-s">${o.sub}</div>`:""}</div>${o.act||""}</div>${o.chips?`<div class="kchips">${o.chips}</div>`:""}`; }
/* schede segmentate: tutte renderizzate (nascoste), cambio senza ricaricare */
const SEGS={};
function topH(){ const t=document.querySelector("header.top"); return t?t.getBoundingClientRect().height:0; }
/* se un'ancora del menu rapido è in una scheda nascosta, apri prima quella scheda */
function revealPane(el){ const p=el&&el.closest(".tpane"); if(p&&!p.classList.contains("on")) segGo(p.dataset.key,p.dataset.tab,true); }
/* scheletro di caricamento */
function skeleton(){ return `<div class="skel"><div class="sk sk-h"></div><div class="sk sk-c"></div><div class="sk sk-c"></div><div class="sk sk-c short"></div></div>`; }
/* barra di navigazione inferiore */
function bnavUpdate(){ const R=document.documentElement.style; R.setProperty("--hh",topH()+"px"); const hs=document.getElementById("hubsec"); R.setProperty("--hs",(hs&&hs.firstElementChild?Math.round(hs.getBoundingClientRect().height):0)+"px");
  const s=SECTION; document.querySelectorAll("#bnav a[data-s]").forEach(a=>a.classList.toggle("on",a.dataset.s===s));
  const ia=document.getElementById("hinfo"); if(ia) ia.classList.toggle("on",/^#\/?info/.test(location.hash));
}
/* ricerca nell'intestazione: l'icona apre il campo a tutta larghezza; Indietro di Android la chiude (pila OV di ds.js) */
function srchShut(){ const t=document.querySelector("header.top"); if(!t) return; t.classList.remove("srch"); const q=document.getElementById("q"), b=document.getElementById("qres"); if(b) b.style.display="none"; if(q){ q.blur(); } }
function srchOpen(){ const t=document.querySelector("header.top"); if(!t||t.classList.contains("srch")) return; t.classList.add("srch"); ovPush("srch",srchShut); const q=document.getElementById("q"); if(q){ q.focus(); if(q.value) q.dispatchEvent(new Event("input")); } }
function srchClose(){ if(ovIs("srch")) ovClose("srch"); else srchShut(); }
/* foglio "Altro" della barra inferiore */
function moreSheet(open){ let m=document.getElementById("msheet");
  if(!open){ if(ovIs("more")&&open!==0){ ovClose("more"); return; } ovForget("more"); if(m) m.classList.remove("open"); const k=document.getElementById("mmask"); if(k) k.classList.remove("open"); return; }
  if(!m){ m=document.createElement("div"); m.id="msheet"; m.className="msheet"; m.dataset.ov="more"; document.body.appendChild(m); const k=document.createElement("div"); k.id="mmask"; k.className="dmask"; k.onclick=()=>moreSheet(false); document.body.appendChild(k); }
  const lid=(LEAGUE_OF&&location.hash.match(/^#\/(?:l|r|t|gioc|bet)\/(\d+)/))?+RegExp.$1:D.L[0].id; const L=D.L.find(l=>l.id===lid)?lid:D.L[0].id;
  const it=[["#/best","Cerca migliori","Classifica multi-statistica con pesi"],["#/c","Confronta giocatori",""],["#/tc","Confronta squadre",""],["#/info","Info e fonti",""]];
  m.innerHTML=`<div class="msh-h"><b>Altro</b><button class="burger" onclick="moreSheet(false)" aria-label="Chiudi">&#10005;</button></div>${it.map(([h,t,s])=>`<a href="${h}" onclick="moreSheet(false)"><b>${t}</b>${s?`<small>${s}</small>`:""}</a>`).join("")}`;
  ovPush("more",()=>moreSheet(0));
  requestAnimationFrame(()=>{ m.classList.add("open"); document.getElementById("mmask").classList.add("open"); }); }

window.addEventListener("resize",()=>document.documentElement.style.setProperty("--hh",topH()+"px"));
