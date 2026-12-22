/* ground.js — the floor: the hall's old stone, and the paint on it.
 *
 * One-metre tiles of worn grey stone, laid four to a bay with a dark dividing
 * strip between bays. They are what is left of the grand floor ART.md describes:
 * some cracked through, some gone altogether with the bed they lay in showing.
 * The joints are on metres because a grid is how you judge a jump.
 *
 * The walls are photographs on flat faces; the floor is half of every screen, so
 * its tile is worked out number by number, as a height field that the colour,
 * the bumps and the shine are all read from — a crack is dark, sunken and rough
 * in the same place. When the photographs of real stone arrive (floor.webp,
 * nine tiles of it) each metre is given one of the nine, turned one of four
 * ways; without them the painted stone stands on its own.
 *
 * What an eight-metre tile cannot hide — that it repeats, and that it blurs at
 * your feet — the shader does: a tone for every metre in the arena, a fine
 * grain at a scale of its own, and silt and moss lying where the water has been. */

import * as THREE from "three";
import { mulberry32 } from "./util.js";

const N = 1024, SLAB = N / 2, METRE = N / 8;

/** Add smooth noise of `cells` x `cellsY` to a square field; it wraps, so the tile has no seam. */
export function noise(out, size, cells, cellsY, amp, rnd) {
  const L = new Float32Array(cells * cellsY);
  for (let i = 0; i < L.length; i++) L[i] = rnd() * 2 - 1;
  const xi = new Uint16Array(size), xj = new Uint16Array(size), xf = new Float32Array(size);
  for (let x = 0; x < size; x++) {
    const p = x * cells / size, i = Math.floor(p), f = p - i;
    xi[x] = i; xj[x] = (i + 1) % cells; xf[x] = f * f * (3 - 2 * f);
  }
  const row = new Float32Array(cells);
  for (let y = 0; y < size; y++) {
    const p = y * cellsY / size, i = Math.floor(p), f = p - i, k = f * f * (3 - 2 * f);
    const a = i * cells, b = ((i + 1) % cellsY) * cells;
    for (let c = 0; c < cells; c++) row[c] = (L[a + c] + (L[b + c] - L[a + c]) * k) * amp;
    for (let x = 0, o = y * size; x < size; x++, o++) { const v = row[xi[x]]; out[o] += v + (row[xj[x]] - v) * xf[x]; }
  }
  return out;
}

