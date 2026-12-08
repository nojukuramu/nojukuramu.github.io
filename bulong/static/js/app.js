/* ============================================================
   Bulong — the app

   Everything the screen does, wired to the pieces: geo (hints and the
   lock), whispers (Firestore), recorder, sound, map, fireflies, Kislap,
   info, update.

   Battery and data, which is most of what "frugal" means on a phone:
     * the GPS runs coarse until a whisper is within PRECISE_WITHIN_M, or
       you are about to leave one, and stops entirely while the app is hidden;
     * whispers are looked up when you arrive somewhere new (another cell,
       or REFRESH_MOVE_M from the last look) or every REFRESH_MS, never on a
       live listener holding a connection open;
     * audio is fetched only when it is about to play, standing there;
     * the fireflies and the night sounds stop when the app is hidden.

   What plays by itself: only a whisper that is "warm" — more ups than
   downs, never reported — that you have not heard, that is not yours, and
   only if the switch in the menu is on. Everything else waits for a tap.
   ============================================================ */
BL.app = (function () {
  "use strict";

  var C = BL_CONFIG;
  var DAYS = Math.round(C.LIFETIME_H / 24);
  var S = {
    fix: null, watchId: null, precise: null, lastWatchAt: 0,
    pins: [], fetching: false, lastFetch: null, svc: null,
    open: {}, cuedNear: {}, cuedOpen: {}, autoplayed: {}, near: null,
    playing: null, rec: null, clip: null, preview: null, releasing: false,
    started: false
  };

  var $ = BL.el;

  /* ---------------------------------------------------------
     Small UI helpers
     --------------------------------------------------------- */
  var toastTimer = 0;
  function toast(msg, ms) {
    var t = $("toast");
    t.hidden = true;
    void t.offsetWidth;            // restart its rise if one is already up
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, ms || 3800);
  }

  /* The one status line, in Kislap's voice, with Kislap's face to match. */
  function status(text, mood, info) {
    BL.kislap.say(text, mood || "calm");
    var i = $("say-info");
    i.hidden = !info;
    if (info) i.setAttribute("data-info", info);
  }

  /* Sheets come up on an ease-out and go down on an ease-in (app.css);
     the element is only hidden once its leaving animation has played. */
  var openSheet = null, leaving = {};
  var LEAVE_MS = { intro: 700 };
  function hideLater(id) {
    var el = $(id);
    clearTimeout(leaving[id]);
    el.classList.add("is-leaving");
    leaving[id] = setTimeout(function () {
      el.hidden = true;
      el.classList.remove("is-leaving");
    }, LEAVE_MS[id] || 300);
  }
  function showNow(id) {
    var el = $(id);
    clearTimeout(leaving[id]);
    el.classList.remove("is-leaving");
    el.hidden = false;
  }
  function sheet(id) {
    if (openSheet && openSheet !== id) hideLater(openSheet);
    openSheet = id;
    if (id) { showNow(id); showNow("scrim"); }
    else if (!$("scrim").hidden) hideLater("scrim");
  }

  /* The sky over the map follows the real hour. */
  function sky() {
    var h = new Date().getHours();
    document.body.setAttribute("data-sky",
      h >= 5 && h < 7 ? "dawn" : h >= 7 && h < 17 ? "day" : h >= 17 && h < 19 ? "dusk" : "night");
  }

  /* ---------------------------------------------------------
     Settings: two switches, both kept on the phone
     --------------------------------------------------------- */
  function opt(name) { return BL.store.get("opt:" + name, true); }
  function setOpt(name, on) {
    BL.store.set("opt:" + name, on);
    $("opt-" + name).setAttribute("aria-checked", on ? "true" : "false");
    if (name === "night") BL.sound.night(on && !document.hidden);
  }

  /* ---------------------------------------------------------
     Position
     --------------------------------------------------------- */
  function watch(precise) {
    if (!navigator.geolocation) { status("This browser can't tell me where we are.", "worried"); return; }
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
      status("I need to know where we are to find whispers.", "worried", "privacy");
      $("leave-btn").disabled = true;
    } else if (!S.fix) {
      status("Let me see where we are…", "calm");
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
      // keep a whisper that is playing even if this look missed it
      var playingId = S.playing && S.near ? S.near.id : null;
      S.pins = pins.filter(function (p) { return !BL.whispers.reported(p.id); });
      if (playingId && !S.pins.some(function (p) { return p.id === playingId; })) S.pins.push(S.near);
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
      return "Whispers aren't switched on here yet.";
    if (e instanceof TypeError || !navigator.onLine) return "We're offline. I'll listen again when we're back.";
    return "The whispers can't reach me right now.";
  }

  function heard(id) { return BL.store.get("heard", []).indexOf(id) >= 0; }

  /* Where the reader stands relative to every whisper: what is open, what
     Kislap says, how hard the GPS should work, whether something plays.
     Runs on every fix and every fetch. */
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

    // What Kislap says.
    var n = S.pins.length;
    if (S.playing) status("Shh…", "hush");
    else if (S.svc && !n) status(serviceLine(S.svc), "worried");
    else if (f.acc > C.MAX_ACC_M && n) status("I can't tell where we are. Step outside a moment?", "worried", "lock");
    else if (!n && !S.lastFetch) status("Listening…", "calm");
    else if (!n) status("Quiet here. Nobody has whispered nearby yet.", "sleepy");
    else if (best) {
      var own = BL.whispers.isMine(best.id);
      status(own ? "This is where you left yours." : heard(best.id) ? "You've heard this one. It's still here." : "Here. Someone left something here.",
             own ? "calm" : "excited");
    } else {
      status((n === 1 ? "I hear a whisper" : "I hear " + n + " whispers") + ". The nearest is " + BL.geo.warmth(nearest) + ".",
             nearest < 150 ? "excited" : "calm", "mist");
    }

    showNear(best);
    maybeAutoplay(best);
  }

  /* ---------------------------------------------------------
     The card for the whisper you are standing in
     --------------------------------------------------------- */
  var STANDING_WORDS = {
    warm: "others kept it glowing", dim: "others let it fade",
    quiet: "someone reported it", "new": ""
  };

  function showNear(p) {
    var card = $("near");
    if (!p) {
      // Never pull the card out from under a whisper that is playing.
      if (S.playing) return;
      card.hidden = true;
      S.near = null;
      return;
    }
    if (S.near && S.near.id === p.id && !card.hidden) { renderVotes(p); return; }
    if (S.playing) return;
    S.near = p;
    var mine = BL.whispers.isMine(p.id);
    $("near-title").textContent = mine ? "One of yours." : heard(p.id) ? "You've heard this one." : "Someone left a whisper here.";
    var words = STANDING_WORDS[BL.whispers.standing(p)];
    $("near-sub").textContent = p.dur + " s · " + BL.fmtLeft(p.expiresAt - Date.now()) + (words ? " · " + words : "");
    $("near-report").hidden = mine;
    $("near-progress").style.transform = "scaleX(0)";
    setPlayIcon(false);
    renderVotes(p);
    card.hidden = false;
  }

  /* Votes are offered once you have heard it, never on your own. */
  function renderVotes(p) {
    var box = $("near-votes");
    var can = !BL.whispers.isMine(p.id) && heard(p.id);
    box.hidden = !can;
    if (!can) return;
    var v = BL.whispers.voted(p.id);
    $("near-up").classList.toggle("is-on", v === 1);
    $("near-down").classList.toggle("is-on", v === -1);
    $("near-up").disabled = $("near-down").disabled = !!v;
  }

  function vote(v) {
    var p = S.near;
    if (!p || BL.whispers.voted(p.id)) return;
    $("near-up").disabled = $("near-down").disabled = true;
    BL.whispers.vote(p, v).then(function () {
      BL.sound.cue("tick");
      if (v === 1) { BL.kislap.hop(); toast("You kept it glowing."); }
      else toast("You let it fade a little.");
    }, function (e) {
      toast(e && e.status === "PERMISSION_DENIED" ? "That one can't take a vote." : "Couldn't send that. Try again.");
    }).then(function () { renderVotes(p); evaluate(); });
  }

  function setPlayIcon(playing) {
    $("near-play").setAttribute("aria-label", playing ? "Stop" : "Listen");
    $("near-play").classList.toggle("is-playing", playing);
  }

  /* Warm, unheard, not yours, switch on, sound awake, nothing else going on. */
  function maybeAutoplay(p) {
    if (!p || S.playing || openSheet || S.autoplayed[p.id]) return;
    if (!opt("autoplay") || !BL.sound.ready()) return;
    if (heard(p.id) || BL.whispers.isMine(p.id)) return;
    if (BL.whispers.standing(p) !== "warm") return;
    S.autoplayed[p.id] = true;
    play(true);
  }

  function play(auto) {
    if (!auto) BL.sound.unlock();
    if (S.playing) { S.playing.stop(); return; }
    var p = S.near;
    if (!p) return;
    // Asked again at the moment of pressing: the card can be a fix behind.
    if (!S.open[p.id]) { toast("Come a little closer."); return; }
    $("near-play").disabled = true;
    BL.whispers.listen(p.id).then(function (clip) {
      if (!BL.sound.canPlay(clip.mime)) {
        toast("This phone can't play that whisper's voice.");
        return;
      }
      setPlayIcon(true);
      BL.fireflies.playing(p.id);
      S.playing = BL.sound.play(clip.blob, function (t) {
        $("near-progress").style.transform = "scaleX(" + t.toFixed(3) + ")";
      }, BL.fireflies.level);
      status("Shh…", "hush");
      $("near-play").disabled = false;
      return S.playing.done.then(function () {
        var h = BL.store.get("heard", []);
        if (h.indexOf(p.id) < 0) { h.push(p.id); BL.store.set("heard", h.slice(-300)); }
      });
    }).catch(function (e) {
      if (e && e.blocked) {
        // A phone that will not let it start by itself: the card stays,
        // and a tap plays it.
        if (!auto) toast("Tap play once more.");
      } else if (e && (e.status === "PERMISSION_DENIED" || e.status === "NOT_FOUND")) {
        toast("This whisper has gone quiet.");
        S.pins = S.pins.filter(function (x) { return x.id !== p.id; });
      } else if (e && e.message === "unplayable") {
        toast("This phone couldn't play that whisper.");
      } else {
        toast("Couldn't reach the whisper. Try again.");
      }
    }).then(function () {
      S.playing = null;
      BL.fireflies.playing(null);
      $("near-play").disabled = false;
      setPlayIcon(false);
      S.near = null;
      evaluate();
    });
  }

  /* ---------------------------------------------------------
     Leaving a whisper: your voice, caught in a jar
     --------------------------------------------------------- */
  var JAR_FLIES = null;

  function jarFlies(n) {
    JAR_FLIES = JAR_FLIES || document.querySelectorAll(".jar-ff");
    for (var i = 0; i < JAR_FLIES.length; i++) JAR_FLIES[i].classList.toggle("is-lit", i < n);
  }

  function recState(state) {
    $("rec-sheet").setAttribute("data-state", state);
    $("rec-review").hidden = state !== "review";
    $("rec-btn").setAttribute("aria-label", state === "recording" ? "Stop" : state === "review" ? "Record again" : "Record");
    if (state === "idle") {
      $("rec-fill").style.transform = "scaleY(0)";
      $("rec-level").style.transform = "scale(1)";
      jarFlies(0);
    }
  }

  function setRecHint(text, info) {
    $("rec-hint-text").textContent = text;
    $("rec-hint-info").hidden = !info;
    if (info) $("rec-hint-info").setAttribute("data-info", info);
  }

  function openRecorder() {
    BL.sound.unlock();
    if (!BL.recorder.supported()) { toast("This browser can't record a voice."); return; }
    if (!S.fix) { toast("Wait a moment — I'm still finding where we are."); return; }
    if (S.playing) S.playing.stop();
    S.clip = null;
    recState("idle");
    $("rec-time").textContent = "0:00";
    $("rec-btn").disabled = false;
    setRecHint("Tap the jar and whisper. Up to " + C.MAX_SECONDS + " seconds.", "leave");
    sheet("rec-sheet");
    evaluate();   // asks for the precise GPS while the sheet is up
    BL.whispers.quota().then(function (q) {
      if (q.ok) return;
      $("rec-btn").disabled = true;
      if (q.why === "gap") setRecHint("One a minute. Try again in " + q.waitS + " s.", "limits");
      else setRecHint("That's today's whispers. More tomorrow.", "limits");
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
    if (S.releasing) return;
    if (S.preview) { S.preview.stop(); S.preview = null; }
    if (S.clip) { S.clip = null; recState("idle"); }
    $("rec-btn").disabled = true;
    BL.recorder.start({
      onLevel: function (v) { $("rec-level").style.transform = "scale(" + (0.85 + v * 0.7).toFixed(3) + ")"; },
      onTick: function (s) {
        $("rec-time").textContent = fmtSec(s);
        $("rec-fill").style.transform = "scaleY(" + Math.min(1, s / C.MAX_SECONDS).toFixed(3) + ")";
        jarFlies(1 + Math.floor(s / 3));
        if (s >= C.MAX_SECONDS) finishRec();
      }
    }).then(function (h) {
      S.rec = h;
      $("rec-btn").disabled = false;
      recState("recording");
      jarFlies(1);
      setRecHint("Softly now. Tap the jar to stop.");
    }, function () {
      $("rec-btn").disabled = false;
      setRecHint("I need the microphone to catch a whisper.", "privacy");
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
      setRecHint("Listen back, or let it go here.");
    }, function () { recState("idle"); });
  }

  function cancelRec() {
    if (S.releasing) return;
    if (S.rec) { S.rec.cancel(); S.rec = null; }
    if (S.preview) { S.preview.stop(); S.preview = null; }
    S.clip = null;
    sheet(null);
    evaluate();
  }

  function preview() {
    if (!S.clip) return;
    if (S.preview) { S.preview.stop(); S.preview = null; return; }
    S.preview = BL.sound.play(S.clip.blob, null, function (v) {
      $("rec-level").style.transform = "scale(" + (0.85 + v * 0.7).toFixed(3) + ")";
    });
    S.preview.done.catch(function () {}).then(function () { S.preview = null; });
  }

  function leaveIt() {
    var f = S.fix;
    if (!S.clip || S.releasing) return;
    if (!f || f.acc > C.PIN_ACC_M) {
      setRecHint("I can't pin it — we're too vague here. Step outside a moment.", "lock");
      return;
    }
    if (S.preview) { S.preview.stop(); S.preview = null; }
    $("rec-leave").disabled = true;
    setRecHint("Letting it go…");
    BL.whispers.leave(S.clip, f).then(function (pin) {
      // the lid comes off, the firefly rises out of the sheet; then the
      // sheet goes and it lands on the map where you stand
      S.releasing = true;
      recState("releasing");
      BL.sound.cue("left");
      setTimeout(function () {
        S.releasing = false;
        S.clip = null;
        sheet(null);
        S.pins.push(pin);
        BL.fireflies.release(pin.lat, pin.lon);
        BL.kislap.hop();
        toast("It's out there now. It'll glow here for " + DAYS + " days.");
        evaluate();
      }, 1100);
    }, function (e) {
      if (e.status === "QUOTA") {
        setRecHint(e.quota.why === "gap" ? "One a minute. Try again in " + e.quota.waitS + " s." : "That's today's whispers. More tomorrow.", "limits");
      } else if (e.status === "TOO_BIG") {
        setRecHint("That one's too big to keep. Try a shorter one.");
      } else {
        setRecHint(e instanceof TypeError ? "We're offline. Your whisper is still in the jar; try again." : "It didn't take. Try again in a minute.");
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
      toast(e && e.status === "PERMISSION_DENIED" ? "Already reported." : "Couldn't send the report. Try again.");
    }).then(function () {
      if (BL.whispers.reported(p.id)) S.pins = S.pins.filter(function (x) { return x.id !== p.id; });
      sheet(null);
      S.near = null;
      evaluate();
    });
  }

  /* ---------------------------------------------------------
     The menu: yours, the switches, the version line
     --------------------------------------------------------- */
  function renderMine() {
    var list = BL.whispers.mine(), ul = $("mine-list");
    ul.textContent = "";
    $("mine-empty").hidden = list.length > 0;
    list.forEach(function (m, i) {
      var li = document.createElement("li");
      li.style.animationDelay = (i * 60) + "ms";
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
        }, function () { b.disabled = false; toast("Couldn't erase it. Try again."); });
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
    status("Let me see where we are…", "calm");
    watch(false);
    BL.fire.signIn().catch(function (e) { S.svc = e; status(serviceLine(e), "worried"); });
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
    $("near-play").addEventListener("click", function () { play(false); });
    $("near-up").addEventListener("click", function () { vote(1); });
    $("near-down").addEventListener("click", function () { vote(-1); });
    $("near-report").addEventListener("click", function () { sheet("report-sheet"); });
    $("report-cancel").addEventListener("click", function () { sheet(null); });
    Array.prototype.forEach.call(document.querySelectorAll("[data-reason]"), function (b) {
      b.addEventListener("click", function () { report(b.getAttribute("data-reason")); });
    });
    $("menu-btn").addEventListener("click", function () { renderMine(); sheet("menu-sheet"); });
    $("menu-close").addEventListener("click", function () { sheet(null); });
    $("update-check").addEventListener("click", checkUpdate);
    $("opt-autoplay").addEventListener("click", function () { setOpt("autoplay", !opt("autoplay")); });
    $("opt-night").addEventListener("click", function () { BL.sound.unlock(); setOpt("night", !opt("night")); });
    $("recenter-btn").addEventListener("click", function () { BL.map.recenter(S.fix); });
    $("scrim").addEventListener("click", function () {
      if (openSheet === "rec-sheet") cancelRec();
      else if (openSheet !== "intro") sheet(null);
    });
    BL.map.onFollow(function (on) { $("recenter-btn").hidden = on; });

    // A phone makes no sound until it has been touched; the first touch
    // anywhere wakes the audio, so a warm whisper can play by itself later.
    var wake = function () {
      BL.sound.unlock();
      if (S.started) BL.sound.night(opt("night"));
      document.removeEventListener("pointerdown", wake, true);
    };
    document.addEventListener("pointerdown", wake, true);

    document.addEventListener("visibilitychange", function () {
      if (!S.started) return;
      if (document.hidden) {
        unwatch();
        BL.sound.night(false);
        if (!S.playing) BL.sound.pause();
        return;
      }
      sky();
      BL.sound.night(opt("night"));
      watch(!!S.precise);
      maybeFetch();
    });
    window.addEventListener("online", function () { if (S.started) maybeFetch(true); });
  }

  function boot() {
    sky();
    setInterval(sky, 10 * 60 * 1000);
    BL.kislap.stamp();
    BL.info.init();
    BL.map.init($("map"));
    BL.fireflies.init($("flies"), BL.map.leaflet());
    wire();
    $("opt-autoplay").setAttribute("aria-checked", opt("autoplay") ? "true" : "false");
    $("opt-night").setAttribute("aria-checked", opt("night") ? "true" : "false");
    BL.sound.night(opt("night"));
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
