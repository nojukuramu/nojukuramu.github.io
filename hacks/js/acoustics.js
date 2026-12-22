/* acoustics.js — where a sound is, what stands between it and you, and the room
 * it happens in.
 *
 * Lifted in shape from lastflame/js/audio.js: an HRTF panner for everything that
 * happens somewhere, a muffle when a wall is in the way, and the ring of the room
 * you are in. Upgraded for this place, which is a hall 128 metres across and not
 * a house, with twelve people shooting in it:
 *
 *   - height is heard: the panner gets a real 3D position and the listener a real
 *     gaze, so feet on the grating over your head are over your head;
 *   - a wall muffles by how much it hides. If the way over the top is clear, sound
 *     bends over it and loses only its edge; if not, only the low end arrives;
 *   - distance takes the highs before it takes the loudness, and beyond a few
 *     metres a sound is late by the time it takes to get here, so a far shot is
 *     seen before it is heard;
 *   - the hall answers. Its tail is built for these walls: slaps from the near
 *     ones, then a long concrete wash. A second, tight room takes over as you go
 *     under a slab or into the alley, found by feeling out the space round you
 *     with rays, one a frame;
 *   - far sounds keep their echo while they lose themselves, which is most of what
 *     makes a big room sound big.
 *
 * HRTF costs; past a handful of voices at once the quieter ones are panned the
 * plain way, and a weak phone is not asked for more than a few. */

import { ray, newTrace } from "./brush.js";

const HALL = 3.4, TIGHT = 0.7, MAX_HRTF = (typeof navigator !== "undefined" && (navigator.hardwareConcurrency || 4) < 6) ? 5 : 12;
let ctx = null, out = null, hall, tight, hallIn, tightIn, hallGain, tightGain, live = 0;
const ear = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }, T = newTrace();
let getWorld = () => null, open = 1, probe = 0;
const reach = new Float32Array(10).fill(30);

/* The hall's answer to a click: a few distinct slaps, then noise that dies away, its top end first. */
function answer(secs, slaps, damp, start) {
  const rate = ctx.sampleRate, n = Math.floor(rate * secs), b = ctx.createBuffer(2, n, rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / rate, k = Math.min(1, damp * Math.exp(-t * 2.4 / secs) + 0.02);
      lp += ((Math.random() * 2 - 1) - lp) * k;                 // the longer it has rung, the duller it is
      d[i] = t < start ? 0 : lp * Math.exp(-6.2 * (t - start) / secs) * Math.min(1, (t - start) * 40);
    }
    for (const [at, g, pan] of slaps) {
      const o = Math.floor((at + (ch ? 0.0007 : 0) * pan) * rate), w = Math.floor(rate * 0.004), k = g * (ch ? 1 + pan * 0.4 : 1 - pan * 0.4);
      for (let i = 0; i < w && o + i < n; i++) d[o + i] += (Math.random() * 2 - 1) * k * (1 - i / w);
    }
  }
  return b;
}
export function initAcoustics(context, bus, world) {
  ctx = context; out = bus; getWorld = world;
  const room = (buffer) => {
    const c = ctx.createConvolver(), i = ctx.createGain(), g = ctx.createGain();
    c.buffer = buffer; i.connect(c); c.connect(g); g.connect(out); g.gain.value = 0;
    return [c, i, g];
  };
  [hall, hallIn, hallGain] = room(answer(HALL, [[0.031, 0.5, -0.6], [0.058, 0.42, 0.7], [0.093, 0.36, -0.3], [0.147, 0.3, 0.5], [0.212, 0.24, -0.8], [0.305, 0.17, 0.4]], 0.62, 0.05));
  [tight, tightIn, tightGain] = room(answer(TIGHT, [[0.006, 0.7, -0.5], [0.011, 0.6, 0.6], [0.019, 0.5, -0.2], [0.027, 0.35, 0.3]], 0.8, 0.008));
  hallGain.gain.value = 0.9;
}
/** Send something of your own (at your ears, not placed) into the room: k is how much of it. */
export function echo(node, k) {
  const g = ctx.createGain(); g.gain.value = k;
  node.connect(g); g.connect(hallIn); g.connect(tightIn);
  return g;
}

