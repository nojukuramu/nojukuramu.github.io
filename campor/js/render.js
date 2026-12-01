/* Campor — the renderer (WebGL2)
 *
 * Four passes a frame, all on the GPU:
 *
 *   prep   at blur resolution: the frame, and each pixel's signed circle of
 *          confusion. Depth is upsampled jointly with the colour (a 3x3
 *          joint bilateral), so a depth edge snaps to the edge in the
 *          picture instead of the model's 14-pixel patches.
 *   tile   the largest blur in each 16x16 tile, so the gather below stops
 *          as soon as nothing near can reach the pixel any more.
 *   blur   a scatter-as-gather disc blur on a golden-angle spiral (after
 *          Dennis Gustafsson's single-pass bokeh). A sample farther than the
 *          pixel may not blur over it by more than the pixel's own size,
 *          which is what keeps a sharp subject from being smeared by the
 *          background behind it while a blurred foreground still spills
 *          over it. Bright samples weigh more: that is the bokeh ball.
 *   comp   at output resolution: the sharp frame, the blurred one, mixed by
 *          the circle of confusion re-evaluated here, with the same joint
 *          upsample against the full-resolution frame, so where sharp turns
 *          to blurred follows the edges in the picture.
 *
 * Zoom is a crop, and only comp knows about it. prep, tile and blur always
 * work on the whole 1x frame with the whole 1x depth map; comp draws the
 * zoomed part of that. So zooming in never changes what the model saw or
 * how anything was blurred, it only magnifies it: the depth view at 10x is
 * the 1x depth map under a loupe, which is the point of it.
 *
 * Nothing is masked. The subject finder only decides where the focal plane
 * is (app.js); every pixel's blur then comes from the depth map alone, as
 * through a real lens: a face in focus, an ear a little soft, a hand held
 * out at the camera blurred, the background falling away by distance.
 *
 * Why disparity: the model returns inverse depth, and a thin lens's blur
 * diameter is proportional to |1/z - 1/z_focus|. So the circle of
 * confusion is strength * (d - d_focus).
 *
 * The f-number works mostly through depth of field, not through blur
 * strength: uBand is a zone of disparity either side of the focal plane
 * that stays sharp, and it widens in proportion to the f-number (as a real
 * lens's DoF does). Beyond it the blur grows at a rate that falls only
 * gently with the f-number. So stopping down brings more of the scene in
 * front of and behind the subject into focus, while what is still outside
 * the zone is still visibly out of focus. */
"use strict";

var CP = CP || {};

