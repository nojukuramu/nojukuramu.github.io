/* pip.js — Pip: a spark about the size of a fist, with a name and opinions.
 *
 * Written over again from the wisp Pip used to borrow (beasts.js), which had seven tongues of white light and hardly a face, and from the
 * lines of story.js that flew it. Pip is a small round flame now, lit but not blinding, that can blink, stare, squint and talk, with a
 * crest that trails, two licks of fire for arms and three crumbs of light that never quite leave.
 *
 * Flying is a spring and not a slide: Pip overshoots, banks, stretches into a dash and squashes out of it. Where to is chosen by what is
 * going on, and every place is written in the picture's own terms (across, up, away from the lens), because the one rule is that
 * PIP IS NEVER BETWEEN YOU AND WHAT YOU ARE LOOKING AT:
 *   - never nearer the lens than you are (away() below, which has the last word whatever the mood wants);
 *   - never on the middle of the screen, where the aim is, and further off it when you are aiming;
 *   - on the side with room: yours by habit, the other if there is a wall there, or somebody you are talking to;
 *   - and if a wall pushes the lens up against you both, Pip thins out rather than fill the picture. */
import * as THREE from "three"; import { S, on } from "./state.js"; import { scene, camera } from "./gfx.js"; import { Geo } from "./mesh.js"; import { paint } from "./paint.js"; import { up } from "./world/towns.js"; import { hero } from "./hero.js"; import { newTrace } from "./world/brush.js"; import { mote, puff } from "./magic/magicfx.js"; import { substance } from "./magic/substance.js"; import { clamp, damp, smooth, wrapA } from "./util.js";
let P = null, W = null; const TR = newTrace(), R = Math.random; export const init = (w) => { W = w; }, at = () => P, drop = () => { if (!P) return; scene.remove(P.root); for (const m of P.all) m.geometry.dispose(); P.mat.dispose(); P = null; };

