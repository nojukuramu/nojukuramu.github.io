#!/usr/bin/env python3
"""Bake the mark and the name. Not shipped to players; kept so they can be made again.

    python3 tools/bake-logo.py            (needs fonttools, brotli, and playwright's Chromium for the pictures)

The mark is the story in one shape: a Blade, driven point down through a drawn circle to hold it shut, and the six of them as six
lights on the ring. The ring is inked and not struck: two circles that do not quite share a middle, so that it swells and thins as
a pen does. The name is Grenze Gotisch, turned into outlines so that it is the same wherever it is shown, and the l of Blades is a sword.

  assets/icons/icon.svg         the mark on night, rounded: tabs, launchers
  assets/icons/*.png            the same, drawn at the sizes that are asked for; maskable and apple-touch to the edges
  assets/logo.svg               the name alone, for the title, the loading screen, the trailer and the README"""
import math, os, subprocess, sys, tempfile
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
HERE = os.path.dirname(os.path.abspath(__file__)); ASSETS = os.path.join(HERE, "..", "assets"); n = lambda v: f"{v:.1f}".rstrip("0").rstrip(".")
SIX = ["#ff7a2e", "#3aa8ff", "#6fe3bd", "#ffd65c", "#d9a85e", "#a878ff"]                      # fire, water, air, light, earth, dark: opening.js's

def mirror(half, x=256):
    """A path of (command, points) down one side, and back up the other."""
    out, back, at = f"M{n(half[0][0])} {n(half[0][1])}", [], half[0]
    for seg in half[1:]: out += ("L" if len(seg) == 2 and not isinstance(seg[0], tuple) else "C") + " ".join(f"{n(p[0])} {n(p[1])}" for p in ([seg] if not isinstance(seg[0], tuple) else seg)); back.append((at, seg)); at = seg if not isinstance(seg[0], tuple) else seg[-1]
    f = lambda p: f"{n(2 * x - p[0])} {n(p[1])}"
    if abs(at[0] - x) > .05: out += "L" + f(at)
    for a, seg in reversed(back): out += "L" + f(a) if not isinstance(seg[0], tuple) else "C" + " ".join([f(seg[1]), f(seg[0]), f(a)])
    return out + "Z"

def sword(cx, top, k, uid, long=1.0, fat=1.0):
    """A Blade, point down. top: where its pommel is; k: how large; long, fat: how much longer and broader the steel is than it need be."""
    y = lambda v: v if v <= 200 else 200 + (v - 200) * long
    pts = lambda half: mirror([p if not isinstance(p[0], tuple) else tuple((q[0], y(q[1])) for q in p) for p in [(half[0][0], y(half[0][1]))] + [((q[0], y(q[1])) if not isinstance(q[0], tuple) else q) for q in half[1:]]])
    steel = pts([(256, 188), (233, 188), ((236, 214), (241, 222), (238, 240)), ((234, 262), (232, 300), (234, 352)), ((235, 392), (244, 424), (256, 452))])
    dark = f"M256 188L279 188C276 {n(y(214))} 271 {n(y(222))} 274 {n(y(240))}C278 {n(y(262))} 280 {n(y(300))} 278 {n(y(352))}C277 {n(y(392))} 268 {n(y(424))} 256 {n(y(452))}Z"
    groove = f"M253.6 200L258.4 200L257.4 {n(y(388))}L256 {n(y(404))}L254.6 {n(y(388))}Z"
    guard = mirror([(256, 160), ((244, 160), (236, 164), (228, 163)), ((203, 160), (184, 144), (170, 112)), ((166, 140), (172, 166), (188, 180)), ((178, 179), (170, 176), (162, 170)), ((170, 190), (188, 203), (212, 203)), ((230, 203), (244, 196), (256, 214))])
    wing = mirror([(256, 168), ((244, 170), (236, 174), (226, 173)), ((206, 170), (190, 158), (178, 138)), ((182, 158), (194, 174), (212, 182)), ((228, 188), (244, 184), (256, 196))])
    grip = mirror([(256, 92), (247, 92), ((243, 112), (244, 140), (246, 164)), (256, 164)])
    wraps = "".join(f"M{n(246.2 - .6 * math.sin(i))} {n(104 + i * 12)}L{n(265.8 + .6 * math.sin(i))} {n(98 + i * 12)}" for i in range(6))
    return f"""<g transform="translate({n(cx - 256 * k)} {n(top - 58 * k)}) scale({k:.4g})"><path d="{grip}" fill="#5b2f3c"/><path d="{wraps}" stroke="#a8604a" stroke-width="3.4" stroke-linecap="round" fill="none"/><g transform="translate({n(256 - 256 * fat)}) scale({fat} 1)"><path d="{steel}" fill="url(#{uid}s)"/><path d="{dark}" fill="url(#{uid}d)"/><path d="{groove}" fill="#fff" opacity=".85"/></g><path d="{guard}" fill="url(#{uid}g)"/><path d="{wing}" fill="#fff3c4" opacity=".55"/><circle cx="256" cy="78" r="19" fill="url(#{uid}g)"/><circle cx="256" cy="78" r="12" fill="#ff6a2a"/><circle cx="252.500" cy="74" r="4" fill="#ffe2b8"/><circle cx="256" cy="181" r="9.500" fill="#ff6a2a"/><circle cx="253.500" cy="178" r="3.200" fill="#ffe2b8"/></g>"""

