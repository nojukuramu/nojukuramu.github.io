/* worldfx.js — what blasts, grenades, mines and gas look like in the world.
 *
 * game.js decides what a throwable does and where a blast goes off; this only
 * draws it: a fireball that blooms and burns out, the flash that lights the
 * walls for a frame, a shock ring along the floor, smoke that rolls up, a
 * scorch left behind; grenades tumbling in flight, mines stuck to the walls
 * with their light blinking once armed, a tripmine's beam, a gas mine's cloud.
 *
 * The same split as render.js's tracers and sparks: pooled meshes, nothing
 * allocated per frame, and every effect fades by real time (dt), never by
 * frames. render.js boots it with its scene and its spark and puff makers. */

import * as THREE from "three";
import { S, on } from "./state.js";
import { UTILS } from "./weapons.js";
import { beamOf, world } from "./game.js";
import { ray, newTrace } from "./brush.js";
import { mulberry32 } from "./util.js";
import { initShieldFx, updateShieldFx, idleShieldFx } from "./shieldfx.js";

let scene = null, fx = null;
const TR = newTrace();

/* ---------------------------------------------------------------
   Textures, made once
   --------------------------------------------------------------- */
function radial(stops, size) {
  const c = document.createElement("canvas");
  c.width = c.height = size || 128;
  const g = c.getContext("2d"), h = c.width / 2, r = g.createRadialGradient(h, h, 0, h, h, h);
  for (const [k, col] of stops) r.addColorStop(k, col);
  g.fillStyle = r; g.fillRect(0, 0, c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/* Smoke is lumps, not a disc: soft blobs gathered towards the middle. The same picture does dust, mist and gas. */
let lumps = null;
export function smokeTexture() {
  if (lumps) return lumps;
  const c = document.createElement("canvas"), rnd = mulberry32(19); c.width = c.height = 128;
  const g = c.getContext("2d");
  for (let i = 0; i < 46; i++) {
    const a = rnd() * 6.28, d = Math.pow(rnd(), 0.8) * 36, r = 10 + rnd() * 16 * (1 - d / 60), x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, v = 205 + rnd() * 50 | 0;
    const f = g.createRadialGradient(x, y, 0, x, y, r);
    f.addColorStop(0, "rgba(" + v + "," + v + "," + v + ",0.30)"); f.addColorStop(1, "rgba(" + v + "," + v + "," + v + ",0)");
    g.fillStyle = f; g.fillRect(0, 0, 128, 128);
  }
  return (lumps = new THREE.CanvasTexture(c));
}
let fireTex, ringTex, scorchTex, smokeTex;
function textures() {
  fireTex = radial([[0, "rgba(255,255,240,1)"], [0.18, "rgba(255,226,140,0.95)"], [0.45, "rgba(255,130,40,0.75)"], [0.75, "rgba(170,40,10,0.3)"], [1, "rgba(60,10,0,0)"]]);
  ringTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g = c.getContext("2d"), r = g.createRadialGradient(64, 64, 40, 64, 64, 64);
    r.addColorStop(0, "rgba(255,255,255,0)"); r.addColorStop(0.7, "rgba(255,230,200,0.75)"); r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  scorchTex = radial([[0, "rgba(10,8,8,0.95)"], [0.45, "rgba(25,20,18,0.7)"], [0.8, "rgba(40,34,30,0.25)"], [1, "rgba(40,34,30,0)"]], 64);
  smokeTex = smokeTexture();
}

/* ---------------------------------------------------------------
   Blasts
   --------------------------------------------------------------- */
const BLASTS = [], SCORCH = [];
let blastI = 0, scorchI = 0;
const light = new THREE.PointLight(0xffb060, 0, 30, 2);
let lightDim = 900;
/** Light the walls for an instant, unless something brighter already is. */
export function glow(x, y, z, color, power, reach) {
  if (light.intensity > power) return;
  light.position.set(x, y, z); light.color.setHex(color); light.intensity = power; light.distance = reach; lightDim = power * 5;
}
/*
 * The fireball: one square turned to face you, burning by arithmetic. Folded noise boils outwards and is eaten away
 * from its thin places as it cools, white to yellow to orange to a dark smoke that stays a moment after the light
 * has gone. Drawn premultiplied, so the same square can both glow and hide what is behind it.
 */
const FIRE = {
  vertexShader: "uniform float size; varying vec2 q; void main() { q = position.xy * 2.0; vec4 v = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); v.xy += position.xy * size; v.z += min(size * 0.2, -v.z * 0.5); gl_Position = projectionMatrix * v; }",
  fragmentShader: `
    uniform float k, seed, ground; varying vec2 q;
    float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      float r = length(q); if (r > 1.0) discard;
      vec2 out1 = q / (r + 0.15) * k * 1.3, p = q * 2.6 - out1 + seed;
      vec2 w = vec2(n(p + 3.1), n(p + 7.7)) - 0.5;
      float f = 1.0 - abs(n(p + w * 1.6) * 2.0 - 1.0), g = 1.0 - abs(n(p * 2.3 + w * 2.4 + 4.0) * 2.0 - 1.0), t = f * 0.62 + g * 0.38;
      float body = 1.0 - smoothstep(0.35, 0.98, r + (0.5 - t) * 0.55); body *= smoothstep(1.0, 0.82, r) * smoothstep(ground, ground + 0.3, q.y); float left = smoothstep(k * 0.95 - 0.28, k * 0.95 + 0.1, body * (0.45 + t * 0.75));
      float heat = clamp((body * 0.62 + (t - 0.35) * 1.25) * (0.86 - k * 1.3), 0.0, 1.0);
      vec3 fire = mix(vec3(0.55, 0.06, 0.01), vec3(1.0, 0.34, 0.05), smoothstep(0.05, 0.35, heat)); fire = mix(fire, vec3(1.0, 0.72, 0.28), smoothstep(0.3, 0.6, heat)); fire = mix(fire, vec3(1.0, 0.97, 0.86), smoothstep(0.55, 0.9, heat));
      float a = body * left * (1.0 - smoothstep(0.72, 1.0, k)), hot = smoothstep(0.02, 0.4, heat);
      vec3 c = mix(vec3(0.055, 0.048, 0.042) * (0.6 + t), fire * (0.75 + heat * 1.3), hot);
      // by its own strength only once it is a screen's colour: the other way round, faint dark smoke comes out pale
      gl_FragColor = vec4(c, a * mix(0.85, 0.5, hot));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb *= a * mix(0.85, 1.0, hot);
    }`
};
/* The front of the blast: a thin bright skin, going out far faster than the fire behind it. */
const SKIN = {
  vertexShader: "varying vec3 vN, vV; void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); vV = -v.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * v; }",
  fragmentShader: "uniform vec3 color; uniform float a; varying vec3 vN, vV; void main() { float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 3.5); gl_FragColor = vec4(color, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\ngl_FragColor.rgb *= f * a; }"
};
const ballGeo = new THREE.IcosahedronGeometry(1, 3);
/* Rings that go out along a surface, or in the air facing you: a landing, a launch, a shield going. */
const PULSES = [];
let pulseI = 0;
/** A ring at a point, out to radius r in `life` seconds. (nx, ny, nz) is the surface it lies on; all zero, it faces you. */
export function pulse(x, y, z, nx, ny, nz, color, r, life) {
  const U = PULSES[pulseI++ % PULSES.length];
  U.m.position.set(x, y, z); U.face = !(nx || ny || nz);
  if (!U.face) U.m.quaternion.setFromUnitVectors(Zf, nV.set(nx, ny, nz).normalize());
  U.m.material.color.setHex(color); U.r = r; U.life = life; U.t = 0; U.m.visible = true; U.m.scale.setScalar(0.01);
}
function updatePulses(dt, camera) {
  for (const U of PULSES) {
    if (!U.m.visible) continue;
    const k = (U.t += dt) / U.life;
    if (k >= 1) { U.m.visible = false; continue; }
    if (U.face && camera) U.m.quaternion.copy(camera.quaternion);
    U.m.scale.setScalar(U.r * 2 * (1 - Math.pow(1 - k, 3)) + 0.05);
    U.m.material.opacity = (1 - k) * (1 - k);
  }
}
function blastPool() {
  const card = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < 8; i++) {
    const fire = new THREE.Mesh(card, new THREE.ShaderMaterial(Object.assign({ transparent: true, depthWrite: false, premultipliedAlpha: true, uniforms: { k: { value: 0 }, seed: { value: 0 }, ground: { value: -9 }, size: { value: 1 } } }, FIRE)));
    fire.frustumCulled = false; fire.renderOrder = 5;
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: fireTex, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    const skin = new THREE.Mesh(ballGeo, new THREE.ShaderMaterial(Object.assign({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { color: { value: new THREE.Color() }, a: { value: 0 } } }, SKIN)));
    const ring = new THREE.Mesh(card, new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    for (const o of [fire, core, skin, ring]) { o.visible = false; scene.add(o); }
    BLASTS.push({ fire, core, skin, ring, t: 9, life: 1, r: 1, kind: "" });
  }
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(card, new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
    m.visible = false; m.renderOrder = 4; scene.add(m); PULSES.push({ m, t: 0, life: 1, r: 1, face: false });
  }
  const geo = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < 24; i++) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: scorchTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    m.visible = false; scene.add(m); SCORCH.push({ m, t: 0 });
  }
  scene.add(light);
}
const nV = new THREE.Vector3(), Zf = new THREE.Vector3(0, 0, 1);
/** A blast at a point: fire, light, a ring on the ground if it is near one, smoke, sparks and a scorch. */
export function blast(x, y, z, r, kind) {
  const B = BLASTS[blastI++ % BLASTS.length];
  const flash = kind === "flash";
  B.t = 0; B.life = flash ? 0.35 : 0.95; B.r = r; B.kind = kind;
  for (const o of [B.fire, B.core, B.skin]) { o.position.set(x, y, z); o.visible = true; }
  B.fire.visible = !flash;
  B.fire.material.uniforms.seed.value = Math.random() * 90;
  B.skin.material.uniforms.color.value.setHex(flash ? 0xdfe9ff : 0xffc890);
  B.ground = -1e3;
  light.position.set(x, y + 0.5, z);
  light.color.setHex(flash ? 0xeef4ff : 0xffa24a);
  light.intensity = flash ? 420 : 160; light.distance = r * (flash ? 8 : 5); lightDim = 900;
  // the floor under it: a ring of dust along it, and a scorch on it
  ray(world(), x, y + 0.2, z, x, y - 2.2, z, TR);
  if (TR.fraction < 1) {
    const gy = y + 0.2 - TR.fraction * 2.4;
    B.ground = gy; B.fire.position.y = Math.max(y, gy + r * 0.3);
    B.ring.position.set(x, gy + 0.05, z); B.ring.visible = true; B.ring.scale.setScalar(0.1);
    if (!flash) {
      const D = SCORCH[scorchI++ % SCORCH.length];
      nV.set(TR.nx, TR.ny, TR.nz).normalize();
      D.m.position.set(TR.x, TR.y, TR.z).addScaledVector(nV, 0.01);
      D.m.quaternion.setFromUnitVectors(Zf, nV); D.m.rotateZ(Math.random() * 6.28);
      D.m.scale.setScalar(r * (0.55 + Math.random() * 0.2));
      D.m.visible = true; D.t = 20; D.m.material.opacity = 1;
    }
  } else B.ring.visible = false;
  if (flash) { fx.burst(x, y, z, 60, 0xffffff, 10); return; }
  fx.burst(x, y, z, 60, 0xffb040, 13);
  // embers: slower, redder, and still falling when the fire is out
  fx.burst(x, y, z, 36, 0xff5a18, 7, 0, 0.6, 0, 1.3);
  for (let i = 0; i < 9; i++) {
    const a = Math.random() * 6.28, d = Math.random() * r * 0.35;
    fx.puff(x + Math.cos(a) * d, y + Math.random() * 0.8, z + Math.sin(a) * d, i < 3 ? 0x3b3632 : 0x6d665e, r * (0.32 + Math.random() * 0.25), 1.4 + Math.random() * 1.2);
  }
}
function updateBlasts(dt) {
  for (const B of BLASTS) {
    if (B.t >= B.life) { B.fire.visible = B.core.visible = B.skin.visible = B.ring.visible = false; continue; }
    B.t += dt;
    const k = Math.min(1, B.t / B.life);
    // a quick bloom, then a slower burn-out: ease out on the size, the light gone first
    const grow = 1 - Math.pow(1 - k, 3);
    const F = B.fire.material.uniforms;
    F.k.value = k; F.size.value = B.r * (0.5 + 1.35 * grow);
    F.ground.value = Math.max(-9, (B.ground - B.fire.position.y) / (F.size.value * 0.5));
    B.fire.position.y += dt * 0.7;                                   // hot air goes up
    B.core.scale.setScalar(B.r * 1.1 * (1 - k * 0.5));
    B.core.material.opacity = Math.max(0, 1 - B.t * 8);
    const s = Math.min(1, B.t / 0.26);
    B.skin.visible = s < 1;
    B.skin.scale.setScalar(B.r * (0.2 + 1.25 * (1 - Math.pow(1 - s, 2)))); B.skin.material.uniforms.a.value = (1 - s) * 0.8;
    if (B.ring.visible) { const g = Math.min(1, B.t / 0.5); B.ring.scale.setScalar(B.r * 2.8 * (1 - Math.pow(1 - g, 3)) + 0.1); B.ring.material.opacity = (1 - g) * 0.8; }
  }
  light.intensity = Math.max(0, light.intensity - dt * lightDim);
  for (const D of SCORCH) if (D.m.visible) { D.t -= dt; if (D.t < 4) D.m.material.opacity = Math.max(0, D.t / 4); if (D.t <= 0) D.m.visible = false; }
}