/* ---------------- what Pip is made of. A metre is a metre; the front is -z, as everybody's is ---------------- */
const HOT = 0xf4fdff, SKY = 0x8fdcff, DEEP = 0x3f9be8, INK = 0x1d2a4a;
/* A lick of flame from the origin up, leaning back. */
const lick = (g, h, r, lean, glow) => { g.set(glow); return g.loft([[0, 0.7, 0], [0.18, 1, 0.02], [0.45, 0.74, 0.2], [0.75, 0.34, 0.6], [1, 0.02, 1]].map(([t, k, z], i) => ({ x: 0, y: t * h, z: z * lean, rx: r * k, rz: r * k * 0.8, c: [SKY, SKY, 0x74cbfb, 0x58b2f2, DEEP][i] })), 14); };
function make() {
  const fade = { value: 0 }, tint = { value: new THREE.Vector4(0, 0, 0, 0) }, mat = paint({ local: true, rim: 0.9, fade, tint }), all = [], part = (g, to, x, y, z) => { const m = new THREE.Mesh(g.build(), mat); m.position.set(x || 0, y || 0, z || 0); to.add(m); all.push(m); return m; }, grp = (to, x, y, z) => { const o = new THREE.Group(); o.position.set(x || 0, y || 0, z || 0); to.add(o); return o; };
  const root = new THREE.Group(), lean = grp(root), body = grp(lean); const b = new Geo(); b.set(0.42).ball(0, 0, 0, 0.088, 0.083, 0.082, SKY, 24).set(0.62).ball(0, -0.0135, -0.0125, 0.0775, 0.0685, 0.0755, HOT, 24); part(b, body);
  // the crest: three licks, the middle one tallest, each on its own hinge
  const crest = [[0, 0.045, 0.012, 0.18, 0.062, 0.05], [-0.042, 0.045, 0.016, 0.105, 0.034, 0.035], [0.042, 0.045, 0.016, 0.115, 0.034, 0.035]].map(([x, y, z, h, r, l]) => { const o = grp(body, x, y, z); part(lick(new Geo(), h, r, l, 0.4), o); return o; }); crest[1].userData.z = 0.45; crest[2].userData.z = -0.45; crest[0].userData.z = 0;
  const arms = [-1, 1].map((s) => { const o = grp(body, s * 0.078, -0.012, -0.012); part(lick(new Geo(), 0.075, 0.02, 0.015, 0.4), o); return o; });
  // the face: eyes that are most of it, each with its light in it, and what is left over for a mouth
  const eyes = [-1, 1].map((s) => { const o = grp(body, s * 0.033, 0.008, -0.079); o.rotation.y = -s * 0.36; const g = new Geo(); g.ball(0, 0, 0, 0.0155, 0.0235, 0.009, INK, 10).set(0.9).ball(-0.004, 0.009, -0.0075, 0.0056, 0.0072, 0.003, 0xffffff, 6).ball(0.005, -0.009, -0.0072, 0.003, 0.0036, 0.002, 0xbfe8ff, 5); part(g, o); return o; });
  // and the same two shut: a curve, one way up for glad and the other for asleep
  const lids = [-1, 1].map((s) => { const o = grp(body, s * 0.034, 0.008, -0.082); o.rotation.y = -s * 0.36; const l = []; for (let i = 0; i <= 8; i++) { const a = (i / 8 - 0.5) * 2.5; l.push({ p: [Math.sin(a) * 0.0165, Math.cos(a) * 0.0165 - 0.011, 0], r: i % 8 ? 0.0038 : 0.0016, c: INK }); } part(new Geo().tube(l, 6), o); o.visible = false; return o; });
  const mouth = grp(body, 0, -0.027, -0.0855); part(new Geo().ball(0, 0, 0, 0.0105, 0.008, 0.005, 0x7a3550, 8), mouth); const blush = new Geo(); blush.set(0.25); for (const s of [-1, 1]) blush.ball(s * 0.056, -0.02, -0.066, 0.0125, 0.0068, 0.006, 0xffa8b8, 8); part(blush, body);
  const crumbs = [0, 1, 2].map((i) => part(new Geo().set(0.8).ball(0, 0, 0, 0.0085 - i * 0.0015, 0.0085 - i * 0.0015, 0.0085 - i * 0.0015, i ? SKY : HOT, 6), root)); scene.add(root);
  return { root, lean, body, crest, arms, eyes, lids, mouth, crumbs, mat, all, fade, tint, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, act: 0, say: 0, side: -1, sideT: 0, blink: 2, shut: 0, t: R() * 9, sq: 0, light: 1, whim: [0, 0, 0], whimT: 2, nap: 0, spot: null, spotT: 0, glance: 0, mood: "well", open: 0, wide: 1, size: 1 };
}
/** Pip has something to say, and turns round to say it. */
export function speak(t) { if (!P) return; P.act = 0.6; P.say = Math.min(7, 0.8 + String(t || "").length * 0.045); P.vy += 0.9; }
on("noticed", (b, n) => { if (P && n === S.me) { P.vy += 1.2; P.gasp = 0.7; } }); on("hurt", (b, v) => { if (P && b === S.me && v > b.maxHp * 0.1) P.gasp = 0.8; });