/* Which way the clear air goes: 0 up, 1 to 8 round, 9 up at a slant ahead. */
function feel() {
  const W = getWorld();
  if (!W) return;
  const i = probe++ % 10, a = i * Math.PI / 4, up = i === 0, sl = i === 9;
  const dx = up ? 0 : sl ? -Math.sin(ear.yaw) * 0.7 : Math.sin(a), dz = up ? 0 : sl ? -Math.cos(ear.yaw) * 0.7 : Math.cos(a), dy = up ? 1 : sl ? 0.7 : 0.05;
  ray(W, ear.x, ear.y, ear.z, ear.x + dx * 40, ear.y + dy * 40, ear.z + dz * 40, T);
  reach[i] = T.fraction * 40;
  let near = 0;
  for (let k = 1; k < 9; k++) near += reach[k] < 7 ? 1 : 0;
  // a lid close overhead makes a room; walls on most sides help it
  const lid = Math.max(0, Math.min(1, (12 - reach[0]) / 9));
  open = 1 - Math.min(1, lid * 0.6 + near / 8 * 0.7);
}
/** Every frame: where your ears are and which way they face. */
export function listen(cam, dt) {
  if (!ctx) return;
  ear.x = cam.x; ear.y = cam.y; ear.z = cam.z; ear.yaw = cam.yaw; ear.pitch = cam.pitch;
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
  const L = ctx.listener, t = ctx.currentTime;
  const f = [-sy * cp, sp, -cy * cp], u = [sy * sp, cp, cy * sp];
  if (L.positionX) {
    const set = (p, v) => p.setTargetAtTime(v, t, 0.015);
    set(L.positionX, cam.x); set(L.positionY, cam.y); set(L.positionZ, cam.z);
    set(L.forwardX, f[0]); set(L.forwardY, f[1]); set(L.forwardZ, f[2]); set(L.upX, u[0]); set(L.upY, u[1]); set(L.upZ, u[2]);
  } else { L.setPosition(cam.x, cam.y, cam.z); L.setOrientation(f[0], f[1], f[2], u[0], u[1], u[2]); }
  feel();
  hallGain.gain.setTargetAtTime(0.3 + 0.6 * open, t, 0.25);
  tightGain.gain.setTargetAtTime(0.75 * (1 - open), t, 0.25);
}

/** How much of the way from x, y, z to your ears is shut: 0 open, 0.5 round a corner or over a wall, 1 behind it. */
export function hidden(x, y, z) {
  const W = getWorld();
  if (!W) return 0;
  ray(W, ear.x, ear.y, ear.z, x, y, z, T);
  if (T.fraction > 0.985) return 0;
  // over the top: from a point above the halfway mark, are both ends in sight?
  const mx = (ear.x + x) / 2, mz = (ear.z + z) / 2, my = Math.max(ear.y, y) + 4;
  ray(W, ear.x, ear.y, ear.z, mx, my, mz, T);
  if (T.fraction < 0.985) return 1;
  ray(W, x, y + 0.2, z, mx, my, mz, T);
  return T.fraction > 0.985 ? 0.5 : 1;
}
export const distanceTo = (x, y, z) => Math.hypot(x - ear.x, y - ear.y, z - ear.z);

/**
 * A place for a sound to come from: connect to `input`. o.ref: metres at which it is as loud as it was
 * recorded; o.wet: how much of the hall it wakes; o.keep: seconds to stay (0 for a loop you will move with
 * `move`); o.late: whether it waits for the sound to travel.
 */
export function place(x, y, z, o) {
  const d = distanceTo(x, y, z), shut = o.keep ? hidden(x, y, z) : 0;
  const input = ctx.createGain(), air = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createPanner();
  air.type = "lowpass"; air.Q.value = 0.3;
  air.frequency.value = tone(d, shut);
  p.panningModel = live < MAX_HRTF && d < 45 ? "HRTF" : "equalpower";
  p.distanceModel = "inverse"; p.refDistance = o.ref || 4; p.rolloffFactor = 1; p.maxDistance = 400;
  put(p, x, y, z);
  g.gain.value = 1 - shut * 0.45;
  let head = input;
  if (o.late && d > 12) { const w = ctx.createDelay(0.6); w.delayTime.value = Math.min(0.55, d / 343); input.connect(w); head = w; }
  head.connect(air); air.connect(g); g.connect(p); p.connect(out);
  // the echo falls away far more slowly than the sound itself
  const e = ctx.createGain();
  e.gain.value = (o.wet === undefined ? 0.25 : o.wet) * Math.sqrt((o.ref || 4) / Math.max(o.ref || 4, d)) * (1 - shut * 0.3);
  air.connect(e); e.connect(hallIn); e.connect(tightIn);
  live++;
  const spot = { input, air, g, p, e, gone: false, wet: o.wet === undefined ? 0.25 : o.wet, ref: o.ref || 4 };
  if (o.keep) setTimeout(() => remove(spot), o.keep * 1000);
  return spot;
}
const tone = (d, shut) => (shut >= 1 ? 480 : shut > 0 ? 2100 : 19000) / (1 + d * 0.02);
function put(p, x, y, z) { if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z); }
/** Follow a loop's source as it, or you, move. `hide` as hidden() gave it. */
export function move(s, x, y, z, hide) {
  const t = ctx.currentTime, d = distanceTo(x, y, z);
  put(s.p, x, y, z);
  s.air.frequency.setTargetAtTime(tone(d, hide), t, 0.12);
  s.g.gain.setTargetAtTime(1 - hide * 0.45, t, 0.12);
  s.e.gain.setTargetAtTime(s.wet * Math.sqrt(s.ref / Math.max(s.ref, d)), t, 0.15);
}
export function remove(s) {
  if (s.gone) return;
  s.gone = true; live--;
  for (const n of [s.input, s.air, s.g, s.p, s.e]) { try { n.disconnect(); } catch (e) { /* already off */ } }
}
