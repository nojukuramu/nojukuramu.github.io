/* ============================================================
   Bulong — the sound of the place

   A whisper is played back as if it were hanging in the air where it was
   left: a little room around it (a short reverb, built from noise here
   rather than shipped as a file), faded in rather than switched on. And
   three small synthesized cues — something near, something found, something
   left — so the app can be used with the phone in a pocket. Nothing here is
   a file; every sound is a few oscillators.

   One AudioContext for the whole app, created on the first tap, because a
   phone will not let a page make a sound before somebody has touched it.
   ============================================================ */
BL.sound = (function () {
  "use strict";

  var ac = null, room = null, master = null;

  function ctx() {
    if (ac) { if (ac.state === "suspended") ac.resume(); return ac; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = 0.9;
    master.connect(ac.destination);
    room = ac.createConvolver();
    room.buffer = impulse(ac, 2.4, 2.8);
    var wet = ac.createGain();
    wet.gain.value = 0.32;
    room.connect(wet);
    wet.connect(master);
    return ac;
  }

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
    // two notes rising: it opened
    found: function (t) { tone(659.3, t, 1.2, 0.06); tone(987.8, t + 0.14, 1.8, 0.05); tone(1318.5, t + 0.28, 2.2, 0.03); },
    // falling and soft: it is left behind you now
    left: function (t) { tone(987.8, t, 1.2, 0.05); tone(739.99, t + 0.16, 1.6, 0.045); tone(493.9, t + 0.32, 2.4, 0.04); }
  };

  function cue(name) {
    var a = ctx();
    if (!a || !CUES[name]) return;
    try { CUES[name](a.currentTime + 0.02); } catch (e) {}
    if (navigator.vibrate && name !== "left") { try { navigator.vibrate(name === "found" ? [18, 60, 18] : 12); } catch (e) {} }
  }

  /* Play a clip through the room. Returns {stop, done: Promise}. */
  function play(blob, onProgress) {
    var a = ctx();
    var url = URL.createObjectURL(blob);
    var el = new Audio();
    el.src = url;
    el.preload = "auto";
    var g = null;
    if (a) {
      try {
        var src = a.createMediaElementSource(el);
        g = a.createGain();
        g.gain.setValueAtTime(0.0001, a.currentTime);
        g.gain.exponentialRampToValueAtTime(1, a.currentTime + 0.6);
        src.connect(g);
        g.connect(master);
        g.connect(room);
      } catch (e) { g = null; }
    }
    var timer = setInterval(function () {
      if (onProgress && el.duration && isFinite(el.duration)) onProgress(el.currentTime / el.duration);
    }, 120);
    var done = new Promise(function (resolve, reject) {
      el.onended = function () { resolve(); };
      el.onerror = function () { reject(new Error("unplayable")); };
    }).then(function () { clearInterval(timer); URL.revokeObjectURL(url); },
            function (e) { clearInterval(timer); URL.revokeObjectURL(url); throw e; });
    var p = el.play();
    if (p && p.catch) p.catch(function () {});
    return {
      done: done,
      stop: function () {
        try { el.pause(); } catch (e) {}
        clearInterval(timer);
        if (el.onended) el.onended();
      }
    };
  }

  function canPlay(mime) {
    try { return new Audio().canPlayType(String(mime).split(";")[0]) !== ""; } catch (e) { return true; }
  }

  return { unlock: ctx, cue: cue, play: play, canPlay: canPlay };
})();
