/* stage.js — the fighter who stands in the arena behind the menus: you, in
 * your armour, holding what your loadout says.
 *
 * It is a real player's body (makeActor, figures.js) that is never in a
 * match, so whatever changes about bodies and weapons changes here too. The
 * camera has a shot for each screen and drifts between them; the fighter is
 * always put on the side the menu leaves free. */

import { save } from "./save.js";
import { makeActor, poseState } from "./game.js";
import { newArms, holdOf } from "./weapons.js";
import { pose } from "./skeleton.js";
import { damp } from "./util.js";

/* Where they stand, which way they face, and the way the camera looks at them (radians, as every yaw here). */
const SPOT = { x: -24, y: 0.02, z: -30, yaw: 6.7 };
const VIEW = Math.PI;
/* dist: metres back. eye, look: heights. at: how far across the picture the fighter is, 0 left to 1 right. */
const SHOTS = {
  title: { dist: 3.3, eye: 1.1, look: 1.08, at: 0.7 },
  loadout: { dist: 2.5, eye: 1.42, look: 1.22, at: 0.8 },
  other: { dist: 5.2, eye: 1.5, look: 1.25, at: 0.8 }
};
const FOV = 40;
export const place = { SPOT, SHOTS, view: VIEW };

let man = null, held = "", slot = 0;
const now = Object.assign({}, SHOTS.title);

/** Which of the loadout's four is in their hands: 0 primary, 1 secondary, 2 melee, 3 utility. */
export function hold(i) { slot = i | 0; }

/** The one body to draw this frame. */
export function fighter() {
  const L = save.data.loadout, key = [L.primary, L.secondary, L.melee, L.utility, slot].join();
  if (!man) {
    man = makeActor({ id: -1, name: "", kind: "local", loadout: L, seed: 7 });
    man.alive = true; man.color = 0xf2b632;
  }
  if (key !== held) {
    held = key;
    man.loadout = Object.assign({}, L);
    man.arms = newArms(man.loadout);
    man.arms.cur = slot;
  }
  const b = man.body, hands = holdOf(man.arms);
  b.x = man.px = SPOT.x; b.y = man.py = SPOT.y; b.z = man.pz = SPOT.z;
  b.yaw = SPOT.yaw; b.vx = b.vy = b.vz = 0; b.onGround = true;
  // a gun is carried across the chest, the way a runner carries it; a blade and a grenade are held ready
  b.sprinting = hands === "rifle" || hands === "pistol";
  b.pitch = b.sprinting ? 0 : -0.1;
  man.bones = pose(poseState(man), hands, man.bones);
  return man;
}

/** Point the camera for the screen that is up. */
export function shoot(camera, screen, t, dt) {
  const to = SHOTS[screen] || SHOTS.other, k = dt > 0.2 ? 1e3 : 3.2;
  for (const n in now) now[n] = damp(now[n], to[n], k, dt);
  const sway = Math.min(1, save.settings.camMotion), tall = camera.aspect < 1;
  const yaw = place.view + Math.sin(t * 0.23) * 0.035 * sway;
  const dist = now.dist * (tall ? 1.5 : 1), eye = now.eye + Math.sin(t * 0.31) * 0.03 * sway;
  camera.fov = FOV; camera.updateProjectionMatrix();
  const half = Math.tan(FOV * Math.PI / 360);
  // turned away from them by as much as puts them at `at`; upright, they stand in the middle, above the menu
  const off = Math.atan((tall ? 0 : 2 * now.at - 1) * half * camera.aspect);
  camera.position.set(SPOT.x + Math.sin(yaw) * dist, SPOT.y + eye, SPOT.z + Math.cos(yaw) * dist);
  camera.rotation.set(Math.atan2(now.look - eye, dist) - (tall ? half * 0.45 : 0), yaw + off, 0);
}
