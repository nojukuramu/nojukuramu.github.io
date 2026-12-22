/* light.js — the air, the sun's shadows and the film: the parts of the light
 * that every surface shares, whatever its material.
 *
 * three.js builds each material's shader out of named chunks, so a chunk
 * changed here, before anything has compiled, changes the light for all of
 * them — the arena, the soldiers, the props — with nobody having to ask.
 * Three are changed:
 *
 *   - the fog. three's is one flat colour laid on after the film curve. This
 *     one is air: thin with distance, thicker near the floor, cool away from
 *     the sun and glowing towards it, and mixed in before the curve, so it is
 *     light and not paint. It is capped, because this is a shooter: a player
 *     across the arena is hazy, never hidden;
 *   - the shadows. One map over the whole arena is seven centimetres to a
 *     texel. There are two: a sharp one that follows you, and one of the whole
 *     arena drawn once. A surface reads the sharp one where it reaches and
 *     fades to the other where it ends;
 *   - the film: ACES, then a light grade — warm lights, cool shade. It lives
 *     in the shader and not in a pass, so every quality tier and the gun in
 *     your hands get the same one. */

import * as THREE from "three";

/** Towards the sun: low enough for long shadows, high enough to clear the walls and reach the floor, and across
    the arena from the burst main (map.js, TORRENT), so the fall is lit. */
export const SUN_DIR = new THREE.Vector3(-0.6, 0.6, -0.52).normalize();
export const SUN_COLOR = 0xffc38a;
const v3 = (v) => "vec3(" + v.map((x) => x.toFixed(5)).join(", ") + ")";

/** vec3 airFog(vec3 color, vec3 ray, float eyeY): `ray` is from the eye to the point, in world metres. */
export const AIR_GLSL = `
vec3 airLight(vec3 dir) {
  float s = max(dot(dir, ${v3(SUN_DIR.toArray())}), 0.0);
  return mix(vec3(0.38, 0.43, 0.48), vec3(1.02, 0.74, 0.48), 0.12 + 0.5 * s * s) + vec3(1.0, 0.62, 0.32) * pow(s, 10.0) * 0.55;
}
float airThick(vec3 ray, float eyeY) {
  float d = length(ray), low = exp(-max(eyeY, 0.0) / 5.0), dy = ray.y / 5.0;
  float fall = abs(dy) < 0.01 ? 1.0 : (1.0 - exp(-dy)) / dy;
  return min(0.55, 1.0 - exp(-max(d - 6.0, 0.0) * (0.0011 + 0.0017 * low * min(fall, 4.0))));
}
vec3 airFog(vec3 c, vec3 ray, float eyeY) { return mix(c, airLight(normalize(ray + vec3(1e-5))), airThick(ray, eyeY)); }
`;

const C = THREE.ShaderChunk;
C.fog_pars_vertex = "#ifdef USE_FOG\n varying vec3 vAirRay;\n#endif";
C.fog_vertex = "#ifdef USE_FOG\n vAirRay = mvPosition.xyz;\n#endif";
C.fog_pars_fragment = "#ifdef USE_FOG\n varying vec3 vAirRay;\n" + AIR_GLSL + "\n#endif";
C.fog_fragment = "";
/* The view matrix turns the ray back into the world and says how high the eye is. Lines, points and sprites are
   never given one by three.js: theirs is all zeros, and they get plain haze with no sun in it. */
C.tonemapping_fragment = "#ifdef USE_FOG\n gl_FragColor.rgb = airFog(gl_FragColor.rgb, vAirRay * mat3(viewMatrix) + vec3(0.0, 0.0, 1e-4), -dot(viewMatrix[1].xyz, viewMatrix[3].xyz));\n#endif\n" + C.tonemapping_fragment;

C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace("vec3 CustomToneMapping( vec3 color ) { return color; }", `
vec3 CustomToneMapping(vec3 color) {
  color = ACESFilmicToneMapping(color);
  float l = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color *= mix(vec3(0.94, 0.99, 1.08), vec3(1.045, 1.0, 0.93), smoothstep(0.03, 0.6, l));
  // a toe lifted a hair: shade you can see somebody standing in
  return saturate(mix(vec3(l), color, 0.9) * 0.985 + vec3(0.004, 0.005, 0.007));
}`);