/* ---------------------------------------------------------------
   Throwables
   --------------------------------------------------------------- */
const objs = new Map();             // throwable id -> { g, lamp, beam, kind }
const dark = new THREE.MeshStandardMaterial({ color: 0x2c3326, roughness: 0.6, metalness: 0.4 });
const steel = new THREE.MeshStandardMaterial({ color: 0x8c949e, roughness: 0.35, metalness: 0.8 });
const caseMat = new THREE.MeshStandardMaterial({ color: 0x2a2e34, roughness: 0.5, metalness: 0.5 });
const gasMat = new THREE.MeshStandardMaterial({ color: 0x9fbf2c, roughness: 0.55, metalness: 0.2 });
const beamMat = new THREE.MeshBasicMaterial({ color: 0xff2a3a, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false });
const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 12), sphGeo = new THREE.SphereGeometry(1, 12, 10), beamGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1);
function lampMat(c) { return new THREE.MeshStandardMaterial({ color: 0x111111, emissive: c, emissiveIntensity: 0, roughness: 0.3 }); }
function mesh(geo, mat, sx, sy, sz, x, y, z) { const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(x || 0, y || 0, z || 0); m.castShadow = true; return m; }
/** A model for one kind of utility: also the one held in your hand (viewmodel.js) and theirs (figures.js). */
export function utilModel(kind) {
  const g = new THREE.Group();
  let lamp = null;
  if (kind === "frag") {
    g.add(mesh(sphGeo, dark, 0.062, 0.07, 0.062));
    g.add(mesh(cylGeo, steel, 0.02, 0.035, 0.02, 0, 0.075, 0));
    g.add(mesh(cylGeo, steel, 0.006, 0.05, 0.016, 0.026, 0.06, 0));
  } else if (kind === "flash") {
    g.add(mesh(cylGeo, steel, 0.038, 0.13, 0.038));
    g.add(mesh(cylGeo, new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.4 }), 0.039, 0.025, 0.039, 0, 0.02, 0));
    g.add(mesh(cylGeo, steel, 0.015, 0.03, 0.015, 0, 0.08, 0));
  } else if (kind === "trip") {
    g.add(mesh(cylGeo, caseMat, 0.1, 0.035, 0.1));
    lamp = mesh(cylGeo, lampMat(0xff2a3a), 0.025, 0.02, 0.025, 0, 0.025, 0);
    g.add(lamp);
  } else {
    g.add(mesh(cylGeo, gasMat, 0.07, 0.14, 0.07, 0, 0.07, 0));
    g.add(mesh(cylGeo, caseMat, 0.09, 0.02, 0.09));
    lamp = mesh(sphGeo, lampMat(0x8dff3a), 0.02, 0.02, 0.02, 0, 0.15, 0);
    g.add(lamp);
  }
  return { g, lamp };
}
const UP = new THREE.Vector3(0, 1, 0), tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
function updateThrowables(dt, alpha) {
  const seen = new Set();
  const t = performance.now() / 1000;
  for (const th of S.throwables || []) {
    if (th.done) continue;
    seen.add(th.id);
    let o = objs.get(th.id);
    if (!o) {
      const m = utilModel(th.kind);
      o = { g: m.g, lamp: m.lamp, beam: null, kind: th.kind, spin: new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9) };
      if (th.kind === "trip") { o.beam = new THREE.Mesh(beamGeo, beamMat); o.beam.matrixAutoUpdate = false; o.beam.frustumCulled = false; o.beam.visible = false; scene.add(o.beam); }
      scene.add(o.g); objs.set(th.id, o);
    }
    o.g.position.set(th.px + (th.x - th.px) * alpha, th.py + (th.y - th.py) * alpha, th.pz + (th.z - th.pz) * alpha);
    if (th.stuck) o.g.quaternion.setFromUnitVectors(UP, tmpV.set(th.nx, th.ny, th.nz));
    else if (!th.resting) { o.g.rotation.x += o.spin.x * dt; o.g.rotation.y += o.spin.y * dt; o.g.rotation.z += o.spin.z * dt; }
    // a mine's light: off while it arms, then a slow blink; a grenade's fuse has none
    const U = UTILS[th.kind];
    if (o.lamp) o.lamp.material.emissiveIntensity = th.stuck ? (th.armed || th.t >= U.arm ? (Math.sin(t * 6 + th.id) > 0.2 ? 4 : 0.6) : 0.3) : 0;
    if (o.beam) {
      const on = th.stuck && (th.armed || th.t >= U.arm);
      o.beam.visible = on;
      if (on) {
        const len = beamOf(th);
        o.beam.matrix.compose(tmpV.set(th.x + th.nx * len / 2, th.y + th.ny * len / 2, th.z + th.nz * len / 2), tmpQ.setFromUnitVectors(UP, nV.set(th.nx, th.ny, th.nz)), new THREE.Vector3(0.006, len, 0.006));
        o.beam.material.opacity = 0.55 + Math.sin(t * 20) * 0.1;
      }
    }
  }
  for (const [id, o] of objs) if (!seen.has(id)) { o.g.removeFromParent(); if (o.beam) o.beam.removeFromParent(); objs.delete(id); }
}

