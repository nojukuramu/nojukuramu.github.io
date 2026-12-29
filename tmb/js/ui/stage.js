/* stage.js — small pictures of real things: what an item looks like, who is talking, and you, turning on a plinth.
 *
 * The world's own renderer draws them into a target off to one side and the pixels are carried to an ordinary canvas. A
 * second WebGL context would have meant every surface in memory twice, and phones only allow so many. Thumbnails are made
 * one a frame while a page is open and kept, so a bag of forty things opens at once and fills in. */
import { toApp } from "../orient.js"; import * as THREE from "three"; import * as gfx from "../gfx.js"; import { U } from "../paint.js"; import { makeFigure, defaultLook } from "../people.js"; import { weaponMesh } from "../arms.js"; import { pose } from "../pose.js"; import { lookOf, BASE, fam } from "../items.js"; import { keyOf } from "../looks.js"; import { closeUp } from "../lod.js"; import { itemIcon } from "./icons.js"; import { picture } from "../paper.js"; import { h } from "../util.js";
let set = null, cam = null, key = null; const targets = new Map(), box = new THREE.Box3(), V = new THREE.Vector3(), clearWas = new THREE.Color();
function build() {
  set = new THREE.Scene(); cam = new THREE.PerspectiveCamera(30, 1, 0.05, 40); key = new THREE.DirectionalLight(0xfff0d8, 3.3); const rim = new THREE.DirectionalLight(0x9fc0ff, 1.5); rim.position.set(-2, 2.2, 3); set.add(key, key.target, rim, new THREE.HemisphereLight(0xe8e6ff, 0x8a7058, 2.1));
}
/** Draw `root` as seen from `eye` towards `at` (both in the world) onto a 2D canvas. It goes back where it was after. */
function shoot(root, c, eye, at, fov, F, dim) {
  if (!set) build(); const r = gfx.renderer, w = c.width, hh = c.height, id = w + "x" + hh; let t = targets.get(id);
  if (!t) { t = { rt: new THREE.WebGLRenderTarget(w, hh, { samples: 4 }), px: new Uint8Array(w * hh * 4), im: new ImageData(w, hh) }; t.rt.texture.colorSpace = THREE.SRGBColorSpace; t.rt.texture.internalFormat = "RGBA8"; /* or its smoothed copy is another format, and will not resolve */ t.rt.isXRRenderTarget = true; /* the one switch that makes three film-develop a target as it does the screen */ targets.set(id, t); }
  const home = root.parent, vis = root.visible, night = U.night ? U.night.value : 0, dark = U.dark.value, prev = r.getRenderTarget(), al = r.getClearAlpha(), sh = r.shadowMap.enabled, auto = r.shadowMap.autoUpdate; r.getClearColor(clearWas);
  set.add(root); root.visible = true; if (U.night) U.night.value = 0; U.dark.value = 0; cam.fov = fov || 30; cam.aspect = w / hh; cam.position.copy(eye); cam.lookAt(at); cam.updateProjectionMatrix(); key.position.copy(eye).add(V.set(1.6, 2.4, 0)); key.target.position.copy(at); key.target.updateMatrixWorld(); r.shadowMap.autoUpdate = false;
  const lamps = dim ? set.children.filter((o) => o.isLight).map((o) => [o, o.intensity]) : []; for (const [o, v] of lamps) o.intensity = v * 0.07; if (dim && U.night) U.night.value = 1; /* to see what gives light of its own */
  const back = F && F.parts ? closeUp(F) : null; try { r.setRenderTarget(t.rt); r.setClearColor(0, 0); r.clear(); r.render(set, cam); r.readRenderTargetPixels(t.rt, 0, 0, w, hh, t.px); }
  finally { for (const [o, v] of lamps) o.intensity = v; if (back) back(); r.setRenderTarget(prev); r.setClearColor(clearWas, al); r.shadowMap.autoUpdate = auto; r.shadowMap.enabled = sh; if (U.night) U.night.value = night; U.dark.value = dark; root.visible = vis; if (home) home.add(root); else set.remove(root); }
  const row = w * 4; for (let y = 0; y < hh; y++) t.im.data.set(t.px.subarray((hh - 1 - y) * row, (hh - y) * row), y * row); c.getContext("2d").putImageData(t.im, 0, 0);
}
export function dropTargets() { for (const t of targets.values()) t.rt.dispose(); targets.clear(); }

