/* render.js — the shaft in 3D, drawn with Three.js, and a 2D canvas over it
 * for everything that has to be read: the life left in every box, damage
 * numbers, banners, lightning.
 *
 * The camera looks into the shaft from the front, as if the earth had been
 * cut away: the back wall and both side walls are lit by the ball itself —
 * it is the only warm light down there — and either side of the shaft the
 * cut face of the rock fills a wide screen. sim.js is flat (x right, y
 * down, metres); world X = x - W/2, world Y = -y, and boxes have depth.
 *
 * The setup is Ballzooka's (ballzooka/js/render.js), which is Bloomworks':
 * the same vendored three r160, ACES tone mapping, an UnrealBloomPass that
 * makes anything emissive bleed light, and a quality switch. The textures
 * are packed the way Longlight's are (colour, OpenGL normal, ARM), and the
 * HD set is swapped in the way Longlight swaps its Full set: the packed
 * maps stand in until the larger ones arrive. Reflections come from Hacks'
 * vendored RoomEnvironment.
 *
 * Boxes are InstancedMeshes, one per surface, so a screen of boxes is a
 * dozen draw calls; debris, sparks and the trail are instanced too. Nothing
 * here changes a number — it reads `g` and the events sim.js leaves. */

import * as THREE from "three";
import { EffectComposer } from "../vendor/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "../vendor/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "../vendor/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "../vendor/jsm/postprocessing/OutputPass.js";
import { RoomEnvironment } from "../vendor/jsm/environments/RoomEnvironment.js";
import { W, R, ROW_H, boxes, isBossRow } from "./sim.js";
import { BIOMES, BIOME_M, biomeAt, SKINS } from "./data.js";
import { fmt } from "./fmt.js";

const BD = 1.15, BACK_Z = -0.85, FRONT_Z = 2.4, CH = 10, TILE = 3.2;
const X = (x) => x - W / 2, Y = (y) => -y;

/* ---------- quality ----------
   Low is an old phone: no bloom, no shadows, one pixel per CSS pixel.
   Medium adds the glow; High adds shadows, the 1k textures and glass that
   refracts; Ultra holds nothing back — every pixel the screen has, four
   samples at the edges, 2k shadows, the most debris. */
export const Q = {
  low: { dpr: 1, bloom: false, shadow: 0, hd: false, aniso: 2, sparks: 160, debris: 140, motes: 50, trail: 8, glass: false, samples: 0 },
  medium: { dpr: 1.5, bloom: true, shadow: 0, hd: false, aniso: 4, sparks: 420, debris: 320, motes: 140, trail: 14, glass: false, samples: 0 },
  high: { dpr: 2, bloom: true, shadow: 1024, hd: true, aniso: 8, sparks: 800, debris: 640, motes: 240, trail: 20, glass: true, samples: 0 },
  ultra: { dpr: 3, bloom: true, shadow: 2048, hd: true, aniso: 16, sparks: 1400, debris: 1200, motes: 380, trail: 28, glass: true, samples: 4 }
};
const MAXP = 1400, MAXD = 1200, MAXT = 28;

let renderer, scene, camera, composer, bloom, hemi, key, ballLight, blastLight, ov, octx, pmrem;
let vw = 1, vh = 1, dpr = 1, quality = "medium", motion = true, numbers = true, showFps = false;
let camY = 0, shake = 0, time = 0, fpsAcc = 0, fpsN = 0, fps = 60, fpsShown = 60;
let skinId = "ember";
const tmpV = new THREE.Vector3(), tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color(), tmpE = new THREE.Euler();

/* ---------- textures ---------- */
export const TEXTURES = ["roots", "crate", "mossy_wall", "slate", "mine_rock", "rust", "volcanic", "basalt", "marble_wall", "marble", "gold_plate", "sandstone", "lava", "ice"];
const NO_HD = new Set(["ice"]);
export const TEXTURE_FILES = TEXTURES.flatMap((n) => [n, n + "_n", n + "_arm"].map((f) => "assets/textures/" + f + ".webp")).concat(["assets/textures/lava_e.webp", "assets/textures/lava_seam.webp"]);
const TX = {};
const users = new Map(); // texture name -> [{ mat, slot }]
let hdWanted = false, hdJob = 0, loadedN = 0, totalN = 0, onProgress = null;
const loader = new THREE.TextureLoader();
function load(url, srgb, cb) {
  totalN++;
  const t = loader.load(url, () => { loadedN++; if (onProgress) onProgress(loadedN / totalN); if (cb) cb(t); }, undefined, () => { loadedN++; if (onProgress) onProgress(loadedN / totalN); });
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = Q[quality].aniso;
  return t;
}
function loadTextures() {
  for (const n of TEXTURES) {
    const p = "assets/textures/" + n;
    TX[n] = { c: load(p + ".webp", true), n: load(p + "_n.webp", false), arm: load(p + "_arm.webp", false) };
  }
  TX.lava.e = load("assets/textures/lava_e.webp", true);
  // ambientCG's emission glows almost everywhere — right for a ball of
  // magma, a red wash on a wall. The seams are the lowest tenth of its
  // height map, so only the cracks in the rock glow.
  TX.lava.seam = load("assets/textures/lava_seam.webp", true);
}
function use(name, slot, mat) {
  if (!users.has(name)) users.set(name, []);
  users.get(name).push({ mat, slot });
}
/* High and Ultra fetch the 1k colour and normal maps the first time they
   are chosen; the packed ones stay on screen until each arrives, and come
   back the moment the setting drops. */
function swapHD(on) {
  if (on === hdWanted) return;
  hdWanted = on;
  const job = ++hdJob;
  for (const n of TEXTURES) {
    if (NO_HD.has(n)) continue;
    for (const [k, suf, srgb] of [["c", "", true], ["n", "_n", false]]) {
      const apply = (t) => {
        if (job !== hdJob) return;
        for (const u of users.get(n) || []) if (u.slot === k) { u.mat[u.slot === "c" ? "map" : "normalMap"] = t; u.mat.needsUpdate = true; }
      };
      if (!on) { apply(TX[n][k]); continue; }
      const t = loader.load("assets/textures/hd/" + n + suf + ".webp", () => apply(t));
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = Q[quality].aniso;
    }
  }
}

/* A surface from a packed set: colour, normal, and the ARM map read three
   ways at once (occlusion, roughness, metalness). */