/* ---------------------------------------------------------------
   Gas
   --------------------------------------------------------------- */
const clouds = new Map();           // cloud id -> { sprites: [{ s, a, d, h, sp }] }
const gasSpriteMat = () => new THREE.SpriteMaterial({ map: smokeTex, color: 0x9fd23a, transparent: true, depthWrite: false, opacity: 0 });
function updateClouds(dt) {
  const seen = new Set();
  for (const c of S.clouds || []) {
    seen.add(c.id);
    let C = clouds.get(c.id);
    if (!C) {
      C = { sprites: [] };
      for (let i = 0; i < 18; i++) {
        const s = new THREE.Sprite(gasSpriteMat());
        scene.add(s);
        C.sprites.push({ s, a: Math.random() * 6.28, d: Math.sqrt(Math.random()), h: Math.random(), sp: (Math.random() - 0.5) * 0.6, size: 1.6 + Math.random() * 1.6 });
      }
      clouds.set(c.id, C);
    }
    // rolls out over a second, hangs, and thins away over its last two
    const grow = Math.min(1, 0.35 + c.t * 1.2), fade = Math.min(1, (c.life - c.t) / 2, c.t * 3);
    for (const P of C.sprites) {
      P.a += P.sp * dt;
      const r = c.r * grow * P.d;
      P.s.position.set(c.x + Math.cos(P.a) * r, c.y - 0.5 + P.h * c.r * 0.7 * grow, c.z + Math.sin(P.a) * r);
      P.s.scale.setScalar(P.size * (0.6 + grow * 0.6));
      P.s.material.opacity = 0.38 * fade;
      P.s.material.rotation += P.sp * dt;
    }
  }
  for (const [id, C] of clouds) if (!seen.has(id)) { for (const P of C.sprites) { P.s.removeFromParent(); P.s.material.dispose(); } clouds.delete(id); }
}

