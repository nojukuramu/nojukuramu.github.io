/* paint.js — how everything is lit: one painter for the whole world.
 *
 * The look is an animator's, not a photograph's. On people and beasts light falls in flat steps with a clean edge, and
 * the edge itself is warm, the way light bleeds through skin; on scenery the same steps are softer (paint's `cel`).
 * Shade is cool and never black, things the sun is behind get a bright rim, metal and hair get a painted highlight
 * and not a spot, walls darken towards the foot, and the shadows of clouds go over all of it together. three.js builds its shaders out of
 * named chunks, so the chunk that says how a Lambert surface takes light is replaced here once (the way
 * Hacks' light.js does it) and every material in the game is lit alike without asking.
 *
 * `U` is the weather and the hour as uniforms, shared by reference by every shader below. */

import * as THREE from "three";
import { TEXU, SURF_GLSL } from "./surfaces.js";

const val = (v) => ({ value: v });
export const U = {
  time: val(0), sunDir: val(new THREE.Vector3(0.4, 0.8, 0.3)), sunCol: val(new THREE.Color(1, 1, 1)), shadeCol: val(new THREE.Color(0.5, 0.6, 0.8)),
  fogColor: val(new THREE.Color(0.7, 0.85, 1)), fogFar: val(900), glowCol: val(new THREE.Color(1, 0.8, 0.5)), night: val(0), dark: val(0), /* night is the hour; dark is how little light there is, whatever the hour, and is what lamps and windows go by */ wind: val(new THREE.Vector3(0.5, 0.2, 1)), rainy: val(0),
  cloudy: val(new THREE.Vector2(0, 0)), mist: val(new THREE.Vector4(0, 10, 0, 0.9)), mistCol: val(new THREE.Color(0.8, 0.85, 0.9)), wet: val(0), white: val(0), /* how much snow has settled */ lawnA: val(1), gust: val(new THREE.Vector3(1, 0, 0)), ground: val(null), eye: val(new THREE.Vector3()), me: val(new THREE.Vector3()), town: val(new THREE.Vector4(0, 0, 0, 0)), townR: val(new THREE.Vector4(0, 0, 0, 0)), townW: val(Array.from({ length: 6 }, () => new THREE.Vector4())), /* whose streets lie near: see terrain.js, streets */ clip0: val(new THREE.Vector4(1, 1, -1, -1)), clip1: val(new THREE.Vector4(1, 1, -1, -1)), pixel: val(1), fwd: val(new THREE.Vector3(0, -1, -1)),
  noise: val(null), gradeA: val(new THREE.Vector4(1, 1, 1, 0)), gradeB: val(new THREE.Vector4(0, 0, 0, 0)),
  lookA: val(new THREE.Vector4(1, 1, 1, 0)), lookB: val(new THREE.Vector4(1, 1, 1, 0)), lookC: val(new THREE.Vector4(0, 0, 0, 0)),
  windWave: val(new THREE.Vector4(1, 0, 0, 0)), windStyle: val(new THREE.Vector4(0.18, 1, 0.4, 0.6))
};
/** What anything that ends in the film has to be given. */
export const gradeUniforms = () => ({ uGradeA: U.gradeA, uGradeB: U.gradeB, uLookA: U.lookA, uLookB: U.lookB, uLookC: U.lookC });
/* Two hundred and fifty-six by as many random numbers. Every surface asks for noise half a dozen times a pixel, and one look in here
   is a good deal less work than making it up on the spot, on a phone above all. They are h21's own numbers, whose spread every threshold in the ground was tuned to. */
