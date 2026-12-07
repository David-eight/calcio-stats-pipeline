#!/usr/bin/env python3
"""Icona Corner PL: bandierina d'angolo stilizzata, slate #1c2431 + accento #6fb7ff."""
from pathlib import Path
from PIL import Image, ImageDraw
import math

ROOT = Path("/workspace/football-app/corner")
WEB = ROOT / "icons"
ARES = ROOT / "android-res"
BG, ACC, ACC2, POLE, MUT = (0x1C, 0x24, 0x31), (0x6F, 0xB7, 0xFF), (0x8E, 0xC8, 0xFF), (0xE6, 0xEB, 0xF2), (0x35, 0x44, 0x5A)

SVG = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108" fill="none">
  <rect width="108" height="108" fill="#1c2431"/>
  <path d="M24 88h44" stroke="#6fb7ff" stroke-width="2.2" stroke-linecap="round" opacity=".4"/>
  <path d="M24 88V48" stroke="#6fb7ff" stroke-width="2.2" stroke-linecap="round" opacity=".4"/>
  <path d="M24 88A40 40 0 0 1 64 48" stroke="#6fb7ff" stroke-width="2.2" stroke-linecap="round" opacity=".55"/>
  <rect x="39.2" y="22" width="3.6" height="62" rx="1.8" fill="#e6ebf2"/>
  <circle cx="41" cy="21.2" r="2.4" fill="#e6ebf2"/>
  <path d="M43.2 24.5L80 43.5 43.2 58Z" fill="#6fb7ff"/>
  <path d="M43.2 24.5L64 43 43.2 49Z" fill="#8ec8ff"/>
</svg>
'''

SVG_FG = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108" fill="none">
  <path d="M22 90h48" stroke="#6fb7ff" stroke-width="2.4" stroke-linecap="round" opacity=".4"/>
  <path d="M22 90V46" stroke="#6fb7ff" stroke-width="2.4" stroke-linecap="round" opacity=".4"/>
  <path d="M22 90A44 44 0 0 1 66 46" stroke="#6fb7ff" stroke-width="2.4" stroke-linecap="round" opacity=".55"/>
  <rect x="38.4" y="18" width="4.2" height="68" rx="2.1" fill="#e6ebf2"/>
  <circle cx="40.5" cy="17.2" r="2.7" fill="#e6ebf2"/>
  <path d="M43 20.8L84 42.5 43 59.5Z" fill="#6fb7ff"/>
  <path d="M43 20.8L66 41.5 43 48Z" fill="#8ec8ff"/>
</svg>
'''

VECTOR_FG = '''<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp"
    android:viewportWidth="108" android:viewportHeight="108">
  <path android:pathData="M22,90h48" android:strokeColor="#6fb7ff" android:strokeWidth="2.4" android:strokeLineCap="round" android:fillColor="#00000000" android:strokeAlpha="0.4"/>
  <path android:pathData="M22,90V46" android:strokeColor="#6fb7ff" android:strokeWidth="2.4" android:strokeLineCap="round" android:fillColor="#00000000" android:strokeAlpha="0.4"/>
  <path android:pathData="M22,90A44,44 0 0,1 66,46" android:strokeColor="#6fb7ff" android:strokeWidth="2.4" android:strokeLineCap="round" android:fillColor="#00000000" android:strokeAlpha="0.55"/>
  <path android:fillColor="#e6ebf2" android:pathData="M38.4,18h4.2c1.16,0 2.1,0.94 2.1,2.1v63.8c0,1.16 -0.94,2.1 -2.1,2.1h-4.2c-1.16,0 -2.1,-0.94 -2.1,-2.1V20.1c0,-1.16 0.94,-2.1 2.1,-2.1z"/>
  <path android:fillColor="#e6ebf2" android:pathData="M40.5,17.2m-2.7,0a2.7,2.7 0,1 1,5.4 0a2.7,2.7 0,1 1,-5.4 0"/>
  <path android:fillColor="#6fb7ff" android:pathData="M43,20.8L84,42.5 43,59.5Z"/>
  <path android:fillColor="#8ec8ff" android:pathData="M43,20.8L66,41.5 43,48Z"/>
</vector>
'''

VECTOR_FULL = '''<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp"
    android:viewportWidth="108" android:viewportHeight="108">
  <path android:fillColor="#1c2431" android:pathData="M0,0h108v108h-108z"/>
  <path android:pathData="M24,88h44" android:strokeColor="#6fb7ff" android:strokeWidth="2.2" android:strokeLineCap="round" android:fillColor="#00000000" android:strokeAlpha="0.4"/>
  <path android:pathData="M24,88V48" android:strokeColor="#6fb7ff" android:strokeWidth="2.2" android:strokeLineCap="round" android:fillColor="#00000000" android:strokeAlpha="0.4"/>
  <path android:pathData="M24,88A40,40 0 0,1 64,48" android:strokeColor="#6fb7ff" android:strokeWidth="2.2" android:strokeLineCap="round" android:fillColor="#00000000" android:strokeAlpha="0.55"/>
  <path android:fillColor="#e6ebf2" android:pathData="M39.2,22h3.6c1,0 1.8,0.8 1.8,1.8v58.4c0,1 -0.8,1.8 -1.8,1.8h-3.6c-1,0 -1.8,-0.8 -1.8,-1.8V23.8c0,-1 0.8,-1.8 1.8,-1.8z"/>
  <path android:fillColor="#e6ebf2" android:pathData="M41,21.2m-2.4,0a2.4,2.4 0,1 1,4.8 0a2.4,2.4 0,1 1,-4.8 0"/>
  <path android:fillColor="#6fb7ff" android:pathData="M43.2,24.5L80,43.5 43.2,58Z"/>
  <path android:fillColor="#8ec8ff" android:pathData="M43.2,24.5L64,43 43.2,49Z"/>
</vector>
'''