/* ---------------------------------------------------------------
   Wall rides and slides: sparks off the wall where the shoulder meets it, dust off the floor
   --------------------------------------------------------------- */
let sparkAcc = 0;
function updateRides(dt) {
  sparkAcc += dt;
  if (sparkAcc < 1 / 40) return;
  sparkAcc = 0;
  for (const a of S.actors) {
    const b = a.body;
    if (!a.alive || !a.heard) continue;
    // a slide on dry floor drags dust up behind it, and at speed a spark or two off the boots
    if (b.sliding && b.onGround && !b.wallSlide && !fx.wet(b.x, b.y, b.z)) {
      const v = Math.hypot(b.vx, b.vz);
      if (v > 4 && Math.random() < 0.45) fx.puff(b.x - b.vx / v * 0.35 + (Math.random() - 0.5) * 0.4, b.y + 0.1, b.z - b.vz / v * 0.35 + (Math.random() - 0.5) * 0.4, 0xa39b8e, 0.45 + v * 0.03, 0.7);
      if (v > 8 && Math.random() < 0.35) fx.burst(b.x, b.y + 0.04, b.z, 2, 0xffb860, 3.5, -b.vx / v, 0.5, -b.vz / v);
    }
    if (!b.wallSlide) continue;
    const x = b.x - b.wsnx * 0.42, z = b.z - b.wsnz * 0.42;
    fx.burst(x, b.y + 0.35 + Math.random() * 0.4, z, 3, Math.random() < 0.5 ? 0xffc060 : 0xfff0c0, 3);
    if (Math.random() < 0.25) fx.puff(x, b.y + 0.2, z, 0x9a948a, 0.3, 0.5);
  }
}

