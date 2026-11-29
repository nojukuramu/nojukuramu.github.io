/* Campor — depth client
 *
 * The page's side of js/depth-worker.js. Started the moment the page loads,
 * before the camera is even asked for, so the model is loading while the
 * permission prompt is up; until it is ready the renderer uses a portrait
 * prior (near at the bottom and middle, far at the top and edges), so the
 * viewfinder is a portrait camera from the first frame rather than a
 * progress bar. That is what "no model load wait" means here: there is
 * always a depth map, and the real one takes over when it lands. */
"use strict";

var CP = CP || {};

CP.depth = (function () {
  var worker = null;
  var state = { phase: "idle", pct: 0, ep: "", threads: 0, ms: 0, w: 168, h: 224, error: "" };
  var busy = false;
  var nextId = 1;
  var canvas = null, ctx = null;
  var listeners = { result: [], status: [] };
  var resetNext = true;
  var lastPost = 0;

  function emit(kind, v) { listeners[kind].forEach(function (f) { try { f(v); } catch (e) { console.error(e); } }); }

  function init(base) {
    if (worker) return;
    try {
      worker = new Worker("js/depth-worker.js?v=" + (window.CP_ASSET_V || "1"), { type: "module" });
    } catch (e) {
      state.phase = "error"; state.error = "This browser cannot run module workers.";
      emit("status", state);
      return;
    }
    state.phase = "loading";
    emit("status", state);
    worker.onmessage = function (e) {
      var m = e.data;
      if (m.type === "progress") { state.pct = m.pct; emit("status", state); }
      else if (m.type === "ready") {
        state.phase = "ready"; state.ep = m.ep; state.threads = m.threads; state.w = m.w; state.h = m.h; state.pct = 100;
        canvas = document.createElement("canvas");
        canvas.width = m.w; canvas.height = m.h;
        ctx = canvas.getContext("2d", { willReadFrequently: true });
        emit("status", state);
      } else if (m.type === "error") {
        state.phase = "error"; state.error = m.text; emit("status", state);
      } else if (m.type === "depth") {
        busy = false;
        state.ms = state.ms ? state.ms * 0.8 + m.ms * 0.2 : m.ms;
        emit("result", { data: new Float32Array(m.data), w: m.w, h: m.h, crop: m.crop, focus: m.focus });
        emit("status", state);
      } else if (m.type === "skip") {
        busy = false;
        if (m.text) console.warn("depth:", m.text);
      } else if (m.type === "note") {
        console.warn("depth:", m.text);
      }
    };
    worker.onerror = function (e) {
      state.phase = "error"; state.error = (e && e.message) || "The depth worker failed to start.";
      emit("status", state);
    };
    worker.postMessage({ type: "init", base: new URL("./", location.href).href, prefer: CP.depth.prefer || "" });
  }

  /* crop is [x, y, w, h] in the source's own 0..1 coordinates. */
  function submit(el, srcW, srcH, crop, still) {
    if (state.phase !== "ready" || busy || !ctx) return false;
    busy = true;
    lastPost = performance.now();
    try {
      ctx.drawImage(el, crop[0] * srcW, crop[1] * srcH, crop[2] * srcW, crop[3] * srcH, 0, 0, state.w, state.h);
      var img = ctx.getImageData(0, 0, state.w, state.h);
      worker.postMessage({ type: "frame", id: nextId++, pixels: img.data.buffer, crop: crop.slice(), reset: resetNext, still: !!still }, [img.data.buffer]);
      resetNext = false;
    } catch (e) {
      busy = false;
      return false;
    }
    return true;
  }

  return {
    init: init,
    submit: submit,
    reset: function () { resetNext = true; },
    on: function (kind, f) { listeners[kind].push(f); },
    status: function () { return state; },
    /* A frame stuck in the worker (tab hidden mid-run) must not wedge the pipe forever. */
    unstick: function () { if (busy && performance.now() - lastPost > 5000) busy = false; }
  };
})();