export function texture(data, size, srgb, aniso) {
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** The floor's textures. The arena's UVs are metres / 4, so an eight-metre tile repeats at a half. */
export function groundSurface(aniso) {
  const rnd = mulberry32(4711), field = () => new Float32Array(N * N);
  const stain = noise(noise(noise(field(), N, 5, 5, 0.55, rnd), N, 13, 13, 0.3, rnd), N, 37, 37, 0.15, rnd);
  const grain = noise(noise(field(), N, 300, 300, 0.6, rnd), N, 128, 128, 0.4, rnd);
  const broomX = noise(field(), N, 12, 330, 1, rnd), broomY = noise(field(), N, 330, 12, 1, rnd);

  // cracks: wandering lines that run on through a joint or two, kept thin so they never read as grid lines
  const crack = field();
  const TAU = Math.PI * 2;
  for (const [x0, y0, dir, len] of [[0, 210, 0.35, 330], [700, 0, 1.25, 260], [N - 1, 800, 3.5, 230], [300, 640, 0.9, 200], [470, 90, 2.4, 150], [820, 420, 5.2, 170]]) {
    let x = x0, y = y0, a = dir;
    for (let i = 0; i < len; i++) {
      a += (rnd() - 0.5) * 0.7 + (dir - a) * 0.12;
      x += Math.cos(a); y += Math.sin(a);
      const k = 0.85 * Math.min(1, (len - i) / 90), X = ((x | 0) + N) % N, Y = ((y | 0) + N) % N;
      crack[Y * N + X] = Math.max(crack[Y * N + X], k);
      crack[Y * N + (X + 1) % N] = Math.max(crack[Y * N + (X + 1) % N], k * 0.45);
    }
  }
  // aggregate: small stones showing through, light and dark
  const stone = field();
  for (let i = 0; i < 9000; i++) {
    const o = ((rnd() * N) | 0) * N + ((rnd() * (N - 1)) | 0), v = rnd() - 0.55;
    stone[o] = v; stone[o + 1] = v * 0.6;
  }

  // tiles that have come up: a ragged hole inside one metre, down to the mortar bed. Three in sixty-four
  const LOST = [[2, 5], [6, 1], [5, 6]];
  // how far a pixel is from the nearest joint, and from the nearest saw cut
  const joint = new Float32Array(N), cut = new Float32Array(N);
  for (let i = 0; i < N; i++) { const j = i % SLAB, m = i % METRE; joint[i] = Math.min(j, SLAB - j); cut[i] = Math.min(m, METRE - m); }

  const gone = field();
  for (const [cx, cy] of LOST) for (let y = 0; y < METRE; y++) for (let x = 0; x < METRE; x++) {
    const o = (cy * METRE + y) * N + cx * METRE + x, e = Math.min(x, y, METRE - x, METRE - y) / METRE;
    gone[o] = Math.max(0, Math.min(1, (e * 5 - 0.35 + stain[o] * 1.5 + grain[o] * 0.25) * 4));
  }
  const h = field(), col = new Uint8Array(N * N * 4), rough = new Uint8Array(SLAB * SLAB * 4);
  for (let y = 0, o = 0; y < N; y++) for (let x = 0; x < N; x++, o++) {
    const s = stain[o], lost = gone[o], m = ((x / METRE) | 0) * 7 + ((y / METRE) | 0) * 13;
    const broom = (m & 1 ? broomX : broomY)[o] * 0.5;
    const j = Math.min(joint[x], joint[y]), c = Math.min(cut[x], cut[y]);
    // a bay's dividing strip, and the grout between tiles, with the dirt that gathers along both
    const groove = j < 5 ? 1 - j / 5 : 0, saw = c < 3 ? 1 - c / 3 : 0;
    const dirt = c < 18 ? (1 - c / 18) * (1 - c / 18) * (0.55 + s * 0.8) : 0;
    const dark = s < -0.22 ? Math.min(1, (-0.22 - s) * 4) : 0;                       // old damp
    let v = 0.8 + ((m * 37) % 11 - 5) * 0.008 + s * 0.07 + grain[o] * 0.03 + broom * 0.012 + stone[o] * 0.14 - dark * 0.06;
    v *= (1 - dirt * 0.3) * (1 - saw * 0.5) * (1 - groove * 0.35) * (1 - crack[o] * 0.5);
    v += (0.62 + stone[o] * 0.5 + grain[o] * 0.16 - v) * lost;
    const warm = 0.035 + (dirt + dark * 0.5) * 0.035 + lost * 0.05, p = o * 4;
    col[p] = Math.max(0, Math.min(255, (v + warm) * 255));
    col[p + 1] = Math.max(0, Math.min(255, v * 254));
    col[p + 2] = Math.max(0, Math.min(255, (v - warm) * 250));
    col[p + 3] = 255;
    h[o] = -groove * 1.2 - saw * 1.7 - crack[o] * 1.1 + grain[o] * 0.12 + broom * 0.08 + stone[o] * (0.2 + lost) - lost * 3;
    // the shine varies slowly, so half the size is plenty: worn, trodden patches are smoother
    if (!(x & 1) && !(y & 1)) {
      const r = 0.8 - Math.max(0, s) * 0.6 + dirt * 0.3 + saw * 0.2 + lost * 0.2, i = ((y >> 1) * SLAB + (x >> 1)) * 4;
      rough[i] = rough[i + 1] = rough[i + 2] = Math.max(0, Math.min(255, r * 255)); rough[i + 3] = 255;
    }
  }
  const nor = new Uint8Array(N * N * 4);
  for (let y = 0, o = 0; y < N; y++) {
    const up = ((y + N - 1) % N) * N, dn = ((y + 1) % N) * N, at = y * N;
    for (let x = 0; x < N; x++, o++) {
      const nx = (h[at + ((x + N - 1) & (N - 1))] - h[at + ((x + 1) & (N - 1))]) * 0.55, ny = (h[up + x] - h[dn + x]) * 0.55;
      const l = 127.5 / Math.sqrt(nx * nx + ny * ny + 1), p = o * 4;
      nor[p] = 127.5 + nx * l; nor[p + 1] = 127.5 + ny * l; nor[p + 2] = 127.5 + l; nor[p + 3] = 255;
    }
  }

  // the grain at your feet: grey, averaging a half, so its own mipmaps fade it out with distance
  const D = 256, fine = noise(noise(noise(new Float32Array(D * D), D, 128, 128, 0.5, rnd), D, 51, 51, 0.3, rnd), D, 17, 17, 0.2, rnd);
  const det = new Uint8Array(D * D * 4);
  for (let i = 0; i < D * D; i++) { det[i * 4] = det[i * 4 + 1] = det[i * 4 + 2] = Math.max(0, Math.min(255, 127.5 + fine[i] * 150)); det[i * 4 + 3] = 255; }

  const out = { map: texture(col, N, true, aniso), normalMap: texture(nor, N, false, aniso), roughnessMap: texture(rough, SLAB, false, aniso), detail: texture(det, D, false, aniso) };
  for (const k of ["map", "normalMap", "roughnessMap"]) out[k].repeat.set(0.5, 0.5);
  scan(out, col, nor, gone);
  return out;
}

/* The photographs: nine tiles in one picture, three by three, read at the floor's own scale. A few pixels are
   left off round each, because their joints are the painted ones. */
const LIP = 4, CELL = METRE + LIP * 2, PHOTO = CELL * 3;
function pixels(file) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => {
      const c = document.createElement("canvas"); c.width = c.height = PHOTO;
      const g = c.getContext("2d", { willReadFrequently: true });
      g.imageSmoothingQuality = "high"; g.drawImage(im, 0, 0, PHOTO, PHOTO);
      res(g.getImageData(0, 0, PHOTO, PHOTO).data);
    };
    im.onerror = rej;
    im.src = "assets/textures/" + file + ".webp";
  });
}
function scan(out, col, nor, gone) {
  Promise.all([pixels("floor"), pixels("floor_n")]).then(([c, n]) => {
    let mean = 0;
    for (let i = 0; i < c.length; i += 4) mean += c[i] + c[i + 1] + c[i + 2];
    mean /= c.length / 4 * 3;
    const rnd = mulberry32(77), L = METRE - 1, b8 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
    for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) {
      const pick = (rnd() * 9) | 0, q = (rnd() * 4) | 0, px = (pick % 3) * CELL + LIP, py = ((pick / 3) | 0) * CELL + LIP;
      for (let y = 0; y < METRE; y++) for (let x = 0; x < METRE; x++) {
        const o = (cy * METRE + y) * N + cx * METRE + x, p = o * 4, w = 1 - gone[o];
        const u = q === 0 ? x : q === 1 ? y : q === 2 ? L - x : L - y, v = q === 0 ? y : q === 1 ? L - x : q === 2 ? L - y : x, i = ((py + v) * PHOTO + px + u) * 4;
        const lum = (c[i] + c[i + 1] + c[i + 2]) / 3, f = 1 + (lum / mean - 1) * 1.15 * w;
        for (let k = 0; k < 3; k++) col[p + k] = b8(col[p + k] * f);
        // the relief turns with its tile; a normal map's green counts up the picture, and rows here count down it
        const a = (n[i] - 128) * w, b = (128 - n[i + 1]) * w;
        nor[p] = b8(nor[p] + (q === 0 ? a : q === 1 ? -b : q === 2 ? -a : b) * 0.9);
        nor[p + 1] = b8(nor[p + 1] + (q === 0 ? b : q === 1 ? a : q === 2 ? -b : -a) * 0.9);
      }
    }
    out.map.needsUpdate = true; out.normalMap.needsUpdate = true;
  }).catch(() => { /* the painted floor stands on its own */ });
}