/* ---------------------------------------------------------------
   Wiring
   --------------------------------------------------------------- */
export function initWorldFx(sc, helpers) {
  scene = sc; fx = helpers;
  textures();
  blastPool();
  on("explosion", (e) => blast(e.x, e.y, e.z, e.r, e.weapon));
  on("flashbang", (e) => blast(e.x, e.y, e.z, 3, "flash"));
  initShieldFx(sc, Object.assign({ pulse, glow }, helpers));
  on("move", (a, ev) => {
    const b = a.body;
    if (!a.heard) return;
    if (ev === "land" && b.landSpeed > 8 && !fx.wet(b.x, b.y, b.z)) {
      // a heavy landing: dust thrown out all round
      const k = Math.min(1, b.landSpeed / 18);
      for (let i = 0; i < 9; i++) { const t = i / 9 * 6.28 + Math.random() * 0.4; fx.puff(b.x + Math.cos(t) * 0.55, b.y + 0.1, b.z + Math.sin(t) * 0.55, 0xa39b8e, 0.5 + k * 0.6, 0.6 + k * 0.4, Math.cos(t) * 2.6 * k, Math.sin(t) * 2.6 * k); }
    } else if (ev === "pad") {
      pulse(b.x, b.y + 0.1, b.z, 0, 1, 0, 0x6dffa0, 2.8, 0.45); pulse(b.x, b.y + 0.9, b.z, 0, 1, 0, 0x6dffa0, 1.5, 0.35);
      fx.burst(b.x, b.y + 0.1, b.z, 26, 0x6dffa0, 9, 0, 1, 0); glow(b.x, b.y + 0.6, b.z, 0x6dffa0, 30, 9);
    } else if (ev === "lunge") {
      const d = b.lungeDir;
      pulse(b.x, b.y + 0.9, b.z, d[0], d[1], d[2], 0xbfe6ff, 1.7, 0.35);
      fx.burst(b.x, b.y + 0.5, b.z, 12, 0xbfe6ff, 7, -d[0], -d[1], -d[2]);
    } else if (ev === "walljump") for (let i = 0; i < 4; i++) fx.puff(b.x, b.y + 0.3 + Math.random() * 0.5, b.z, 0xa39b8e, 0.4, 0.5);
  });
  // somebody arrives: a ring on the floor and a few motes going up, in their colour
  on("spawn", (a) => { const b = a.body; pulse(b.x, b.y + 0.06, b.z, 0, 1, 0, a.color, 1.8, 0.6); fx.burst(b.x, b.y + 0.2, b.z, 14, a.color, 5, 0, 1, 0); });
  on("quit", () => { for (const [id, o] of objs) { o.g.removeFromParent(); if (o.beam) o.beam.removeFromParent(); objs.delete(id); } });
}
export function updateWorldFx(dt, alpha, camera) {
  updateBlasts(dt);
  updatePulses(dt, camera);
  if (S.mode === "play") updateShieldFx(dt); else idleShieldFx(dt);
  updateThrowables(dt, alpha);
  updateClouds(dt);
  updateRides(dt);
}
