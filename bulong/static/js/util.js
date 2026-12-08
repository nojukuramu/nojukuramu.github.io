/* ============================================================
   Bulong — small shared helpers

   el, store, haversine and bearing are RouteCast's
   (routecast/static/js/util.js), with the namespace changed and the
   storage prefix made Bulong's own. Two apps on the same origin share one
   localStorage, so the prefix is what keeps them out of each other's way.
   ============================================================ */
var BL = (function () {
  "use strict";
  var BL = {};

  BL.el = function (id) { return document.getElementById(id); };

  BL.clamp = function (v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; };

  /* ---------- geo (from RouteCast) ---------- */
  BL.haversine = function (a, b) {
    var R = 6371008.8, toRad = Math.PI / 180;
    var dLat = (b.lat - a.lat) * toRad;
    var dLon = (b.lon - a.lon) * toRad;
    var la1 = a.lat * toRad, la2 = b.lat * toRad;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  };

  BL.bearing = function (a, b) {
    var toRad = Math.PI / 180;
    var la1 = a.lat * toRad, la2 = b.lat * toRad;
    var dLon = (b.lon - a.lon) * toRad;
    var y = Math.sin(dLon) * Math.cos(la2);
    var x = Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(dLon);
    return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  };

  /* The point `meters` from `p` along `deg`. Flat-earth is fine at the few
     hundred metres the hints ever move. */
  BL.offset = function (p, deg, meters) {
    var rad = deg * Math.PI / 180;
    var dLat = (meters * Math.cos(rad)) / 111320;
    var dLon = (meters * Math.sin(rad)) / (111320 * Math.cos(p.lat * Math.PI / 180) || 1e-9);
    return { lat: p.lat + dLat, lon: p.lon + dLon };
  };

  /* ---------- time ---------- */
  BL.fmtLeft = function (ms) {
    if (ms <= 0) return "fading now";
    var h = Math.floor(ms / 3600000);
    if (h >= 48) return Math.round(h / 24) + " days left";
    if (h >= 1) return h + " h left";
    return Math.max(1, Math.round(ms / 60000)) + " min left";
  };

  /* ---------- storage ---------- */
  BL.store = {
    get: function (key, fallback) {
      try {
        var raw = localStorage.getItem("bl:" + key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (e) { return fallback; }
    },
    set: function (key, value) {
      try { localStorage.setItem("bl:" + key, JSON.stringify(value)); } catch (e) {}
    },
    del: function (key) {
      try { localStorage.removeItem("bl:" + key); } catch (e) {}
    }
  };

  /* A stable number in [0, 1) from a string: the same whisper always drifts
     the same way, on every phone, without anything stored. FNV-1a. */
  BL.hash01 = function (s) {
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h / 4294967296;
  };

  BL.randomId = function (n) {
    var A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    var bytes = new Uint8Array(n || 20), out = "";
    (self.crypto || window.crypto).getRandomValues(bytes);
    for (var i = 0; i < bytes.length; i++) out += A.charAt(bytes[i] % A.length);
    return out;
  };

  return BL;
})();
