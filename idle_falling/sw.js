/* Idle Falling service worker — the game's shell, cached so it opens
   instantly and falls with no connection.

   Lifted from Ballzooka's sw.js (ballzooka/sw.js), which is Bloomworks',
   Aeons', Hacks' and Magic Sandbox's: the house pattern every installable
   app here follows (CLAUDE.md). The worker never takes over by itself, it
   answers "skip-waiting" when the page asks, and CACHE carries the same
   number as window.IF_VERSION in index.html — tools/validate.js refuses to
   let the two drift, and checks that every file the game needs is listed
   below. Bumping it is what publishes an update.

   The 1k textures under assets/textures/hd/ are deliberately not in the
   shell: they are only for the High and Ultra settings, and the fetch
   handler keeps each one the first time it is asked for. The fall itself
   lives in localStorage, not here, so an update never touches it. */
var CACHE = "idle-falling-v1";
var SHELL = [
  "./",
  "./index.html",
  "./assets/music/cello_43.mp3",
  "./assets/music/cello_50.mp3",
  "./assets/music/cello_53.mp3",
  "./assets/music/cello_57.mp3",
  "./assets/music/cello_60.mp3",
  "./assets/music/piano_45.mp3",
  "./assets/music/piano_49.mp3",
  "./assets/music/piano_53.mp3",
  "./assets/music/piano_57.mp3",
  "./assets/music/piano_61.mp3",
  "./assets/music/piano_65.mp3",
  "./assets/music/piano_69.mp3",
  "./assets/music/piano_73.mp3",
  "./assets/music/piano_77.mp3",
  "./assets/music/piano_81.mp3",
  "./assets/music/piano_85.mp3",
  "./assets/sounds/beep.mp3",
  "./assets/sounds/bounce.mp3",
  "./assets/sounds/burst.mp3",
  "./assets/sounds/buy.mp3",
  "./assets/sounds/clank.mp3",
  "./assets/sounds/coin.mp3",
  "./assets/sounds/crack1.mp3",
  "./assets/sounds/crunch.mp3",
  "./assets/sounds/crystal.mp3",
  "./assets/sounds/deny.mp3",
  "./assets/sounds/dink.mp3",
  "./assets/sounds/explode.mp3",
  "./assets/sounds/ice_break.mp3",
  "./assets/sounds/knock.mp3",
  "./assets/sounds/pebbles.mp3",
  "./assets/sounds/plate.mp3",
  "./assets/sounds/shield_break.mp3",
  "./assets/sounds/stone1.mp3",
  "./assets/sounds/stone2.mp3",
  "./assets/sounds/stone3.mp3",
  "./assets/sounds/stone_break.mp3",
  "./assets/sounds/whoosh.mp3",
  "./assets/sounds/wood_break.mp3",
  "./assets/sounds/wood_hit.mp3",
  "./assets/sounds/wood_hit2.mp3",
  "./assets/sounds/zap.mp3",
  "./assets/textures/basalt.webp",
  "./assets/textures/basalt_arm.webp",
  "./assets/textures/basalt_n.webp",
  "./assets/textures/crate.webp",
  "./assets/textures/crate_arm.webp",
  "./assets/textures/crate_n.webp",
  "./assets/textures/gold_plate.webp",
  "./assets/textures/gold_plate_arm.webp",
  "./assets/textures/gold_plate_n.webp",
  "./assets/textures/ice.webp",
  "./assets/textures/ice_arm.webp",
  "./assets/textures/ice_n.webp",
  "./assets/textures/lava.webp",
  "./assets/textures/lava_arm.webp",
  "./assets/textures/lava_e.webp",
  "./assets/textures/lava_seam.webp",
  "./assets/textures/lava_n.webp",
  "./assets/textures/marble.webp",
  "./assets/textures/marble_arm.webp",
  "./assets/textures/marble_n.webp",
  "./assets/textures/marble_wall.webp",
  "./assets/textures/marble_wall_arm.webp",
  "./assets/textures/marble_wall_n.webp",
  "./assets/textures/mine_rock.webp",
  "./assets/textures/mine_rock_arm.webp",
  "./assets/textures/mine_rock_n.webp",
  "./assets/textures/mossy_wall.webp",
  "./assets/textures/mossy_wall_arm.webp",
  "./assets/textures/mossy_wall_n.webp",
  "./assets/textures/roots.webp",
  "./assets/textures/roots_arm.webp",
  "./assets/textures/roots_n.webp",
  "./assets/textures/rust.webp",
  "./assets/textures/rust_arm.webp",
  "./assets/textures/rust_n.webp",
  "./assets/textures/sandstone.webp",
  "./assets/textures/sandstone_arm.webp",
  "./assets/textures/sandstone_n.webp",
  "./assets/textures/slate.webp",
  "./assets/textures/slate_arm.webp",
  "./assets/textures/slate_n.webp",
  "./assets/textures/volcanic.webp",
  "./assets/textures/volcanic_arm.webp",
  "./assets/textures/volcanic_n.webp",
  "./css/idle.css",
  "./icons/apple-touch.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon.svg",
  "./icons/maskable-512.png",
  "./js/audio.js",
  "./js/data.js",
  "./js/fmt.js",
  "./js/icons.js",
  "./js/info.js",
  "./js/main.js",
  "./js/render.js",
  "./js/rng.js",
  "./js/save.js",
  "./js/sim.js",
  "./js/topics.js",
  "./js/ui.js",
  "./js/update.js",
  "./manifest.webmanifest",
  "./vendor/build/three.module.min.js",
  "./vendor/jsm/environments/RoomEnvironment.js",
  "./vendor/jsm/postprocessing/EffectComposer.js",
  "./vendor/jsm/postprocessing/MaskPass.js",
  "./vendor/jsm/postprocessing/OutputPass.js",
  "./vendor/jsm/postprocessing/Pass.js",
  "./vendor/jsm/postprocessing/RenderPass.js",
  "./vendor/jsm/postprocessing/ShaderPass.js",
  "./vendor/jsm/postprocessing/UnrealBloomPass.js",
  "./vendor/jsm/shaders/CopyShader.js",
  "./vendor/jsm/shaders/LuminosityHighPassShader.js",
  "./vendor/jsm/shaders/OutputShader.js"
];

self.addEventListener("install", function (e) {
  /* Deliberately no skipWaiting() here: a new build installs, parks itself
     in "waiting", and takes over only when the page asks (the player
     pressed Reload) or every tab of the old build has closed. Swapping code
     out from under a fall in progress is the failure this avoids.
     cache: "reload" skips the HTTP cache, so a version's shell is never
     assembled from files the previous deploy left there. */
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(SHELL.map(function (u) { return new Request(u, { cache: "reload" }); }));
  }));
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
  if (url.origin !== self.location.origin) return;
  /* Cache first, never refreshed behind the page's back: a version is
     replaced whole, by the install above, or not at all. */
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.ok && res.type === "basic") {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () {
        if (req.mode === "navigate") return caches.match("./index.html");
        return Response.error();
      });
    })
  );
});
