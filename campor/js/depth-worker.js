/* Campor — depth worker (module worker)
 *
 * Owns the depth model. The page posts frames; this answers with a
 * normalised disparity map (1 = nearest, 0 = farthest) and an autofocus
 * guess. One frame is in flight at a time and the page posts the next one
 * the moment an answer lands, so the model runs back to back while the
 * viewfinder draws at the display's rate on the last map it got: that is the
 * pipe. Nothing here touches the DOM, so inference never costs a frame.
 *
 * The model and the runtime's wasm are fetched through Cache Storage under
 * the same name the service worker uses for vendor files, so the second
 * launch reads them from disk and is ready in well under a second. */

import * as ort from "../vendor/ort/ort.webgpu.min.mjs";

/* Vendor files carry their version in this name, not the app's: an app
   update must never make a phone download 20 MB of model again. sw.js uses
   the same name; tools/validate.js checks the two agree. */
var LIB = "campor-lib-1";

var MEAN = [0.485, 0.456, 0.406];
var STD = [0.229, 0.224, 0.225];

var session = null;
var inputName = "pixel_values";
var outputName = "predicted_depth";
var ep = "";
var W = 0, H = 0;
var smooth = null;      /* temporally smoothed map */
var lo = null, hi = null; /* smoothed normalisation range */
var badRun = 0;
var progressFn = function () {};
var busy = false;
var base = "";

function post(msg, transfer) { self.postMessage(msg, transfer || []); }

/* fetch() with Cache Storage in front of it and a progress callback. */
function cachedBytes(url, onBytes) {
  var cache = null;
  var open = (self.caches ? caches.open(LIB) : Promise.reject()).then(function (c) { cache = c; return c.match(url); }, function () { return null; });
  return open.then(function (hit) {
    if (hit) return hit.arrayBuffer().then(function (b) { onBytes(b.byteLength, b.byteLength); return b; });
    return fetch(url).then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status + " for " + url);
      var total = +res.headers.get("content-length") || 0;
      if (!res.body || !res.body.getReader) {
        return res.arrayBuffer().then(function (b) { onBytes(b.byteLength, b.byteLength); return b; });
      }
      var reader = res.body.getReader(), parts = [], got = 0;
      function pump() {
        return reader.read().then(function (r) {
          if (r.done) return;
          parts.push(r.value); got += r.value.byteLength;
          onBytes(got, total || got);
          return pump();
        });
      }
      return pump().then(function () {
        var buf = new Uint8Array(got), o = 0;
        for (var i = 0; i < parts.length; i++) { buf.set(parts[i], o); o += parts[i].byteLength; }
        if (cache) cache.put(url, new Response(buf.slice(0), { headers: { "content-type": "application/octet-stream" } })).catch(function () {});
        return buf.buffer;
      });
    });
  });
}

function pickEP(prefer) {
  if (prefer === "wasm" || !self.navigator || !navigator.gpu) return Promise.resolve("wasm");
  return navigator.gpu.requestAdapter().then(function (a) { return a ? "webgpu" : "wasm"; }, function () { return "wasm"; });
}

/* The input is 3:4 portrait, sides a multiple of 14. WebGPU affords the
   larger size; single-threaded WebAssembly is held to the smaller one so a
   phone without WebGPU still gets a few maps a second. */
function sizeFor(which) {
  if (which === "webgpu") return [252, 336];
  if (self.crossOriginIsolated) return [210, 280];
  return [168, 224];
}

/* Which file each backend runs. WebGPU gets 4-bit weights with float32
   arithmetic: the q4f16 file (float16 arithmetic) ran without error on
   WebGPU and returned all zeros, or noise, depending on the GPU, because
   DINOv2's activations overflow half precision. WebAssembly gets int8. */
var MODEL = { webgpu: "q4", wasm: "int8" };
/* What version 2 cached for WebGPU, and nothing uses any more: 19 MB a
   phone should get back. */
var STALE = ["depth-anything-v2-small-q4f16.onnx"];

function load(which, progress) {
  var model = base + "vendor/models/depth-anything-v2-small-" + MODEL[which] + ".onnx";
  var wasmUrl = base + "vendor/ort/ort-wasm-simd-threaded.jsep.wasm";
  var sizes = [0, 0], totals = [0, 0];
  function report(i) { return function (got, total) { sizes[i] = got; totals[i] = total; progress(sizes[0] + sizes[1], (totals[0] || 22e6) + (totals[1] || 25e6)); }; }

  if (self.caches) caches.open(LIB).then(function (c) {
    STALE.forEach(function (f) { c.delete(base + "vendor/models/" + f); });
  }).catch(function () {});
  ort.env.wasm.wasmPaths = base + "vendor/ort/";
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) : 1;
  ort.env.wasm.proxy = false;
  ort.env.logLevel = "error";

  return Promise.all([cachedBytes(wasmUrl, report(0)), cachedBytes(model, report(1))]).then(function (r) {
    ort.env.wasm.wasmBinary = r[0];
    var opts = { executionProviders: [which], graphOptimizationLevel: "all" };
    return ort.InferenceSession.create(new Uint8Array(r[1]), opts);
  }).then(function (s) {
    session = s;
    inputName = s.inputNames[0] || inputName;
    outputName = s.outputNames[0] || outputName;
    ep = which;
    var sz = sizeFor(which); W = sz[0]; H = sz[1];
    /* The warm-up run doubles as a self-test: a drawn scene whose depth
       any working model gets right. A backend that runs but computes
       nonsense fails here, before the camera ever sees its output. The
       first run also pays for shader compilation, so real frames do not. */
    var t0 = performance.now();
    return session.run(feed(toTensor(testScene()))).then(function (out) {
      var why = selfTest(out[outputName].data);
      if (why) throw new Error("self-test failed on " + which + ": " + why);
      return performance.now() - t0;
    });
  });
}