function pbr(name, o) {
  o = o || {};
  const t = TX[name];
  const m = new THREE.MeshStandardMaterial({
    map: t.c, normalMap: t.n, aoMap: t.arm, roughnessMap: t.arm, metalnessMap: t.arm,
    color: o.color || "#ffffff", roughness: o.rough != null ? o.rough : 1, metalness: o.metal != null ? o.metal : 1,
    envMapIntensity: o.env != null ? o.env : 0.25
  });
  m.normalScale.set(o.ns || 1, o.ns || 1);
  if (o.emissive) { m.emissive = new THREE.Color(o.emissive); m.emissiveIntensity = o.ei || 1; if (o.emap) m.emissiveMap = TX.lava[o.emap]; }
  use(name, "c", m); use(name, "n", m);
  return m;
}

/* ---------- drawn textures: TNT, runes, cracks, sparks, signs ---------- */
function canvasTex(w, h, draw, srgb) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function tntTexture() {
  return canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = "#b3261e"; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { x.fillStyle = "rgba(0,0,0," + (Math.random() * 0.12) + ")"; x.fillRect(0, Math.random() * h, w, 2 + Math.random() * 6); }
    const band = (y) => { x.save(); x.beginPath(); x.rect(0, y, w, 34); x.clip(); x.fillStyle = "#f2c230"; x.fillRect(0, y, w, 34); x.fillStyle = "#1a1a1a"; for (let i = -2; i < 12; i++) { x.beginPath(); x.moveTo(i * 30, y + 34); x.lineTo(i * 30 + 15, y + 34); x.lineTo(i * 30 + 49, y); x.lineTo(i * 30 + 34, y); x.fill(); } x.restore(); };
    band(14); band(h - 48);
    x.font = "900 86px Impact, 'Arial Black', sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
    x.lineWidth = 10; x.strokeStyle = "#2a0503"; x.strokeText("TNT", w / 2, h / 2 + 4);
    x.fillStyle = "#fff6e0"; x.fillText("TNT", w / 2, h / 2 + 4);
  });
}
function runeTexture() {
  return canvasTex(512, 128, (x, w, h) => {
    x.fillStyle = "#000"; x.fillRect(0, 0, w, h);
    x.strokeStyle = "#fff"; x.lineWidth = 4; x.shadowColor = "#fff"; x.shadowBlur = 10;
    const glyph = (cx) => {
      x.beginPath(); x.arc(cx, h / 2, 34, 0, Math.PI * 2); x.stroke();
      for (let i = 0; i < 3; i++) { const a = Math.random() * Math.PI * 2, b = a + 1 + Math.random() * 2; x.beginPath(); x.moveTo(cx + Math.cos(a) * 34, h / 2 + Math.sin(a) * 34); x.lineTo(cx + Math.cos(b) * 12, h / 2 + Math.sin(b) * 12); x.stroke(); }
    };
    for (let i = 0; i < 5; i++) glyph(52 + i * 102);
    x.fillStyle = "#fff"; x.fillRect(0, 4, w, 3); x.fillRect(0, h - 7, w, 3);
  });
}
function crackTexture(stage) {
  return canvasTex(256, 256, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    x.strokeStyle = "rgba(10,6,4,.92)"; x.lineCap = "round";
    const branch = (px, py, a, len, wid, depth) => {
      x.lineWidth = wid; x.beginPath(); x.moveTo(px, py);
      let cx = px, cy = py;
      for (let i = 0; i < 6; i++) { a += (Math.random() - 0.5) * 0.9; cx += Math.cos(a) * len / 6; cy += Math.sin(a) * len / 6; x.lineTo(cx, cy); }
      x.stroke();
      if (depth > 0) for (let k = 0; k < 2; k++) if (Math.random() < 0.7) branch(cx, cy, a + (Math.random() - 0.5) * 2, len * 0.6, wid * 0.6, depth - 1);
    };
    const n = stage === 1 ? 2 : 4;
    for (let i = 0; i < n; i++) branch(w / 2 + (Math.random() - 0.5) * 40, h / 2 + (Math.random() - 0.5) * 40, Math.random() * Math.PI * 2, 90 + stage * 30, 3 + stage, stage + 1);
  });
}
function dotTexture() {
  return canvasTex(64, 64, (x, w) => {
    const gr = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.35, "rgba(255,255,255,.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = gr; x.fillRect(0, 0, w, w);
  });
}
const signCache = new Map();
function signTexture(m) {
  if (signCache.has(m)) return signCache.get(m);
  const t = canvasTex(256, 96, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    x.font = "800 54px ui-monospace, 'JetBrains Mono', monospace"; x.textAlign = "center"; x.textBaseline = "middle";
    x.fillStyle = "rgba(255,240,220,.85)"; x.fillText(m + " m", w / 2, h / 2);
    x.fillRect(16, h - 12, w - 32, 3);
  });
  signCache.set(m, t);
  return t;
}

