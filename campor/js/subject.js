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
  var faces = null, faceCanvas = null, faceCtx = null, FACE = 256;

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
        var segP = make("GPU").catch(function () { return make("CPU"); });
        /* The face detector is cpr's (blaze_face_short_range). It is a
           close-range model, so it is never run on the whole frame: app.js
           hands it the top of the chosen person, blown up to 256 pixels,
           where even a face across the street is big enough to find. */
        var faceP = mp.FaceDetector.createFromOptions(fs, {
          baseOptions: { modelAssetPath: dir + "blaze_face_short_range.tflite", delegate: "CPU" },
          runningMode: "IMAGE",
          minDetectionConfidence: 0.45
        }).catch(function (e) { console.warn("subject: no face detector", e); return null; });
        return Promise.all([segP, faceP]);
      });
    }).then(function (r) {
      seg = r[0];
      faces = r[1];
      faceCanvas = document.createElement("canvas");
      faceCanvas.width = FACE; faceCanvas.height = FACE;
      faceCtx = faceCanvas.getContext("2d");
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

  /* Faces inside rect = [x, y, w, h] of the source (0..1). Returned in the
     same 0..1 source coordinates, best first, each with its two eyes when
     the detector gave them. BlazeFace's first two keypoints are the eyes;
     rather than trust its idea of which is "right", they are sorted by
     where they sit in the unmirrored frame: the one on the image's left is
     the subject's own right eye, as a photographer would say it. */
  function findFaces(el, srcW, srcH, rect) {
    if (!faces) return [];
    var sx = rect[0] * srcW, sy = rect[1] * srcH, sw = rect[2] * srcW, sh = rect[3] * srcH;
    if (sw < 4 || sh < 4) return [];
    faceCtx.fillStyle = "#000";
    faceCtx.fillRect(0, 0, FACE, FACE);
    var k = FACE / Math.max(sw, sh);
    faceCtx.drawImage(el, sx, sy, sw, sh, 0, 0, sw * k, sh * k);
    var out = [];
    try {
      var r = faces.detect(faceCanvas);
      (r.detections || []).forEach(function (d) {
        var b = d.boundingBox;
        if (!b) return;
        var eyes = null, kp = d.keypoints || [];
        if (kp.length >= 2) {
          eyes = [kp[0], kp[1]].map(function (p) {
            /* normalised to the 256 square, though some builds give pixels */
            var px = p.x > 1.5 ? p.x : p.x * FACE, py = p.y > 1.5 ? p.y : p.y * FACE;
            return [rect[0] + (px / k) / srcW, rect[1] + (py / k) / srcH];
          }).sort(function (a, c) { return a[0] - c[0]; });
        }
        out.push({
          eyes: eyes,
          x: rect[0] + (b.originX / k) / srcW, y: rect[1] + (b.originY / k) / srcH,
          w: (b.width / k) / srcW, h: (b.height / k) / srcH,
          score: d.categories && d.categories[0] ? d.categories[0].score : 0
        });
      });
    } catch (e) { console.warn("subject: face", e); }
    return out.sort(function (a, b) { return b.score - a.score; });
  }

  return {
    load: load,
    submit: submit,
    findFaces: findFaces,
    hasFaces: function () { return !!faces; },
    on: function (f) { listeners.push(f); },
    ready: function () { return phase === "ready"; },
    phase: function () { return phase; }
  };
})();