def metals(uid):
    return f"""<linearGradient id="{uid}s" x1="0" x2="1"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#dcebff"/></linearGradient><linearGradient id="{uid}d" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#6f93d8"/><stop offset="1" stop-color="#b7d2ff"/></linearGradient><linearGradient id="{uid}g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ffe9a6"/><stop offset=".55" stop-color="#eeb84e"/><stop offset="1" stop-color="#b9782c"/></linearGradient>"""

def circle(cx, cy, r): return f"M{n(cx - r)} {n(cy)}a{n(r)} {n(r)} 0 1 0 {n(2 * r)} 0a{n(r)} {n(r)} 0 1 0 {n(-2 * r)} 0Z"
def mark():
    cx, cy, R = 256, 262, 176; g = [f'<path d="{circle(cx, cy, R + 8)}{circle(cx + 1.6, cy + 2.4, R - 7)}" fill="url(#ig)" fill-rule="evenodd"/>', f'<circle cx="{cx}" cy="{cy}" r="{R - 26}" fill="none" stroke="#f0c45c" stroke-width="3.500" opacity=".8"/>']
    ticks = "".join(f"M{n(cx + math.sin(a) * (R - 23))} {n(cy - math.cos(a) * (R - 23))}L{n(cx + math.sin(a) * (R - (10 if i % 3 else 7)))} {n(cy - math.cos(a) * (R - (10 if i % 3 else 7)))}" for i in range(48) for a in [i / 48 * math.tau]); g.append(f'<path d="{ticks}" stroke="#f0c45c" stroke-width="3" opacity=".6"/>')
    for i, c in enumerate(SIX): a = math.radians([50, 94, 138, 222, 266, 310][i]); x, y = cx + math.sin(a) * R, cy - math.cos(a) * R; g.append(f'<circle cx="{n(x)}" cy="{n(y)}" r="50" fill="url(#g{i})"/><circle cx="{n(x)}" cy="{n(y)}" r="23" fill="#1a1636"/><circle cx="{n(x)}" cy="{n(y)}" r="17.500" fill="{c}"/><circle cx="{n(x - 5)}" cy="{n(y - 6)}" r="5" fill="#fff" opacity=".85"/>')
    return "".join(g) + sword(256, 22, 1.1, "i", 1.06, 1.42)
