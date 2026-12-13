/* ============================================================
   Dustlight — the editor

   Wires the engine (js/engine.js) and the sky map (js/sky.js) to the page.
   The panel is built once from P (the sliders) and SECTIONS; on a wide
   screen the sections are an accordion, on a phone one of them is shown at
   a time and the strip picks which. Both are the same markup, switched by
   CSS, so there is one set of sliders to keep in sync rather than two.

   Edits are kept in localStorage under "dustlight" (the same key the
   single-file version used, so nobody's settings are lost). The photo is
   not kept: it stays in memory and is never uploaded.
   ============================================================ */
(function () {
  "use strict";

  const { Eng, cl, med } = DL.engine;
  const $ = DL.el, toast = DL.toast;

  /* ---------- parameters ---------- */
  // g names a coloured track (css: .g-*); c centres the fill on zero;
  // ctx needs the sky map.
  const P = [
    { id: "ev", sec: "light", l: "Exposure", min: -2, max: 2, s: .05, d: 0, f: v => (v > 0 ? "+" : "") + v.toFixed(2) + " EV", c: 1 },
    { id: "temp", sec: "light", l: "Temperature", min: -100, max: 100, s: 1, d: 0, c: 1, g: "temp" },
    { id: "tint", sec: "light", l: "Tint", min: -100, max: 100, s: 1, d: 0, c: 1, g: "tint" },
    { id: "fit", sec: "sky", l: "Gradient model", min: 1, max: 3, s: 1, d: 2, f: v => ["", "Simple", "Smooth", "Detailed"][v] },
    { id: "grad", sec: "sky", l: "Gradient removal", min: 0, max: 100, s: 1, d: 100, f: v => v + "%" },
    { id: "mwp", sec: "sky", l: "Milky Way protection", min: 0, max: 100, s: 1, d: 80, f: v => v + "%", ctx: 1 },
    { id: "trim", sec: "sky", l: "Trim bottom", min: 0, max: 40, s: 1, d: 0, f: v => v + "%" },
    { id: "sky", sec: "sky", l: "Sky level", min: 0, max: 30, s: .5, d: 10 },
    { id: "tone", sec: "sky", l: "Sky tone", min: -100, max: 100, s: 1, d: 40, c: 1, g: "tone", f: v => v > 0 ? "Cool " + v : v < 0 ? "Warm " + (-v) : "Neutral" },
    { id: "dust", sec: "dust", l: "Dust boost", min: 0, max: 8, s: .05, d: 3.2, f: v => v.toFixed(2) + "x" },
    { id: "mwf", sec: "dust", l: "Milky Way focus", min: 0, max: 100, s: 1, d: 40, f: v => v + "%", ctx: 1 },
    { id: "nebb", sec: "dust", l: "Nebula boost", min: 0, max: 100, s: 1, d: 40, f: v => v + "%", ctx: 1 },
    { id: "cld", sec: "dust", l: "Cloud suppression", min: 0, max: 100, s: 1, d: 40, f: v => v + "%", ctx: 1 },
    { id: "scale", sec: "dust", l: "Dust scale", min: 4, max: 40, s: .5, d: 14, f: v => v + " px" },
    { id: "warm", sec: "dust", l: "Dust warmth", min: -100, max: 100, s: 1, d: 0, c: 1, g: "warm" },
    { id: "detail", sec: "dust", l: "Fine detail", min: 0, max: 3, s: .05, d: 1.3, f: v => v.toFixed(2) + "x" },
    { id: "nr", sec: "dust", l: "Noise reduction", min: .5, max: 6, s: .1, d: 3, f: v => v.toFixed(1) },
    { id: "stars", sec: "stars", l: "Star brightness", min: 0, max: 3, s: .05, d: 1.5, f: v => v.toFixed(2) + "x" },
    { id: "ssize", sec: "stars", l: "Star size", min: 2, max: 16, s: .5, d: 5.5, f: v => v + " px" },
    { id: "floor", sec: "stars", l: "Star floor", min: 0, max: 4, s: .05, d: .6, f: v => v.toFixed(2) + " sd" },
    { id: "scol", sec: "stars", l: "Star color", min: 0, max: 2.5, s: .05, d: 1, f: v => v.toFixed(2) + "x" },
    { id: "sat", sec: "color", l: "Saturation", min: 0, max: 2.5, s: .01, d: 1.35, g: "sat", f: v => v.toFixed(2) + "x" },
    { id: "vib", sec: "color", l: "Vibrance", min: -100, max: 100, s: 1, d: 0, c: 1 },
    { id: "scnr", sec: "color", l: "Green removal", min: 0, max: 100, s: 1, d: 100, f: v => v + "%" },
    { id: "bright", sec: "tone", l: "Brightness", min: -100, max: 100, s: 1, d: 0, c: 1 },
    { id: "con", sec: "tone", l: "Contrast", min: -100, max: 100, s: 1, d: 0, c: 1 },
    { id: "black", sec: "tone", l: "Blacks", min: -100, max: 100, s: 1, d: 0, c: 1 },
    { id: "hi", sec: "tone", l: "Highlights", min: -100, max: 100, s: 1, d: 0, c: 1 },
    { id: "fgp", sec: "mask", l: "Protect foreground", min: 0, max: 100, s: 1, d: 100, f: v => v + "%" },
    { id: "fgs", sec: "mask", l: "Mask sensitivity", min: 0, max: 100, s: 1, d: 50 }
  ];
  const DEF = Object.fromEntries(P.map(p => [p.id, p.d]));
  const LOOKS = [
    { n: "Dust pop", p: {} },
    { n: "Natural", p: { dust: 2.2, detail: 1.1, stars: 1.25, sky: 11, tone: 20, sat: 1.15, scale: 16, mwf: 25, nebb: 25 } },
    { n: "Deep black", p: { dust: 3.8, detail: 1.4, stars: 1.7, sky: 4, tone: 30, con: 25, black: 10, sat: 1.4, mwf: 60 } },
    { n: "Warm core", p: { dust: 3.6, warm: 60, tone: -10, sky: 9, sat: 1.5, vib: 20, nebb: 60 } },
    { n: "Blue hour", p: { dust: 2.8, warm: -30, tone: 100, sky: 13, sat: 1.2, scol: 1.4 } },
    { n: "Soft glow", p: { dust: 2, detail: .8, nr: 4.5, stars: 1.15, scale: 22, sky: 12, hi: -30, sat: 1.2 } },
    { n: "Star field", p: { dust: 1.8, stars: 2.3, ssize: 4, floor: 1.2, scol: 1.6, sky: 6, sat: 1.25, mwf: 10 } },
    { n: "Nebula hunt", p: { dust: 3.4, nebb: 100, mwf: 50, sat: 1.55, vib: 25, sky: 6, con: 12 } },
    { n: "Mono", p: { sat: 0, vib: 0, dust: 3.4, con: 20, sky: 8, tone: 0 } }
  ];
  // What belongs to the photo rather than the look: a preset leaves these alone.
  const KEEP = ["ev", "temp", "tint", "trim", "fgp", "fgs"];
  const SECTIONS = [
    { id: "presets", l: "Presets", icon: "presets", info: "presets" },
    { id: "light", l: "Light", icon: "light", info: "light" },
    { id: "sky", l: "Sky", icon: "sky", info: "sky" },
    { id: "dust", l: "Dust", icon: "dust", info: "dust" },
    { id: "stars", l: "Stars", icon: "stars", info: "stars" },
    { id: "color", l: "Color", icon: "color", info: "color" },
    { id: "tone", l: "Tone", icon: "tone", info: "tone" },
    { id: "mask", l: "Masking", icon: "mask", info: "mask" },
    { id: "map", l: "Sky map", icon: "map", info: "skymap" }
  ];
  const SEC_IDS = SECTIONS.map(s => s.id);

  /* ---------- state ---------- */
  const cv = $("cv"), cx = cv.getContext("2d"), ovc = $("ov"), stageEl = $("stage"), frame = $("frame");
  let prm = { ...DEF, trim: 5 }, hist = [], hi = -1, eng = null, thumb = null, bmp = null, name = "", tab = "presets", look = "Dust pop";
  let pending = false, before = false, last = null, sky = null, solving = false, solveTok = 0, userPhoto = false;
  let ov = { show: true, lines: true, names: true, neb: true, masks: false, fg: false };
  let open = { presets: true, light: true };
  const OLD_TABS = { Looks: "presets", Light: "light", Sky: "sky", Dust: "dust", Stars: "stars", Color: "color", Tone: "tone" };
  try {
    const s = JSON.parse(localStorage.getItem("dustlight") || "null");
    if (s && s.prm) {
      // Before v3, Protect foreground only worked with a sky map and was off by
      // default; a saved 0 from then would hide the new mask from everybody.
      if (!s.v) delete s.prm.fgp;
      prm = { ...DEF, ...s.prm };
      look = s.look || "";
      tab = OLD_TABS[s.tab] || (SEC_IDS.includes(s.tab) ? s.tab : tab);
      if (s.ov) ov = { ...ov, ...s.ov };
      if (s.open) open = s.open;
    }
  } catch (e) {}
  const save = () => { try { localStorage.setItem("dustlight", JSON.stringify({ v: 3, prm, look, tab, ov, open })); } catch (e) {} };
  const solved = () => !!(sky && sky.ok);
  const esc = t => String(t).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");

  /* ---------- history ---------- */
  let thumbKeep = "";
  function commit() {
    hist = hist.slice(0, hi + 1); hist.push(JSON.stringify({ prm, look }));
    if (hist.length > 80) hist.shift();
    hi = hist.length - 1; btns(); save();
    const k = KEEP.map(q => prm[q]).join();
    if (k !== thumbKeep) { thumbKeep = k; drawThumbs(); }
  }
  function btns() { $("undo").disabled = hi <= 0; $("redo").disabled = hi >= hist.length - 1; }
  function restore(s) {
    const o = JSON.parse(s), tr = prm.trim;
    prm = { ...DEF, ...o.prm }; look = o.look; sync(); render(); save();
    if (prm.trim !== tr) resolve();
  }
  function undo() { if (hi > 0) { hi--; restore(hist[hi]); btns(); } }
  function redo() { if (hi < hist.length - 1) { hi++; restore(hist[hi]); btns(); } }
  $("undo").onclick = undo;
  $("redo").onclick = redo;

  /* ---------- drawing ---------- */
  function render() {
    if (pending || !eng) return;
    pending = true; $("busy").classList.add("show");
    requestAnimationFrame(() => setTimeout(() => {
      pending = false;
      last = eng.run(prm);
      if (cv.width !== last.width || cv.height !== last.height) { cv.width = last.width; cv.height = last.height; layout(); }
      if (before) cx.putImageData(eng.src, 0, 0, 0, 0, last.width, last.height); else cx.putImageData(last, 0, 0);
      drawHist(last); drawOverlayScreen(); maskStatus();
      $("busy").classList.toggle("show", solving);
    }, 0));
  }

  // Three channels added together, so where they agree the histogram goes grey.
  function drawHist(im) {
    const c = $("hist"), r = c.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    const W = Math.max(50, Math.round(r.width * dpr)), H = Math.max(20, Math.round(r.height * dpr));
    c.width = W; c.height = H;
    const g = c.getContext("2d"), b = new Float32Array(3 * 256), d = im.data, st = Math.max(4, Math.floor(d.length / 4 / 60000) * 4);
    for (let i = 0; i < d.length; i += st) for (let k = 0; k < 3; k++) b[k * 256 + d[i + k]]++;
    let m = 0; for (let i = 0; i < 3 * 256; i++) if (i % 256 > 1 && i % 256 < 254) m = Math.max(m, b[i]);
    g.clearRect(0, 0, W, H);
    g.globalCompositeOperation = "lighter";
    ["#d23b3b", "#3bb35a", "#3b6fd2"].forEach((col, k) => {
      g.fillStyle = col; g.globalAlpha = .85; g.beginPath(); g.moveTo(0, H);
      for (let i = 0; i < 256; i++) g.lineTo(i / 255 * W, H - Math.min(1, Math.sqrt(b[k * 256 + i] / m)) * (H - 2));
      g.lineTo(W, H); g.fill();
    });
    g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
    g.strokeStyle = "rgba(255,255,255,.07)"; g.lineWidth = 1;
    for (let q = 1; q < 4; q++) { const x = Math.round(q * W / 4) + .5; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  }

  // The canvas and its overlay share one box fitted into the stage.
  function layout() {
    const W = cv.width, H = cv.height, cs = getComputedStyle(stageEl);
    const aw = stageEl.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const ah = stageEl.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    let fw, fh;
    if (stageEl.classList.contains("zoom")) { fw = W; fh = H; }
    else { const s = Math.min(aw / W, ah / H); fw = Math.max(10, W * s); fh = Math.max(10, H * s); }
    frame.style.width = fw + "px"; frame.style.height = fh + "px";
    drawOverlayScreen();
  }
  new ResizeObserver(() => { layout(); if (last) drawHist(last); }).observe(stageEl);

  function drawOverlayScreen() {
    const dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(frame.clientWidth * dpr), H = Math.round(frame.clientHeight * dpr);
    if (ovc.width !== W || ovc.height !== H) { ovc.width = W; ovc.height = H; }
    const g = ovc.getContext("2d"); g.clearRect(0, 0, W, H);
    if (!eng || before) return;
    if (ov.fg && eng.fg) drawFgMask(g, W, eng.w, eng.h);
    if (solved() && ov.show) DL.sky.draw(g, W, H, eng.w, eng.h, dpr, ov, sky);
  }
  // Red over what is protected, the way masks are usually shown.
  function drawFgMask(g, W, ew, eh) {
    const F = eng.fg, c = document.createElement("canvas"); c.width = F.w; c.height = F.h;
    const cg = c.getContext("2d"), id = cg.createImageData(F.w, F.h), a = prm.fgp / 100;
    for (let i = 0; i < F.w * F.h; i++) { id.data[i * 4] = 230; id.data[i * 4 + 1] = 50; id.data[i * 4 + 2] = 60; id.data[i * 4 + 3] = F.a[i] * (.25 + .3 * a) * 255; }
    cg.putImageData(id, 0, 0);
    // Stretched over the whole frame, which is how the engine samples it.
    const k = W / ew; g.imageSmoothingEnabled = true; g.drawImage(c, 0, 0, ew * k, eh * k);
  }

  /* ---------- before / after, zoom, overlay ---------- */
  function showBefore(on) {
    before = on; $("badge").classList.toggle("show", on); $("cmp").classList.toggle("on", on);
    if (!eng || !last) return;
    if (on) cx.putImageData(eng.src, 0, 0, 0, 0, last.width, last.height); else cx.putImageData(last, 0, 0);
    drawOverlayScreen();
  }
  const cmp = $("cmp");
  cmp.addEventListener("pointerdown", e => { e.preventDefault(); cmp.setPointerCapture(e.pointerId); showBefore(true); });
  ["pointerup", "pointercancel"].forEach(ev => cmp.addEventListener(ev, () => showBefore(false)));
  cmp.addEventListener("keydown", e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); showBefore(true); } });
  cmp.addEventListener("keyup", () => showBefore(false));
  let holdT;
  frame.addEventListener("pointerdown", () => { if (stageEl.classList.contains("zoom")) return; holdT = setTimeout(() => showBefore(true), 280); });
  ["pointerup", "pointercancel", "pointerleave"].forEach(ev => frame.addEventListener(ev, () => { clearTimeout(holdT); if (before) showBefore(false); }));
  frame.addEventListener("contextmenu", e => e.preventDefault());
  function toggleZoom() { const z = stageEl.classList.toggle("zoom"); $("zl").textContent = z ? "100%" : "Fit"; layout(); }
  $("zoom").onclick = toggleZoom;
  function toggleMask() { ov.fg = !ov.fg; save(); maskStatus(); drawOverlayScreen(); }
  $("mask-pill").onclick = toggleMask;
  $("chip").onclick = () => {
    if (solved()) { ov.show = !ov.show; save(); drawOverlayScreen(); chip(); bindSky(); }
    else if (!solving) resolve();
  };
  function chip() {
    const c = $("chip"), t = $("chipt");
    c.classList.toggle("ok", solved()); c.classList.toggle("run", solving); c.classList.toggle("on", solved() && ov.show);
    t.textContent = solving ? "Finding stars..." : solved() ? (sky.cons.slice(0, 2).join(" · ") || "Sky map") : sky ? "Sky map: not found" : "Sky map";
    $("meta-sky").textContent = solved() ? sky.n + " stars · " + sky.fov[0].toFixed(0) + "° x " + sky.fov[1].toFixed(0) + "°" : "";
  }

  /* ---------- the panel ---------- */
  const IC = DL.icons.icon;
  function rowHTML(p) {
    return '<div class="row" data-p="' + p.id + '"><label class="rh" for="s-' + p.id + '"><span>' + p.l + (p.ctx ? '<span class="tag">SKY</span>' : "") +
      '</span><output id="o-' + p.id + '"></output></label><input type="range" id="s-' + p.id + '"' + (p.g ? ' class="g-' + p.g + '"' : "") +
      ' min="' + p.min + '" max="' + p.max + '" step="' + p.s + '"></div>';
  }
  function body(id) {
    if (id === "presets") return '<div class="grid">' + LOOKS.map(l => '<button class="look" data-n="' + l.n + '"><canvas width="90" height="120"></canvas>' + l.n + "</button>").join("") + "</div>";
    if (id === "map") return '<div class="sky" id="skycard"></div>';
    let h = "";
    if (id === "mask") h += '<div class="mask-row"><span class="sw" aria-hidden="true"></span><div><b>Foreground</b><small id="mask-status">Looking for the ground</small></div>' +
      '<button class="icon-btn" id="mask-show" aria-label="Show the mask" title="Show the mask (M)">' + IC("eye") + "</button></div>";
    return h + P.filter(p => p.sec === id).map(rowHTML).join("");
  }
  $("secs").innerHTML = SECTIONS.map(s =>
    '<section class="sec" data-sec="' + s.id + '"><div class="sec-h"><button class="sec-t" data-toggle="' + s.id + '" aria-expanded="false"><span class="chev">' + IC("chevron") + "</span>" + s.l + "</button>" +
    (s.id !== "presets" && s.id !== "map" ? '<button class="sec-reset" data-reset="' + s.id + '">Reset</button>' : "") +
    '<button class="info-dot" data-info="' + s.info + '" aria-label="About ' + s.l + '">' + IC("info") + "</button></div>" +
    '<div class="sec-b">' + body(s.id) + "</div></section>").join("");
  $("strip").innerHTML = SECTIONS.map(s => '<button role="tab" data-tab="' + s.id + '" aria-selected="false">' + IC(s.icon) + s.l + "</button>")
    .join("").replace("</button>", "</button><button data-act=\"auto\">" + IC("auto") + "Auto</button>");

  function drawSections() {
    document.querySelectorAll(".sec").forEach(el => {
      const id = el.dataset.sec;
      el.classList.toggle("open", !!open[id]); el.classList.toggle("cur", id === tab);
      el.querySelector(".sec-t").setAttribute("aria-expanded", String(!!open[id]));
    });
    document.querySelectorAll("#strip [data-tab]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
  }
  $("secs").addEventListener("click", e => {
    const t = e.target.closest("[data-toggle]");
    if (t) {
      // On a phone the header is a title, not a switch.
      if (matchMedia("(max-width: 899px)").matches) return;
      const id = t.dataset.toggle; open[id] = !open[id]; save(); drawSections();
      if (id === "presets" && open[id]) drawThumbs();
      return;
    }
    const r = e.target.closest("[data-reset]");
    if (r) {
      const id = r.dataset.reset, tr = prm.trim;
      P.filter(p => p.sec === id).forEach(p => { prm[p.id] = p.d; });
      look = ""; sync(); render(); commit();
      toast(SECTIONS.find(s => s.id === id).l + " reset");
      if (prm.trim !== tr) resolve();
      return;
    }
    const lk = e.target.closest(".look");
    if (lk) {
      const L = LOOKS.find(l => l.n === lk.dataset.n), keep = Object.fromEntries(KEEP.map(k => [k, prm[k]]));
      prm = { ...DEF, ...L.p, ...keep }; look = L.n; sync(); render(); commit();
      return;
    }
    if (e.target.closest("#mask-show")) toggleMask();
  });
  $("strip").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.act === "auto") { auto(); return; }
    tab = b.dataset.tab; save(); drawSections();
    b.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (tab === "presets") drawThumbs();
  });

  function fmt(p, v) { return p.f ? p.f(v) : (p.c && v > 0 ? "+" : "") + (+v.toFixed(2)); }
  function paint(inp, p) {
    if (p.g) return;
    const v = +inp.value, pc = (v - p.min) / (p.max - p.min) * 100, z = p.c ? (0 - p.min) / (p.max - p.min) * 100 : 0;
    inp.classList.toggle("neg", !!p.c && pc < z);
    inp.style.setProperty("--a", z + "%"); inp.style.setProperty("--p", pc + "%");
  }
  function outText(p) { return p.ctx && !solved() ? "needs sky map" : fmt(p, prm[p.id]); }
  function sync() {
    for (const p of P) {
      const i = $("s-" + p.id); i.value = prm[p.id]; paint(i, p);
      const row = i.closest(".row");
      row.classList.toggle("mod", prm[p.id] !== p.d); row.classList.toggle("off", !!p.ctx && !solved());
      $("o-" + p.id).textContent = outText(p);
    }
    document.querySelectorAll(".look").forEach(c => c.classList.toggle("on", c.dataset.n === look));
    maskStatus();
  }
  function maskStatus() {
    const s = $("mask-status"), F = eng && eng.fg;
    $("mask-show").classList.toggle("on", ov.fg);
    $("mask-pill").classList.toggle("on", ov.fg);
    $("mask-pill").setAttribute("aria-pressed", String(ov.fg));
    if (!F) { s.textContent = "Open a photo to find the ground"; return; }
    s.textContent = F.frac < .01 ? "No ground found" : "Found, " + Math.round(F.frac * 100) + "% of the frame" + (F.from === "both" ? " (with the sky map)" : "") + (prm.fgp ? "" : ", not protected");
  }
  function bindSlider(p) {
    const i = $("s-" + p.id), row = i.closest(".row");
    let lt = 0, lx = 0;
    i.oninput = () => { prm[p.id] = +i.value; paint(i, p); $("o-" + p.id).textContent = outText(p); row.classList.toggle("mod", prm[p.id] !== p.d); render(); };
    i.onchange = () => { commit(); if (p.id === "trim") resolve(); };
    const reset = () => { prm[p.id] = p.d; sync(); render(); commit(); toast(p.l + " reset"); if (p.id === "trim") resolve(); };
    row.addEventListener("pointerdown", e => {
      const t = performance.now();
      if (t - lt < 330 && Math.abs(e.clientX - lx) < 40) { lt = 0; setTimeout(reset, 0); } else { lt = t; lx = e.clientX; }
    });
    row.addEventListener("dblclick", e => e.preventDefault());
  }
  P.forEach(bindSlider);

  function skyCard() {
    if (solving) return "<b>Matching stars</b><p>Comparing your stars with the catalogue.</p>";
    if (!sky) return "<b>No sky map yet</b><p>" + (eng ? "Loading the star catalogue." : "Open a photo to begin.") + "</p>";
    if (!sky.ok) return '<b>Sky map not found</b><p>Too few clear stars matched. Everything else works as usual.</p><div class="bar"><button class="btn" data-sk="re">Try again</button></div>';
    const o = ["lines", "names", "neb", "masks"], lb = { lines: "Lines", names: "Names", neb: "Nebulae", masks: "Sky masks" };
    return "<b>" + esc(sky.cons.slice(0, 3).join(", ") || "Sky map") + "</b><p>" + sky.n + " stars matched · field " + sky.fov[0].toFixed(0) + "° x " + sky.fov[1].toFixed(0) + "°" +
      (sky.cloudy > .08 ? " · cloud or haze" : "") + "</p>" +
      '<div class="bar"><button class="btn' + (ov.show ? " on" : "") + '" data-sk="show">' + (ov.show ? "Overlay on" : "Overlay off") + "</button>" +
      o.map(k => '<button class="btn' + (ov[k] ? " on" : "") + '" data-o="' + k + '">' + lb[k] + "</button>").join("") + "</div>" +
      (ov.masks ? "<p>Pink Milky Way, orange nebulae, blue cloud, dark ground.</p>" : "");
  }
  function bindSky() { $("skycard").innerHTML = skyCard(); }
  $("skycard").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.sk === "re") { resolve(); return; }
    if (b.dataset.sk === "show") ov.show = !ov.show;
    else if (b.dataset.o) { const k = b.dataset.o; ov[k] = !ov[k]; if (ov[k]) ov.show = true; }
    save(); bindSky(); chip(); drawOverlayScreen();
  });

  let thumbJob = 0;
  function drawThumbs() {
    if (!thumb) return;
    const job = ++thumbJob, chips = [...document.querySelectorAll(".look")];
    let k = 0;
    const step = () => {
      if (job !== thumbJob || k >= chips.length) return;
      const c = chips[k], L = LOOKS.find(l => l.n === c.dataset.n), pp = { ...DEF, ...L.p, ...Object.fromEntries(KEEP.map(q => [q, prm[q]])) };
      const im = thumb.run(pp), cc = c.querySelector("canvas");
      cc.width = im.width; cc.height = im.height; cc.getContext("2d").putImageData(im, 0, 0);
      k++; setTimeout(step, 0);
    };
    step();
  }

  /* ---------- Auto ---------- */
  // Photometric colour calibration: measured star colours against catalogue B-V colours.
  function pcc() {
    if (!solved()) return null;
    const { w, h, im, st } = eng, L = Math.max(w, h), A = [], B = [], CAT = DL.sky.cat();
    for (const m of sky.matches) {
      const s = CAT.stars[m.ci]; if (s[2] < 1.8 || s[2] > 5.2) continue;
      const x = Math.round(m.u * L + w / 2), y = Math.round(m.v * L + h / 2);
      if (x < 3 || y < 3 || x >= w - 3 || y >= h - 3) continue;
      const c = [0, 0, 0];
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const i = (y + dy) * w + x + dx; for (let k = 0; k < 3; k++) c[k] += Math.max(im[k][i] - st[k][i], 0); }
      if (c[1] < .05) continue;
      const e = DL.sky.bvRGB(s[3]).map((v, k) => v / DL.sky.SUN[k]);
      A.push(Math.log2((e[0] / e[1]) / (c[0] / c[1]))); B.push(Math.log2((e[2] / e[1]) / (c[2] / c[1])));
    }
    if (A.length < 8) return null;
    return { A: med(A), B: med(B), n: A.length };
  }
  function auto() {
    if (!eng) return;
    const p = { ...prm, ev: 0, temp: 0, tint: 0, grad: 100 };
    eng.run(p);
    let s = eng.stats(), how = "colour balanced from stars";
    const c = pcc();
    if (c) { p.temp = Math.round(cl(60 * (c.A - c.B) / .8, -60, 60)); p.tint = Math.round(cl(60 * (c.A + c.B) / .6, -40, 40)); how = "colour calibrated on " + c.n + " catalogue stars"; }
    else if (s.m) { const [r, g, b] = s.m; p.temp = Math.round(cl(Math.log2(b / r) / .8 * 100, -100, 100)); p.tint = Math.round(cl(Math.log2(g / ((r + b) / 2)) / .3 * 100, -100, 100)); }
    if (solved()) { p.mwp = 100; p.mwf = 55; p.nebb = 50; p.cld = sky.cloudy > .08 ? 70 : 35; }
    if (eng.fg && eng.fg.frac > .03) p.fgp = 100;
    eng.run(p); s = eng.stats();
    p.dust = +cl(.042 / Math.max(s.dsd, 1e-4), 1, 7).toFixed(2);
    p.stars = +cl(.47 / Math.max(s.p, .01), .8, 2.5).toFixed(2);
    if (p.fit < 2) p.fit = 2;
    prm = p; look = ""; sync(); render(); commit(); toast("Auto: " + how);
  }
  function resetAll() {
    const tr = prm.trim;
    prm = { ...DEF, trim: tr }; look = "Dust pop"; sync(); render(); commit(); toast("Reset to defaults");
  }
  $("auto").onclick = auto;
  $("reset").onclick = resetAll;

  /* ---------- the sky map ---------- */
  async function resolve() {
    if (!eng || !DL.sky.ready()) return;
    const tok = ++solveTok, e = eng;
    solving = true; sky = null; e.sky = null; if (thumb) thumb.sky = null;
    chip(); bindSky(); sync(); $("busy").classList.add("show");
    await new Promise(r => setTimeout(r, 30));
    let res = null;
    try {
      e.run(prm);
      const dets = e.detect(prm.trim), sol = await DL.sky.solve(dets, e.w, e.h, prm.trim / 100, () => tok === solveTok);
      if (tok !== solveTok) return;
      res = sol ? DL.sky.build(sol, e.w, e.h, prm.trim / 100) : { ok: false };
    } catch (err) { console.error(err); res = { ok: false }; }
    if (tok !== solveTok) return;
    solving = false; sky = res; e.sky = sky; if (thumb) thumb.sky = sky;
    e.keys = []; if (thumb) thumb.keys = [];
    chip(); sync(); bindSky(); render(); drawThumbs();
    toast(sky.ok ? "Sky map: " + (sky.cons.slice(0, 3).join(", ") || "solved") : "Sky map not found; SKY sliders are off");
  }

  /* ---------- opening ---------- */
  async function decode(file) {
    const buf = new Uint8Array(await file.arrayBuffer());
    const tag = String.fromCharCode(...buf.subarray(0, 8));
    // A RAF says where its full-size JPEG preview is, at fixed offsets.
    if (tag === "FUJIFILM") { const dv = new DataView(buf.buffer), o = dv.getUint32(84), l = dv.getUint32(88); try { return await createImageBitmap(new Blob([buf.subarray(o, o + l)], { type: "image/jpeg" })); } catch (e) {} }
    try { return await createImageBitmap(file); } catch (e) {}
    // Other RAW files: the largest embedded JPEG is the preview.
    const soi = []; for (let i = 0; i < buf.length - 3 && soi.length < 40; i++) if (buf[i] === 255 && buf[i + 1] === 216 && buf[i + 2] === 255) soi.push(i);
    let best = null;
    for (const o of soi) { try { const b = await createImageBitmap(new Blob([buf.subarray(o)], { type: "image/jpeg" })); if (!best || b.width * b.height > best.width * best.height) best = b; } catch (e) {} }
    if (best && best.width >= 600) return best;
    throw new Error("unsupported");
  }
  async function useBitmap(b, n, mine) {
    bmp = b; name = n; userPhoto = !!mine; solveTok++; solving = false; sky = null;
    try { eng = Eng.fromBitmap(b, matchMedia("(min-width: 900px)").matches ? 1600 : 1300); thumb = Eng.fromBitmap(b, 160); }
    catch (e) { toast("Could not open this photo"); return; }
    $("fname").textContent = n;
    $("meta-size").textContent = b.width + " x " + b.height + " px";
    chip(); bindSky(); render(); drawThumbs();
    await catReady; setTimeout(resolve, 50);
  }
  async function loadSample(url, n) {
    $("busy").classList.add("show");
    try { const r = await fetch(url), b = await createImageBitmap(await r.blob()); await useBitmap(b, n, false); toast("Opened " + n); }
    catch (e) { toast("The sample could not load"); }
  }
  $("open").onclick = () => openSheet("open-sheet");
  $("pick").onclick = () => { closeSheet(); $("file").click(); };
  $("smp-raf").onclick = () => { closeSheet(); loadSample("assets/sample-raf.jpg", "DSCF6675"); };
  $("smp-jpg").onclick = () => { closeSheet(); loadSample("assets/sample-jpeg.jpg", "DSCF6675-jpeg"); };
  $("file").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    $("busy").classList.add("show");
    try {
      const b = await decode(f);
      await useBitmap(b, f.name.replace(/\.[^.]+$/, ""), true);
      toast(/\.(raf|dng|cr2|cr3|nef|arw|orf|rw2)$/i.test(f.name) ? "Opened the camera preview inside the RAW file" : "Opened " + f.name);
    } catch (err) { $("busy").classList.remove("show"); toast("This file type is not supported here"); }
    e.target.value = "";
  };
  stageEl.addEventListener("dragover", e => e.preventDefault());
  stageEl.addEventListener("drop", async e => {
    e.preventDefault();
    const f = e.dataTransfer.files[0];
    if (f) { try { await useBitmap(await decode(f), f.name.replace(/\.[^.]+$/, ""), true); } catch (err) { toast("This file type is not supported here"); } }
  });

  /* ---------- sheets ---------- */
  let sheetOpen = null;
  function openSheet(id) { closeSheet(); sheetOpen = $(id); sheetOpen.hidden = false; $("scrim").hidden = false; }
  function closeSheet() { if (sheetOpen) sheetOpen.hidden = true; sheetOpen = null; $("scrim").hidden = true; }
  $("scrim").onclick = closeSheet;
  document.querySelectorAll("[data-close]").forEach(b => { b.onclick = closeSheet; });
  $("more").onclick = () => { $("update-status").textContent = ""; openSheet("more-sheet"); };
  $("more-reset").onclick = () => { closeSheet(); resetAll(); };
  $("more-install").onclick = () => { closeSheet(); DL.pwa.install(); };

  /* ---------- export ---------- */
  const xb = $("export-body");
  $("export").onclick = () => {
    if (!bmp) return;
    const L = Math.max(bmp.width, bmp.height), big = (navigator.deviceMemory || 4) >= 8 && !matchMedia("(pointer: coarse)").matches;
    const opts = [[1600, "Share size"], [2400, "Large"], [big ? Math.min(L, 6000) : Math.min(L, 3200), big ? "Full size" : "Most this device can do"]]
      .filter((o, i) => o[0] <= L || i === 0).map(o => [Math.min(o[0], L), o[1]]);
    xb.innerHTML = "<p>Rendered again at full quality for the size you pick.</p>" +
      (solved() ? '<label class="chk"><input type="checkbox" data-x="labels">Include sky map labels</label>' : "") +
      '<div class="sizes">' + opts.map(o => '<button class="btn" data-s="' + o[0] + '">' + o[1] + "<small>" + o[0] + " px long side</small></button>").join("") + "</div>";
    openSheet("export-sheet");
  };
  xb.addEventListener("click", e => {
    const b = e.target.closest("[data-s]");
    if (b) { const lab = xb.querySelector('[data-x="labels"]'); doExport(+b.dataset.s, !!(lab && lab.checked)); }
    if (e.target.closest('[data-x="close"]')) closeSheet();
  });
  async function doExport(size, labels) {
    xb.innerHTML = "<p>Rendering at " + size + " px. Large sizes take a few seconds.</p>";
    await new Promise(r => setTimeout(r, 60));
    let blob;
    try {
      const e = Eng.fromBitmap(bmp, size); e.sky = sky;
      const im = e.run(prm), c = document.createElement("canvas"); c.width = im.width; c.height = im.height;
      const g = c.getContext("2d"); g.putImageData(im, 0, 0);
      if (labels && solved()) DL.sky.draw(g, c.width, c.height, e.w, e.h, Math.max(1, c.width / 900), { lines: ov.lines, names: ov.names, neb: ov.neb, masks: false }, sky);
      blob = await new Promise(r => c.toBlob(r, "image/jpeg", .95));
    } catch (err) {
      xb.innerHTML = '<p>Too large for this device. Try a smaller size.</p><div class="bar"><button class="btn" data-x="close">Close</button></div>';
      return;
    }
    const fn = name + " dustlight.jpg", url = URL.createObjectURL(blob);
    xb.innerHTML = "<p>" + (blob.size / 1048576).toFixed(1) + " MB JPEG. Save it, or long-press the image.</p>" +
      '<div class="bar"><a class="btn primary" data-x="save" href="' + url + '" download="' + esc(fn) + '">' + IC("export") + "Save</a>" +
      '<button class="btn" data-x="close">Done</button></div><img src="' + url + '" alt="The edited photo">';
  }

  /* ---------- keys ---------- */
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") { closeSheet(); return; }
    if (sheetOpen || e.altKey) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod && k === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (mod && k === "y") { e.preventDefault(); redo(); return; }
    if (mod) return;
    if (e.key === "\\") { e.preventDefault(); showBefore(!before); }
    else if (k === "z") toggleZoom();
    else if (k === "m") toggleMask();
  });

  /* ---------- install, updates ---------- */
  DL.pwa.init();
  DL.pwa.onChange(s => {
    const row = $("more-install");
    row.hidden = s === "none";
    row.disabled = s === "installed";
    $("more-install-t").textContent = s === "installed" ? "Installed" : "Install on this device";
    $("more-install-s").textContent = s === "ios" ? "Add to Home Screen from Safari's Share menu" : s === "installed" ? "You are using the installed app" : "Opens from the home screen and works offline";
  });
  // An opened photo is only in memory; the edits are saved either way.
  window.DL_CONFIRM_RELOAD = () => !userPhoto || window.confirm("Reloading closes the photo you have open. Your edits are kept. Reload now?");
  $("version-num").textContent = "v" + DL.update.version();
  $("btn-check-update").onclick = () => {
    const st = $("update-status"); st.textContent = "Checking...";
    DL.update.check().then(r => {
      st.textContent = { ready: "A new version is ready", downloading: "Downloading a new version", current: "Up to date", offline: "Offline", unsupported: "Not available here" }[r] || "";
    });
  };
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").then(reg => DL.update.init(reg), () => DL.update.init(null));
  } else DL.update.init(null);

  /* ---------- start ---------- */
  const catReady = DL.sky.load().catch(e => { console.error(e); toast("The star catalogue could not load"); });
  drawSections(); sync(); chip(); bindSky(); commit();
  loadSample("assets/sample-raf.jpg", "DSCF6675");
})();
