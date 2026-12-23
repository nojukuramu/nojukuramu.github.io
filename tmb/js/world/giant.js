/* giant.js — for the two things in this world too big for it: the World Tree and the castle in the sky.
 *
 * Everything else fades into the haze at the edge of what is drawn. These are meant to be looked at from another country, so
 * they get a haze of their own that never quite wins, and past the camera's furthest reach they are drawn smaller and nearer
 * by the same amount, which looks exactly the same and costs one small mesh. Written new: vista.js and the towns' sketches
 * both stop at viewFar. */
import * as THREE from "three"; import { S } from "../state.js"; import { paint, U, airUniforms, NOISE_GLSL } from "../paint.js"; import * as gfx from "../gfx.js";

/** A painted material whose haze belongs to one thing. m.haze.value is its fogFar. */
export function giantPaint(o) { const m = paint(o), was = m.onBeforeCompile; m.haze = { value: 6600 }; m.onBeforeCompile = (sh, r) => { was(sh, r); sh.uniforms.fogFar = m.haze; }; return m; }
/** Stand a mesh at a true place, or at the same place seen through a shorter telescope. Gives the true distance. */
export function stand(mesh, x, y, z, size) {
  const c = gfx.camera.position, dx = x - c.x, dy = y - c.y, dz = z - c.z, d = Math.hypot(dx, dy, dz), most = gfx.camera.far * 0.9, k = Math.min(1, most / (d + size)); mesh.position.set(c.x + dx * k, c.y + dy * k, c.z + dz * k); mesh.scale.setScalar(k); mesh.updateMatrix(); mesh.updateMatrixWorld(true); return d;
}
/** How thick the air is towards something d metres off: a shape at ten kilometres, a thing at one. k: how much it was shrunk. */
export const hazeAt = (d, k) => Math.max(U.fogFar.value, 6400, d * 1.12) * (1 - 0.45 * S.weather.rain) * (k || 1);

/* ---------------- what falls, and what rises ---------------- */
/** One material for curtains of cloud, light and air: uv.x across, uv.y along. col, how fast, how thick, additive or not. */
export function streamMat(col, speed, thick, add) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: Object.assign(airUniforms(), { col: { value: new THREE.Color(col) }, sp: { value: speed }, th: { value: thick }, amt: { value: 1 } }),
    vertexShader: `varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vU; uniform vec3 col; uniform float sp, th, amt, uTime, uNight; ${NOISE_GLSL}
    void main() { float n = vn(vec2(vU.x * 7.0, vU.y * 5.0 - uTime * sp)) * 0.6 + vn(vec2(vU.x * 19.0, vU.y * 13.0 - uTime * sp * 1.7)) * 0.4, e = smoothstep(0.0, 0.25, vU.x) * smoothstep(1.0, 0.75, vU.x) * smoothstep(0.0, 0.06, vU.y) * smoothstep(1.0, 0.35, vU.y);
      float a = smoothstep(0.62 - e * 0.5, 0.95, n + 0.12) * e * th * amt; if (a < 0.01) discard; gl_FragColor = vec4(col * ${add ? "1.0" : "(1.0 - 0.65 * uNight)"}, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
}
/** Many curtains in one mesh: [{ x, y, z, w, h, a, out }], hanging (h > 0) from a point and leaning out as they go. */
export function curtains(list, rows) {
  const g = new THREE.BufferGeometry(), p = [], u = [], ix = [], n = rows || 10; for (const f of list) { const c = Math.cos(f.a), s = Math.sin(f.a), b = p.length / 3; for (let i = 0; i <= n; i++) for (const e of [0, 1]) { const t = i / n, w = f.w * (1 + t * 1.4), o = Math.sqrt(t) * (f.out || 6); p.push(f.x + c * o - s * (e - 0.5) * w, f.y - f.h * t, f.z + s * o + c * (e - 0.5) * w); u.push(e, t); if (i && !e) { const k = b + i * 2; ix.push(k - 2, k - 1, k, k - 1, k + 1, k); } } }
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeBoundingSphere(); return g;
}
/** A hollow column, for rising air and falling light. */
export function column(r0, r1, h, seg) { const g = new THREE.CylinderGeometry(r1, r0, h, seg || 14, 1, true); g.translate(0, h / 2, 0); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.5 + 0.18 * Math.sin(u.getX(i) * 12.566), 0.12 + 0.6 * u.getY(i)); return g; }

/* ---------------- brushes built once, stood anywhere ---------------- */
export function shifted(b, x, y, z) { const P = b.planes.slice(); for (let i = 0; i < b.np; i++) P[i * 4 + 3] += P[i * 4] * x + P[i * 4 + 1] * y + P[i * 4 + 2] * z; return Object.assign({}, b, { planes: P, min: [b.min[0] + x, b.min[1] + y, b.min[2] + z], max: [b.max[0] + x, b.max[1] + y, b.max[2] + z], seen: 0 }); }
export const gon = (x, z, r, n, t) => Array.from({ length: n }, (_, i) => { const a = (t || 0) + i / n * 6.28319; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; });
