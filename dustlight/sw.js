/* Dustlight service worker — caches the editor shell so it opens instantly
   and works offline.

   CACHE is the app version: index.html declares the same number as
   window.DL_VERSION, and tools/validate.js refuses to let the two drift.
   Bumping it is what publishes an update.

   The worker never takes over on its own. A new build installs, parks itself
   in `waiting`, and stays there until the page sends "skip-waiting". */
var CACHE = "dustlight-v2";
var SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./assets/mw.png",
  "./assets/sky.json",
  "./assets/sample-jpeg.jpg",
  "./assets/sample-raf.jpg"
];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (names) {
      return Promise.all(
        names
          .filter(function (n) { return n.startsWith("dustlight-") && n !== CACHE; })
          .map(function (n) { return caches.delete(n); })
      );
    })
  );
});

self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  e.respondWith(
    caches.match(e.request).then(function (r) { return r || fetch(e.request); })
  );
});

self.addEventListener("message", function (e) {
  if (e.data === "skip-waiting") self.skipWaiting();
});
