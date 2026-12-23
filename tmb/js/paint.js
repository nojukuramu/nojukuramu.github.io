/* paint.js — how everything is lit: one painter for the whole world.
 *
 * The look is an animator's, not a photograph's: light falls in two flat steps with a soft edge, shade is
 * cool and never black, and things the sun is behind get a bright rim. three.js builds its shaders out of
 * named chunks, so the chunk that says how a Lambert surface takes light is replaced here once (the way
 * Hacks' light.js does it) and every material in the game is lit alike without asking.
 *
 * `U` is the weather and the hour as uniforms, shared by reference by every shader below. */

import * as THREE from "three";
import { TEXU, SURF_GLSL } from "./surfaces.js";

const val = (v) => ({ value: v });
export const U = {
  time: val(0), sunDir: val(new THREE.Vector3(0.4, 0.8, 0.3)), sunCol: val(new THREE.Color(1, 1, 1)), shadeCol: val(new THREE.Color(0.5, 0.6, 0.8)),
  fogColor: val(new THREE.Color(0.7, 0.85, 1)), fogFar: val(900), glowCol: val(new THREE.Color(1, 0.8, 0.5)), night: val(0), wind: val(new THREE.Vector3(0.5, 0.2, 1)), rainy: val(0),
  eye: val(new THREE.Vector3()), me: val(new THREE.Vector3()), clip0: val(new THREE.Vector4(1, 1, -1, -1)), clip1: val(new THREE.Vector4(1, 1, -1, -1)), pixel: val(1)
};

export const AIR = `
uniform vec3 fogColor, sunDir, glowCol; uniform float fogFar;
vec3 air(vec3 c, vec3 ray) {
  float d = length(ray), k = 1.0 - exp(-pow(d / fogFar, 1.45) * 1.9); vec3 r = ray / max(d, 1e-3);
  float s = max(dot(r, sunDir), 0.0); k *= 1.0 - 0.35 * smoothstep(0.0, 0.5, r.y);
  return mix(c, mix(fogColor, glowCol, 0.55 * s * s * s), k);
}`;
/* The film, on every tier: a soft shoulder so white stone and fire keep their colour, then the base grade — shade
   leans to blue-violet and light to honey, the middle is lifted a little, and colour that is shy is brought out more
   than colour that is already loud (vibrance), so grass sings and skin does not burn. gfx.js lays the grade that
   changes with the hour and the realm over this one. */
export const FILM = `
vec3 film(vec3 c) {
  c = max(c * toneMappingExposure, 0.0); vec3 x = c * 0.86; x = clamp(x * (1.0 + x * 0.14) / (1.0 + x * 0.36) * 1.1, 0.0, 1.0);
  float l = dot(x, vec3(0.2126, 0.7152, 0.0722)); x *= mix(vec3(0.93, 0.97, 1.13), vec3(1.05, 1.0, 0.93), smoothstep(0.02, 0.55, l));
  float mx = max(x.r, max(x.g, x.b)), mn = min(x.r, min(x.g, x.b)), sat = (mx - mn) / (mx + 1e-4); x = mix(vec3(l), x, 1.0 + 0.28 * (1.0 - sat));
  x = mix(x, x * x * (3.0 - 2.0 * x), 0.16); return clamp(x * 0.985 + vec3(0.004, 0.004, 0.009), 0.0, 1.0);
}`;

const C = THREE.ShaderChunk;
C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace("vec3 CustomToneMapping( vec3 color ) { return color; }", FILM + "\nvec3 CustomToneMapping( vec3 color ) { return film(color); }");
C.lights_lambert_pars_fragment = C.lights_lambert_pars_fragment.replace("float dotNL = saturate( dot( geometryNormal, directLight.direction ) );",
  "float nl = dot( geometryNormal, directLight.direction ); float dotNL = smoothstep( -0.08, 0.2, nl ) * 0.8 + smoothstep( 0.3, 0.95, nl ) * 0.2;");