/** GLSL for render.js's grounded(), after the texture's colour is in: each tile's own tone, the grain, and what the
    water has left behind. It reads water.js's wet picture, which grounded() binds beside the grain. */
export const GROUND_GLSL = [
  "vec2 slab = floor(vAt.xz);",
  "float cast1 = fract(sin(dot(slab, vec2(12.9898, 78.233))) * 43758.5453);",
  "diffuseColor.rgb *= 1.0 + (cast1 - 0.5) * 0.12;",
  "diffuseColor.rgb *= mix(vec3(1.03, 1.0, 0.95), vec3(0.985, 1.0, 1.0), fract(cast1 * 7.31));",
  "float fineG = texture2D(detail, vAt.xz * 0.83).r;",
  "diffuseColor.rgb *= 1.0 + (fineG - 0.5) * 0.3;",
  // silt: a flood's worth beside the water, thinning out over a metre or two, in drifts; moss just above the waterline
  "float shoreV = texture2D(wetMap, vAt.xz / 128.0 + 0.5).r * 2.0 - 1.0;",
  "float drift = texture2D(detail, vAt.xz * 0.037).r * 0.6 + texture2D(detail, vAt.zx * 0.11).r * 0.4;",
  "float silt = smoothstep(-1.0, -0.1, shoreV + (drift - 0.5) * 2.2) * step(-0.995, shoreV);",
  "silt = max(silt * 0.75, smoothstep(0.56, 0.7, drift) * 0.35);",
  "float lumF = dot(diffuseColor.rgb, vec3(0.333));",
  "diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.12, 0.95, 0.74) * mix(lumF, 0.2, 0.6) * (0.75 + 0.5 * fineG), silt * 0.7);",
  "float moss = smoothstep(0.5, 0.62, texture2D(detail, vAt.zx * 0.19).r * 0.7 + fineG * 0.3) * smoothstep(-0.75, -0.25, shoreV) * (1.0 - smoothstep(0.0, 0.25, shoreV));",
  "diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.1, 0.035) * (0.6 + 0.9 * fineG), moss * 0.7);"].join("\n");

