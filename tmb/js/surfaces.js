/* surfaces.js — what everything is dressed in, and the shader that lays it on.
 *
 * Two dozen surfaces in one array texture and their relief in another (assets/textures). They were photographs once; now all but
 * four are painted, by tools/bake-painted.py, and those four (linen, leather, beaten metal, fur) are what is left of tools/bake-textures.py. Nothing in the game has texture coordinates except leaves: a surface is
 * laid on by where the point is: from the three axes on anything rounded, and square to the wall or down the slope of
 * the roof on anything built, so tiles run the way rain does and bricks lie level whichever way a house is turned. So a wall built in code, a boulder and a sleeve all take
 * stone, moss or linen without being unwrapped. A scan is kept as a ratio about its own average, so the vertex
 * colour still says what colour a thing is, and one tile scan roofs six realms.
 *
 * What people make and beasts wear (steel, gilding, mail, scales, hide, feathers, brocade, bone, cut stone) was drawn for
 * the game, in a second sheet read into the same array. If that sheet never comes, those layers are plain paint. */
import * as THREE from "three";
export const LAYERS = ["grass", "soil", "rock", "cliff", "sand", "road", "snow", "cobble", "plaster", "planks", "rubble", "ashlar", "tiles", "slate", "bark", "pinebark", "linen", "thatch", "leafy", "smooth", "leather", "metal", "fur", "paving", "steel", "gilt", "mail", "scales", "hide", "plume", "weave", "bone", "facet"];
const SCANS = 24;   // the rest were drawn (tools/bake-crafted.py) and lie in a sheet of their own
/** Repeats per metre. */
const SCALE = [0.34, 0.4, 0.2, 0.13, 0.4, 0.36, 0.25, 0.42, 0.35, 0.55, 0.42, 0.42, 0.62, 0.5, 0.55, 0.6, 2.2, 0.8, 0.36, 0.7, 3.2, 2.6, 4.2, 0.36, 4.5, 9, 9, 1.5, 4.2, 3.6, 3.2, 3, 11];
/** A surface's number for Geo.on(): 0 is bare paint. */
export const L = Object.fromEntries(LAYERS.map((n, i) => [n, i + 1])); L.none = 0; L.leaf = -1;
const val = (v) => ({ value: v }), blank = () => { const t = new THREE.DataArrayTexture(new Uint8Array(4 * LAYERS.length).map((_, i) => [128, 128, 230, 255][i % 4]), 1, 1, LAYERS.length); t.needsUpdate = true; return t; };
export const TEXU = { surf: val(null), surfN: val(null), leafTex: val(null), leafN: val(null), pbr: val(1), surfK: val(new Float32Array(SCALE)), relief: val(1), fine: val(1) }; // fine: how much finer than the pixel to look, for a picture that is going to be enlarged, or laid over others (gfx.js)
/* With `made`: how rough and how shut in each point is, out of two more sheets, put where the relief has no use for its last two numbers. So a surface has all that a physically
   based one has (colour, relief, roughness, occlusion; whether it is metal goes by what it is) in the two looks it always took, and in no more of the card's memory. */
