/* ARCO — dsp-worklet.js
 *
 * The whole instrument, from string to speaker, in one AudioWorklet. Nothing
 * native sits between this node and the output: the body, the amp, the pedals
 * and the limiter are all in here, in one loop. A graph of native nodes cost
 * latency where it was least visible — a DynamicsCompressorNode looks 6 ms
 * ahead before it lets anything through — and a ConvolverNode for the room was
 * the most expensive thing running, all of it to sound one plucked string.
 *
 *   six strings -> tone (body, or pedals into an amp and cab) -> pedals -> limiter
 *
 * The strings are digital waveguides: a pair of delay lines split at a contact
 * point (the pick, bow or hammer position), a damping filter at the bridge and
 * a hard reflection at the nut. Feed the loop a noise burst and it is plucked,
 * a felt pulse and it is struck, a bow-friction nonlinearity and it is bowed.
 * Nothing here is a sample, which is why bends, slides and double-stops behave.
 *
 * What makes it sound like a string and not a synth, beyond the loop itself:
 *   - the delays are read with cubic interpolation, so a note is as bright as
 *     its bridge says, not duller or brighter depending on its pitch;
 *   - a second, slightly detuned loop is the string swinging the other way —
 *     the quick first decay and the long, slowly beating tail of a real one;
 *   - an acoustic body is a handful of resonant modes, not an EQ curve;
 *   - an electric string is heard through a pickup at one place on it, whose
 *     comb is most of what an electric guitar sounds like;
 *   - and the hands make noise: the pick ticks, a finger squeaks along a
 *     wound string, and a pick on a ringing string stops it before it plucks.
 *
 * Bow friction follows the Smith / STK bowed-string model: the difference
 * between bow velocity and string velocity goes through a sharply peaked
 * friction curve, so the string sticks to the bow and then slips (Helmholtz
 * motion). Stop moving your thumb and the note genuinely dies.
 *
 * Everything arrives as messages, in order, through the port. Pitch used to be
 * an AudioParam and plucks a message, and the two could land a render quantum
 * apart, which needed a hand-off between them; one ordered channel cannot
 * disagree with itself.
 */

var NUM_STRINGS = 6;
var MIN_FREQ = 38;
var MAX_FREQ = 4000;
/* The excitation is written in musical 0..1 terms at the call sites; this is
 * what turns that into an amplitude the waveguide rings at. Tuned so a hard
 * pluck and a fast bow stroke land at roughly the same loudness. */
var EXC_GAIN = 10;
/* A felt pulse carries far less energy than a noise burst of the same height,
 * so the hammer needs more of it to sound as loud as a pick. */
var HAMMER_GAIN = 4;
/* A string quieter than this is inaudible under anything else, so it stops
 * costing anything: its loop is cleared and skipped until something wakes it. */
var SLEEP_PEAK = 2e-4;
/* The pickup's view of the string is a short history of what reached the
 * bridge: a quarter of the longest period fits with room to spare. */
var PK_LEN = 1024;
/* How loud the hands are against the strings they play. */
var CLICK_PICK = 0.55;
var CLICK_THUD = 0.9;
var SQUEAK_GAIN = 0.05;

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

/* ------------------------------------------------------------ delay line */

/* A power-of-two length, so every wrap in the loop is a mask instead of a
 * compare: the string loop reads twelve samples a step, and the branches were
 * costing more than the arithmetic. */
function Delay(max) {
  var n = 16;
  while (n < max) n <<= 1;
  this.buf = new Float32Array(n);
  this.max = n;
  this.w = 0;
}
Delay.prototype.clear = function () { this.buf.fill(0); this.w = 0; };

/* ---------------------------------------------------------------- filters */

/* RBJ biquad, transposed direct form II. Coefficients are worked out here
 * rather than sent, so they are always right for this context's sample rate. */
function Biquad() { this.b0 = 1; this.b1 = 0; this.b2 = 0; this.a1 = 0; this.a2 = 0; this.z1 = 0; this.z2 = 0; }
Biquad.prototype.set = function (type, f, Q, gainDb, sr) {
  f = clamp(f, 10, sr * 0.45);
  Q = Q > 0 ? Q : 0.7071;
  var w = 2 * Math.PI * f / sr, cs = Math.cos(w), sn = Math.sin(w);
  var alpha = sn / (2 * Q);
  var A = Math.pow(10, (gainDb || 0) / 40);
  var b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0, sq;
  if (type === "lowpass") { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; a0 = 1 + alpha; a1 = -2 * cs; a2 = 1 - alpha; }
  else if (type === "highpass") { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; a0 = 1 + alpha; a1 = -2 * cs; a2 = 1 - alpha; }
  else if (type === "bandpass") { b0 = alpha; b1 = 0; b2 = -alpha; a0 = 1 + alpha; a1 = -2 * cs; a2 = 1 - alpha; }
  else if (type === "peaking") { b0 = 1 + alpha * A; b1 = -2 * cs; b2 = 1 - alpha * A; a0 = 1 + alpha / A; a1 = -2 * cs; a2 = 1 - alpha / A; }
  else if (type === "lowshelf") {
    sq = 2 * Math.sqrt(A) * alpha;
    b0 = A * ((A + 1) - (A - 1) * cs + sq); b1 = 2 * A * ((A - 1) - (A + 1) * cs); b2 = A * ((A + 1) - (A - 1) * cs - sq);
    a0 = (A + 1) + (A - 1) * cs + sq; a1 = -2 * ((A - 1) + (A + 1) * cs); a2 = (A + 1) + (A - 1) * cs - sq;
  } else if (type === "highshelf") {
    sq = 2 * Math.sqrt(A) * alpha;
    b0 = A * ((A + 1) + (A - 1) * cs + sq); b1 = -2 * A * ((A - 1) + (A + 1) * cs); b2 = A * ((A + 1) + (A - 1) * cs - sq);
    a0 = (A + 1) - (A - 1) * cs + sq; a1 = 2 * ((A - 1) - (A + 1) * cs); a2 = (A + 1) - (A - 1) * cs - sq;
  }
  this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
};
Biquad.prototype.reset = function () { this.z1 = this.z2 = 0; };
Biquad.prototype.run = function (buf, n) {
  var b0 = this.b0, b1 = this.b1, b2 = this.b2, a1 = this.a1, a2 = this.a2, z1 = this.z1, z2 = this.z2;
  for (var i = 0; i < n; i++) {
    var x = buf[i], y = b0 * x + z1;
    z1 = b1 * x - a1 * y + z2;
    z2 = b2 * x - a2 * y;
    buf[i] = y;
  }
  /* A filter fed silence decays toward denormals, which are slow on some
   * chips; anything this small is zero anyway. */
  this.z1 = (z1 > 1e-20 || z1 < -1e-20) ? z1 : 0;
  this.z2 = (z2 > 1e-20 || z2 < -1e-20) ? z2 : 0;
};
Biquad.prototype.tick = function (x) {
  var y = this.b0 * x + this.z1;
  this.z1 = this.b1 * x - this.a1 * y + this.z2;
  this.z2 = this.b2 * x - this.a2 * y;
  return y;
};

function scaleBuf(b, k) { for (var i = 0; i < b.length; i++) b[i] *= k; }

function chain(specs, sr) {
  var out = [];
  for (var i = 0; specs && i < specs.length; i++) {
    var q = new Biquad();
    q.set(specs[i][0], specs[i][1], specs[i][2], specs[i][3], sr);
    out.push(q);
  }
  return out;
}

