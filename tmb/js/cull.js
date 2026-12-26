/* cull.js — what is not worth drawing, and what is not ready to be seen.
 *
 * Three.js leaves out whatever is outside the picture, and nothing else. This asks three more things of whatever it would have drawn, at the one
 * place it asks its own (Frustum.intersectsObject), so nobody else has to know and nobody's `visible` is touched:
 *
 *   Is all of it here?     A thing that arrives in pieces has a group (userData.group), and none of it is drawn until group.shown is set. A town, or a ring
 *                          of new country, is therefore there or not there, and never half there.
 *   Is it big enough?      Under a pixel and a half across it is a flicker and not a thing.
 *   Is there a hill?       In front of it, that is. From the eye outwards, in every direction, the ground is followed and the steepest look up so far is
 *                          kept; whatever stands wholly below that line is behind the hill. The card could say so itself, but only after being sent
 *                          it all, and a frame late (WebGL's occlusion queries). Everything here errs towards drawing: ground is taken lower than it is and things higher.
 *
 * What throws a shadow is only asked the first: a thing out of sight may have a shadow that is not. Behind the curtain (S.hurry) likewise, so
 * that the card is sent all of it. */
import * as THREE from "three"; import { S } from "./state.js";

const RAYS = 180, FROM = 60, OUT = []; for (let d = FROM; d < 2800; d *= 1.1) OUT.push(d); const K = OUT.length, line = new Float32Array(RAYS * K), COS = [], SIN = []; for (let i = 0; i < RAYS; i++) { COS.push(Math.cos(i / RAYS * Math.PI * 2)); SIN.push(Math.sin(i / RAYS * Math.PI * 2)); }
let ground = null, on = false, hills = false, shade = null, px = 0, reach = 0, X = 0, Y = 0, Z = 0, stamp = -1; const eye = new THREE.Vector3(1e9, 0, 0), at = new THREE.Vector3(), seen = { small: 0, behind: 0 };
/** fn(x, z): the lowest the drawn ground can be there, or -1e9 where nobody knows. stamp(): another number whenever that may have changed. */
export function setGround(fn, count) { ground = fn; stampOf = count; } let stampOf = () => 0;
/** Which test is the shadow's own. */ export const shadowBy = (f) => { shade = f; };
function scan(far) {
  const n = stampOf(); if (n === stamp && Math.abs(eye.x - X) + Math.abs(eye.z - Z) < 0.4 && Math.abs(eye.y - Y) < 0.1 && far === reach) return; stamp = n; X = eye.x; Y = eye.y; Z = eye.z; reach = far;
  hills = Y > ground(X, Z) + 0.3; if (!hills) return; // under the ground, in a cutting or a cave: the ground hides nothing there that can be told this way
  for (let i = 0; i < RAYS; i++) { let top = -9; const c = COS[i], s = SIN[i], o = i * K; for (let k = 0; k < K; k++) { const d = OUT[k]; if (d < far) { const t = (ground(X + c * d, Z + s * d) - Y) / d; if (t > top) top = t; } line[o + k] = top; } }
}
/** Before the world is drawn: from here, this many pixels to a metre at a metre, as far as this. */
export function begin(camera, tall, far) { seen.small = seen.behind = 0; on = !S.hurry; if (!on) return; px = tall / (2 * Math.tan(camera.fov * Math.PI / 360)); eye.setFromMatrixPosition(camera.matrixWorld); if (ground) scan(far); }
export const end = () => { on = false; };
export const stats = () => seen;
const STEP = Math.PI * 2 / RAYS, LOG = Math.log(1.1);
function worth(o) {
  const b = o.boundingSphere || o.geometry.boundingSphere; if (!b || o.isSkinnedMesh) return true; at.copy(b.center); if (!o.still) at.applyMatrix4(o.matrixWorld); const r = o.still ? b.radius : b.radius * o.matrixWorld.getMaxScaleOnAxis(), d = at.distanceTo(eye); if (d <= r) return true;
  if (r * 2 * px / d < 1.5) { seen.small++; return false; } if (!hills) return true;
  const dx = at.x - eye.x, dz = at.z - eye.z, flat = Math.hypot(dx, dz), near = flat - r; if (near < FROM * 1.1) return true;
  const top = Math.min(at.y + r, o.userData.top == null ? 1e9 : o.userData.top + o.matrixWorld.elements[13]) + 1 + flat * 0.005 - eye.y, up = top / (top > 0 ? near : flat + r), k = Math.min(K - 1, Math.floor(Math.log(near / FROM) / LOG)); // above the eye it is steepest at its near side, below it at its far one
  const wide = Math.asin(Math.min(1, r / flat)), a = Math.atan2(dz, dx), i0 = Math.floor((a - wide) / STEP), i1 = Math.ceil((a + wide) / STEP); // a ray to each side as well, so a gap between two of them is not taken for hill
  for (let i = i0; i <= i1; i++) if (up >= line[((i % RAYS + RAYS) % RAYS) * K + k]) return true; seen.behind++; return false;
}
/** Things that are only there for their shadow. */ export const shadeOnly = new Set();
const inPicture = THREE.Frustum.prototype.intersectsObject;
THREE.Frustum.prototype.intersectsObject = function (o) { const g = o.userData.group; if (g && !g.shown) return false; if (o.crowd !== undefined && shadeOnly.has(o)) return this === shade; if (!inPicture.call(this, o)) return false; return !on || this === shade || worth(o); };
/** The highest point of a lot of the same shape: list of [,x,z,scale,,,ground], for userData.top. */
export function topOf(geo, list) { if (!geo.boundingBox) geo.computeBoundingBox(); let t = -1e9; const h = geo.boundingBox.max.y * 1.3; for (const f of list) t = Math.max(t, f[6] + h * f[3]); return t; }
export const topIn = (geo) => { if (!geo.boundingBox) geo.computeBoundingBox(); return geo.boundingBox.max.y; };