let noiseData = null;
{ const n = 256, d = new Uint8Array(n * n); const fr = (v) => v - Math.floor(v); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let x = fr(i * 123.34), y = fr(j * 456.21); const q = x * (x + 45.32) + y * (y + 45.32); x += q; y += q; d[j * n + i] = Math.round(fr(x * y) * 255); } noiseData = d; const t = new THREE.DataTexture(d, n, n, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; U.noise.value = t; }
const sstep = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function vnCPU(x, y) {
  if (!noiseData) return 0.5;
  const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const x0 = ix & 255, y0 = iy & 255, x1 = (x0 + 1) & 255, y1 = (y0 + 1) & 255;
  const a = noiseData[y0 * 256 + x0], b = noiseData[y0 * 256 + x1], c = noiseData[y1 * 256 + x0], d = noiseData[y1 * 256 + x1];
  return ((a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy) / 255;
}
/** The wind wave passing (x, z) right now — the exact same field the grass and hills draw. */
export function windWaveAt(x, z) {
  const g = U.gust.value, t = U.time.value;
  let gu = 0;
  if (g.z >= 0.01) {
    const gp = x * g.x + z * g.y, gq = -x * g.y + z * g.x;
    gu = sstep(0.3, 1.0, Math.sin(gp * 0.075 - t * 1.5 + Math.sin(gq * 0.05 + t * 0.17) * 1.5 + Math.sin(gp * 0.017) * 2.0)) * g.z;
  }
  const ww = U.windWave.value, ws = U.windStyle.value;
  if (ww.w > 0.005) {
    const dx = ww.x, dz = ww.y, wp = x * dx + z * dz, wq = -x * dz + z * dx, chop = ws.x;
    const wv = vnCPU(wp * 0.014 - ww.z * 0.012, wq * 0.018) * 2 - 1;
    let s1 = Math.sin(wp * 0.165 - ww.z * 0.165 + wv * (2.2 + chop * 1.8)) * 0.5 + 0.5;
    s1 = s1 * s1 * (3 - 2 * s1);
    const s2 = vnCPU(wp * (0.085 + 0.04 * chop) - ww.z * 0.11, wq * (0.024 + 0.022 * chop) + wv * 0.45);
    const crest = sstep(0.28 - 0.08 * chop, 0.84, s1 * 0.55 + s2 * 0.55);
    return { crest, gust: gu, strength: ww.w, chop, dirX: dx, dirZ: dz, active: true };
  }
  const w = U.wind.value, l = Math.hypot(w.x, w.y) || 1;
  const sheen = sstep(0.52, 0.86, vnCPU(x * 0.055 - w.x * t * 0.42, z * 0.075 - w.y * t * 0.42)) * Math.min(w.z, 1.4);
  return { crest: Math.min(1, sheen * 0.65 + gu * 0.55), gust: gu, strength: w.z, chop: 0.2, dirX: w.x / l, dirZ: w.y / l, active: false };
}
/** simple: the short way of painting, for machines that have to count. gfx.js sets it from the settings. */
export const TUNE = { simple: false }; export function retune(simple) { if (TUNE.simple === simple) return; TUNE.simple = simple; for (const m of made) m.needsUpdate = true; }

/* Mist that lies low: thick at its floor and thinner going up (uMist: floor, how deep, how thick, never more than this).
   What a ray goes through is worked out exactly, so it pools in a ravine and you can stand over it on a hill. */
export const MIST_GLSL = `
uniform vec4 uMist; uniform vec3 uMistCol;
float mistK(vec3 ray) { if (uMist.z < 0.00005) return 0.0; float h0 = max(cameraPosition.y - uMist.x, 0.0) / uMist.y, h1 = max(cameraPosition.y + ray.y - uMist.x, 0.0) / uMist.y, x = h1 - h0, a = exp(-h0), b = exp(-h1); return min(1.0 - exp(-uMist.z * length(ray) * (abs(x) < 0.01 ? a : (a - b) / x)), uMist.w); }`;
/* A gust crossing open country: a long front with a wandering edge, seen in the grass before it gets to you. */
export const GUST_GLSL = `
uniform vec3 uGust; float gustAt(vec2 w) { if (uGust.z < 0.01) return 0.0; float p = dot(w, uGust.xy), q = dot(w, vec2(-uGust.y, uGust.x)); return smoothstep(0.3, 1.0, sin(p * 0.075 - uTime * 1.5 + sin(q * 0.05 + uTime * 0.17) * 1.5 + sin(p * 0.017) * 2.0)) * uGust.z; }`;
export const AIR = `${MIST_GLSL}
uniform vec3 fogColor, sunDir, glowCol; uniform float fogFar;
vec3 air(vec3 c, vec3 ray) {
  float d = length(ray), n = d / fogFar; vec3 k = 1.0 - exp(-pow(n, 1.18) * vec3(1.25, 1.5, 2.0)); /* blue first, as air does it: so what is some way off is blue before it is pale, and one hill stands clear of the next */ vec3 r = ray / max(d, 1e-3);
  /* Distance as a background painter lays it in: before a thing is hidden by the air it has already lost its own colour to it, and its darks first. */
  float l = dot(c, vec3(0.3, 0.6, 0.1)), a = 1.0 - exp(-n * 4.5); vec3 t = fogColor / max(dot(fogColor, vec3(0.3, 0.6, 0.1)), 0.04); c = mix(c, l * mix(vec3(1.0), t, 0.8), a * 0.42); c += fogColor * a * 0.1 * max(0.0, 1.0 - l * 2.5);
  float s = max(dot(r, sunDir), 0.0); k *= 1.0 - 0.35 * smoothstep(0.0, 0.5, r.y);
  c = mix(c, mix(fogColor * mix(vec3(0.66, 0.84, 1.0), vec3(1.0), smoothstep(0.1, 0.9, k.g)), glowCol, 0.55 * s * s * s), k); return mix(c, mix(uMistCol, glowCol, 0.45 * s * s * s), mistK(ray));
}`;
/* The film, on every tier: a soft shoulder so white stone and fire keep their colour, then the base grade — shade
   leans to blue-violet and light to honey, the middle is lifted a little, and colour that is shy is brought out more
   than colour that is already loud (vibrance), so grass sings and skin does not burn. gfx.js lays the grade that
   changes with the hour and the realm over this one. */
export const FILM = `
/* Open sky's own film. The one below it lets the lights run straight up to white, and cloud, plaster and sand all went there together. This has a toe and a long
   shoulder (Narkowicz's fit of ACES): darks that are really dark, and nothing but a lamp or the sun near the top. Put through it a channel at a time a colour drifts as
   it brightens, a sky towards cyan and a fire towards lemon; so a good part is done on the brightest channel alone, which keeps the hue, and let pale only as it burns out. */
vec3 toe(vec3 x) { return clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 clearFilm(vec3 c) {
  c *= 0.62; float m = max(c.r, max(c.g, c.b)) + 1e-5; vec3 one = c / m * toe(vec3(m)).r; one = mix(one, vec3(max(one.r, max(one.g, one.b))), smoothstep(1.2, 7.0, m) * 0.8);
  vec3 x = mix(toe(c), one, 0.45); return x * (1.0 - 0.13 * smoothstep(0.35, 1.0, x)); /* white is a light grey: the glow has somewhere to go */
}
vec3 film(vec3 c) {
  c = max(c * toneMappingExposure, 0.0); if (uLookC.w > 1.5) return clearFilm(c); vec3 x = c * 0.86; x = clamp(x * (1.0 + x * 0.14) / (1.0 + x * 0.36) * 1.1, 0.0, 1.0);
  float l = dot(x, vec3(0.2126, 0.7152, 0.0722)); x *= mix(vec3(0.93, 0.97, 1.13), vec3(1.05, 1.0, 0.93), smoothstep(0.02, 0.55, l));
  float mx = max(x.r, max(x.g, x.b)), mn = min(x.r, min(x.g, x.b)), sat = (mx - mn) / (mx + 1e-4); x = mix(vec3(l), x, 1.0 + 0.32 * (1.0 - sat) - 0.06 * sat);
  x = mix(x, x * x * (3.0 - 2.0 * x), 0.2); x += vec3(0.012, 0.004, 0.02) * (1.0 - l) * (1.0 - l); return clamp(x * 0.985 + vec3(0.004, 0.004, 0.009), 0.0, 1.0);
}`;

/* The look, laid over the film and the hour's grade: what a colourist does to a finished cut, on the eye's own scale.
     uLookA  the tint of the shade, and how much        uLookB  the tint of the light, and how much
     uLookC  how far leaf green is drawn from lime towards sage; how hard the loudest colours are hushed (what is quiet, skin above all, is let be);
             how far black is lifted off the floor, into the tint of the shade; 1 when there is a look at all.
   Shade goes to another colour and never merely darker: that, more than any line, is what reads as drawn. */
export const LOOK = `
/* Open sky: the hues are moved, and not only tinted, each to where it is found in the open under a real one. Lit grass is olive, nearly as red as it is green, and the same
   grass in shade is teal; blue is azure and never violet; and shade is slate. Skin and timber are warm already, and are let be. */
vec3 clearLook(vec3 k) {
  vec3 s = sqrt(clamp(k, 0.0, 1.0)); float mx = max(s.r, max(s.g, s.b)), mn = min(s.r, min(s.g, s.b)), l = dot(s, vec3(0.3, 0.59, 0.11)), sat = (mx - mn) / (mx + 0.02), lit = smoothstep(0.2, 0.42, l);
  float leaf = clamp((s.g - max(s.r, s.b)) / (mx + 0.02) * 9.0, 0.0, 1.0) * smoothstep(-0.05, 0.12, (s.r - s.b) / (mx + 0.02) + 0.1 + 0.45 * (1.0 - lit)) * uLookC.x; /* not what is already teal: water, and most of what is cast */
  s = mix(s, mix(vec3(s.r * 0.75 + s.g * 0.1, s.g * 0.92, mix(s.b, s.g * 0.9, 0.72)), vec3(mix(s.r, s.g * 0.95, 0.46), s.g * 0.95, mix(s.b, s.g * 0.42, 0.5)), lit), leaf);
  float blue = clamp((s.b - max(s.r, s.g)) / (mx + 0.02) * 4.0, 0.0, 1.0); s.g = mix(s.g, max(s.g, mix(s.r, s.b, 0.56)), blue * 0.85);
  float plum = clamp((min(s.r, s.b) - s.g) / (mx + 0.02) * 4.0, 0.0, 1.0) * (1.0 - 0.75 * smoothstep(0.1, 0.6, sat)) * (1.0 - smoothstep(0.45, 0.7, l)); s = mix(s, vec3(mix(s.r, s.g, 0.75), s.g + 0.01, s.b), plum); /* violet that is only shade. The louder it is the more it was meant, and the more is left: by degrees, or a violet sky breaks into bands */
  float warm = clamp((s.r - s.b) / (mx + 0.02) * 2.2 - 0.2, 0.0, 1.0) * step(s.g, s.r), dark = 1.0 - smoothstep(0.0, 0.58, l);
  s *= mix(vec3(1.0), uLookA.rgb, uLookA.w * dark * (1.0 - 0.6 * warm)) * mix(vec3(1.0), uLookB.rgb, uLookB.w * smoothstep(0.45, 0.95, l));
  l = dot(s, vec3(0.3, 0.59, 0.11)); s = mix(s, vec3(l), uLookC.y * smoothstep(0.5, 1.0, sat)); vec3 up = 1.0 - s; s = clamp(s + uLookC.z * uLookA.rgb * up * up * up, 0.0, 1.0); return s * s;
}
vec3 lookOf(vec3 k) {
  if (uLookC.w < 0.5) return k; if (uLookC.w > 1.5) return clearLook(k); vec3 s = sqrt(clamp(k, 0.0, 1.0)); float mx = max(s.r, max(s.g, s.b)), mn = min(s.r, min(s.g, s.b));
  float leaf = clamp((s.g - max(s.r, s.b)) / (mx + 0.02) * 5.0, 0.0, 1.0) * uLookC.x * (1.0 - 0.4 * smoothstep(0.42, 0.75, s.g)); /* less of it in the sun: warm where it is lit and cool where it is not */ s = mix(s, vec3(s.r * 0.9 + s.g * 0.03, s.g * 0.93, mix(s.b, s.g * 0.6, 0.55)), leaf);
  mx = max(s.r, max(s.g, s.b)); mn = min(s.r, min(s.g, s.b)); float l = dot(s, vec3(0.3, 0.59, 0.11)); s = mix(s, vec3(l), uLookC.y * smoothstep(0.38, 0.95, (mx - mn) / (mx + 0.02)));
  float dark = 1.0 - smoothstep(0.0, 0.62, l); float warm = clamp((s.r - s.b) / (mx + 0.02) * 2.2 - 0.2, 0.0, 1.0) * step(s.g, s.r); /* skin and timber keep their blood in the shade */ s *= mix(vec3(1.0), uLookA.rgb, uLookA.w * dark * (1.0 - 0.65 * warm)) * mix(vec3(1.0), uLookB.rgb, uLookB.w * smoothstep(0.45, 1.0, l));
  vec3 up = 1.0 - s; s += uLookC.z * uLookA.rgb * up * up * up; s = clamp(s, 0.0, 1.0); return s * s;
}`;

const C = THREE.ShaderChunk;
C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace("vec3 CustomToneMapping( vec3 color ) { return color; }", "uniform vec4 uLookA, uLookB, uLookC;\n" + FILM + LOOK + "\nuniform vec4 uGradeA, uGradeB;\nvec3 CustomToneMapping( vec3 color ) { vec3 k = film(color); if (uGradeA.w > 0.001) { k = k * uGradeA.rgb + uGradeB.rgb * (1.0 - k) * (1.0 - k); float l = dot(k, vec3(0.2126, 0.7152, 0.0722)); k = clamp(mix(vec3(l), k, uGradeA.w), 0.0, 1.0); vec3 s = sqrt(k); s = mix(s, s * s * (3.0 - 2.0 * s), uGradeB.w); k = lookOf(s * s); } return k; }");
C.lights_lambert_pars_fragment = C.lights_lambert_pars_fragment.replace("float dotNL = saturate( dot( geometryNormal, directLight.direction ) );",
  `float nl = dot( geometryNormal, directLight.direction );
  #ifdef TMB_PORTRAIT
  // Widen the transition across the cheek and nose while retaining the
  // sharp cel bands on the lashes, hair and clothing.
  bool faceSkin = abs(vDye - 1.0) < 0.5 && vMapUv.x > 0.5 && vMapUv.y > 0.5 && vMapUv.y < 0.75;
  if (faceSkin) nl = (nl + 0.12) * 0.18;
  #endif
  #ifdef CEL
  float dotNL = smoothstep( -0.02, 0.05, nl ) * 0.74 + smoothstep( 0.42, 0.52, nl ) * 0.2 + smoothstep( 0.8, 0.88, nl ) * 0.08;
  reflectedLight.directDiffuse += directLight.color * vec3( 0.5, 0.13, 0.12 ) * smoothstep( -0.16, 0.0, nl ) * ( 1.0 - smoothstep( 0.02, 0.13, nl ) ) * 0.5 * BRDF_Lambert( material.diffuseColor );
  #else
  float dotNL = smoothstep( -0.06, 0.16, nl ) * 0.8 + smoothstep( 0.38, 0.8, nl ) * 0.2;
  reflectedLight.directDiffuse += directLight.color * vec3( 0.3, 0.1, 0.05 ) * smoothstep( -0.2, 0.0, nl ) * ( 1.0 - smoothstep( 0.0, 0.2, nl ) ) * 0.35 * BRDF_Lambert( material.diffuseColor );
  #endif`);

/* The edge of a shadow is worked out from sixteen looks at the sun's picture. Most of the land is nowhere near an edge, so six are taken first, and if they
   agree that is the answer. With plain paint it is four looks and no more. */
{ const k = "shadowmap_pars_fragment", a = C[k].indexOf("#elif defined( SHADOWMAP_TYPE_PCF_SOFT )"), b = C[k].indexOf("#elif defined( SHADOWMAP_TYPE_VSM )"); if (a > 0 && b > a) C[k] = (C[k].slice(0, a) + `#elif defined( SHADOWMAP_TYPE_PCF_SOFT )
      ivec2 last = ivec2( shadowMapSize ) - 1;
      #define SUN(i, j) step( shadowCoord.z, unpackRGBAToDepth( texelFetch( shadowMap, clamp( b + ivec2( i, j ), ivec2( 0 ), last ), 0 ) ) )
      #ifdef SIMPLE
      vec2 g = shadowCoord.xy * shadowMapSize - 0.5, f = fract( g ); ivec2 b = ivec2( floor( g ) );
      shadow = mix( mix( SUN(0, 0), SUN(1, 0), f.x ), mix( SUN(0, 1), SUN(1, 1), f.x ), f.y );
      #else
      vec2 g = shadowCoord.xy * shadowMapSize + 0.5, f = fract( g ); ivec2 b = ivec2( floor( g ) ) - 1;
      float s00 = SUN(-1, -1), s30 = SUN(2, -1), s03 = SUN(-1, 2), s33 = SUN(2, 2), s11 = SUN(0, 0), s22 = SUN(1, 1), all6 = s00 + s30 + s03 + s33 + s11 + s22;
      if ( all6 < 0.5 ) shadow = 0.0; else if ( all6 > 5.5 ) shadow = 1.0; else {
        float r0 = mix( s00, s30, f.x ) + SUN(0, -1) + SUN(1, -1), r1 = mix( SUN(-1, 0), SUN(2, 0), f.x ) + s11 + SUN(1, 0), r2 = mix( SUN(-1, 1), SUN(2, 1), f.x ) + SUN(0, 1) + s22, r3 = mix( s03, s33, f.x ) + SUN(0, 2) + SUN(1, 2);
        shadow = ( mix( r0, r3, f.y ) + r1 + r2 ) / 9.0; }
      #endif
    ` + C[k].slice(b)); else console.warn("[tmb] shadows as they come"); }

const patch = (o) => (sh) => {
  const cel = o.cel == null ? !!(o.local || o.map) : o.cel > 0.5, folk = !!(o.local || o.map);
  Object.assign(sh.uniforms, { uTime: U.time, sunDir: U.sunDir, glowCol: U.glowCol, fogFar: U.fogFar, uNight: U.night, uDark: U.dark, uWind: U.wind, uMe: U.me, clip0: U.clip0, clip1: U.clip1, uRain: U.rainy, uWet: U.wet, uWhite: U.white, uGust: U.gust, uWindWave: U.windWave, uWindStyle: U.windStyle, uLawnA: U.lawnA, uMist: U.mist, uMistCol: U.mistCol, uTint: o.tint || val(new THREE.Vector4(0, 0, 0, 0)), uFade: o.fade || val(1), uCloudy: U.cloudy, groundTex: U.ground, uNoise: U.noise }, o.ground ? { uTown: U.town, uTownR: U.townR, uTownW: U.townW } : null, gradeUniforms(), TEXU);
  sh.uniforms.fogColor = U.fogColor;
  sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
    attribute vec3 aux; varying vec3 vAux; ${o.leaf ? "attribute vec2 luv; varying vec2 vLuv;" : ""} ${o.pick ? "attribute float cell; varying float vBark;" : ""} ${o.ground ? "attribute vec4 splat; attribute vec2 splat2; varying vec4 vSplat; varying vec2 vSplat2;" : ""} ${o.lawn ? "uniform vec4 uWindWave, uWindStyle; varying vec2 vWaveN;" : ""} varying vec3 vWorld; varying vec3 vObj; uniform float uTime; uniform vec3 uWind, uMe; uniform vec4 clip0; ${o.sway || o.lawn ? GUST_GLSL : ""}`)
    .replace("#include <begin_vertex>", `#include <begin_vertex>
    vAux = aux; vObj = position; ${o.leaf ? "vLuv = luv;" : ""} ${o.pick ? "vLuv += vec2(mod(cell, 4.0) * 0.25, floor(cell * 0.25 + 0.01) * 0.5); if (aux.z > -0.5) vBark = 1.0; else vBark = 0.0;" : ""} ${o.ground ? "vSplat = splat; vSplat2 = splat2;" : ""}
    ${o.sway ? `{ vec3 root = vec3(0.0);
      #ifdef USE_INSTANCING
      root = instanceMatrix[3].xyz;
      #endif
      float w = aux.x, ph = dot(root.xz, vec2(0.13, 0.17)); vAux.x = 0.0;
      transformed.xz += uWind.xy * w * (0.5 + 0.5 * sin(uTime * 1.3 + ph) + 0.22 * sin(uTime * 4.1 + ph * 3.0 + position.y * 2.0)) * uWind.z * ${o.sway.toFixed(3)}; transformed.xz += uGust.xy * gustAt(root.xz + position.xz) * w * ${(o.sway * 2.2).toFixed(3)};
      transformed.y += sin(uTime * 2.3 + ph * 2.0 + position.x * 3.0) * w * 0.02; }` : ""}
    ${o.far ? `vAux.x = 0.0;
      #ifdef USE_INSTANCING
      { vec3 r0 = instanceMatrix[3].xyz; if (r0.x > clip0.x && r0.z > clip0.y && r0.x < clip0.z && r0.z < clip0.w) transformed *= 0.0; }
      #endif` : ""}`)
    .replace("#include <fog_vertex>", `{ vec4 wp = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
      wp = instanceMatrix * wp;
      #endif
      vWorld = (modelMatrix * wp).xyz; }`)
    .replace("#include <fog_pars_vertex>", "");
  if (cel) sh.fragmentShader = "#define CEL\n" + sh.fragmentShader; if (TUNE.simple) sh.fragmentShader = "#define SIMPLE\n" + sh.fragmentShader;
  sh.fragmentShader = sh.fragmentShader.replace("#include <fog_pars_fragment>", `${AIR}
    uniform vec2 uCloudy; ${o.foot || o.stone ? "uniform highp sampler2D groundTex;" : ""} ${o.lawn ? "uniform float uLawnA; varying float vShade; varying vec2 vWaveN;" : ""}
    varying vec3 vAux; ${o.leaf ? "varying vec2 vLuv;" : ""} ${o.pick ? "varying float vBark;" : ""} ${o.ground ? "varying vec4 vSplat; varying vec2 vSplat2; uniform vec4 uTown, uTownR, uTownW[6], uWindWave, uWindStyle;" : ""} varying vec3 vWorld; varying vec3 vObj; uniform float uTime, uNight, uDark, uRain, uWet, uWhite, uFade; uniform vec4 clip0, clip1, uTint; ${o.leaf && o.sway ? "uniform vec3 uMe;" : ""}
    ${NOISE_TEX} ${CLOUD_GLSL} ${SURF_GLSL} ${o.stone ? STONE_GLSL : ""}`)
    .replace("#include <clipping_planes_fragment>", `${o.clip ? `if (vWorld.x > clip${o.clip - 1}.x && vWorld.z > clip${o.clip - 1}.y && vWorld.x < clip${o.clip - 1}.z && vWorld.z < clip${o.clip - 1}.w) discard;` : ""}
      ${o.fade ? "if (uFade < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > uFade) discard;" : "" /* only where something does fade: a phone's card cannot throw hidden work away early in a shader with a discard in it, used or not */}`)
    .replace("#include <color_fragment>", `#include <color_fragment>
      float vAux2 = vAux.y; vec2 tilt = vec2(0.0); vec3 wn = normalize(vNormal * mat3(viewMatrix)) * (gl_FrontFacing ? 1.0 : -1.0), tp = ${o.local ? "vObj" : "vWorld"}, tdx = dFdx(tp), tdy = dFdy(tp);
      ${o.pick ? "if (vBark > 0.5) diffuseColor.rgb = vec3(0.13, 0.075, 0.045);" : ""}
      ${o.leaf ? `if (vAux.z < -0.5) { vec4 lf = texture2D(leafTex, vLuv); { // a card seen from its edge is a streak and not a leaf, so it goes (unless it is lying on the ground); and small leaves far off keep the ground they cover, or the wood goes thin with distance
        vec3 gn = normalize(cross(tdx, tdy)); vec2 lw = fwidth(vLuv) * vec2(2048.0, 1024.0); lf.a *= max(smoothstep(0.06, 0.3, abs(dot(gn, normalize(cameraPosition - vWorld)))), smoothstep(0.85, 0.95, abs(gn.y))) * (1.0 + 0.28 * max(0.0, log2(max(lw.x, lw.y)))); if (lf.a < 0.42) discard; if (relief > 0.5 && max(lw.x, lw.y) < 5.0) { vec3 ln = texture2D(leafN, vLuv).rgb; float kn = smoothstep(5.0, 1.5, max(lw.x, lw.y)); tilt = (ln.xy * 2.0 - 1.0) * kn; stuff = vec4(1.0, ln.b, 0.0, kn); } } ${o.sway ? `{ // nobody plays with a face full of leaves: those against the lens thin out, and those between it and you
        vec3 ca = vWorld - cameraPosition, to = uMe + vec3(0.0, 1.2, 0.0) - cameraPosition; float L = length(to), u = dot(ca, to) / max(L, 0.01), off = length(ca - to * (u / max(L, 0.01))), clear = min(smoothstep(0.9, 3.0, length(ca)), L > 14.0 || u > L - 0.2 ? 1.0 : smoothstep(0.45, 1.7, off + max(0.0, u - L + 1.2) * 1.2)); if (clear < 0.99 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > clear * 0.93 + 0.07) discard; }` : ""} diffuseColor.rgb *= mix(vec3(1.02), ratio(lf.rgb), 0.72); /* a crown is a mass of colour first and leaves second */ ${TUNE.simple ? "" : "diffuseColor.rgb *= mix(vec3(0.88, 0.97, 1.07), vec3(1.13, 1.03, 0.88), vn(vWorld.xz * 0.12 + 7.0));"} /* and no two standing together are quite one green */ } else` : ""} if (vAux.z > 0.5) ${o.leaf ? `{ vec3 bk = lay(floor(vAux.z - 0.5), tp, tdx, tdy, wn, 0.75); if (vAux.z > 19.5 && vAux.z < 20.5) { bk = mix(vec3(1.0), bk, 0.25); float mk = vn(vec2(atan(vObj.x, vObj.z) * 1.1 + 4.0, vObj.y * 7.0)), m2 = vn(vec2(atan(vObj.x, vObj.z) * 2.3 + 14.0, vObj.y * 23.0)); bk *= mix(vec3(1.0), vec3(0.3, 0.27, 0.33), max(smoothstep(0.76, 0.84, mk), smoothstep(0.84, 0.9, m2) * 0.6)); } /* birch: pale, with its marks drawn on it */ diffuseColor.rgb *= bk; }` : `{ ${o.foot ? `float laid = floor(fract(vAux.z) * 256.0 + 0.5) - 1.0; if (laid > -0.5 && laid < 112.5) { /* a floor laid along its street (cities.js, along): the scan is turned with it, and the relief turned back */ float an = laid * 0.0280499, ca = cos(an), sa = sin(an); mat2 T = mat2(ca, -sa, sa, ca); vec3 q = tp, qx = tdx, qy = tdy; q.xz = T * q.xz; qx.xz = T * qx.xz; qy.xz = T * qy.xz; diffuseColor.rgb *= lay(floor(vAux.z - 0.5), q, qx, qy, vec3(0.0, 1.0, 0.0), 0.9); bump.xz = bump.xz * T; } else` : ""} ${o.stone ? "if (abs(vAux.z - 3.5) < 0.9) diffuseColor.rgb = stone(diffuseColor.rgb, tp, tdx, tdy, wn, step(3.5, vAux.z), vWorld); else" : ""} ${o.worn ? `if (abs(vAux.z - 17.0) < 0.5 || abs(vAux.z - 31.0) < 0.5) { /* cloth cut by the tailor: colour first and weave a long way second, or a robe across a street is all moire; and it falls in folds, round whoever is in it */ vec3 wv = lay(floor(vAux.z - 0.5), tp, tdx, tdy, normalize(cross(tdx, tdy)), 0.2); float an = atan(vObj.x, vObj.z), fo = sin(an * 15.0 + vn(vec2(an * 3.0, vObj.y * 1.7)) * 5.0); diffuseColor.rgb *= mix(vec3(1.0), wv, 0.35) * mix(vec3(1.0), mix(vec3(0.8, 0.79, 0.88), vec3(1.05), smoothstep(-0.75, -0.1, fo)), smoothstep(0.7, 0.3, abs(wn.y))); } else` : ""} diffuseColor.rgb *= lay(floor(vAux.z - 0.5), tp, tdx, tdy, ${o.local ? "normalize(cross(tdx, tdy))" : "wn"}, ${o.local ? "0.35" : "0.75"}); }`}
      ${o.foot ? `if (vAux.z > 0.5) { float la = vAux.z - 1.0; float wall = 1.0 - smoothstep(0.3, 0.6, abs(wn.y)); vec2 wu = vec2(vWorld.x * 0.8 + vWorld.z * 0.6, vWorld.z * 0.8 - vWorld.x * 0.6); float big = vn(wu * 0.21 + vWorld.y * 0.17), run = 0.5; diffuseColor.rgb *= 0.86 + 0.28 * big;
        #ifndef SIMPLE
        run = vn(vec2(dot(wu, vec2(1.0, 0.7)) * 1.9, vWorld.y * 0.22));
        #endif
        if (abs(la - 8.0) < 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.74, 0.68, 0.58), smoothstep(0.56, 0.86, run) * wall * 0.8); else if (la > 9.5 && la < 13.5 && wn.y > 0.25) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.15, 0.05), smoothstep(0.66, 0.92, big * 0.6 + run * 0.5) * 0.5); }` : ""}
      if (vAux.x > 1.0) diffuseColor.rgb = mix(vec3(0.05, 0.08, 0.12) + 0.05 * vn(vWorld.xy * 0.7 + vWorld.zz), diffuseColor.rgb, smoothstep(0.2, 0.7, uDark));
      ${o.detail || ""}
      ${folk ? "" : `if (uWhite > 0.01 && vAux.x < 0.9) { float lie = smoothstep(0.3, 0.75, wn.y + (vn(vWorld.xz * 0.9) - 0.5) * 0.5 + (vn(vWorld.xz * 4.7) - 0.5) * 0.25 + uWhite * 0.45 - 0.45); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.79, 0.9), lie * uWhite * ${o.lawn ? "0.5" : o.leaf ? "0.72" : "0.9"}); } // snow lies on what faces up, thin in places and never on people`}
      ${folk || o.lawn ? "" : `float pud = 0.0; if (uWet > 0.01) { float flat1 = smoothstep(0.55, 0.95, wn.y); ${o.ground ? "pud = smoothstep(0.94, 0.99, wn.y) * (0.15 + 0.85 * smoothstep(0.3, 0.7, max(vSplat.w, vSplat2.x))) * smoothstep(0.74 - uWet * 0.22, 0.8 - uWet * 0.2, vn(vWorld.xz * 0.42) * 0.72 + vn(vWorld.xz * 1.7) * 0.28);" : o.foot ? "pud = flat1 * 0.3 * smoothstep(0.35, 0.8, vn(vWorld.xz * 0.9));" : ""} diffuseColor.rgb *= 1.0 - uWet * (0.1 + 0.2 * flat1); diffuseColor.rgb *= 1.0 - pud * uWet * 0.45; }`}`)
    .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      ${o.leaf ? "if (vAux.z < -0.5) normal = normalize(normalize(vNormal) + vec3(tilt * 0.3, 0.0));" : ""} ${o.lawn ? "normal = normalize((viewMatrix * vec4(vWaveN.x, 1.0, vWaveN.y, 0.0)).xyz);" : "normal = normalize(normal + (viewMatrix * vec4(bump, 0.0)).xyz);"}`)
    .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
      ${o.lawn || TUNE.simple ? "" : "if (pbr > 0.5) { reflectedLight.indirectDiffuse *= stuff.x; reflectedLight.directDiffuse *= mix(1.0, stuff.x, 0.45); }" /* hollows get less of the sky, and a little less of the sun */}
      { float cs = ${o.lawn ? "vShade" : "cloudShade(vWorld.xz + vWorld.y * vec2(-0.5))"}; reflectedLight.directDiffuse *= 1.0 - cs; }
      ${o.foot ? `if (vWorld.x > clip0.x && vWorld.z > clip0.y && vWorld.x < clip0.z && vWorld.z < clip0.w) { float up = vWorld.y - texelFetch(groundTex, ivec2(floor(vWorld.xz * 0.5 + 0.5)) & 511, 0).r; float f = up > -1.5 ? smoothstep(0.0, 1.7, up + (vn(vWorld.xz * 1.7 + vWorld.y) - 0.5) * 0.7) : 1.0; if (abs(fract(vAux.z) - 0.222) < 0.22) f = 1.0; /* a laid floor is the ground, not the foot of a wall */ float under = smoothstep(0.2, -0.7, wn.y) * 0.25; reflectedLight.directDiffuse *= mix(0.8, 1.0, f); reflectedLight.indirectDiffuse *= mix(0.6, 1.0, f) * (1.0 - under); }` : ""}`)
    .replace("#include <fog_fragment>", "")
    .replace("#include <opaque_fragment>", `
      ${folk ? `{ // people out of the sun: less of the sky's violet than the land takes, and skin goes to peach, never to grey
        diffuseColor.rgb = max(diffuseColor.rgb, 0.0); vec3 ind = max(reflectedLight.indirectDiffuse, 0.0), W = vec3(0.33); float am = min(dot(ind, W) / max(dot(diffuseColor.rgb, W), 0.004), 1.0), gr = diffuseColor.g / max(diffuseColor.r, 1e-3), br = diffuseColor.b / max(diffuseColor.r, 1e-3);
        float skin = smoothstep(0.95, 0.86, gr) * smoothstep(0.24, 0.34, gr) * smoothstep(0.1, 0.18, br) * smoothstep(0.02, 0.1, gr - br) * step(abs(vAux.z), 0.5), day = 1.0 - uNight * 0.55;
        vec3 warm = diffuseColor.rgb * am * mix(vec3(1.2, 1.12, 1.1), vec3(1.95, 1.36, 1.14), skin); outgoingLight += (warm - ind) * mix(0.6, 1.0, skin) * day; }` : ""}
      vec3 V = normalize(vViewPosition), Nn = normalize(normal); float rim = 1.0 - max(dot(V, Nn), 0.0);
      vec3 L = normalize((viewMatrix * vec4(sunDir, 0.0)).xyz); float toSun = smoothstep(-0.3, 0.7, dot(L, Nn));
      #ifdef CEL
      rim = smoothstep(0.58, 0.68, rim) * 0.95 * (0.3 + 0.7 * toSun); // wide and clean: it is what lifts a figure off a painted background
      #else
      rim = rim * rim * rim * (0.35 + 0.65 * toSun);
      #endif
      if (vAux.z < -0.5) { rim *= 0.5; float thru = max(dot(-V, L), 0.0); outgoingLight += diffuseColor.rgb * vec3(1.15, 1.1, 0.6) * glowCol * thru * thru * thru * (0.12 + 0.88 * step(0.05, dot(reflectedLight.directDiffuse, vec3(0.33)))) * 0.5 * (1.0 - uNight * 0.8); /* the sun, through the leaf */ } outgoingLight += diffuseColor.rgb * glowCol * rim * ${(o.rim == null ? 0.25 : o.rim).toFixed(2)} * (1.0 - uNight * 0.6);
      if (vAux2 > 0.01) { vec3 H = normalize(L + V); float sp = max(dot(H, Nn), 0.0), lum = dot(reflectedLight.directDiffuse, vec3(0.33));
        if (vAux.y > 0.295 && vAux.y < 0.345) { // hair: one broken band of light round the head, not a spot
          float up = dot(Nn, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)); float band = up + (vn(vec2(atan(vObj.x, vObj.z) * 9.0, 0.5)) - 0.5) * 0.24; outgoingLight += (diffuseColor.rgb * 0.8 + 0.12) * smoothstep(0.42, 0.47, band) * smoothstep(0.66, 0.6, band) * (0.25 + 0.75 * toSun) * (1.0 - uNight * 0.6) * 0.75;
        } else { if ((vAux.z > 21.5 && vAux.z < 22.5) || (vAux.z > 24.5 && vAux.z < 27.5)) { // metal is painted as what it is looking at: pale sky, a dark line where the land begins, and the warm ground under it
            vec3 up3 = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); float ry = dot(reflect(-V, Nn), up3) + (vn(vObj.xz * 46.0 + vObj.y * 31.0) - 0.5) * 0.1, sky = smoothstep(0.06, 0.16, ry), high = smoothstep(0.5, 0.62, ry), low = smoothstep(-0.12, -0.6, ry);
            vec3 seen = mix(mix(vec3(0.36, 0.38, 0.5), vec3(0.72, 0.68, 0.7), low), mix(vec3(0.94, 1.02, 1.2), vec3(1.3, 1.36, 1.48), high), sky); outgoingLight *= mix(vec3(1.0), seen, min(1.0, vAux2 * 1.15)); }
          float brush = (vn(vWorld.xy * 34.0 + vWorld.z * 21.0) - 0.5) * 0.05; float s1 = smoothstep(0.955, 0.972, sp + brush), s2 = smoothstep(0.82, 0.9, sp + brush) * 0.28, sky = smoothstep(0.15, 0.75, dot(Nn, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz))) * 0.16; outgoingLight += ((s1 * 1.1 + s2) * mix(glowCol, diffuseColor.rgb, 0.35) * (0.3 + lum) + sky * mix(fogColor, diffuseColor.rgb, 0.5) + pow(rim, 0.8) * 0.3 * glowCol) * vAux2; } }
      ${o.lawn || TUNE.simple ? "" : `if (pbr > 0.5 && stuff.w > 0.01) { /* What it is made of. GGX for the sun, as in any physically based renderer, and for the sky a two-tone one looked up by which way the surface throws the eye; energy
           kept between the two, a metal tinting both. What is drawn is that the highlight is squeezed so it has an edge and never burns out, and that rain fills in the roughness. */
        float ro = clamp(stuff.y, 0.07, 1.0), me = stuff.z; ${folk ? "" : "ro = mix(ro, 0.2, uWet * (0.25 + 0.55 * smoothstep(0.3, 0.9, wn.y)));"} float al = ro * ro, a2 = al * al, NV = max(dot(Nn, V), 0.03); vec3 Hp = normalize(L + V); float NH = max(dot(Nn, Hp), 0.0), VH = max(dot(V, Hp), 0.0), dd2 = NH * NH * (a2 - 1.0) + 1.0;
        vec3 F0 = mix(vec3(0.045), min(diffuseColor.rgb * 1.6, vec3(0.95)), me), F = F0 + (1.0 - F0) * pow(1.0 - VH, 5.0); vec3 sunIn = reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(0.03)); // what of the sun gets here: its shadow, cloud and angle are in it already
        float D = a2 / (3.1416 * dd2 * dd2), vis = 0.25 / mix(max(dot(Nn, L), 0.0) * NV * 2.0 + 0.02, 1.0, 0.5 + 0.5 * al); vec3 sp3 = sunIn * F * min(D * vis, 24.0) * 3.1416; sp3 = sp3 / (1.0 + dot(sp3, vec3(0.33)) * 0.55);
        float ry = dot(reflect(-V, Nn), normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)), fres = pow(1.0 - NV, 5.0); vec3 env = mix(fogColor * vec3(0.36, 0.34, 0.34), mix(fogColor, fogColor * vec3(0.62, 0.78, 1.08), smoothstep(0.2, 0.9, ry)), smoothstep(-0.25 - ro * 0.5, 0.15 + ro * 0.5, ry)), Fe = (F0 + max(vec3(1.0 - ro) - F0, 0.0) * fres) * (1.0 - ro * 0.55);
        float take = stuff.w * ${folk ? "(vAux2 > 0.01 ? 0.45 : 0.8)" : "1.0"}; outgoingLight = outgoingLight * (1.0 - (F0.g * 0.35 * me) * take) + (sp3 + env * Fe * stuff.x * 0.75) * take; }`}
      ${folk || o.lawn ? "" : `if (pud > 0.02) { // the sky, lying on the road
        vec3 vr = normalize(cameraPosition - vWorld); float fr = 0.1 + 0.6 * pow(1.0 - max(vr.y, 0.0), 4.0); outgoingLight = mix(outgoingLight * 0.85, mix(fogColor, vec3(0.42, 0.55, 0.75) * (1.0 - uNight * 0.8), 0.45) * 0.7 + glowCol * pow(max(dot(reflect(-vr, vec3(0.0, 1.0, 0.0)), sunDir), 0.0), 60.0) * 1.5 * (1.0 - uNight), clamp(pud * uWet * fr, 0.0, 0.6)); }`}
      float gl = vAux.x > 1.0 ? (vAux.x - 1.0) * smoothstep(0.2, 0.7, uDark) : vAux.x; outgoingLight += diffuseColor.rgb * gl * 2.2;
      outgoingLight = mix(outgoingLight, uTint.rgb, uTint.a);
      outgoingLight = air(outgoingLight, vWorld - cameraPosition);
      #include <opaque_fragment>${o.lawn ? "\n gl_FragColor.a = uLawnA; // under 1 tells the last pass to leave the soft corners off the blades; with no last pass it must be 1" : ""}`);
};
export const NOISE_GLSL = `
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }`;
/* The same thing out of U.noise: one look instead of four sums. The four neighbours are blended by the card itself. */
export const NOISE_TEX = `
uniform highp sampler2D uNoise;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return textureLod(uNoise, (i + f + 0.5) * 0.00390625, 0.0).r; }`;
/* The shade of the clouds: great soft shapes sliding downwind, the same everywhere in the world. uCloudy: how much sky is
   covered, how dark it falls. */