/* tanh with first-order antiderivative anti-aliasing. A plain waveshaper at
 * 48 kHz folds every harmonic above Nyquist back down as an inharmonic fizz;
 * taking the slope of the antiderivative between samples removes most of it
 * for the cost of an exp and a log, with no oversampling and no added latency
 * beyond half a sample. */
var LN2 = Math.LN2;
function lnCosh(x) { var a = x < 0 ? -x : x; return a + Math.log1p(Math.exp(-2 * a)) - LN2; }
function Shaper() { this.x1 = 0; this.F1 = 0; }
Shaper.prototype.reset = function () { this.x1 = 0; this.F1 = 0; };
Shaper.prototype.tick = function (x) {
  var F = lnCosh(x), d = x - this.x1, y;
  if (d > 1e-6 || d < -1e-6) y = (F - this.F1) / d;
  else y = Math.tanh(0.5 * (x + this.x1));
  this.x1 = x;
  this.F1 = F;
  return y;
};

/* --------------------------------------------------------------- a string */

function StringVoice(sr) {
  var max = Math.ceil(sr / MIN_FREQ) + 8;
  this.sr = sr;
  this.neck = new Delay(max);
  this.bridge = new Delay(max);
  this.uni = new Delay(max);   // the second string of a piano's unison pair

  this.lp = 0;          // bridge damping filter state
  this.ulp = 0;
  this.dc1 = 0;         // DC blocker
  this.dc2 = 0;

  this.pending = null;  // a pluck waiting for its moment
  this.exc = 0;         // excitation samples left
  this.excLen = 1;
  this.excAmp = 0;
  this.excLp = 0;
  this.excA = 0.5;
  this.excKind = 0;     // 0 pick, 1 hammer

  this.gain = 1;        // mute envelope
  this.gainTarget = 1;
  this.loop = 1;        // extra loss per round trip: a palm on the strings, or a mute
  this.dark = 0;        // extra bridge damping for a palm mute, 0..1

  this.freq = 220;      // where the pitch is going
  this.freqSmooth = 220;
  this.bow = 0;         // bow velocity, smoothed here rather than by AudioParam automation
  this.bowTarget = 0;
  this.bowK = 0.005;

  this.energy = 0;      // cheap RMS follower, reported back to the page
  this.sq = 0;          // this quantum's sum of squares
  this.peak = 0;
  this.quiet = 0;       // quanta in a row below SLEEP_PEAK
  this.asleep = true;

  this.pk = new Float32Array(PK_LEN);   // what reached the bridge, for the pickup
  this.pkw = 0;

  this.ck = 0;          // pick tick or hammer thud: samples left
  this.ckA = 0;         // its level, decaying
  this.ckDec = 0.99;
  this.ckHp = 0.1;      // one-pole coefficients: the high-pass's corner, the low-pass's
  this.ckLp = 0.5;
  this.ckh = 0;
  this.ckl = 0;

  this.sqT = 0;         // finger squeak: target level, from how fast the finger slides
  this.sqA = 0;
  this.sqHz = 600;      // the winding rate the finger crosses
  this.sqPh = 0;
  this.sqAt = 0;        // quanta since the last report of the slide
  this.sqBp = new Biquad();
}

StringVoice.prototype.sleep = function () {
  this.neck.clear();
  this.bridge.clear();
  this.uni.clear();
  this.pk.fill(0);
  this.lp = this.ulp = this.dc1 = this.dc2 = 0;
  this.exc = 0;
  this.ck = 0; this.ckh = this.ckl = 0;
  this.sqA = this.sqT = 0; this.sqBp.reset();
  this.energy = 0;
  this.quiet = 0;
  this.asleep = true;
};

StringVoice.prototype.wake = function () {
  if (!this.asleep) return;
  this.asleep = false;
  this.quiet = 0;
  /* A silent string has no pitch to glide from. */
  this.freqSmooth = this.freq;
};

/* Loss per round trip that makes a string die in `tau` seconds whatever its
 * pitch. A fixed per-trip loss would stop a high e in a blink and let a low E
 * hum on, because the low string makes far fewer trips a second — which is the
 * opposite of how a palm on the strings behaves. */
function lossFor(freq, tau) {
  return Math.exp(-1 / (Math.max(MIN_FREQ, freq) * Math.max(0.012, tau)));
}

StringVoice.prototype.startPluck = function (p, kind, tn) {
  var freq = this.freq;
  /* A silent string has no pitch to glide from, so start it in tune. So does
   * a fresh attack: a pick on a new fret is that fret at once. A hammer-on
   * keeps the glide, which is the sound of it. */
  if (this.energy < 0.004 || p.snap || this.asleep) this.freqSmooth = freq;
  /* A pick landing on a string that is still ringing pins it before it lets
   * go, so most of the old vibration is gone by the time the new one starts.
   * Adding the new pluck on top instead made every quick repeat louder than
   * the last, and a fast strum pattern climb until the limiter caught it. */
  if (!this.asleep && p.snap && kind === 0 && this.energy > 0.002) {
    scaleBuf(this.neck.buf, 0.42); scaleBuf(this.bridge.buf, 0.42); scaleBuf(this.uni.buf, 0.42);
    this.lp *= 0.42; this.ulp *= 0.42;
  }
  /* A fresh attack starts at full level; a hammer-on or a chord change on a
   * string that was being let go glides back up, or the step would click. */
  if (p.snap || this.asleep) this.gain = 1;
  this.asleep = false;
  this.quiet = 0;
  this.gainTarget = 1;
  this.loop = 1;
  this.dark = 0;

  /* The plectrum's own tick, or the felt's thud — the hand, not the string.
   * Only on a real attack, and scaled by how hard and how bright it was. A
   * hammer-on gets the fingertip's softer knock on the fingerboard instead. */
  var clickAmt = tn ? tn.click : 0;
  if (clickAmt > 0 && !p.snap && kind === 0 && p.amp > 0.06) {
    this.ck = Math.round(this.sr * 0.012);
    this.ckA = p.amp * clickAmt * 0.5;
    this.ckDec = Math.exp(-1 / (0.0025 * this.sr));
    this.ckHp = 1 - Math.exp(-2 * Math.PI * 150 / this.sr);
    this.ckLp = 1 - Math.exp(-2 * Math.PI * 900 / this.sr);
  } else if (clickAmt > 0 && p.snap && p.amp > 0.04) {
    var sr = this.sr;
    if (kind === 1) {
      this.ck = Math.round(sr * 0.03);
      this.ckA = p.amp * clickAmt * CLICK_THUD;
      this.ckDec = Math.exp(-1 / (0.006 * sr));
      this.ckHp = 1 - Math.exp(-2 * Math.PI * 40 / sr);
      this.ckLp = 1 - Math.exp(-2 * Math.PI * 320 / sr);
    } else {
      this.ck = Math.round(sr * 0.008);
      this.ckA = p.amp * clickAmt * CLICK_PICK * (0.55 + 0.9 * p.tone) * (p.pm > 0 ? 0.6 : 1);
      this.ckDec = Math.exp(-1 / (0.0011 * sr));
      this.ckHp = 1 - Math.exp(-2 * Math.PI * 1400 / sr);
      this.ckLp = 1 - Math.exp(-2 * Math.PI * (2600 + 5200 * p.tone) / sr);
    }
  }

  var period = this.sr / Math.max(MIN_FREQ, freq);
  this.excKind = kind;
  if (kind === 1) {
    /* A felt hammer: a smooth pulse that stays on the string longer when it
     * is struck softly, which is most of why a soft piano note is darker. */
    var ms = clamp(2.6 - 5 * p.amp, 0.7, 2.6) * 0.001;
    this.excLen = Math.max(6, Math.min(this.sr * ms, period * 0.5)) | 0;
    this.excA = 0.12 + 0.55 * p.tone;
  } else {
    /* One period of shaped noise is the classic Karplus-Strong excitation.
     * Capped so low notes do not get a smeared, unfocused attack. */
    this.excLen = Math.max(8, Math.min(period, this.sr * 0.018)) | 0;
    this.excA = 0.15 + 0.8 * p.tone;
  }
  this.exc = this.excLen;
  this.excAmp = p.amp;
  this.excLp = 0;
  /* Palm mute: the side of the hand on the strings at the bridge. The attack
   * survives, the highs go at once, and the note is gone in a fraction of a
   * second — the chug riffs are built from. Above 1 it is a chuck: barely a
   * note at all. */
  if (p.pm > 0) {
    this.loop = lossFor(freq, 0.36 - 0.28 * p.pm);
    this.dark = Math.min(1, p.pm);
  }
};