/* ---------- materials ---------- */
const MAT = {};
let crackMats = [], rune;
function buildMaterials() {
  // walls: the cut face either side is the same rock, darker, a section through the earth
  for (const b of BIOMES) {
    if (MAT["wall:" + b.wall]) continue;
    const emissive = b.id === "magma" ? { emissive: "#ff6a20", ei: 1.6, emap: "seam" } : {};
    MAT["wall:" + b.wall] = pbr(b.wall, Object.assign({ env: 0.12, ns: 1.4 }, emissive));
    MAT["face:" + b.wall] = pbr(b.wall, Object.assign({ env: 0.05, color: "#6f665e" }, b.id === "magma" ? { emissive: "#ff5a18", ei: 1.2, emap: "seam" } : {}));
  }
  const box = (k, name, o) => { MAT["box:" + k] = pbr(name, Object.assign({ env: 0.3 }, o)); };
  box("crate", "crate", { color: "#e8d2b4" });
  box("slate", "slate", {});
  box("rust", "rust", { env: 0.9 });
  box("sandstone", "sandstone", {});
  box("marble", "marble", { env: 0.6, rough: 0.6 });
  box("basalt", "basalt", { emissive: "#ff6a20", ei: 1.8, emap: "seam" });
  box("gold", "gold_plate", { color: "#ffc23a", env: 1.4, rough: 0.45 });
  // Pure metal in a dark shaft reflects only darkness and reads as brown;
  // gold here is part metal with a little warmth of its own, through its
  // own plate texture so the pattern still shows.
  { const m = MAT["box:gold"]; m.metalnessMap = null; m.metalness = 0.55; m.emissive = new THREE.Color("#ffa41c"); m.emissiveIntensity = 0.35; m.emissiveMap = TX.gold_plate.c; }
  MAT["box:ice"] = new THREE.MeshPhysicalMaterial({ map: TX.ice.c, normalMap: TX.ice.n, color: "#cfe8ff", roughness: 0.15, metalness: 0, transmission: 0, thickness: 1, ior: 1.31, envMapIntensity: 0.8, transparent: true, opacity: 0.9, emissive: new THREE.Color("#2a6aa8"), emissiveIntensity: 0.25 });
  use("ice", "c", MAT["box:ice"]); use("ice", "n", MAT["box:ice"]);
  MAT["box:crystal"] = new THREE.MeshPhysicalMaterial({ color: "#9fe8ff", roughness: 0.05, metalness: 0, transmission: 0, thickness: 1.2, ior: 1.7, iridescence: 0.6, envMapIntensity: 1.4, emissive: new THREE.Color("#2b8cff"), emissiveIntensity: 0.9, transparent: true, opacity: 0.92 });
  const tnt = new THREE.MeshStandardMaterial({ map: tntTexture(), normalMap: TX.crate.n, roughness: 0.75, metalness: 0, envMapIntensity: 0.2, emissive: new THREE.Color("#ff2a10"), emissiveIntensity: 0.12 });
  use("crate", "n", tnt);
  MAT["box:tnt"] = tnt;
  rune = runeTexture();
  crackMats = [1, 2, 3].map((s) => new THREE.MeshBasicMaterial({ map: crackTexture(s), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
}
function boxMatKey(type, biome) {
  const b = BIOMES[biome % BIOMES.length];
  switch (type) {
    case "box": return b.box === "ice" ? "ice" : b.box;
    case "hard": return b.hard;
    case "iron": return "rust";
    case "gold": return "gold";
    case "tnt": return "tnt";
    case "crystal": return "crystal";
    case "ice": return "ice";
    default: return b.hard;
  }
}
/* What a box sounds like and what its pieces look like, by its surface. */
export const SURFACE = { crate: "wood", slate: "stone", rust: "metal", sandstone: "stone", marble: "stone", basalt: "stone", gold: "metal", ice: "ice", crystal: "glass", tnt: "wood" };
const CHIP = { crate: "#8a6a48", slate: "#6b6b6e", rust: "#8a5a33", sandstone: "#c9b28c", marble: "#e8ddd0", basalt: "#2d2626", gold: "#ffcc55", ice: "#bfe4ff", crystal: "#8fe3ff", tnt: "#c23020" };
export const surfaceOf = (type, biome) => boxMatKey(type, biome);

/* ---------- the stage ---------- */
const unitBox = new THREE.BoxGeometry(1, 1, 1), sphere = new THREE.SphereGeometry(1, 40, 28);
const boxIM = {}, crackIM = [];
let chunks = [], signs = [], boss = null, ball, ballMat = {}, drones, temps, trail, debris, sparks, motes, rings = [], laser;
const BOX_CAP = 260;

function wallGeom(w, h, uvW, uvH) {
  const gm = new THREE.PlaneGeometry(w, h);
  const uv = gm.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uvW, uv.getY(i) * uvH);
  return gm;
}
function buildStage() {
  // A chunk is CH metres of shaft: the back wall, two sides, and the cut face either side.
  const D = FRONT_Z - BACK_Z, OUT = 40;
  const gBack = wallGeom(W, CH, W / TILE, CH / TILE), gSide = wallGeom(D, CH, D / TILE, CH / TILE), gFace = wallGeom(OUT, CH, OUT / TILE, CH / TILE);
  for (let i = 0; i < 6; i++) {
    const grp = new THREE.Group();
    const back = new THREE.Mesh(gBack); back.position.set(0, 0, BACK_Z);
    const left = new THREE.Mesh(gSide); left.rotation.y = Math.PI / 2; left.position.set(-W / 2, 0, BACK_Z + D / 2);
    const right = new THREE.Mesh(gSide); right.rotation.y = -Math.PI / 2; right.position.set(W / 2, 0, BACK_Z + D / 2);
    const fl = new THREE.Mesh(gFace); fl.position.set(-W / 2 - OUT / 2, 0, FRONT_Z);
    const fr = new THREE.Mesh(gFace); fr.position.set(W / 2 + OUT / 2, 0, FRONT_Z);
    for (const m of [back, left, right]) m.receiveShadow = true;
    grp.add(back, left, right, fl, fr);
    grp.userData = { idx: null, walls: [back, left, right], faces: [fl, fr] };
    scene.add(grp);
    chunks.push(grp);
  }
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.9), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.6 }));
    s.userData.m = null; s.visible = false; scene.add(s); signs.push(s);
  }
  for (const k of Object.keys(MAT)) if (k.startsWith("box:")) {
    const im = new THREE.InstancedMesh(unitBox, MAT[k], BOX_CAP);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.setColorAt(0, new THREE.Color(1, 1, 1));
    im.castShadow = true; im.receiveShadow = true; im.count = 0; im.frustumCulled = false;
    scene.add(im); boxIM[k.slice(4)] = im;
  }
  for (const m of crackMats) { const im = new THREE.InstancedMesh(unitBox, m, BOX_CAP); im.count = 0; im.frustumCulled = false; scene.add(im); crackIM.push(im); }
  boss = new THREE.Mesh(unitBox, MAT["box:slate"]); boss.castShadow = boss.receiveShadow = true; boss.visible = false; scene.add(boss);
  const bossRunes = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: rune, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: "#ff9a5a" }));
  boss.userData.runes = bossRunes; scene.add(bossRunes); bossRunes.visible = false;

  ball = new THREE.Mesh(sphere); ball.castShadow = true; scene.add(ball);
  const dm = new THREE.MeshStandardMaterial({ color: "#fff", emissive: new THREE.Color("#7fd8ff"), emissiveIntensity: 1.4, roughness: 0.3, metalness: 0.2 });
  drones = new THREE.InstancedMesh(sphere, dm, 8); drones.count = 0; drones.frustumCulled = false; scene.add(drones);
  temps = new THREE.InstancedMesh(sphere, new THREE.MeshStandardMaterial({ color: "#d8ffe6", emissive: new THREE.Color("#3dff86"), emissiveIntensity: 1.6, roughness: 0.25 }), 12); temps.count = 0; temps.frustumCulled = false; scene.add(temps);
  trail = new THREE.InstancedMesh(sphere, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.3 }), MAXT);
  trail.setColorAt(0, new THREE.Color(1, 1, 1)); trail.count = 0; trail.frustumCulled = false; scene.add(trail);
  debris = new THREE.InstancedMesh(unitBox, new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0.1, envMapIntensity: 0.3 }), MAXD);
  debris.setColorAt(0, new THREE.Color(1, 1, 1)); debris.count = 0; debris.castShadow = true; debris.frustumCulled = false; scene.add(debris);
  debris.userData.list = [];
  const pg = new THREE.BufferGeometry();
  pg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAXP * 3), 3));
  pg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(MAXP * 3), 3));
  sparks = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.22, map: dotTexture(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  sparks.frustumCulled = false; sparks.userData.list = []; scene.add(sparks);
  const mg = new THREE.BufferGeometry();
  mg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(400 * 3), 3));
  motes = new THREE.Points(mg, new THREE.PointsMaterial({ size: 0.07, map: dotTexture(), color: "#ffe2b8", transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  motes.frustumCulled = false; motes.userData.p = []; scene.add(motes);
  for (let i = 0; i < 6; i++) {
    const r = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    r.visible = false; r.userData.t = 0; scene.add(r); rings.push(r);
  }
  laser = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 16, 1, true), new THREE.MeshBasicMaterial({ color: "#ff4d7a", transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
  laser.visible = false; scene.add(laser);
}

/* ---------- the ball's skins ---------- */
function skinMaterial(id) {
  if (ballMat[id]) return ballMat[id];
  let m;
  switch (id) {
    case "chrome": m = new THREE.MeshStandardMaterial({ color: "#ffffff", metalness: 1, roughness: 0.06, envMapIntensity: 1.6 }); break;
    case "marble": m = new THREE.MeshPhysicalMaterial({ map: TX.marble.c, normalMap: TX.marble.n, color: "#fff", roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1 }); break;
    case "gold": m = new THREE.MeshStandardMaterial({ map: TX.gold_plate.c, normalMap: TX.gold_plate.n, color: "#ffcf5a", metalness: 1, roughness: 0.28, envMapIntensity: 1.6 }); break;
    case "magma": m = new THREE.MeshStandardMaterial({ map: TX.lava.c, normalMap: TX.lava.n, emissiveMap: TX.lava.e, emissive: new THREE.Color("#ff6a1a"), emissiveIntensity: 2.2, roughness: 0.7 }); break;
    case "glass": m = new THREE.MeshPhysicalMaterial({ color: "#e6f7ff", roughness: 0.02, transmission: 1, thickness: 0.6, ior: 1.5, envMapIntensity: 1.5, iridescence: 0.4, transparent: true, opacity: 0.95, emissive: new THREE.Color("#3aa8ff"), emissiveIntensity: 0.25 }); break;
    case "void": m = new THREE.MeshPhysicalMaterial({ color: "#07040c", metalness: 0.8, roughness: 0.18, clearcoat: 1, emissive: new THREE.Color("#4b12a0"), emissiveIntensity: 0.9, envMapIntensity: 1.2 }); break;
    default: m = new THREE.MeshStandardMaterial({ color: "#ffd9b0", emissive: new THREE.Color("#ff7a1a"), emissiveIntensity: 1.7, roughness: 0.35 });
  }
  m.userData.ei = m.emissiveIntensity || 0;
  ballMat[id] = m;
  return m;
}
export function setSkin(id) {
  skinId = SKINS[id] ? id : "ember";
  if (ball) ball.material = skinMaterial(skinId);
}

/* ---------- setup ---------- */
export function init(canvas, overlay, progress) {
  onProgress = progress;
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene();
  scene.background = new THREE.Color("#120c08");
  scene.fog = new THREE.Fog("#120c08", 14, 40);
  pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  camera = new THREE.PerspectiveCamera(42, 1, 0.3, 120);
  hemi = new THREE.HemisphereLight("#ffe7cc", "#2a1a10", 0.55);
  key = new THREE.DirectionalLight("#fff1dc", 0.9);
  key.shadow.camera.left = -8; key.shadow.camera.right = 8; key.shadow.camera.top = 12; key.shadow.camera.bottom = -12; key.shadow.camera.near = 1; key.shadow.camera.far = 40;
  key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02;
  ballLight = new THREE.PointLight("#ffb36b", 60, 18, 1.6);
  blastLight = new THREE.PointLight("#ff8a3d", 0, 14, 1.6);
  scene.add(hemi, key, key.target, ballLight, blastLight);
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.7, 0.45, 0.82);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  ov = overlay; octx = ov.getContext("2d");
  loadTextures();
  buildMaterials();
  buildStage();
  setSkin(skinId);
  resize();
  window.addEventListener("resize", resize);
  window.addEventListener("orientationchange", () => setTimeout(resize, 200));
}
export function setQuality(q) {
  quality = Q[q] ? q : "medium";
  if (!renderer) return;
  const c = Q[quality];
  renderer.shadowMap.enabled = c.shadow > 0;
  key.castShadow = c.shadow > 0;
  if (c.shadow) { key.shadow.mapSize.set(c.shadow, c.shadow); if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; } }
  bloom.enabled = c.bloom;
  for (const rt of [composer.renderTarget1, composer.renderTarget2]) if (rt.samples !== c.samples) { rt.samples = c.samples; rt.dispose(); }
  // Glass that refracts costs a second render of the scene; below High it is frosted instead.
  for (const k of ["box:ice", "box:crystal"]) MAT[k].transmission = c.glass ? (k === "box:ice" ? 0.6 : 0.85) : 0;
  if (ballMat.glass) ballMat.glass.transmission = c.glass ? 1 : 0;
  const aniso = Math.min(c.aniso, renderer.capabilities.getMaxAnisotropy());
  for (const n in TX) for (const k in TX[n]) { const t = TX[n][k]; if (t.anisotropy !== aniso) { t.anisotropy = aniso; t.needsUpdate = true; } }
  swapHD(c.hd);
  scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
  resize();
}
export const getQuality = () => quality;
export function setMotion(v) { motion = !!v; }
export function setNumbers(v) { numbers = !!v; }
export function setFps(v) { showFps = !!v; }
export function resize() {
  if (!renderer) return;
  vw = Math.max(1, window.innerWidth); vh = Math.max(1, window.innerHeight);
  dpr = Math.min(Q[quality].dpr, window.devicePixelRatio || 1);
  renderer.setPixelRatio(dpr);
  renderer.setSize(vw, vh, false);
  composer.setPixelRatio(dpr);
  composer.setSize(vw, vh);
  bloom.resolution.set(vw / 2, vh / 2);
  camera.aspect = vw / vh;
  camera.updateProjectionMatrix();
  ov.width = Math.round(vw * dpr); ov.height = Math.round(vh * dpr);
  ov.style.width = vw + "px"; ov.style.height = vh + "px";
}

/* The camera backs off until the shaft's full width fits a phone held
   upright with a margin, and on a wide screen until at least ~15 m of
   shaft show top to bottom; the cut rock fills the sides. */
function camDistance() {
  const vf = THREE.MathUtils.degToRad(camera.fov) / 2;
  const hf = Math.atan(Math.tan(vf) * camera.aspect);
  const dW = (W + 1.3) / 2 / Math.tan(hf);
  const dH = 15.5 / 2 / Math.tan(vf);
  return Math.max(dW, dH) + FRONT_Z - 0.6;
}

/* ---------- events into effects ---------- */
const texts = [];
let banner = null, flash = 0, flashColor = "255,255,255", bossBar = null, zaps = [];
function burst(x, y, color, n, speed, life, up) {
  const L = sparks.userData.list, cap = Q[quality].sparks;
  tmpC.set(color);
  for (let i = 0; i < n && L.length < cap; i++) {
    const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random() * 0.9);
    L.push({ x, y, z: (Math.random() - 0.3) * BD, vx: Math.cos(a) * s, vy: Math.sin(a) * s + (up || 0), vz: (Math.random() - 0.3) * s * 0.6, life, t: life, r: tmpC.r, g: tmpC.g, b: tmpC.b });
  }
}
function chips(x, y, w, h, color, n) {
  const L = debris.userData.list, cap = Q[quality].debris;
  for (let i = 0; i < n && L.length < cap; i++) {
    L.push({ x: x + (Math.random() - 0.5) * w, y: y + (Math.random() - 0.5) * h, z: (Math.random() - 0.5) * BD, vx: (Math.random() - 0.5) * 9, vy: Math.random() * 7 + 1, vz: Math.random() * 5, rx: Math.random() * 6, ry: Math.random() * 6, s: 0.08 + Math.random() * 0.22, life: 1.4 + Math.random(), color: new THREE.Color(color).multiplyScalar(0.7 + Math.random() * 0.5) });
  }
}
function ring(x, y, r, color, dur) {
  const m = rings.find((q) => !q.visible) || rings[0];
  m.visible = true; m.position.set(X(x), Y(y), 0.6); m.userData = { t: 0, dur: dur || 0.45, r }; m.material.color.set(color);
}
export function say(title, sub, color) { banner = { title, sub: sub || "", color: color || "#fff", t: 0 }; }
function text(x, y, s, color, size, life) {
  if (texts.length > 50) texts.shift();
  texts.push({ x, y, s, color, size: size || 16, t: 0, life: life || 0.9, vx: (Math.random() - 0.5) * 0.6 });
}
let dmgAcc = new Map();
export function feed(evs, g) {
  const biome = g.biome;
  for (const e of evs) {
    switch (e.type) {
      case "dmg":
        if (e.src === "crit") text(e.x, e.y, fmt(e.v) + "!", "#ffd23f", 22, 1);
        else if (e.src === "zap" || e.src === "shock" || e.src === "tnt" || e.src === "laser" || e.src === "after") { const k = Math.round(e.x * 3) + ":" + Math.round(e.y * 3); dmgAcc.set(k, { x: e.x, y: e.y, v: (dmgAcc.get(k) || { v: 0 }).v + e.v }); }
        else if (Math.random() < 0.5) text(e.x, e.y, fmt(e.v), "#fff", 14, 0.7);
        break;
      case "hit":
        burst(e.x, e.y + R * 0.8, e.crit ? "#ffd23f" : "#ffe0b0", e.crit ? 14 : 5, e.crit ? 7 : 4, 0.35, 2);
        if (e.crit && motion) shake = Math.max(shake, 0.12);
        break;
      case "break": {
        const key2 = boxMatKey(e.kind, biomeAt(e.y));
        chips(e.x, e.y, e.w, e.h, CHIP[key2] || "#888", e.kind === "boss" ? 60 : 12);
        burst(e.x, e.y, e.kind === "gold" ? "#ffd23f" : e.kind === "crystal" ? "#7fe0ff" : "#ffcf9a", e.kind === "boss" ? 80 : 14, 6, 0.6, 1);
        text(e.x, e.y, "+" + fmt(e.gold), "#ffd23f", e.kind === "gold" ? 20 : 13, 1.1);
        break;
      }
      case "tnt": ring(e.x, e.y, e.r, "#ffae4a", 0.5); burst(e.x, e.y, "#ff7a2a", 60, 12, 0.7, 2); blast(e.x, e.y, "#ff8a3d", 120); if (motion) shake = Math.max(shake, 0.45); flash = Math.max(flash, 0.35); flashColor = "255,170,90"; break;
      case "shock": ring(e.x, e.y, e.r, "#c39bff", 0.45); burst(e.x, e.y, "#d6bcff", 30, 9, 0.5); blast(e.x, e.y, "#a87bff", 60); if (motion) shake = Math.max(shake, 0.25); break;
      case "zap": zaps.push({ pts: e.pts, t: 0 }); for (const p of e.pts.slice(1)) burst(p[0], p[1], "#9fe6ff", 8, 6, 0.4); blast(e.pts[0][0], e.pts[0][1], "#7fd8ff", 40); break;
      case "relic": say("CRYSTAL!", "a free level-up", "#7fe0ff"); burst(e.x, e.y, "#7fe0ff", 50, 10, 0.9); ring(e.x, e.y, 2.2, "#7fe0ff", 0.6); break;
      case "level": text(g.ball.x, g.ball.y - 1, "LEVEL " + e.lvl, "#8fd8ff", 22, 1.3); break;
      case "fever": say("FEVER", "double damage, double gold", "#ff5df0"); flash = 0.35; flashColor = "255,93,240"; break;
      case "boss": say("THE SEAL", Math.floor(e.r * ROW_H + 7) + " m — " + fmt(e.hp) + " life", "#ff8a5a"); if (motion) shake = 0.3; break;
      case "bossDown": say("SEAL BROKEN", "a free level-up", "#ffd23f"); burst(e.x, e.y, "#ffd23f", 120, 14, 1.2, 3); ring(e.x, e.y, 5, "#ffd23f", 0.8); blast(e.x, e.y, "#ffd23f", 160); if (motion) shake = 0.7; flash = 0.5; flashColor = "255,220,120"; break;
      case "biome": { const b = BIOMES[e.b % BIOMES.length]; say(b.name.toUpperCase(), (e.b * BIOME_M).toLocaleString("en-US") + " m" + (e.b >= BIOMES.length ? " — echo " + Math.floor(e.b / BIOMES.length) : ""), b.light); break; }
      case "cast": if (e.id === "over") ring(g.ball.x, g.ball.y, 1.6, "#ffd23f", 0.4); if (e.id === "split") burst(g.ball.x, g.ball.y, "#6dff9e", 30, 8, 0.5); if (e.id === "meteor") burst(g.ball.x, g.ball.y, "#ff8a3d", 30, 6, 0.5, -3); break;
      case "pop": burst(e.x, e.y, "#6dff9e", 10, 4, 0.4); break;
      case "wall": burst(e.x, e.y, "#ffe0b0", 3, 3, 0.25); break;
    }
  }
}
function blast(x, y, color, power) {
  blastLight.position.set(X(x), Y(y), 1.5);
  blastLight.color.set(color);
  blastLight.intensity = Math.max(blastLight.intensity, power);
}

