/* Campor — the app
 *
 * Wires the camera, the two models and the renderer into one loop. Every
 * display frame: upload the camera frame, hand a copy to whichever model is
 * idle, ease the focus toward its target, draw. The models answer when they
 * answer; the loop never waits for them. */
"use strict";

var CP = CP || {};

(function () {
  var ZOOMS = [1, 1.3, 2, 3, 5, 10];
  var STOPS = [1.0, 1.2, 1.4, 1.8, 2, 2.8, 4, 5.6, 8, 11, 16];
  /* Blur resolution and spiral step, low to high. A larger step is fewer
     samples per pixel: coarser bokeh, cheaper frame. */
  var TIERS = [{ bh: 448, rs: 2.4 }, { bh: 576, rs: 1.6 }, { bh: 704, rs: 1.1 }];
  var KEY = "cp.settings";

  var $ = function (id) { return document.getElementById(id); };

  var EYES = ["near", "left", "right"];
  var settings = { stop: 3, quality: "auto", highlights: true, mirror: true, zoom: 0, eye: "near" };
  try { Object.assign(settings, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) {}
  if (EYES.indexOf(settings.eye) < 0) settings.eye = "near";
  function save() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) {} }

  var view = 0;                 /* 0 photo, 1 depth, 2 subject */
  var zoom = { cur: ZOOMS[settings.zoom] || 1, target: ZOOMS[settings.zoom] || 1 };
  var focus = { auto: true, manual: 0.6, cur: 0.75, target: 0.75 };
  var subj = { mode: "auto", pt: null, track: null, eye: "", d: 0.75, at: [0.5, 0.45], person: false, comp: null, headSize: 0, mag: 1, magTarget: 1 };
  var face = null;
  var lastFaceLook = 0;
  var latest = { depth: null, mask: null };
  var tier = settings.quality === "auto" ? 1 : ({ low: 0, medium: 1, high: 2 })[settings.quality] || 1;
  var perf = { ema: 16, slowFor: 0, fastFor: 0, last: 0, dropped: {} };
  /* crop1 is the whole 1x frame: what both models see and what is blurred.
     crop is the zoomed part of it that is on screen. Everything the subject
     code calls q (taps, the reticle, the face) is in crop's space. */
  var crop1 = [0, 0, 1, 1];
  var crop = [0, 0, 1, 1];
  var srcKey = "";
  var stillRuns = 0;
  var shots = [], shotIdx = -1;
  var wasLive = false;
  var reticleTimer = 0;
  var lastSubjectKey = "";

  /* ---------- geometry ---------- */

  function cropFor(w, h, dz) {
    var a = 3 / 4, cw, ch;
    if (w / h > a) { cw = (h * a) / w; ch = 1; } else { cw = 1; ch = (w / a) / h; }
    cw /= dz; ch /= dz;
    return [(1 - cw) / 2, (1 - ch) / 2, cw, ch];
  }

  /* One crop's 0..1 space to a map made for another: the maps are made
     from crop1, the screen shows crop. c defaults to the screen. */
  function mapFor(mc, c) {
    c = c || crop;
    if (!mc) mc = crop1;
    return [(c[0] - mc[0]) / mc[2], (c[1] - mc[1]) / mc[3], c[2] / mc[2], c[3] / mc[3]];
  }

  function sampleMap(m, qx, qy) {
    if (!m) return null;
    var mm = mapFor(m.crop);
    var u = qx * mm[2] + mm[0], v = qy * mm[3] + mm[1];
    if (u < 0 || v < 0 || u > 1 || v > 1) return null;
    var x = Math.min(m.w - 1, Math.floor(u * m.w)), y = Math.min(m.h - 1, Math.floor(v * m.h));
    return m.data[y * m.w + x];
  }

  function median(a) {
    if (!a.length) return null;
    a.sort(function (x, y) { return x - y; });
    return a[Math.floor(a.length / 2)];
  }

  function depthNear(qx, qy) {
    var v = [];
    for (var j = -2; j <= 2; j++) for (var i = -2; i <= 2; i++) {
      var d = sampleMap(latest.depth, qx + i * 0.01, qy + j * 0.01);
      if (d != null) v.push(d);
    }
    return median(v);
  }

  /* ---------- the subject ---------- */

  var G = 3;   /* mask grid step for the component search */

  /* The people in the mask, as connected regions on a coarse grid. The
     segmenter only says "person", not which one; this splits them, so the
     subject is one person and the others can blur like the background. */
  function people(M, D) {
    var gw = Math.ceil(M.w / G), gh = Math.ceil(M.h / G);
    var on = new Uint8Array(gw * gh), label = new Int32Array(gw * gh).fill(-1);
    for (var gy = 0; gy < gh; gy++) for (var gx = 0; gx < gw; gx++) {
      if (M.data[Math.min(M.h - 1, gy * G + 1) * M.w + Math.min(M.w - 1, gx * G + 1)] >= 0.5) on[gy * gw + gx] = 1;
    }
    var comps = [], stack = [];
    for (var i = 0; i < on.length; i++) {
      if (!on[i] || label[i] >= 0) continue;
      var c = { id: comps.length, cells: [], pts: [], minY: 1, maxY: 0, minX: 1, maxX: 0, sx: 0 };
      label[i] = c.id; stack.push(i);
      while (stack.length) {
        var k = stack.pop(), kx = k % gw, ky = (k / gw) | 0;
        c.cells.push(k);
        var nb = [k - 1, k + 1, k - gw, k + gw];
        for (var n = 0; n < 4; n++) {
          var j = nb[n];
          if (j < 0 || j >= on.length || !on[j] || label[j] >= 0) continue;
          if ((n === 0 && kx === 0) || (n === 1 && kx === gw - 1)) continue;
          label[j] = c.id; stack.push(j);
        }
        /* grid cell -> output q, and the depth there */
        var vx = M.crop[0] + (kx * G + 1.5) / M.w * M.crop[2];
        var vy = M.crop[1] + (ky * G + 1.5) / M.h * M.crop[3];
        var qx = (vx - crop[0]) / crop[2], qy = (vy - crop[1]) / crop[3];
        /* zoomed in, only the part of a person that is on screen counts */
        if (qx < 0 || qy < 0 || qx > 1 || qy > 1) continue;
        var d = D ? sampleMap(D, qx, qy) : 0.8;
        if (d == null) d = 0.5;
        c.pts.push([qx, qy, d]);
        c.minY = Math.min(c.minY, qy); c.maxY = Math.max(c.maxY, qy); c.sx += qx;
        c.minX = Math.min(c.minX, qx); c.maxX = Math.max(c.maxX, qx);
      }
      comps.push(c);
    }
    var total = gw * gh;
    /* area in screen terms, so a zoomed-in person is as big as they look */
    var shown = total * crop1[2] * crop1[3] / (crop[2] * crop[3]);
    comps = comps.filter(function (c) { return c.pts.length / shown > 0.006; });
    comps.forEach(function (c) {
      c.area = c.pts.length / shown;
      c.cx = c.sx / c.pts.length;
      c.dMed = median(c.pts.map(function (p) { return p[2]; }));
    });
    return { comps: comps, label: label, gw: gw, gh: gh };
  }

  /* The depth at an eye: a small patch, the size of the eye socket, so the
     median is the eye and lid and not the bridge of the nose. */
  function eyeDepth(e, fw) {
    var r = fw * 0.07, v = [];
    for (var j = -1; j <= 1; j++) for (var i = -1; i <= 1; i++) {
      var d = sampleMap(latest.depth, e[0] + i * r, e[1] + j * r);
      if (d != null) v.push(d);
    }
    return median(v);
  }

  /* Which eye to focus on: the subject's left or right as chosen, or the
     nearer of the two (larger disparity). Eyes come sorted by image x, and
     the one on the image's left is the subject's right eye. */
  function pickEye(f) {
    if (!f.eyes) return null;
    var R = { at: f.eyes[0], d: eyeDepth(f.eyes[0], f.q[2]), which: "right" };
    var L = { at: f.eyes[1], d: eyeDepth(f.eyes[1], f.q[2]), which: "left" };
    if (R.d == null || L.d == null) return R.d == null ? (L.d == null ? null : L) : R;
    if (settings.eye === "left") return L;
    if (settings.eye === "right") return R;
    return L.d > R.d ? L : R;
  }

  /* Where on a person to focus: an eye. The face detector's eyes when it has
     a recent face inside this person, its box when it found no eyes;
     otherwise the top of the person, which for a standing figure is the
     head and for a close portrait at least the hairline, a little behind
     the eyes. */
  function headOf(c) {
    var f = face;
    if (f && performance.now() - f.t < 900) {
      var fx = f.q[0] + f.q[2] / 2, fy = f.q[1] + f.q[3] / 2;
      if (fx > c.minX - 0.03 && fx < c.maxX + 0.03 && fy > c.minY - 0.03 && fy < c.maxY) {
        var eye = pickEye(f);
        if (eye) return { d: eye.d, at: eye.at, size: f.q[3], face: true, eye: eye.which };
        var v = [];
        /* the middle of the face box: eyes, nose, cheeks; not the hair or
           the background at its corners */
        for (var j = 0.25; j <= 0.75; j += 0.125) for (var i = 0.25; i <= 0.75; i += 0.125) {
          var d = sampleMap(latest.depth, f.q[0] + f.q[2] * i, f.q[1] + f.q[3] * j);
          if (d != null) v.push(d);
        }
        if (v.length) return { d: median(v), at: [fx, fy], size: f.q[3], face: true };
      }
    }
    var h = c.maxY - c.minY;
    var a = c.minY, b = c.minY + Math.max(0.03, h * 0.14);
    var band = c.pts.filter(function (p) { return p[1] >= a && p[1] <= b; });
    if (!band.length) band = c.pts;
    var sx = 0; band.forEach(function (p) { sx += p[0]; });
    return { d: median(band.map(function (p) { return p[2]; })), at: [sx / band.length, (a + b) / 2], size: h * 0.14, face: false };
  }

  /* Where to look for the chosen person's face: a square over the top of
     them, in source coordinates, wide enough for head and shoulders. */
  function faceSearchRect(c) {
    var wpx = (c.maxX - c.minX) * 3, hpx = (c.maxY - c.minY) * 4;
    var side = Math.min(hpx, Math.max(wpx, hpx * 0.3, 0.4));
    var top = c.pts.filter(function (p) { return p[1] < c.minY + side / 4 * 0.5; });
    var cx = 0; top.forEach(function (p) { cx += p[0]; });
    cx = top.length ? cx / top.length : (c.minX + c.maxX) / 2;
    var qw = side / 3, qh = side / 4;
    var qx = Math.max(0, Math.min(1 - qw, cx - qw / 2)), qy = Math.max(0, c.minY - 0.02);
    qh = Math.min(qh, 1 - qy);
    return [crop[0] + qx * crop[2], crop[1] + qy * crop[3], qw * crop[2], qh * crop[3]];
  }

  function lookForFace(src) {
    var c = subj.comp;
    if (!c || !CP.subject.hasFaces()) return;
    var rect = faceSearchRect(c);
    var found = CP.subject.findFaces(src.el, src.w, src.h, rect);
    if (!found.length) return;
    var f = found[0];
    var toQ = function (p) { return [(p[0] - crop[0]) / crop[2], (p[1] - crop[1]) / crop[3]]; };
    face = { t: performance.now(), q: [(f.x - crop[0]) / crop[2], (f.y - crop[1]) / crop[3], f.w / crop[2], f.h / crop[3]], eyes: f.eyes ? f.eyes.map(toQ) : null };
  }

  function nearestComp(P, x, y) {
    var chosen = null, best = 1e9;
    P.comps.forEach(function (c) {
      c.pts.forEach(function (p) {
        var e = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
        if (e < best) { best = e; chosen = c; }
      });
    });
    return best < 0.02 ? chosen : null;
  }

  /* What the picture is of, and so where the focal plane goes. This is all
     the person finder is for: it answers "what and where", the depth map
     answers "how far", and from there every pixel's blur is the depth map's
     alone. No pixel is held sharp because it is a person; a person is sharp
     because they are at the distance the lens is focused at.

       auto       the nearest, most central person, focused on the face;
                  with nobody in frame, the nearer middle of the picture
       person     a person who was tapped, followed as they move
       point      anything else that was tapped, by where it is on screen */
  function updateSubject() {
    var D = latest.depth, M = latest.mask;
    subj.eye = "";
    var P = M ? people(M, D) : { comps: [] };
    var chosen = null, d0 = null;

    if (subj.mode === "point" && subj.pt && M && (sampleMap(M, subj.pt[0], subj.pt[1]) || 0) > 0.5) {
      /* a tap on a person picks the person, not the pixel */
      chosen = nearestComp(P, subj.pt[0], subj.pt[1]);
      if (chosen) { subj.mode = "person"; subj.track = headOf(chosen).at; }
    }

    if (subj.mode === "person") {
      chosen = chosen || nearestComp(P, subj.track[0], subj.track[1]);
      if (chosen) {
        var h = headOf(chosen);
        d0 = h.d; subj.at = h.at; subj.track = h.at; subj.headSize = h.size; subj.eye = h.eye || "";
      } else {
        /* they stepped out, or the finder lost them for a frame: hold the
           focus where it was rather than hunting */
        subj.at = subj.track.slice();
      }
    } else if (subj.mode === "point" && subj.pt) {
      subj.headSize = 0;
      d0 = D ? depthNear(subj.pt[0], subj.pt[1]) : 0.8;
      subj.at = subj.pt.slice();
    } else if (P.comps.length) {
      P.comps.forEach(function (c) {
        c.score = c.area * (0.3 + c.dMed) * (1 - 0.6 * Math.abs(c.cx - 0.5));
        if (!chosen || c.score > chosen.score) chosen = c;
      });
      var head = headOf(chosen);
      d0 = head.d;
      subj.at = head.at;
      subj.headSize = head.size;
      subj.eye = head.eye || "";
    } else {
      subj.headSize = 0;
      d0 = D ? D.focus : 0.8;
      subj.at = [0.5, 0.45];
    }

    subj.person = !!chosen || subj.mode === "person";
    if (chosen) subj.comp = chosen; else if (subj.mode !== "person") subj.comp = null;
    /* How big the subject is in the frame stands in for how far away it is,
       which a relative depth map cannot say. A real lens blurs less round a
       small, distant subject than round a face filling the frame (blur goes
       with magnification), so a full-length figure gets a gentler blur and
       stays sharp from head to foot, as it would at that distance. */
    subj.magTarget = subj.headSize ? Math.pow(Math.max(0.2, Math.min(1, subj.headSize / 0.25)), 0.75) : 1;
    if (d0 != null) subj.d = d0;
    focus.target = focus.auto ? subj.d : focus.manual;

    var key = subj.mode + (subj.person ? "p" : "d") + Math.round(subj.at[0] * 8) + Math.round(subj.at[1] * 8);
    if (key !== lastSubjectKey) { lastSubjectKey = key; showReticle(); }
    labels();
  }

  /* ---------- UI ---------- */

  function labels() {
    $("tab-f").textContent = fmtStop(STOPS[settings.stop]);
    $("tab-focus").textContent = focus.auto ? "AF" : "MF";
    $("tab-subject").textContent = subj.eye ? (subj.eye === "left" ? "L eye" : "R eye") : subj.mode !== "auto" ? "Picked" : subj.person ? "Person" : "Auto";
    $("subject-line").textContent =
      subj.mode === "person" ? "Following the person you tapped." :
      subj.mode === "point" ? "Focused where you tapped." :
      subj.eye ? "On the " + (settings.eye === "near" ? "nearer eye (" + subj.eye + ")" : subj.eye + " eye") + ". Tap to pick another." :
      subj.person ? "Nearest person. Tap to pick another." :
      "Nobody in frame: the nearer middle. Tap to pick.";
    $("af-btn").classList.toggle("on", focus.auto);
    $("subject-auto").classList.toggle("on", subj.mode === "auto");
    document.querySelectorAll("[data-eye]").forEach(function (b) {
      var on = b.getAttribute("data-eye") === settings.eye;
      b.classList.toggle("on", on);
      b.setAttribute("aria-checked", on ? "true" : "false");
    });
  }

  function fmtStop(n) { return n < 10 && n % 1 ? n.toFixed(1) : String(n); }

  function mirrored() { return CP.camera.live() && CP.camera.facing() === "user" && settings.mirror; }

  function showReticle() {
    var r = $("reticle");
    var x = subj.at[0];
    if (mirrored()) x = 1 - x;
    r.style.left = (x * 100) + "%";
    r.style.top = (subj.at[1] * 100) + "%";
    r.classList.toggle("person", subj.person);
    r.hidden = false;
    r.classList.remove("fade");
    clearTimeout(reticleTimer);
    reticleTimer = setTimeout(function () { r.classList.add("fade"); }, 1400);
  }

  function status(s) {
    var chip = $("status-chip"), t = $("status-text");
    chip.setAttribute("data-phase", s.phase);
    if (s.phase === "loading" || s.phase === "idle") t.textContent = "Depth " + (s.pct || 0) + "%";
    else if (s.phase === "ready") t.textContent = (s.ep === "webgpu" ? "GPU" : "CPU") + " depth" + (s.ms ? " · " + Math.round(s.ms) + " ms" : "");
    else t.textContent = "Depth off";
    var e = $("engine-line");
    if (e) {
      if (s.phase === "ready") e.textContent = (s.ep === "webgpu" ? "WebGPU" : "WebAssembly, " + s.threads + (s.threads === 1 ? " thread" : " threads")) + ", " + s.w + "×" + s.h + (s.ms ? ", " + Math.round(s.ms) + " ms a map" : "");
      else if (s.phase === "error") e.textContent = "Unavailable: " + s.error;
      else e.textContent = "Loading, " + (s.pct || 0) + "%";
    }
  }

  function setTab(name) {
    document.querySelectorAll("[data-tab]").forEach(function (b) {
      var on = b.getAttribute("data-tab") === name;
      b.classList.toggle("on", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    document.querySelectorAll("[data-panel]").forEach(function (p) { p.hidden = p.getAttribute("data-panel") !== name; });
  }

  function setZoom(i) {
    settings.zoom = i; save();
    zoom.target = ZOOMS[i];
    document.querySelectorAll("[data-zoom]").forEach(function (b) {
      var on = +b.getAttribute("data-zoom") === i;
      b.classList.toggle("on", on);
      b.setAttribute("aria-checked", on ? "true" : "false");
    });
  }

  function setView(v) {
    view = v;
    var names = ["Photo", "Depth", "Focus zone"];
    var l = $("view-label");
    l.textContent = names[v];
    l.hidden = v === 0;
    $("btn-view").setAttribute("aria-label", "View: " + names[v].toLowerCase());
    $("btn-view").classList.toggle("on", v !== 0);
  }

  function overlay(msg, showStart) {
    var o = $("cam-overlay");
    if (!msg) { o.hidden = true; return; }
    $("cam-msg").textContent = msg;
    $("cam-start").hidden = !showStart;
    o.hidden = false;
  }

  function startCamera(face) {
    overlay(null);
    return CP.camera.start(face).then(function () {
      wasLive = true;
      onNewSource();
      $("flip").disabled = false;
    }, function (err) {
      var n = err && err.name;
      if (n === "NotAllowedError" || n === "SecurityError") overlay("Camera access was not allowed.", true);
      else if (n === "NotFoundError" || n === "OverconstrainedError") overlay("No camera found.", true);
      else if (err && err.message === "unsupported") overlay("This browser cannot open a camera.", false);
      else overlay("The camera could not start.", true);
    });
  }

  function onNewSource() {
    srcKey = "";
    stillRuns = 0;
    latest.depth = null;
    latest.mask = null;
    CP.render.priorDepth();
    CP.depth.reset();
    subj.mode = "auto"; subj.pt = null; subj.track = null; subj.comp = null; face = null;
    updateSubject();
    $("finder").classList.toggle("mirror", mirrored());
    resize();
  }

  function resize() {
    var src = CP.camera.source();
    var c = $("view");
    var rect = c.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var h = Math.round(rect.height * dpr);
    if (src) h = Math.min(h, Math.round(crop[3] * src.h));
    h = Math.max(240, Math.min(h, 1600));
    var w = Math.round(h * 3 / 4);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  }

  /* ---------- the loop ---------- */

  function frame(now) {
    requestAnimationFrame(frame);
    var dt = perf.last ? Math.min(0.1, (now - perf.last) / 1000) : 0.016;
    perf.last = now;
    var src = CP.camera.source();
    if (!src) return;

    var key = src.w + "x" + src.h + (src.still ? "s" : "v");
    if (key !== srcKey) { srcKey = key; resize(); }

    /* zoom eases in log space, so 5x to 10x takes as long as 1x to 2x */
    var lz = Math.log(zoom.cur), lt = Math.log(zoom.target);
    var zooming = Math.abs(lz - lt) > 0.002;
    zoom.cur = zooming ? Math.exp(lz + (lt - lz) * (1 - Math.exp(-dt * 10))) : zoom.target;
    /* The models always get the 1x frame; the zoom only moves what is
       shown, so a zoom never restarts the depth map or a still's runs. */
    var c1 = cropFor(src.w, src.h, 1);
    if (Math.abs(c1[2] - crop1[2]) > 1e-4 || Math.abs(c1[0] - crop1[0]) > 1e-4) stillRuns = 0;
    crop1 = c1;
    var nc = cropFor(src.w, src.h, zoom.cur);
    var zoomed = Math.abs(nc[2] - crop[2]) > 1e-4;
    crop = nc;
    if (zoomed) { resize(); if (!zooming) updateSubject(); }

    if (!src.still || stillRuns === 0) CP.render.uploadSource(src.el, src.w, src.h);

    CP.depth.unstick();
    if (!src.still || stillRuns < 4) {
      if (CP.depth.submit(src.el, src.w, src.h, crop1, src.still) && src.still) stillRuns++;
    }
    if (!src.still || stillRuns < 6) CP.subject.submit(src.el, src.w, src.h, crop1);

    /* the face detector is the costliest thing on this thread; five looks
       a second is plenty to follow a face */
    if (subj.comp && now - lastFaceLook > 200 && (!src.still || stillRuns < 6)) { lastFaceLook = now; lookForFace(src); }

    focus.cur += (focus.target - focus.cur) * (1 - Math.exp(-dt * 9));
    subj.mag += (subj.magTarget - subj.mag) * (1 - Math.exp(-dt * 4));
    if (focus.auto) $("focus-range").value = String(Math.round((1 - focus.cur) * 1000));

    CP.render.draw(params(), null);
    pace(dt);
  }

  function params() {
    var t = TIERS[tier];
    var N = STOPS[settings.stop];
    var mc = latest.depth ? latest.depth.crop : crop1;
    return {
      crop1: crop1,
      dMap1: mapFor(mc, crop1),
      crop: crop,
      dMap: mapFor(mc, crop),
      /* where the screen sits inside the 1x frame, for the renderer's crop */
      sub: mapFor(crop1, crop),
      focus: focus.cur,
      fstop: N,
      /* Depth of field: the half-width, in disparity, of the zone either
         side of the focal plane that stays sharp. It grows with the
         f-number, as a real lens's does, and with a smaller (further)
         subject, which is why a full-length figure at f/8 is sharp head to
         foot while a face at f/1.4 has soft ears. */
      band: Math.min(0.6, 0.01 * N / subj.mag),
      /* Zoom is a crop of this picture, so it adds no blur of its own: the
         crop simply magnifies the blur that is there. */
      zoomGain: subj.mag,
      view: view,
      hi: settings.highlights ? 1 : 0,
      bh: t.bh,
      rs: t.rs
    };
  }

  /* Auto quality: drop a tier after two slow seconds, climb one after six
     quick ones, and never climb back into a tier that was already too slow. */
  function pace(dt) {
    perf.ema = perf.ema * 0.95 + dt * 1000 * 0.05;
    if (settings.quality !== "auto" || document.hidden) return;
    if (perf.ema > 42) { perf.slowFor += dt; perf.fastFor = 0; }
    else if (perf.ema < 20) { perf.fastFor += dt; perf.slowFor = 0; }
    else { perf.slowFor = 0; perf.fastFor = 0; }
    if (perf.slowFor > 2 && tier > 0) { perf.dropped[tier] = true; tier--; perf.slowFor = 0; perf.ema = 30; }
    if (perf.fastFor > 6 && tier < 2 && !perf.dropped[tier + 1]) { tier++; perf.fastFor = 0; perf.ema = 25; }
  }

  /* ---------- capture ---------- */

  function shoot() {
    var src = CP.camera.source();
    if (!src) return;
    var h = Math.min(4032, Math.round(crop[3] * src.h));
    var w = Math.round(h * 3 / 4);
    var p = params();
    p.view = 0;
    var img = CP.render.capture(p, w, h);
    var c = document.createElement("canvas");
    c.width = img.w; c.height = img.h;
    c.getContext("2d").putImageData(new ImageData(img.data, img.w, img.h), 0, 0);
    var f = $("flash");
    f.classList.remove("go"); void f.offsetWidth; f.classList.add("go");
    c.toBlob(function (blob) {
      if (!blob) return;
      var d = new Date();
      var pad = function (n) { return (n < 10 ? "0" : "") + n; };
      var name = "campor-" + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + "-" + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds()) + ".jpg";
      shots.push({ blob: blob, url: URL.createObjectURL(blob), name: name, fstop: STOPS[settings.stop] });
      shotIdx = shots.length - 1;
      var t = $("thumb");
      t.style.backgroundImage = "url(" + shots[shotIdx].url + ")";
      t.disabled = false;
    }, "image/jpeg", 0.93);
  }

  function showShot(i) {
    if (!shots.length) { $("viewer").hidden = true; return; }
    shotIdx = Math.max(0, Math.min(shots.length - 1, i));
    var s = shots[shotIdx];
    $("viewer-img").src = s.url;
    $("viewer-count").textContent = (shotIdx + 1) + " of " + shots.length + " · f/" + fmtStop(s.fstop);
    $("viewer-prev").disabled = shotIdx === 0;
    $("viewer-next").disabled = shotIdx === shots.length - 1;
    var canShare = false;
    try { canShare = !!(navigator.canShare && navigator.canShare({ files: [new File([s.blob], s.name, { type: "image/jpeg" })] })); } catch (e) {}
    $("viewer-share").hidden = !canShare;
    $("viewer").hidden = false;
  }

  function saveShot() {
    var s = shots[shotIdx];
    if (!s) return;
    var a = document.createElement("a");
    a.href = s.url; a.download = s.name;
    document.body.appendChild(a); a.click(); a.remove();
  }

  function shareShot() {
    var s = shots[shotIdx];
    if (!s) return;
    navigator.share({ files: [new File([s.blob], s.name, { type: "image/jpeg" })] }).catch(function () {});
  }

  function deleteShot() {
    var s = shots[shotIdx];
    if (!s) return;
    URL.revokeObjectURL(s.url);
    shots.splice(shotIdx, 1);
    var t = $("thumb");
    if (!shots.length) { t.style.backgroundImage = ""; t.disabled = true; $("viewer").hidden = true; return; }
    t.style.backgroundImage = "url(" + shots[shots.length - 1].url + ")";
    showShot(Math.min(shotIdx, shots.length - 1));
  }

  /* ---------- wiring ---------- */

  function wire() {
    document.querySelectorAll("[data-tab]").forEach(function (b) {
      b.addEventListener("click", function () { setTab(b.getAttribute("data-tab")); });
    });
    document.querySelectorAll("[data-zoom]").forEach(function (b) {
      b.addEventListener("click", function () { setZoom(+b.getAttribute("data-zoom")); });
    });

    var fr = $("f-range");
    fr.max = String(STOPS.length - 1);
    fr.value = String(settings.stop);
    fr.addEventListener("input", function () { settings.stop = +fr.value; save(); labels(); $("f-value").textContent = "f/" + fmtStop(STOPS[settings.stop]); });
    $("f-value").textContent = "f/" + fmtStop(STOPS[settings.stop]);

    var fo = $("focus-range");
    fo.addEventListener("input", function () {
      focus.auto = false;
      focus.manual = 1 - fo.value / 1000;
      focus.target = focus.manual;
      labels();
    });
    $("af-btn").addEventListener("click", function () { focus.auto = true; focus.target = subj.d; labels(); showReticle(); });

    document.querySelectorAll("[data-eye]").forEach(function (b) {
      b.addEventListener("click", function () { settings.eye = b.getAttribute("data-eye"); save(); updateSubject(); showReticle(); });
    });
    $("subject-auto").addEventListener("click", function () { subj.mode = "auto"; subj.pt = null; subj.track = null; focus.auto = true; updateSubject(); showReticle(); });

    var finder = $("finder");
    finder.addEventListener("click", function (e) {
      if (e.target.closest("button")) return;
      var r = $("view").getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      if (x < 0 || y < 0 || x > 1 || y > 1) return;
      if (mirrored()) x = 1 - x;
      subj.mode = "point"; subj.pt = [x, y];
      focus.auto = true;
      updateSubject();
      showReticle();
    });
    finder.addEventListener("dblclick", function (e) {
      if (e.target.closest("button")) return;
      subj.mode = "auto"; subj.pt = null; subj.track = null; updateSubject(); showReticle();
    });

    $("btn-view").addEventListener("click", function () { setView((view + 1) % 3); });
    $("shutter").addEventListener("click", shoot);
    $("flip").addEventListener("click", function () {
      if (!CP.camera.canFlip()) { startCamera(); return; }
      startCamera(CP.camera.facing() === "user" ? "environment" : "user");
    });
    $("thumb").addEventListener("click", function () { showShot(shots.length - 1); });
    $("viewer-close").addEventListener("click", function () { $("viewer").hidden = true; });
    $("viewer-prev").addEventListener("click", function () { showShot(shotIdx - 1); });
    $("viewer-next").addEventListener("click", function () { showShot(shotIdx + 1); });
    $("viewer-save").addEventListener("click", saveShot);
    $("viewer-share").addEventListener("click", shareShot);
    $("viewer-delete").addEventListener("click", deleteShot);

    $("cam-start").addEventListener("click", function () { startCamera(); });
    var fileIn = $("file-input");
    function pick() { fileIn.click(); }
    $("cam-photo").addEventListener("click", pick);
    $("btn-photo").addEventListener("click", function () { closeSettings(); pick(); });
    $("btn-camera").addEventListener("click", function () { closeSettings(); startCamera(); });
    fileIn.addEventListener("change", function () {
      var f = fileIn.files && fileIn.files[0];
      fileIn.value = "";
      if (!f) return;
      CP.camera.openFile(f).then(function () {
        wasLive = false;
        overlay(null);
        $("flip").disabled = false;
        onNewSource();
      }, function (err) { overlay(err.message, true); });
    });

    $("btn-settings").addEventListener("click", openSettings);
    $("settings-close").addEventListener("click", closeSettings);
    $("settings-scrim").addEventListener("click", closeSettings);
    document.querySelectorAll("[name=quality]").forEach(function (r) {
      r.checked = r.value === settings.quality;
      r.addEventListener("change", function () {
        settings.quality = r.value; save();
        if (r.value !== "auto") tier = ({ low: 0, medium: 1, high: 2 })[r.value];
        perf.dropped = {};
      });
    });
    var hl = $("opt-highlights"); hl.checked = settings.highlights;
    hl.addEventListener("change", function () { settings.highlights = hl.checked; save(); });
    var mi = $("opt-mirror"); mi.checked = settings.mirror;
    mi.addEventListener("change", function () { settings.mirror = mi.checked; save(); $("finder").classList.toggle("mirror", mirrored()); });

    document.addEventListener("keydown", function (e) {
      if (e.target.closest && e.target.closest("input, select, textarea")) return;
      if (e.key === "Escape") { $("viewer").hidden = true; closeSettings(); return; }
      if (e.target.closest && e.target.closest("button")) return;
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); shoot(); }
    });

    window.addEventListener("resize", resize);
    /* The camera is let go of while the app is out of sight: a hidden tab
       has no business holding the lens. It is picked up again on return. */
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) { if (CP.camera.live()) { wasLive = true; CP.camera.stop(); } }
      else if (wasLive && !CP.camera.live()) startCamera();
    });
  }

  function openSettings() { $("settings").hidden = false; $("settings-scrim").hidden = false; }
  function closeSettings() { $("settings").hidden = true; $("settings-scrim").hidden = true; }

  function boot() {
    var base = new URL("./", location.href).href;
    /* The models start loading before anything else, so they race the
       permission prompt rather than following it. */
    CP.depth.on("status", status);
    CP.depth.on("result", function (r) { latest.depth = r; CP.render.setDepth(r.data, r.w, r.h); updateSubject(); });
    CP.subject.on(function (m) { latest.mask = m; updateSubject(); });
    CP.depth.init(base);
    CP.subject.load(base);

    CP.camera.init($("video"));
    if (!CP.render.init($("view"))) { overlay("This browser has no WebGL2, which the blur needs.", false); return; }
    wire();
    setTab("aperture");
    setZoom(settings.zoom || 0);
    setView(0);
    labels();
    status(CP.depth.status());

    window.CP_CONFIRM_RELOAD = function () {
      return !shots.length || confirm(shots.length === 1 ? "The photo you have not saved will be lost. Reload?" : "The " + shots.length + " photos you have not saved will be lost. Reload?");
    };
    $("version-num").textContent = "v" + (window.CP_VERSION || "?");
    $("btn-check-update").addEventListener("click", function () {
      var el = $("update-status");
      el.textContent = "Checking...";
      CP.update.check().then(function (r) {
        el.textContent = r === "ready" ? "An update is ready." : r === "current" ? "Up to date." : r === "downloading" ? "Downloading an update..." : r === "offline" ? "Offline." : "Updates need a service worker.";
      });
    });
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("sw.js").then(function (reg) { CP.update.init(reg); }, function () { CP.update.init(null); });
    } else CP.update.init(null);
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}

    startCamera();
    requestAnimationFrame(frame);
  }

  /* For tools/e2e.js: is the newest map a real one? */
  function depthStats() {
    var D = latest.depth;
    if (!D) return null;
    var v = [], bad = 0;
    for (var i = 0; i < D.data.length; i += 17) { if (isFinite(D.data[i])) v.push(D.data[i]); else bad++; }
    v.sort(function (a, b) { return a - b; });
    return { bad: bad, p5: v[Math.floor(v.length * 0.05)], p95: v[Math.floor(v.length * 0.95)] };
  }

  CP.app = { params: params, state: function () { return { focus: focus, subj: subj, zoom: zoom, tier: tier, crop: crop, crop1: crop1, eye: settings.eye, depth: !!latest.depth, mask: !!latest.mask, depthStats: depthStats(), shots: shots.length }; } };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
