/* sw.js — Campor
 *
 * Same shape as rubiks/sw.js: network-first for navigations, JS and CSS so a
 * deploy is picked up on the next load; the worker never takes over by
 * itself, the page asks with "skip-waiting".
 *
 * Two additions this app needs:
 *
 * 1. Vendor files (the runtimes, the models, about 60 MB in all) are
 *    cache-first in their own cache, LIB, which carries the vendor version
 *    rather than the app's. Activating a new app version clears old shell
 *    caches and leaves LIB alone, so an update costs kilobytes, not the
 *    model again. js/depth-worker.js writes the model into the same cache
 *    itself, so it is kept even on the first visit, before this worker
 *    controls the page.
 *
 * 2. Every response in scope carries COOP/COEP headers. GitHub Pages cannot
 *    set headers, and without them the page is not cross-origin isolated,
 *    which means no SharedArrayBuffer and so single-threaded WebAssembly:
 *    a phone without WebGPU makes depth three to four times slower. Every
 *    resource here is same-origin, so require-corp costs nothing. */
"use strict";

var VERSION = "campor-v2";
var ASSET_V = "2";
var SHELL = VERSION + "-shell";
var LIB = "campor-lib-1";

var SHELL_FILES = [
  "./",
  "./index.html",
  "./manifest.webmanifest?v=" + ASSET_V,
  "./css/campor.css?v=" + ASSET_V,
  "./js/icons.js?v=" + ASSET_V,
  "./js/info.js?v=" + ASSET_V,
  "./js/update.js?v=" + ASSET_V,
  "./js/camera.js?v=" + ASSET_V,
  "./js/depth.js?v=" + ASSET_V,
  "./js/depth-worker.js?v=" + ASSET_V,
  "./js/subject.js?v=" + ASSET_V,
  "./js/render.js?v=" + ASSET_V,
  "./js/app.js?v=" + ASSET_V,
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch.png"
];

/* Small enough to fetch at install, so the person finder works offline
   from the second launch. The depth model and the 22 MB runtime are left
   to the depth worker, which fetches only the one this device will use. */
var LIB_FILES = [
  "./vendor/ort/ort.webgpu.min.mjs",
  "./vendor/ort/ort-wasm-simd-threaded.jsep.mjs",
  "./vendor/mediapipe/vision_bundle.mjs",
  "./vendor/mediapipe/wasm/vision_wasm_internal.js",
  "./vendor/mediapipe/selfie_segmenter.tflite",
  "./vendor/mediapipe/blaze_face_short_range.tflite"
];

self.addEventListener("install", function (e) {
  e.waitUntil(Promise.all([
    caches.open(SHELL).then(function (c) {
      return Promise.all(SHELL_FILES.map(function (u) { return c.add(u).catch(function () {}); }));
    }),
    caches.open(LIB).then(function (c) {
      return Promise.all(LIB_FILES.map(function (u) {
        return c.match(u).then(function (hit) { return hit || c.add(u).catch(function () {}); });
      }));
    })
  ]));
  /* No skipWaiting() here. The page asks with "skip-waiting" when the user
     says so, not between two shots. */
});

self.addEventListener("message", function (e) {
  if (e.data === "skip-waiting") self.skipWaiting();
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k.indexOf("campor-") !== 0) return;
        if (k.indexOf(VERSION) === 0 || k === LIB) return;
        return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

function isolated(res) {
  if (!res || res.type === "opaque" || res.type === "opaqueredirect" || res.status === 0) return res;
  var h = new Headers(res.headers);
  h.set("Cross-Origin-Embedder-Policy", "require-corp");
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  h.set("Cross-Origin-Resource-Policy", "same-origin");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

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

/* Vendor URLs never change content without changing LIB, so a hit is final.
   The worker stores the model under its plain URL; match ignoring the query. */
function cacheFirst(req) {
  return caches.open(LIB).then(function (c) {
    return c.match(req, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.ok && res.status === 200) c.put(req, res.clone()).catch(function () {});
        return res;
      });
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
  if (url.origin !== self.location.origin) return;
  /* Range requests are left to the network; a cached whole body is not a
     206 and the browser would refuse it. */
  if (req.headers.get("range")) return;

  var p = url.pathname;
  var out;
  if (p.indexOf("/vendor/") !== -1) out = cacheFirst(req);
  else if (req.mode === "navigate" || /\.(?:js|mjs|css)$/.test(p)) out = networkFirst(req);
  else out = staleWhileRevalidate(req);
  e.respondWith(out.then(isolated));
});