const patch = (o) => (sh) => {
  Object.assign(sh.uniforms, { uTime: U.time, sunDir: U.sunDir, glowCol: U.glowCol, fogFar: U.fogFar, uNight: U.night, uWind: U.wind, uMe: U.me, clip0: U.clip0, clip1: U.clip1, uRain: U.rainy, uTint: o.tint || val(new THREE.Vector4(0, 0, 0, 0)), uFade: o.fade || val(1) }, TEXU);
  sh.uniforms.fogColor = U.fogColor;
  sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
    attribute vec3 aux; varying vec3 vAux; ${o.leaf ? "attribute vec2 luv; varying vec2 vLuv;" : ""} ${o.ground ? "attribute vec4 splat; attribute vec2 splat2; varying vec4 vSplat; varying vec2 vSplat2;" : ""} varying vec3 vWorld; varying vec3 vObj; uniform float uTime; uniform vec3 uWind, uMe; uniform vec4 clip0;`)
    .replace("#include <begin_vertex>", `#include <begin_vertex>
    vAux = aux; vObj = position; ${o.leaf ? "vLuv = luv;" : ""} ${o.ground ? "vSplat = splat; vSplat2 = splat2;" : ""}
    ${o.sway ? `{ vec3 root = vec3(0.0);
      #ifdef USE_INSTANCING
      root = instanceMatrix[3].xyz;
      #endif
      float w = aux.x, ph = dot(root.xz, vec2(0.13, 0.17)); vAux.x = 0.0;
      transformed.xz += uWind.xy * w * (0.5 + 0.5 * sin(uTime * 1.3 + ph) + 0.22 * sin(uTime * 4.1 + ph * 3.0 + position.y * 2.0)) * uWind.z * ${o.sway.toFixed(3)};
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
  sh.fragmentShader = sh.fragmentShader.replace("#include <fog_pars_fragment>", `${AIR}
    varying vec3 vAux; ${o.leaf ? "varying vec2 vLuv;" : ""} ${o.ground ? "varying vec4 vSplat; varying vec2 vSplat2;" : ""} varying vec3 vWorld; varying vec3 vObj; uniform float uTime, uNight, uRain, uFade; uniform vec4 clip0, clip1, uTint;
    ${NOISE_GLSL} ${SURF_GLSL}`)
    .replace("#include <clipping_planes_fragment>", `${o.clip ? `if (vWorld.x > clip${o.clip - 1}.x && vWorld.z > clip${o.clip - 1}.y && vWorld.x < clip${o.clip - 1}.z && vWorld.z < clip${o.clip - 1}.w) discard;` : ""}
      if (uFade < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > uFade) discard;`)
    .replace("#include <color_fragment>", `#include <color_fragment>
      vec3 wn = normalize(vNormal * mat3(viewMatrix)) * (gl_FrontFacing ? 1.0 : -1.0), tp = ${o.local ? "vObj" : "vWorld"}, tdx = dFdx(tp), tdy = dFdy(tp);
      ${o.leaf ? "if (vAux.z < -0.5) { vec4 lf = texture2D(leafTex, vLuv); if (lf.a < 0.42) discard; diffuseColor.rgb *= ratio(lf.rgb); } else" : ""} if (vAux.z > 0.5) diffuseColor.rgb *= lay(floor(vAux.z - 0.5), tp, tdx, tdy, ${o.local ? "normalize(cross(tdx, tdy))" : "wn"}, ${o.local ? "0.35" : "0.75"});
      if (vAux.x > 1.0) diffuseColor.rgb = mix(vec3(0.05, 0.08, 0.12) + 0.05 * vn(vWorld.xy * 0.7 + vWorld.zz), diffuseColor.rgb, smoothstep(0.25, 0.7, uNight));
      ${o.detail || ""}`)
    .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n normal = normalize(normal + (viewMatrix * vec4(bump, 0.0)).xyz);")
    .replace("#include <fog_fragment>", "")
    .replace("#include <opaque_fragment>", `
      vec3 V = normalize(vViewPosition), Nn = normalize(normal); float rim = pow(1.0 - max(dot(V, Nn), 0.0), 3.0);
      vec3 L = normalize((viewMatrix * vec4(sunDir, 0.0)).xyz);
      if (vAux.z < -0.5) rim *= 0.5; outgoingLight += diffuseColor.rgb * glowCol * rim * ${(o.rim == null ? 0.25 : o.rim).toFixed(2)} * (0.35 + 0.65 * smoothstep(-0.3, 0.7, dot(L, Nn))) * (1.0 - uNight * 0.6);
      float sp = max(dot(normalize(L + V), Nn), 0.0); outgoingLight += (vAux.y > 0.01 ? smoothstep(0.86, 0.93, sp) * 0.75 + pow(rim, 0.7) * 0.4 : 0.0) * vAux.y * mix(glowCol, diffuseColor.rgb, 0.4);
      float gl = vAux.x > 1.0 ? (vAux.x - 1.0) * smoothstep(0.25, 0.7, uNight) : vAux.x; outgoingLight += diffuseColor.rgb * gl * 2.2;
      outgoingLight = mix(outgoingLight, uTint.rgb, uTint.a);
      outgoingLight = air(outgoingLight, vWorld - cameraPosition);
      #include <opaque_fragment>`);
};
export const NOISE_GLSL = `
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }`;

const made = [];
/**
 * A painted material. sway: how far wind moves it (aux.x is then the weight). far: an instance standing inside the
 * near ring hides (its near self is drawn). clip: 1|2 discards inside that ring. tint: a uniform vec4 laid over all.
 */
export function paint(o) {
  o = o || {};
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: o.double ? THREE.DoubleSide : THREE.FrontSide, fog: false, map: o.map || null, alphaTest: o.map ? 0.5 : 0 });
  if (o.offset) { m.polygonOffset = true; m.polygonOffsetFactor = o.offset; m.polygonOffsetUnits = o.offset; }
  m.onBeforeCompile = patch(o);
  m.customProgramCacheKey = () => "p" + [o.sway || 0, o.far ? 1 : 0, o.clip || 0, o.rim == null ? "" : o.rim, o.detail ? o.detail.length : 0, o.leaf ? 1 : 0, o.ground ? 1 : 0, o.local ? 1 : 0, o.map ? 1 : 0].join("_");
  made.push(m);
  return m;
}
/** The ink round a figure: the same shape pushed out a little, seen from inside. */
export function ink(width) {
  const m = new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true, fog: false });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.fogFar = U.fogFar; sh.uniforms.fogColor = U.fogColor; sh.uniforms.sunDir = U.sunDir; sh.uniforms.glowCol = U.glowCol; sh.uniforms.uWide = val(width || 0.011); sh.uniforms.uNight = U.night;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uWide; varying vec3 vRay;")
      .replace("#include <begin_vertex>", "#include <beginnormal_vertex>\n#include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <begin_vertex>")
      .replace("#include <skinbase_vertex>\n\t#include <skinnormal_vertex>\n\t#include <defaultnormal_vertex>", "")
      .replace("#include <project_vertex>", `{ vec4 q = modelViewMatrix * vec4(transformed, 1.0); transformed += normalize(objectNormal) * uWide * clamp(-q.z * 0.32, 0.55, 3.2); }\n#include <project_vertex>\nvRay = mvPosition.xyz;`);
    // three only skins normals when something asks for them; ask
    sh.vertexShader = sh.vertexShader.replace("#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )", "#if 0").replace("#include <skinnormal_vertex>", "#ifdef USE_SKINNING\n#include <skinnormal_vertex>\n#endif");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRay; uniform float uNight;" + AIR)
      .replace("#include <opaque_fragment>", "outgoingLight = diffuseColor.rgb * mix(vec3(0.26, 0.17, 0.2), vec3(0.1, 0.09, 0.16), uNight); outgoingLight = air(outgoingLight, vRay);\n#include <opaque_fragment>");
  };
  m.customProgramCacheKey = () => "ink";
  return m;
}
/** Shared by the hand-written shaders: grass, water, sky, spells. */
export const airUniforms = () => ({ fogColor: U.fogColor, sunDir: U.sunDir, glowCol: U.glowCol, fogFar: U.fogFar, uTime: U.time, uNight: U.night, sunCol: U.sunCol, shadeCol: U.shadeCol, uWind: U.wind });
