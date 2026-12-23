/* armory.js — a picture of every weapon, taken once from the real models.
 *
 * The loadout, the buy menu, the HUD and the kill feed all show the thing
 * itself instead of its name. Bloomworks does the same for its buildings
 * (render.js spriteURL); this one is upgraded to use the game's own
 * renderer rather than a second WebGL context, which phones run short of,
 * and to take them a few a frame behind the loading screen.
 *
 * Side on, muzzle to the right, on nothing. `flat` in the markup makes a
 * plain silhouette of one with a CSS filter. */

import * as THREE from "three";
import { SLOT_IDS, MELEE_IDS, UTIL_IDS } from "./weapons.js";
import { gunCopy } from "./models.js";
import { utilModel } from "./worldfx.js";
import { begin } from "./progress.js";
import { emit } from "./state.js";
import { escHtml } from "./util.js";

const W = 384, H = 128;
const urls = {}, todo = [];
let gl = null, scene = null, cam = null, target = null, px = null, canvas = null;

export function initArmory(renderer, environment) {
  if (gl) return;
  gl = renderer;
  scene = new THREE.Scene();
  scene.environment = environment;
  const key = new THREE.DirectionalLight(0xfff0d8, 7), rim = new THREE.DirectionalLight(0xdfe8ff, 3.5);
  key.position.set(3, 5, -2); rim.position.set(1, 1, 5);
  scene.add(key, rim);
  cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 20);
  target = new THREE.WebGLRenderTarget(W, H, { samples: 4 });
  px = new Uint8Array(W * H * 4);
  canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
  for (const id of SLOT_IDS.concat(MELEE_IDS, UTIL_IDS)) todo.push({ id, job: begin("inspecting weapons", id) });
}
function take(id) {
  const util = UTIL_IDS.includes(id), c = util ? null : gunCopy(id);
  const obj = util ? utilModel(id).g : c && c.obj;
  if (!obj) return "";
  scene.add(obj);
  const box = new THREE.Box3().setFromObject(obj), mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  // the small ones look small, but not so small they cannot be told apart
  const wide = Math.max(size.z * 1.06, size.y * 1.12 * W / H, util ? 0.3 : 0.62), high = wide * H / W;
  cam.left = -wide / 2; cam.right = wide / 2; cam.top = high / 2; cam.bottom = -high / 2;
  cam.position.set(mid.x + 5, mid.y, mid.z); cam.lookAt(mid); cam.updateProjectionMatrix();
  const was = gl.getClearColor(new THREE.Color()), alpha = gl.getClearAlpha();
  gl.setRenderTarget(target); gl.setClearColor(0, 0); gl.clear();
  gl.render(scene, cam);
  gl.readRenderTargetPixels(target, 0, 0, W, H, px);
  gl.setRenderTarget(null); gl.setClearColor(was, alpha);
  scene.remove(obj);
  // a target holds plain light: brighten it for a screen, and turn it the right way up
  const g = canvas.getContext("2d"), im = g.createImageData(W, H), d = im.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = ((H - 1 - y) * W + x) * 4, o = (y * W + x) * 4, a = px[i + 3];
    if (!a) continue;
    for (let k = 0; k < 3; k++) d[o + k] = 255 * Math.pow(Math.min(1, px[i + k] / a * 2), 1 / 2.2);
    d[o + 3] = a;
  }
  g.putImageData(im, 0, 0);
  return canvas.toDataURL();
}
/** A few pictures a frame, until they are all taken: as many as fit a slice of it, and always one, so a slow
    machine, whose frames are long, is not kept waiting a whole frame for each. */
export function stepArmory() {
  if (!todo.length) return;
  const t0 = performance.now();
  do {
    const t = todo.shift();
    try { urls[t.id] = take(t.id); } catch (e) { console.warn("armory:", t.id, e); }
    t.job.done();       // without a picture its name stands in
  } while (todo.length && performance.now() - t0 < 60);
  if (!todo.length) emit("pictures");
}
/** A weapon's picture as markup, or its name while there is none. */
export function pic(id, name, cls) {
  return urls[id] ? '<img class="wpic' + (cls ? " " + cls : "") + '" src="' + urls[id] + '" alt="' + escHtml(name) + '" draggable="false">' : (name ? '<span class="wname">' + escHtml(name) + "</span>" : "");
}