/* Bare rock standing in country (shapes.js). Over the painted stone (tools/bake-painted.py, rock and cliff) goes what no tile can have, worked out where it stands: beds that run on from one stone to its neighbour, stains where the rain comes down, warm and cool in washes, lichen; and then whatever grows round it grows up over it, in the very
   colour the ground has there (terrain.js keeps it for the grass), on what faces up and round the foot. So it has come up through the turf, and in snow it has snow on. */
export const STONE_GLSL = `
vec4 turfAt(ivec2 c, out float h) { vec4 g = texelFetch(groundTex, c & 511, 0); h = g.r; return vec4(pow(vec3(floor(g.b / 4096.0), floor(mod(g.b, 4096.0) / 64.0), mod(g.b, 64.0)) / 63.0, vec3(2.1)), g.g); }
vec3 stone(vec3 base, vec3 p, vec3 dx, vec3 dy, vec3 n, float cliff, vec3 w) {
  float big = vn(p.xz * 0.31 + p.y * 0.23), side = 1.0 - smoothstep(0.35, 0.85, abs(n.y)); float z = mix(1.7, 1.0, cliff); vec3 c = lay(2.0 + cliff, p * z, dx * z, dy * z, n, 0.9) * mix(vec3(0.86, 0.95, 1.05), vec3(1.12, 1.03, 0.9), smoothstep(0.25, 0.75, big));
  float t = dot(p, vec3(0.17, 1.0, 0.12)) + (big - 0.5) * 1.3, fine = vn(p.xz * 2.7 + p.y * 2.1);
  #ifndef SIMPLE
  float bed = vn(vec2(t * 1.7, 3.0)) * 0.6 + vn(vec2(t * 5.7, big * 3.0)) * 0.4, run = vn(vec2(dot(p.xz, vec2(1.0, 0.7)) * 1.9, p.y * 0.22));
  c *= mix(1.0, mix(0.8, 1.14, smoothstep(0.25, 0.72, bed)), side * mix(0.8, 0.5, cliff)); c *= 1.0 - side * 0.3 * smoothstep(0.55, 0.85, run);
  float li = vn(p.xz * 3.7 + p.y * 3.1 + 5.0) * 0.65 + big * 0.35; c = mix(c, vec3(1.32, 1.24, 0.94), smoothstep(0.66, 0.74, li) * 0.4);
  #endif
  c *= base;
  if (w.x > clip0.x && w.z > clip0.y && w.x < clip0.z && w.z < clip0.w) { vec2 q = w.xz * 0.5, b = floor(q), f = q - b; ivec2 k = ivec2(b); float h0, h1, h2, h3; vec4 g = mix(mix(turfAt(k, h0), turfAt(k + ivec2(1, 0), h1), f.x), mix(turfAt(k + ivec2(0, 1), h2), turfAt(k + 1, h3), f.x), f.y); float up = w.y - mix(mix(h0, h1, f.x), mix(h2, h3, f.x), f.y), fray = (fine - 0.5) * 0.6 + (big - 0.5) * 0.5;
    c *= mix(0.62, 1.0, smoothstep(-0.1, 0.9, up)); float lie = smoothstep(0.62, 0.78, n.y + fray * 0.6) * mix(0.9, 0.55, smoothstep(1.0, 6.0, up)), foot = smoothstep(0.42, 0.1, up + fray * 0.6) * 0.85; c = mix(c, g.rgb * (0.72 + 0.5 * fine), max(lie, foot) * max(smoothstep(0.1, 0.6, g.a), smoothstep(0.5, 0.7, min(g.r, g.g)))); }
  return c; }`;
