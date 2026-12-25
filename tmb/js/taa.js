/* taa.js — many pictures made into one: smoothing over time.
 *
 * Each picture is drawn a part of a pixel to one side of the last, and laid over what there was, so that in half a dozen of them every pixel has been
 * looked at in half a dozen places. That smooths what nothing else here can: the inside of a texture, a far roof, a blade of grass, and the picture
 * FSR is given to enlarge. gfx.js owns the targets and says where the camera was.
 *
 * It wants to know where each thing was a moment ago. What stands still is worked out from its depth and from how the camera moved. Nobody says how people
 * moved, and there is one who matters more than all the rest: you. The camera goes with you, so while you run you are the one thing on the screen that
 * stays where it is, and by the first sum you would be smeared along the road for as long as you ran. So the nearest few bodies are named, each a
 * pillar of air that went so far this way, and what is inside one went with it. An arm goes its own way, and a sword more so: of where the world was
 * and where the body was, whichever is as far off as what is there now, and likest it, is believed. If neither is, nothing is.
 *
 * Two things keep it sharp while it moves, and both were measured here (against a picture of four times the pixels, each looked at eight times) before they were kept. This picture is read through a
 * narrower hole the faster things go (TIGHT: Karis, Unreal). And it is trusted more the further a thing has landed from the middle of a pixel, since that is
 * when looking the last one up blurs it (FRAC: three.js's TRAANode, MIT). BOX0 and BOX1: how far from its neighbours a colour may be, still and at speed.
 *
 * What is believed is still held to the colours round about it now (a box of their mean and spread, in light and two tints), which is what lets go of a
 * spell, a wave of the grass, or a sword. Written new: none of the other apps has one. */