def draw(size, foreground=False, pad=0.0):
    """Render at 4x then downsample for AA."""
    s = size * 4
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0) if foreground else BG + (255,))
    d = ImageDraw.Draw(img)
    def x(v): return v / 108 * s
    def xy(*pts):
        out = []
        for i in range(0, len(pts), 2):
            out.append((x(pts[i]), x(pts[i+1])))
        return out
    # geometry (fg slightly larger, same as SVG_FG)
    if foreground:
        # arc + lines
        # Pillow pieslice/arc: bbox
        bbox = [x(22-44), x(90-44), x(22+44), x(90+44)]
        # quarter arc from (66,46) to (22,90) — start/end in degrees
        # center 22,90; 0° is +x, clockwise in PIL
        # point (66,46) is NE of center
        d.arc(bbox, start=270+8, end=360, fill=ACC+(140,), width=max(2, int(s*2.4/108)))
        d.line([x(22), x(90), x(70), x(90)], fill=ACC+(100,), width=max(2, int(s*2.4/108)))
        d.line([x(22), x(90), x(22), x(46)], fill=ACC+(100,), width=max(2, int(s*2.4/108)))
        # pole
        pw = x(4.2)
        d.rounded_rectangle([x(38.4), x(18), x(38.4)+pw, x(86)], radius=pw/2, fill=POLE+(255,))
        r = x(2.7)
        d.ellipse([x(40.5)-r, x(17.2)-r, x(40.5)+r, x(17.2)+r], fill=POLE+(255,))
        d.polygon(xy(43, 20.8, 84, 42.5, 43, 59.5), fill=ACC+(255,))
        d.polygon(xy(43, 20.8, 66, 41.5, 43, 48), fill=ACC2+(255,))
    else:
        bbox = [x(24-40), x(88-40), x(24+40), x(88+40)]
        d.arc(bbox, start=270, end=360, fill=ACC+(140,), width=max(2, int(s*2.2/108)))
        d.line([x(24), x(88), x(68), x(88)], fill=ACC+(100,), width=max(2, int(s*2.2/108)))
        d.line([x(24), x(88), x(24), x(48)], fill=ACC+(100,), width=max(2, int(s*2.2/108)))
        pw = x(3.6)
        d.rounded_rectangle([x(39.2), x(22), x(39.2)+pw, x(84)], radius=pw/2, fill=POLE+(255,))
        r = x(2.4)
        d.ellipse([x(41)-r, x(21.2)-r, x(41)+r, x(21.2)+r], fill=POLE+(255,))
        d.polygon(xy(43.2, 24.5, 80, 43.5, 43.2, 58), fill=ACC+(255,))
        d.polygon(xy(43.2, 24.5, 64, 43, 43.2, 49), fill=ACC2+(255,))
    return img.resize((size, size), Image.Resampling.LANCZOS)


def save(img, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, "PNG")
    print(path, img.size)


def main():
    WEB.mkdir(parents=True, exist_ok=True)
    (WEB / "favicon.svg").write_text(SVG)
    (WEB / "icon.svg").write_text(SVG)
    # web / pwa
    for n in (16, 32, 48, 180, 192, 512):
        im = draw(n, foreground=False)
        name = {16: "favicon-16.png", 32: "favicon-32.png", 48: "favicon-48.png",
                180: "apple-touch-icon.png", 192: "icon-192.png", 512: "icon-512.png"}[n]
        save(im, WEB / name)
    # maskable: same full-bleed background (already safe)
    for n in (192, 512):
        save(draw(n, False), WEB / f"icon-{n}-maskable.png")
    # screenshot preview 512 already; also a 256 for report
    save(draw(256, False), WEB / "icon-256.png")
    # android mipmaps (launcher + foreground + round same as launcher with bg)
    dens = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
    for name, k in dens.items():
        folder = ARES / f"mipmap-{name}"
        save(draw(int(48 * k), False), folder / "ic_launcher.png")
        save(draw(int(48 * k), False), folder / "ic_launcher_round.png")
        # adaptive foreground is 108dp
        save(draw(int(108 * k), True), folder / "ic_launcher_foreground.png")
    # xml
    (ARES / "mipmap-anydpi-v26").mkdir(parents=True, exist_ok=True)
    for fn in ("ic_launcher.xml", "ic_launcher_round.xml"):
        (ARES / "mipmap-anydpi-v26" / fn).write_text(
            '''<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@drawable/ic_launcher_foreground"/>
</adaptive-icon>
''')
    (ARES / "values").mkdir(parents=True, exist_ok=True)
    (ARES / "values" / "colors.xml").write_text(
        '''<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#1C2431</color>
</resources>
''')
    (ARES / "drawable").mkdir(parents=True, exist_ok=True)
    (ARES / "drawable" / "ic_launcher_foreground.xml").write_text(VECTOR_FG)
    (ARES / "drawable" / "ic_launcher.xml").write_text(VECTOR_FULL)
    print("done")


if __name__ == "__main__":
    main()
