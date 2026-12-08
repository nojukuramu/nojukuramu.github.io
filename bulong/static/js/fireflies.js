/* ============================================================
   Bulong — fireflies

   Every whisper is a few fireflies in the dark, drifting inside its patch
   of mist. More of them, and brighter, the closer you are; when you are
   standing in one they gather toward the middle and flash together (as
   real ones do on a still night), in time with the voice while it plays.
   A warm whisper — more ups than downs — glows gold; a dim one is a pale
   blue and slow; one somebody reported barely shows.

   A handful of loose motes drift over the whole screen regardless, so the
   map never looks like a map at rest.

   One canvas over the map, drawn from the whispers' hint positions (never
   their true ones — the canvas knows only what the mist knows). Flashes use
   an eased curve, not a sine: a firefly is dark most of the time and then
   blooms. 30 frames a second at most, nothing at all while the app is
   hidden, and a still picture for anybody who asks for reduced motion.
   ============================================================ */
BL.fireflies = (function () {
  "use strict";

  var cv, cx, map, dpr = 1, W = 0, H = 0;
  var swarms = {};        // id -> {flies, cfg, lat, lon, r}
  var motes = [];
  var bursts = [];
  var level = 0, playingId = null;
  var raf = 0, last = 0, running = false, hiddenZoom = false;
  var reduce = false;
  var sprites = {};

  var LOOK = {
    warm:  { color: [255, 205, 110], n: 1.3, speed: 1 },
    "new": { color: [255, 226, 150], n: 1, speed: 1 },
    dim:   { color: [160, 182, 255], n: 0.6, speed: 0.6 },
    quiet: { color: [190, 190, 210], n: 0.4, speed: 0.5 }
  };
  // How many by how close: the hint step from BL.geo (0 far .. 5 very near)
  var BY_STEP = [3, 4, 5, 7, 9, 11];

  function sprite(rgb) {
    var key = rgb.join(",");
    if (sprites[key]) return sprites[key];
    var s = document.createElement("canvas"), n = 64;
    s.width = s.height = n;
    var g = s.getContext("2d"), grad = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    grad.addColorStop(0, "rgba(255,252,235,1)");
    grad.addColorStop(0.12, "rgba(" + key + ",0.95)");
    grad.addColorStop(0.35, "rgba(" + key + ",0.28)");
    grad.addColorStop(1, "rgba(" + key + ",0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, n, n);
    return (sprites[key] = s);
  }

  /* dark most of the time, then a soft bloom and fade — eased both ways */
  function flash(t) {
    var x = t - Math.floor(t);
    if (x > 0.42) return 0.06;
    var u = x / 0.42;
    var e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;   // ease-in-out
    return 0.06 + 0.94 * Math.sin(e * Math.PI);
  }

  function fly(seed) {
    var r = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    return { a: r() * 6.283, d: 0.25 + r() * 0.7, w: (r() - 0.5) * 0.5, ph: r(), pr: 2.4 + r() * 3.2,
             wob: r() * 6.283, sz: 0.7 + r() * 0.6 };
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (reduce) draw(performance.now());
  }

  function init(canvas, leaflet) {
    cv = canvas; map = leaflet;
    if (!cv || !cv.getContext) return;
    cx = cv.getContext("2d");
    reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    for (var i = 0; i < 14; i++) {
      var f = fly(1000 + i * 7919);
      motes.push({ x: Math.random(), y: Math.random(), vx: (Math.random() - 0.5) * 0.006, vy: -0.004 - Math.random() * 0.008,
                   ph: f.ph, pr: f.pr + 2, sz: 0.4 + Math.random() * 0.4 });
    }
    resize();
    window.addEventListener("resize", resize);
    if (map) {
      // Leaflet's zoom animation scales the map under us; fade out across it
      // rather than draw fireflies in the wrong place for a few frames.
      map.on("zoomstart", function () { hiddenZoom = true; cv.classList.add("is-zooming"); });
      map.on("zoomend", function () { hiddenZoom = false; cv.classList.remove("is-zooming"); if (reduce) draw(performance.now()); });
      if (reduce) map.on("moveend", function () { draw(performance.now()); });
    }
    document.addEventListener("visibilitychange", function () { document.hidden ? stop() : start(); });
    start();
  }

  function start() {
    if (!cx) return;
    // Reduced motion: one still frame, redrawn only when something changes.
    if (reduce) { draw(performance.now()); return; }
    if (running) return;
    running = true;
    last = 0;
    raf = requestAnimationFrame(loop);
  }
  function stop() { running = false; cancelAnimationFrame(raf); }

  function loop(now) {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    if (now - last < 33) return;
    last = now;
    draw(now);
  }

  function px(lat, lon) {
    var p = map.latLngToContainerPoint([lat, lon]);
    return { x: p.x, y: p.y };
  }

  function draw(now) {
    var t = now / 1000;
    cx.clearRect(0, 0, W, H);
    cx.globalCompositeOperation = "lighter";

    // loose motes
    var ms = sprite([255, 214, 140]);
    motes.forEach(function (m) {
      if (!reduce) {
        m.x += m.vx / 30; m.y += m.vy / 30;
        if (m.y < -0.05) { m.y = 1.05; m.x = Math.random(); }
        if (m.x < -0.05) m.x = 1.05; else if (m.x > 1.05) m.x = -0.05;
      }
      var k = flash(t / m.pr + m.ph) * 0.35;
      var s = 14 * m.sz * (0.6 + k);
      cx.globalAlpha = k;
      cx.drawImage(ms, m.x * W + Math.sin(t * 0.7 + m.ph * 6) * 6 - s / 2, m.y * H - s / 2, s, s);
    });

    if (map && !hiddenZoom) {
      Object.keys(swarms).forEach(function (id) {
        var sw = swarms[id], c = px(sw.lat, sw.lon);
        var edge = px(sw.lat, sw.lon + sw.r / (111320 * Math.cos(sw.lat * Math.PI / 180)));
        var rp = Math.max(8, Math.abs(edge.x - c.x));
        if (c.x < -rp || c.y < -rp || c.x > W + rp || c.y > H + rp) return;
        var look = LOOK[sw.standing] || LOOK["new"], img = sprite(look.color);
        var open = sw.open, playing = playingId === id;
        // gathering in and out is eased, not snapped
        sw.gather += ((open ? 1 : 0) - sw.gather) * 0.06;
        var syncK = flash(t / 2.2);
        sw.flies.forEach(function (f, i) {
          if (!reduce) f.a += f.w * look.speed / 30;
          var wob = Math.sin(t * 0.9 * look.speed + f.wob) * 0.18;
          var d = (f.d + wob) * (1 - sw.gather * 0.62);
          var x = c.x + Math.cos(f.a + t * 0.05) * d * rp;
          var y = c.y + Math.sin(f.a * 1.3 + t * 0.04) * d * rp * 0.75 - Math.sin(t * 0.6 + i) * 3;
          var k = flash(t / f.pr + f.ph);
          if (sw.gather > 0.05) k = k * (1 - sw.gather) + syncK * sw.gather;
          if (playing) k = Math.min(1, 0.35 + level * 1.4);
          var s = 22 * f.sz * (0.55 + 0.7 * k) * (open ? 1.25 : 1);
          cx.globalAlpha = Math.min(1, k * sw.fade);
          cx.drawImage(img, x - s / 2, y - s / 2, s, s);
        });
      });
    }

    // a released whisper: a burst of sparks rising and fading
    for (var b = bursts.length - 1; b >= 0; b--) {
      var bu = bursts[b], age = (now - bu.t0) / 1000;
      if (age > 2.2) { bursts.splice(b, 1); continue; }
      var c0 = map ? px(bu.lat, bu.lon) : { x: W / 2, y: H / 2 };
      var u = age / 2.2, out = 1 - Math.pow(1 - u, 3);      // ease-out
      var bimg = sprite([255, 214, 130]);
      bu.p.forEach(function (p) {
        var s = 18 * p.sz * (1 - u * 0.6);
        cx.globalAlpha = (1 - u) * (0.6 + 0.4 * Math.sin(age * 9 + p.ph * 6));
        cx.drawImage(bimg, c0.x + p.vx * out * 70 - s / 2, c0.y + p.vy * out * 70 - out * 26 - s / 2, s, s);
      });
    }
    cx.globalAlpha = 1;
    cx.globalCompositeOperation = "source-over";
  }

  /* list: [{id, lat, lon, r, step, standing, open, fade}] — hint positions */
  function set(list) {
    var keep = {};
    list.forEach(function (h) {
      keep[h.id] = true;
      var look = LOOK[h.standing] || LOOK["new"];
      var want = Math.max(2, Math.round(BY_STEP[h.step] * look.n * (h.open ? 1.4 : 1)));
      var sw = swarms[h.id];
      if (!sw) sw = swarms[h.id] = { flies: [], gather: 0 };
      var seed = Math.floor(BL.hash01(h.id) * 2147483646) + 1;
      while (sw.flies.length < want) sw.flies.push(fly(seed + sw.flies.length * 48271));
      if (sw.flies.length > want) sw.flies.length = want;
      sw.lat = h.lat; sw.lon = h.lon; sw.r = h.r;
      sw.standing = h.standing; sw.open = h.open; sw.fade = h.fade;
    });
    Object.keys(swarms).forEach(function (id) { if (!keep[id]) delete swarms[id]; });
    if (reduce) draw(performance.now());
  }

  function release(lat, lon) {
    var p = [];
    for (var i = 0; i < 26; i++) {
      var a = Math.random() * 6.283, v = 0.4 + Math.random() * 0.8;
      p.push({ vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 - 0.3, sz: 0.5 + Math.random() * 0.7, ph: Math.random() });
    }
    bursts.push({ lat: lat, lon: lon, t0: performance.now(), p: p });
  }

  return {
    init: init, set: set, release: release,
    playing: function (id) { playingId = id; if (!id) level = 0; },
    level: function (v) { level = level * 0.6 + v * 0.4; }
  };
})();
