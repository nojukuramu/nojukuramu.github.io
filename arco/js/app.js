/* ARCO — app.js
 * Wiring: toolbar, Setup, the practice trainer, updates, and the frame loop.
 */
window.ARCO = window.ARCO || {};
(function (A) {
  "use strict";

  var T = A.theory;
  var S = null;
  var $ = function (id) { return document.getElementById(id); };

  /* ------------------------------------------------------------------ songs */
  /* Stored as scale degrees, never as notes. That is the entire point: the same
   * sequence is playable in all twelve keys without changing one finger motion.
   *   '  = up an octave      ,  = down an octave      b / # = accidental
   */
  var SONGS = [
    { name: "Twinkle, Twinkle",  mode: "major", seq: "1 1 5 5 6 6 5  4 4 3 3 2 2 1" },
    { name: "Ode to Joy",        mode: "major", seq: "3 3 4 5 5 4 3 2 1 1 2 3 3 2 2" },
    { name: "Happy Birthday",    mode: "major", seq: "5 5 6 5 1' 7  5 5 6 5 2' 1'" },
    { name: "Amazing Grace",     mode: "major", seq: "5, 1 3 1 3 2 1 6, 5," },
    { name: "Scarborough Fair",  mode: "dorian", seq: "1 1 5 5 6 5 4 3 1" },
    { name: "I–V–vi–IV loop",    mode: "major", seq: "1, 5, 6, 4," }
  ];

  function parseSeq(str, mode) {
    var scale = T.scaleOf(mode);
    return str.trim().split(/\s+/).map(function (tok) {
      var ring = 1, acc = 0, i = 0;
      while (i < tok.length && (tok[i] === "b" || tok[i] === "#")) {
        acc += tok[i] === "b" ? -1 : 1;
        i++;
      }
      var d = parseInt(tok[i], 10);
      i++;
      for (; i < tok.length; i++) {
        if (tok[i] === "'") ring++;
        else if (tok[i] === ",") ring--;
      }
      var o = scale[(d - 1) % scale.length] + acc;
      while (o < 0) { o += 12; ring--; }
      while (o > 11) { o -= 12; ring++; }
      return { offset: o, ring: Math.max(0, Math.min(2, ring)) };
    });
  }

  var trainer = { on: false, song: null, seq: [], i: 0, last: 0, done: false };

  function trainerTarget() {
    if (!trainer.on || trainer.done) return null;
    return trainer.seq[trainer.i] || null;
  }

  /* A degree and ring as a real pitch on the neck: ring 1 sits around the
   * middle of a guitar, and anything under the lowest open string comes up an
   * octave rather than asking for a note the neck does not have. */
  function targetMidi(t) {
    var m = 36 + S.key + t.offset + 12 * t.ring;
    var low = A.neck.tuning()[0];
    while (m < low) m += 12;
    return m;
  }

  function startSong(idx) {
    var s = SONGS[idx];
    trainer.song = s;
    trainer.seq = parseSeq(s.seq, s.mode);
    trainer.i = 0;
    trainer.done = false;
    trainer.on = true;
    /* Only notes played from now on count toward the first target. */
    trainer.last = performance.now();
    S.mode = s.mode;
    A.input.rebuildZones();
    $("modeSel").value = s.mode;
    var wasHidden = $("trainer").hidden;
    $("trainer").hidden = false;
    renderTrainer();
    syncHud();
    /* The strip sits over the top of the neck, so the neck steps down out
     * of its way while it is up. */
    if (wasHidden) A.render.resize();
  }

  function stopTrainer() {
    trainer.on = false;
    $("trainer").hidden = true;
    A.render.resize();
  }

  function renderTrainer() {
    var row = $("trainerRow");
    row.innerHTML = "";
    var from = Math.max(0, trainer.i - 1);
    for (var k = from; k < Math.min(trainer.seq.length, from + 12); k++) {
      var n = trainer.seq[k];
      var el = document.createElement("span");
      el.className = "chip" + (k === trainer.i ? " now" : k < trainer.i ? " done" : "");
      el.textContent = T.solfege(n.offset) + (n.ring > 1 ? "▲" : n.ring < 1 ? "▼" : "");
      row.appendChild(el);
    }
    $("trainerName").textContent = trainer.done
      ? trainer.song.name + " — done, in " + T.keyName(S.key)
      : trainer.song.name;
    $("trainerHint").textContent = trainer.done
      ? (S.layout === "neck" ? "Now change the key, and find it again." : "Now change the key. The shapes do not move.")
      : (trainer.i + 1) + " / " + trainer.seq.length;
  }

  function advance(now) {
    trainer.last = now;
    trainer.i++;
    if (trainer.i >= trainer.seq.length) {
      trainer.done = true;
      trainer.i = trainer.seq.length - 1;
    }
    renderTrainer();
  }

  function trainerCheck(now) {
    if (!trainer.on || trainer.done) return;
    var tgt = trainer.seq[trainer.i];
    if (S.layout === "neck") {
      /* Any octave counts: the targets pulse at the right pitch, but a melody
       * found an octave up is still the melody found. A note has to be played
       * after the last one was taken, so repeated notes need repeated picks. */
      var ln = A.neck.lastNote();
      if (ln.t <= trainer.last || ln.midi < 0) return;
      if (((ln.midi - targetMidi(tgt)) % 12 + 12) % 12 !== 0) return;
      advance(ln.t);
      return;
    }
    var live = S.left;
    if (!live || live.offset !== tgt.offset || live.ring !== tgt.ring) return;
    var ring = S.ringVis[0] + S.ringVis[1] + S.ringVis[2] + S.ringVis[3];
    if (ring < 0.14) return;
    if (now - trainer.last < 200) return;
    advance(now);
  }

  /* ------------------------------------------------------------- settings */

  /* Remembered per phone, so the tuning and hand someone set up are there
   * the next time. A convenience, not state anything depends on: storage can
   * be missing or refused, and every read falls back to the default. */
  var SAVED = ["layout", "tuning", "frets", "pos", "lefty", "lowTop", "tap", "shape", "scaleDots",
    "tone", "key", "mode", "sevenths", "lock", "invert", "reach", "octave",
    "bendMax", "shown", "body", "chordPad", "hideUI", "lite"];
  var STORE = "arco.settings.v1";

  function load() {
    var o = null;
    try { o = JSON.parse(localStorage.getItem(STORE) || "null"); } catch (e) { o = null; }
    if (o && typeof o === "object") {
      SAVED.forEach(function (k) {
        if (o[k] !== undefined && typeof o[k] === typeof S[k]) S[k] = o[k];
      });
      /* Before tones there were two instruments; the bow one is a tone now. */
      if (o.tone === undefined && o.instrument === "violin") S.tone = "bow";
    }
    if (!A.neck.TUNINGS[S.tuning]) S.tuning = "standard";
    if (!T.MODES[S.mode]) S.mode = "major";
    if (A.neck.SHAPES.indexOf(S.shape) < 0) S.shape = "note";
    if ([5, 7, 9, 12].indexOf(S.frets) < 0) S.frets = 7;
    if (!A.engine.TONES[S.tone]) S.tone = "acoustic";
    if (A.neck.BENDS.indexOf(S.bendMax) < 0) S.bendMax = 2;
    if (!(S.shown >= 1 && S.shown <= 63) || S.shown !== Math.round(S.shown)) S.shown = 63;
    if (S.body !== "strum") S.body = "pick";
    if (S.layout !== "arc") S.layout = "neck";
    S.instrument = A.engine.TONES[S.tone].bow ? "violin" : "guitar";
  }

  function save() {
    var o = {};
    SAVED.forEach(function (k) { o[k] = S[k]; });
    try { localStorage.setItem(STORE, JSON.stringify(o)); } catch (e) { /* private mode */ }
  }

  /* -------------------------------------------------------------------- hud */

  var BEND_LABEL = { 0: "off", 1: "½", 2: "1", 3: "1½", 4: "2", 6: "3" };

  function syncHud() {
    var body = document.body;
    var tone = A.engine.TONES[S.tone];
    body.dataset.layout = S.layout;
    body.dataset.shape = S.shape;
    body.dataset.inst = S.instrument;
    body.dataset.pad = S.chordPad ? "chords" : "frets";
    body.dataset.hideui = S.hideUI ? "1" : "0";
    body.dataset.lefty = S.lefty ? "1" : "0";
    body.style.setProperty("--accent", tone.accent);

    $("layNeck").classList.toggle("on", S.layout === "neck");
    $("layArc").classList.toggle("on", S.layout === "arc");
    var segs = $("shapeSeg").querySelectorAll("[data-shape]");
    for (var i = 0; i < segs.length; i++) segs[i].classList.toggle("on", segs[i].dataset.shape === S.shape);
    $("btnTap").classList.toggle("on", S.tap);
    $("btnChords").classList.toggle("on", S.chordPad);
    $("toneName").textContent = tone.label;
    var set = A.chords.activeSet();
    $("setName").textContent = set ? set.name : "";

    $("tuneSel").value = S.tuning;
    $("fretSel").value = String(S.frets);
    $("setView").textContent = S.lowTop ? "Low E on top" : "Low E at the bottom";
    $("setHand").textContent = S.lefty ? "Left-handed" : "Right-handed";
    $("setDots").textContent = S.scaleDots ? "Shown" : "Hidden";
    var bs = $("bendSeg").querySelectorAll("[data-bend]");
    for (i = 0; i < bs.length; i++) bs[i].classList.toggle("on", parseInt(bs[i].dataset.bend, 10) === S.bendMax);
    $("bodyPick").classList.toggle("on", S.body === "pick");
    $("bodyStrum").classList.toggle("on", S.body === "strum");
    renderStrings();
    $("setLite").textContent = S.lite ? "On" : "Off";
    $("setLite").classList.toggle("on", S.lite);
    $("setHide").textContent = S.hideUI ? "Hidden" : "Shown";
    $("setTilt").textContent = S.motion ? "On" : "Off";
    $("setTilt").classList.toggle("on", S.motion);
    $("btnCalibrate").disabled = !S.motion;

    $("keyName").textContent = T.keyName(S.key);
    $("modeSel").value = S.mode;
    $("btn7th").classList.toggle("on", S.sevenths);
    $("btnLatch").classList.toggle("on", S.latch);
    $("btnLock").classList.toggle("on", S.lock);
    $("btnLock").textContent = S.lock ? "diatonic" : "chromatic";
    $("octVal").textContent = S.octave;
    $("setInvert").textContent = S.invert ? "Bass nearest" : "Melody nearest";
    var rs = $("reachSel");
    if (rs) rs.value = String(S.reach);
    if (A.sound) A.sound.render();
    A.render.invalidate();
    save();
  }

  /* One chip per string, named by its open note in the current tuning. */
  function renderStrings() {
    var box = $("stringChips");
    var tun = A.neck.tuning();
    if (!box.children.length) {
      for (var s = 5; s >= 0; s--) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "chipbtn";
        b.dataset.string = String(s);
        box.appendChild(b);
      }
    }
    var kids = box.querySelectorAll("[data-string]");
    for (var i = 0; i < kids.length; i++) {
      var st = parseInt(kids[i].dataset.string, 10);
      var on = ((S.shown >> st) & 1) === 1;
      kids[i].textContent = T.noteName(tun[st] % 12, S.key);
      kids[i].classList.toggle("on", on);
      kids[i].setAttribute("aria-pressed", on ? "true" : "false");
      kids[i].setAttribute("aria-label", "String " + (6 - st) + (on ? " shown" : " hidden"));
    }
  }

  /* Anything under a finger is let go before the neck changes shape under
   * it, or a string could be left ringing for a lane that is gone. */
  function regrip() {
    A.neck.reset();
    A.neck.silenceBows();
    A.engine.clear();
  }

  function setKey(k) {
    S.key = ((k % 12) + 12) % 12;
    syncHud();
    if (trainer.on) renderTrainer();
  }

  function setTone(id) {
    if (!A.engine.TONES[id]) return;
    S.tone = id;
    S.instrument = A.engine.TONES[id].bow ? "violin" : "guitar";
    A.input.silenceBows();
    A.neck.silenceBows();
    A.engine.setTone(id);
    A.engine.setPedals(A.sound.board(id));
    syncHud();
    A.render.resize();
  }

  function setLayout(name) {
    if (name === S.layout) return;
    A.input.setLayout(name);
    syncHud();
    A.render.resize();
    if (trainer.on) renderTrainer();
  }

  function setChordPad(on) {
    on = !!on;
    if (on === S.chordPad) return;
    if (!on && A.chordui.recording()) A.chordui.stopRecording();
    if (on && trainer.on) { stopTrainer(); $("btnLearn").classList.remove("on"); }
    S.chordPad = on;
    regrip();
    syncHud();
    A.render.resize();
  }

  function setHideUI(on) {
    S.hideUI = !!on;
    if (S.hideUI) { A.sound.close(); A.chordui.close(); }
    syncHud();
    A.render.resize();
  }

  /* Low latency swaps the canvas for a quicker one, so input is re-attached
   * to the new one; the pedals come off in the worklet. */
  function setLite(on) {
    S.lite = !!on;
    regrip();
    A.engine.setLite(S.lite);
    var cv = A.render.setLowLatency(S.lite);
    A.input.attachCanvas(cv);
    syncHud();
  }

  /* -------------------------------------------------------------- latency */

  /* What the platform reports between the worklet and the speaker. Wireless
   * headphones add a fifth of a second on their own, which no code here can
   * take back, so it is worth saying when it looks like that. */
  function renderLatency() {
    var el = $("latNote");
    var l = A.engine.latency();
    if (!l || !(l.total > 0)) { el.textContent = A.engine.isReady() ? "Not reported by this browser." : "Shown once it is playing."; return; }
    var ms = Math.round(l.total * 1000);
    el.textContent = "About " + ms + " ms to the speaker" + (l.output > 0.08 ? " — Bluetooth?" : "") + ".";
  }

  /* --------------------------------------------------------------- version */

  function renderVersion() {
    var st = A.update.state();
    $("versionNote").textContent = "Version " + st.version + (st.ready ? " — newer ready" : "");
    $("versionCheck").textContent = st.ready ? "Reload to update" : "Check for updates";
  }

  function checkVersion() {
    var b = $("versionCheck");
    if (A.update.isReady()) { A.update.apply(); return; }
    b.textContent = "Checking…";
    b.disabled = true;
    A.update.check().then(function (r) {
      b.disabled = false;
      if (r === "ready") { renderVersion(); return; }
      b.textContent = r === "downloading" ? "Downloading…"
        : r === "offline" ? "Offline — try later"
        : r === "unsupported" ? "Reload the page instead"
        : "Up to date";
      setTimeout(renderVersion, 2600);
    });
  }

  /* ------------------------------------------------------------------ loop */

  var last = 0;
  function frame(ts) {
    var dt = Math.min(0.05, Math.max(0.001, (ts - last) / 1000));
    last = ts;
    A.input.tick(dt);
    A.render.draw();
    trainerCheck(ts);
    requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------- fullscreen / install */

  function syncShell(st) {
    st = st || A.shell.status();

    var fs = $("btnFull");
    fs.hidden = !st.canFullscreen;
    fs.classList.toggle("on", st.fullscreen);
    fs.title = st.fullscreen ? "Leave fullscreen" : "Fullscreen";
    $("rowFull").hidden = !st.canFullscreen;
    $("setFull").textContent = st.fullscreen ? "Leave fullscreen" : "Go fullscreen";

    /* Only offer installing when the browser has actually said it is possible.
     * iPhone never fires that event and has no Fullscreen API either, so it
     * gets the manual Add-to-Home-Screen line instead of a dead button. */
    var canInstall = st.installable && !st.installed;
    var iosHint = st.ios && !st.installed && !st.canFullscreen;
    $("startInstall").hidden = !canInstall;
    $("rowInstall").hidden = !canInstall;
    $("startIosNote").hidden = !iosHint;
  }

  function doInstall() {
    A.shell.install().then(function () { syncShell(); });
  }

  function toggleFull() {
    A.shell.toggleFullscreen().then(function (st) { syncShell(st); });
  }

  /* --------------------------------------------------------------- overlays */

  function checkOrientation() {
    var portrait = window.innerHeight > window.innerWidth;
    $("rotate").hidden = !portrait;
  }

  var wakeLock = null;
  function keepAwake() {
    if (!navigator.wakeLock) return;
    navigator.wakeLock.request("screen").then(function (w) {
      wakeLock = w;
      w.addEventListener("release", function () { wakeLock = null; });
    }).catch(function () { /* not fatal */ });
  }

  function begin() {
    var btn = $("startBtn");
    btn.disabled = true;
    btn.textContent = "tuning…";
    /* The tone, the board and the mode go to the engine first: they travel
     * with the audio node when it is made, so the first note is already in
     * the right voice. */
    A.engine.setTone(S.tone);
    A.engine.setPedals(A.sound.board(S.tone));
    A.engine.setLite(S.lite);
    A.engine.init().then(function () {
      return A.engine.resume();
    }).then(function () {
      A.engine.setSpread(S.layout === "neck" ? 6 : 4);
      $("start").hidden = true;
      keepAwake();
      checkOrientation();
      A.render.resize();
      renderLatency();
      requestAnimationFrame(function (t) { last = t; frame(t); });
    }).catch(function (err) {
      btn.disabled = false;
      btn.textContent = "try again";
      $("startErr").textContent = err && err.message ? err.message : String(err);
      $("startErr").hidden = false;
    });
  }

  /* ------------------------------------------------------------------ init */

  function seg(id, attr, fn) {
    $(id).addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[" + attr + "]") : null;
      if (b) fn(b.getAttribute(attr));
    });
  }

  function init() {
    S = A.input.state;
    A.chords.load();
    A.neck.init();
    load();
    var cv = $("stage");
    A.render.init(cv, S.lite);
    A.input.attach(A.render.canvas());
    A.info.init();
    A.sound.init(setTone);
    A.chordui.init({
      chordPad: setChordPad,
      layout: function () { A.render.resize(); },
      changed: function (what) {
        if (what === "data") syncHud();
        A.render.invalidate();
      }
    });

    /* Populate selects */
    var ms = $("modeSel");
    T.MODE_ORDER.forEach(function (m) {
      var o = document.createElement("option");
      o.value = m;
      o.textContent = T.MODES[m].label;
      ms.appendChild(o);
    });
    var ss = $("songSel");
    SONGS.forEach(function (s, i) {
      var o = document.createElement("option");
      o.value = String(i);
      o.textContent = s.name;
      ss.appendChild(o);
    });
    var ts = $("tuneSel");
    A.neck.TUNING_ORDER.forEach(function (k) {
      var o = document.createElement("option");
      o.value = k;
      o.textContent = A.neck.TUNINGS[k].label;
      ts.appendChild(o);
    });
    var bseg = $("bendSeg");
    A.neck.BENDS.forEach(function (v) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "segbtn";
      b.dataset.bend = String(v);
      b.textContent = BEND_LABEL[v];
      b.setAttribute("aria-label", v ? "Bends up to " + BEND_LABEL[v] + " tone" + (v > 2 ? "s" : "") : "No bends");
      bseg.appendChild(b);
    });

    A.shell.init();
    A.shell.on(function (st) {
      syncShell(st);
      /* Entering or leaving fullscreen changes the viewport; re-measure once the
       * transition has settled so the neck uses the space it actually has. */
      setTimeout(function () { A.render.resize(); checkOrientation(); }, 130);
    });
    $("btnFull").addEventListener("click", toggleFull);
    $("setFull").addEventListener("click", toggleFull);
    $("startInstall").addEventListener("click", doInstall);
    $("setInstall").addEventListener("click", doInstall);

    /* The portrait screen is itself the button: double-tap goes fullscreen and
     * rotates in one gesture. Bound here and not on the canvas, because a fast
     * repeat tap on the playing surface is tremolo picking. */
    A.shell.onDoubleTap($("rotate"), function () {
      A.shell.goImmersive().then(function () {
        setTimeout(function () {
          A.render.resize();
          checkOrientation();
          /* Still portrait means the rotation lock was refused — Safari, every
           * desktop browser, and anything that would not go fullscreen first.
           * Say so, rather than leaving the same prompt sitting there looking
           * like it did nothing. */
          if (window.innerHeight > window.innerWidth) $("rotFail").hidden = false;
        }, 300);
      });
    });

    $("startBtn").addEventListener("click", begin);

    $("keyDown").addEventListener("click", function () { setKey(S.key - 1); });
    $("keyUp").addEventListener("click", function () { setKey(S.key + 1); });
    $("keyName").addEventListener("click", function () { setKey(S.key + 7); });   // circle of fifths

    ms.addEventListener("change", function () {
      S.mode = ms.value;
      A.input.rebuildZones();
      syncHud();
      /* A select keeps focus after a choice, and a focused select eats the
       * space bar that should be strumming. */
      ms.blur();
    });

    /* ---- sound, chords, the screen ---- */
    $("btnTone").addEventListener("click", function () {
      if (A.sound.isOpen()) A.sound.close(); else A.sound.open();
    });
    $("btnChords").addEventListener("click", function () { setChordPad(!S.chordPad); });
    $("btnSet").addEventListener("click", function () {
      if (A.chordui.isOpen()) A.chordui.close(); else A.chordui.open();
    });
    $("btnHide").addEventListener("click", function () { setHideUI(true); });
    $("uiShow").addEventListener("click", function () { setHideUI(false); });
    $("setHide").addEventListener("click", function () { $("settings").hidden = true; setHideUI(!S.hideUI); });
    $("setLite").addEventListener("click", function () { setLite(!S.lite); });

    /* ---- the neck ---- */
    seg("shapeSeg", "data-shape", function (v) { S.shape = v; syncHud(); });
    $("btnTap").addEventListener("click", function () { S.tap = !S.tap; syncHud(); });
    $("layNeck").addEventListener("click", function () { setLayout("neck"); });
    $("layArc").addEventListener("click", function () { setLayout("arc"); });
    ts.addEventListener("change", function () {
      S.tuning = ts.value;
      regrip();
      syncHud();
    });
    $("fretSel").addEventListener("change", function () {
      S.frets = parseInt(this.value, 10) || 7;
      syncHud();
      A.render.resize();
    });
    $("setView").addEventListener("click", function () { S.lowTop = !S.lowTop; regrip(); syncHud(); A.render.resize(); });
    $("setHand").addEventListener("click", function () {
      S.lefty = !S.lefty;
      syncHud();
      A.render.resize();
    });
    $("setDots").addEventListener("click", function () { S.scaleDots = !S.scaleDots; syncHud(); });
    seg("bendSeg", "data-bend", function (v) { S.bendMax = parseInt(v, 10) || 0; syncHud(); });
    seg("bodySeg", "data-body", function (v) {
      if (v === S.body) return;
      S.body = v === "strum" ? "strum" : "pick";
      regrip();
      syncHud();
      A.render.resize();
    });
    seg("stringChips", "data-string", function (v) {
      var bit = 1 << parseInt(v, 10);
      var next = S.shown ^ bit;
      /* At least one string stays: a neck with none is no instrument. */
      if (!next) return;
      S.shown = next;
      regrip();
      syncHud();
      A.render.resize();
    });

    $("versionCheck").addEventListener("click", checkVersion);
    A.update.onState(renderVersion);

    $("btn7th").addEventListener("click", function () { S.sevenths = !S.sevenths; syncHud(); });

    $("btnLatch").addEventListener("click", function () {
      S.latch = !S.latch;
      if (S.latch) {
        S.latched = S.left ? { offset: S.left.offset, ring: S.left.ring } : { offset: 0, ring: 0 };
      } else {
        S.latched = null;
      }
      syncHud();
    });

    /* While latch is on, a fresh press of the stopping thumb re-voices the held
     * chord — so the left thumb can both comp and carry the tune. */
    A.input.on(function (ev) {
      if (ev === "input" && S.latch && S.left) {
        if (!S.latched || S.latched.offset !== S.left.offset || S.latched.ring !== S.left.ring) {
          if (S.right) S.latched = { offset: S.left.offset, ring: S.left.ring };
        }
      }
      if (ev === "neck" || ev === "layout") A.render.invalidate();
    });

    $("btnLock").addEventListener("click", function () {
      S.lock = !S.lock;
      A.input.rebuildZones();
      syncHud();
    });

    $("setTilt").addEventListener("click", function () {
      if (S.motion) {
        A.input.disableMotion();
        syncHud();
      } else {
        A.input.enableMotion().then(function (ok) {
          if (!ok) $("motionNote").hidden = false;
          syncHud();
        });
      }
    });

    $("btnSettings").addEventListener("click", function () {
      A.sound.close();
      A.chordui.close();
      renderLatency();
      $("settings").hidden = false;
    });
    $("settingsClose").addEventListener("click", function () { $("settings").hidden = true; });
    $("settings").addEventListener("click", function (e) {
      if (e.target === $("settings")) $("settings").hidden = true;
    });

    $("reachSel").addEventListener("change", function () {
      S.reach = parseFloat(this.value);
      syncHud();
      A.render.resize();
    });
    $("octDown").addEventListener("click", function () {
      S.octave = Math.max(1, S.octave - 1); syncHud();
    });
    $("octUp").addEventListener("click", function () {
      S.octave = Math.min(5, S.octave + 1); syncHud();
    });
    $("setInvert").addEventListener("click", function () {
      S.invert = !S.invert;
      /* A bow already riding a lane would otherwise keep driving the string it
       * used to be on. */
      A.input.silenceBows();
      syncHud();
    });
    $("btnCalibrate").addEventListener("click", function () {
      A.input.calibrate();
      var b = this;
      b.textContent = "Zeroed";
      setTimeout(function () { b.textContent = "Set neutral pose"; }, 1200);
    });

    function toggleLearn() {
      if (trainer.on) { stopTrainer(); }
      else {
        if (S.chordPad) setChordPad(false);
        startSong(parseInt($("songSel").value, 10) || 0);
      }
      $("btnLearn").classList.toggle("on", trainer.on);
      $("setLearn").textContent = trainer.on ? "Stop" : "Start";
    }
    $("btnLearn").addEventListener("click", toggleLearn);
    $("setLearn").addEventListener("click", function () { $("settings").hidden = true; toggleLearn(); });
    $("songSel").addEventListener("change", function () {
      if (trainer.on) startSong(parseInt(this.value, 10));
    });
    $("trainerClose").addEventListener("click", function () {
      stopTrainer();
      $("btnLearn").classList.remove("on");
      $("setLearn").textContent = "Start";
    });
    $("trainerKey").addEventListener("click", function () {
      /* Prove the point: jump to a random new key mid-song. */
      var k;
      do { k = Math.floor(Math.random() * 12); } while (k === S.key);
      setKey(k);
      trainer.i = 0;
      trainer.done = false;
      trainer.last = performance.now();
      renderTrainer();
    });

    /* Escape backs out one layer at a time: the sheet, a drawer, Setup, then
     * the hidden controls. Caught before info.js's own listener so a single
     * press never closes two things. */
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      if (A.info.isOpen()) return;
      var t = e.target;
      if (t && /^(input|select|textarea)$/i.test(t.tagName)) return;
      if (A.sound.close() || A.chordui.close()) { e.stopImmediatePropagation(); return; }
      if (!$("settings").hidden) { $("settings").hidden = true; e.stopImmediatePropagation(); return; }
      if (S.hideUI) { setHideUI(false); e.stopImmediatePropagation(); }
    }, true);

    window.addEventListener("resize", checkOrientation);
    window.addEventListener("orientationchange", function () { setTimeout(checkOrientation, 250); });
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible" && $("start").hidden) keepAwake();
    });

    /* Drop focus after a tap so the space bar keeps strumming instead of
     * re-triggering whichever toolbar button was touched last. Keyboard
     * activation is untouched, so tab-navigation still shows a focus ring. */
    document.addEventListener("pointerup", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("button") : null;
      if (b) b.blur();
    });

    /* Stop the page itself from scrolling or zooming under the thumbs. The
     * canvas is matched by id: low-latency mode replaces the element. */
    document.addEventListener("gesturestart", function (e) { e.preventDefault(); });
    document.addEventListener("touchmove", function (e) {
      if (e.target && e.target.id === "stage") e.preventDefault();
    }, { passive: false });

    checkOrientation();
    syncHud();
    syncShell();
  }

  A.app = { init: init, trainerTarget: trainerTarget, targetMidi: targetMidi, SONGS: SONGS };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})(window.ARCO);
