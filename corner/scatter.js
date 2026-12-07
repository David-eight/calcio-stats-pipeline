/* Grafico a dispersione riutilizzabile: vista in pagina + schermo intero con zoom/pan
   (rotella + trascinamento su desktop, pizzico + trascinamento su telefono; Pointer Events, funziona nella WebView Android)
   ed etichette che si diradano/riappaiono in base allo spazio disponibile. */
const SCX={spec:null, view:null, sel:null, ptrs:new Map(), raf:0, labels:true, list:[]};
window.addEventListener("hashchange",()=>{ SCX.list=[]; });
const scMed=a=>{ const s=a.slice().sort((x,y)=>x-y), n=s.length; return n?(n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2):0; };
function scNice(lo,hi,n){ if(!(hi>lo)){lo-=1;hi+=1;} const st0=(hi-lo)/n, mag=Math.pow(10,Math.floor(Math.log10(st0))), r=st0/mag, st=(r<1.5?1:r<3?2:r<7?5:10)*mag; const a=[]; for(let v=Math.ceil(lo/st-1e-9)*st; v<=hi+1e-9; v+=st) a.push(+v.toFixed(10)); return a; }
function scFmt(v){ const a=Math.abs(v); return Number(v).toLocaleString("it-IT",{maximumFractionDigits:a>=100?0:a>=10?1:a>=1?2:3}); }
/* spec = {pts:[{x,y,c,l,tip,h,pri}], xl, yl, r, legend, title} */
function scStep(lo,hi,n){ if(!(hi>lo)){lo-=1;hi+=1;} const st0=(hi-lo)/n, mag=Math.pow(10,Math.floor(Math.log10(st0))), r=st0/mag; return (r<1.5?1:r<3?2:r<7?5:10)*mag; }
function scExtent(spec){
  const xs=spec.pts.map(p=>p.x), ys=spec.pts.map(p=>p.y); const G=spec.ghost?[spec.ghost]:[];
  let a=Math.min(...xs,...G.map(g=>g.x)), b=Math.max(...xs,...G.map(g=>g.x)), c=Math.min(...ys,...G.map(g=>g.y)), d=Math.max(...ys,...G.map(g=>g.y));
  if(!(b>a)){a-=1;b+=1;} if(!(d>c)){c-=1;d+=1;}
  const px=(b-a)*0.04, py=(d-c)*0.05; a-=px; b+=px; c-=py; d+=py;
  const sxs=scStep(a,b,6), sys=scStep(c,d,6);
  const x0=Math.floor(a/sxs)*sxs, x1=Math.ceil(b/sxs)*sxs, y0=Math.floor(c/sys)*sys, y1=Math.ceil(d/sys)*sys;
  return {x0:(Math.min(...xs)>=0&&x0<0)?0:x0, x1, y0:(Math.min(...ys)>=0&&y0<0)?0:y0, y1, mx:spec.med?scMed(xs):xs.reduce((p,q)=>p+q,0)/xs.length, my:spec.med?scMed(ys):ys.reduce((p,q)=>p+q,0)/ys.length};
}
function scShort(n){ const t=(n||"").split(" "); if(t.length<2) return n; const P=["de","da","di","del","della","dos","das","van","von","der","den","le","la","el","al","ter","ten","mac","st."]; let k=t.length-1; while(k>0&&P.includes(t[k-1].toLowerCase())) k--; return t.slice(k).join(" "); }
function scRender(spec, view, W, H, o){
  o=o||{}; const fs=!!o.fs, NAR=W<520;
  const m={l:NAR?44:54,r:NAR?14:24,t:14,b:44};
  const pw=W-m.l-m.r, ph=H-m.t-m.b;
  const sx=v=>m.l+(v-view.x0)/(view.x1-view.x0)*pw, sy=v=>m.t+ph-(v-view.y0)/(view.y1-view.y0)*ph;
  const tx=scNice(view.x0,view.x1,NAR?4:7), ty=scNice(view.y0,view.y1,NAR?5:7);
  let s=`<defs><clipPath id="scclip${fs?"f":""}"><rect x="${m.l}" y="${m.t}" width="${pw}" height="${ph}"/></clipPath></defs>`;
  s+=`<rect x="${m.l}" y="${m.t}" width="${pw}" height="${ph}" fill="transparent" class="scbg"/>`;
  s+=tx.filter(v=>v>=view.x0&&v<=view.x1).map(v=>`<line x1="${sx(v)}" x2="${sx(v)}" y1="${m.t}" y2="${m.t+ph}" stroke="#2f3d52"/><text x="${sx(v)}" y="${m.t+ph+17}" fill="#93a1b5" font-size="12" text-anchor="middle">${scFmt(v)}</text>`).join("");
  s+=ty.filter(v=>v>=view.y0&&v<=view.y1).map(v=>`<line x1="${m.l}" x2="${m.l+pw}" y1="${sy(v)}" y2="${sy(v)}" stroke="#2f3d52"/><text x="${m.l-7}" y="${sy(v)+4}" fill="#93a1b5" font-size="12" text-anchor="end">${scFmt(v)}</text>`).join("");
  const E=spec._ext;
  s+=`<g clip-path="url(#scclip${fs?"f":""})"><line x1="${sx(E.mx)}" x2="${sx(E.mx)}" y1="${m.t}" y2="${m.t+ph}" stroke="#93a1b5" stroke-dasharray="4 4" opacity=".55"/><line x1="${m.l}" x2="${m.l+pw}" y1="${sy(E.my)}" y2="${sy(E.my)}" stroke="#93a1b5" stroke-dasharray="4 4" opacity=".55"/>`;
  if(spec.diag){ const a=Math.max(view.x0,view.y0), b=Math.min(view.x1,view.y1); if(b>a) s+=`<line x1="${sx(a)}" y1="${sy(a)}" x2="${sx(b)}" y2="${sy(b)}" stroke="#f2c46d" stroke-dasharray="6 4" opacity=".6"/>`; }
  s+=`</g><text x="${m.l+pw/2}" y="${H-6}" fill="#c7d1de" font-size="13" text-anchor="middle">${esc(spec.xl)}</text><text transform="translate(13 ${m.t+ph/2}) rotate(-90)" fill="#c7d1de" font-size="13" text-anchor="middle">${esc(spec.yl)}</text>`;
  // punti visibili
  const r=spec.r||5.5, vis=[];
  spec.pts.forEach((p,i)=>{ const x=sx(p.x), y=sy(p.y); if(x<m.l-r||x>m.l+pw+r||y<m.t-r||y>m.t+ph+r) return; vis.push([i,x,y]); });
  let dots="";
  /* valore reale (non proiettato): anello vuoto attenuato + freccia sottile verso il punto proiettato */
  if(spec.ghost){ const g=spec.ghost, H=spec.pts.find(p=>p.hl); const gx=sx(g.x), gy=sy(g.y);
    if(gx>=m.l-r&&gx<=m.l+pw+r&&gy>=m.t-r&&gy<=m.t+ph+r){
      dots+=`<circle cx="${gx.toFixed(1)}" cy="${gy.toFixed(1)}" r="${r+2}" fill="none" stroke="#c7d1de" stroke-width="1.6" stroke-dasharray="3 2" opacity=".7"><title>${esc(g.tip||"")}</title></circle>`;
      if(H){ const hx=sx(H.x), hy=sy(H.y), dx=hx-gx, dy=hy-gy, L=Math.hypot(dx,dy), rr=r+2.5;
        if(L>rr*2+4){ const ux=dx/L, uy=dy/L, x1=gx+ux*(r+3), y1=gy+uy*(r+3), x2=hx-ux*(rr+3), y2=hy-uy*(rr+3), ah=6;
          dots+=`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#ffd88a" stroke-width="1.3" opacity=".85"/><path d="M${x2.toFixed(1)} ${y2.toFixed(1)} L${(x2-ux*ah-uy*ah*.55).toFixed(1)} ${(y2-uy*ah+ux*ah*.55).toFixed(1)} L${(x2-ux*ah+uy*ah*.55).toFixed(1)} ${(y2-uy*ah-ux*ah*.55).toFixed(1)}Z" fill="#ffd88a" opacity=".85"/>`; } } } }
  const ord=vis.slice().sort((a,b)=>(spec.pts[a[0]].hl?1:0)-(spec.pts[b[0]].hl?1:0)); // evidenziato disegnato sopra
  ord.forEach(([i,x,y])=>{ const p=spec.pts[i], on=SCX.sel===i&&fs, hl=!!p.hl, rr=hl?r+2.5:on?r+2.5:r; dots+=`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rr}" fill="${p.c}" fill-opacity="${p.o!=null?p.o:.85}" ${on||hl?'stroke="#fff" stroke-width="2"':""} data-i="${i}" ${fs?"":`data-tip="${esc(p.tip||"")}" data-h="${esc(p.h||"")}" onclick="event.stopPropagation();(window.scTap?scTap(this): (this.dataset.h&&(location.hash=this.dataset.h)))"`}></circle>`; });
  // etichette senza sovrapposizioni: priorità al punto selezionato, poi ai più "estremi"
  let labs="";
  if(o.labels!==false){
    const placed=[], CW=6.1, LH=13, maxN=fs?400:(spec.maxLab||(NAR?10:24));
    const circles=vis.map(([i,x,y])=>[x-r,y-r,x+r,y+r]);
    const order=vis.slice().sort((a,b)=>(b[0]===SCX.sel)-(a[0]===SCX.sel)||(spec.pts[b[0]].pri||0)-(spec.pts[a[0]].pri||0));
    const hit=(b)=>placed.some(q=>!(b[2]<q[0]||b[0]>q[2]||b[3]<q[1]||b[1]>q[3]));
    const hitDot=(b,self)=>circles.some((q,k)=>k!==self&&!(b[2]<q[0]||b[0]>q[2]||b[3]<q[1]||b[1]>q[3]));
    let n=0;
    for(const [i,x,y] of order){
      if(n>=maxN) break;
      const t=spec.pts[i].l; if(!t) continue; const w=t.length*CW+2;
      const cand=[[x+r+3,y-LH/2,"start"],[x-r-3-w,y-LH/2,"end"],[x-w/2,y-r-3-LH,"middle"],[x-w/2,y+r+3,"middle"]];
      const self=vis.findIndex(v=>v[0]===i);
      for(const [bx,by,anc] of cand){
        const b=[bx,by,bx+w,by+LH];
        if(b[0]<m.l||b[2]>m.l+pw||b[1]<m.t||b[3]>m.t+ph) continue;
        if(hit(b)||(fs&&hitDot(b,self))) continue;
        placed.push(b); n++;
        const tx_=anc==="start"?bx:anc==="end"?bx+w:bx+w/2;
        const HL=spec.pts[i].hl; labs+=`<text x="${tx_.toFixed(1)}" y="${(by+LH-3).toFixed(1)}" fill="${HL?"#ffd88a":SCX.sel===i&&fs?"#fff":"#e6ebf2"}" font-size="${HL?12:11}" ${SCX.sel===i&&fs||HL?'font-weight="700"':""} text-anchor="${anc}" pointer-events="none" paint-order="stroke" stroke="#1c2431" stroke-width="3">${esc(t)}</text>`;
        break;
      }
    }
  }
  s+=`<g clip-path="url(#scclip${fs?"f":""})">${dots}${labs}</g>`;
  return {svg:s, m, pw, ph, n:vis.length};
}
/* vista in pagina: ritorna HTML; toccare lo sfondo apre lo schermo intero */
function scInline(spec, labels){
  spec._ext=scExtent(spec); spec._labels=labels!==false; SCX.spec=spec; const ix=SCX.list.push(spec)-1;
  const NAR=window.innerWidth<640, W=spec.w||(NAR?440:900), H=spec.h||(NAR?500:560);
  const r=scRender(spec, spec._ext, W, H, {labels:spec._labels});
  return `<div class="scwrap" onclick="scOpenFromClick(event,${ix})"><button class="scbtn" onclick="event.stopPropagation();scOpen(${ix})" title="Schermo intero">⤢ Schermo intero</button>
  <svg class="sc" viewBox="0 0 ${W} ${H}" width="100%" style="display:block">${r.svg}</svg></div>`;
}
function scOpenFromClick(e,ix){ if(e.target&&e.target.tagName==="circle") return; scOpen(ix); }
function scOpen(ix){
  if(ix!=null&&SCX.list[ix]) SCX.spec=SCX.list[ix]; const spec=SCX.spec; if(!spec) return;
  SCX.view={...spec._ext}; SCX.sel=null; SCX.labels=spec._labels;
  let el=document.getElementById("scfs");
  if(!el){ el=document.createElement("div"); el.id="scfs"; document.body.appendChild(el); }
  el.innerHTML=`<div class="scfs-top"><b>${esc(spec.title||"Grafico")}</b><span class="small muted" id="scfsn"></span><span style="flex:1"></span>
   <button onclick="scZoomBy(1/1.6)" title="Ingrandisci">＋</button><button onclick="scZoomBy(1.6)" title="Riduci">－</button>
   <button onclick="scReset()">Reimposta zoom</button><button onclick="SCX.labels=!SCX.labels;scDraw()" id="scfslab">Nomi</button><button onclick="scClose()" title="Chiudi">✕</button></div>
   <div class="scfs-body"><svg id="scfsvg"></svg></div>
   <div class="scfs-info" id="scfsinfo"><span class="small muted">Rotella o pizzico per lo zoom · trascina per spostarti · tocca un punto per i dettagli · doppio tocco per ingrandire</span></div>
   ${spec.legend?`<div class="legend" style="padding:0 12px 10px">${spec.legend}</div>`:""}`;
  el.style.display="flex"; document.body.style.overflow="hidden";
  try{ history.pushState({scfs:1},""); }catch(e){}
  const sv=document.getElementById("scfsvg");
  sv.addEventListener("pointerdown",scDown); sv.addEventListener("pointermove",scMove); sv.addEventListener("pointerup",scUp); sv.addEventListener("pointercancel",scUp);
  sv.addEventListener("wheel",scWheel,{passive:false}); sv.addEventListener("dblclick",e=>{ const p=scPt(e); scZoomAt(p.x,p.y,1/2); });
  SCX.m=null; scDraw(true);
}
function scClose(fromPop){ const el=document.getElementById("scfs"); if(!el||el.style.display==="none") return; el.style.display="none"; document.body.style.overflow=""; SCX.ptrs.clear(); if(!fromPop){ try{ if(history.state&&history.state.scfs) history.back(); }catch(e){} } }
window.addEventListener("popstate",()=>scClose(true));
window.addEventListener("resize",()=>{ const el=document.getElementById("scfs"); if(el&&el.style.display!=="none") scDraw(); });
document.addEventListener("keydown",e=>{ if(e.key==="Escape") scClose(); });
function scGeom(){ const sv=document.getElementById("scfsvg"); const b=sv.getBoundingClientRect(); return {sv,W:Math.max(200,b.width),H:Math.max(200,b.height),b}; }
function scDraw(now){
  cancelAnimationFrame(SCX.raf);
  const f=()=>{
    const g=scGeom(); if(!g.sv) return; g.sv.setAttribute("viewBox",`0 0 ${g.W} ${g.H}`);
    const r=scRender(SCX.spec, SCX.view, g.W, g.H, {fs:true, labels:SCX.labels}); g.sv.innerHTML=r.svg; SCX.m=r.m; SCX.pw=r.pw; SCX.ph=r.ph;
    const E=SCX.spec._ext, z=(E.x1-E.x0)/(SCX.view.x1-SCX.view.x0);
    const n=document.getElementById("scfsn"); if(n) n.textContent=` · ${r.n} punti visibili · zoom ×${z.toLocaleString("it-IT",{maximumFractionDigits:1})}`;
    const lb=document.getElementById("scfslab"); if(lb) lb.classList.toggle("on",SCX.labels);
  };
  if(now||!SCX.m) f(); else SCX.raf=requestAnimationFrame(f);
}
function scPt(e){ const g=scGeom(); return {x:e.clientX-g.b.left, y:e.clientY-g.b.top}; }
function scToData(px,py){ const v=SCX.view, m=SCX.m; return {x:v.x0+(px-m.l)/SCX.pw*(v.x1-v.x0), y:v.y0+(m.t+SCX.ph-py)/SCX.ph*(v.y1-v.y0)}; }
function scZoomAt(px,py,f){
  if(!SCX.m) return; const v=SCX.view, E=SCX.spec._ext, d=scToData(px,py);
  const spanX=(E.x1-E.x0), spanY=(E.y1-E.y0);
  let nx=(v.x1-v.x0)*f, ny=(v.y1-v.y0)*f;
  nx=Math.min(spanX*1.5,Math.max(spanX/80,nx)); ny=Math.min(spanY*1.5,Math.max(spanY/80,ny));
  const fx=(d.x-v.x0)/(v.x1-v.x0), fy=(d.y-v.y0)/(v.y1-v.y0);
  SCX.view={...v, x0:d.x-fx*nx, x1:d.x+(1-fx)*nx, y0:d.y-fy*ny, y1:d.y+(1-fy)*ny}; scDraw();
}
function scZoomBy(f){ if(!SCX.m) return; scZoomAt(SCX.m.l+SCX.pw/2, SCX.m.t+SCX.ph/2, f); }
function scReset(){ SCX.view={...SCX.spec._ext}; SCX.sel=null; scInfo(); scDraw(); }
function scPan(dx,dy){ if(!SCX.m) return; const v=SCX.view, kx=(v.x1-v.x0)/SCX.pw, ky=(v.y1-v.y0)/SCX.ph; SCX.view={...v, x0:v.x0-dx*kx, x1:v.x1-dx*kx, y0:v.y0+dy*ky, y1:v.y1+dy*ky}; scDraw(); }
function scWheel(e){ e.preventDefault(); const p=scPt(e); scZoomAt(p.x,p.y,Math.exp(e.deltaY*0.0015)); }
function scDown(e){
  const sv=e.currentTarget; try{ sv.setPointerCapture(e.pointerId); }catch(_){}
  const p=scPt(e); SCX.ptrs.set(e.pointerId,{x:p.x,y:p.y,x0:p.x,y0:p.y,t:Date.now(),tg:e.target});
  if(SCX.ptrs.size===2){ const [a,b]=[...SCX.ptrs.values()]; SCX.pinch={d:Math.hypot(a.x-b.x,a.y-b.y)}; }
}
function scMove(e){
  const q=SCX.ptrs.get(e.pointerId); if(!q) return; const p=scPt(e);
  if(SCX.ptrs.size===1){ scPan(p.x-q.x,p.y-q.y); q.x=p.x; q.y=p.y; return; }
  q.x=p.x; q.y=p.y;
  if(SCX.ptrs.size===2&&SCX.pinch){ const [a,b]=[...SCX.ptrs.values()]; const d=Math.hypot(a.x-b.x,a.y-b.y); if(d>10&&SCX.pinch.d>10){ scZoomAt((a.x+b.x)/2,(a.y+b.y)/2,SCX.pinch.d/d); } SCX.pinch.d=d; }
}
function scUp(e){
  const q=SCX.ptrs.get(e.pointerId); SCX.ptrs.delete(e.pointerId); if(SCX.ptrs.size<2) SCX.pinch=null;
  if(!q) return;
  const moved=Math.hypot(q.x-q.x0,q.y-q.y0), dt=Date.now()-q.t;
  if(moved<8&&dt<500){
    // tocco: punto più vicino entro 22 px
    const g=scGeom(), m=SCX.m, v=SCX.view; let best=-1, bd=22*22;
    SCX.spec.pts.forEach((pt,i)=>{ const x=m.l+(pt.x-v.x0)/(v.x1-v.x0)*SCX.pw, y=m.t+SCX.ph-(pt.y-v.y0)/(v.y1-v.y0)*SCX.ph; const d=(x-q.x0)**2+(y-q.y0)**2; if(d<bd){bd=d;best=i;} });
    // doppio tocco su sfondo = zoom
    const now=Date.now();
    if(best<0&&SCX.lastTap&&now-SCX.lastTap.t<320&&Math.hypot(q.x0-SCX.lastTap.x,q.y0-SCX.lastTap.y)<30){ scZoomAt(q.x0,q.y0,1/2); SCX.lastTap=null; return; }
    SCX.lastTap={t:now,x:q.x0,y:q.y0};
    SCX.sel=best>=0?best:null; scInfo(); scDraw();
  }
}
function scInfo(){
  const el=document.getElementById("scfsinfo"); if(!el) return;
  if(SCX.sel==null){ el.innerHTML=`<span class="small muted">Rotella o pizzico per lo zoom · trascina per spostarti · tocca un punto per i dettagli · doppio tocco per ingrandire</span>`; return; }
  const p=SCX.spec.pts[SCX.sel];
  el.innerHTML=`<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${p.c};margin-right:6px"></span><span>${esc(p.tip)}</span>`+(p.h?` <a class="chip" style="margin-left:8px" href="${p.h}" onclick="scClose(true);document.body.style.overflow=''">Apri scheda →</a>`:"");
}