/* ---------- drawing ---------- */
const lightTarget = new THREE.Color(), fogTarget = new THREE.Color(), hemiTarget = new THREE.Color();
const trailPts = [], trailC = new THREE.Color();
export function draw(g, dt, idle) {
  if (!renderer) return;
  time += dt;
  const c = Q[quality];
  const b = g.ball;

  // the camera: the ball rides a third of the way down the screen, looking ahead
  const dist = camDistance();
  const target = -b.y - 2.6;
  camY += (target - camY) * Math.min(1, dt * (b.vy > 20 ? 9 : 5));
  if (Math.abs(target - camY) > 30) camY = target;
  let sx = 0, sy = 0;
  if (shake > 0 && motion) { sx = (Math.random() - 0.5) * shake; sy = (Math.random() - 0.5) * shake; }
  shake = Math.max(0, shake - dt * 1.6);
  camera.position.set(sx, camY + 1.6 + sy, dist);
  camera.lookAt(0, camY, 0);
  camera.updateMatrixWorld();

  // the light of the place, blended toward the biome under the camera
  const depthHere = -camY;
  const bi = biomeAt(depthHere), bd = BIOMES[bi % BIOMES.length], echo = Math.floor(bi / BIOMES.length);
  fogTarget.set(bd.fog); hemiTarget.set(bd.light);
  if (echo) { fogTarget.offsetHSL(echo * 0.13, 0, 0); hemiTarget.offsetHSL(echo * 0.13, 0, 0); }
  const k = Math.min(1, dt * 1.5);
  scene.fog.color.lerp(fogTarget, k); scene.background.copy(scene.fog.color);
  hemi.color.lerp(hemiTarget, k);
  scene.fog.near = dist * 0.75; scene.fog.far = dist * 2.1;
  key.position.set(4, camY + 10, 14); key.target.position.set(0, camY - 3, 0);

  // ball light: the skin's colour, hotter in Fever and Overcharge
  lightTarget.set(SKINS[skinId].light);
  if (g.feverT > 0) lightTarget.set("#ff5df0");
  else if (g.overT > 0) lightTarget.set("#ffd23f");
  else if (g.meteorT > 0) lightTarget.set("#ff6a2a");
  ballLight.color.lerp(lightTarget, Math.min(1, dt * 6));
  ballLight.intensity = 55 + (g.feverT > 0 || g.overT > 0 ? 35 : 0) + Math.sin(time * 9) * 3;
  ballLight.position.set(X(b.x), Y(b.y), 1.1);
  blastLight.intensity *= Math.pow(0.02, dt);

  // walls: six chunks recycled round the camera, each wearing its biome
  const top = Math.floor((depthHere - 22) / CH);
  for (let i = 0; i < chunks.length; i++) {
    const idx = top + i, ch = chunks[i];
    if (ch.userData.idx !== idx) {
      ch.userData.idx = idx;
      const wb = BIOMES[biomeAt(idx * CH + CH / 2) % BIOMES.length];
      for (const m of ch.userData.walls) m.material = MAT["wall:" + wb.wall];
      for (const m of ch.userData.faces) m.material = MAT["face:" + wb.wall];
      ch.position.y = -(idx * CH + CH / 2);
    }
  }
  // depth signs on the back wall, every 50 m
  const s0 = Math.floor((depthHere - 15) / 50);
  for (let i = 0; i < signs.length; i++) {
    const m = (s0 + i) * 50, s = signs[i];
    if (m <= 0) { s.visible = false; continue; }
    if (s.userData.m !== m) { s.userData.m = m; s.material.map = signTexture(m); s.material.needsUpdate = true; }
    s.visible = true; s.position.set(-W / 2 + 1.6, -m, BACK_Z + 0.02);
  }

  // boxes
  const counts = {}, cc = [0, 0, 0];
  for (const im of Object.values(boxIM)) im.count = 0;
  let bossBox = null;
  const yMin = depthHere - 18, yMax = depthHere + 22;
  for (const o of boxes(g)) {
    if (o.y < yMin || o.y > yMax) continue;
    if (o.type === "boss") { bossBox = o; continue; }
    const kk = boxMatKey(o.type, biomeAt(o.y)), im = boxIM[kk];
    const n = counts[kk] | 0;
    if (n >= BOX_CAP) continue;
    counts[kk] = n + 1;
    const sq = 1 - 0.1 * o.flash;
    tmpS.set(o.w * (1 + 0.04 * o.flash), o.h * sq, BD);
    tmpE.set(0, 0, o.flash * 0.05 * (o.id % 2 ? 1 : -1)); tmpQ.setFromEuler(tmpE);
    tmpM.compose(tmpV.set(X(o.x), Y(o.y), 0), tmpQ, tmpS);
    im.setMatrixAt(n, tmpM);
    const life = o.hp / o.max, f = o.flash;
    tmpC.setRGB(0.55 + 0.45 * life + f * 1.4, 0.55 + 0.45 * life + f * 1.2, 0.55 + 0.45 * life + f);
    im.setColorAt(n, tmpC);
    im.count = n + 1;
    const stage = life < 0.25 ? 2 : life < 0.55 ? 1 : life < 0.85 ? 0 : -1;
    if (stage >= 0 && cc[stage] < BOX_CAP) { tmpS.set(o.w * 1.004, o.h * sq * 1.004, BD * 1.004); tmpM.compose(tmpV, tmpQ, tmpS); crackIM[stage].setMatrixAt(cc[stage]++, tmpM); }
  }
  for (const im of Object.values(boxIM)) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  for (let i = 0; i < 3; i++) { crackIM[i].count = cc[i]; crackIM[i].instanceMatrix.needsUpdate = true; }
  bossBar = null;
  if (bossBox) {
    const o = bossBox, kk = boxMatKey("hard", biomeAt(o.y));
    boss.material = MAT["box:" + kk];
    boss.visible = true;
    const sq = 1 - 0.06 * o.flash;
    boss.scale.set(o.w, o.h * sq, BD * 1.25); boss.position.set(X(o.x) + (Math.random() - 0.5) * o.flash * 0.1, Y(o.y), 0);
    const ru = boss.userData.runes; ru.visible = true;
    ru.scale.set(o.w * 0.92, o.h * 0.8, 1); ru.position.set(X(o.x), Y(o.y), BD * 0.63);
    ru.material.color.set(bd.light).multiplyScalar(0.6 + 0.4 * Math.sin(time * 3) + o.flash);
    bossBar = { hp: o.hp, max: o.max, y: o.y };
  } else { boss.visible = false; boss.userData.runes.visible = false; }

  // the ball and its company
  ball.scale.setScalar(R);
  ball.position.set(X(b.x), Y(b.y), 0);
  ball.rotation.z -= b.vx * dt / R; ball.rotation.x += b.vy * dt / R * 0.3;
  const bm = ball.material;
  if (bm.emissive) bm.emissiveIntensity = bm.userData.ei + (g.feverT > 0 ? 1.5 : 0) + (g.overT > 0 ? 1 : 0);
  if (skinId === "magma" && bm.map) { bm.map.offset.y = time * 0.05; }
  drones.count = g.drones.length;
  g.drones.forEach((d, i) => { tmpM.compose(tmpV.set(X(d.x), Y(d.y), 0), tmpQ.identity(), tmpS.setScalar(d.r)); drones.setMatrixAt(i, tmpM); });
  drones.instanceMatrix.needsUpdate = true;
  temps.count = Math.min(12, g.temps.length);
  for (let i = 0; i < temps.count; i++) { const t = g.temps[i]; tmpM.compose(tmpV.set(X(t.x), Y(t.y), 0), tmpQ.identity(), tmpS.setScalar(t.r * Math.min(1, t.life * 2))); temps.setMatrixAt(i, tmpM); }
  temps.instanceMatrix.needsUpdate = true;
  // trail
  if (!idle) trailPts.unshift([b.x, b.y]);
  trailPts.length = Math.min(trailPts.length, c.trail);
  trail.count = motion ? trailPts.length : 0;
  tmpC.copy(ballLight.color);
  for (let i = 0; i < trail.count; i++) {
    const p = trailPts[i], f = 1 - i / c.trail;
    tmpM.compose(tmpV.set(X(p[0]), Y(p[1]), -0.05), tmpQ.identity(), tmpS.setScalar(R * (0.15 + 0.55 * f) * (g.meteorT > 0 ? 1.4 : 1)));
    trail.setMatrixAt(i, tmpM);
    trail.setColorAt(i, trailC.setRGB(tmpC.r * f, tmpC.g * f, tmpC.b * f));
  }
  trail.instanceMatrix.needsUpdate = true; if (trail.instanceColor) trail.instanceColor.needsUpdate = true;
  // laser
  if (g.laserT > 0) {
    laser.visible = true;
    const wv = 0.16 + Math.sin(time * 40) * 0.04;
    laser.scale.set(wv, 16, wv); laser.position.set(X(b.x), Y(b.y) - 8, 0.2);
    laser.material.opacity = Math.min(1, g.laserT * 2) * 0.85;
    if (Math.random() < 0.5) burst(b.x + (Math.random() - 0.5) * 0.3, b.y + 1 + Math.random() * 8, "#ff4d7a", 2, 3, 0.3);
  } else laser.visible = false;
  // meteor fire
  if (g.meteorT > 0) burst(b.x, b.y - 0.3, "#ff7a2a", 4, 2.5, 0.35, -5);
  if (g.feverT > 0 && Math.random() < 0.6) burst(b.x, b.y, "#ff5df0", 1, 2, 0.4);

  stepParticles(dt, c, depthHere);
  for (const r of rings) {
    if (!r.visible) continue;
    r.userData.t += dt;
    const f = r.userData.t / r.userData.dur;
    if (f >= 1) { r.visible = false; continue; }
    r.scale.setScalar(r.userData.r * (0.2 + 0.8 * Math.sqrt(f)));
    r.material.opacity = 1 - f;
  }

  if (c.bloom) composer.render(); else renderer.render(scene, camera);
  drawOverlay(g, dt);

  // frames per second, for the counter and the Auto setting
  fpsAcc += dt; fpsN++;
  if (fpsAcc >= 0.5) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; fpsShown = fps; }
}
export const currentFps = () => fps;

