/* Campor — subject finder
 *
 * MediaPipe's selfie segmenter, loaded the way cpr loads its face detector
 * (cpr/index.html, the PA.tasks import): the vendored vision bundle, its
 * wasm folder, a .tflite beside them. It answers "is there a person, and
 * where" at 30 frames a second on a 192x256 copy of the frame.
 *
 * That answer only chooses the subject (app.js, updateSubject): which
 * person, where their face is, so the focal plane can be put at the face's
 * depth. The mask never reaches the renderer. Every blur is the depth map's,
 * so a person is sharp because they are at the focused distance, the way a
 * lens does it, not because they were cut out.
 *
 * It loads in parallel with the depth model and the camera. Until it is
 * ready, or if it never is, the camera works on depth alone. */
"use strict";

var CP = CP || {};

CP.subject = (function () {
  var W = 192, H = 256;
  var seg = null;
  var phase = "idle";
  var canvas = null, ctx = null;
  var busy = false;
  var lastTs = 0;
  var listeners = [];

  function load(base) {
    if (phase !== "idle") return;
    phase = "loading";
    var dir = base + "vendor/mediapipe/";
    import(dir + "vision_bundle.mjs").then(function (mp) {
      return mp.FilesetResolver.forVisionTasks(dir + "wasm").then(function (fs) {
        function make(delegate) {
          return mp.ImageSegmenter.createFromOptions(fs, {
            baseOptions: { modelAssetPath: dir + "selfie_segmenter.tflite", delegate: delegate },
            runningMode: "VIDEO",
            outputCategoryMask: false,
            outputConfidenceMasks: true
          });
        }
        /* The GPU delegate keeps the main thread free; some devices refuse
           it, and the CPU one still runs in a few milliseconds at this size. */
        return make("GPU").catch(function () { return make("CPU"); });
      });
    }).then(function (s) {
      seg = s;
      canvas = document.createElement("canvas");
      canvas.width = W; canvas.height = H;
      ctx = canvas.getContext("2d");
      phase = "ready";
    }, function (err) {
      console.warn("subject: segmenter unavailable", err);
      phase = "error";
    });
  }

  function submit(el, srcW, srcH, crop) {
    if (phase !== "ready" || busy) return false;
    busy = true;
    try {
      ctx.drawImage(el, crop[0] * srcW, crop[1] * srcH, crop[2] * srcW, crop[3] * srcH, 0, 0, W, H);
      var ts = Math.max(lastTs + 1, performance.now());
      lastTs = ts;
      var c = crop.slice();
      seg.segmentForVideo(canvas, ts, function (res) {
        var m = res && res.confidenceMasks && res.confidenceMasks[0];
        if (!m) return;
        var data = new Float32Array(m.getAsFloat32Array());
        var w = m.width, h = m.height;
        for (var i = 0; i < res.confidenceMasks.length; i++) res.confidenceMasks[i].close();
        listeners.forEach(function (f) { f({ data: data, w: w, h: h, crop: c }); });
      });
    } catch (e) {
      console.warn("subject:", e);
    }
    busy = false;
    return true;
  }

  return {
    load: load,
    submit: submit,
    on: function (f) { listeners.push(f); },
    ready: function () { return phase === "ready"; },
    phase: function () { return phase; }
  };
})();
