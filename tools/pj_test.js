Promise.all([loadPack(57),loadPack(86)]).then(()=>{ const top=(lid,g)=>{ const L=LBY[lid]; let b=null; L.t.forEach(t=>t.p.forEach(id=>{ const p=D.P[id]; if(p&&p.v&&p.g===g&&(!b||(sv(p,"npxg90")||0)*Math.min(1,(sv(p,"min")||0)/900)>(sv(D.P[b],"npxg90")||0)*Math.min(1,(sv(D.P[b],"min")||0)/900))) b=id; })); return b; };
 const ex=[[top(57,"A"),55],[top(86,"A"),55],["660301",47],[top(55,"C"),47]];
 const ks=["npxg90","g90","sh90","sotp","dr90","kp90","pas90","pasp","tkint90","rt","war90","xgsh"]; window.__san=ex.map(([id])=>{const p=D.P[id],l=LEAGUE_OF[p.t].id,W=pjWar(p,l,l);return [sv(p,"war90"),W&&Math.round(W.war90*1000)/1000];}); window.__b=pjBeta();
 const out=ex.map(([id,to])=>{ const p=D.P[id]; return {id,n:p.n,from:LEAGUE_OF[p.t].n,to:lgName(to),min:sv(p,"min"),s:ks.map(k=>[k,sv(p,k),pjVal(p,k,to),window.pPct?pPct(p,k)[0]:null,pjPct(p,k,to)])}; });
 document.title="SMOKE "+JSON.stringify({out,san:window.__san,b:window.__b}); });
