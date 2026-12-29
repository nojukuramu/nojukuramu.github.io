/* wardrobe.js — one of everything, held up behind the curtain before anybody needs it.
 *
 * A card makes a shader the first time something is drawn with it, and everything stands still meanwhile: a tenth of a second on a phone, and it fell on the
 * first wolf, the first fireball, the first person in a cloak. What is already standing in a place gfx.warm() finds for itself. This is for what is not there yet:
 * a sample of each sort of figure and each sort of spell, put where the eye is and taken away again after a picture or two. The shaders stay (gfx.js, hold).
 * It is kinds of material that matter and not kinds of creature: one sculpted beast answers for sixty. If a new material turns up in the middle of a fight, add it here;
 * tools/smooth.mjs counts them. */
import * as THREE from "three"; import { on } from "./state.js"; import { scene, renderer } from "./gfx.js"; import { makeFigure, lookFor } from "./people.js"; import { makeBeast } from "./beasts.js"; import { weaponMesh } from "./arms.js"; import { defaultLook } from "./people.js"; import { paperMesh } from "./paper.js"; import * as fx from "./magic/magicfx.js"; import * as particles from "./particles.js"; import { locals, sample } from "./foes.js"; import { shapes } from "./fauna.js"; import { ribbonMat, markFirst } from "./feel.js"; import { compile } from "./magic/compile.js"; import { substance } from "./magic/substance.js"; import { scriptOf } from "./items.js"; import { pageOf } from "./scripts.js";

let hung = false; on("quality", () => { hung = false; }); // other settings, other shaders
const SUIT = { chest: { style: "mail", a: 0x9aa0ac, b: 0x4a6fa8, t: 2 }, head: { style: "robe", a: 0x4a6fa8, b: 0xd8c8a0, t: 0 }, feet: { style: "leather", a: 0x4a3426, b: 0x6a4e36 }, hands: { style: "leather", a: 0x4a3426, b: 0x3a281c }, cloak: { a: 0x4a6fa8, b: 0xd8b45a, t: 1 } };
/** Hang the samples in front of the camera: one of each material, once for each quality, and whoever lives in this realm, once. Returns how to take them down. */
export function hang(camera, realm, each) {
  const away = [], at = new THREE.Vector3(0, -0.8, -4).applyMatrix4(camera.matrixWorld);
  // each by itself in the scene and not in a group: a sculpted beast is drawn from where its own root says it is (swarm.js)
  const put = (make) => { try { const f = make(); if (!f) return; const o = f.root || f; o.position.set(at.x + (away.length % 3 - 1) * 0.4, at.y, at.z + (away.length % 4 - 1.5) * 0.3); scene.add(o); if (each) { o.visible = false; each(o); } away.push(() => { if (f.root && f.dispose) f.dispose(); scene.remove(o); }); } catch (e) { console.warn("[tmb] wardrobe", e && e.message); } };
  if (realm) { for (const k of locals(realm)) put(() => sample(k)); for (const k of shapes()) put(() => { const f = makeBeast(k, {}); return f; }); } if (hung) return () => { for (const f of away) f(); }; hung = !each;
  for (const o of [{}, { plain: true }, { kind: "hollow" }]) put(() => { const f = makeFigure(lookFor(7), SUIT, o); f.grip("R", weaponMesh("bow", 1, { a: 0xb8c2d0, b: 0x4a6fa8, g: 0x5a4030, gem: 0xffd070 })); return f; });
  { const art = [[0, 0xffffff, 0.05, 1, "gAgA"]]; put(() => { const f = makeFigure(defaultLook(), Object.assign({}, SUIT, { chest: Object.assign({ art }, SUIT.chest) })); f.grip("R", weaponMesh("sword", 0, { a: 0x7a7a80, b: 0x6a4a30, g: 0x4a3428, gem: 0x9a70f0, art })); return f; }); } /* somebody painted (coat.js): a friend may walk in like that */
  for (const k of ["wolf", "goblin", "slime", "crow"]) put(() => { const f = makeBeast(k, {}); if (k === "goblin") f.grip("R", weaponMesh("sword", 0, { a: 0x7a7a80, b: 0x6a4a30, g: 0x4a3428, gem: 0x9a70f0 })); return f; }); put(() => paperMesh(scriptOf("fireball")));
  const flat = new THREE.PlaneGeometry(0.4, 0.4); for (const m of [...fx.cloth(), ...particles.materials(), ribbonMat(), new THREE.MeshBasicMaterial({ fog: false }), new THREE.MeshPhongMaterial({ transparent: true, depthWrite: false })]) put(() => { const g = m.vertexColors ? flat.clone().setAttribute("color", new THREE.BufferAttribute(new Float32Array(16).fill(1), 4)) : flat; return new THREE.Mesh(g, m); });
  markFirst(); return () => { for (const f of away) f(); };
}
/** The circle of every script somebody has to hand: drawing one with its glow and sending it to the card was a hitch of its own, on the first cast of each. */
export function ink(items) { for (const i of items) if (i && i.k === "script") try { const p = pageOf(i), c = compile(p); if (c.ok && c.root.mix) renderer.initTexture(fx.circleTex(p, substance(c.root.mix).a)); } catch (e) { /* it will be drawn when it is wanted */ } }
/** While somebody reads the title: the same samples, never shown, their shaders begun one after another. A card that can do it on the side has them ready by the time a journey is chosen;
 *  going() says when to stop, and what is left is done behind the curtain. */
export async function meanwhile(camera, begin, going) { if (hung) return; const l = [], down = hang(camera, null, (o) => l.push(o)); for (const o of l) { if (!going()) break; begin(o); await new Promise((r) => setTimeout(r, 60)); } down(); }