/** How many bodies are named. */
export const BODIES = 8;
/** Where in its pixel each picture is drawn: eight of Halton's, -0.5..0.5. */
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
export const JITTER = Array.from({ length: 8 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);

/** t, z: this picture and its depth. was: the last result, its depth in alpha. px: one pixel. jit: this picture's shift, in uv. back: from the screen to directions
 *  from the camera. then: from those to where they were on the screen. moved: how far the camera went. nf: near, far. who: a body's feet from the camera, and how wide; went: how far it has gone, and how tall. fresh: 1 to believe nothing. */
export const TAA = `#define TIGHT 6.0
#define BOX0 1.25
#define BOX1 1.0
#define FRAC 0.14
uniform highp sampler2D t, z, was; uniform vec2 px, jit, nf; uniform mat4 back, then; uniform vec3 moved; uniform float fresh; uniform vec4 who[${BODIES}], went[${BODIES}];
  float far(float d) { return nf.x * nf.y / (nf.y - d * (nf.y - nf.x)); }
  float lum(vec3 c) { return dot(c, vec3(0.25, 0.5, 0.25)); }
  vec3 inn(vec3 c) { c = max(c, 0.0); float l = lum(c); c = l < 60000.0 ? c / (1.0 + l) : vec3(0.0); return vec3(dot(c, vec3(0.25, 0.5, 0.25)), 0.5 * (c.r - c.b), dot(c, vec3(-0.25, 0.5, -0.25))); }
  vec3 out_(vec3 c) { vec3 r = max(vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z), 0.0); return r / max(1.0 - lum(r), 0.004); }
  /* five taps that do for sixteen: a plain look at the last picture would blur it a little more every time */
  vec4 past(vec2 u) { vec2 s = 1.0 / px, p = u * s, c = floor(p - 0.5) + 0.5, f = p - c, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2; vec2 a = (c - 1.0) * px, b = (c + w2 / w12) * px, d = (c + 2.0) * px;
    vec4 v = texture2D(was, b) * w12.x * w12.y + texture2D(was, vec2(b.x, a.y)) * w12.x * w0.y + texture2D(was, vec2(a.x, b.y)) * w0.x * w12.y + texture2D(was, vec2(d.x, b.y)) * w3.x * w12.y + texture2D(was, vec2(b.x, d.y)) * w12.x * w3.y; float k = w12.x * w12.y + w12.x * w0.y + w0.x * w12.y + w3.x * w12.y + w12.x * w3.y; return max(v / k, 0.0); }
  void main() {
    vec3 now = vec3(0.0), keen = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0); float near = 1e9, deep = 0.0, dn = 1.0, all = 0.0, all2 = 0.0; vec2 off = -jit / px; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 u = vUv + vec2(float(i), float(j)) * px; vec3 c = inn(texture2D(t, u).rgb); m1 += c; m2 += c * c; vec2 g = vec2(float(i), float(j)) + off; float k = exp(-2.3 * dot(g, g)); now += c * k; all += k; k = exp(-TIGHT * dot(g, g)); keen += c * k; all2 += k; /* what is at the middle of the pixel, from nine that were all looked at to one side of theirs */ float d = texture2D(z, u).r, l = far(d); deep = max(deep, l); if (l < near) { near = l; dn = d; } }
    now /= all; m1 /= 9.0; vec3 sd = sqrt(max(m2 / 9.0 - m1 * m1, 0.0));
    vec4 v = back * vec4((vUv - jit) * 2.0 - 1.0, dn * 2.0 - 1.0, 1.0); v.xyz /= v.w; vec4 q = then * vec4(v.xyz + moved, 1.0); vec2 a = q.xy / q.w * 0.5 + 0.5 + jit, u = a; /* + jit: how far it has gone, from the middle of this pixel and not from where it was looked at */ bool gone = q.w <= 0.0 || any(lessThan(a, vec2(0.0))) || any(greaterThan(a, vec2(1.0)));
    float gone2 = q.w - near, lo = (near + gone2) * 0.94 - 0.1, hi = (deep + gone2) * 1.06 + 0.1, /* as far off as it would have been then */ da = gone ? -1.0 : texture2D(was, a).a; bool okA = !gone && da > lo && da < hi;
    if (near < 40.0) for (int i = 0; i < ${BODIES}; i++) { if (who[i].w <= 0.0) break; vec3 o = v.xyz - who[i].xyz; if (dot(o.xz, o.xz) > who[i].w * who[i].w || o.y < 0.07 || o.y > went[i].w || dot(went[i].xyz, went[i].xyz) < 1e-8) continue;
      vec4 p = then * vec4(v.xyz + moved - went[i].xyz, 1.0); if (p.w <= 0.0) break; vec2 s = p.xy / p.w * 0.5 + 0.5 + jit; float ds = texture2D(was, s).a; if (ds < lo - 0.3 || ds > hi + 0.3) break; vec3 ha = inn(texture2D(was, a).rgb) - now, hs = inn(texture2D(was, s).rgb) - now; if (!okA || dot(hs, hs) <= dot(ha, ha) * 1.6) { u = s; okA = true; } break; }
    if (fresh > 0.5) { gl_FragColor = vec4(out_(now), near); return; } if (!okA) { gl_FragColor = vec4(out_(mix(now, m1, 0.4)), near); return; } // newly come into sight: smoothed from what is beside it, until there is something better
    float speed = length((u - vUv) / px); now = mix(now, keen / all2, smoothstep(0.25, 2.0, speed));
    vec3 h = inn(past(u).rgb), e = sd * mix(BOX0, BOX1, clamp(speed / 20.0, 0.0, 1.0)) + 0.0015, r = (h - m1) / e; float k = max(abs(r.x), max(abs(r.y), abs(r.z))); if (k > 1.0) h = m1 + (h - m1) / k;
    vec2 part = fract(abs(u - vUv) / px); part = max(part, 1.0 - part); float w = 0.06 + FRAC * (1.0 - part.x * part.y) / 0.75 + min(speed / 128.0, 0.15); w = mix(w, 0.35, smoothstep(1.5, 5.0, k)); gl_FragColor = vec4(out_(mix(h, now, w)), near); }`;
