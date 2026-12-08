/* ============================================================
   Bulong — where things are, and how much of it to say

   Three pure pieces, all exercised by tools/validate.js:

   1. Geohash cells, so "what is near me" is ONE Firestore query on a short
      string field (`g6 in [nine cells]`) instead of a download of everything.
      RouteCast's PUB areas (pubs.js areaCode) solve the same problem with a
      grid of their own; a geohash is used here instead because Firestore
      ranges and `in` filters work on it directly and every geo tool in the
      world can read one.

   2. Hints. The map never shows where a whisper is. It shows a patch of mist
      that the whisper is somewhere inside, and the patch tightens in steps as
      you walk toward it. Within a step the patch sits still (it is offset in
      a direction drawn from the whisper's id and the step), so standing and
      watching it reveals nothing; crossing into the next step moves it. The
      whisper is always inside the patch — the mist is honest, only vague.

   3. The lock: how close is close enough, given that the phone is only ever
      sure of where it is to within its own accuracy circle.
   ============================================================ */
BL.geo = (function () {
  "use strict";

  var B32 = "0123456789bcdefghjkmnpqrstuvwxyz";

  function encode(lat, lon, precision) {
    var latR = [-90, 90], lonR = [-180, 180];
    var out = "", bit = 0, ch = 0, even = true;
    while (out.length < precision) {
      var r = even ? lonR : latR, v = even ? lon : lat;
      var mid = (r[0] + r[1]) / 2;
      if (v >= mid) { ch = (ch << 1) | 1; r[0] = mid; } else { ch = ch << 1; r[1] = mid; }
      even = !even;
      if (++bit === 5) { out += B32.charAt(ch); bit = 0; ch = 0; }
    }
    return out;
  }

  function bounds(hash) {
    var latR = [-90, 90], lonR = [-180, 180], even = true;
    for (var i = 0; i < hash.length; i++) {
      var c = B32.indexOf(hash.charAt(i));
      for (var b = 4; b >= 0; b--) {
        var r = even ? lonR : latR, mid = (r[0] + r[1]) / 2;
        if ((c >> b) & 1) r[0] = mid; else r[1] = mid;
        even = !even;
      }
    }
    return { s: latR[0], n: latR[1], w: lonR[0], e: lonR[1] };
  }

  /* The cell a point is in, and the eight around it — found by stepping one
     cell's width from the centre of this one, which is all a neighbour is. */
  function around(lat, lon, precision) {
    var c = bounds(encode(lat, lon, precision));
    var h = c.n - c.s, w = c.e - c.w;
    var mLat = (c.n + c.s) / 2, mLon = (c.e + c.w) / 2;
    var seen = {}, out = [];
    for (var dy = -1; dy <= 1; dy++) {
      for (var dx = -1; dx <= 1; dx++) {
        var la = mLat + dy * h;
        if (la > 90 || la < -90) continue;
        var lo = mLon + dx * w;
        if (lo > 180) lo -= 360; else if (lo < -180) lo += 360;
        var g = encode(la, lo, precision);
        if (!seen[g]) { seen[g] = true; out.push(g); }
      }
    }
    return out;
  }

  /* ---------------------------------------------------------
     Hints
     --------------------------------------------------------- */
  // [walked closer than this, the patch is this wide]
  var STEPS = [
    [Infinity, 320],
    [800, 220],
    [400, 140],
    [200, 90],
    [100, 55],
    [50, 30]
  ];

  function step(dist) {
    var s = 0;
    for (var i = 1; i < STEPS.length; i++) if (dist < STEPS[i][0]) s = i;
    return s;
  }

  /* `pin` is {id, lat, lon}; `dist` is how far the reader is from it.
     Returns the patch to draw: {lat, lon, r, step}. The offset is at most
     60% of the radius, so the true point is always well inside. */
  function hint(pin, dist) {
    var s = step(dist), r = STEPS[s][1];
    var ang = BL.hash01(pin.id + ":a" + s) * 360;
    var off = r * (0.15 + 0.45 * BL.hash01(pin.id + ":o" + s));
    var c = BL.offset({ lat: pin.lat, lon: pin.lon }, ang, off);
    return { lat: c.lat, lon: c.lon, r: r, step: s, last: s === STEPS.length - 1 };
  }

  /* A word for how close, never a number: "180 m" turns a walk into a
     treasure hunt with a tape measure. */
  function warmth(dist) {
    if (dist < 50) return "very close";
    if (dist < 150) return "close";
    if (dist < 400) return "nearby";
    return "somewhere around";
  }

  /* ---------------------------------------------------------
     The lock
     --------------------------------------------------------- */
  function reach(acc, wasOpen) {
    if (acc == null || !isFinite(acc) || acc > BL_CONFIG.MAX_ACC_M) return 0;
    var r = BL_CONFIG.UNLOCK_M + Math.min(Math.max(acc, 0), BL_CONFIG.DRIFT_CAP_M);
    return wasOpen ? r + BL_CONFIG.HYSTERESIS_M : r;
  }

  function canOpen(dist, acc, wasOpen) {
    var r = reach(acc, wasOpen);
    return r > 0 && dist <= r;
  }

  function round(v) {
    var k = Math.pow(10, BL_CONFIG.PIN_DECIMALS);
    return Math.round(v * k) / k;
  }

  return {
    encode: encode, bounds: bounds, around: around,
    hint: hint, step: step, warmth: warmth,
    reach: reach, canOpen: canOpen, round: round,
    STEPS: STEPS
  };
})();
