/* Bulong service worker — RouteCast's (routecast/sw.js), with its shell.

   Caches the app so it opens instantly and draws its screen with no signal.
   Whispers, sign-in and map tiles always go to the network: a whisper is
   only real where and when it is fetched, and a cached one would be a
   whisper heard from somewhere it was not.

   CACHE is the app's version, and the page carries the same number as
   BL_VERSION (static/js/config.js); tools/validate.js refuses to let the two
   drift apart. Bumping it is what publishes an update. */
var CACHE = "bulong-v2";
var SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./static/icon.svg",
  "./static/art/dusk.svg",
  "./static/icon-192.png",
  "./static/icon-512.png",
  "./static/icon-maskable-512.png",
  "./static/apple-touch-icon.png",
  "./static/css/app.css",
  "./static/js/config.js",
  "./static/js/util.js",
  "./static/js/geo.js",
  "./static/js/fire.js",
  "./static/js/whispers.js",
  "./static/js/recorder.js",
  "./static/js/sound.js",
  "./static/js/map.js",
  "./static/js/fireflies.js",
  "./static/js/kislap.js",
  "./static/js/info.js",
  "./static/js/update.js",
  "./static/js/app.js",
  "./vendor/leaflet/leaflet.js",
  "./vendor/leaflet/leaflet.css"
];

self.addEventListener("install", function (e) {
  /* Deliberately no skipWaiting(): a new build waits until the page asks
     for it with "skip-waiting", because somebody pressed Reload. Swapping
     code out from under a recording is the failure this avoids. */
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }));
});

self.addEventListener("message", function (e) {
  if (e.data === "skip-waiting") self.skipWaiting();
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.map(function (k) { return k === CACHE ? null : caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  // Never the live services or the tiles: Firestore, sign-in, OpenStreetMap.
  if (url.origin !== self.location.origin) return;

  e.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.ok && res.type === "basic") {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match("./index.html");
      });
    })
  );
});