/* A mute is a hand arriving on a string, so it bleeds energy out of the loop
 * as well as turning the output down. Output gain alone left the string
 * vibrating underneath and let it bloom back the moment anything touched it. */
StringVoice.prototype.damp = function (amt) {
  this.gainTarget = 1 - 0.98 * amt;
  this.loop = amt > 0 ? lossFor(this.freqSmooth, 0.03 + 0.3 * (1 - amt)) : 1;
  if (amt <= 0) this.dark = 0;
};

/* Bow friction curve. `slope` rises as bow force falls, so a light bow slips
 * easily and a heavy bow grips. Clipped at 1 = fully stuck to the hair. */
function friction(dv, slope) {
  var s = Math.abs(dv * slope) + 0.75;
  var s2 = s * s;
  var f = 1 / (s2 * s2);
  return f > 1 ? 1 : f;
}

/* ------------------------------------------------------------------ pedals */

/* Each pedal fades in and out over 20 ms instead of switching, so a knob or a
 * stomp never clicks, and while it is fully off it is skipped: a pedalboard of
 * nothing costs nothing. */
function Fade() { this.on = false; this.mix = 0; this.amt = 0.5; this.amtT = 0.5; this.used = false; }

/* Envelope-following wah: the harder you play, the further the filter opens.
 * A Chamberlin state-variable filter, which is cheap and stays stable across
 * the whole sweep at this sample rate. */
function Wah(sr) { this.sr = sr; this.ch = [{ low: 0, band: 0, env: 0 }, { low: 0, band: 0, env: 0 }]; }
Wah.prototype.reset = function () { for (var c = 0; c < 2; c++) { var s = this.ch[c]; s.low = s.band = s.env = 0; } };
Wah.prototype.run = function (buf, n, c, amt, mix) {
  var s = this.ch[c], sr = this.sr;
  var atk = 1 - Math.exp(-1 / (0.002 * sr)), rel = 1 - Math.exp(-1 / (0.13 * sr));
  var sens = 0.6 + 4.4 * amt, q = 0.3, k = 2 * Math.PI / sr;
  var low = s.low, band = s.band, env = s.env;
  for (var i = 0; i < n; i++) {
    var x = buf[i], a = x < 0 ? -x : x;
    env += (a > env ? atk : rel) * (a - env);
    var pos = env * sens; if (pos > 1) pos = 1;
    var f = k * 360 * Math.exp(pos * 1.85);
    low += f * band;
    var high = x - low - q * band;
    band += f * high;
    var y = band * 1.05 + x * 0.12;
    buf[i] = x + (y - x) * mix;
  }
  s.low = low; s.band = band; s.env = env;
};

/* Overdrive: a mid hump before the clipper, a tone filter after it — the
 * green-box recipe — so it thickens instead of fizzing. */
function Drive(sr) {
  this.sr = sr;
  this.ch = [0, 1].map(function () {
    var pre = new Biquad(); pre.set("peaking", 720, 0.7, 8, sr);
    var lowcut = new Biquad(); lowcut.set("highpass", 90, 0.7071, 0, sr);
    var post = new Biquad(); post.set("lowpass", 4200, 0.7071, 0, sr);
    return { pre: pre, lowcut: lowcut, post: post, sh: new Shaper() };
  });
}
Drive.prototype.reset = function () { this.ch.forEach(function (c) { c.pre.reset(); c.lowcut.reset(); c.post.reset(); c.sh.reset(); }); };
Drive.prototype.run = function (buf, n, c, amt, mix) {
  var s = this.ch[c], g = 2.5 + 55 * amt * amt, out = 0.102 / (0.5 + 0.5 * amt);
  for (var i = 0; i < n; i++) {
    var x = buf[i];
    var y = s.post.tick(s.sh.tick(g * s.pre.tick(s.lowcut.tick(x)))) * out;
    buf[i] = x + (y - x) * mix;
  }
};

/* Destroy: fuzz, then fewer samples, then fewer bits. Turned up, a guitar
 * becomes an eight-bit game console arguing with a broken radio. */
function Destroy(sr) { this.sr = sr; this.ch = [{ n: 0, held: 0, lp: 0 }, { n: 0, held: 0, lp: 0 }]; }
Destroy.prototype.reset = function () { for (var c = 0; c < 2; c++) { this.ch[c].n = 0; this.ch[c].held = 0; this.ch[c].lp = 0; } };
Destroy.prototype.run = function (buf, n, c, amt, mix) {
  var s = this.ch[c];
  var hold = 1 + Math.round(amt * 11 * (this.sr / 48000));
  var levels = Math.pow(2, 9 - 6.5 * amt);
  var g = 2 + 16 * amt, out = 0.16;
  var lpk = 1 - Math.exp(-2 * Math.PI * 7000 / this.sr);
  for (var i = 0; i < n; i++) {
    var x = buf[i];
    if (++s.n >= hold) {
      s.n = 0;
      var f = Math.tanh(g * x);
      s.held = Math.round(f * levels) / levels;
    }
    s.lp += (s.held - s.lp) * lpk;
    var y = s.lp * out;
    buf[i] = x + (y - x) * mix;
  }
};

