/* ============================================================
   Bulong — the sound of the place

   A whisper is played as if it hung in the air where it was left: a small
   room around it (a reverb built from noise here, not shipped as a file),
   faded in rather than switched on. Three synthesized cues — near, found,
   left — so the phone can stay in a pocket. And, if you want it, the night
   itself: crickets and a low wind, very quiet, which duck out of the way
   while somebody is speaking. Nothing here is a file; every sound is a
   few oscillators and some noise.

   Playback decodes the clip into the AudioContext rather than using an
   <audio> element, because that is what lets a warm whisper start by itself
   when you walk into it: a phone will let a running AudioContext make sound
   without a fresh tap, where it would refuse a new media element. If the
   browser cannot decode the format, the element is the fallback (and then
   the whisper waits for a tap).

   One AudioContext for the app, created on the first touch, because no
   phone lets a page make a sound before somebody has touched it.
   ============================================================ */
BL.sound = (function () {
  "use strict";

  var ac = null, room = null, master = null, voiceBus = null;
  var night = null;                 // {gain, timer, noise}
  var nightWanted = false;

  function ctx() {
    if (ac) { if (ac.state === "suspended") { try { ac.resume(); } catch (e) {} } return ac; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = 0.9;
    master.connect(ac.destination);
    room = ac.createConvolver();
    room.buffer = impulse(ac, 2.6, 2.6);
    var wet = ac.createGain();
    wet.gain.value = 0.3;
    room.connect(wet);
    wet.connect(master);
    voiceBus = ac.createGain();
    voiceBus.connect(master);
    voiceBus.connect(room);
    if (nightWanted) startNight();
    return ac;
  }

  function ready() { return !!(ac && ac.state === "running"); }

  /* Decaying stereo noise: what a room sounds like after a clap. */
  function impulse(a, seconds, decay) {
    var len = Math.floor(a.sampleRate * seconds), b = a.createBuffer(2, len, a.sampleRate);
    for (var c = 0; c < 2; c++) {
      var d = b.getChannelData(c);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return b;
  }

  function tone(freq, at, dur, gain, type) {
    var a = ctx(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain();
    o.type = type || "sine";
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g);
    g.connect(master);
    g.connect(room);
    o.start(at);
    o.stop(at + dur + 0.05);
  }

  var CUES = {
    // a single high glint: there is one within reach
    near: function (t) { tone(1318.5, t, 1.6, 0.05); tone(1975.5, t + 0.09, 1.4, 0.025); },
    // two notes rising, like a music box: it opened
    found: function (t) { tone(659.3, t, 1.2, 0.06); tone(987.8, t + 0.14, 1.8, 0.05); tone(1318.5, t + 0.28, 2.2, 0.03); },
    // falling and soft: it is left behind you now
    left: function (t) { tone(987.8, t, 1.2, 0.05); tone(739.99, t + 0.16, 1.6, 0.045); tone(493.9, t + 0.32, 2.4, 0.04); },
    // one small bell, for a vote
    tick: function (t) { tone(1567.98, t, 0.9, 0.035); }
  };

  function cue(name) {
    var a = ctx();
    if (!a || !CUES[name]) return;
    try { CUES[name](a.currentTime + 0.02); } catch (e) {}
    if (navigator.vibrate && (name === "near" || name === "found")) {
      try { navigator.vibrate(name === "found" ? [18, 60, 18] : 12); } catch (e) {}
    }
  }

  /* ---------------------------------------------------------
     Night: crickets and wind
     --------------------------------------------------------- */
  function startNight() {
    if (night || !ac) return;
    var g = ac.createGain();
    g.gain.setValueAtTime(0.0001, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(1, ac.currentTime + 3);     // fades in
    g.connect(master);
    // wind: brown noise, low-passed, breathing slowly
    var len = ac.sampleRate * 4, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0), lastV = 0;
    for (var i = 0; i < len; i++) { lastV = (lastV + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = lastV * 3.2; }
    var noise = ac.createBufferSource();
    noise.buffer = buf; noise.loop = true;
    var lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 380;
    var wg = ac.createGain(); wg.gain.value = 0.018;
    var lfo = ac.createOscillator(), lg = ac.createGain();
    lfo.frequency.value = 0.07; lg.gain.value = 0.012;
    lfo.connect(lg); lg.connect(wg.gain);
    noise.connect(lp); lp.connect(wg); wg.connect(g);
    noise.start(); lfo.start();
    night = { gain: g, noise: noise, lfo: lfo, timer: 0 };
    (function chirp() {
      if (!night) return;
      var t = ac.currentTime + 0.05, f = 4300 + Math.random() * 600;
      var pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
      var cg = ac.createGain();
      cg.gain.value = 0;
      if (pan) { pan.pan.value = Math.random() * 1.6 - 0.8; cg.connect(pan); pan.connect(g); } else cg.connect(g);
      var o = ac.createOscillator(); o.frequency.value = f; o.connect(cg);
      var amp = 0.004 + Math.random() * 0.006, pulses = 2 + Math.floor(Math.random() * 3);
      for (var p = 0; p < pulses; p++) {
        var s = t + p * 0.055;
        cg.gain.setValueAtTime(0, s);
        cg.gain.linearRampToValueAtTime(amp, s + 0.012);
        cg.gain.linearRampToValueAtTime(0, s + 0.04);
      }
      o.start(t); o.stop(t + pulses * 0.055 + 0.05);
      night.timer = setTimeout(chirp, 350 + Math.random() * 1400);
    })();
  }

  function stopNight() {
    if (!night) return;
    var n = night; night = null;
    clearTimeout(n.timer);
    try {
      n.gain.gain.setTargetAtTime(0.0001, ac.currentTime, 0.4);
      setTimeout(function () { try { n.noise.stop(); n.lfo.stop(); n.gain.disconnect(); } catch (e) {} }, 1600);
    } catch (e) {}
  }

  function setNight(on) {
    nightWanted = !!on;
    if (!ac) return;
    on ? startNight() : stopNight();
  }

  function duck(on) {
    if (!night || !ac) return;
    night.gain.gain.setTargetAtTime(on ? 0.15 : 1, ac.currentTime, 0.35);
  }

  /* ---------------------------------------------------------
     Playing a clip. Returns {done, stop}. onProgress(0..1) and
     onLevel(0..1) are called while it plays.
     --------------------------------------------------------- */
  function play(blob, onProgress, onLevel) {
    var a = ctx();
    var stopped = false, finish, fail, stopper = function () {};
    var done = new Promise(function (res, rej) { finish = res; fail = rej; });
    var timer = 0;
    function cleanup() { clearInterval(timer); duck(false); }
    done.then(cleanup, cleanup);
    duck(true);

    function viaElement() {
      var url = URL.createObjectURL(blob), el = new Audio();
      el.src = url;
      var an = null, buf = null;
      if (a) {
        try {
          var src = a.createMediaElementSource(el), g = a.createGain();
          an = a.createAnalyser(); an.fftSize = 256; buf = new Uint8Array(an.fftSize);
          g.gain.setValueAtTime(0.0001, a.currentTime);
          g.gain.exponentialRampToValueAtTime(1, a.currentTime + 0.6);
          src.connect(g); g.connect(an); an.connect(voiceBus);
        } catch (e) { an = null; }
      }
      timer = setInterval(function () {
        if (onProgress && el.duration && isFinite(el.duration)) onProgress(el.currentTime / el.duration);
        if (onLevel && an) onLevel(rms(an, buf));
      }, 60);
      el.onended = function () { URL.revokeObjectURL(url); finish(); };
      el.onerror = function () { URL.revokeObjectURL(url); fail(new Error("unplayable")); };
      stopper = function () { try { el.pause(); } catch (e) {} URL.revokeObjectURL(url); finish(); };
      var p = el.play();
      if (p && p.catch) p.catch(function (e) { fail(e && e.name === "NotAllowedError" ? Object.assign(new Error("blocked"), { blocked: true }) : new Error("unplayable")); });
    }

    if (!a) { viaElement(); }
    else {
      blob.arrayBuffer().then(function (ab) {
        return new Promise(function (res, rej) {
          // the callback form, for Safari versions without the promise one
          var r = a.decodeAudioData(ab, res, rej);
          if (r && r.then) r.then(res, rej);
        });
      }).then(function (audio) {
        if (stopped) { finish(); return; }
        if (a.state !== "running") { fail(Object.assign(new Error("blocked"), { blocked: true })); return; }
        var src = a.createBufferSource(), g = a.createGain(), an = a.createAnalyser(), buf;
        an.fftSize = 256; buf = new Uint8Array(an.fftSize);
        src.buffer = audio;
        g.gain.setValueAtTime(0.0001, a.currentTime);
        g.gain.exponentialRampToValueAtTime(1, a.currentTime + 0.6);
        src.connect(g); g.connect(an); an.connect(voiceBus);
        var t0 = a.currentTime;
        src.onended = function () { finish(); };
        stopper = function () {
          // fade out instead of a click
          try { g.gain.setTargetAtTime(0.0001, a.currentTime, 0.08); src.stop(a.currentTime + 0.3); } catch (e) {}
        };
        timer = setInterval(function () {
          if (onProgress) onProgress(Math.min(1, (a.currentTime - t0) / audio.duration));
          if (onLevel) onLevel(rms(an, buf));
        }, 60);
        src.start();
      }, function () { if (!stopped) viaElement(); else finish(); });
    }

    return {
      done: done,
      stop: function () { stopped = true; stopper(); }
    };
  }

  function rms(an, buf) {
    an.getByteTimeDomainData(buf);
    var s = 0;
    for (var i = 0; i < buf.length; i++) { var v = (buf[i] - 128) / 128; s += v * v; }
    return Math.min(1, Math.sqrt(s / buf.length) * 4);
  }

  function canPlay(mime) {
    try { return new Audio().canPlayType(String(mime).split(";")[0]) !== ""; } catch (e) { return true; }
  }

  return {
    unlock: ctx, ready: ready, cue: cue, play: play, canPlay: canPlay,
    night: setNight, nightOn: function () { return !!night; },
    pause: function () { if (ac && ac.state === "running" && !night) { try { ac.suspend(); } catch (e) {} } }
  };
})();
