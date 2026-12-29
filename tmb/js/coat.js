/* coat.js — what has been painted by hand on a thing (dyes.js), put on the thing.
 *
 * Clothes here are cut from code and have no flat pattern to paint on. So each piece is looked at squarely from the front and from
 * the back, as you would hold up a shirt, and every corner is told where it lies in that picture (`pnt`: across, down, whose, and
 * which way it faces). The page you draw on (ui/dye.js) is that same picture, so what is under the brush is what gets the paint.
 * Gloves and boots are one picture for the pair. A weapon is laid on its broad side.
 *
 * One sheet for a figure, a row for each painted piece: front, back, and the same two again for how lit. Nothing is made, and no
 * corner is told anything, for somebody with nothing painted on them. */
import * as THREE from "three"; import { Q } from "./gfx.js"; import { unpack, GLOW } from "./dyes.js";

export const ROWS = ["chest", "head", "hands", "feet", "cloak", "mantle", "sash"], PAIR = { hands: 1, feet: 1 };
const small = () => Q.tex && Q.tex <= 256; // whoever has asked for small pictures gets small pictures
const css = (c) => "#" + (c & 0xffffff).toString(16).padStart(6, "0");
/** Strokes of one side on a canvas: the square is `w` across with its middle at (x, y). glow: draw how lit it is and not what colour. */
export function strokes(c, art, side, x, y, w, glow) {
  c.save(); c.translate(x, y); c.scale(w / 2, w / 2); c.lineCap = c.lineJoin = "round";
  for (const s of art) { if (s[0] !== side) continue; const p = unpack(s[4]); if (!p.length) continue; c.globalCompositeOperation = s[1] < 0 || glow && !s[3] ? "destination-out" : "source-over"; c.strokeStyle = s[1] < 0 || glow ? "#fff" : css(s[1]); c.lineWidth = s[2]; c.beginPath(); c.moveTo(...p[0]); if (p.length < 2) c.lineTo(p[0][0] + 1e-4, p[0][1]); for (let i = 1; i < p.length; i++) { const q = p[i], n = p[i + 1]; if (n) c.quadraticCurveTo(q[0], q[1], (q[0] + n[0]) / 2, (q[1] + n[1]) / 2); else c.lineTo(...q); } c.stroke(); }
  c.restore();
}

/* ---------------- sheets ---------------- */
const sheets = new Map(); // the same painting is the same sheet, however often its owner is dressed
function sheet(key, w, h, draw) {
  let t = sheets.get(key); if (t) { sheets.delete(key); sheets.set(key, t); return t; } const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")); t = new THREE.CanvasTexture(c); t.flipY = false; t.premultiplyAlpha = true; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; sheets.set(key, t);
  if (sheets.size > 14) { const k = sheets.keys().next().value; sheets.get(k).dispose(); sheets.delete(k); } return t; // one still worn is simply sent to the card again
}
const cell = (c, x, y, w, h, f) => { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); f(); c.restore(); };
let blank = null; const none = () => (blank = blank || sheet("", 4, 4, () => {}));
/** What a painted material is told: the sheet, and [is there one, a cell's width, its height, 0 a figure's | 1 a weapon's]. lit: how lit each dye of a sculpt is, and whether it covers leather too. */
export const uniforms = () => ({ uArt: { value: none() }, uArtK: { value: new THREE.Vector4() }, uLit: { value: Array.from({ length: 12 }, () => new THREE.Vector2()) } });
/** Which rows a figure in this gear needs, or null. Sets its uniforms. */
export function rowsOf(gear, u) {
  const l = ROWS.filter((s) => gear[s] && gear[s].art); if (!l.length) { u.uArtK.value.x = 0; u.uArt.value = none(); return null; } const T = small() ? 256 : 384;
  u.uArt.value = sheet(JSON.stringify(l.map((s) => gear[s].art)), T * 4, T * l.length, (c) => l.forEach((s, r) => { for (let k = 0; k < 4; k++) cell(c, k * T, r * T, T, T, () => strokes(c, gear[s].art, k & 1, (k + 0.5) * T, (r + 0.5) * T, T, k > 1)); })); u.uArtK.value.set(1, 0.25, 1 / l.length, 0); return Object.fromEntries(l.map((s, i) => [ROWS.indexOf(s) + 1, i + 1]));
}

