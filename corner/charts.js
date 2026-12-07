"use strict";
/* Linee e assi nello stile di scatter.js (stessi colori, griglia, tipografia). */
const LC = {acc:"#6fb7ff", gold:"#f2c46d", grid:"#2f3d52", mut:"#93a1b5", txt:"#c7d1de", good:"#7ed69b", bad:"#f07f7f"};
function lcNice(lo,hi,n){ if(!(hi>lo)){lo-=1;hi+=1;} const st0=(hi-lo)/n, mag=Math.pow(10,Math.floor(Math.log10(st0))), r=st0/mag, st=(r<1.5?1:r<3?2:r<7?5:10)*mag; const a=[]; for(let v=Math.ceil(lo/st-1e-9)*st; v<=hi+1e-9; v+=st) a.push(+v.toFixed(10)); return a; }
function lcFmt(v){ const a=Math.abs(v); return Number(v).toLocaleString("it-IT",{maximumFractionDigits:a>=100?0:a>=10?1:a>=1?2:2}); }
function lineChart(spec){
  /* spec: {series:[{name,c,dash,pts:[{x,y,tip}]}], xl, yl, w, h, xInt} */
  const NAR=window.innerWidth<640, W=spec.w||(NAR?440:620), H=spec.h||(NAR?220:260);
  const series=(spec.series||[]).filter(s=>s.pts&&s.pts.length);
  if(!series.length) return `<div class="small">${esc(spec.empty||"Nessun dato.")}</div>`;
  const xs=series.flatMap(s=>s.pts.map(p=>p.x)), ys=series.flatMap(s=>s.pts.map(p=>p.y));
  let x0=Math.min(...xs), x1=Math.max(...xs), y0=Math.min(0,...ys), y1=Math.max(...ys);
  if(!(x1>x0)){x0-=1;x1+=1;} if(!(y1>y0)){y1=y0+1;}
  const py=(y1-y0)*0.08||0.2; y0=Math.min(0,y0); y1+=py;
  if(spec.y0!=null) y0=spec.y0; if(spec.y1!=null) y1=spec.y1;
  const m={l:NAR?36:48,r:12,t:12,b:36};
  const pw=W-m.l-m.r, ph=H-m.t-m.b;
  const sx=v=>m.l+(v-x0)/(x1-x0)*pw, sy=v=>m.t+ph-(v-y0)/(y1-y0)*ph;
  const tx=spec.xInt?lcNice(x0,x1,NAR?5:8).filter(v=>Number.isInteger(v)):lcNice(x0,x1,NAR?4:7);
  const ty=lcNice(y0,y1,NAR?4:5);
  let s=`<rect x="${m.l}" y="${m.t}" width="${pw}" height="${ph}" fill="transparent"/>`;
  s+=tx.filter(v=>v>=x0&&v<=x1).map(v=>`<line x1="${sx(v)}" x2="${sx(v)}" y1="${m.t}" y2="${m.t+ph}" stroke="${LC.grid}"/><text x="${sx(v)}" y="${m.t+ph+16}" fill="${LC.mut}" font-size="11" text-anchor="middle">${lcFmt(v)}</text>`).join("");
  s+=ty.filter(v=>v>=y0&&v<=y1).map(v=>`<line x1="${m.l}" x2="${m.l+pw}" y1="${sy(v)}" y2="${sy(v)}" stroke="${LC.grid}"/><text x="${m.l-6}" y="${sy(v)+3}" fill="${LC.mut}" font-size="11" text-anchor="end">${lcFmt(v)}</text>`).join("");
  if(y0<0 && y1>0) s+=`<line x1="${m.l}" x2="${m.l+pw}" y1="${sy(0)}" y2="${sy(0)}" stroke="${LC.mut}" opacity=".45"/>`;
  series.forEach(ser=>{
    const pts=ser.pts.filter(p=>p.y!=null&&p.x!=null);
    if(!pts.length) return;
    const d=pts.map((p,i)=>(i?"L":"M")+sx(p.x).toFixed(1)+","+sy(p.y).toFixed(1)).join(" ");
    const dash=ser.dash?` stroke-dasharray="${ser.dash}"`:"";
    s+=`<path d="${d}" fill="none" stroke="${ser.c||LC.acc}" stroke-width="2" ${dash}/>`;
    pts.forEach(p=>{
      s+=`<circle cx="${sx(p.x).toFixed(1)}" cy="${sy(p.y).toFixed(1)}" r="3" fill="${ser.c||LC.acc}"><title>${esc(p.tip|| (lcFmt(p.x)+" · "+lcFmt(p.y)))}</title></circle>`;
    });
  });
  s+=`<text x="${m.l+pw/2}" y="${H-4}" fill="${LC.txt}" font-size="12" text-anchor="middle">${esc(spec.xl||"")}</text>`;
  if(spec.yl) s+=`<text transform="translate(12 ${m.t+ph/2}) rotate(-90)" fill="${LC.txt}" font-size="12" text-anchor="middle">${esc(spec.yl)}</text>`;
  return `<div class="scwrap lcwrap"><svg class="sc" viewBox="0 0 ${W} ${H}" width="100%" style="display:block">${s}</svg></div>`;
}