CP.render = (function () {
  var gl = null, cv = null;
  var progs = {};
  var vao = null;
  var tex = {};
  var fb = {};
  var size = { bw: 0, bh: 0, tw: 0, th: 0 };
  var rgbaFmt = null;
  var videoSize = [0, 0];
  var depthSize = [1, 1];
  var capFb = null, capTex = null, capSize = [0, 0];

  var VS = "#version 300 es\n" +
    "const vec2 P[3] = vec2[3](vec2(-1.,-1.), vec2(3.,-1.), vec2(-1.,3.));\n" +
    "out vec2 vUv;\n" +
    "void main(){ vec2 p = P[gl_VertexID]; vUv = p*.5+.5; gl_Position = vec4(p,0.,1.); }\n";

  /* Shared by prep and comp. q is image space: (0,0) top left. */
  var COMMON = [
    "uniform sampler2D tVideo, tDepth;",
    "uniform vec4 uCrop, uDMap;",
    "uniform vec2 uDepthSize;",
    "uniform float uFocus, uStrength, uBand, uMaxR;",
    "vec3 vid(vec2 q){ return texture(tVideo, uCrop.xy + clamp(q,0.,1.)*uCrop.zw).rgb; }",
    "float depthAt(vec2 q){ return texture(tDepth, q*uDMap.zw + uDMap.xy).r; }",
    "float cocOf(float z){ float dz = z-uFocus; float a = sign(dz)*max(abs(dz)-uBand,0.); return clamp(a*uStrength, -uMaxR, uMaxR); }",
    "float luma(vec3 c){ return dot(c, vec3(.299,.587,.114)); }",
    "float depthJBU(vec2 q, vec3 c){",
    "  vec2 duv = q*uDMap.zw + uDMap.xy;",
    "  vec2 p = duv*uDepthSize - .5; vec2 b = floor(p+.5);",
    "  float ws = 0., zs = 0.;",
    "  for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++){",
    "    vec2 t = b + vec2(float(i),float(j));",
    "    vec2 tuv = (t+.5)/uDepthSize;",
    "    float z = texture(tDepth, tuv).r;",
    "    vec2 tq = (tuv - uDMap.xy)/uDMap.zw;",
    "    vec3 dc = vid(tq) - c;",
    "    vec2 dd = t - p;",
    "    float w = exp(-dot(dd,dd)*.6) * exp(-dot(dc,dc)*28.) + 1e-4;",
    "    ws += w; zs += z*w;",
    "  }",
    "  return zs/ws;",
    "}"
  ].join("\n");

  var FS_PREP = "#version 300 es\nprecision highp float;\nin vec2 vUv; out vec4 o;\n" + COMMON + "\n" + [
    "uniform vec2 uTexel;",
    "void main(){",
    "  vec2 q = vec2(vUv.x, 1.-vUv.y);",
    "  vec2 h = uTexel*.25;",
    "  vec3 c = (vid(q+vec2(-h.x,-h.y))+vid(q+vec2(h.x,-h.y))+vid(q+vec2(-h.x,h.y))+vid(q+h))*.25;",
    "  float z = depthJBU(q, c);",
    "  float coc = cocOf(z);",
    "  o = vec4(c, coc/uMaxR*.5+.5);",
    "}"
  ].join("\n");

  var FS_TILE = "#version 300 es\nprecision highp float;\nin vec2 vUv; out vec4 o;\n" + [
    "uniform sampler2D tA; uniform vec2 uASize;",
    "void main(){",
    "  vec2 base = floor(gl_FragCoord.xy)*16.;",
    "  float m = 0.;",
    "  for (int j=0;j<8;j++) for (int i=0;i<8;i++){",
    "    vec2 p = (base + vec2(float(i),float(j))*2. + 1.)/uASize;",
    "    m = max(m, abs(texture(tA, p).a*2.-1.));",
    "  }",
    "  o = vec4(m);",
    "}"
  ].join("\n");

  var FS_BLUR = "#version 300 es\nprecision highp float;\nin vec2 vUv; out vec4 o;\n" + [
    "uniform sampler2D tA, tT; uniform vec2 uPx; uniform ivec2 uTSize;",
    "uniform float uMaxR, uRS, uHi;",
    "float luma(vec3 c){ return dot(c, vec3(.299,.587,.114)); }",
    "void main(){",
    "  vec4 c0 = texture(tA, vUv);",
    "  float cs = (c0.a*2.-1.)*uMaxR; float cc = abs(cs);",
    "  ivec2 tp = ivec2(gl_FragCoord.xy) / 16; float lim = 0.;",
    "  for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++){",
    "    ivec2 t = clamp(tp+ivec2(i,j), ivec2(0), uTSize-1);",
    "    lim = max(lim, texelFetch(tT, t, 0).r);",
    "  }",
    "  lim = lim*uMaxR + .5;",
    "  vec3 col = c0.rgb; float tot = 1.;",
    /* A per-pixel start angle: the spiral's few samples alias into
       visible rings at the cheap tier; rotated per pixel they become
       grain, which the eye forgives. */
    "  float r = uRS; float ang = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))*43758.5453)*6.2832;",
    "  for (int k=0;k<420;k++){",
    "    if (r >= lim) break;",
    "    vec2 tc = vUv + vec2(cos(ang), sin(ang))*uPx*r;",
    "    vec4 s = texture(tA, tc);",
    "    float ss = (s.a*2.-1.)*uMaxR; float sz = abs(ss);",
    "    if (ss < cs) sz = min(sz, cc*2.);",
    "    float m = smoothstep(r-.5, r+.5, sz);",
    "    float l = luma(s.rgb);",
    "    float w = 1. + uHi*m*l*l*l*l*6.;",
    "    col += mix(col/tot, s.rgb, m)*w; tot += w;",
    "    r += uRS/r; ang += 2.39996323;",
    "  }",
    "  o = vec4(col/tot, c0.a);",
    "}"
  ].join("\n");

  var FS_COMP = "#version 300 es\nprecision highp float;\nin vec2 vUv; out vec4 o;\n" + COMMON + "\n" + [
    "uniform sampler2D tA, tB; uniform int uView; uniform float uFlipY; uniform vec4 uSub;",
    /* Inferno, as a polynomial fit: dark violet far, through red and
       orange, to pale near. Perceptually even, so equal steps of depth read
       as equal steps of colour, and it is legible to most colour-blind
       eyes. The old ramp ended in yellow, the colour of the focal plane. */
    "vec3 ramp(float t){",
    "  t = clamp(t,0.,1.);",
    "  const vec3 c0 = vec3(.0002189,.001651,-.01948), c1 = vec3(.1065,.5639,3.933), c2 = vec3(11.6,-3.973,-15.94);",
    "  const vec3 c3 = vec3(-41.70,17.44,44.35), c4 = vec3(77.16,-33.40,-81.81), c5 = vec3(-71.32,32.63,73.21), c6 = vec3(25.13,-12.24,-23.07);",
    "  return clamp(c0+t*(c1+t*(c2+t*(c3+t*(c4+t*(c5+t*c6))))), 0., 1.);",
    "}",
    "void main(){",
    "  vec2 f = vec2(vUv.x, mix(vUv.y, 1.-vUv.y, uFlipY));",
    "  vec2 q = vec2(f.x, 1.-f.y);",
    "  vec3 sharp = vid(q);",
"  vec2 q1 = uSub.xy + q*uSub.zw;",
    "  vec4 b = texture(tB, vec2(q1.x, 1.-q1.y));",
    "  float z = depthJBU(q, sharp);",
    "  float cs = cocOf(z);",
    "  float t = smoothstep(.2, .9, abs(cs));",
    "  vec3 col = mix(sharp, b.rgb, t);",
    "  if (uView == 1) {",
    "    col = ramp(z);",
    /* The focal plane as a contour line, one or two pixels wide wherever
       the depth crosses it. Only where depth is changing: a region that
       sits flat at the focal distance is in focus, not a line, and must
       not flood the view. */
    "    float fw = max(fwidth(z), 1e-5);",
    "    float line = (1. - smoothstep(fw*.75, fw*2., abs(z-uFocus))) * smoothstep(.0004, .002, fw);",
    "    col = mix(col, vec3(.35,.95,1.), line);",
    /* and the edges of the sharp zone, fainter: everything between the two
       dashed-looking contours is inside the depth of field */
    "    float edge = (1. - smoothstep(fw*.75, fw*2., abs(abs(z-uFocus)-uBand))) * smoothstep(.0004, .002, fw) * step(.004, uBand);",
    "    col = mix(col, vec3(.35,.95,1.), edge*.45);",
    "  } else if (uView == 2) {",
    /* the focus zone: what this aperture keeps sharp, in colour */
    "    float keep = 1.-smoothstep(.15,.6,abs(cs));",
    "    col = mix(vec3(luma(col)*.4), col, keep);",
    "    col = mix(col, vec3(1.,.78,.3), keep*.18);",
    "  }",
    "  o = vec4(col, 1.);",
    "}"
  ].join("\n");

  function compile(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      var log = gl.getShaderInfoLog(s);
      throw new Error("shader: " + log);
    }
    return s;
  }

  function program(fs) {
    var p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("link: " + gl.getProgramInfoLog(p));
    var u = {};
    var n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) {
      var info = gl.getActiveUniform(p, i);
      u[info.name] = gl.getUniformLocation(p, info.name);
    }
    return { p: p, u: u };
  }

  function makeTex(filter) {
    var t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  function target(w, h, fmt, filter) {
    var t = makeTex(filter);
    gl.texImage2D(gl.TEXTURE_2D, 0, fmt.internal, w, h, 0, gl.RGBA, fmt.type, null);
    var f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    var ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { t: t, f: f, ok: ok };
  }

  function uploadFloat(t, data, w, h) {
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, w, h, 0, gl.RED, gl.FLOAT, data);
  }

  function init(canvas) {
    cv = canvas;
    gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: "high-performance", desynchronized: true });
    if (!gl) return false;
    var hasFloat = !!gl.getExtension("EXT_color_buffer_float");
    rgbaFmt = hasFloat ? { internal: gl.RGBA16F, type: gl.HALF_FLOAT } : { internal: gl.RGBA8, type: gl.UNSIGNED_BYTE };
    progs.prep = program(FS_PREP);
    progs.tile = program(FS_TILE);
    progs.blur = program(FS_BLUR);
    progs.comp = program(FS_COMP);
    vao = gl.createVertexArray();
    tex.video = makeTex(gl.LINEAR);
    tex.depth = makeTex(gl.LINEAR);
    setDepth(prior(48, 64), 48, 64);
    gl.bindTexture(gl.TEXTURE_2D, tex.video);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    return true;
  }

  /* The stand-in before the model answers: a person-shaped near region in
     the lower middle, ground coming towards the camera at the bottom, far
     at the top. Crude, but it blurs the right things in most portraits. */
  function prior(w, h) {
    var d = new Float32Array(w * h);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var u = x / (w - 1), v = y / (h - 1);
        var ground = Math.max(0, (v - 0.55) / 0.45) * 0.55;
        var dx = (u - 0.5) / 0.24, dy = (v - 0.55) / 0.42;
        var body = Math.exp(-(dx * dx + dy * dy) * 1.4) * 0.75;
        d[y * w + x] = Math.min(1, 0.08 + Math.max(ground, body));
      }
    }
    return d;
  }

  function setDepth(data, w, h) { depthSize = [w, h]; uploadFloat(tex.depth, data, w, h); }

  function uploadSource(el, w, h) {
    gl.bindTexture(gl.TEXTURE_2D, tex.video);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    try {
      if (videoSize[0] === w && videoSize[1] === h) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, el);
      else { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, el); videoSize = [w, h]; }
    } catch (e) { /* a frame not ready yet; the last one stays */ }
  }

  function ensureTargets(bh) {
    var bw = Math.round(bh * 3 / 4);
    if (size.bw === bw && size.bh === bh) return;
    ["a", "b", "t"].forEach(function (k) { if (fb[k]) { gl.deleteTexture(fb[k].t); gl.deleteFramebuffer(fb[k].f); } });
    size.bw = bw; size.bh = bh;
    size.tw = Math.ceil(bw / 16); size.th = Math.ceil(bh / 16);
    fb.a = target(bw, bh, rgbaFmt, gl.LINEAR);
    if (!fb.a.ok && rgbaFmt.internal !== gl.RGBA8) {
      rgbaFmt = { internal: gl.RGBA8, type: gl.UNSIGNED_BYTE };
      fb.a = target(bw, bh, rgbaFmt, gl.LINEAR);
    }
    fb.b = target(bw, bh, rgbaFmt, gl.LINEAR);
    fb.t = target(size.tw, size.th, { internal: gl.RGBA8, type: gl.UNSIGNED_BYTE }, gl.NEAREST);
  }

  function bind(unit, t, loc) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (loc) gl.uniform1i(loc, unit);
  }

  /* full: the 1x frame (prep); otherwise the zoomed crop (comp). */
  function common(u, s, full) {
    gl.uniform4fv(u.uCrop, full ? s.crop1 : s.crop);
    gl.uniform4fv(u.uDMap, full ? s.dMap1 : s.dMap);
    if (u.uDepthSize) gl.uniform2f(u.uDepthSize, depthSize[0], depthSize[1]);
    gl.uniform1f(u.uFocus, s.focus);
    gl.uniform1f(u.uStrength, s.strength);
    gl.uniform1f(u.uBand, s.band);
    gl.uniform1f(u.uMaxR, s.maxR);
    bind(0, tex.video, u.tVideo);
    bind(1, tex.depth, u.tDepth);
  }

  /* s: { crop1, dMap1, crop, dMap, sub, focus, fstop, band, zoomGain,
          view, hi, bh, rs } — see app.js for where each comes from. */
  function draw(s, out) {
    ensureTargets(s.bh);
    s.maxR = Math.round(s.bh * 0.042);
    /* Blur radius, in blur-resolution pixels, per unit of disparity beyond
       the sharp zone: about 5% of the 1x frame's height per unit at f/1.4,
       falling gently as the aperture closes. The zone (s.band) does most of
       the aperture's work. */
    s.strength = 0.05 * Math.pow(1.4 / s.fstop, 0.6) * s.zoomGain * s.bh;
    gl.bindVertexArray(vao);
    gl.disable(gl.BLEND);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fb.a.f);
    gl.viewport(0, 0, size.bw, size.bh);
    var P = progs.prep; gl.useProgram(P.p);
    common(P.u, s, true);
    gl.uniform2f(P.u.uTexel, 1 / size.bw, 1 / size.bh);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fb.t.f);
    gl.viewport(0, 0, size.tw, size.th);
    P = progs.tile; gl.useProgram(P.p);
    bind(0, fb.a.t, P.u.tA);
    gl.uniform2f(P.u.uASize, size.bw, size.bh);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fb.b.f);
    gl.viewport(0, 0, size.bw, size.bh);
    P = progs.blur; gl.useProgram(P.p);
    bind(0, fb.a.t, P.u.tA);
    bind(1, fb.t.t, P.u.tT);
    gl.uniform2f(P.u.uPx, 1 / size.bw, 1 / size.bh);
    gl.uniform2i(P.u.uTSize, size.tw, size.th);
    gl.uniform1f(P.u.uMaxR, s.maxR);
    gl.uniform1f(P.u.uRS, s.rs);
    gl.uniform1f(P.u.uHi, s.hi);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    var w, h;
    if (out) { gl.bindFramebuffer(gl.FRAMEBUFFER, out.f); w = out.w; h = out.h; }
    else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); w = cv.width; h = cv.height; }
    gl.viewport(0, 0, w, h);
    P = progs.comp; gl.useProgram(P.p);
    common(P.u, s, false);
    gl.uniform4fv(P.u.uSub, s.sub);
    bind(3, fb.a.t, P.u.tA);
    bind(4, fb.b.t, P.u.tB);
    gl.uniform1i(P.u.uView, out ? 0 : s.view);
    /* A capture is read back with readPixels, bottom row first; drawing it
       upside down here saves flipping 12 million pixels on the CPU. */
    gl.uniform1f(P.u.uFlipY, out ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /* Render one frame at w x h and hand back the pixels, top row first. */
  function capture(s, w, h) {
    var max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    var k = Math.min(1, max / Math.max(w, h));
    w = Math.floor(w * k); h = Math.floor(h * k);
    if (!capFb || capSize[0] !== w || capSize[1] !== h) {
      if (capFb) { gl.deleteTexture(capTex); gl.deleteFramebuffer(capFb); }
      var t = target(w, h, { internal: gl.RGBA8, type: gl.UNSIGNED_BYTE }, gl.NEAREST);
      capFb = t.f; capTex = t.t; capSize = [w, h];
    }
    draw(s, { f: capFb, w: w, h: h });
    var px = new Uint8ClampedArray(w * h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, capFb);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    /* The capture target is only needed for a moment; a 12 MP texture
       should not sit in a phone's GPU memory between shots. */
    gl.deleteTexture(capTex); gl.deleteFramebuffer(capFb); capFb = null; capTex = null;
    return { data: px, w: w, h: h };
  }

  return {
    init: init,
    uploadSource: uploadSource,
    setDepth: setDepth,
    priorDepth: function () { setDepth(prior(48, 64), 48, 64); },
    draw: draw,
    capture: capture,
    gl: function () { return gl; }
  };
})();
