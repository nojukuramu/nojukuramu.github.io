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
    $("btnLearn").classList.remove("on");
    $("setLearn").textContent = "Start";
    A.render.resize();
  }

  function renderTrainer() {
    var row = $("trainerRow");
    row.innerHTML = "";
    var from = Math.max(0, trainer.i - 1);
    for (var k = from; k < Math.min(trainer.seq.length, from + 12); k++) {
      var n = trainer.seq[k];
      var el = document.createElement("span");
      el.className = "chip-note" + (k === trainer.i ? " now" : k < trainer.i ? " done" : "");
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
    "bendMax", "shown", "body", "chordPad", "hideUI", "lite", "liftMute", "rotLock"];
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
    if ([0.86, 1, 1.14].indexOf(S.reach) < 0) S.reach = 1;
    S.instrument = A.engine.TONES[S.tone].bow ? "violin" : "guitar";
  }

  function save() {
    var o = {};
    SAVED.forEach(function (k) { o[k] = S[k]; });
    try { localStorage.setItem(STORE, JSON.stringify(o)); } catch (e) { /* private mode */ }
  }

  /* -------------------------------------------------------------------- hud */

  var BEND_LABEL = { 0: "Off", 1: "½", 2: "1", 3: "1½", 4: "2", 6: "3" };
  /* The toolbar has room for a short name; the picker shows the full one. */
  var MODE_SHORT = { major: "Major", minor: "Minor", dorian: "Dorian", mixolydian: "Mixo", harmonic: "Harm. min", penta: "Penta", blues: "Blues" };

  function onOf(container, attr, value) {
    var b = $(container).querySelectorAll("[" + attr + "]");
    for (var i = 0; i < b.length; i++) {
      var on = b[i].getAttribute(attr) === String(value);
      b[i].classList.toggle("on", on);
      b[i].setAttribute("aria-pressed", on ? "true" : "false");
    }
  }
  function toggled(id, on) {
    var b = $(id);
    b.classList.toggle("on", !!on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
  }
  function switched(id, on) { $(id).setAttribute("aria-checked", on ? "true" : "false"); }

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

    /* the toolbar */
    $("keyName").textContent = T.keyName(S.key);
    $("modeName").textContent = MODE_SHORT[S.mode] || T.MODES[S.mode].label;
    $("keyBtn").setAttribute("aria-label", "Key: " + T.keyName(S.key) + " " + T.MODES[S.mode].label);
    onOf("padSeg", "data-pad", S.chordPad ? "chords" : "frets");
    onOf("shapeSeg", "data-shape", S.shape);
    toggled("btnTap", S.tap);
    toggled("btn7th", S.sevenths);
    toggled("btnLatch", S.latch);
    toggled("btnLock", S.lock);
    $("toneName").textContent = tone.label;
    $("btnTone").setAttribute("aria-label", "Tone: " + tone.label);
    $("btnTone").style.setProperty("--c", tone.accent);
    var set = A.chords.activeSet();
    $("setName").textContent = set ? set.name : "";
    if (keyOpen()) renderKeyPop();

    /* Setup */
    $("layNeck").classList.toggle("on", S.layout === "neck");
    $("layArc").classList.toggle("on", S.layout === "arc");
    $("tuneSel").value = S.tuning;
    renderStrings();
    onOf("fretSeg", "data-frets", S.frets);
    onOf("bendSeg", "data-bend", S.bendMax);
    onOf("bodySeg", "data-body", S.body);
    onOf("viewSeg", "data-view", S.lowTop ? "top" : "bottom");
    onOf("handSeg", "data-hand", S.lefty ? "left" : "right");
    switched("setDots", S.scaleDots);
    onOf("reachSeg", "data-reach", S.reach);
    $("octVal").textContent = S.octave;
    onOf("invertSeg", "data-invert", S.invert ? "bass" : "melody");
    onOf("liftSeg", "data-lift", S.liftMute ? "mute" : "keep");
    switched("setLite", S.lite);
    switched("setTilt", S.motion);
    $("btnCalibrate").disabled = !S.motion;
    switched("setHide", S.hideUI);
    switched("setRot", S.rotLock);
    renderChordIo();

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

  /* ----------------------------------------------------------- key picker */

  function keyOpen() { return !$("keyPop").hidden; }

  function renderKeyPop() {
    var kg = $("keyGrid"), ml = $("modeList");
    if (!kg.children.length) {
      for (var k = 0; k < 12; k++) {
        var b = document.createElement("button");
        b.type = "button";
        b.dataset.key = String(k);
        kg.appendChild(b);
      }
      T.MODE_ORDER.forEach(function (m) {
        var o = document.createElement("button");
        o.type = "button";
        o.dataset.mode = m;
        o.textContent = T.MODES[m].label;
        ml.appendChild(o);
      });
    }
    var keys = kg.querySelectorAll("[data-key]");
    for (var i = 0; i < keys.length; i++) {
      var kk = parseInt(keys[i].dataset.key, 10);
      keys[i].textContent = T.keyName(kk);
      keys[i].classList.toggle("on", kk === S.key);
      keys[i].setAttribute("aria-pressed", kk === S.key ? "true" : "false");
    }
    onOf("modeList", "data-mode", S.mode);
  }

  function openKeyPop() {
    renderKeyPop();
    var r = A.shell.pageRect($("keyBtn"));
    var pop = $("keyPop");
    pop.hidden = false;
    pop.style.left = Math.max(8, r.left) + "px";
    pop.style.top = (r.bottom + 6) + "px";
    $("keyBtn").setAttribute("aria-expanded", "true");
  }

  function closeKeyPop() {
    if (!keyOpen()) return false;
    $("keyPop").hidden = true;
    $("keyBtn").setAttribute("aria-expanded", "false");
    return true;
  }

  function closeDrawers() {
    var any = false;
    if (A.sound.close()) any = true;
    if (A.chordui.close()) any = true;
    if (closeKeyPop()) any = true;
    return any;
  }

  /* -------------------------------------------------------- mode changes */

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

  function setMode(m) {
    if (!T.MODES[m]) return;
    S.mode = m;
    A.input.rebuildZones();
    syncHud();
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
    if (on && trainer.on) stopTrainer();
    S.chordPad = on;
    regrip();
    syncHud();
    A.render.resize();
  }

  function setHideUI(on) {
    S.hideUI = !!on;
    if (S.hideUI) closeDrawers();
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

  function setRotLock(on) {
    S.rotLock = !!on;
    syncHud();
    A.shell.lockRotation(S.rotLock).then(function () { renderRot(); });
  }

  function renderRot() {
    var st = A.shell.status();
    $("rotNote").textContent = !S.rotLock ? "The screen follows the phone between the two sides of landscape."
      : st.rotLock === "browser" ? "Locked: the browser holds this side."
      : "Locked: if the screen turns over, ARCO turns back.";
  }

  /* -------------------------------------------------------- chord files */

  function renderChordIo(msg) {
    var n = A.chords.totalPresses();
    $("chordIoNote").textContent = msg || (n ? n + " recorded press" + (n === 1 ? "" : "es") + " on this phone." : "No presses recorded yet.");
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
    el.textContent = "About " + ms + " ms to the speaker" + (l.output > 0.08 ? ": Bluetooth?" : ".");
  }

  /* --------------------------------------------------------------- version */

  function renderVersion() {
    var st = A.update.state();
    $("versionNote").textContent = "Version " + st.version + (st.ready ? ", newer ready" : "");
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
        : r === "offline" ? "Offline, try later"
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
    switched("setFull", st.fullscreen);

    /* Only offer installing when the browser has actually said it is possible.
     * iPhone never fires that event and has no Fullscreen API either, so it
     * gets the manual Add-to-Home-Screen line instead of a dead button. */
    var canInstall = st.installable && !st.installed;
    var iosHint = st.ios && !st.installed && !st.canFullscreen;
    $("startInstall").hidden = !canInstall;
    $("rowInstall").hidden = !canInstall;
    $("startIosNote").hidden = !iosHint;
    renderRot();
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
    btn.textContent = "Tuning…";
    /* The tone, the board and the mode go to the engine first: they travel
     * with the audio node when it is made, so the first note is already in
     * the right voice. */
    A.engine.setTone(S.tone);
    A.engine.setPedals(A.sound.board(S.tone));
    A.engine.setLite(S.lite);
    /* The tap that starts is also the gesture a rotation lock needs. */
    if (S.rotLock) A.shell.lockRotation(true).then(renderRot);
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
      btn.textContent = "Try again";
      $("startErr").textContent = err && err.message ? err.message : String(err);
      $("startErr").hidden = false;
    });
  }

  /* ---------------------------------------------------------------- setup */

  function showTab(name) {
    var tabs = $("setupTabs").querySelectorAll("[data-tab]");
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].dataset.tab === name;
      tabs[i].classList.toggle("on", on);
      tabs[i].setAttribute("aria-selected", on ? "true" : "false");
    }
    var panes = document.querySelectorAll("#settings [data-pane]");
    for (i = 0; i < panes.length; i++) panes[i].classList.toggle("on", panes[i].dataset.pane === name);
  }

  function openSetup(tab) {
    closeDrawers();
    renderLatency();
    renderRot();
    renderChordIo();
    /* The chord pad's section means nothing on the arcs. */
    if (tab) showTab(tab);
    else if (S.layout === "arc" && $("setupTabs").querySelector(".on").dataset.tab === "chords") showTab("play");
    $("settings").hidden = false;
  }

  /* ------------------------------------------------------------------ init */

  /* Delegated clicks on a group of buttons sharing an attribute. */
  function seg(id, attr, fn) {
    $(id).addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[" + attr + "]") : null;
      if (b && this.contains(b)) fn(b.getAttribute(attr), b);
    });
  }
  function onClick(id, fn) { $(id).addEventListener("click", fn); }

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
      },
      note: renderChordIo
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
      /* Entering or leaving fullscreen, or the page turning itself back to
       * hold the rotation, changes the frame; re-measure once it settles. */
      setTimeout(function () { A.render.resize(); checkOrientation(); }, 130);
    });
    onClick("btnFull", toggleFull);
    onClick("setFull", toggleFull);
    onClick("startInstall", doInstall);
    onClick("setInstall", doInstall);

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

    onClick("startBtn", begin);

    /* ---- the toolbar ---- */
    onClick("keyBtn", function () { if (keyOpen()) closeKeyPop(); else { closeDrawers(); openKeyPop(); } });
    seg("keyGrid", "data-key", function (v) { setKey(parseInt(v, 10)); });
    seg("modeList", "data-mode", function (v) { setMode(v); closeKeyPop(); });
    seg("padSeg", "data-pad", function (v) { setChordPad(v === "chords"); });
    seg("shapeSeg", "data-shape", function (v) { S.shape = v; syncHud(); });
    onClick("btnTap", function () { S.tap = !S.tap; syncHud(); });
    onClick("btn7th", function () { S.sevenths = !S.sevenths; syncHud(); });
    onClick("btnTone", function () {
      if (A.sound.isOpen()) A.sound.close();
      else { closeKeyPop(); A.sound.open(); }
    });
    onClick("btnSet", function () {
      if (A.chordui.isOpen()) A.chordui.close();
      else { closeKeyPop(); A.chordui.open(); }
    });
    onClick("btnHide", function () { setHideUI(true); });
    onClick("uiShow", function () { setHideUI(false); });
    onClick("btnSettings", function () { openSetup(); });
    onClick("settingsClose", function () { $("settings").hidden = true; });
    $("settings").addEventListener("click", function (e) {
      if (e.target === $("settings")) $("settings").hidden = true;
    });

    onClick("btnLatch", function () {
      S.latch = !S.latch;
      if (S.latch) {
        S.latched = S.left ? { offset: S.left.offset, ring: S.left.ring } : { offset: 0, ring: 0 };
      } else {
        S.latched = null;
      }
      syncHud();
    });
    onClick("btnLock", function () {
      S.lock = !S.lock;
      A.input.rebuildZones();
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

    /* ---- Setup ---- */
    seg("setupTabs", "data-tab", function (v) { showTab(v); });
    onClick("layNeck", function () { setLayout("neck"); });
    onClick("layArc", function () { setLayout("arc"); });
    ts.addEventListener("change", function () {
      S.tuning = ts.value;
      regrip();
      syncHud();
      ts.blur();
    });
    seg("stringChips", "data-string", function (v) {
      var next = S.shown ^ (1 << parseInt(v, 10));
      /* At least one string stays: a neck with none is no instrument. */
      if (!next) return;
      S.shown = next;
      regrip();
      syncHud();
      A.render.resize();
    });
    seg("fretSeg", "data-frets", function (v) {
      S.frets = parseInt(v, 10) || 7;
      syncHud();
      A.render.resize();
    });
    seg("bendSeg", "data-bend", function (v) { S.bendMax = parseInt(v, 10) || 0; syncHud(); });
    seg("bodySeg", "data-body", function (v) {
      if (v === S.body) return;
      S.body = v === "strum" ? "strum" : "pick";
      regrip();
      syncHud();
      A.render.resize();
    });
    seg("viewSeg", "data-view", function (v) {
      var top = v === "top";
      if (top === S.lowTop) return;
      S.lowTop = top;
      regrip();
      syncHud();
      A.render.resize();
    });
    seg("handSeg", "data-hand", function (v) {
      S.lefty = v === "left";
      syncHud();
      A.render.resize();
    });
    onClick("setDots", function () { S.scaleDots = !S.scaleDots; syncHud(); });
    seg("reachSeg", "data-reach", function (v) {
      S.reach = parseFloat(v);
      syncHud();
      A.render.resize();
    });
    onClick("octDown", function () { S.octave = Math.max(1, S.octave - 1); syncHud(); });
    onClick("octUp", function () { S.octave = Math.min(5, S.octave + 1); syncHud(); });
    seg("invertSeg", "data-invert", function (v) {
      S.invert = v === "bass";
      /* A bow already riding a lane would otherwise keep driving the string it
       * used to be on. */
      A.input.silenceBows();
      syncHud();
    });

    seg("liftSeg", "data-lift", function (v) { S.liftMute = v === "mute"; syncHud(); });
    onClick("openChords", function () { $("settings").hidden = true; A.chordui.open(); });
    onClick("chordExport", function () { A.chordui.exportChords(); });
    onClick("chordImport", function () { A.chordui.importChords(); });

    onClick("openTone", function () { $("settings").hidden = true; A.sound.open(); });
    onClick("setLite", function () { setLite(!S.lite); });
    onClick("setTilt", function () {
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
    onClick("btnCalibrate", function () {
      A.input.calibrate();
      var b = this;
      b.textContent = "Zeroed";
      setTimeout(function () { b.textContent = "Set neutral pose"; }, 1200);
    });

    onClick("setHide", function () { $("settings").hidden = true; setHideUI(!S.hideUI); });
    onClick("setRot", function () { setRotLock(!S.rotLock); });

    onClick("versionCheck", checkVersion);
    A.update.onState(renderVersion);

    function toggleLearn() {
      if (trainer.on) { stopTrainer(); }
      else {
        if (S.chordPad) setChordPad(false);
        startSong(parseInt($("songSel").value, 10) || 0);
      }
      toggled("btnLearn", trainer.on);
      $("setLearn").textContent = trainer.on ? "Stop" : "Start";
    }
    onClick("btnLearn", toggleLearn);
    onClick("setLearn", function () { $("settings").hidden = true; toggleLearn(); });
    $("songSel").addEventListener("change", function () {
      if (trainer.on) startSong(parseInt(this.value, 10));
    });
    onClick("trainerClose", function () {
      stopTrainer();
      toggled("btnLearn", false);
      $("setLearn").textContent = "Start";
    });
    onClick("trainerKey", function () {
      /* Prove the point: jump to a random new key mid-song. */
      var k;
      do { k = Math.floor(Math.random() * 12); } while (k === S.key);
      setKey(k);
      trainer.i = 0;
      trainer.done = false;
      trainer.last = performance.now();
      renderTrainer();
    });

    /* A tap anywhere outside the key picker closes it, the way a menu does. */
    document.addEventListener("pointerdown", function (e) {
      if (!keyOpen()) return;
      var t = e.target;
      if ($("keyPop").contains(t) || $("keyBtn").contains(t)) return;
      closeKeyPop();
    }, true);

    /* Escape backs out one layer at a time: the sheet, a drawer or the key
     * picker, Setup, then the hidden controls. Caught before info.js's own
     * listener so a single press never closes two things. */
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      if (A.info.isOpen()) return;
      var t = e.target;
      if (t && /^(input|select|textarea)$/i.test(t.tagName)) return;
      if (closeDrawers()) { e.stopImmediatePropagation(); return; }
      if (!$("settings").hidden) { $("settings").hidden = true; e.stopImmediatePropagation(); return; }
      if (S.hideUI) { setHideUI(false); e.stopImmediatePropagation(); }
    }, true);

    window.addEventListener("resize", function () { checkOrientation(); if (keyOpen()) openKeyPop(); });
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