async function sheet(url, more, size, made) {
  const n = LAYERS.length, c = document.createElement("canvas"); c.width = size; c.height = size; const x = c.getContext("2d", { willReadFrequently: true }), out = new Uint8Array(size * size * 4 * n).fill(128);
  const into = async (u, from) => { const img = await createImageBitmap(await (await fetch(u)).blob()), s = img.width, k = Math.round(img.height / s); for (let i = 0; i < k && from + i < n; i++) { x.drawImage(img, 0, i * s, s, s, 0, 0, size, size); out.set(x.getImageData(0, 0, size, size).data, size * size * 4 * (from + i)); } img.close(); };
  await Promise.all([into(url, 0), into(more, SCANS).catch((e) => console.warn("[tmb] crafted surfaces", e && e.message || e))]);
  if (made) {
    for (let i = 0; i < out.length; i += 4) { out[i + 2] = 230; out[i + 3] = 255; } const put = async (u, from) => { const img = await createImageBitmap(await (await fetch(u)).blob()), s = img.width, k = Math.round(img.height / s); for (let i = 0; i < k && from + i < n; i++) { x.drawImage(img, 0, i * s, s, s, 0, 0, size, size); const d = x.getImageData(0, 0, size, size).data, o = size * size * 4 * (from + i); for (let q = 0; q < d.length; q += 4) { out[o + q + 2] = d[q + 1]; out[o + q + 3] = d[q]; } } img.close(); };
    await Promise.all([put(made[0], 0), put(made[1], SCANS)].map((p) => p.catch((e) => console.warn("[tmb] materials", e && e.message || e)))); }
  const t = new THREE.DataArrayTexture(out, size, size, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
/** Load them; until they come, and if they never do, everything is plain paint. */
export async function load(size, relief) {
  TEXU.surf.value = TEXU.surf.value || blank(); TEXU.surfN.value = TEXU.surfN.value || blank(); if (!TEXU.leafTex.value) { const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); t.needsUpdate = true; TEXU.leafTex.value = t; const m = new THREE.DataTexture(new Uint8Array([128, 128, 150, 255]), 1, 1); m.needsUpdate = true; TEXU.leafN.value = m; }
  const at = (n) => new URL("../assets/textures/" + n, import.meta.url), jobs = [sheet(at("surfaces.webp"), at("crafted.webp"), size).then((t) => { TEXU.surf.value.dispose(); TEXU.surf.value = t; })];
  jobs.push(new THREE.TextureLoader().loadAsync(at("leaves.webp").href).then((t) => { t.flipY = false; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; TEXU.leafTex.value = t; }));
  if (relief) jobs.push(new THREE.TextureLoader().loadAsync(at("leaves_n.webp").href).then((t) => { t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; TEXU.leafN.value = t; }));
  if (relief) jobs.push(sheet(at("surfaces_n.webp"), at("crafted_n.webp"), size, [at("surfaces_m.webp"), at("crafted_m.webp")]).then((t) => { TEXU.surfN.value.dispose(); TEXU.surfN.value = t; }));
  await Promise.allSettled(jobs);
}
export const SURF_GLSL = `
precision highp sampler2DArray; uniform highp sampler2DArray surf, surfN; uniform highp sampler2D leafTex; uniform highp sampler2D leafN; uniform float pbr; uniform float surfK[${LAYERS.length}], relief, fine; vec3 bump = vec3(0.0); vec4 stuff = vec4(1.0, 0.92, 0.0, 0.0); /* open to the sky, rough, metal; and how much of that is known: nothing, far off */
vec3 ratio(vec3 t) { t *= 2.0; return t * t * (0.62 + 0.38 * t); }
/* One look at a surface, and at its relief when it is near, without the tile showing. A picture that comes round again every few metres is a pattern, whatever is in
   it, and on a cliff three hundred metres off it was the first thing you saw. So the land is cut by a slow noise into patches of two tiles or three, each
   showing a part of the picture of its own, and where two meet the lighter of them laps over the other. Only there is it looked at twice. That is for what has
   no courses (turf, soil, rock, sand, a road, snow, leaves, plaster); a joint in brickwork may not jump, and there tools/bake-painted.py (even) sees to it that no one part of the
   picture is lighter than the rest. What is worn is too small to show it. */
vec2 part(float i) { return fract(vec2(i * 0.7548777 + 0.11, i * 0.5698403 + 0.37)); }
vec3 look(float l, vec2 u, vec2 ux, vec2 uy, bool near, out vec4 q) {
  bool roam = (l < 6.5 || abs(l - 8.0) < 0.5 || abs(l - 18.0) < 0.5) && max(dot(ux, ux), dot(uy, uy)) < 0.0009 * fine * fine; /* where a whole tile is thirty dots across there is no more to see in it */ vec2 a = vec2(0.0), b = a; float w = 0.0; q = vec4(0.5, 0.5, 0.92, 1.0);
  if (roam) { float n = vn(u * 0.47 + l * 3.7) * 9.0, i = floor(n); a = part(i); b = part(i + 1.0); w = n - i; }
  vec3 c = textureGrad(surf, vec3(u + a, l), ux, uy).rgb; if (near) q = textureGrad(surfN, vec3(u + a, l), ux, uy);
  if (w > 0.72) { vec3 d = textureGrad(surf, vec3(u + b, l), ux, uy).rgb; w = smoothstep(0.0, 1.0, clamp((w - 0.72) * 3.5714 + (1.0 - w) * (w - 0.72) * 38.0 * dot(d - c, vec3(1.0)), 0.0, 1.0)); c = mix(c, d, w); if (near) q = mix(q, textureGrad(surfN, vec3(u + b, l), ux, uy), w); }
  return c;
}
/* one layer; adds its relief to bump, in world space */
vec3 lay(float l, vec3 p, vec3 dx, vec3 dy, vec3 n, float k) {
  float s = surfK[int(l)]; p *= s; dx *= s; dy *= s;
  float nh = length(n.xz); bool built = (l > 7.5 && l < 13.5) || (l > 16.5 && l < 17.5);
  float grain = max(dot(dx, dx), dot(dy, dy)); bool near = relief > 0.5 && grain < 0.0012; float known = near ? smoothstep(0.0012, 0.0005, grain) : 0.0, metal = abs(l - 21.0) < 0.5 || (l > 23.5 && l < 26.5) ? 1.0 : 0.0; dx *= fine; dy *= fine; // from far off the bumps have blurred to flat, and are not worth asking for
  if (built && nh > 0.3) {
    // square to the wall, down the roof. The turn is taken to the nearest sixteenth and the slope to the nearest eighth:
    // a flat wall never sees the difference, and a round tower gets facets instead of a smear
    float a = floor(atan(n.z, n.x) * 2.5465 + 0.5) / 2.5465, c = cos(a), sn = sin(a), ny = nh > 0.94 ? 0.0 : floor(n.y * 8.0 + 0.5) / 8.0, h = sqrt(1.0 - ny * ny); vec3 T = vec3(-sn, 0.0, c), B = vec3(c * ny, -h, sn * ny);
    vec2 u = vec2(dot(p, T), dot(p, B)), ux = vec2(dot(dx, T), dot(dx, B)), uy = vec2(dot(dy, T), dot(dy, B)); vec4 q; vec3 col = look(l, u, ux, uy, near, q); if (near) { vec2 b = q.xy * 2.0 - 1.0; bump += (T * b.x - B * b.y) * k; stuff = vec4(mix(1.0, q.a, known), q.b, metal, known); } else stuff = vec4(1.0, 0.92, metal, 0.0);
    return ratio(col);
  }
  #ifdef SIMPLE
  { vec4 z4; vec3 q = abs(n); if (q.y > max(q.x, q.z) * 0.9) return ratio(look(l, vec2(p.xz), dx.xz, dy.xz, false, z4)); if (q.x > q.z) return ratio(look(l, vec2(p.z, -p.y), vec2(dx.z, -dx.y), vec2(dy.z, -dy.y), false, z4)); return ratio(look(l, vec2(p.x, -p.y), vec2(dx.x, -dx.y), vec2(dy.x, -dy.y), false, z4)); }
  #endif
  vec3 w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z; vec3 c = vec3(0.0); float cut = 0.12, t = 0.0; vec2 ms = vec2(0.0);
  if (w.x > cut) { vec2 u = vec2(p.z, -p.y); t += w.x; vec4 q; c += look(l, u, vec2(dx.z, -dx.y), vec2(dy.z, -dy.y), near, q) * w.x; if (near) { vec2 b = q.xy * 2.0 - 1.0; ms += q.ab * w.x; bump += vec3(0.0, b.y, b.x) * w.x * k; } }
  if (w.y > cut) { vec2 u = p.xz; t += w.y; vec4 q; c += look(l, u, dx.xz, dy.xz, near, q) * w.y; if (near) { vec2 b = q.xy * 2.0 - 1.0; ms += q.ab * w.y; bump += vec3(b.x, 0.0, -b.y) * w.y * k; } }
  if (w.z > cut) { vec2 u = vec2(p.x, -p.y); t += w.z; vec4 q; c += look(l, u, vec2(dx.x, -dx.y), vec2(dy.x, -dy.y), near, q) * w.z; if (near) { vec2 b = q.xy * 2.0 - 1.0; ms += q.ab * w.z; bump += vec3(b.x, b.y, 0.0) * w.z * k; } }
  t = max(t, 0.01); stuff = near ? vec4(mix(1.0, ms.x / t, known), ms.y / t, metal, known) : vec4(1.0, 0.92, metal, 0.0); return ratio(c / t);
}
/* lay a second over a first: its colour, its relief and what it is made of, all by the same share */
#define OVER(X, W) { vec4 s_ = stuff; vec3 b_ = bump; float w_ = W; c = mix(c, X, w_); stuff = mix(s_, stuff, w_); bump = mix(b_, bump, w_); }
/* the same from overhead with no relief: one look-up or two, for ground far off */
vec3 layFar(float l, vec3 p, vec3 dx, vec3 dy) { float s = surfK[int(l)]; vec4 q; return ratio(look(l, p.xz * s, dx.xz * s * fine, dy.xz * s * fine, false, q)); }`;