/* A wall at the back, a floor coming towards the camera, and a lit ball
   in the middle, standing on the floor. */
function testScene() {
  var px = new Uint8ClampedArray(W * H * 4);
  var cx = W / 2, cy = H * 0.55, r = W * 0.22;
  for (var y = 0; y < H; y++) {
    for (var x = 0; x < W; x++) {
      var i = (y * W + x) * 4, c;
      var dx = x - cx, dy = y - cy, rr = Math.sqrt(dx * dx + dy * dy);
      if (rr < r) {
        var lit = 0.35 + 0.65 * Math.max(0, (-dx - dy) / (r * 1.4) + Math.sqrt(Math.max(0, 1 - rr * rr / (r * r))) * 0.6);
        c = [200 * lit, 70 * lit, 50 * lit];
      } else if (y > H * 0.62) {
        /* floorboards, closer together towards the horizon */
        var t = (y - H * 0.62) / (H * 0.38);
        var board = Math.floor((x - cx) / (6 + t * 30) + 100) % 2;
        c = [120 + 60 * t + board * 18, 90 + 40 * t + board * 12, 60 + 20 * t];
      } else {
        var brick = (Math.floor(y / 9) % 2 ? Math.floor((x + 6) / 13) : Math.floor(x / 13)) % 2;
        c = [175 + brick * 10, 170 + brick * 8, 160];
      }
      px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
    }
  }
  return px;
}

function meanIn(raw, x0, y0, x1, y1) {
  var s = 0, n = 0;
  for (var y = Math.floor(y0 * H); y < y1 * H; y++) for (var x = Math.floor(x0 * W); x < x1 * W; x++) { s += raw[y * W + x]; n++; }
  return s / n;
}

/* null when the map is plausible, otherwise why not. */
function selfTest(raw) {
  for (var i = 0; i < raw.length; i++) if (!isFinite(raw[i])) return "non-finite values";
  var r = range(raw), span = r[1] - r[0];
  if (!(span > 1e-3)) return "a flat map";
  var rough = 0, c = 0;
  for (var y = 0; y < H; y += 2) for (var x = 0; x < W - 1; x += 2) { rough += Math.abs(raw[y * W + x + 1] - raw[y * W + x]); c++; }
  if (rough / c / span > 0.12) return "noise";
  /* bigger is nearer: the ball and the near floor before the wall */
  var wall = meanIn(raw, 0.05, 0.05, 0.95, 0.25);
  var ball = meanIn(raw, 0.42, 0.5, 0.58, 0.6);
  var floor = meanIn(raw, 0.05, 0.9, 0.95, 0.98);
  if (!(ball > wall && floor > wall)) return "the wrong way round";
  return null;
}

/* At run time only what cannot be a real scene is refused: values that
   are not numbers, or a map with no variation at all. A blank wall still
   has some. */
function broken(raw) {
  var first = raw[0], same = true;
  for (var i = 0; i < raw.length; i += 7) {
    if (!isFinite(raw[i])) return "non-finite values";
    if (raw[i] !== first) same = false;
  }
  return same ? "a flat map" : null;
}

function feed(data) {
  var o = {};
  o[inputName] = new ort.Tensor("float32", data, [1, 3, H, W]);
  return o;
}

function toTensor(px) {
  var n = W * H, out = new Float32Array(3 * n);
  for (var i = 0, j = 0; i < n; i++, j += 4) {
    out[i] = (px[j] / 255 - MEAN[0]) / STD[0];
    out[i + n] = (px[j + 1] / 255 - MEAN[1]) / STD[1];
    out[i + 2 * n] = (px[j + 2] / 255 - MEAN[2]) / STD[2];
  }
  return out;
}

/* Low and high percentiles from a strided sample: cheap, and stable enough
   once smoothed over frames. */
function range(raw) {
  var step = Math.max(1, Math.floor(raw.length / 3000)), s = [];
  for (var i = 0; i < raw.length; i += step) s.push(raw[i]);
  s.sort(function (a, b) { return a - b; });
  return [s[Math.floor(s.length * 0.02)], s[Math.floor(s.length * 0.985)]];
}

/* Where a camera without a person in frame would focus: the nearer part of
   the middle of the picture, weighted towards the centre. */