export const CLOUD_GLSL = `
float cloudShade(vec2 w) { if (uCloudy.y < 0.01) return 0.0; vec2 p = w * 0.0034 + uTime * vec2(0.0075, 0.0042); 
  #ifdef SIMPLE
  float n = vn(p) * 0.72 + vn(p * 2.7 + 5.0) * 0.28;
  #else
  float n = vn(p) * 0.62 + vn(p * 2.3 + 5.0) * 0.27 + vn(p * 5.1) * 0.11;
  #endif
  return smoothstep(0.7 - uCloudy.x * 0.32, 0.82 - uCloudy.x * 0.3, n) * uCloudy.y; }`;

const made = new Set();
/**
 * A painted material. cel: 1 clean steps (the default for anything `local`: people, beasts, things carried), 0 softer ones. foot: a wall,
 * weathered, and darker where it meets the ground. sway: how far wind moves it (aux.x is then the weight). far: an instance standing inside the
 * near ring hides (its near self is drawn). clip: 1|2 discards inside that ring. tint: a uniform vec4 laid over all.
 */
export function paint(o) {
  o = o || {};
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: o.double ? THREE.DoubleSide : THREE.FrontSide, fog: false, map: o.map || null, alphaTest: o.map ? 0.5 : 0 });
  if (o.offset) { m.polygonOffset = true; m.polygonOffsetFactor = o.offset; m.polygonOffsetUnits = o.offset; }
  m.onBeforeCompile = patch(o);
  m.customProgramCacheKey = () => "p" + [o.sway || 0, o.far ? 1 : 0, o.clip || 0, o.rim == null ? "" : o.rim, o.detail ? o.detail.length : 0, o.leaf ? 1 : 0, o.ground ? 1 : 0, o.local ? 1 : 0, o.map ? 1 : 0, o.cel == null ? "" : o.cel, o.foot ? 1 : 0, o.lawn ? 1 : 0, o.stone ? 1 : 0, o.worn ? 1 : 0, o.pick ? 1 : 0, o.fade ? 1 : 0, TUNE.simple ? "s" : ""].join("_");
  made.add(m); m.addEventListener("dispose", () => made.delete(m));
  return m;
}
/** The ink round a figure: the same shape pushed out a little, seen from inside. */
export function ink(width) {
  const m = new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true, fog: false });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.fogFar = U.fogFar; sh.uniforms.fogColor = U.fogColor; sh.uniforms.sunDir = U.sunDir; sh.uniforms.glowCol = U.glowCol; sh.uniforms.uWide = val(width || 0.011); sh.uniforms.uNight = U.night; sh.uniforms.uMist = U.mist; sh.uniforms.uMistCol = U.mistCol; Object.assign(sh.uniforms, gradeUniforms());
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uWide; varying vec3 vRay;")
      .replace("#include <begin_vertex>", "#include <beginnormal_vertex>\n#include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <begin_vertex>")
      .replace("#include <skinbase_vertex>\n\t#include <skinnormal_vertex>\n\t#include <defaultnormal_vertex>", "")
      .replace("#include <project_vertex>", `{ vec4 q = modelViewMatrix * vec4(transformed, 1.0); transformed += normalize(objectNormal) * uWide * clamp(-q.z * 0.32, 0.55, 3.2); }\n#include <project_vertex>\nvRay = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;`);
    // three only skins normals when something asks for them; ask
    sh.vertexShader = sh.vertexShader.replace("#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )", "#if 0").replace("#include <skinnormal_vertex>", "#ifdef USE_SKINNING\n#include <skinnormal_vertex>\n#endif");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRay; uniform float uNight;" + AIR)
      .replace("#include <opaque_fragment>", "outgoingLight = diffuseColor.rgb * mix(vec3(0.26, 0.17, 0.2), vec3(0.1, 0.09, 0.16), uNight); outgoingLight = air(outgoingLight, vRay);\n#include <opaque_fragment>");
  };
  m.customProgramCacheKey = () => "ink";
  return m;
}
/** Shared by the hand-written shaders: grass, water, sky, spells. */
export const airUniforms = () => ({ fogColor: U.fogColor, sunDir: U.sunDir, glowCol: U.glowCol, fogFar: U.fogFar, uTime: U.time, uNight: U.night, sunCol: U.sunCol, shadeCol: U.shadeCol, uWind: U.wind, uMist: U.mist, uMistCol: U.mistCol, uNoise: U.noise, ...gradeUniforms() });