/* ---------------- things ---------------- */
const kept = new Map(), queue = []; let dummy = null, busy = false; const T = 112;
/* Where on a body each piece is: height looked at, how much of it, and from where. */
const LOOK = { head: [1.6, 0.62, 0.5], chest: [1.16, 0.95, 0.45], hands: [0.88, 0.5, 0.9], feet: [0.24, 0.72, 0.7], cloak: [0.95, 1.75, 2.75], mantle: [1.32, 0.72, -0.5], sash: [0.88, 0.8, 0.6] };
function take(item) {
  const c = h("canvas"); c.width = c.height = T; const l = lookOf(item), slot = BASE[item.k].slot;
  const F_ = fam(item.k); if (["weapon", "second", "ring", "charm"].includes(slot)) {
    // stand it on its longest side, broad face to the eye, and lean it across the square
    const m = weaponMesh(item.k, l.t, l), g = new THREE.Group(), hold = new THREE.Group(); hold.add(m); g.add(hold); m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); box.setFromObject(m); const s = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3()), ax = [["x", s.x], ["y", s.y], ["z", s.z]].sort((a, b) => b[1] - a[1]), e = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) }; const Y = e[ax[0][0]].clone().multiplyScalar(mid[ax[0][0]] < 0 ? -1 : 1), X = e[ax[1][0]].clone(), Z = new THREE.Vector3().crossVectors(X, Y);
    if (F_ === "shield") { if (Z.dot(new THREE.Vector3(-1, 0, 0)) < 0) { X.negate(); Z.negate(); } } hold.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z).transpose()); m.position.copy(mid).negate(); const L = ax[0][1], tall = F_ !== "shield" && slot !== "ring" && slot !== "charm"; g.rotation.set(0.12, tall ? 0.35 : 0.5, tall ? -0.72 : 0);
    if (F_ === "daggers") { const n = m.clone(); n.position.x += 0; const q = new THREE.Group(); q.quaternion.copy(hold.quaternion); q.add(n); const G = new THREE.Group(); G.add(g); g.position.x = 0.03; const o = new THREE.Group(); o.add(q); o.rotation.set(0.12, -0.35, 0.72); o.position.set(-0.03, 0, -0.05); G.add(o); G.updateMatrixWorld(true); shoot(G, c, V.set(0, 0, L * 2.05).clone(), new THREE.Vector3(), 28); }
    else { const k = F_ === "spear" || F_ === "staff" ? 0.62 : 1, at = new THREE.Vector3(); if (k < 1) at.set(L * 0.24, L * 0.21, 0); shoot(g, c, at.clone().add(new THREE.Vector3(0, 0, L * (tall ? 1.72 : 2.3) * k)), at, 28); }
    m.traverse((o) => { if (o.material) o.material.dispose(); });
  } else {
    const gear = { [slot]: l }; if (!dummy) { dummy = makeFigure(Object.assign(defaultLook(), { hair: 7 }), gear); } else dummy.dress(gear); dummy.anim = null; pose(dummy, { speed: 0, ground: true, wind: 0 }, 0.4); dummy.root.rotation.y = 0; dummy.root.updateMatrixWorld(true);
    const [y, w, a] = LOOK[slot], at = new THREE.Vector3(0, y, 0), d = w * 1.95; if (slot === "hands") { dummy.bones[10].getWorldPosition(at); at.lerp(dummy.bones[9].getWorldPosition(new THREE.Vector3()), 0.35); } const x = at.x, z = at.z; shoot(dummy.root, c, new THREE.Vector3(x + Math.sin(a) * d, at.y + d * 0.12, z - Math.cos(a) * d), at, 30, dummy);
  }
  return c.toDataURL("image/webp", 0.86);
}
const idOf = (i) => i.k + JSON.stringify(lookOf(i));
function work() { busy = false; const t0 = performance.now(); while (queue.length && performance.now() - t0 < 7) { const [id, item, im] = queue.shift(); if (!im.isConnected) continue; let u = kept.get(id); if (!u) { try { u = take(item); } catch (e) { console.warn("[tmb] no picture of " + item.k, e.message); u = "none"; } if (kept.size > 260) kept.delete(kept.keys().next().value); kept.set(id, u); } const fill = (e) => { if (u !== "none") { e.innerHTML = `<img alt="" src="${u}">`; e.classList.add("got"); } }; fill(im); for (let i = queue.length; i--;) if (queue[i][0] === id) fill(queue.splice(i, 1)[0][2]); } if (queue.length) next(); }
function next() { if (!busy) { busy = true; requestAnimationFrame(work); } }
/** The picture of an item: its glyph now, its portrait as soon as there is one. */
export function thumb(item) { if (item.k === "script" || item.k === "canvas") return h("span", "pic got still paper", `<img alt="" src="${picture(item)}">`); const id = idOf(item), u = kept.get(id), s = h("span", "pic" + (u && u !== "none" ? " got still" : ""), u && u !== "none" ? `<img alt="" src="${u}">` : itemIcon(item.k)); if (!u && gfx.renderer) { queue.push([id, item, s]); next(); } return s; }

