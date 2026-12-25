/* fsr.js — a small picture made large, and hard to tell from one that was large to begin with.
 *
 * This is AMD's FidelityFX Super Resolution 1, both passes, written out for WebGL 2 from ffx_fsr1.h (its licence is below). It was chosen over CAS,
 * which only sharpens, over a plain stretch, which is what gfx.js did and still does with this off, and over FSR 2 and later, which want to
 * know how everything moved since the last picture and a card that a browser cannot ask for.
 *
 *   EASU  twelve texels round each new pixel. It asks which way the edge there runs and how much of an edge it is, and stretches its
 *         filter along it: so a roof line stays a line and does not become a staircase.
 *   RCAS  five texels. As much sharpening as can be had without anything going brighter or darker than what was beside it.
 *
 * Fitted to here: there is no textureGather in WebGL 2, so the twelve are fetched one by one; and what goes in is the finished picture, after the film
 * and the grade, in the numbers a screen wants, since both passes judge by eye. gfx.js owns the targets. Nothing in the other apps does this.
 *
 * FidelityFX Super Resolution 1.0: Copyright (c) 2021 Advanced Micro Devices, Inc. All rights reserved. Permission is hereby granted, free of
 * charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without
 * restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the
 * Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and
 * this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY
 * OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
 * NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF
 * CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE. */

/** How large the picture is drawn, across, for each setting: AMD's own steps. */
export const RATIO = [1, 0.77, 0.67, 0.59, 0.5];

/** t: the small picture. small, big: their sizes in pixels. */
export const EASU = `uniform highp sampler2D t; uniform vec2 small, big;
  float lu(vec3 c) { return c.b * 0.5 + (c.r * 0.5 + c.g); }
  vec3 px(ivec2 p) { return texelFetch(t, clamp(p, ivec2(0), ivec2(small) - 1), 0).rgb; }
  void look(inout vec2 dir, inout float len, float w, float a, float b, float c, float d, float e) {
    float dc = d - c, cb = c - b, dx = d - b, lx = clamp(abs(dx) / max(max(abs(dc), abs(cb)), 1e-5), 0.0, 1.0); dir.x += dx * w; len += lx * lx * w;
    float ec = e - c, ca = c - a, dy = e - a, ly = clamp(abs(dy) / max(max(abs(ec), abs(ca)), 1e-5), 0.0, 1.0); dir.y += dy * w; len += ly * ly * w; }
  void tap(inout vec3 sum, inout float all, vec2 off, vec2 dir, vec2 len, float lob, float clp, vec3 c) {
    vec2 v = vec2(dot(off, dir), dot(off, vec2(-dir.y, dir.x))) * len; float d2 = min(dot(v, v), clp), wb = 0.4 * d2 - 1.0, wa = lob * d2 - 1.0; wb *= wb; wa *= wa; wb = 1.5625 * wb - 0.5625; float w = wb * wa; sum += c * w; all += w; }
  void main() {
    vec2 pp = floor(gl_FragCoord.xy) * small / big + 0.5 * small / big - 0.5, fp = floor(pp); pp -= fp; ivec2 o = ivec2(fp);
    vec3 b = px(o + ivec2(0, -1)), c = px(o + ivec2(1, -1)), e = px(o + ivec2(-1, 0)), f = px(o), g = px(o + ivec2(1, 0)), h = px(o + ivec2(2, 0)), i = px(o + ivec2(-1, 1)), j = px(o + ivec2(0, 1)), k = px(o + ivec2(1, 1)), l = px(o + ivec2(2, 1)), n = px(o + ivec2(0, 2)), q = px(o + ivec2(1, 2));
    float bL = lu(b), cL = lu(c), eL = lu(e), fL = lu(f), gL = lu(g), hL = lu(h), iL = lu(i), jL = lu(j), kL = lu(k), lL = lu(l), nL = lu(n), qL = lu(q); vec2 dir = vec2(0.0); float len = 0.0;
    look(dir, len, (1.0 - pp.x) * (1.0 - pp.y), bL, eL, fL, gL, jL); look(dir, len, pp.x * (1.0 - pp.y), cL, fL, gL, hL, kL); look(dir, len, (1.0 - pp.x) * pp.y, fL, iL, jL, kL, nL); look(dir, len, pp.x * pp.y, gL, jL, kL, lL, qL);
    float r = dot(dir, dir); dir = r < 1.0 / 32768.0 ? vec2(1.0, 0.0) : dir / sqrt(r); len *= 0.5; len *= len;
    float stretch = 1.0 / max(abs(dir.x), abs(dir.y)); vec2 len2 = vec2(1.0 + (stretch - 1.0) * len, 1.0 - 0.5 * len); float lob = 0.5 + (0.21 - 0.5) * len, clp = 1.0 / lob;
    vec3 lo = min(min(f, g), min(j, k)), hi = max(max(f, g), max(j, k)), sum = vec3(0.0); float all = 0.0;
    tap(sum, all, vec2(0.0, -1.0) - pp, dir, len2, lob, clp, b); tap(sum, all, vec2(1.0, -1.0) - pp, dir, len2, lob, clp, c); tap(sum, all, vec2(-1.0, 1.0) - pp, dir, len2, lob, clp, i); tap(sum, all, vec2(0.0, 1.0) - pp, dir, len2, lob, clp, j);
    tap(sum, all, -pp, dir, len2, lob, clp, f); tap(sum, all, vec2(-1.0, 0.0) - pp, dir, len2, lob, clp, e); tap(sum, all, vec2(1.0, 1.0) - pp, dir, len2, lob, clp, k); tap(sum, all, vec2(2.0, 1.0) - pp, dir, len2, lob, clp, l);
    tap(sum, all, vec2(2.0, 0.0) - pp, dir, len2, lob, clp, h); tap(sum, all, vec2(1.0, 0.0) - pp, dir, len2, lob, clp, g); tap(sum, all, vec2(1.0, 2.0) - pp, dir, len2, lob, clp, q); tap(sum, all, vec2(0.0, 2.0) - pp, dir, len2, lob, clp, n);
    gl_FragColor = vec4(clamp(sum / all, lo, hi), 1.0); }`;

/** t: the large picture. sharp: 0 as it is, 1 as sharp as it goes. The grain that hides banding is laid on here, last of all. */
export const RCAS = `uniform highp sampler2D t; uniform float sharp;
  void main() { ivec2 p = ivec2(gl_FragCoord.xy), m = textureSize(t, 0) - 1; vec3 e = texelFetch(t, min(p, m), 0).rgb;
    vec3 b = texelFetch(t, clamp(p + ivec2(0, -1), ivec2(0), m), 0).rgb, d = texelFetch(t, clamp(p + ivec2(-1, 0), ivec2(0), m), 0).rgb, f = texelFetch(t, clamp(p + ivec2(1, 0), ivec2(0), m), 0).rgb, h = texelFetch(t, clamp(p + ivec2(0, 1), ivec2(0), m), 0).rgb;
    vec3 lo = min(min(b, d), min(f, h)), hi = max(max(b, d), max(f, h)), under = min(lo, e) / max(4.0 * hi, 1e-4), over = (1.0 - max(hi, e)) / min(4.0 * lo - 4.0, -1e-4), k = max(-under, over);
    float lobe = max(-0.1875, min(max(k.r, max(k.g, k.b)), 0.0)) * sharp; vec3 c = (lobe * (b + d + f + h) + e) / (4.0 * lobe + 1.0);
    gl_FragColor = vec4(c + (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) - 0.5) / 255.0, 1.0); }`;