function stepParticles(dt, c, depthHere) {
  // sparks
  const L = sparks.userData.list, pos = sparks.geometry.attributes.position, col = sparks.geometry.attributes.color;
  let n = 0;
  for (let i = L.length - 1; i >= 0; i--) {
    const p = L[i];
    p.t -= dt;
    if (p.t <= 0) { L[i] = L[L.length - 1]; L.pop(); continue; }
    p.vy -= 14 * dt; p.x += p.vx * dt; p.y -= p.vy * dt; p.z += p.vz * dt;
    const f = p.t / p.life;
    pos.setXYZ(n, X(p.x), Y(p.y), p.z + 0.6); col.setXYZ(n, p.r * f, p.g * f, p.b * f); n++;
  }
  sparks.geometry.setDrawRange(0, n);
  pos.needsUpdate = true; col.needsUpdate = true;
  // debris: chips of the box, falling and tumbling, bouncing once off the back wall
  const D = debris.userData.list;
  let m = 0;
  for (let i = D.length - 1; i >= 0; i--) {
    const p = D[i];
    p.life -= dt;
    if (p.life <= 0) { D[i] = D[D.length - 1]; D.pop(); continue; }
    p.vy -= 22 * dt; p.x += p.vx * dt; p.y -= p.vy * dt; p.z += p.vz * dt;
    if (p.x < 0.1 || p.x > W - 0.1) p.vx *= -0.5;
    if (p.z > FRONT_Z) { p.z = FRONT_Z; p.vz *= -0.4; }
    p.rx += dt * 5; p.ry += dt * 4;
    tmpE.set(p.rx, p.ry, 0); tmpQ.setFromEuler(tmpE);
    const s = p.s * Math.min(1, p.life * 2);
    tmpM.compose(tmpV.set(X(p.x), Y(p.y), p.z), tmpQ, tmpS.setScalar(s));
    debris.setMatrixAt(m, tmpM); debris.setColorAt(m, p.color); m++;
  }
  debris.count = m; debris.instanceMatrix.needsUpdate = true; if (debris.instanceColor) debris.instanceColor.needsUpdate = true;
  // motes: dust in the light, drifting up past the camera as you fall
  const M = motes.userData.p, mp = motes.geometry.attributes.position;
  while (M.length < c.motes) M.push({ x: Math.random() * W, y: depthHere + (Math.random() - 0.5) * 30, z: BACK_Z + Math.random() * (FRONT_Z - BACK_Z), s: Math.random() });
  M.length = c.motes;
  for (let i = 0; i < M.length; i++) {
    const p = M[i];
    p.y -= dt * (0.15 + p.s * 0.3); p.x += Math.sin(time * 0.5 + i) * dt * 0.1;
    if (p.y < depthHere - 16) p.y += 32; else if (p.y > depthHere + 16) p.y -= 32;
    mp.setXYZ(i, X(p.x), Y(p.y), p.z);
  }
  motes.geometry.setDrawRange(0, M.length); mp.needsUpdate = true;
  motes.material.color.copy(ballLight.color);
}