/* ---------------------------------------------------------------
   Paint round the pads
   --------------------------------------------------------------- */
const RIM = 0.55;      // metres of stripes on each side
function hazardTexture() {
  const S = 512, c = document.createElement("canvas"); c.width = c.height = S;
  const g = c.getContext("2d"), rnd = mulberry32(99), rim = S * RIM / (3 + RIM * 2);
  g.fillStyle = "#e9b93a"; g.fillRect(0, 0, S, S);
  g.strokeStyle = "#23262c"; g.lineWidth = 27;
  for (let i = -S; i < S * 2; i += 76.8) { g.beginPath(); g.moveTo(i, -20); g.lineTo(i + S + 40, S + 20); g.stroke(); }
  // boots have been over it: chips and scuffs down to the concrete
  g.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 1500; i++) { g.globalAlpha = 0.3 + rnd() * 0.7; g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 4, 1 + rnd() * 3); }
  for (let i = 0; i < 70; i++) { g.globalAlpha = 0.15 + rnd() * 0.3; g.beginPath(); g.ellipse(rnd() * S, rnd() * S, 6 + rnd() * 26, 2 + rnd() * 6, rnd() * 3, 0, 7); g.fill(); }
  g.globalAlpha = 1; g.fillRect(rim, rim, S - rim * 2, S - rim * 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
/** A worn striped frame on the floor round every pad that sits on it. Paint: there is nothing to collide with. */
export function hazardFrames(brushes) {
  const on = brushes.filter((b) => b.kind === "pad" && b.min[1] <= 0.01);
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshLambertMaterial({ map: hazardTexture(), transparent: true, opacity: 0.88, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.InstancedMesh(geo, mat, on.length), m = new THREE.Matrix4();
  on.forEach((b, i) => {
    m.makeScale(b.max[0] - b.min[0] + RIM * 2, 1, b.max[2] - b.min[2] + RIM * 2);
    m.setPosition((b.min[0] + b.max[0]) / 2, 0.01, (b.min[2] + b.max[2]) / 2);
    mesh.setMatrixAt(i, m);
  });
  mesh.receiveShadow = true;
  return mesh;
}