function autoFocus(d) {
  var vals = [], sum = 0;
  for (var y = Math.floor(H * 0.2); y < H * 0.8; y += 3) {
    for (var x = Math.floor(W * 0.22); x < W * 0.78; x += 3) {
      var dx = (x / W - 0.5) / 0.28, dy = (y / H - 0.5) / 0.3;
      var w = Math.exp(-(dx * dx + dy * dy));
      vals.push([d[y * W + x], w]); sum += w;
    }
  }
  if (!vals.length) return 0.6;
  /* Weighted 80th percentile: deterministic, so the focus does not wander
     between two frames of the same scene. */
  vals.sort(function (a, b) { return a[0] - b[0]; });
  var acc = 0, goal = sum * 0.8;
  for (var i = 0; i < vals.length; i++) { acc += vals[i][1]; if (acc >= goal) return vals[i][0]; }
  return vals[vals.length - 1][0];
}

/* Drop to WebAssembly for the rest of the session. The page is told with
   a fresh "ready", so it resizes its input to match. */
function fallBack(reason) {
  post({ type: "note", text: reason + "; switching to WebAssembly" });
  session = null;
  smooth = null; lo = null; hi = null; badRun = 0;
  return load("wasm", progressFn).then(function (warmMs) {
    post({ type: "ready", ep: ep, w: W, h: H, threads: ort.env.wasm.numThreads, warmMs: warmMs, fellBack: reason });
  }, function (err) {
    post({ type: "error", text: String(err && err.message || err) });
  });
}

function infer(msg) {
  var t0 = performance.now();
  var px = new Uint8ClampedArray(msg.pixels);
  return session.run(feed(toTensor(px))).then(function (out) {
    var raw = out[outputName].data;
    var why = broken(raw);
    if (why) {
      /* Never smoothed in: one bad frame must not poison the maps after it. */
      badRun++;
      post({ type: "skip", id: msg.id, text: "dropped a map: " + why });
      if (ep === "webgpu" && badRun >= 3) return fallBack("WebGPU kept returning " + why);
      return;
    }
    badRun = 0;
    var r = range(raw);
    if (lo === null || msg.reset) { lo = r[0]; hi = r[1]; }
    else { lo += (r[0] - lo) * 0.35; hi += (r[1] - hi) * 0.35; }
    /* The map is stretched so the scene's own near and far fill 0..1. A
       scene with little depth in it (a wall, a face up close) must not be
       stretched that far, or the model's small wobbles become the whole
       range and the blur turns to noise. Below a minimum span the values
       sit round the middle instead, and nothing much is blurred. */
    var span = hi - lo, minSpan = Math.max(0.05, Math.abs(hi) * 0.3);
    var lo2 = lo;
    if (span < minSpan) { lo2 = (lo + hi) / 2 - minSpan / 2; span = minSpan; }
    var n = W * H, d = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var v = (raw[i] - lo2) / span;
      d[i] = v < 0 ? 0 : v > 1 ? 1 : v;
    }
    /* A little temporal smoothing: the model is steady, but not perfectly,
       and a shimmering blur reads as noise. A reset (new camera, new photo,
       a jump in zoom) takes the new map whole. */
    if (!smooth || msg.reset || smooth.length !== n) smooth = d;
    else {
      var a = msg.still ? 0.5 : 0.6;
      for (var k = 0; k < n; k++) smooth[k] += (d[k] - smooth[k]) * a;
    }
    var copy = new Float32Array(smooth);
    post({ type: "depth", data: copy.buffer, w: W, h: H, crop: msg.crop, id: msg.id, ms: performance.now() - t0, focus: autoFocus(copy) }, [copy.buffer]);
  });
}

self.onmessage = function (e) {
  var msg = e.data;
  if (msg.type === "init") {
    base = msg.base;
    var lastPct = -1;
    var progress = function (got, total) {
      var pct = Math.min(99, Math.floor(got / total * 100));
      if (pct !== lastPct) { lastPct = pct; post({ type: "progress", pct: pct }); }
    };
    progressFn = progress;
    pickEP(msg.prefer).then(function (which) {
      return load(which, progress).catch(function (err) {
        if (which === "wasm") throw err;
        /* WebGPU said yes and then could not run the graph, or ran it and
           failed the self-test: fall back rather than leave the camera
           without depth, or with a wrong one. */
        post({ type: "note", text: "WebGPU failed (" + (err && err.message) + "), using WebAssembly" });
        return load("wasm", progress);
      });
    }).then(function (warmMs) {
      post({ type: "ready", ep: ep, w: W, h: H, threads: ep === "wasm" ? ort.env.wasm.numThreads : 0, warmMs: warmMs });
    }, function (err) {
      post({ type: "error", text: String(err && err.message || err) });
    });
    return;
  }
  if (msg.type === "frame") {
    if (!session || busy) { post({ type: "skip", id: msg.id }); return; }
    busy = true;
    infer(msg).catch(function (err) {
      post({ type: "skip", id: msg.id, text: String(err && err.message || err) });
    }).then(function () { busy = false; });
  }
};
