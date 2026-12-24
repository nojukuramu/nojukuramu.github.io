/* stuff.js — a picture of every material: the very shape that grows in the field (gather.js), stood on a table and photographed.
 *
 * stage.js already knows how to photograph a head and shoulders, so a mushroom is handed to it as a very small person: a root to
 * turn and a bone where the head would be. One a frame, kept for good, and a glyph until then: stage.js's own way with gear. */
import * as THREE from "three"; import * as gfx from "../gfx.js"; import { shapeOf, matFor } from "../gather.js"; import { MATS, RARITY } from "../items.js"; import { portrait } from "./stage.js"; import { icon } from "./icons.js"; import { h } from "../util.js";
const kept = new Map(), queue = []; let busy = false; const LEAN = { fish: 0, moonfish: 0, reed: 0.12, feather: 0, plume: 0, stormplume: 0, antler: 0.1, whitehorn: 0.1, horn: 0, scale: 0.1, fang: 0.1, tusk: 0.1, stinger: 0.12, shard: 0, crownshard: 0.32, shell: 0.9, pearl: 0.35 };
function take(k) {
  const g = shapeOf(k, 0).build(), m = new THREE.Mesh(g, matFor(k)), tilt = new THREE.Group(), turn = new THREE.Group(), root = new THREE.Group(), head = new THREE.Object3D(); g.computeBoundingBox(); const b = g.boundingBox; /* what is under the ground is not in the picture */ if (!/fish/.test(k)) b.min.y = Math.max(b.min.y, -0.02); const mid = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()), big = Math.max(s.y * 1.02, Math.hypot(s.x, s.z) * 0.86, 0.12);
  m.position.copy(mid).negate(); tilt.add(m); tilt.rotation.x = LEAN[k] != null ? LEAN[k] : 0.42; turn.rotation.y = Math.PI; turn.position.y = 2; turn.add(tilt); head.position.y = 2; root.add(turn, head); root.rotation.y = Math.PI; const scale = big / 0.68; head.position.y -= 0.05 * scale;
  const c = h("canvas"); c.width = c.height = 112; const ok = portrait({ fig: { root, bones: [0, 0, 0, 0, head], scale } }, c); g.dispose(); return ok ? c.toDataURL("image/webp", 0.86) : "none";
}
function work() { busy = false; const t0 = performance.now(); while (queue.length && performance.now() - t0 < 7) { const [k, e] = queue.shift(); let u = kept.get(k); if (!u) { if (!e.isConnected) continue; try { u = take(k); } catch (x) { console.warn("[tmb] no picture of " + k, x.message); u = "none"; } kept.set(k, u); } if (u !== "none") { e.innerHTML = `<img alt="" src="${u}">`; e.classList.add("got"); } } if (queue.length) next(); }
function next() { if (!busy) { busy = true; requestAnimationFrame(work); } }
/** The picture of a material, in a span like the ones gear has. */
export function stuff(k) { const u = kept.get(k), ok = u && u !== "none", s = h("span", "pic" + (ok ? " got still" : ""), ok ? `<img alt="" src="${u}">` : icon(MATS[k][4])); if (!u && gfx.renderer) { queue.push([k, s]); next(); } return s; }
export const hueOf = (k) => RARITY[MATS[k][3]][1];