/* ---------- the overlay: life on every box, numbers, banners ---------- */
function project(x, y, z) {
  tmpV.set(X(x), Y(y), z).project(camera);
  return { x: (tmpV.x + 1) / 2 * vw, y: (1 - tmpV.y) / 2 * vh, on: tmpV.z < 1 };
}
function drawOverlay(g, dt) {
  const x = octx;
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.clearRect(0, 0, vw, vh);
  x.textAlign = "center"; x.textBaseline = "middle"; x.lineJoin = "round";
  // every box says how much life it has left: the number is the game
  if (numbers) {
    // Pixels per metre, measured where the camera is looking — the camera
    // is pitched a little, so a reference taken far up the shaft is wrong.
    const p0 = project(0, -camY, BD / 2), p1 = project(1, -camY, BD / 2);
    const unit = Math.abs(p1.x - p0.x);
    for (const o of boxes(g)) {
      const p = project(o.x, o.y, BD / 2 + (o.type === "boss" ? 0.15 : 0));
      if (p.y < -30 || p.y > vh + 30) continue;
      const s = fmt(Math.ceil(o.hp));
      // as large as reads well, but never wider than the box it is on
      let size = Math.max(8, Math.min(o.type === "boss" ? 40 : 22, unit * (o.type === "boss" ? 0.55 : 0.36)));
      x.font = "800 " + size.toFixed(0) + "px ui-rounded, system-ui, sans-serif";
      const fit = unit * o.w * 0.86, tw = x.measureText(s).width;
      if (tw > fit) { size = Math.max(7, size * fit / tw); x.font = "800 " + size.toFixed(1) + "px ui-rounded, system-ui, sans-serif"; }
      x.lineWidth = Math.max(2.5, size * 0.22); x.strokeStyle = "rgba(0,0,0,.75)";
      x.strokeText(s, p.x, p.y);
      x.fillStyle = o.flash > 0.3 ? "#fff3c4" : o.type === "gold" ? "#ffe9a0" : o.type === "tnt" ? "#fff" : "#f4efe8";
      x.fillText(s, p.x, p.y);
      if (o.hp < o.max && o.type !== "boss") {
        const wbar = unit * o.w * 0.7, f = o.hp / o.max;
        x.fillStyle = "rgba(0,0,0,.55)"; x.fillRect(p.x - wbar / 2, p.y + size * 0.62, wbar, 3);
        x.fillStyle = f > 0.5 ? "#7dff9a" : f > 0.25 ? "#ffd23f" : "#ff5d5d"; x.fillRect(p.x - wbar / 2, p.y + size * 0.62, wbar * f, 3);
      }
    }
  }
  // area damage, gathered so a chain of explosions reads as numbers, not noise
  for (const v of dmgAcc.values()) text(v.x, v.y, fmt(v.v), "#ffb36b", 17, 0.9);
  dmgAcc.clear();
  for (let i = texts.length - 1; i >= 0; i--) {
    const t = texts[i];
    t.t += dt;
    if (t.t >= t.life) { texts.splice(i, 1); continue; }
    const p = project(t.x + t.vx * t.t, t.y - t.t * 1.4, 1);
    const f = t.t / t.life, sc = f < 0.12 ? 0.6 + f * 3.3 : 1;
    x.globalAlpha = 1 - Math.max(0, f - 0.6) / 0.4;
    x.font = "900 " + (t.size * sc).toFixed(0) + "px ui-rounded, system-ui, sans-serif";
    x.lineWidth = 4; x.strokeStyle = "rgba(0,0,0,.7)"; x.strokeText(t.s, p.x, p.y); x.fillStyle = t.color; x.fillText(t.s, p.x, p.y);
  }
  x.globalAlpha = 1;
  // lightning: jagged, with a glow, gone in a quarter of a second
  for (let i = zaps.length - 1; i >= 0; i--) {
    const z = zaps[i];
    z.t += dt;
    if (z.t > 0.28) { zaps.splice(i, 1); continue; }
    x.strokeStyle = "rgba(190,240,255," + (1 - z.t / 0.28) + ")"; x.shadowColor = "#7fd8ff"; x.shadowBlur = 14; x.lineWidth = 2.5;
    x.beginPath();
    for (let j = 0; j < z.pts.length - 1; j++) {
      const a = project(z.pts[j][0], z.pts[j][1], 0.8), b = project(z.pts[j + 1][0], z.pts[j + 1][1], 0.8);
      x.moveTo(a.x, a.y);
      for (let s = 1; s <= 5; s++) { const f = s / 5; x.lineTo(a.x + (b.x - a.x) * f + (s < 5 ? (Math.random() - 0.5) * 18 : 0), a.y + (b.y - a.y) * f + (s < 5 ? (Math.random() - 0.5) * 18 : 0)); }
    }
    x.stroke(); x.shadowBlur = 0;
  }
  if (flash > 0) { x.fillStyle = "rgba(" + flashColor + "," + (flash * 0.5) + ")"; x.fillRect(0, 0, vw, vh); flash = Math.max(0, flash - dt * 1.5); }
  if (banner) {
    banner.t += dt;
    const f = banner.t;
    if (f > 2.6) banner = null;
    else {
      const a = f < 0.25 ? f / 0.25 : f > 2 ? 1 - (f - 2) / 0.6 : 1;
      x.globalAlpha = a;
      const size = Math.min(54, vw * 0.11);
      x.font = "900 italic " + size + "px ui-rounded, system-ui, sans-serif";
      x.lineWidth = 8; x.strokeStyle = "rgba(0,0,0,.6)";
      const y0 = vh * 0.36 - (1 - Math.min(1, f * 4)) * 20;
      x.strokeText(banner.title, vw / 2, y0); x.fillStyle = banner.color; x.fillText(banner.title, vw / 2, y0);
      if (banner.sub) { x.font = "700 " + Math.round(size * 0.34) + "px ui-rounded, system-ui, sans-serif"; x.lineWidth = 4; x.strokeText(banner.sub, vw / 2, y0 + size * 0.75); x.fillStyle = "#fff"; x.fillText(banner.sub, vw / 2, y0 + size * 0.75); }
      x.globalAlpha = 1;
    }
  }
  if (showFps) { x.textAlign = "left"; x.font = "700 12px ui-monospace, monospace"; x.fillStyle = "rgba(0,0,0,.5)"; x.fillRect(6, vh - 58, 112, 20); x.fillStyle = fpsShown < 40 ? "#ff8a8a" : "#9effa8"; x.fillText(Math.round(fpsShown) + " fps · " + quality, 12, vh - 48); }
}
export const bossInfo = () => bossBar;
export function clear() { texts.length = 0; zaps.length = 0; banner = null; trailPts.length = 0; sparks.userData.list.length = 0; debris.userData.list.length = 0; }
export const isBossRowNear = isBossRow;