/* ---------------- flying ---------------- */
const F = { x: 0, y: 0, z: 0 }, G = [0, 0, 0];
/** The last word on where Pip may be: G, put right. `me`'s own depth in the picture is the least there is; the middle is left alone, by more if you are aiming. */
function away(me, aiming, side) {
  const e = camera.matrixWorld.elements, cx = e[12], cy = e[13], cz = e[14], head = 1.45 * ((me.fig && me.fig.scale) || 1), dep = (x, y, z) => -(x - cx) * e[8] - (y - cy) * e[9] - (z - cz) * e[10], mine = dep(me.x, me.y + head, me.z), d0 = dep(G[0], G[1], G[2]), d = Math.max(d0, mine + 0.05, 0.4); if (d > d0) { G[0] -= e[8] * (d - d0); G[1] -= e[9] * (d - d0); G[2] -= e[10] * (d - d0); }
  let u = (G[0] - cx) * e[0] + (G[1] - cy) * e[1] + (G[2] - cz) * e[2], v = (G[0] - cx) * e[4] + (G[1] - cy) * e[5] + (G[2] - cz) * e[6]; const u0 = u, v0 = v, half = Math.tan(camera.fov * Math.PI / 360), ex = half * camera.aspect * d * 0.88, ey = half * d * 0.84, keep = d * (aiming ? 0.2 : 0.13);
  if (Math.hypot(u, v) < keep) u = side * Math.sqrt(Math.max(0, keep * keep - v * v)); u = clamp(u, -ex, ex); v = clamp(v, -ey, ey); const du = u - u0, dv = v - v0; G[0] += e[0] * du + e[4] * dv; G[1] += e[1] * du + e[5] * dv; G[2] += e[2] * du + e[6] * dv; return d;
}
function seek(me) { P.spot = null; for (const t of up.values()) for (const s of t.spots) if (!s.done && (s.role === "chest" || s.role === "read" || s.role === "blade") && !(s.role === "read" && hero.read && hero.read[s.story])) { const d = Math.hypot(s.x - me.x, s.z - me.z); if (d < 15 && d > 3 && Math.abs((s.y || me.y) - me.y) < 5 && (!P.spot || d < P.spot.d)) P.spot = { x: s.x, y: (s.y || me.y) + 1.5, z: s.z, d }; } }
export function tick(dt) {
  const me = S.me; if (!me || S.mode === "title") return drop(); const fresh = !P; if (!P) P = make(); const M = S.mood || {}, m = (k) => M[k] || 0, k0 = (me.fig && me.fig.scale) || 1, X = (me.at || me).x, Y = (me.at || me).y, Z = (me.at || me).z, sp = Math.hypot(me.vx, me.vz), H = Y + 1.62 * k0 - (me.crouched ? 0.45 : 0), t = (P.t += dt), chat = S.talkTo && S.ui && S.talkTo.x != null ? S.talkTo : null, aiming = !!(me.cast || me.bow > 0 || S.locked || me.act);
  const e = camera.matrixWorld.elements, fl = Math.hypot(e[8], e[10]) || 1, fx = -e[8] / fl, fz = -e[10] / fl, rx = -fz, rz = fx;       // away from the lens, and across it
  const fright = Math.max(m("near") * 0.8, m("fight"), m("boss"), m("scar") * 0.5), quiet = sp < 0.5 && m("calm") > 0.95 && fright < 0.2 && m("joy") < 0.1 && !(P.say > 0) && !chat; P.nap = quiet ? P.nap + dt : 0; const asleep = P.nap > 16; P.act = Math.max(0, P.act - dt); P.say = Math.max(0, P.say - dt); P.gasp = Math.max(0, (P.gasp || 0) - dt);
  if ((P.spotT -= dt) < 0) { P.spotT = 1.2; if (fright < 0.4 && !asleep) seek(me); else P.spot = null; }
  /* which side: across is measured from you, and you stand a little left of the middle, so left is out of the way already */
  let want = -1; if (chat) want = (chat.x - X) * rx + (chat.z - Z) * rz > 0 ? -1 : 1; else if (W && (P.sideT -= dt) < 0) { P.sideT = 0.5; const free = (s) => { W.trace(X, H, Z, X + rx * s * 0.95 + fx * 0.2, H + 0.15, Z + rz * s * 0.95 + fz * 0.2, 0.1, 0.1, 0.1, TR); return !TR.startsolid && TR.fraction > 0.95; }; P.room = free(-1) ? -1 : free(1) ? 1 : -1; } if (!chat && P.room) want = P.room; P.side = want;
  // a whim: somewhere a little different every few seconds, so that Pip is never parked
  if ((P.whimT -= dt) < 0) { P.whimT = 2 + R() * 4.5; P.whim = [R() * 0.45, (R() - 0.35) * 0.5, R() * 0.7]; P.glance = R(); }
  let a = 0.72 + P.whim[0], b = 0.1 + P.whim[1] + Math.sin(t * 1.9) * 0.045, c = 0.15 + P.whim[2], stiff = 26, soft = 0.62, mood = "well", lx = null, ly = 0, lz = 0, wide = 1;
  const face = (x, y, z) => { lx = x; ly = y; lz = z; }; if (asleep) { a = 0.2 * k0; b = -0.2 * k0 + Math.sin(t * 0.9) * 0.006; c = 0.06; mood = "asleep"; stiff = 18; soft = 1; }
  else if (P.say > 0) { a = 0.66; b = 0.08 + Math.abs(Math.sin(t * 5)) * 0.035; c = 0.08; face(e[12], e[13], e[14]); }
  else if (chat) { a = 0.62; b = 0.2; c = 0.1; face(chat.x, chat.y + 1.5, chat.z); }
  else if (m("joy") > 0.05) { const q = t * 7.5; a = 1.05 + Math.cos(q) * 0.36; b = 0.3 + Math.sin(q) * 0.36; c = 0.25; stiff = 90; mood = "glad"; P.roll = 1; }         // loops, beside you, where they can be seen and seen past
  else if (fright > 0.35) { a = 0.44 + (aiming ? 0.3 : 0); b = -0.12 + Math.sin(t * 31) * 0.006; c = 0.3; stiff = 60; soft = 0.8; mood = "afraid"; const T = S.locked || S.foes.find((q) => !q.dead && q.aggro === me); if (T) face(T.x, T.y + T.h * 0.6, T.z); }          // behind your shoulder: the far one
  else if (me.wings || me.gliding || sp > 8) { a = 0.95; b = 0.05 + Math.sin(t * 2.6) * 0.1; c = -0.05; stiff = 44; mood = "glad"; face(X + me.vx, H + me.vy * 0.5, Z + me.vz); }
  else if (m("wonder") > 0.4) { a = 0.9; b = 0.35; wide = 1.15; } else if (P.glance > 0.72) face(e[12], e[13], e[14]);
  G[0] = X + rx * a * P.side + fx * c; G[1] = H + b; G[2] = Z + rz * a * P.side + fz * c; if (me.swim) G[1] = Math.max(G[1], Y + 0.5);
  if (P.spot && sp < 0.5 && mood === "well" && !(P.say > 0) && !chat) { const q = P.spot, r = Math.min(q.d - 0.9, 4.5); G[0] = X + (q.x - X) / q.d * r; G[1] = Math.min(q.y, H + 0.4) + Math.abs(Math.sin(t * 4.6)) * 0.2; G[2] = Z + (q.z - Z) / q.d * r; stiff = 14; soft = 0.9; const back = Math.sin(t * 1.1) > 0.3; if (back) face(X, H, Z); else face(q.x, q.y - 0.8, q.z); }
  away(me, aiming, P.side); if (W) { W.trace(X, H, Z, G[0], G[1], G[2], 0.09, 0.09, 0.09, TR); if (!TR.startsolid && TR.fraction < 1) { G[0] = TR.x; G[1] = TR.y; G[2] = TR.z; } }
  if (fresh || Math.hypot(P.x - X, P.z - Z) > 14 || Math.abs(P.y - Y) > 14) { P.x = G[0]; P.y = G[1]; P.z = G[2]; P.vx = P.vy = P.vz = 0; if (fresh) { P.fade.value = 0; P.sq = 1; puff(substance({ l: 1 }), P.x, P.y, P.z, 0.25, 1.4, 18); } }
  // carried along with you, and sprung on top of that, so that running does not leave Pip a street behind
  const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n, damping = 2 * soft * Math.sqrt(stiff), cvx = sp < 40 ? me.vx : 0, cvz = sp < 40 ? me.vz : 0, cvy = me.wings || me.gliding || !me.onGround ? clamp(me.vy, -20, 20) * 0.8 : 0; for (let i = 0; i < n; i++) { P.vx += ((G[0] - P.x) * stiff - (P.vx - cvx) * damping) * h; P.vy += ((G[1] - P.y) * stiff - (P.vy - cvy) * damping) * h; P.vz += ((G[2] - P.z) * stiff - (P.vz - cvz) * damping) * h; P.x += P.vx * h; P.y += P.vy * h; P.z += P.vz * h; }
  // and wherever the spring has thrown Pip, not there if it is in the way
  const g0 = G[0], g1 = G[1], g2 = G[2]; G[0] = P.x; G[1] = P.y; G[2] = P.z; const depth = away(me, aiming, P.side), ease = 1 - Math.exp(-dt * 24); P.x += (G[0] - P.x) * ease; P.y += (G[1] - P.y) * ease; P.z += (G[2] - P.z) * ease; F.x = g0; F.y = g1; F.z = g2;
  dress(me, dt, { mood, asleep, wide, lx, ly, lz, depth, cvx, cvy, cvz, sp }, m);
}
/* ---------------- and being somebody ---------------- */
function dress(me, dt, o, m) {
  const t = P.t, vx = P.vx - o.cvx * 0.6, vy = P.vy - o.cvy * 0.6, vz = P.vz - o.cvz * 0.6, v = Math.hypot(vx, vy, vz), look = o.lx != null ? Math.atan2(-(o.lx - P.x), -(o.lz - P.z)) : S.view.yaw + Math.sin(t * 0.7) * 0.5; P.yaw += wrapA(look - P.yaw) * (1 - Math.exp(-dt * (o.asleep ? 1 : 9)));
  const c = Math.cos(P.yaw), s = Math.sin(P.yaw), fwd = -(vx * s + vz * c), side = vx * c - vz * s, nod = o.lx != null ? clamp(Math.atan2(o.ly - P.y, Math.hypot(o.lx - P.x, o.lz - P.z)), -0.6, 0.6) : 0; P.roll = Math.max(0, (P.roll || 0) - dt * 2);
  P.pit = damp(P.pit || 0, clamp(-fwd * 0.14, -0.6, 0.6) + nod * 0.8 + (o.asleep ? -0.25 : 0), 9, dt); P.bank = damp(P.bank || 0, clamp(-side * 0.2, -0.7, 0.7) + (o.asleep ? 0.22 : 0), 9, dt); P.lean.rotation.set(P.pit, 0, P.bank, "YXZ");
  // squash and stretch: along the way it is going, and bounced by whatever stops it
  P.sq = damp(P.sq, clamp(Math.abs(vy) * 0.07 + v * 0.015, 0, 0.26) - (P.act > 0 ? Math.sin(P.act * 21) * 0.12 : 0), 12, dt); const br = Math.sin(t * (o.asleep ? 1.5 : 3.1)) * (o.asleep ? 0.045 : 0.02), k = 1 + P.sq + br; P.body.scale.set(1 / Math.sqrt(k), k, 1 / Math.sqrt(k));
  const drag = clamp(fwd * 0.22, -0.7, 1.2), flick = o.mood === "afraid" ? 1.9 : 1; P.crest.forEach((q, i) => { const w = 0.1 + Math.min(0.12, v * 0.02); q.rotation.set(0.12 + drag + Math.sin(t * 7.3 * flick + i * 2.1) * w + P.sq * 0.4, 0, q.userData.z + Math.sin(t * 5.7 * flick + i * 1.7) * w - clamp(side * 0.16, -0.6, 0.6)); const up_ = (o.asleep ? 0.62 : o.mood === "afraid" ? 0.72 : 1) * (1 + Math.sin(t * 9.1 + i * 2.6) * 0.07); q.scale.set(1, up_, 1); });
  P.arms.forEach((q, i) => { const z = i ? -1 : 1, glad = o.mood === "glad", talk = P.say > 0; q.rotation.set(o.mood === "afraid" ? -1.5 : talk ? -0.5 + Math.sin(t * 8 + i * 2) * 0.4 : drag, 0, z * (glad ? 0.7 + Math.sin(t * 13) * 0.45 : o.asleep ? 2.5 : talk ? 1.2 + Math.sin(t * 6.3 + i) * 0.4 : o.mood === "afraid" ? 1.1 : 1.75 + Math.sin(t * 3.7 + i) * 0.22)); });
  // eyes: shut asleep, happy ones squeezed from below, frightened ones as big as they go
  if ((P.blink -= dt) < 0) P.blink = R() < 0.2 ? 0.22 : 1.6 + R() * 3.6; const shut = o.asleep ? 0.07 : P.blink < 0.1 ? 0.1 : o.mood === "glad" ? 0.42 : P.gasp > 0 ? 1.32 : o.mood === "afraid" ? 1.2 : o.wide; P.wide = damp(P.wide, shut, shut < P.wide ? 40 : 20, dt); const line = o.asleep || o.mood === "glad" && !(P.gasp > 0) && P.wide < 0.55; P.lids.forEach((q) => { q.visible = line; q.rotation.z = o.asleep ? Math.PI : 0; }); for (const q of P.eyes) q.visible = !line; for (const q of P.eyes) q.scale.set(0.8 + 0.2 / Math.max(0.5, P.wide), P.wide, 1);
  const mouth = o.asleep ? 0.45 + Math.sin(t * 1.5) * 0.2 : P.say > 0 ? 0.45 + Math.abs(Math.sin(t * 15) * Math.cos(t * 5.3)) * 1.1 : P.gasp > 0 ? 1.5 : o.mood === "glad" ? 1.35 : o.mood === "afraid" ? 0.7 : 0.4; P.open = damp(P.open, mouth, 24, dt); P.mouth.scale.set(o.mood === "glad" ? 1.35 : P.gasp > 0 || o.mood === "afraid" ? 0.8 : 1, P.open, 1);
  P.light = damp(P.light, o.asleep ? 0.5 : 1 + m("wonder") * 0.25 + m("joy") * 0.2 - (S.mood && S.mood.realm === "dusk" ? 0.2 : 0) - m("scar") * 0.3 - m("grief") * 0.3, 2, dt); P.tint.value.set(0.1, 0.2, 0.5, clamp(1 - P.light, 0, 0.7) * 0.7);
  const seen = S.film ? 0 /* Pip is not in this one */ : smooth(0.75, 1.5, o.depth); P.fade.value = damp(P.fade.value, seen, 8, dt); P.size = damp(P.size, 0.92 + (P.light - 1) * 0.25 + smooth(5, 11, o.depth) * 0.6, 4, dt); P.root.visible = P.fade.value > 0.03; P.root.scale.setScalar(P.size); P.root.position.set(P.x, P.y, P.z); P.root.rotation.y = P.yaw;
  P.crumbs.forEach((q, i) => { const a = t * (o.mood === "glad" ? 5 : 1.7) + i * 2.09, r = 0.15 + 0.025 * Math.sin(t * 1.3 + i); q.position.set(Math.cos(a) * r - side * 0.012 * (i + 1), Math.sin(a * 0.7 + i) * 0.07 - 0.01, Math.sin(a) * r + fwd * 0.014 * (i + 1)); }); if (P.root.visible && R() < dt * (o.asleep ? 0.6 : 2 + Math.min(12, v * 2.2))) mote(P.x + (R() - 0.5) * 0.1, P.y - 0.04, P.z + (R() - 0.5) * 0.1, 0, -0.18, 0, 0.8, 0.028, 0.004, 0, 0, 0xe8faff, 0x6fc4ff);
}
/** For tools/pip.mjs. */
export const target = F;
