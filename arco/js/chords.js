/* ARCO — chords.js
 * Chords you name, and a pad that learns how your hand makes them.
 *
 * The chord pad turns the neck into a pseudo-fretboard: it looks like the
 * neck, but touching it plays nothing. It only watches the hand. Each chord in
 * the active set is a sound (a fret per string, or an x for a string that does
 * not play) and a way of pressing it, and the pad answers one question —
 * which chord is this hand making? — so the body can strum it whole.
 *
 * Why learn the press instead of reading the frets: six lanes of glass are
 * easy to miss by one string, and a missed string on a real neck is a sour
 * note. Here a press that lands a little off is still nearest the chord it was
 * meant to be, so it still plays that chord. And because the answer comes from
 * the player's own recorded presses, it fits the player's hand — a thumb that
 * always lands half a fret short is simply what that chord looks like.
 *
 * The learning is nearest-neighbour: every recorded press is kept, and a live
 * press takes the chord of the recorded ones it most resembles. Nothing is
 * trained offline, there is no model file, a new press is useful the moment
 * it is recorded, and there is no limit on how many a chord can have. A press
 * is recorded as it happens, not only as it ends: the order and the moments
 * the fingers land are part of it, so a chord can be recognised while it is
 * still being placed, the way this player places it. A chord nobody has
 * recorded yet falls back to its chart: a finger on each fretted note, one
 * across a barre.
 *
 * Positions are in neck terms — u is the fret (the middle of fret 3's column
 * is 3, the open column is 0), v the string (0 the low E) — so a recording
 * survives a change of screen, view, hand or hidden strings.
 *
 * Two chords can share almost everything: a D and a Dsus4 differ by one
 * finger on one string, a G and a Cadd9 are the same three fingers a string
 * apart. When the two nearest chords are that close, the question becomes
 * the one a guitarist would ask — is there a finger where they differ? — and
 * only those points are looked at (see contrast()).
 *
 * No DOM here: the pad's drawing is in fretboard.js and its sheet in
 * chordui.js, which keeps this testable in tools/validate.js.
 */