/** Anything at all, as it stands, from `a` round to its left and `wide` metres of it: for the tools. */
export function still(root, c, a, wide, F, y) { const p = root.position, d = wide * 1.95, t = root.rotation.y + a; shoot(root, c, new THREE.Vector3(p.x - Math.sin(t) * d, p.y + (y || 0) + d * 0.06, p.z - Math.cos(t) * d), new THREE.Vector3(p.x, p.y + (y || 0), p.z), 30, F); }

/* ---------------- people ---------------- */
/** Head and shoulders of somebody standing in the world. False if there is nobody to draw. */
export function portrait(who, c) { const f = who && who.fig; if (!f || !f.root || !f.bones || !gfx.renderer) return false; const p = f.root.position, a = f.root.rotation.y, k = f.scale || 1, s = 0.42, H = 1.56 * k; try { f.root.updateMatrixWorld(true); const hd = new THREE.Vector3(); f.bones[4].getWorldPosition(hd); if (Math.abs(hd.y - p.y) < 0.3) hd.set(p.x, p.y + H, p.z); hd.y += 0.05 * k; const d = 1.75 * k; shoot(f.root, c, new THREE.Vector3(hd.x - Math.sin(a + s) * d, hd.y + 0.06, hd.z - Math.cos(a + s) * d), hd, 24, f.parts ? f : null); return true; } catch (e) { console.warn("[tmb] no portrait", e.message); return false; } }
/* How near: the height looked at and how much of a body is in the glass, for somebody a metre and three quarters tall; and which bone it keeps to, since a head will not hold still. */
export const NEAR = { whole: null, head: [1.56, 0.62, 4], torso: [1.14, 0.98, 3], feet: [0.27, 0.74, 0], eyes: [1.56, 0.36, 4] };
/** You, on a plinth. Drag to turn, tap or roll the wheel to come nearer. o: { look, dress(F), hold(), tall, act(t) } — `tall` metres of view, or none to fit whoever it is; `act` gives what they are doing, for pose(). Left alone, they turn a little this way and that and never show you their back. */
export function doll(c, o) {
  let F = null, cx = 0, yaw = 0.35, base = 0, turned = 0, raf = 0, last = 0, drag = null, dead = false, stale = true, near = NEAR[o.near] ? o.near : "whole", cy = 0, ct = 0, moved = 0; const hd = new THREE.Vector3(), at = new THREE.Vector3(), eye = new THREE.Vector3(), gap = gfx.Q.scale < 0.7 ? 80 : 38, sig = () => { const l = o.look; return [l.sex, l.body, l.build, l.skin, l.hair, l.hairCol, l.eye, l.tall < 0.88 ? l.tall : l.tall > 1.06 ? l.tall : 1, keyOf(l)].join(); }; let was = "";
  const loop = (t) => {
    if (dead) return; raf = requestAnimationFrame(loop); if (t - last < gap || !c.isConnected) return; const dt = Math.min(0.1, (t - last) / 1000); last = t; if (drag == null) { turned += dt; yaw = near === "eyes" ? base * 0.3 + Math.sin(turned * 0.5) * 0.18 : base + Math.sin(turned * 0.5) * (near === "head" ? 0.4 : 0.5); /* nobody can judge an eye going past */ }
    try {
      if (!F || was !== sig()) { const an = F && F.anim; if (F) F.dispose(); was = sig(); F = makeFigure(Object.assign({}, o.look), {}); F.anim = an || undefined; stale = true; } if (stale) { stale = false; o.dress(F); } for (const q of [F.hold.R, F.hold.L]) if (q) q.visible = near === "whole"; F.scale = o.look.tall || 1; F.root.scale.setScalar(F.scale);
      pose(F, Object.assign({ speed: 0, ground: true, hold: near === "whole" ? o.hold() : null /* or the sword is all there is to see */, happy: true, wind: 0.4 }, o.act && o.act(t / 1000, F)), dt); F.root.rotation.y = yaw + Math.PI; F.root.updateMatrixWorld(true); const full = o.tall || 2.08 * F.scale, Nr = NEAR[near], k = F.scale; let Y = full * 0.46, T = full, X = 0; if (Nr) { T = Nr[1] * k; Y = Nr[0] * k; if (Nr[2] && F.bones[Nr[2]]) { F.bones[Nr[2]].getWorldPosition(hd); /* and a little to one side, out from under the buttons */ X = T * 0.05; Y = Y * 0.3 + (hd.y + (Nr[2] === 4 ? 0.09 : -0.08) * k) * 0.7; X += hd.x; } }
      /* it glides there, and by halves of what is left and not of metres, or the last of it would crawl */ const g = ct ? 1 - Math.exp(-dt * 7) : 1; cy += (Y - cy) * g; ct = ct ? ct * Math.pow(T / ct, g) : T; cx += (X - cx) * g; at.set(cx, cy, 0); eye.set(cx, cy, ct / 0.4987); shoot(F.root, c, eye, at, 28, F, api.dark);
    } catch (e) { console.warn("[tmb] doll", e.message); api.stop(); }
  };
  c.onpointerdown = (e) => { moved = 0; drag = toApp(e.clientX, e.clientY).x; c.setPointerCapture(e.pointerId); }; c.onpointermove = (e) => { if (drag == null) return; const x = toApp(e.clientX, e.clientY).x; yaw += (x - drag) * (near === "whole" ? 0.012 : 0.008); moved += Math.abs(x - drag); drag = x; }; c.onpointerup = c.onpointercancel = () => { if (drag == null) return; drag = null; base = yaw; turned = 0; if (moved < 5 && o.onNear) api.near(ALL[(ALL.indexOf(near) + 1) % ALL.length], true); };
  if (o.onNear) c.onwheel = (e) => { e.preventDefault(); const t = performance.now(); if (t - wheel < 260 || !e.deltaY) return; wheel = t; api.near(e.deltaY > 0 ? "whole" : near === "whole" ? "torso" : "head", true); }; let wheel = 0;
  const ALL = Object.keys(NEAR).filter((k) => k !== "eyes"), api = { canvas: c, near(k, tell) { near = k; if (tell) o.onNear(k); }, dress() { stale = true; }, turn(a) { base = a; turned = 0; }, dark: false, stop() { if (dead) return; dead = true; cancelAnimationFrame(raf); if (F) F.dispose(); } }; raf = requestAnimationFrame(loop); return api;
}
