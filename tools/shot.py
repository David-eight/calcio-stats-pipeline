"""Screenshot a 360px (o W) dell'app: iframe dentro una pagina wrapper, Chrome headless, ritaglio con PIL.
Uso: python3 tools/shot.py NOME '#/hash' 'js da eseguire' [H] [W]
Stampa il titolo del documento (usato per report: errori JS e audit overflow)."""
import sys, os, subprocess, re
from PIL import Image
name, h, js = sys.argv[1], sys.argv[2], sys.argv[3]
H = int(sys.argv[4]) if len(sys.argv) > 4 else 1400; W = int(sys.argv[5]) if len(sys.argv) > 5 else 360
OUT = sys.argv[6] if len(sys.argv) > 6 else "/workspace/football-app/shots/redesign"
WD = "/workspace/football-app/webapp"
html = open(f"{WD}/index.html").read()
AUDIT = r'''
function __audit(){ const bad=[]; document.querySelectorAll("button,a,label,th,select,option,.chip,.seg a,.bn a,h1,h2,h3,span,b,td").forEach(e=>{ const cs=getComputedStyle(e); if(cs.display==="none"||e.offsetParent===null) return;
  if(e.closest(".scroll,.segs,.chips,.mini,#drawer:not(.open)")) return;
  if(e.scrollWidth>e.clientWidth+2 && cs.overflow!=="visible" && cs.textOverflow!=="ellipsis") bad.push(e.tagName+"."+(e.className||"")+":"+(e.textContent||"").trim().slice(0,25));
  const r=e.getBoundingClientRect(); if(r.right>innerWidth+2 && !e.closest(".scroll,.segs,.chips,.mini,.scwrap,svg")) bad.push("OUT "+e.tagName+"."+(e.className||"")+":"+(e.textContent||"").trim().slice(0,25)); });
  return [...new Set(bad)].slice(0,8); }
'''
inj = f'<script>window.onerror=function(m,s,l){{document.title="ERR "+m+" @"+l;}};location.hash="{h}";try{{localStorage.clear()}}catch(e){{}}</script>'
html = html.replace("<head>", "<head>" + inj, 1)
html = html.replace("</body>", f'<script>{AUDIT}setTimeout(()=>{{try{{{js}}}catch(e){{document.title="ERR "+e.message}} setTimeout(()=>{{ if(!document.title.startsWith("ERR")&&!document.title.startsWith("SMOKE")) document.title="OK W="+innerWidth+" sw="+document.documentElement.scrollWidth+" "+JSON.stringify(__audit()); parent.document.title=document.title; }},400);}},1200);</script></body>')
open(f"{WD}/_s_{name}.html", "w").write(html)
wrap = f'<html><body style="margin:0;background:#000"><iframe src="_s_{name}.html" style="border:0;width:{W}px;height:{H}px;display:block"></iframe></body></html>'
open(f"{WD}/_w_{name}.html", "w").write(wrap)
png = f"{OUT}/{name}.png"
subprocess.run(["google-chrome", "--headless=new", "--no-sandbox", "--disable-gpu", "--allow-file-access-from-files", "--hide-scrollbars", f"--window-size={max(500,W+20)},{H}", "--virtual-time-budget=7000", f"--screenshot={png}", f"file://{WD}/_w_{name}.html"], capture_output=True)
dom = subprocess.run(["google-chrome", "--headless=new", "--no-sandbox", "--disable-gpu", "--allow-file-access-from-files", f"--window-size={max(500,W+20)},{H}", "--virtual-time-budget=7000", "--dump-dom", f"file://{WD}/_w_{name}.html"], capture_output=True, text=True).stdout
t = re.search(r"<title>([^<]*)", dom); print(name, t.group(1) if t else "?")
im = Image.open(png); im.crop((0, 0, W, H)).save(png)
os.remove(f"{WD}/_s_{name}.html"); os.remove(f"{WD}/_w_{name}.html")