window.ARCO = window.ARCO || {};
(function (A) {
  "use strict";

  var STRINGS = 6;
  var NAMES = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];

  /* Standard-tuning shapes, low E first; -1 is the x of a chord chart. */
  var BUILTIN = [
    ["C", [-1, 3, 2, 0, 1, 0]], ["Cmaj7", [-1, 3, 2, 0, 0, 0]], ["C7", [-1, 3, 2, 3, 1, 0]],
    ["Cadd9", [-1, 3, 2, 0, 3, 0]], ["Cm", [-1, 3, 5, 5, 4, 3]],
    ["D", [-1, -1, 0, 2, 3, 2]], ["Dm", [-1, -1, 0, 2, 3, 1]], ["D7", [-1, -1, 0, 2, 1, 2]],
    ["Dmaj7", [-1, -1, 0, 2, 2, 2]], ["Dm7", [-1, -1, 0, 2, 1, 1]],
    ["Dsus2", [-1, -1, 0, 2, 3, 0]], ["Dsus4", [-1, -1, 0, 2, 3, 3]],
    ["E", [0, 2, 2, 1, 0, 0]], ["Em", [0, 2, 2, 0, 0, 0]], ["E7", [0, 2, 0, 1, 0, 0]],
    ["Em7", [0, 2, 0, 0, 0, 0]], ["Esus4", [0, 2, 2, 2, 0, 0]],
    ["F", [1, 3, 3, 2, 1, 1]], ["Fmaj7", [-1, -1, 3, 2, 1, 0]], ["Fm", [1, 3, 3, 1, 1, 1]],
    ["F♯m", [2, 4, 4, 2, 2, 2]],
    ["G", [3, 2, 0, 0, 0, 3]], ["G7", [3, 2, 0, 0, 0, 1]], ["Gm", [3, 5, 5, 3, 3, 3]],
    ["A", [-1, 0, 2, 2, 2, 0]], ["Am", [-1, 0, 2, 2, 1, 0]], ["A7", [-1, 0, 2, 0, 2, 0]],
    ["Am7", [-1, 0, 2, 0, 1, 0]], ["Amaj7", [-1, 0, 2, 1, 2, 0]],
    ["Asus2", [-1, 0, 2, 2, 0, 0]], ["Asus4", [-1, 0, 2, 2, 3, 0]],
    ["B♭", [-1, 1, 3, 3, 3, 1]], ["B", [-1, 2, 4, 4, 4, 2]], ["Bm", [-1, 2, 4, 4, 3, 2]],
    ["B7", [-1, 2, 1, 2, 0, 2]], ["C♯m", [-1, 4, 6, 6, 5, 4]],
    ["E5", [0, 2, 2, -1, -1, -1]], ["A5", [-1, 0, 2, 2, -1, -1]], ["G5", [3, 5, 5, -1, -1, -1]]
  ];
  var BUILT = {};
  var BUILT_ORDER = [];
  BUILTIN.forEach(function (b) {
    var id = "b:" + b[0];
    BUILT[id] = { id: id, name: b[0], frets: b[1], builtin: true };
    BUILT_ORDER.push(id);
  });

  var DEFAULT_SET = { id: "s1", name: "Open chords", chords: ["b:G", "b:C", "b:D", "b:Em", "b:Am", "b:E", "b:A", "b:Dm"] };

  /* ---------------------------------------------------------------- storage */

  /* The library and the presses are kept apart: the presses can grow to
   * thousands, and the library is rewritten on every rename. */
  var LIB_KEY = "arco.chords.v1";
  var SAMPLE_KEY = "arco.chordSamples.v1";

  var lib = { custom: {}, sets: [], active: "" };
  var samples = {};
  var lastError = "";

  function storage() {
    try { return window.localStorage || null; } catch (e) { return null; }
  }

  function validFrets(f) {
    if (!f || f.length !== STRINGS) return false;
    for (var i = 0; i < STRINGS; i++) if (typeof f[i] !== "number" || f[i] < -1 || f[i] > 22 || f[i] !== Math.round(f[i])) return false;
    return true;
  }

  function load() {
    var st = storage(), o = null, sm = null;
    if (st) {
      try { o = JSON.parse(st.getItem(LIB_KEY) || "null"); } catch (e) { o = null; }
      try { sm = JSON.parse(st.getItem(SAMPLE_KEY) || "null"); } catch (e) { sm = null; }
    }
    lib = { custom: {}, sets: [], active: "" };
    if (o && typeof o === "object") {
      if (o.custom && typeof o.custom === "object") {
        for (var id in o.custom) {
          var c = o.custom[id];
          if (c && typeof c.name === "string" && validFrets(c.frets)) lib.custom[id] = { name: c.name.slice(0, 24), frets: c.frets.slice() };
        }
      }
      if (Array.isArray(o.sets)) {
        o.sets.forEach(function (s) {
          if (!s || typeof s.id !== "string" || typeof s.name !== "string" || !Array.isArray(s.chords)) return;
          lib.sets.push({ id: s.id, name: s.name.slice(0, 32), chords: s.chords.filter(function (cid) { return !!chord(cid); }) });
        });
      }
      if (typeof o.active === "string") lib.active = o.active;
    }
    if (!lib.sets.length) lib.sets.push(copySet(DEFAULT_SET));
    if (!setById(lib.active)) lib.active = lib.sets[0].id;

    samples = {};
    if (sm && typeof sm === "object") {
      for (var cid in sm) {
        if (!chord(cid) || !Array.isArray(sm[cid])) continue;
        var list = sm[cid].filter(validSample);
        if (list.length) samples[cid] = list;
      }
    }
    index = null;
  }

  function validSample(x) {
    if (!x || !Array.isArray(x.f) || !x.f.length) return false;
    for (var i = 0; i < x.f.length; i++) {
      var fr = x.f[i];
      if (!Array.isArray(fr) || fr.length < 4 || fr.length % 2 !== 0) return false;
    }
    return true;
  }

  function copySet(s) { return { id: s.id, name: s.name, chords: s.chords.slice() }; }

  function write(key, value) {
    var st = storage();
    if (!st) { lastError = "This browser is not keeping anything between visits."; return false; }
    try {
      st.setItem(key, JSON.stringify(value));
      lastError = "";
      return true;
    } catch (e) {
      /* Almost always the quota. Nothing already saved is lost; this one
       * change just did not make it. */
      lastError = "Storage is full: clear the presses of a chord you no longer use.";
      return false;
    }
  }

  function saveLib() { return write(LIB_KEY, lib); }
  function saveSamples() { return write(SAMPLE_KEY, samples); }

  /* ---------------------------------------------------------------- library */

  function chord(id) {
    if (BUILT[id]) return BUILT[id];
    var c = lib.custom[id];
    return c ? { id: id, name: c.name, frets: c.frets, builtin: false } : null;
  }

  function all() {
    var out = BUILT_ORDER.map(function (id) { return BUILT[id]; });
    for (var id in lib.custom) out.push(chord(id));
    return out;
  }

  function uid(prefix) {
    var id;
    do { id = prefix + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); }
    while (lib.custom[id] || setById(id));
    return id;
  }

  function createChord(name, frets) {
    if (!validFrets(frets)) return null;
    var id = uid("c");
    lib.custom[id] = { name: String(name || "").slice(0, 24) || "Chord", frets: frets.slice() };
    saveLib();
    changed("data");
    return id;
  }

  function updateChord(id, name, frets) {
    var c = lib.custom[id];
    if (!c || !validFrets(frets)) return false;
    c.name = String(name || "").slice(0, 24) || c.name;
    c.frets = frets.slice();
    index = null;
    saveLib();
    changed("data");
    return true;
  }

  /* A chord made here can go; one that ships with ARCO can only leave a set. */
  function deleteChord(id) {
    if (!lib.custom[id]) return false;
    delete lib.custom[id];
    lib.sets.forEach(function (s) { s.chords = s.chords.filter(function (c) { return c !== id; }); });
    if (samples[id]) { delete samples[id]; saveSamples(); }
    if (current === id) current = null;
    index = null;
    saveLib();
    changed("data");
    return true;
  }

  /* ------------------------------------------------------------------- sets */

  function setById(id) {
    for (var i = 0; i < lib.sets.length; i++) if (lib.sets[i].id === id) return lib.sets[i];
    return null;
  }

  function activeSet() { return setById(lib.active) || lib.sets[0] || null; }

  function setActive(id) {
    if (!setById(id) || id === lib.active) return;
    lib.active = id;
    index = null;
    if (current && activeSet().chords.indexOf(current) < 0) current = null;
    saveLib();
    changed("data");
  }

  function createSet(name) {
    var id = uid("s");
    lib.sets.push({ id: id, name: String(name || "").slice(0, 32) || "New set", chords: [] });
    lib.active = id;
    index = null;
    current = null;
    saveLib();
    changed("data");
    return id;
  }

  function renameSet(id, name) {
    var s = setById(id);
    if (!s || !name) return;
    s.name = String(name).slice(0, 32);
    saveLib();
    changed("data");
  }

  /* There is always a set: deleting the last one brings the starter back. */
  function deleteSet(id) {
    lib.sets = lib.sets.filter(function (s) { return s.id !== id; });
    if (!lib.sets.length) lib.sets.push(copySet(DEFAULT_SET));
    if (!setById(lib.active)) lib.active = lib.sets[0].id;
    index = null;
    current = null;
    saveLib();
    changed("data");
  }

  function addToSet(setId, chordId) {
    var s = setById(setId);
    if (!s || !chord(chordId) || s.chords.indexOf(chordId) >= 0) return false;
    s.chords.push(chordId);
    index = null;
    saveLib();
    changed("data");
    return true;
  }

  function removeFromSet(setId, chordId) {
    var s = setById(setId);
    if (!s) return;
    s.chords = s.chords.filter(function (c) { return c !== chordId; });
    if (current === chordId && s.id === lib.active) current = null;
    index = null;
    saveLib();
    changed("data");
  }

  /* ---------------------------------------------------------------- naming */

  /* Interval sets above the root, smallest first, and how a chord chart spells
   * them. Fifth-less voicings are in there too, because a four-string reach
   * often drops the fifth first. */
  var QUALITIES = [
    ["0,4,7", ""], ["0,3,7", "m"], ["0,4,7,10", "7"], ["0,4,7,11", "maj7"], ["0,3,7,10", "m7"],
    ["0,2,7", "sus2"], ["0,5,7", "sus4"], ["0,5,7,10", "7sus4"], ["0,3,6", "dim"], ["0,4,8", "+"],
    ["0,7", "5"], ["0,2,4,7", "add9"], ["0,4,7,9", "6"], ["0,3,7,9", "m6"], ["0,3,6,10", "m7♭5"],
    ["0,3,6,9", "dim7"], ["0,2,4,7,10", "9"], ["0,2,3,7", "madd9"], ["0,4,10", "7"], ["0,4,11", "maj7"],
    ["0,3,10", "m7"], ["0,4", ""], ["0,3", "m"]
  ];

  /* A name for a set of frets: from the bass note if it can be, otherwise as a
   * slash chord over it. Empty when nothing fits. */
  function nameFor(frets, tun) {
    var pcs = [], bass = -1;
    for (var s = 0; s < STRINGS; s++) {
      if (frets[s] < 0) continue;
      var pc = (tun[s] + frets[s]) % 12;
      if (bass < 0) bass = pc;
      if (pcs.indexOf(pc) < 0) pcs.push(pc);
    }
    if (!pcs.length) return "";
    if (pcs.length === 1) return NAMES[pcs[0]];
    var roots = [bass].concat(pcs.filter(function (p) { return p !== bass; }));
    for (var r = 0; r < roots.length; r++) {
      var root = roots[r];
      var iv = pcs.map(function (p) { return (p - root + 12) % 12; }).sort(function (a, b) { return a - b; }).join(",");
      for (var q = 0; q < QUALITIES.length; q++) {
        if (QUALITIES[q][0] === iv) return NAMES[root] + QUALITIES[q][1] + (root !== bass ? "/" + NAMES[bass] : "");
      }
    }
    return "";
  }

  /* ------------------------------------------------------------ recognition */

  /* One fret or one string is one unit. A press further than MAX_DIST from
   * every chord is nobody's chord, and changes nothing. TAU is how sharply
   * nearness turns into a vote: tuned in a simulation of hands landing a
   * third of a fret or string off at random, on charts alone and on
   * recordings, where it got the next chord right 96-99% of the time against
   * about half with a plain five-nearest vote — which, on charts, can never
   * give one chord a clear majority, since its five nearest are five other
   * chords. A moment recorded on the way into a chord counts PARTIAL further
   * away once the hand has settled. */
  var MAX_DIST = 1.15;
  var TAU = 0.25;
  var NEAR = 3;
  var PARTIAL = 0.35;
  /* The newest presses of each chord are what a live one is held against:
   * a hand that drifts over the weeks is followed, and a chord with ten
   * thousand presses costs no more to recognise than one with a few hundred.
   * Older presses stay stored. */
  var FRAME_CAP = 360;
  var SWITCH_SHARE = 0.58;
  /* Telling look-alikes apart: a point of one chord further than UNIQ from
   * every point of the other is where they differ; a live finger within AT
   * of such a point is there, and one further than 2 AT away is not; SURE
   * is how firmly an average point of difference decides; and the question
   * is only asked when the two chords' distances are within AMBIG. */
  var UNIQ = 0.5;
  var AT = 0.6;
  var SURE = 6;
  var AMBIG = 0.45;
  /* Keeping the chord that was playing protects against a stray touch only
   * while it is still a chord the hand could be making. Once its share of
   * the vote is below DROP, the hand is plainly not making it any more (three
   * fingers down and the chord is a two-finger Dsus2), and the best guess,
   * if it has at least GUESS of the vote, is better than a certain mistake. */
  var DROP = 0.1;
  var GUESS = 0.4;

  var index = null;

  /* Where the fingers would go for a chord nobody has recorded: one on each
   * fretted note, and one across the strings a barre covers. It is a barre
   * when the lowest fret holds both outer fretted strings and other fingers
   * are needed higher up between them — F, Bm, F♯m — and not when three
   * strings merely share a fret, as in an open A. */
  function templateOf(frets) {
    var st = [];
    for (var s = 0; s < STRINGS; s++) if (frets[s] > 0) st.push({ s: s, f: frets[s] });
    var pts = [];
    if (!st.length) return { n: 0, pts: pts };
    var fmin = 99, lo = st[0], hi = st[st.length - 1];
    st.forEach(function (x) { fmin = Math.min(fmin, x.f); });
    var higher = st.some(function (x) { return x.f > fmin; });
    if (st.length >= 4 && higher && lo.f === fmin && hi.f === fmin && hi.s - lo.s >= 3) {
      pts.push(fmin, (lo.s + hi.s) / 2);
      st = st.filter(function (x) { return x.f !== fmin; });
    }
    st.forEach(function (x) { pts.push(x.f, x.s); });
    return { n: pts.length / 2, pts: pts };
  }

  function getIndex() {
    if (index) return index;
    index = [];
    var set = activeSet();
    if (!set) return index;
    set.chords.forEach(function (cid) {
      var c = chord(cid);
      if (!c) return;
      var list = samples[cid];
      if (list && list.length) {
        var budget = FRAME_CAP;
        for (var i = list.length - 1; i >= 0 && budget > 0; i--) {
          var fr = list[i].f;
          for (var j = fr.length - 1; j >= 0 && budget > 0; j--, budget--) {
            var row = fr[j];
            var n = (row.length - 2) / 2;
            /* The shape the hand settles into counts in full. The moments on
             * the way there count by how long they lasted: a finger that sat
             * down first and waited is part of how this chord is made, and a
             * passing frame is not. */
            var last = j === fr.length - 1;
            var w = last ? 1 : 0.3 + 0.7 * Math.min(1, row[1] / 150);
            index.push({ id: cid, n: n, pts: row.slice(2), w: w, partial: !last });
          }
        }
      } else {
        var tp = templateOf(c.frets);
        if (tp.n) index.push({ id: cid, n: tp.n, pts: tp.pts, w: 0.8, tpl: true });
      }
    });
    return index;
  }

  /* Symmetric chamfer distance — each point to the nearest of the others, both
   * ways, averaged — plus a price per finger too many or too few. It needs no
   * finger order and no one-to-one matching, and two hands making the same
   * shape with different fingers come out the same. */
  function setDist(a, na, b, nb) {
    if (!na || !nb) return na === nb ? 0 : 9;
    var sa = 0, sb = 0, i, j, d, du, dv, m;
    for (i = 0; i < na; i++) {
      m = 1e9;
      for (j = 0; j < nb; j++) {
        du = a[2 * i] - b[2 * j]; dv = a[2 * i + 1] - b[2 * j + 1];
        d = du * du + dv * dv; if (d < m) m = d;
      }
      sa += Math.sqrt(m);
    }
    for (j = 0; j < nb; j++) {
      m = 1e9;
      for (i = 0; i < na; i++) {
        du = a[2 * i] - b[2 * j]; dv = a[2 * i + 1] - b[2 * j + 1];
        d = du * du + dv * dv; if (d < m) m = d;
      }
      sb += Math.sqrt(m);
    }
    return (sa / na + sb / nb) / 2 + 0.45 * Math.abs(na - nb);
  }

  function nearestDist(x, y, pts, n) {
    var m = 1e9;
    for (var i = 0; i < n; i++) {
      var du = x - pts[2 * i], dv = y - pts[2 * i + 1], d = du * du + dv * dv;
      if (d < m) m = d;
    }
    return Math.sqrt(m);
  }

  /* How much more the live hand looks like shape a than shape b, 0..1, from
   * the points where the two differ. Each such point asks whether a finger is
   * there: +1 for a finger right on it, falling through 0 at AT to -1 for
   * none within twice that. Fingers on a's own points count for a, fingers
   * on b's own points against it — and an empty spot counts the other way,
   * so a D (three fingers) and a Dsus2 (the same two, without the third) are
   * told apart by whether the third is there. Points the two share say
   * nothing either way, which is the point: an overall distance lets the
   * shared fingers drown out the one that matters. 0.5 when the shapes do
   * not differ anywhere. */
  function presence(d) { var x = (AT - d) / AT; return x > 1 ? 1 : x < -1 ? -1 : x; }
  function contrast(pts, n, a, na, b, nb) {
    var score = 0, cnt = 0, i;
    for (i = 0; i < na; i++) {
      if (nearestDist(a[2 * i], a[2 * i + 1], b, nb) < UNIQ) continue;
      score += presence(nearestDist(a[2 * i], a[2 * i + 1], pts, n)); cnt++;
    }
    for (i = 0; i < nb; i++) {
      if (nearestDist(b[2 * i], b[2 * i + 1], a, na) < UNIQ) continue;
      score -= presence(nearestDist(b[2 * i], b[2 * i + 1], pts, n)); cnt++;
    }
    return cnt ? 1 / (1 + Math.exp(-SURE * score / cnt)) : 0.5;
  }

  /* pts: [u0, v0, u1, v1, ...]. Every chord is as far away as the mean of its
   * NEAR closest recorded moments — one, for a chord known only by its chart —
   * so a single odd press cannot speak for a chord on its own, and a chord with
   * a thousand presses gets no more say than one with a dozen. The chords then
   * share the vote by how close each is. `settled` says the hand has stopped
   * changing: from then on the moments recorded on the way into a chord are
   * held further off, or the first two fingers of a D would keep outvoting a
   * finished A. And one finger alone only ever means a one-finger chord: the
   * first finger of a press, or a stray, is no chord at all.
   *
   * When the two nearest chords are within AMBIG of each other, their share
   * of the vote is split again by contrast() on each one's nearest moment,
   * and the one with the finger where it differs wins. */
  function classify(pts, settled) {
    var n = pts.length / 2;
    var idx = getIndex();
    var near = {}, any = false;
    function scan(strict) {
      for (var i = 0; i < idx.length; i++) {
        var e = idx[i];
        if (n === 1 && (e.n !== 1 || e.partial)) continue;
        if (strict && Math.abs(e.n - n) > 1) continue;
        var d = setDist(pts, n, e.pts, e.n) + (1 - e.w) * 0.25 + (settled && e.partial ? PARTIAL : 0);
        var l = near[e.id] || (near[e.id] = []);
        if (l.length < NEAR || d < l[l.length - 1].d) {
          var k = l.length < NEAR ? l.length : l.length - 1;
          while (k > 0 && l[k - 1].d > d) k--;
          l.splice(k, 0, { d: d, e: e });
          if (l.length > NEAR) l.pop();
        }
        any = true;
      }
    }
    scan(true);
    if (!any) scan(false);
    if (!any) return { id: null, share: 0, dist: 99, votes: {} };
    var votes = {}, mean = {}, tot = 0, id = null, bd = 1e9;
    for (var c in near) {
      var l = near[c], m = 0;
      for (var j = 0; j < l.length; j++) m += l[j].d;
      m /= l.length;
      mean[c] = m;
      if (m < bd) { bd = m; id = c; }
      votes[c] = Math.exp(-(m * m) / (TAU * TAU)) + 1e-12;
      tot += votes[c];
    }
    for (c in votes) votes[c] /= tot;

    var b = null, db = 1e9;
    for (c in mean) if (c !== id && mean[c] < db) { db = mean[c]; b = c; }
    if (b && db - bd < AMBIG) {
      /* Against each chord's few nearest moments, not just the nearest one:
       * one recorded press is one hand on one day, and the differences that
       * matter are the ones that keep showing up. */
      var la = near[id], lb = near[b], pa = 0, np = 0;
      for (var x = 0; x < la.length; x++) {
        for (var y = 0; y < lb.length; y++) { pa += contrast(pts, n, la[x].e.pts, la[x].e.n, lb[y].e.pts, lb[y].e.n); np++; }
      }
      pa /= np;
      var w = 1 - (db - bd) / AMBIG;
      var pair = votes[id] + votes[b];
      var soft = votes[id] / pair;
      var mixd = w * pa + (1 - w) * soft;
      votes[id] = pair * mixd;
      votes[b] = pair * (1 - mixd);
      if (votes[b] > votes[id]) { var t = id; id = b; b = t; var td = bd; bd = db; db = td; }
    }
    return { id: id, share: votes[id], dist: bd, votes: votes, rival: b };
  }

  /* Chords of the active set a hand could take for this one: their newest
   * settled press, or their chart, within reach of each other. For the list
   * in the drawer, so a pair that needs a clear difference says so. */
  function shapeOf(cid) {
    var list = samples[cid];
    if (list && list.length) {
      var fr = list[list.length - 1].f, row = fr[fr.length - 1];
      return { n: (row.length - 2) / 2, pts: row.slice(2) };
    }
    return templateOf(chord(cid).frets);
  }
  function lookalikes(cid) {
    var set = activeSet(), out = [];
    if (!set || !chord(cid)) return out;
    var a = shapeOf(cid);
    if (!a.n) return out;
    set.chords.forEach(function (other) {
      if (other === cid || !chord(other)) return;
      var b = shapeOf(other);
      if (b.n && setDist(a.pts, a.n, b.pts, b.n) < 0.75) out.push(other);
    });
    return out;
  }

  /* ---------------------------------------------------------- the live hand */

  var touches = {};        // pointer id -> { u, v, k } in arrival order k
  var count = 0;
  var arrival = 0;
  var gesture = null;      // the press under way: { t0, frames, lifted, liftT, lastPts }
  var acc = {};            // the gesture's votes so far, decaying
  var current = null;      // the chord the body strums, held after the hand lets go
  var status = { share: 0, dist: 99, unknown: false, at: 0 };
  var lastChange = 0;      // when the hand last changed shape
  var settledDone = true;  // looked at it again once it stopped changing
  var afterLift = false;   // the change was a finger coming off
  var holding = false;     // the hand on the pad is making the current chord
  var recordingId = null;
  var recorded = 0;        // presses recorded since recording started
  var listeners = [];

  function changed(what, data) {
    for (var i = 0; i < listeners.length; i++) listeners[i](what, data);
  }

  function livePoints() {
    var arr = [];
    for (var id in touches) arr.push(touches[id]);
    arr.sort(function (a, b) { return a.k - b.k; });
    var pts = [];
    arr.forEach(function (t) { pts.push(t.u, t.v); });
    return pts;
  }

  function setCurrent(id) {
    if (id === current) return;
    var prev = current;
    current = id;
    changed("chord", { from: prev, to: id });
  }

  /* Whether the chord is being held. A chord stays held through a stray
   * touch or an unclear moment — mistouches change nothing — and is let go
   * only when every finger leaves the pad. Recognising a chord, the same one
   * again included, takes hold of it. */
  function setHolding(on) {
    if (holding === on) return;
    holding = on;
    changed("hold", { on: on, id: current });
  }

  function recognize(now, settled) {
    status.at = now;
    if (recordingId) { status.unknown = false; status.share = 1; status.dist = 0; setCurrent(recordingId); setHolding(true); return; }
    var pts = livePoints();
    if (!pts.length) return;
    var r = classify(pts, settled);
    status.dist = r.dist;
    if (!r.id || r.dist > MAX_DIST) {
      /* A stray touch is nobody's chord, and changes nothing: the last chord
       * keeps playing. */
      status.unknown = true;
      status.share = 0;
      return;
    }
    /* One frame is not allowed to flip the chord on its own: the votes of the
     * press so far decay rather than vanish. */
    var keep = settled ? 0.2 : 0.45;
    for (var k in acc) acc[k] *= keep;
    for (var c in r.votes) acc[c] = (acc[c] || 0) + r.votes[c];
    var best = null, bv = 0, tot = 0;
    for (var id in acc) { tot += acc[id]; if (acc[id] > bv) { bv = acc[id]; best = id; } }
    status.share = tot > 0 ? bv / tot : 0;
    status.unknown = false;
    var curShare = current && acc[current] ? acc[current] / tot : 0;
    if (best && (status.share >= SWITCH_SHARE || (curShare < DROP && status.share >= GUESS))) {
      if (best !== current) setCurrent(best);
      setHolding(true);
    }
  }

  /* A strum is the moment the hand is asked what it is. Whatever it looks
   * like right now decides, without waiting for it to settle or for the
   * votes of a moment ago to fade: a chord changed just before the stroke is
   * the chord the stroke plays. */
  function commit(now) {
    if (!count || recordingId) return;
    var r = classify(livePoints(), now - lastChange >= 90);
    var cur = current && r.votes[current] ? r.votes[current] : 0;
    if (!r.id || r.dist > MAX_DIST || (r.share < SWITCH_SHARE && !(cur < DROP && r.share >= GUESS))) return;
    if (r.id !== current) setCurrent(r.id);
    acc = {};
    acc[r.id] = 1;
    setHolding(true);
  }

  /* A frame of the press under way, for recording: kept only until the first
   * finger lifts, because the press is the placing, not the letting go. */
  function frame(now, force) {
    if (!gesture || gesture.lifted) return;
    var pts = livePoints();
    if (!force && gesture.lastPts && gesture.lastPts.length === pts.length) {
      var moved = 0;
      for (var i = 0; i < pts.length; i += 2) {
        var du = pts[i] - gesture.lastPts[i], dv = pts[i + 1] - gesture.lastPts[i + 1];
        moved = Math.max(moved, du * du + dv * dv);
      }
      if (moved < 0.12 * 0.12) return;
    }
    gesture.lastPts = pts;
    gesture.frames.push({ t: now - gesture.t0, pts: pts });
    if (gesture.frames.length > 64) gesture.frames.splice(1, 1);
  }

  function touchDown(pid, u, v, now) {
    if (!count) gesture = { t0: now, frames: [], lifted: false, liftT: 0, lastPts: null };
    /* Another finger is another shape: what the hand looked like a moment
     * ago is no evidence about what it is now. */
    acc = {};
    touches[pid] = { u: u, v: v, ru: u, rv: v, k: ++arrival };
    count++;
    lastChange = now; settledDone = false; afterLift = false;
    frame(now, true);
    recognize(now, false);
  }

  function touchMove(pid, u, v, now) {
    var t = touches[pid];
    if (!t) return;
    t.u = u; t.v = v;
    /* The wobble of a resting fingertip is not a new shape, and looking again
     * for it would only cost the main thread time it needs for the strum. A
     * finger has to travel an eighth of a fret or a string from where it was
     * last looked at — however slowly it gets there. */
    var du = u - t.ru, dv = v - t.rv;
    if (du * du + dv * dv < 0.125 * 0.125) return;
    t.ru = u; t.rv = v;
    lastChange = now; settledDone = false;
    frame(now, false);
    recognize(now, false);
  }

  function touchUp(pid, now) {
    if (!touches[pid]) return;
    delete touches[pid];
    count--;
    if (gesture && !gesture.lifted) { gesture.lifted = true; gesture.liftT = now - gesture.t0; }
    if (count > 0) {
      /* Lifting one finger and keeping the rest is a chord change too (D to
       * Dsus2) — but so is the first finger of a hand letting go entirely.
       * Nothing is decided until it is clear which. */
      lastChange = now; settledDone = false; afterLift = true;
      return;
    }
    settledDone = true;
    setHolding(false);
    endGesture(now);
  }

  /* Once the hand has held still for a moment, look once more, as a shape
   * that is finished rather than one on its way. */
  function tick(now) {
    if (count > 0 && !settledDone && now - lastChange >= 90) {
      settledDone = true;
      if (afterLift) { acc = {}; afterLift = false; }
      recognize(now, true);
    }
  }

  function endGesture(now) {
    var g = gesture;
    gesture = null;
    if (!recordingId || !g) return;
    var fr = g.frames;
    if (!fr.length) return;
    var end = g.lifted ? g.liftT : now - g.t0;
    for (var i = 0; i < fr.length; i++) fr[i].dur = (i + 1 < fr.length ? fr[i + 1].t : end) - fr[i].t;
    /* The shape it settled into: the most fingers, then the longest held. */
    var si = 0;
    for (i = 1; i < fr.length; i++) {
      var a = fr[i], b = fr[si];
      if (a.pts.length > b.pts.length || (a.pts.length === b.pts.length && a.dur > b.dur)) si = i;
    }
    if (fr[si].dur < 60) { changed("sample", { ok: false, why: "short" }); return; }
    var keep = fr.slice(0, si + 1);
    /* At most eight moments per press, always ending on the settled one. */
    if (keep.length > 8) {
      var pick = [];
      for (i = 0; i < 7; i++) pick.push(keep[Math.floor(i * (keep.length - 1) / 7)]);
      pick.push(keep[keep.length - 1]);
      keep = pick;
    }
    var rows = keep.map(function (f) {
      var row = [Math.round(f.t), Math.round(f.dur)];
      for (var j = 0; j < f.pts.length; j++) row.push(Math.round(f.pts[j] * 100) / 100);
      return row;
    });
    (samples[recordingId] = samples[recordingId] || []).push({ at: Date.now(), f: rows });
    recorded++;
    index = null;
    var saved = saveSamples();
    changed("sample", { ok: true, saved: saved, id: recordingId, count: samples[recordingId].length });
  }

  /* Straight to a chord of the active set, without a hand on the pad — the
   * keyboard's way in, on a desktop. */
  function choose(id) {
    var set = activeSet();
    if (!set || set.chords.indexOf(id) < 0) return false;
    setCurrent(id);
    setHolding(true);
    return true;
  }

  function reset() {
    touches = {};
    count = 0;
    gesture = null;
    acc = {};
    settledDone = true;
    afterLift = false;
    holding = false;
  }

  /* -------------------------------------------------------------- recording */

  function startRecording(id) {
    if (!chord(id)) return false;
    recordingId = id;
    recorded = 0;
    setCurrent(id);
    changed("record", { id: id });
    return true;
  }

  function stopRecording() {
    if (!recordingId) return;
    recordingId = null;
    changed("record", { id: null });
  }

  function sampleCount(id) { return samples[id] ? samples[id].length : 0; }

  function clearSamples(id) {
    if (!samples[id]) return;
    delete samples[id];
    index = null;
    saveSamples();
    changed("data");
  }

  function dropLastSample(id) {
    var list = samples[id];
    if (!list || !list.length) return false;
    list.pop();
    if (!list.length) delete samples[id];
    if (recorded > 0) recorded--;
    index = null;
    saveSamples();
    changed("sample", { ok: true, id: id, count: sampleCount(id), undone: true });
    return true;
  }

  /* ------------------------------------------------------- export, import */

  /* One file holds everything a hand has taught ARCO: the chords made here,
   * the sets, and every recorded press, of built-in chords too. It is plain
   * JSON, so it can be shared, kept, or shipped as somebody's starting set.
   * Nothing in it identifies anyone: names of chords and sets, frets, and
   * finger positions with their timing. */
  var FORMAT = "arco-chords";

  function exportData() {
    var chords = [];
    for (var id in lib.custom) chords.push({ id: id, name: lib.custom[id].name, frets: lib.custom[id].frets.slice() });
    var sm = {};
    for (var cid in samples) sm[cid] = samples[cid].map(function (x) { return { at: x.at, f: x.f.map(function (r) { return r.slice(); }) }; });
    return {
      format: FORMAT, version: 1, exported: new Date().toISOString(),
      chords: chords,
      sets: lib.sets.map(function (s) { return { id: s.id, name: s.name, chords: s.chords.slice() }; }),
      active: lib.active,
      samples: sm
    };
  }

  function num(x, lo, hi) { return typeof x === "number" && isFinite(x) && x >= lo && x <= hi; }

  /* A press from a file is held to the same shape as one recorded here, and
   * anything else in it is dropped: a file is somebody else's data. */
  function cleanSample(x) {
    if (!x || !Array.isArray(x.f) || !x.f.length || x.f.length > 16) return null;
    var rows = [];
    for (var i = 0; i < x.f.length; i++) {
      var r = x.f[i];
      if (!Array.isArray(r) || r.length < 4 || r.length % 2 !== 0 || r.length > 26) return null;
      if (!num(r[0], 0, 60000) || !num(r[1], 0, 60000)) return null;
      var row = [Math.round(r[0]), Math.round(r[1])];
      for (var j = 2; j < r.length; j += 2) {
        if (!num(r[j], -1, 25) || !num(r[j + 1], -1, 7)) return null;
        row.push(Math.round(r[j] * 100) / 100, Math.round(r[j + 1] * 100) / 100);
      }
      rows.push(row);
    }
    return { at: num(x.at, 0, 1e15) ? Math.round(x.at) : 0, f: rows };
  }

  /* Adds a file to what is here and never takes anything away: chords that
   * already exist (same name, same frets) are the same chord, sets with the
   * same name are merged, and a press already here is not added twice. */
  function importData(o) {
    if (!o || typeof o !== "object" || o.format !== FORMAT || !num(o.version, 1, 1)) {
      return { ok: false, error: "That file is not a set of ARCO chords." };
    }
    var map = {}, added = { chords: 0, sets: 0, presses: 0 };
    (Array.isArray(o.chords) ? o.chords : []).forEach(function (c) {
      if (!c || typeof c.id !== "string" || typeof c.name !== "string" || !validFrets(c.frets)) return;
      var name = c.name.slice(0, 24) || "Chord", hit = null;
      for (var id in lib.custom) {
        if (lib.custom[id].name === name && lib.custom[id].frets.join() === c.frets.join()) { hit = id; break; }
      }
      if (!hit) { hit = uid("c"); lib.custom[hit] = { name: name, frets: c.frets.slice() }; added.chords++; }
      map[c.id] = hit;
    });
    function resolve(id) { return typeof id === "string" ? (BUILT[id] ? id : map[id] || null) : null; }

    (Array.isArray(o.sets) ? o.sets : []).forEach(function (st) {
      if (!st || typeof st.name !== "string" || !Array.isArray(st.chords)) return;
      var ids = [];
      st.chords.forEach(function (id) { var r = resolve(id); if (r && ids.indexOf(r) < 0) ids.push(r); });
      var name = st.name.slice(0, 32) || "Imported";
      var ex = null;
      lib.sets.forEach(function (t) { if (t.name === name) ex = t; });
      if (ex) ids.forEach(function (id) { if (ex.chords.indexOf(id) < 0) ex.chords.push(id); });
      else { lib.sets.push({ id: uid("s"), name: name, chords: ids }); added.sets++; }
    });

    if (o.samples && typeof o.samples === "object") {
      for (var cid in o.samples) {
        var to = resolve(cid);
        if (!to || !Array.isArray(o.samples[cid])) continue;
        var list = samples[to] || [];
        var seen = {};
        list.forEach(function (x) { seen[x.at + ":" + x.f[x.f.length - 1].join()] = true; });
        o.samples[cid].forEach(function (x) {
          var c = cleanSample(x);
          if (!c) return;
          var key = c.at + ":" + c.f[c.f.length - 1].join();
          if (seen[key]) return;
          seen[key] = true;
          list.push(c);
          added.presses++;
        });
        /* Oldest first, as recorded: the newest are the ones compared. */
        list.sort(function (a, b) { return a.at - b.at; });
        if (list.length) samples[to] = list;
      }
    }
    index = null;
    var saved = saveLib() && saveSamples();
    changed("data");
    return { ok: true, saved: saved, chords: added.chords, sets: added.sets, presses: added.presses };
  }

  function totalPresses() {
    var n = 0;
    for (var cid in samples) n += samples[cid].length;
    return n;
  }

  /* -------------------------------------------------------------- export */

  A.chords = {
    STRINGS: STRINGS,
    NAMES: NAMES,
    builtins: function () { return BUILT_ORDER.slice(); },
    load: load,
    chord: chord,
    all: all,
    createChord: createChord,
    updateChord: updateChord,
    deleteChord: deleteChord,
    sets: function () { return lib.sets; },
    set: setById,
    activeSet: activeSet,
    setActive: setActive,
    createSet: createSet,
    renameSet: renameSet,
    deleteSet: deleteSet,
    addToSet: addToSet,
    removeFromSet: removeFromSet,
    nameFor: nameFor,
    templateOf: templateOf,
    classify: classify,
    contrast: contrast,
    lookalikes: lookalikes,
    distance: setDist,
    touchDown: touchDown,
    touchMove: touchMove,
    touchUp: touchUp,
    tick: tick,
    reset: reset,
    touches: function () { return touches; },
    pressing: function () { return count > 0; },
    current: function () { return current ? chord(current) : null; },
    holding: function () { return holding; },
    commit: commit,
    choose: choose,
    status: function () { return status; },
    startRecording: startRecording,
    stopRecording: stopRecording,
    recording: function () { return recordingId; },
    recordedNow: function () { return recorded; },
    sampleCount: sampleCount,
    clearSamples: clearSamples,
    dropLastSample: dropLastSample,
    error: function () { return lastError; },
    exportData: exportData,
    importData: importData,
    totalPresses: totalPresses,
    FORMAT: FORMAT,
    on: function (fn) { listeners.push(fn); }
  };
})(window.ARCO);