def icon(edge=False, k=1.0):
    defs = metals("i") + '<radialGradient id="in" cx=".5" cy=".52" r=".72"><stop offset="0" stop-color="#5a4fb0"/><stop offset=".45" stop-color="#2f2a6b"/><stop offset="1" stop-color="#120f26"/></radialGradient><radialGradient id="ih"><stop offset="0" stop-color="#fff1c4" stop-opacity=".95"/><stop offset=".3" stop-color="#ffb45a" stop-opacity=".5"/><stop offset="1" stop-color="#ff8a3a" stop-opacity="0"/></radialGradient>'
    defs += "".join(f'<radialGradient id="g{i}"><stop offset=".3" stop-color="{c}" stop-opacity=".6"/><stop offset="1" stop-color="{c}" stop-opacity="0"/></radialGradient>' for i, c in enumerate(SIX))
    m = mark(); m = m if k == 1 else f'<g transform="translate({n(256 * (1 - k))} {n(256 * (1 - k))}) scale({k})">{m}</g>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>{defs}</defs><rect width="512" height="512"{"" if edge else " rx=" + chr(34) + "112" + chr(34)} fill="url(#in)"/><ellipse cx="256" cy="286" rx="{n(150 * k)}" ry="{n(190 * k)}" fill="url(#ih)"/>{m}</svg>'

def logo():
    """The, Magic, Blades; and the l is the sword that goes down through all of it."""
    f = TTFont(os.path.join(ASSETS, "fonts", "grenze-600.woff2")); G, C, H = f.getGlyphSet(), f.getBestCmap(), f["hmtx"]
    def word(s, x, y, k):
        d = ""
        for ch in s: p = SVGPathPen(G, ntos=n); G[C[ord(ch)]].draw(TransformPen(p, (k, 0, 0, -k, x, y))); d += p.getCommands(); x += H[C[ord(ch)]][0] * k
        return d, x
    k, y1, y2, x0 = .36, 372, 636, 24; b, x = word("B", x0, y2, k); lx = x + 25; right = lx + 27
    ades, e2 = word("ades", right, y2, k); magic, e1 = word("Magic", right + 2, y1, k); tw = word("The", 0, 0, .152)[1]; the, _ = word("The", x0 + (x - x0 - tw) / 2 - 2, y1 - 22, .152)
    d = metals("l") + '<linearGradient id="lt" x1="0" x2="0" y1="110" y2="640" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fffdf0"/><stop offset=".28" stop-color="#ffeab0"/><stop offset=".5" stop-color="#efb650"/><stop offset=".54" stop-color="#fff3cc"/><stop offset=".78" stop-color="#ffd57c"/><stop offset="1" stop-color="#cf8a32"/></linearGradient>'
    ink = f'<path d="{b}{ades}{magic}{the}" fill="#1a0f1e" stroke="#1a0f1e" stroke-width="13" stroke-linejoin="round" opacity=".6"/>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {n(max(e1, e2) + 14)} 716" role="img" aria-label="The Magic Blades"><defs>{d}</defs>{ink}<path d="{b}{ades}{magic}" fill="url(#lt)"/><path d="{the}" fill="#f0cf86"/>{sword(lx, 6, .92, "l", 2.3, .92)}</svg>'

if __name__ == "__main__":
    out = lambda p, s: open(os.path.join(ASSETS, p), "w").write(s + "\n")
    out("icons/icon.svg", icon()); out("logo.svg", logo())
    jobs = [("icon-192.png", 192, icon()), ("icon-512.png", 512, icon()), ("maskable-512.png", 512, icon(True, .8)), ("apple-touch.png", 180, icon(True, .92))]
    with tempfile.TemporaryDirectory() as t:
        js = "const{chromium}=require('playwright');(async()=>{const b=await chromium.launch(),p=await b.newPage();" + "".join(f"await p.setViewportSize({{width:{s},height:{s}}});await p.setContent({('<style>*{margin:0}svg{display:block;width:100vw;height:100vh}</style>' + v)!r});await p.screenshot({{path:{os.path.abspath(os.path.join(ASSETS, 'icons', f))!r},omitBackground:true}});" for f, s, v in jobs) + "await b.close()})()"
        f = os.path.join(t, "r.js"); open(f, "w").write(js); subprocess.run(["node", f], check=True)
    for f, *_ in jobs: print(f, os.path.getsize(os.path.join(ASSETS, "icons", f)))
    print("logo.svg", os.path.getsize(os.path.join(ASSETS, "logo.svg")))
