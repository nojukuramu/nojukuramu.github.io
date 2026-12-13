/* sw.js — Dustlight
 *
 * Same shape as campor/sw.js (itself from rubiks/sw.js), without Campor's
 * vendor cache and isolation headers, which only its depth model needs:
 * network-first for navigations, JS and CSS, so a deploy is picked up on the
 * next load; stale-while-revalidate for everything else; and the whole
 * editor, star catalogue and samples cached at install, so it opens and
 * edits with no connection. The worker never takes over by itself: the page
 * asks with "skip-waiting" when the user says so.
 *
 * VERSION is the app's version: index.html declares the same number as
 * window.DL_VERSION, and tools/validate.js refuses to let the two drift. */
"use strict";

var VERSION = "dustlight-v3";
var ASSET_V = "3";
var SHELL = VERSION + "-shell";

var SHELL_FILES = [
  "./",
  "./index.html",
  "./manifest.webmanifest?v=" + ASSET_V,
  "./css/dustlight.css?v=" + ASSET_V,
  "./js/util.js?v=" + ASSET_V,
  "./js/icons.js?v=" + ASSET_V,
  "./js/info.js?v=" + ASSET_V,
  "./js/update.js?v=" + ASSET_V,
  "./js/pwa.js?v=" + ASSET_V,
  "./js/engine.js?v=" + ASSET_V,
  "./js/sky.js?v=" + ASSET_V,
  "./js/app.js?v=" + ASSET_V,
  "./assets/sky.json",
  "./assets/mw.png",
  "./assets/sample-raf.jpg",
  "./assets/sample-jpeg.jpg",
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/maskable-512.png",
  "./icons/apple-touch.png"
];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(SHELL).then(function (c) {
    return Promise.all(SHELL_FILES.map(function (u) { return c.add(u).catch(function () {}); }));
  }));
  /* No skipWaiting() here. The page asks with "skip-waiting" when the user
     says so, not halfway through an edit. */
});

self.addEventListener("message", function (e) {
  if (e.data === "skip-waiting") self.skipWaiting();
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k.indexOf("dustlight-") !== 0 || k.indexOf(VERSION) === 0) return;
        return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

function networkFirst(req) {
  return fetch(req).then(function (res) {
    if (res && res.ok) {
      var copy = res.clone();
      caches.open(SHELL).then(function (c) { c.put(req, copy); });
    }
    return res;
  }).catch(function () {
    return caches.match(req, { ignoreVary: true }).then(function (hit) {
      return hit || caches.match("./index.html");
    });
  });
}

function staleWhileRevalidate(req) {
  return caches.match(req).then(function (hit) {
    var net = fetch(req).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(SHELL).then(function (c) { c.put(req, copy); });
      }
      return res;
    }).catch(function () { return hit; });
    return hit || net;
  });
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  // Fonts and anything else from another origin go straight to the network.
  if (url.origin !== self.location.origin) return;
  if (req.headers.get("range")) return;
  var p = url.pathname;
  e.respondWith(req.mode === "navigate" || /\.(?:js|css)$/.test(p) ? networkFirst(req) : staleWhileRevalidate(req));
});