/* Chorus: two short delays swaying a quarter-cycle apart, one per side. */
function Chorus(sr) {
  this.sr = sr;
  this.len = Math.ceil(sr * 0.045) + 4;
  this.bl = new Float32Array(this.len);
  this.br = new Float32Array(this.len);
  this.w = 0;
  this.ph = 0;
}
Chorus.prototype.reset = function () { this.bl.fill(0); this.br.fill(0); this.w = 0; };
Chorus.prototype.run = function (L, R, n, amt, mix) {
  var sr = this.sr, len = this.len, bl = this.bl, br = this.br, w = this.w, ph = this.ph;
  var inc = 2 * Math.PI * 0.85 / sr;
  var base = 0.0115 * sr, depth = (0.0018 + 0.0042 * amt) * sr;
  var wet = (0.42 + 0.3 * amt) * mix, dry = 1 - 0.18 * mix;
  for (var i = 0; i < n; i++) {
    var xl = L[i], xr = R[i];
    bl[w] = xl; br[w] = xr;
    ph += inc; if (ph > 6.283185307179586) ph -= 6.283185307179586;
    var dl = base + depth * Math.sin(ph), dr = base + depth * Math.cos(ph);
    var rp = w - dl; if (rp < 0) rp += len;
    var i0 = rp | 0, fr = rp - i0, i1 = i0 + 1 === len ? 0 : i0 + 1;
    var yl = bl[i0] + (bl[i1] - bl[i0]) * fr;
    rp = w - dr; if (rp < 0) rp += len;
    i0 = rp | 0; fr = rp - i0; i1 = i0 + 1 === len ? 0 : i0 + 1;
    var yr = br[i0] + (br[i1] - br[i0]) * fr;
    L[i] = xl * dry + yr * wet;
    R[i] = xr * dry + yl * wet;
    w = w + 1 === len ? 0 : w + 1;
  }
  this.w = w; this.ph = ph;
};

/* Trance: a sixteenth-note gate in a fixed pattern, the chopped pad of a
 * trance record. It restarts on the first note after a silence, so the
 * pattern lines up with the playing instead of with whenever it was switched
 * on. */
var TRANCE_STEPS = [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1];
function Trance(sr) { this.sr = sr; this.pos = 0; this.g = 1; }
Trance.prototype.reset = function () { this.pos = 0; this.g = 1; };
Trance.prototype.restart = function () { this.pos = 0; };
Trance.prototype.run = function (L, R, n, amt, mix) {
  var step = this.sr * 60 / 138 / 4;
  var atk = 1 - Math.exp(-1 / (0.0025 * this.sr)), rel = 1 - Math.exp(-1 / (0.012 * this.sr));
  var depth = (0.55 + 0.45 * amt) * mix;
  var pos = this.pos, g = this.g, total = step * 16;
  for (var i = 0; i < n; i++) {
    var k = (pos / step) | 0, inStep = pos - k * step;
    var open = TRANCE_STEPS[k] === 1 && inStep < step * 0.68;
    var t = open ? 1 : 0;
    g += (t > g ? atk : rel) * (t - g);
    var m = 1 - depth * (1 - g);
    L[i] *= m; R[i] *= m;
    pos += 1; if (pos >= total) pos -= total;
  }
  this.pos = pos; this.g = g;
};

/* Echo: ping-pong, darker on every repeat like tape. */
function Echo(sr) {
  this.sr = sr;
  this.len = Math.ceil(sr * 0.8) + 4;
  this.bl = new Float32Array(this.len);
  this.br = new Float32Array(this.len);
  this.w = 0; this.lpl = 0; this.lpr = 0;
}
Echo.prototype.reset = function () { this.bl.fill(0); this.br.fill(0); this.w = 0; this.lpl = this.lpr = 0; };
Echo.prototype.run = function (L, R, n, amt, mix) {
  var len = this.len, bl = this.bl, br = this.br, w = this.w;
  var d = Math.round(this.sr * 0.34);
  var fb = 0.26 + 0.38 * amt, wet = (0.2 + 0.3 * amt) * mix;
  var k = 1 - Math.exp(-2 * Math.PI * 3200 / this.sr);
  var lpl = this.lpl, lpr = this.lpr;
  for (var i = 0; i < n; i++) {
    var r = w - d; if (r < 0) r += len;
    var yl = bl[r], yr = br[r];
    lpl += (yl - lpl) * k; lpr += (yr - lpr) * k;
    bl[w] = (L[i] + R[i]) * 0.5 + lpr * fb;
    br[w] = lpl * fb;
    L[i] += yl * wet;
    R[i] += yr * wet;
    w = w + 1 === len ? 0 : w + 1;
  }
  this.w = w;
  this.lpl = (lpl > 1e-20 || lpl < -1e-20) ? lpl : 0;
  this.lpr = (lpr > 1e-20 || lpr < -1e-20) ? lpr : 0;
};

/* Reverb: Freeverb — eight damped combs into four allpasses a side. Cheap,
 * dense, and a fraction of what a convolution room cost. */
var COMBS = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
var ALLPASSES = [556, 441, 341, 225];
function Verb(sr) {
  var k = sr / 44100;
  function side(spread) {
    return {
      c: COMBS.map(function (t) { return { b: new Float32Array(Math.round((t + spread) * k)), i: 0, f: 0 }; }),
      a: ALLPASSES.map(function (t) { return { b: new Float32Array(Math.round((t + spread) * k)), i: 0 }; })
    };
  }
  this.l = side(0);
  this.r = side(23);
}
Verb.prototype.reset = function () {
  var sides = [this.l, this.r];
  for (var k = 0; k < 2; k++) {
    var s = sides[k], i;
    for (i = 0; i < s.c.length; i++) { s.c[i].b.fill(0); s.c[i].i = 0; s.c[i].f = 0; }
    for (i = 0; i < s.a.length; i++) { s.a[i].b.fill(0); s.a[i].i = 0; }
  }
};
function verbSide(s, x, fb, d1, d2) {
  var out = 0, c, i, y;
  for (i = 0; i < 8; i++) {
    c = s.c[i];
    y = c.b[c.i];
    c.f = y * d2 + c.f * d1;
    c.b[c.i] = x + c.f * fb;
    if (++c.i >= c.b.length) c.i = 0;
    out += y;
  }
  for (i = 0; i < 4; i++) {
    var a = s.a[i];
    var bo = a.b[a.i];
    a.b[a.i] = out + bo * 0.5;
    if (++a.i >= a.b.length) a.i = 0;
    out = bo - out;
  }
  return out;
}
Verb.prototype.run = function (L, R, n, amt, mix) {
  var fb = 0.78 + 0.17 * amt, d1 = 0.32 - 0.12 * amt, d2 = 1 - d1;
  var wet = (0.1 + 0.32 * amt) * mix;
  for (var i = 0; i < n; i++) {
    var x = (L[i] + R[i]) * 0.015;
    L[i] += verbSide(this.l, x, fb, d1, d2) * wet;
    R[i] += verbSide(this.r, x, fb, d1, d2) * wet;
  }
  /* Same denormal guard as the biquads, on the combs' damping state. */
  for (var c = 0; c < 8; c++) {
    if (this.l.c[c].f < 1e-20 && this.l.c[c].f > -1e-20) this.l.c[c].f = 0;
    if (this.r.c[c].f < 1e-20 && this.r.c[c].f > -1e-20) this.r.c[c].f = 0;
  }
};

/* An acoustic body: its strongest modes — the air in the box, the top
 * plate's first bendings — as resonators added to the string's own sound.
 * An EQ curve only says which notes are louder; a resonance keeps ringing
 * after the string has moved on, which is what wood sounds like. */
function modeBank(specs, sr) {
  var out = [];
  for (var i = 0; specs && i < specs.length; i++) {
    var q = new Biquad();
    q.set("bandpass", specs[i][0], specs[i][1], 0, sr);
    out.push({ q: q, g: +specs[i][2] || 0 });
  }
  return out;
}
function runModes(buf, n, modes) {
  var m = modes.length;
  for (var i = 0; i < n; i++) {
    var x = buf[i], y = x;
    for (var k = 0; k < m; k++) y += modes[k].q.tick(x) * modes[k].g;
    buf[i] = y;
  }
  for (var j = 0; j < m; j++) {
    var q = modes[j].q;
    if (q.z1 < 1e-20 && q.z1 > -1e-20) q.z1 = 0;
    if (q.z2 < 1e-20 && q.z2 > -1e-20) q.z2 = 0;
  }
}