/* ---------------- which corner is where ---------------- */
/**
 * bits: [{ g: geometry, p, n: where its corners are when it is held up, of(i): which piece (1.. of ROWS, 0 nobody's) }]. rows: rowsOf.
 * Gives each its `pnt`, and gives back what the page needs to draw the thing: { bits, box }.
 */
export function lie(bits, rows) {
  const box = {}; for (const b of bits) for (let i = 0, n = b.p.length / 3; i < n; i++) { const s = b.of(i); if (!rows[s]) continue; const q = box[s] || (box[s] = [9, 9, -9, -9, 9, -9]), x = PAIR[ROWS[s - 1]] ? Math.abs(b.p[i * 3]) : b.p[i * 3], y = b.p[i * 3 + 1]; q[0] = Math.min(q[0], x); q[1] = Math.min(q[1], y); q[2] = Math.max(q[2], x); q[3] = Math.max(q[3], y); q[4] = Math.min(q[4], b.p[i * 3 + 2]); q[5] = Math.max(q[5], b.p[i * 3 + 2]); }
  for (const s in box) { const q = box[s]; box[s] = [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2, Math.max(q[2] - q[0], q[3] - q[1]) * 1.06, (q[4] + q[5]) / 2, q[5] - q[4] || 1]; }
  for (const b of bits) { const n = b.p.length / 3, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const s = b.of(i), q = box[s]; if (!rows[s] || !q) continue; const x = PAIR[ROWS[s - 1]] ? Math.abs(b.p[i * 3]) : b.p[i * 3]; a[i * 4] = 0.5 - (x - q[0]) / q[2]; a[i * 4 + 1] = 0.5 - (b.p[i * 3 + 1] - q[1]) / q[2]; a[i * 4 + 2] = rows[s]; a[i * 4 + 3] = b.n[i * 3 + 2] + 0.4 * (b.p[i * 3 + 2] - q[3]) / q[4]; /* what faces up, a brim or a shoulder, belongs to the side it is on */ } b.g.setAttribute("pnt", new THREE.BufferAttribute(a, 4)); b.depth = (i) => b.p[i * 3 + 2]; }
  return bits;
}
/** A weapon laid on its broad side, its longest way across the page; a shield stands up on it. Kept on the shape, which everybody who has one shares. */
export function lieFlat(g, stand) {
  const u = g.userData; if (u.flat) return u.flat; g.computeBoundingBox(); const b = g.boundingBox, S = b.getSize(new THREE.Vector3()).toArray(), M = b.getCenter(new THREE.Vector3()).toArray(), [l, m, t] = [0, 1, 2].sort((p, q) => S[q] - S[p]), up = stand ? l : m, across = stand ? m : l, e = (k) => new THREE.Vector3().setComponent(k, 1), right = Math.sign(e(t).cross(e(up)).getComponent(across)), asp = stand ? 1 : Math.max(0.06, Math.min(1, S[m] / S[l] * 1.04)), w = S[l] * 1.03, P = g.attributes.position.array, N = g.attributes.normal.array, n = P.length / 3, a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { a[i * 4] = 0.5 + right * (P[i * 3 + across] - M[across]) / w; a[i * 4 + 1] = 0.5 - (P[i * 3 + up] - M[up]) / w / asp; a[i * 4 + 2] = 1; a[i * 4 + 3] = N[i * 3 + t]; } g.setAttribute("pnt", new THREE.BufferAttribute(a, 4)); return (u.flat = { asp, depth: (i) => P[i * 3 + t] });
}
/** The sheet of a painted weapon, on its uniforms. */
export function flatSheet(art, asp, u) { const w = asp > 0.5 ? (small() ? 256 : 384) : small() ? 640 : 1024, h = Math.max(24, Math.round(w * asp)); u.uArt.value = sheet(asp.toFixed(3) + JSON.stringify(art), w, h * 4, (c) => { for (let k = 0; k < 4; k++) cell(c, 0, k * h, w, h, () => strokes(c, art, k & 1, w / 2, (k + 0.5) * h, w, k > 1)); }); u.uArtK.value.set(1, 1, 0.25, 1); }