/* The second shadow-casting light is the same sun, black: it adds nothing, and is there because a light is how
   three.js hands a shadow map to every material. Light 0 looks itself up in its own map, and past the edge of
   that in light 1's. */
const plain = "getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] )";
const at = C.lights_fragment_begin.indexOf("DirectionalLight directionalLight;");
const head = C.lights_fragment_begin.slice(0, at);
let sunPart = C.lights_fragment_begin.slice(at);
if (sunPart.includes(plain)) {
  sunPart = sunPart.replace("#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )",
    `#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 2 && UNROLLED_LOOP_INDEX == 0
    if (directLight.visible && receiveShadow) {
      vec2 rim = abs(vDirectionalShadowCoord[ 0 ].xy - 0.5) * 2.0; float far = smoothstep(0.86, 0.98, max(rim.x, rim.y));
      float sh = 1.0;
      if (far < 1.0) sh = getShadow(directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ]);
      if (far > 0.0) sh = mix(sh, getShadow(directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ]), far);
      directLight.color *= sh;
    }
    #elif defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 2
    #elif defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )`)
    .replace("RE_Direct( directLight", "#if !defined( USE_SHADOWMAP ) || NUM_DIR_LIGHT_SHADOWS != 2 || UNROLLED_LOOP_INDEX == 0\n RE_Direct( directLight")
    .replace("reflectedLight );", "reflectedLight );\n #endif");
  C.lights_fragment_begin = head + sunPart;
}

/* ---------------------------------------------------------------
   The sun
   --------------------------------------------------------------- */
const NEAR_R = 30, FAR_R = 92;
export function makeSun(scene, intensity) {
  const lamp = (r, near, far, power) => {
    const l = new THREE.DirectionalLight(SUN_COLOR, power), c = l.shadow.camera;
    c.left = c.bottom = -r; c.right = c.top = r; c.near = near; c.far = far;
    l.shadow.bias = -0.0004;
    scene.add(l); scene.add(l.target);
    return l;
  };
  const sun = lamp(NEAR_R, 1, 190, intensity), far = lamp(FAR_R, 10, 330, 0);
  sun.shadow.normalBias = 0.025; far.shadow.normalBias = 0.09;
  far.position.copy(SUN_DIR).multiplyScalar(170);
  far.shadow.autoUpdate = false;
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN_DIR).normalize(), up = new THREE.Vector3().crossVectors(SUN_DIR, right);
  const mid = new THREE.Vector3(), fwd = new THREE.Vector3();
  let bake = 0;
  return {
    sun, far,
    /** Shadows at this size, or none; the whole-arena map is drawn again when they come back. */
    setSize(px) {
      const on = px > 0;
      sun.castShadow = on; far.castShadow = on; far.visible = on;
      if (on && sun.shadow.mapSize.x !== px) for (const l of [sun, far]) {
        l.shadow.mapSize.set(px, px);
        if (l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; }
      }
      if (on) this.bake();
    },
    bake() { bake = 2; },
    /** Is this frame drawing the whole arena's shadows? The bodies should sit it out, or they are left on the floor. */
    baking() { if (!bake) return false; bake--; far.shadow.needsUpdate = true; return true; },
    /** Centre the sharp map a little ahead of the eye, moving it a whole texel at a time so its edges never crawl. */
    follow(cam) {
      cam.getWorldDirection(fwd); fwd.y = 0; if (fwd.lengthSq() > 1e-6) fwd.normalize();
      mid.copy(cam.position).addScaledVector(fwd, NEAR_R * 0.5); mid.y = Math.min(mid.y, 14);
      const t = NEAR_R * 2 / sun.shadow.mapSize.x, a = Math.round(mid.dot(right) / t) * t, b = Math.round(mid.dot(up) / t) * t, c = mid.dot(SUN_DIR);
      sun.target.position.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(SUN_DIR, c);
      sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, 110);      // behind the roof's highest iron (y 40), wherever you stand
    }
  };
}