var PEDAL_ORDER = ["wah", "drive", "destroy", "chorus", "trance", "delay", "reverb"];
var PRE_PEDALS = ["wah", "drive", "destroy"];
var POST_PEDALS = ["chorus", "trance", "delay", "reverb"];

/* ---------------------------------------------------------------- the node */

class ArcoProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() { return []; }

  constructor(options) {
    super();
    var sr = this.sr = sampleRate;
    this.voices = [];
    for (var i = 0; i < NUM_STRINGS; i++) this.voices.push(new StringVoice(sr));
    this.alive = true;
    this.frame = 0;
    /* How many strings the current layout plays. The stereo spread is laid
     * across those, so the arc's four strings still span left to right
     * instead of bunching on the bass side of a six-string field. */
    this.spread = NUM_STRINGS;

    /* k-rate controls, smoothed per quantum the way setTargetAtTime used to. */
    this.pos = 0.12; this.posT = 0.12;
    this.bright = 0.6; this.brightT = 0.6;
    this.force = 0.5; this.forceT = 0.5;

    this.tone = null;
    this.setTone({ exc: 0, sustain: 0.9993, bright: 0.62, bowForce: 0.5, level: 0.25, unison: 0, mono: false, body: [], amp: null });

    this.fx = {};
    this.fxFade = {};
    this.fxUnit = {
      wah: new Wah(sr), drive: new Drive(sr), destroy: new Destroy(sr),
      chorus: new Chorus(sr), trance: new Trance(sr), delay: new Echo(sr), reverb: new Verb(sr)
    };
    for (var p = 0; p < PEDAL_ORDER.length; p++) this.fxFade[PEDAL_ORDER[p]] = new Fade();
    this.lite = false;

    this.knock = { t: -1, amp: 0, bp: new Biquad(), lp: new Biquad() };
    this.knock.lp.set("lowpass", 2600, 0.7071, 0, sr);

    /* The limiter: peak-following, no lookahead. A lookahead is a delay. */
    this.lim = 0;
    this.limAtk = 1 - Math.exp(-1 / (0.0008 * sr));
    this.limRel = 1 - Math.exp(-1 / (0.15 * sr));

    this.glide = 1 - Math.exp(-1 / (0.0052 * sr));
    this.bowFast = 1 - Math.exp(-1 / (0.004 * sr));
    this.bowSlow = 1 - Math.exp(-1 / (0.02 * sr));

    this.M = new Float32Array(128);
    this.idle = 0;          // quanta in a row with nothing sounding
    this.chainIdle = true;  // everything after the strings is cleared and skipped
    this.wasSilent = true;
    this._report = { type: "energy", e: new Array(NUM_STRINGS).fill(0) };

    this.port.onmessage = (e) => {
      var d = e.data;
      if (!d) return;
      if (Array.isArray(d)) { for (var k = 0; k < d.length; k++) this.cmd(d[k]); }
      else this.cmd(d);
    };

    /* The starting tone, pedals and mode come with the node itself rather
     * than as a message: a message is delivered whenever this thread next
     * gets to it, which can be after the first blocks have already played
     * in the default voice. */
    var init = options && options.processorOptions && options.processorOptions.cmds;
    if (init) for (var c = 0; c < init.length; c++) this.cmd(init[c]);
  }

  cmd(d) {
    var v = this.voices[d.s];
    switch (d.type) {
      case "pluck":
        if (!v) return;
        if (d.hz > 0) v.freq = clamp(d.hz, MIN_FREQ, MAX_FREQ);
        /* A pluck may be due a few milliseconds from now: a strum's strings
         * land at exact sample offsets here, where a timer on the page would
         * have smeared them by however busy the page was. */
        v.pending = { amp: d.amp, tone: d.tone === undefined ? 0.5 : d.tone, pm: d.pm || 0, snap: !!d.snap,
          wait: Math.max(0, Math.round((d.delay || 0) * this.sr)) };
        if (this.wasSilent && this.fxFade.trance.mix > 0) this.fxUnit.trance.restart();
        this.wasSilent = false;
        this.chainIdle = false;
        break;
      case "damp":
        if (!v) return;
        /* A hand on the string also cancels a strum note that had not landed
         * yet — lifting within a few milliseconds of a tap must stay silent. */
        if (d.amt > 0) v.pending = null;
        v.damp(d.amt);
        break;
      case "freq":
        if (v) v.freq = clamp(d.hz, MIN_FREQ, MAX_FREQ);
        break;
      case "squeak":
        /* A finger sliding along a wound string: the windings it crosses per
         * second are the squeak's pitch. Only wound strings squeak, and only
         * on a tone that has them. */
        if (!v || this.tone.squeak <= 0 || d.s >= this.tone.wound) return;
        var rate = clamp(+d.v || 0, 0, 40);
        v.sqT = rate > 0.6 ? Math.min(1, (rate - 0.6) / 9) * this.tone.squeak : 0;
        v.sqHz = clamp(170 + 105 * rate, 170, 4200);
        v.sqAt = 0;
        if (v.sqT > 0) { v.wake(); this.chainIdle = false; this.wasSilent = false; }
        break;
      case "bow":
        if (!v) return;
        v.bowTarget = clamp(d.v, 0, 1);
        v.bowK = d.fast ? this.bowFast : this.bowSlow;
        if (v.bowTarget > 0) { v.wake(); this.chainIdle = false; this.wasSilent = false; }
        break;
      case "contact": this.posT = clamp(d.v, 0.02, 0.45); break;
      case "bright": this.brightT = clamp(d.v, 0, 1); break;
      case "force": this.forceT = clamp(d.v, 0, 1); break;
      case "tone": this.setTone(d.tone); break;
      case "fx": this.setFx(d.fx); break;
      case "lite":
        this.lite = !!d.on;
        if (this.lite) this.resetFx(true);
        break;
      case "knock":
        this.knock.t = 0;
        this.knock.amp = clamp(d.amp, 0, 1);
        this.knock.bp.set("bandpass", 150 + Math.random() * 60, 2.2, 0, this.sr);
        this.chainIdle = false;
        break;
      case "spread": this.spread = clamp(d.n | 0, 2, NUM_STRINGS); break;
      case "clear":
        for (var k = 0; k < NUM_STRINGS; k++) { this.voices[k].pending = null; this.voices[k].bowTarget = 0; this.voices[k].bow = 0; this.voices[k].sleep(); }
        break;
      case "stop": this.alive = false; break;
    }
  }

  /* A tone is the instrument itself: how the string is excited and how long
   * it rings, then either a body (the box an acoustic string sings through)
   * or an amp and cab. It is fixed, not built from pedals, so it costs only
   * what it uses. */
  setTone(t) {
    var sr = this.sr;
    /* The second loop: a piano's second string, or a plucked string's other
     * plane of motion — the same thing to the waveguide, set up differently. */
    var u = t.second || null;
    var sus = clamp(+t.sustain || 0.9993, 0.9, 0.99995);
    this.tone = {
      exc: t.exc | 0,
      sustain: sus,
      level: clamp(+t.level || 0.25, 0, 2),
      mono: !!t.mono,
      uni: !!u,
      uRatio: u ? Math.pow(2, -(+u.cents || 0) / 1200) : 1,
      uExc: u ? +u.exc || 0 : 0,
      uMix: u ? +u.mix || 0 : 0,
      mMix: u ? (u.main === undefined ? 1 : +u.main) : 1,
      uSus: u ? clamp(1 - (1 - sus) * (1 - clamp(+u.hold || 0, 0, 0.95)), 0.9, 0.99995) : sus,
      pickup: clamp(+t.pickup || 0, 0, 0.3),
      click: clamp(+t.click || 0, 0, 2),
      squeak: clamp(+t.squeak || 0, 0, 2),
      wound: clamp(t.wound | 0, 0, 6)
    };
    this.brightT = this.bright = clamp(+t.bright || 0.6, 0, 1);
    this.forceT = this.force = clamp(t.bowForce === undefined ? 0.5 : +t.bowForce, 0, 1);
    this.bodyL = chain(t.body, sr);
    this.bodyR = chain(t.body, sr);
    this.modesL = modeBank(t.modes, sr);
    this.modesR = modeBank(t.modes, sr);
    var a = t.amp;
    this.amp = a ? {
      pre: chain([["highpass", a.hp || 80, 0.7071, 0], ["peaking", a.mid[0], a.mid[1], a.mid[2]]], sr),
      gain: +a.gain || 1,
      bias: +a.bias || 0,
      off: Math.tanh(+a.bias || 0),
      sh: new Shaper(),
      dc1: 0, dc2: 0,
      cab: chain(a.cab, sr),
      out: +a.out || 0.5
    } : null;
    this.tone.mono = this.tone.mono || !!this.amp;
  }

  setFx(fx) {
    for (var i = 0; i < PEDAL_ORDER.length; i++) {
      var id = PEDAL_ORDER[i], f = fx && fx[id], fade = this.fxFade[id];
      fade.on = !!(f && f.on);
      if (f && f.amt >= 0) fade.amtT = clamp(+f.amt, 0, 1);
    }
  }

  resetFx(all) {
    for (var i = 0; i < PEDAL_ORDER.length; i++) {
      var id = PEDAL_ORDER[i];
      if (all) this.fxFade[id].mix = 0;
      if (all || this.fxFade[id].mix === 0) this.fxUnit[id].reset();
    }
  }

  resetChain() {
    var i;
    for (i = 0; i < this.bodyL.length; i++) { this.bodyL[i].reset(); this.bodyR[i].reset(); }
    for (i = 0; i < this.modesL.length; i++) { this.modesL[i].q.reset(); this.modesR[i].q.reset(); }
    if (this.amp) {
      this.amp.sh.reset(); this.amp.dc1 = this.amp.dc2 = 0;
      for (i = 0; i < this.amp.pre.length; i++) this.amp.pre[i].reset();
      for (i = 0; i < this.amp.cab.length; i++) this.amp.cab[i].reset();
    }
    for (i = 0; i < PEDAL_ORDER.length; i++) this.fxUnit[PEDAL_ORDER[i]].reset();
    this.knock.bp.reset(); this.knock.lp.reset();
    this.lim = 0;
  }

  /* One string over samples [i0, i1) of this quantum. Everything the loop
   * touches is pulled into locals first: this runs six times per quantum,
   * 375 quanta a second, on the audio thread. */
  renderString(v, s, i0, i1, out, outR, mono, gL, gR, lpc, tau, pos, slope, sus, level) {
    var sr = this.sr, glide = this.glide, tn = this.tone;
    var nb = v.neck.buf, bb = v.bridge.buf, ub = v.uni.buf, max = v.neck.max, MK = max - 1;
    var nw = v.neck.w, bw = v.bridge.w, uw = v.uni.w;
    var fs = v.freqSmooth, ft = v.freq, lp = v.lp, ulp = v.ulp, dc1 = v.dc1, dc2 = v.dc2;
    var gain = v.gain, gainT = v.gainTarget, loop = v.loop;
    var bow = v.bow, bowT = v.bowTarget, bowK = v.bowK;
    var exc = v.exc, excLen = v.excLen, excAmp = v.excAmp, excLp = v.excLp, excA = v.excA, kind = v.excKind;
    var uni = tn.uni, uRatio = tn.uRatio, uExc = tn.uExc, uMix = tn.uMix, mMix = tn.mMix;
    var uSus = tn.uSus / sus;
    var pkf = tn.pickup, pb = v.pk, pw = v.pkw, PKM = PK_LEN - 1;
    var ck = v.ck, ckA = v.ckA, ckDec = v.ckDec, ckHp = v.ckHp, ckLp = v.ckLp, ckh = v.ckh, ckl = v.ckl;
    /* The squeak: a buzz at the winding rate, in a band of noise around it.
     * Its filter is retuned once per quantum; a finger does not change speed
     * faster than that. */
    var sqA = v.sqA, sqT = v.sqT, squeaking = sqT > 0 || sqA > 1e-4, sqPh = v.sqPh, sqInc = v.sqHz / sr, sqBp = v.sqBp;
    /* Friction noise has nothing to ring on: it stops nearly as fast as the
     * finger does. */
    var sqUp = 1 - Math.exp(-1 / (0.012 * sr)), sqDown = 1 - Math.exp(-1 / (0.02 * sr));
    if (squeaking) sqBp.set("bandpass", v.sqHz, 2.4, 0, sr);
    var sq = 0, peak = v.peak;
    var ri = 0, rf = 0, ym = 0, y0 = 0, y1 = 0, y2 = 0;

    for (var i = i0; i < i1; i++) {
      /* Glide toward the target pitch. Instant jumps would click the delay
       * lines; this also gives slides and vibrato their smear. */
      fs += (ft - fs) * glide;
      /* The loop is the two delays plus the bridge filter's own delay, so the
       * filter's share comes off the delays. Leaving it in is what made every
       * note flat, and the higher the note the flatter. Two samples is the
       * least a cubic read can look back. */
      var total = sr / fs - tau;
      var dn = total * pos; if (dn < 2) dn = 2;
      var db = total - dn; if (db < 2) db = 2;

      /* Both delays are read with a cubic (third-order Lagrange). Linear
       * interpolation, which this replaces, is a lowpass whose depth depends
       * on the fraction: every note had its own extra dullness, and the
       * highest notes, with the shortest loops, the most. Written out inline:
       * as a function call it doubled the cost of the whole loop. */
      var rp = bw - db; if (rp < 0) rp += max;
      ri = rp | 0; rf = rp - ri;
      ym = bb[(ri - 1) & MK]; y0 = bb[ri]; y1 = bb[(ri + 1) & MK]; y2 = bb[(ri + 2) & MK];
      var bridgeOut = (((((y2 - ym) * 0.1666666667 + 0.5 * (y0 - y1)) * rf + (0.5 * (ym + y1) - y0)) * rf +
        (y1 - ym * 0.3333333333 - y0 * 0.5 - y2 * 0.1666666667)) * rf) + y0;
      rp = nw - dn; if (rp < 0) rp += max;
      ri = rp | 0; rf = rp - ri;
      ym = nb[(ri - 1) & MK]; y0 = nb[ri]; y1 = nb[(ri + 1) & MK]; y2 = nb[(ri + 2) & MK];
      var neckOut = (((((y2 - ym) * 0.1666666667 + 0.5 * (y0 - y1)) * rf + (0.5 * (ym + y1) - y0)) * rf +
        (y1 - ym * 0.3333333333 - y0 * 0.5 - y2 * 0.1666666667)) * rf) + y0;

      gain += (gainT - gain) * 0.0009;
      /* Bridge: one-pole lowpass, phase-inverted reflection, slight loss. */
      lp = bridgeOut + lpc * (lp - bridgeOut);
      var refl = sus * (0.9 + 0.1 * gain) * loop;
      var bridgeRefl = -lp * refl;
      var nutRefl = -neckOut * 0.9995;

      var drive = 0;
      bow += (bowT - bow) * bowK;
      if (bow > 0.0008) {
        var dv = bow - (bridgeRefl + nutRefl);
        drive += dv * friction(dv, slope);
      }
      var e = 0;
      if (exc > 0) {
        var t = exc / excLen;
        if (kind === 1) {
          var ph = Math.sin(Math.PI * (1 - t));
          excLp += (ph * ph + (Math.random() * 2 - 1) * 0.1 - excLp) * excA;
          e = excLp * excAmp * HAMMER_GAIN;
        } else {
          /* Darker pick tone = more lowpass on the excitation burst. */
          excLp += (Math.random() * 2 - 1 - excLp) * excA;
          e = excLp * excAmp * t * t * EXC_GAIN;
        }
        exc--;
        drive += e;
      }

      nb[nw] = bridgeRefl + drive; nw = (nw + 1) & MK;
      bb[bw] = nutRefl + drive; bw = (bw + 1) & MK;

      var y = bridgeOut;
      if (uni) {
        /* The second loop: a piano's second string a hair apart, or the same
         * string swinging in its other plane, which the bridge holds on to
         * less — the long tail under the first decay, beating slowly. */
        var ud = total * uRatio + tau * (uRatio - 1); if (ud < 2) ud = 2;
        rp = uw - ud; if (rp < 0) rp += max;
        ri = rp | 0; rf = rp - ri;
        ym = ub[(ri - 1) & MK]; y0 = ub[ri]; y1 = ub[(ri + 1) & MK]; y2 = ub[(ri + 2) & MK];
        var uo = (((((y2 - ym) * 0.1666666667 + 0.5 * (y0 - y1)) * rf + (0.5 * (ym + y1) - y0)) * rf +
          (y1 - ym * 0.3333333333 - y0 * 0.5 - y2 * 0.1666666667)) * rf) + y0;
        ulp = uo + lpc * (ulp - uo);
        ub[uw] = ulp * refl * uSus * 0.9995 + e * uExc; uw = (uw + 1) & MK;
        y = y * mMix + uo * uMix;
      }

      if (pkf > 0) {
        /* A pickup sits a short way up the string from the bridge and hears
         * the wave go past twice, once each way, the second time inverted:
         * a comb that makes the bridge pickup thin and biting and the neck
         * pickup round. */
        pb[pw] = y;
        var dp = pkf * sr / fs; if (dp < 1) dp = 1;
        var rq = pw - dp; if (rq < 0) rq += PK_LEN;
        var qi = rq | 0, qf = rq - qi, qj = (qi + 1) & PKM;
        var yp = pb[qi] + (pb[qj] - pb[qi]) * qf;
        pw = (pw + 1) & PKM;
        y = y - 0.92 * yp;
      }

      /* DC blocker — the friction nonlinearity and the hammer both leak offset. */
      var yd = y - dc1 + 0.995 * dc2;
      dc1 = y; dc2 = yd;
      yd *= gain;

      if (ck > 0) {
        var nz = Math.random() * 2 - 1;
        ckh += (nz - ckh) * ckHp;
        ckl += ((nz - ckh) - ckl) * ckLp;
        yd += ckl * ckA;
        ckA *= ckDec;
        ck--;
      }
      if (squeaking) {
        sqA += (sqT - sqA) * (sqT > sqA ? sqUp : sqDown);
        sqPh += sqInc; if (sqPh >= 1) sqPh -= 1;
        var buzz = (sqPh < 0.5 ? 4 * sqPh - 1 : 3 - 4 * sqPh) * 0.6 + (Math.random() * 2 - 1);
        yd += sqBp.tick(buzz) * sqA * SQUEAK_GAIN;
      }

      sq += yd * yd;
      var a = yd < 0 ? -yd : yd; if (a > peak) peak = a;

      var o = yd * level;
      if (mono) out[i] += o;
      else { out[i] += o * gL; outR[i] += o * gR; }
    }

    v.neck.w = nw; v.bridge.w = bw; v.uni.w = uw; v.pkw = pw;
    v.freqSmooth = fs; v.lp = lp; v.ulp = ulp; v.dc1 = dc1; v.dc2 = dc2;
    v.gain = gain; v.bow = bow;
    v.exc = exc; v.excLp = excLp;
    v.ck = ck; v.ckA = ckA; v.ckh = ckh; v.ckl = ckl;
    v.sqA = sqA < 1e-5 && sqT <= 0 ? 0 : sqA; v.sqPh = sqPh;
    if (squeaking) {
      if (sqBp.z1 < 1e-20 && sqBp.z1 > -1e-20) sqBp.z1 = 0;
      if (sqBp.z2 < 1e-20 && sqBp.z2 > -1e-20) sqBp.z2 = 0;
    }
    v.sq += sq; v.peak = peak;
  }

  process(inputs, outputs) {
    var out = outputs[0];
    var L = out[0], R = out[1] || out[0];
    var n = L.length, sr = this.sr;
    if (this.M.length < n) this.M = new Float32Array(n);
    var M = this.M;
    var tone = this.tone, mono = tone.mono;

    var kq = 1 - Math.exp(-n / (0.03 * sr));
    this.pos += (this.posT - this.pos) * kq;
    this.bright += (this.brightT - this.bright) * kq;
    this.force += (this.forceT - this.force) * kq;

    /* Bridge damping: brighter = less high-frequency loss per round trip. */
    var lpBase = 0.62 - 0.5 * this.bright; if (lpBase < 0.04) lpBase = 0.04;
    /* Light bow -> high slope -> slips; heavy bow -> low slope -> grips. */
    var slope = 5.0 - 4.0 * this.force;

    if (mono) M.fill(0, 0, n);
    var awake = 0;
    for (var s = 0; s < NUM_STRINGS; s++) {
      var v = this.voices[s];
      var startAt = -1;
      if (v.pending) {
        if (v.pending.wait >= n) v.pending.wait -= n;
        else startAt = v.pending.wait;
      }
      if (v.asleep && startAt < 0) continue;
      awake++;

      /* Pan the low strings left and the high strings right for a little width. */
      var pan = Math.min(1, (s / (this.spread - 1)) * 2 - 1) * 0.8;
      var gL = Math.cos((pan * 0.5 + 0.5) * Math.PI / 2);
      var gR = Math.sin((pan * 0.5 + 0.5) * Math.PI / 2);
      v.sq = 0; v.peak = 0;

      var dst = mono ? M : L;
      if (startAt >= 0) {
        if (startAt > 0 && !v.asleep) this.renderString(v, s, 0, startAt, dst, R, mono, gL, gR, this.lpcOf(v, lpBase), this.tauOf(v, lpBase), this.pos, slope, tone.sustain, tone.level);
        v.startPluck(v.pending, tone.exc, tone);
        v.pending = null;
        this.renderString(v, s, startAt, n, dst, R, mono, gL, gR, this.lpcOf(v, lpBase), this.tauOf(v, lpBase), this.pos, slope, tone.sustain, tone.level);
      } else {
        this.renderString(v, s, 0, n, dst, R, mono, gL, gR, this.lpcOf(v, lpBase), this.tauOf(v, lpBase), this.pos, slope, tone.sustain, tone.level);
      }

      var rms = Math.sqrt(v.sq / n);
      v.energy += (rms - v.energy) * 0.5;
      /* A squeak needs a steady stream of reports while the finger slides;
       * if they stop, the finger stopped. */
      if (v.sqT > 0 && ++v.sqAt > 12) v.sqT = 0;
      if (v.exc <= 0 && v.ck <= 0 && !v.pending && v.bowTarget <= 0 && v.bow < 1e-4 && v.sqT <= 0 && v.sqA < 1e-4 && v.peak < SLEEP_PEAK) {
        if (++v.quiet > 3) v.sleep();
      } else {
        v.quiet = 0;
      }
    }

    var kn = this.knock, knocking = kn.t >= 0;
    if (!awake && !knocking) {
      this.wasSilent = true;
      if (this.chainIdle) { this.report(true); return this.alive; }
    }

    /* ---- the tone ---- */
    var i, id, f, u;
    var liveFx = !this.lite;
    if (mono) {
      for (i = 0; i < this.bodyL.length; i++) this.bodyL[i].run(M, n);
      if (this.modesL.length) runModes(M, n, this.modesL);
      if (liveFx) this.runPre(M, n, 0);
      if (this.amp) this.runAmp(M, n);
      for (i = 0; i < n; i++) { L[i] = M[i]; R[i] = M[i]; }
    } else {
      for (i = 0; i < this.bodyL.length; i++) { this.bodyL[i].run(L, n); this.bodyR[i].run(R, n); }
      if (this.modesL.length) { runModes(L, n, this.modesL); runModes(R, n, this.modesR); }
      if (liveFx) { this.runPre(L, n, 0); this.runPre(R, n, 1); }
    }

    /* A knock on the back of the phone is a knock on the body. */
    if (knocking) {
      var kt = kn.t, ka = kn.amp * 0.7;
      for (i = 0; i < n; i++, kt++) {
        var tt = kt / sr;
        var env = tt < 0.004 ? tt / 0.004 : Math.exp(-(tt - 0.004) / 0.042);
        var k = kn.lp.tick(kn.bp.tick(Math.random() * 2 - 1)) * env * ka * 6;
        L[i] += k; R[i] += k;
      }
      kn.t = kt / sr > 0.4 ? -1 : kt;
    }

    /* ---- the pedals after the amp ---- */
    if (liveFx) {
      for (var p = 0; p < POST_PEDALS.length; p++) {
        id = POST_PEDALS[p]; f = this.fxFade[id]; u = this.fxUnit[id];
        if (!this.step(id, n)) continue;
        u.run(L, R, n, f.amt, f.mix);
      }
    }

    /* ---- the limiter ---- */
    var lim = this.lim, atk = this.limAtk, rel = this.limRel, thr = 0.5, peakOut = 0;
    for (i = 0; i < n; i++) {
      var l = L[i], r = R[i];
      var al = l < 0 ? -l : l, ar = r < 0 ? -r : r, a = al > ar ? al : ar;
      lim += (a > lim ? atk : rel) * (a - lim);
      var g = lim > thr ? Math.pow(thr / lim, 0.875) : 1;
      g *= 1.6;
      l *= g; r *= g;
      /* Whatever slips past the follower is rounded off rather than clipped. */
      if (l > 0.9 || l < -0.9) l = (l > 0 ? 1 : -1) * (0.9 + 0.09 * Math.tanh(((l > 0 ? l : -l) - 0.9) / 0.09));
      if (r > 0.9 || r < -0.9) r = (r > 0 ? 1 : -1) * (0.9 + 0.09 * Math.tanh(((r > 0 ? r : -r) - 0.9) / 0.09));
      L[i] = l; R[i] = r;
      if (a > peakOut) peakOut = a;
    }
    this.lim = lim < 1e-20 ? 0 : lim;

    /* Nothing playing and the tails have died: clear everything after the
     * strings once and stop running it, until the next note. */
    if (!awake && !knocking && peakOut < 1e-5) {
      if (++this.idle > 12) { this.resetChain(); this.chainIdle = true; this.idle = 0; this.report(true); return this.alive; }
    } else {
      this.idle = 0;
    }
    this.report(false);
    return this.alive;
  }

  lpcOf(v, lpBase) { return lpBase + (0.93 - lpBase) * 0.75 * v.dark; }

  /* Phase delay of the bridge's one-pole lowpass at the note's frequency:
   * exactly how many samples it adds to the loop. */
  tauOf(v, lpBase) {
    var c = this.lpcOf(v, lpBase);
    var w = 2 * Math.PI * clamp(v.freq, MIN_FREQ, MAX_FREQ) / this.sr;
    return Math.atan2(c * Math.sin(w), 1 - c * Math.cos(w)) / w;
  }

  /* Advance a pedal's fade once per quantum. False once it is fully off —
   * and the first time it gets there its delays are emptied, so switching it
   * back on never replays an echo from before. */
  step(id, n) {
    var f = this.fxFade[id];
    var target = f.on ? 1 : 0;
    if (f.mix === 0 && target === 0) {
      if (f.used) { this.fxUnit[id].reset(); f.used = false; }
      return false;
    }
    f.used = true;
    var d = n / (0.02 * this.sr);
    f.mix = target > f.mix ? Math.min(1, f.mix + d) : Math.max(0, f.mix - d);
    f.amt += (f.amtT - f.amt) * 0.25;
    return true;
  }

  /* The pedals before the amp. On a stereo tone each side has its own; the
   * fade is stepped once, by the left side. */
  runPre(buf, n, c) {
    for (var p = 0; p < PRE_PEDALS.length; p++) {
      var id = PRE_PEDALS[p], f = this.fxFade[id];
      if (c === 0) { if (!this.step(id, n)) continue; }
      else if (f.mix === 0) continue;
      this.fxUnit[id].run(buf, n, c, f.amt, f.mix);
    }
  }

  runAmp(buf, n) {
    var a = this.amp, i;
    for (i = 0; i < a.pre.length; i++) a.pre[i].run(buf, n);
    var g = a.gain, b = a.bias, off = a.off, sh = a.sh, dc1 = a.dc1, dc2 = a.dc2;
    for (i = 0; i < n; i++) {
      var y = sh.tick(g * buf[i] + b) - off;
      var yd = y - dc1 + 0.995 * dc2;
      dc1 = y; dc2 = yd;
      buf[i] = yd;
    }
    a.dc1 = dc1; a.dc2 = dc2;
    for (i = 0; i < a.cab.length; i++) a.cab[i].run(buf, n);
    var o = a.out;
    for (i = 0; i < n; i++) buf[i] *= o;
  }

  report(idle) {
    this.frame++;
    if (idle) {
      if (!this.unreported) return;
    } else {
      this.unreported = true;
      if (this.frame % 8 !== 0) return;
    }
    this.unreported = false;
    var msg = this._report;
    for (var q = 0; q < NUM_STRINGS; q++) msg.e[q] = this.voices[q].asleep ? 0 : this.voices[q].energy;
    this.port.postMessage(msg);
  }
}

registerProcessor("arco-strings", ArcoProcessor);