/* ---------------- the paint itself ---------------- */
/** A material of paint.js or body.js that can be painted on. sculpt: it has dyes (body.js), and a cloth of its own under them that goes on showing. */
export function coated(m, u, sculpt) {
  const was = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => {
    was(sh, r); Object.assign(sh.uniforms, { uArt: u.uArt, uArtK: u.uArtK }, sculpt ? { uLit: u.uLit } : null); sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 pnt; varying vec4 vPnt;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvPnt = pnt;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform highp sampler2D uArt; uniform vec4 uArtK; varying vec4 vPnt;" + (sculpt ? " uniform vec2 uLit[12];" : "")).replace("#include <color_fragment>", `#include <color_fragment>
      float artA = 0.0, artG = 0.0, own = 0.0, weave = 1.0; ${sculpt ? "{ int di = int(vDye + 0.5); own = uLit[di].x; float l = dot(sampledDiffuseColor.rgb, vec3(0.3, 0.59, 0.11)); weave = 0.18 + 0.95 * l; if (uLit[di].y > 0.5 && (di == 9 || di == 10)) diffuseColor.rgb = uDye[di] * (0.12 + 1.25 * l); }" : ""}
      { vec2 dx = dFdx(vPnt.xy), dy = dFdy(vPnt.xy); if (uArtK.x > 0.5 && vPnt.z > 0.5) { float back = step(0.0, vPnt.w), row = floor(vPnt.z + 0.5) - 1.0; vec2 q = clamp(vPnt.xy, 0.004, 0.996); q.x = mix(q.x, 1.0 - q.x, back); vec2 c0 = uArtK.w < 0.5 ? vec2(back, row) : vec2(0.0, back), c1 = uArtK.w < 0.5 ? vec2(2.0, 0.0) : vec2(0.0, 2.0);
        dx *= uArtK.yz; dy *= uArtK.yz; vec4 P = textureGrad(uArt, (c0 + q) * uArtK.yz, dx, dy); artA = P.a; if (artA > 0.004) { artG = textureGrad(uArt, (c0 + c1 + q) * uArtK.yz, dx, dy).a / artA * ${GLOW.toFixed(2)}; vec3 c = min(P.rgb / artA, 1.0); diffuseColor.rgb = mix(diffuseColor.rgb, c * (c * (c * 0.305306 + 0.682171) + 0.0125229) * weave, artA); } } }`)
      .replace("outgoingLight += diffuseColor.rgb * gl * 2.2;", "gl = mix(max(gl, own), artG, artA); outgoingLight += diffuseColor.rgb * gl * 2.2;");
  };
  m.customProgramCacheKey = () => key() + "_coat"; return m;
}

/* ---------------- the page to draw on ---------------- */
/** A picture of one side of a thing as it lies, in its own colours and grey where it has none: what is painted on. bits: [{ g, depth(i), row, tint(i) }]. asp: how tall the page is for its width. */
export function pattern(bits, side, w, asp) {
  const c = document.createElement("canvas"); c.width = w; c.height = Math.round(w * asp); const x = c.getContext("2d"), l = [], C = new THREE.Color();
  for (const b of bits) { const A = b.g.attributes, P = A.pnt.array, I = b.g.index.array, V = A.color.array, n = b.g.userData.full || b.g.index.count; for (let k = 0; k < n; k += 3) { const t = [I[k], I[k + 1], I[k + 2]]; if (t.some((i) => Math.round(P[i * 4 + 2]) !== b.row)) continue; const f = (P[t[0] * 4 + 3] + P[t[1] * 4 + 3] + P[t[2] * 4 + 3]) / 3; if (f >= 0 !== !!side) continue; l.push([(b.depth(t[0]) + b.depth(t[1]) + b.depth(t[2])) * (side ? 1 : -1), t, P, b.tint ? b.tint(t[0]) : [V[t[0] * 3], V[t[0] * 3 + 1], V[t[0] * 3 + 2]], Math.abs(f)]); } }
  l.sort((p, q) => p[0] - q[0]); x.lineWidth = Math.max(1, w / 700); for (const [, t, P, v, f] of l) { const k = 0.5 + 0.55 * Math.min(1, f * 1.15); x.fillStyle = x.strokeStyle = "#" + C.setRGB(Math.min(1, v[0] * k), Math.min(1, v[1] * k), Math.min(1, v[2] * k)).getHexString(); x.beginPath(); t.forEach((i, j) => { const u = P[i * 4], X = (side ? 1 - u : u) * w, Y = P[i * 4 + 1] * c.height; if (j) x.lineTo(X, Y); else x.moveTo(X, Y); }); x.closePath(); x.fill(); x.stroke(); } return c;
}
