/* ===================== UI condivisa: header compatti, schede segmentate, stemmi, badge voto ===================== */
function initials(n){ const w=String(n||"?").replace(/[^\p{L}\s.-]/gu,"").split(/[\s.-]+/).filter(Boolean); return ((w[0]||"?")[0]+(w.length>1?w[w.length-1][0]:(w[0]||"")[1]||"")).toUpperCase(); }
function lum(hex){ const m=/^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})/i.exec(hex||""); if(!m) return 0.3; const [r,g,b]=[1,2,3].map(i=>parseInt(m[i],16)/255); return 0.2126*r+0.7152*g+0.0722*b; }
function crest(name,col,size,round){ col=col||"#4a5a72"; size=size||40; const fg=lum(col)>0.6?"#16202c":"#fff";
  return `<span class="crest${round?" round":""}" style="width:${size}px;height:${size}px;background:${col};color:${fg};font-size:${Math.round(size*0.38)}px" aria-hidden="true">${esc(initials(name))}</span>`; }
function rtCol(v){ if(v==null) return "#56637a"; return v>=8?"#2f7fd6":v>=7.5?"#1f9d6a":v>=7?"#3fae63":v>=6.5?"#b8a333":v>=6?"#d98b2b":"#d0524f"; }
function rtBadge(v,big){ return v==null?`<span class="rtb nd">–</span>`:`<span class="rtb${big?" big":""}" style="background:${rtCol(v)}">${Number(v).toLocaleString("it-IT",{minimumFractionDigits:1,maximumFractionDigits:1})}</span>`; }
/* header di pagina compatto e appiccicoso */
/* schede segmentate: tutte renderizzate (nascoste), cambio senza ricaricare */
const SEGS={};
function topH(){ const t=document.querySelector("header.top"); return t?t.getBoundingClientRect().height:0; }
/* se un'ancora del menu rapido è in una scheda nascosta, apri prima quella scheda */
/* scheletro di caricamento */
/* barra di navigazione inferiore */
function bnavUpdate(){ const R=document.documentElement.style; R.setProperty("--hh",topH()+"px"); const hs=document.getElementById("hubsec"); R.setProperty("--hs",(hs&&hs.firstElementChild?Math.round(hs.getBoundingClientRect().height):0)+"px");
  const s=SECTION; document.querySelectorAll("#bnav a[data-s]").forEach(a=>a.classList.toggle("on",a.dataset.s===s));
  const ia=document.getElementById("hinfo"); if(ia) ia.classList.toggle("on",/^#\/?info/.test(location.hash));
  const sa=document.getElementById("hset"); if(sa) sa.classList.toggle("on",/^#\/?impostazioni/.test(location.hash));
}
/* ricerca nell'intestazione: l'icona apre il campo a tutta larghezza; Indietro di Android la chiude (pila OV di ds.js) */
function srchShut(){ const t=document.querySelector("header.top"); if(!t) return; t.classList.remove("srch"); const q=document.getElementById("q"), b=document.getElementById("qres"); if(b) b.style.display="none"; if(q){ q.blur(); } }
function srchOpen(){ const t=document.querySelector("header.top"); if(!t||t.classList.contains("srch")) return; t.classList.add("srch"); ovPush("srch",srchShut); const q=document.getElementById("q"); if(q){ q.focus(); if(q.value) q.dispatchEvent(new Event("input")); } }
function srchClose(){ if(ovIs("srch")) ovClose("srch"); else srchShut(); }
/* foglio "Altro" della barra inferiore */

window.addEventListener("resize",()=>document.documentElement.style.setProperty("--hh",topH()+"px"));
