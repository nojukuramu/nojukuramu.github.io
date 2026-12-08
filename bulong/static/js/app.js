/* ============================================================
   Bulong — the app

   Everything the screen does, wired to the pieces: geo (hints and the
   lock), whispers (Firestore), recorder, sound, map, info, update.

   Battery and data, which is most of what "frugal" means on a phone:
     * the GPS runs coarse until a whisper is within PRECISE_WITHIN_M, or
       you are about to leave one, and stops entirely while the app is hidden;
     * whispers are looked up when you arrive somewhere new (another cell,
       or REFRESH_MOVE_M from the last look) or every REFRESH_MS, never on a
       live listener holding a connection open;
     * audio is fetched only when you press play, standing there.
   ============================================================ */
BL.app = (function () {
  "use strict";

  var C = BL_CONFIG;
  var S = {
    fix: null, watchId: null, precise: null, lastWatchAt: 0,
    pins: [], fetching: false, lastFetch: null, svc: null,
    open: {}, cuedNear: {}, cuedOpen: {}, near: null,
    playing: null, rec: null, clip: null, preview: null,
    started: false
  };

  var $ = BL.el;

  /* ---------------------------------------------------------
     Small UI helpers
     --------------------------------------------------------- */
  var toastTimer = 0;
  function toast(msg, ms) {
    var t = $("toast");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, ms || 3600);
  }

  function status(text, info) {
    $("status").hidden = !text;
    $("status-text").textContent = text;
    var i = $("status-info");
    i.hidden = !info;
    if (info) i.setAttribute("data-info", info);
  }

  var openSheet = null;
  function sheet(id) {
    if (openSheet) $(openSheet).hidden = true;
    openSheet = id;
    if (id) $(id).hidden = false;
    $("scrim").hidden = !id;
  }

  /* ---------------------------------------------------------
     Position
     --------------------------------------------------------- */
  function watch(precise) {
    if (!navigator.geolocation) { status("This browser cannot tell where you are."); return; }
    if (S.watchId != null) navigator.geolocation.clearWatch(S.watchId);
    S.precise = precise;
    S.lastWatchAt = Date.now();
    S.watchId = navigator.geolocation.watchPosition(onFix, onGeoError, {
      enableHighAccuracy: precise,
      maximumAge: precise ? 5000 : 30000,
      timeout: 30000
    });
  }

  function unwatch() {
    if (S.watchId != null && navigator.geolocation) navigator.geolocation.clearWatch(S.watchId);
    S.watchId = null;
  }

  function onFix(pos) {
    var c = pos.coords;
    var fix = { lat: c.latitude, lon: c.longitude, acc: c.accuracy, t: pos.timestamp || Date.now() };
    // One wild fix (a cell tower instead of the GPS) should not yank the map
    // or close a whisper that was open a second ago.
    var prev = S.fix;
    if (prev && fix.t - prev.t < 15000 && fix.acc > 50 && fix.acc > prev.acc * 2.5) return;
    S.fix = fix;
    BL.map.showMe(fix);
    maybeFetch();
    evaluate();
  }

  function onGeoError(err) {
    if (err && err.code === 1) {
      status("Bulong needs your location to find whispers.", "privacy");
      $("leave-btn").disabled = true;
    } else if (!S.fix) {
      status("Looking for where you are…");
    }
  }

  /* ---------------------------------------------------------
     Finding whispers
     --------------------------------------------------------- */
  function maybeFetch(force) {
    var f = S.fix;
    if (!f || S.fetching) return;
    var last = S.lastFetch;
    var cell = BL.geo.encode(f.lat, f.lon, C.CELL_PRECISION);
    var due = force || !last ||
      Date.now() - last.at > C.REFRESH_MS ||
      cell !== last.cell ||
      BL.haversine(f, last) > C.REFRESH_MOVE_M;
    if (!due) return;
    S.fetching = true;
    BL.whispers.nearby(f.lat, f.lon).then(function (pins) {
      S.svc = null;
      S.lastFetch = { at: Date.now(), lat: f.lat, lon: f.lon, cell: cell };
      S.pins = pins.filter(function (p) { return !BL.whispers.reported(p.id); });
    }, function (e) {
      S.svc = e;
      // Try again sooner than the usual refresh, but not in a tight loop.
      S.lastFetch = { at: Date.now() - C.REFRESH_MS + 30000, lat: f.lat, lon: f.lon, cell: cell };
      if (window.console) console.warn("Bulong: finding whispers failed", e.status || e, e.message || "");
    }).then(function () {
      S.fetching = false;
      evaluate();
    });
  }

  function serviceLine(e) {
    var s = e && e.status;
    if (s === "OPERATION_NOT_ALLOWED" || s === "ADMIN_ONLY_OPERATION" || s === "CONFIGURATION_NOT_FOUND")
      return "Whispers are not switched on for this site yet.";
    if (e instanceof TypeError || !navigator.onLine) return "Offline. Whispers appear when you are back.";
    return "Whispers are out of reach right now.";
  }

  /* Where the reader stands relative to every whisper: what is open, what
     to say, how hard the GPS should work. Runs on every fix and fetch. */
  function evaluate() {
    var f = S.fix;
    if (!f) return;
    var mine = BL.whispers.mine();
    var open = {}, nearest = Infinity, best = null, bestD = Infinity;
    S.pins.forEach(function (p) {
      var d = BL.haversine(f, p);
      if (d < nearest) nearest = d;
      if (BL.geo.canOpen(d, f.acc, !!S.open[p.id])) {
        open[p.id] = true;
        if (d < bestD) { bestD = d; best = p; }
        if (!S.cuedOpen[p.id]) { S.cuedOpen[p.id] = true; BL.sound.cue("found"); }
      } else if (d < 50 && !S.cuedNear[p.id]) {
        S.cuedNear[p.id] = true;
        BL.sound.cue("near");
      }
    });
    S.open = open;
    BL.map.draw(S.pins, f, open);
    BL.map.drawMine(mine);

    // The GPS works hard only when it matters. Switching is rate-limited:
    // a reading hovering at the threshold must not restart it every fix.
    var want = nearest < C.PRECISE_WITHIN_M || openSheet === "rec-sheet";
    if (want !== S.precise && Date.now() - S.lastWatchAt > 20000) watch(want);

    // The one line at the top.
    var n = S.pins.length;
    if (S.svc && !n) status(serviceLine(S.svc));
    else if (f.acc > C.MAX_ACC_M && n) status("Your position is vague here. Step outside for a moment.", "lock");
    else if (!n && !S.lastFetch) status("Listening for whispers…");
    else if (!n) status("Quiet here. Nobody has whispered nearby yet.");
    else if (best) status(n === 1 ? "You are standing in a whisper." : "You are standing in a whisper. " + (n - 1) + " more around.");
    else status((n === 1 ? "One whisper" : n + " whispers") + " around. The nearest is " + BL.geo.warmth(nearest) + ".", "mist");

    showNear(best);
  }

  /* ---------------------------------------------------------
     The card for the whisper you are standing in
     --------------------------------------------------------- */
  function heard(id) { return BL.store.get("heard", []).indexOf(id) >= 0; }

  function showNear(p) {
    var card = $("near");
    if (!p) {
      // Never pull the card out from under a whisper that is playing.
      if (S.playing) return;
      card.hidden = true;
      S.near = null;
      return;
    }
    if (S.near && S.near.id === p.id && !card.hidden) return;
    if (S.playing) return;
    S.near = p;
    var mine = BL.whispers.isMine(p.id);
    $("near-title").textContent = mine ? "One of yours is here." : heard(p.id) ? "You have heard this one." : "Someone left a whisper here.";
    $("near-sub").textContent = p.dur + " s · " + BL.fmtLeft(p.expiresAt - Date.now());
    $("near-report").hidden = mine;
    $("near-progress").style.transform = "scaleX(0)";
    setPlayIcon(false);
    card.hidden = false;
  }

  function setPlayIcon(playing) {
    $("near-play").setAttribute("aria-label", playing ? "Stop" : "Listen");
    $("near-play").classList.toggle("is-playing", playing);
  }

  function play() {
    BL.sound.unlock();
    if (S.playing) { S.playing.stop(); return; }
    var p = S.near;
    if (!p) return;
    // Asked again at the moment of pressing: the card can be a fix behind.
    if (!S.open[p.id]) { toast("Come a little closer."); return; }
    $("near-play").disabled = true;
    BL.whispers.listen(p.id).then(function (clip) {
      if (!BL.sound.canPlay(clip.mime)) {
        toast("This phone cannot play that whisper's format.");
        return;
      }
      setPlayIcon(true);
      S.playing = BL.sound.play(clip.blob, function (t) {
        $("near-progress").style.transform = "scaleX(" + t.toFixed(3) + ")";
      });
      return S.playing.done.then(function () {
        var h = BL.store.get("heard", []);
        if (h.indexOf(p.id) < 0) { h.push(p.id); BL.store.set("heard", h.slice(-300)); }
      });
    }).catch(function (e) {
      if (e && (e.status === "PERMISSION_DENIED" || e.status === "NOT_FOUND")) {
        toast("This whisper has gone quiet.");
        S.pins = S.pins.filter(function (x) { return x.id !== p.id; });
      } else if (e && e.message === "unplayable") {
        toast("This phone could not play that whisper.");
      } else {
        toast("Could not reach the whisper. Try again.");
      }
    }).then(function () {
      S.playing = null;
      $("near-play").disabled = false;
      setPlayIcon(false);
      S.near = null;
      evaluate();
    });
  }

  /* ---------------------------------------------------------
     Leaving a whisper
     --------------------------------------------------------- */
  var RING = 2 * Math.PI * 54;

  function recState(state) {
    var sh = $("rec-sheet");
    sh.setAttribute("data-state", state);
    $("rec-review").hidden = state !== "review";
    $("rec-btn").setAttribute("aria-label", state === "recording" ? "Stop" : "Record");
    if (state !== "recording") {
      $("rec-ring-fg").style.strokeDashoffset = String(RING);
      $("rec-level").style.transform = "scale(1)";
    }
  }

  function setRecHint(text, info) {
    $("rec-hint-text").textContent = text;
    $("rec-hint-info").hidden = !info;
    if (info) $("rec-hint-info").setAttribute("data-info", info);
  }

  function openRecorder() {
    BL.sound.unlock();
    if (!BL.recorder.supported()) { toast("This browser cannot record audio."); return; }
    if (!S.fix) { toast("Waiting for your position…"); return; }
    S.clip = null;
    recState("idle");
    $("rec-time").textContent = "0:00";
    $("rec-btn").disabled = false;
    setRecHint("Up to " + C.MAX_SECONDS + " seconds. It stays here for " + Math.round(C.LIFETIME_H / 24) + " days.", "leave");
    sheet("rec-sheet");
    evaluate();   // asks for the precise GPS while the sheet is up
    BL.whispers.quota().then(function (q) {
      if (q.ok) return;
      $("rec-btn").disabled = true;
      if (q.why === "gap") setRecHint("One a minute. Try again in " + q.waitS + " s.", "limits");
      else setRecHint("That is today's whispers. More tomorrow.", "limits");
    }, function (e) {
      if (e && e.status && e.status !== "PERMISSION_DENIED") setRecHint(serviceLine(e));
    });
  }

  function fmtSec(s) {
    s = Math.floor(s);
    return Math.floor(s / 60) + ":" + (s % 60 < 10 ? "0" : "") + (s % 60);
  }

  function recToggle() {
    if (S.rec) { finishRec(); return; }
    if (S.preview) { S.preview.stop(); S.preview = null; }
    $("rec-btn").disabled = true;
    BL.recorder.start({
      onLevel: function (v) { $("rec-level").style.transform = "scale(" + (1 + v * 0.5).toFixed(3) + ")"; },
      onTick: function (s) {
        $("rec-time").textContent = fmtSec(s);
        $("rec-ring-fg").style.strokeDashoffset = String(RING * (1 - Math.min(1, s / C.MAX_SECONDS)));
        if (s >= C.MAX_SECONDS) finishRec();
      }
    }).then(function (h) {
      S.rec = h;
      $("rec-btn").disabled = false;
      recState("recording");
      setRecHint("Speak softly. Tap again to stop.");
    }, function () {
      $("rec-btn").disabled = false;
      setRecHint("Bulong needs the microphone to record a whisper.", "privacy");
    });
  }

  function finishRec() {
    var h = S.rec;
    if (!h) return;
    S.rec = null;
    h.stop().then(function (clip) {
      if (clip.seconds < C.MIN_SECONDS || !clip.blob.size) {
        recState("idle");
        setRecHint("Too short to keep. Try again.");
        return;
      }
      S.clip = clip;
      recState("review");
      $("rec-time").textContent = fmtSec(clip.seconds);
      setRecHint("Listen back, or leave it here.");
    }, function () { recState("idle"); });
  }

  function cancelRec() {
    if (S.rec) { S.rec.cancel(); S.rec = null; }
    if (S.preview) { S.preview.stop(); S.preview = null; }
    S.clip = null;
    sheet(null);
    evaluate();
  }

  function preview() {
    if (!S.clip) return;
    if (S.preview) { S.preview.stop(); S.preview = null; return; }
    S.preview = BL.sound.play(S.clip.blob);
    S.preview.done.catch(function () {}).then(function () { S.preview = null; });
  }

  function leaveIt() {
    var f = S.fix;
    if (!S.clip) return;
    if (!f || f.acc > C.PIN_ACC_M) {
      setRecHint("Your position is too vague to pin it. Step outside a moment.", "lock");
      return;
    }
    if (S.preview) { S.preview.stop(); S.preview = null; }
    $("rec-leave").disabled = true;
    setRecHint("Leaving it…");
    BL.whispers.leave(S.clip, f).then(function (pin) {
      BL.sound.cue("left");
      S.clip = null;
      sheet(null);
      S.pins.push(pin);
      toast("Left here. It fades in " + Math.round(C.LIFETIME_H / 24) + " days.");
      evaluate();
    }, function (e) {
      if (e.status === "QUOTA") {
        setRecHint(e.quota.why === "gap" ? "One a minute. Try again in " + e.quota.waitS + " s." : "That is today's whispers. More tomorrow.", "limits");
      } else if (e.status === "TOO_BIG") {
        setRecHint("That one is too large to keep. Try a shorter one.");
      } else {
        setRecHint(e instanceof TypeError ? "No connection. Your whisper is still here; try again." : "It did not take. Try again in a minute.");
      }
    }).then(function () { $("rec-leave").disabled = false; });
  }

  /* ---------------------------------------------------------
     Reporting
     --------------------------------------------------------- */
  function report(reason) {
    var p = S.near;
    if (!p) { sheet(null); return; }
    if (S.playing) S.playing.stop();
    BL.whispers.report(p.id, reason).then(function () {
      toast("Reported. Thank you.");
    }, function (e) {
      // Already reported by this phone counts as done.
      toast(e && e.status === "PERMISSION_DENIED" ? "Already reported." : "Could not send the report. Try again.");
    }).then(function () {
      if (BL.whispers.reported(p.id)) S.pins = S.pins.filter(function (x) { return x.id !== p.id; });
      sheet(null);
      S.near = null;
      evaluate();
    });
  }

  /* ---------------------------------------------------------
     The menu: yours, and the version line
     --------------------------------------------------------- */
  function renderMine() {
    var list = BL.whispers.mine(), ul = $("mine-list");
    ul.textContent = "";
    $("mine-empty").hidden = list.length > 0;
    list.forEach(function (m) {
      var li = document.createElement("li");
      var t = document.createElement("span");
      var ago = Math.round((Date.now() - m.at) / 3600000);
      t.textContent = (ago < 1 ? "Just now" : ago < 48 ? ago + " h ago" : Math.round(ago / 24) + " days ago") +
        " · " + BL.fmtLeft(m.exp - Date.now());
      var b = document.createElement("button");
      b.className = "btn-quiet";
      b.type = "button";
      b.textContent = "Erase";
      b.addEventListener("click", function () {
        if (!window.confirm("Erase this whisper for everyone?")) return;
        b.disabled = true;
        BL.whispers.erase(m.id).then(function () {
          S.pins = S.pins.filter(function (x) { return x.id !== m.id; });
          renderMine();
          evaluate();
        }, function () { b.disabled = false; toast("Could not erase it. Try again."); });
      });
      li.appendChild(t);
      li.appendChild(b);
      ul.appendChild(li);
    });
  }

  function renderUpdate(st) {
    $("version-line").textContent = "Bulong v" + st.version + (BL.fire.emulated ? " (emulator)" : "");
  }

  function checkUpdate() {
    var out = $("update-state");
    out.textContent = "Checking…";
    BL.update.check().then(function (r) {
      out.textContent = {
        ready: "A new version is ready.", downloading: "Downloading a new version…",
        current: "Up to date.", offline: "Offline.", unsupported: "Updates are not supported here."
      }[r] || "";
    });
  }

  /* ---------------------------------------------------------
     Starting up
     --------------------------------------------------------- */
  function start() {
    if (S.started) return;
    S.started = true;
    sheet(null);
    status("Looking for where you are…");
    watch(false);
    BL.fire.signIn().catch(function (e) { S.svc = e; status(serviceLine(e)); });
  }

  function wire() {
    $("intro-go").addEventListener("click", function () {
      BL.store.set("seen", 1);
      BL.sound.unlock();
      start();
    });
    $("leave-btn").addEventListener("click", openRecorder);
    $("rec-btn").addEventListener("click", recToggle);
    $("rec-close").addEventListener("click", cancelRec);
    $("rec-again").addEventListener("click", function () { S.clip = null; recState("idle"); recToggle(); });
    $("rec-preview").addEventListener("click", preview);
    $("rec-leave").addEventListener("click", leaveIt);
    $("near-play").addEventListener("click", play);
    $("near-report").addEventListener("click", function () { sheet("report-sheet"); });
    $("report-cancel").addEventListener("click", function () { sheet(null); });
    Array.prototype.forEach.call(document.querySelectorAll("[data-reason]"), function (b) {
      b.addEventListener("click", function () { report(b.getAttribute("data-reason")); });
    });
    $("menu-btn").addEventListener("click", function () { renderMine(); sheet("menu-sheet"); });
    $("menu-close").addEventListener("click", function () { sheet(null); });
    $("update-check").addEventListener("click", checkUpdate);
    $("recenter-btn").addEventListener("click", function () { BL.map.recenter(S.fix); });
    $("scrim").addEventListener("click", function () {
      if (openSheet === "rec-sheet") cancelRec();
      else if (openSheet !== "intro") sheet(null);
    });
    BL.map.onFollow(function (on) { $("recenter-btn").hidden = on; });

    document.addEventListener("visibilitychange", function () {
      if (!S.started) return;
      if (document.hidden) { unwatch(); return; }
      watch(!!S.precise);
      maybeFetch();
    });
    window.addEventListener("online", function () { if (S.started) maybeFetch(true); });
  }

  function boot() {
    BL.info.init();
    BL.map.init($("map"));
    wire();
    BL.update.onState(renderUpdate);
    if ("serviceWorker" in navigator && !BL.fire.emulated) {
      navigator.serviceWorker.register("./sw.js").then(function (reg) { BL.update.init(reg); },
                                                      function () { BL.update.init(null); });
    } else {
      BL.update.init(null);
    }
    if (BL.store.get("seen", 0)) start();
    else sheet("intro");
  }

  return {
    boot: boot,
    busy: function () { return S.rec ? "recording" : S.playing ? "whisper that is playing" : null; },
    // for the e2e harness
    _state: function () { return S; },
    _refresh: function () { maybeFetch(true); }
  };
})();

BL.app.boot();
