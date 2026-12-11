/* ARCO — engine.js
 * Tones, pedals, and the bridge to the worklet.
 *
 *   page --(one ordered message per task)--> worklet --> speakers
 *
 * Everything that makes sound runs inside js/dsp-worklet.js on the audio
 * thread: six strings, then the tone, then the pedals, then a limiter. The
 * page only says what should happen. Nothing native sits between the worklet
 * and the output any more: the compressor that used to stand there looked 6 ms
 * ahead before letting anything through, and on an instrument that is 6 ms of
 * lag on every note.
 *
 * Tones or pedals? Both, in two layers. A TONE is the instrument itself and is
 * fixed: how the string is excited and how long it rings, and then either a
 * body (acoustic, piano, bow) or an amp and cab (the electric ones). Most of a
 * tone cannot be a pedal — a piano is a hammer on two detuned strings, not an
 * effect on a guitar — and being fixed, it costs only what it uses. PEDALS go on
 * top: each tone remembers its own board, starts from a sensible one, and
 * every pedal that is off is skipped outright, so "no pedals" is the bare tone
 * at no cost.
 */
window.ARCO = window.ARCO || {};
(function (A) {
  "use strict";

  /* Filters are [type, Hz, Q, dB]; the worklet works out the coefficients for
   * its own sample rate. `level` is the strings into the tone; an amp's `out`
   * is the level after it, matched by ear and by tools/validate.js so that
   * switching tones does not jump in loudness.
   *
   *   second  the second loop: for a piano its second string, for a plucked
   *           string its other plane of motion — cents apart, how much of the
   *           pluck it gets, how loud it is against the first (main), and how
   *           much longer it holds on (hold, 0..1 of the loss taken away)
   *   modes   a body's resonances, [Hz, Q, gain], added to the string
   *   pickup  where an electric's pickup sits, as a share of the string
   *           measured from the bridge: 0.07 is a bridge pickup, 0.2 a neck
   *   click   how loud the pick's tick (or the hammer's thud) is
   *   squeak  how loud a finger sliding on a wound string is, and `wound`
   *           how many strings from the bass are wound */
  var TONES = {
    clean: {
      label: "Clean", note: "glassy, open", accent: "#ffd166",
      exc: 0, sustain: 0.9996, bright: 0.7, level: 0.1535,
      pickRange: [0.05, 0.24], bendRange: 2,
      second: { cents: 0.45, exc: 0.3, mix: 0.5, hold: 0.45 },
      pickup: 0.16, click: 0.6, squeak: 0.8, wound: 3,
      body: [["highpass", 75, 0.7071, 0], ["peaking", 2600, 1.0, 3]],
      amp: { hp: 70, mid: [600, 0.8, -2], gain: 1.4, bias: 0.04, out: 0.59,
        cab: [["peaking", 120, 1.0, 2], ["lowpass", 6800, 0.7071, 0], ["peaking", 2200, 1.0, 1.5]] },
      pedals: { chorus: 0.35, reverb: 0.3 }
    },
    acoustic: {
      label: "Acoustic", note: "spruce and steel", accent: "#ffb454",
      exc: 0, sustain: 0.9993, bright: 0.62, level: 0.2764,
      pickRange: [0.06, 0.28], bendRange: 2,
      second: { cents: 0.6, exc: 0.35, mix: 0.55, hold: 0.5 },
      click: 1, squeak: 1, wound: 4,
      /* A dreadnought's air mode, its top's first bendings, and a little of
       * what is above them. */
      modes: [[98, 16, 0.85], [196, 18, 0.6], [232, 14, 0.35], [405, 20, 0.32], [520, 12, 0.22], [1180, 8, 0.12]],
      body: [["peaking", 100, 1.1, 2], ["peaking", 215, 1.4, 1.5], ["highshelf", 3200, 0.7071, -2]],
      amp: null,
      pedals: { reverb: 0.3 }
    },
    crunch: {
      label: "Crunch", note: "edge of breakup", accent: "#ff9a4d",
      exc: 0, sustain: 0.9995, bright: 0.66, level: 0.2966,
      pickRange: [0.05, 0.26], bendRange: 2,
      second: { cents: 0.4, exc: 0.3, mix: 0.45, hold: 0.35 },
      pickup: 0.07, click: 0.5, squeak: 0.8, wound: 3,
      body: [["highpass", 80, 0.7071, 0]],
      amp: { hp: 100, mid: [800, 0.8, 4], gain: 7, bias: 0.12, out: 0.116,
        cab: [["peaking", 110, 1.2, 3], ["lowpass", 5200, 0.8, 0], ["lowpass", 6500, 0.6, 0], ["peaking", 1800, 1.0, 2]] },
      pedals: { reverb: 0.2 }
    },
    slasher: {
      label: "Slasher", note: "singing lead", accent: "#ff6b45",
      exc: 0, sustain: 0.9997, bright: 0.68, level: 0.2794,
      pickRange: [0.05, 0.26], bendRange: 2,
      second: { cents: 0.4, exc: 0.3, mix: 0.45, hold: 0.4 },
      pickup: 0.2, click: 0.5, squeak: 0.8, wound: 3,
      body: [["highpass", 80, 0.7071, 0]],
      amp: { hp: 110, mid: [900, 0.9, 6], gain: 24, bias: 0.15, out: 0.098,
        cab: [["peaking", 120, 1.0, 3], ["lowpass", 4800, 0.9, 0], ["lowpass", 6200, 0.6, 0], ["peaking", 2400, 1.2, 2]] },
      pedals: { delay: 0.35, reverb: 0.3 }
    },
    metal: {
      label: "Metal", note: "tight and heavy", accent: "#ff4f6e",
      exc: 0, sustain: 0.9996, bright: 0.72, level: 0.2852,
      pickRange: [0.05, 0.24], bendRange: 2,
      second: { cents: 0.35, exc: 0.25, mix: 0.4, hold: 0.3 },
      pickup: 0.065, click: 0.6, squeak: 0.7, wound: 3,
      body: [["highpass", 80, 0.7071, 0]],
      amp: { hp: 160, mid: [1000, 0.7, 5], gain: 50, bias: 0.08, out: 0.144,
        cab: [["lowshelf", 110, 0.7071, 5], ["peaking", 700, 0.8, -6], ["lowpass", 4600, 0.9, 0], ["lowpass", 6000, 0.6, 0]] },
      pedals: { reverb: 0.15 }
    },
    piano: {
      label: "Piano", note: "felt hammers", accent: "#e9e1cc",
      exc: 1, sustain: 0.99975, bright: 0.5, level: 0.2328,
      pickRange: [0.11, 0.14], bendRange: 1,
      second: { cents: 1.1, exc: 1.4, mix: 0.55, main: 0.7, hold: 0 },
      click: 0.5,
      /* The soundboard's lowest few modes, broad and soft. */
      modes: [[92, 6, 0.28], [185, 8, 0.22], [410, 6, 0.16]],
      body: [["highpass", 38, 0.7071, 0], ["peaking", 140, 0.8, 3], ["peaking", 900, 0.7, 1.5], ["highshelf", 4800, 0.7071, -5]],
      amp: null,
      pedals: { reverb: 0.45 }
    },
    bow: {
      label: "Bow", note: "bowed strings", accent: "#6fd0ff", bow: true,
      exc: 0, sustain: 0.9975, bright: 0.5, bowForce: 0.55, level: 0.259,
      pickRange: [0.04, 0.20], bendRange: 1,
      /* A violin's air mode, its two main body modes, and the bridge hill. */
      modes: [[275, 18, 0.7], [460, 22, 0.65], [550, 20, 0.5]],
      body: [["peaking", 275, 1.2, 2], ["peaking", 460, 1.5, 2.5], ["peaking", 3000, 0.8, 5], ["highpass", 140, 0.7071, 0]],
      amp: null,
      pedals: { reverb: 0.5 }
    }
  };
  var TONE_ORDER = ["clean", "acoustic", "crunch", "slasher", "metal", "piano", "bow"];

  /* Signal order, which is also the order they sit in on the board. */
  var PEDALS = {
    wah: { label: "Wah" },
    drive: { label: "Drive" },
    destroy: { label: "Destroy" },
    chorus: { label: "Chorus" },
    trance: { label: "Trance" },
    delay: { label: "Delay" },
    reverb: { label: "Reverb" }
  };
  var PEDAL_ORDER = ["wah", "drive", "destroy", "chorus", "trance", "delay", "reverb"];

  var ctx = null;
  var node = null;
  var ready = false;
  var toneId = "acoustic";
  var tone = TONES.acoustic;
  var board = {};
  var lite = false;
  var energy = [0, 0, 0, 0, 0, 0];

  /* ------------------------------------------------------------ the wire */

  /* Every command a gesture produces goes over as one message, in order, at
   * the end of the task that produced it. A pointer event that hammers on,
   * mutes a neighbour and moves three pitches is one hop to the audio thread
   * rather than five, and nothing can overtake anything else. */
  var queue = [];
  var queued = false;
  var micro = typeof queueMicrotask === "function"
    ? function (f) { queueMicrotask(f); }
    : function (f) { Promise.resolve().then(f); };

  function send(cmd) {
    if (!node) return;
    queue.push(cmd);
    if (!queued) { queued = true; micro(flush); }
  }

  function flush() {
    queued = false;
    if (!queue.length || !node) return;
    var q = queue;
    queue = [];
    node.port.postMessage(q);
  }

  function toneMessage(t) {
    return {
      exc: t.exc, sustain: t.sustain, bright: t.bright, level: t.level,
      bowForce: t.bowForce === undefined ? 0.5 : t.bowForce,
      body: t.body, amp: t.amp, second: t.second || null, modes: t.modes || null,
      pickup: t.pickup || 0, click: t.click || 0, squeak: t.squeak || 0, wound: t.wound || 0
    };
  }

  /* ----------------------------------------------------------------- init */

  function init() {
    if (ctx) return Promise.resolve(ready);
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return Promise.reject(new Error("Web Audio is not available in this browser."));
    /* "interactive" is already the smallest buffer the platform offers; a
     * number below it is rounded up to it. A forced sample rate would only add
     * a resampler, so the hardware's own rate is used. */
    ctx = new AC({ latencyHint: "interactive" });
    if (!ctx.audioWorklet) {
      return Promise.reject(new Error("This browser has no AudioWorklet, which ARCO's string model needs."));
    }

    return ctx.audioWorklet.addModule("js/dsp-worklet.js").then(function () {
      /* The tone, pedals and mode chosen before the first tap travel with
       * the node, so its very first block is already in the right voice. */
      node = new AudioWorkletNode(ctx, "arco-strings", {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        processorOptions: { cmds: [
          { type: "tone", tone: toneMessage(tone) },
          { type: "fx", fx: board },
          { type: "lite", on: lite }
        ] }
      });
      node.port.onmessage = function (e) {
        if (e.data && e.data.type === "energy") energy = e.data.e;
      };
      node.connect(ctx.destination);
      ready = true;
      return true;
    });
  }

  function resume() {
    if (ctx && ctx.state !== "running") return ctx.resume();
    return Promise.resolve();
  }

  /* ------------------------------------------------------- tone and pedals */

  var last = { hz: [0, 0, 0, 0, 0, 0], contact: -1, bright: -1, force: -1 };

  function setTone(id) {
    toneId = TONES[id] ? id : "acoustic";
    tone = TONES[toneId];
    last.contact = last.bright = last.force = -1;
    for (var i = 0; i < 6; i++) last.hz[i] = 0;
    send({ type: "tone", tone: toneMessage(tone) });
    send({ type: "clear" });
  }

  /* b is { pedal: { on, amt } }. */
  function setPedals(b) {
    board = {};
    for (var i = 0; i < PEDAL_ORDER.length; i++) {
      var id = PEDAL_ORDER[i], p = b && b[id];
      board[id] = { on: !!(p && p.on), amt: p && p.amt >= 0 ? Math.min(1, p.amt) : 0.5 };
    }
    send({ type: "fx", fx: board });
  }

  /* Low latency: the pedals are bypassed in the worklet, and the tone stays —
   * it is the instrument, and costs next to nothing. */
  function setLite(on) {
    lite = !!on;
    send({ type: "lite", on: lite });
  }

  /* ------------------------------------------------------------ strings */

  function setFreq(i, hz) {
    hz = Math.max(38, Math.min(4000, hz));
    /* Six strings every frame is a lot of messages for values that mostly
     * sit still. */
    if (Math.abs(hz - last.hz[i]) < 0.01) return;
    last.hz[i] = hz;
    send({ type: "freq", s: i, hz: hz });
  }

  function setBow(i, v, fast) {
    send({ type: "bow", s: i, v: Math.max(0, Math.min(1, v)), fast: !!fast });
  }

  /* pm is a palm mute, 0..1 (above 1 is a chuck): the attack stays, the ring
   * does not. hz, when given, is the pitch the string should be at for this
   * pluck; snap starts it there instead of gliding from wherever it was.
   * delay, in seconds, lands it that much later at an exact sample — a strum's
   * strings are spaced here, not by timers on a busy page. */
  function pluck(i, amp, tn, pm, hz, snap, delay) {
    if (hz > 0) last.hz[i] = Math.max(38, Math.min(4000, hz));
    send({ type: "pluck", s: i, amp: amp, tone: tn, pm: pm || 0, hz: hz || 0, snap: !!snap, delay: delay || 0 });
  }

  function damp(i, amt) { send({ type: "damp", s: i, amt: amt }); }

  /* A finger sliding along string i at v frets a second; 0 when it stops. The
   * worklet stops the squeak by itself if the reports stop coming. */
  var lastSqueak = [0, 0, 0, 0, 0, 0];
  function squeak(i, v) {
    v = v > 0 ? Math.round(v * 4) / 4 : 0;
    if (v === lastSqueak[i] && v === 0) return;
    lastSqueak[i] = v;
    send({ type: "squeak", s: i, v: v });
  }
  function setSpread(n) { send({ type: "spread", n: n }); }
  function clear() { send({ type: "clear" }); }

  /* Percussive hit on the instrument body — triggered by knocking on the phone. */
  function bodyHit(amp) { send({ type: "knock", amp: amp }); }

  /* Continuous controls shared by both hands and the tilt sensors. */
  function setContact(pos01) {
    var r = tone.pickRange;
    var v = r[0] + (r[1] - r[0]) * Math.max(0, Math.min(1, pos01));
    if (Math.abs(v - last.contact) < 0.001) return;
    last.contact = v;
    send({ type: "contact", v: v });
  }

  function setBright(v) {
    v = Math.max(0, Math.min(1, v));
    if (Math.abs(v - last.bright) < 0.002) return;
    last.bright = v;
    send({ type: "bright", v: v });
  }

  function setBowForce(v) {
    v = Math.max(0, Math.min(1, v));
    if (Math.abs(v - last.force) < 0.002) return;
    last.force = v;
    send({ type: "force", v: v });
  }

  /* What the platform says sits between the worklet and the ear, in seconds:
   * the output buffer, and then whatever the device adds (Bluetooth adds a
   * lot). Either can be missing. */
  function latency() {
    if (!ctx) return null;
    var base = typeof ctx.baseLatency === "number" ? ctx.baseLatency : null;
    var out = typeof ctx.outputLatency === "number" ? ctx.outputLatency : null;
    if (base === null && out === null) return null;
    return { base: base || 0, output: out || 0, total: (base || 0) + (out || 0) };
  }

  A.engine = {
    TONES: TONES,
    TONE_ORDER: TONE_ORDER,
    PEDALS: PEDALS,
    PEDAL_ORDER: PEDAL_ORDER,
    init: init,
    resume: resume,
    isReady: function () { return ready; },
    context: function () { return ctx; },
    setTone: setTone,
    tone: function () { return toneId; },
    preset: function () { return tone; },
    setPedals: setPedals,
    setLite: setLite,
    setFreq: setFreq,
    setBow: setBow,
    pluck: pluck,
    damp: damp,
    squeak: squeak,
    /* For tools/validate.js and the calibration scripts: the tone as the
     * worklet receives it. */
    toneMessage: toneMessage,
    setSpread: setSpread,
    clear: clear,
    bodyHit: bodyHit,
    setContact: setContact,
    setBright: setBright,
    setBowForce: setBowForce,
    latency: latency,
    energy: function () { return energy; },
    /* The node that feeds the speakers — for metering and level checks. */
    output: function () { return node; }
  };
})(window.ARCO);
