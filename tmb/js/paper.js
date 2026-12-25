/* paper.js — a script as something to look at: the sheet in your hand, the picture in the bag, and the ink that is left on it.
 *
 * All of them are the same drawing (sheet()), at whatever size. The ink fades by rank (scripts.js), and not evenly: it goes first
 * where the pen lifted. stage.js photographs steel; there is no need to photograph paper, so bags full of it cost nothing. */
import * as THREE from "three"; import { drawPage } from "./magic/magicfx.js"; import { substance } from "./magic/substance.js"; import { compile } from "./magic/compile.js"; import { CANVAS, pageOf, inkLeft } from "./scripts.js"; import { mulberry, hashStr } from "./util.js";
const css = (c) => "#" + c.toString(16).padStart(6, "0"), INK = "#33231a"; let spare = null;
/** A page's lines on x, W square, as faint as they have become. */
export function inkOn(x, i, W, col, least) {
  const left = Math.max(inkLeft(i), least || 0); if (left > 0.985) return drawPage(x, pageOf(i), W, col || INK); spare = spare || document.createElement("canvas"); spare.width = spare.height = W; const q = spare.getContext("2d"); drawPage(q, pageOf(i), W, col || INK);
  const r = mulberry(hashStr(i.src || "a")); q.globalCompositeOperation = "destination-out"; const n = Math.round((1 - left) * 34); for (let k = 0; k < n; k++) { const a = r() * W, b = r() * W, s = W * (0.05 + r() * 0.17), g = q.createRadialGradient(a, b, 0, a, b, s); g.addColorStop(0, `rgba(0,0,0,${0.55 + 0.4 * r()})`); g.addColorStop(1, "rgba(0,0,0,0)"); q.fillStyle = g; q.fillRect(a - s, b - s, s * 2, s * 2); }
  q.globalCompositeOperation = "source-over"; const was = x.globalAlpha; x.globalAlpha = was * (0.25 + 0.75 * left); x.drawImage(spare, 0, 0); x.globalAlpha = was;
}
/** The whole sheet on a 2D canvas: cloth, deckle, stain and ink. */
export function sheet(c, i) {
  const W = c.width, x = c.getContext("2d"), r = mulberry(hashStr((i.src || i.id || "") + i.k + i.t)), col = CANVAS[i.t].col, m = W * 0.09, e = () => (r() - 0.5) * W * (0.035 - i.t * 0.006); x.clearRect(0, 0, W, W); x.save(); x.beginPath(); const N = 9, P = [];
  for (let k = 0; k < N; k++) P.push([m + (W - 2 * m) * k / N, m + e()]); for (let k = 0; k < N; k++) P.push([W - m + e(), m + (W - 2 * m) * k / N]); for (let k = 0; k < N; k++) P.push([W - m - (W - 2 * m) * k / N, W - m + e()]); for (let k = 0; k < N; k++) P.push([m + e(), W - m - (W - 2 * m) * k / N]); P.forEach((p, k) => (k ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); x.shadowColor = "#000a"; x.shadowBlur = W * 0.04; x.shadowOffsetY = W * 0.02; x.fillStyle = css(col); x.fill(); x.shadowColor = "transparent"; x.clip();
  for (let k = 0; k < 26; k++) { x.strokeStyle = r() < 0.5 ? "#5a3a1a14" : "#ffffff1c"; x.lineWidth = W * 0.008; const v = r() * W; x.beginPath(); if (k % 2) { x.moveTo(0, v); x.lineTo(W, v + e()); } else { x.moveTo(v, 0); x.lineTo(v + e(), W); } x.stroke(); }
  if (i.src) { const old = 1 - inkLeft(i), g = x.createRadialGradient(W / 2, W / 2, W * 0.2, W / 2, W / 2, W * 0.7); g.addColorStop(0, "#7a4a1a00"); g.addColorStop(1, `rgba(96,56,20,${0.12 + old * 0.5})`); x.fillStyle = g; x.fillRect(0, 0, W, W); x.strokeStyle = `rgba(70,40,14,${0.08 + old * 0.18})`; x.lineWidth = W * 0.01; for (const v of [0.37, 0.64]) { x.beginPath(); x.moveTo(0, W * v); x.lineTo(W, W * v); x.stroke(); } }
  if (i.k === "script") { const s = W * 0.8; x.translate((W - s) / 2, (W - s) / 2); if (!i.src || inkLeft(i) > 0.3) inkOn(x, i, Math.round(s)); else { x.globalAlpha = 0.7; inkOn(x, i, Math.round(s), "#6a4a2a"); } } else { x.strokeStyle = "#5a3a1a30"; x.setLineDash([W * 0.03, W * 0.03]); x.lineWidth = W * 0.01; x.beginPath(); x.arc(W / 2, W / 2, W * 0.26, 0, 7); x.stroke(); } x.restore();
}
/** What it is made of, for a glow of the right colour: { a, b } or null. */
export const glowOf = (i) => { if (i.k !== "script") return null; const c = compile(pageOf(i)); return c.ok && !c.root.bare ? substance(c.root.mix) : null; };
const pics = new Map(); export function picture(i, n) { const W = n || 112, key = i.k + (i.src || JSON.stringify((i.page || {}).marks || 0)) + i.t + "x" + W; let u = pics.get(key); if (!u) { const c = document.createElement("canvas"); c.width = c.height = W; sheet(c, i); u = c.toDataURL("image/webp", 0.88); if (pics.size > 160) pics.delete(pics.keys().next().value); pics.set(key, u); } return u; }

/* ---------------- in the hand ---------------- */
let geo = null; const mats = new Map(); function curl() { if (geo) return geo; geo = new THREE.PlaneGeometry(0.27, 0.27, 1, 7); const p = geo.attributes.position; for (let k = 0; k < p.count; k++) { const y = p.getY(k) / 0.135; p.setZ(k, 0.03 * y * y + (y > 0.8 ? 0.02 : 0)); } geo.computeVertexNormals(); return geo; }
/** A sheet held by its lower edge, facing whoever holds it. Shaped like arms.js's meshes, so what draws a hand need not know the difference. */
export function paperMesh(i) {
  const key = i.k + (i.src || JSON.stringify((i.page || {}).marks || 0)) + i.t; let m = mats.get(key); if (!m) { const c = document.createElement("canvas"); c.width = c.height = 256; sheet(c, i); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; m = new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide, alphaTest: 0.5 }); if (mats.size > 24) { const k = mats.keys().next().value, o = mats.get(k); o.map.dispose(); o.dispose(); mats.delete(k); } mats.set(key, m); }
  const s = new THREE.Mesh(curl(), m), o = new THREE.Group(); s.castShadow = true; s.position.set(0, 0.02, -0.15); s.rotation.set(-Math.PI / 2 + 0.25, 0, 0); o.add(s); o.position.set(0, -0.07, 0); o.userData = { tint: { value: new THREE.Vector4(0, 0, 0, 0) }, kind: i.k, t: i.t }; return o;
}
