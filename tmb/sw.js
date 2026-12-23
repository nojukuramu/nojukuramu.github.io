/* The Magic Blades service worker — the shell, cached so it opens at once and plays with no connection.
   Lifted from Hacks (hacks/sw.js), the house pattern: it never takes over by itself, it answers "skip-waiting", and CACHE
   carries the same number as TMB_VERSION in index.html. `node tools/validate.js --shell` writes the list below. */
var CACHE = "tmb-v1";
var SHELL = [
  "./", "./index.html",
  "./assets/fonts/alegreya-500.woff2",
  "./assets/fonts/alegreya-500i.woff2",
  "./assets/fonts/alegreya-sans-500.woff2",
  "./assets/fonts/alegreya-sans-700.woff2",
  "./assets/fonts/grenze-600.woff2",
  "./assets/icons/apple-touch.png",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/icon.svg",
  "./assets/icons/maskable-512.png",
  "./assets/map.webp",
  "./assets/models/moves.bin",
  "./assets/models/people.bin",
  "./assets/models/people.json",
  "./assets/models/people.webp",
  "./assets/sounds/anvil1.mp3",
  "./assets/sounds/anvil2.mp3",
  "./assets/sounds/anvil3.mp3",
  "./assets/sounds/bark1.mp3",
  "./assets/sounds/bark2.mp3",
  "./assets/sounds/beep.mp3",
  "./assets/sounds/bell.mp3",
  "./assets/sounds/buy.mp3",
  "./assets/sounds/chop.mp3",
  "./assets/sounds/creak1.mp3",
  "./assets/sounds/creak2.mp3",
  "./assets/sounds/creak3.mp3",
  "./assets/sounds/crow1.mp3",
  "./assets/sounds/crow2.mp3",
  "./assets/sounds/crow3.mp3",
  "./assets/sounds/crunch.mp3",
  "./assets/sounds/debris1.mp3",
  "./assets/sounds/deny.mp3",
  "./assets/sounds/draw.mp3",
  "./assets/sounds/drip1.mp3",
  "./assets/sounds/drip2.mp3",
  "./assets/sounds/drip3.mp3",
  "./assets/sounds/exhale.mp3",
  "./assets/sounds/explode.mp3",
  "./assets/sounds/flag.mp3",
  "./assets/sounds/forge.mp3",
  "./assets/sounds/grab.mp3",
  "./assets/sounds/growl1.mp3",
  "./assets/sounds/growl2.mp3",
  "./assets/sounds/growl3.mp3",
  "./assets/sounds/heart.mp3",
  "./assets/sounds/hglass1.mp3",
  "./assets/sounds/hmetal1.mp3",
  "./assets/sounds/hmetal2.mp3",
  "./assets/sounds/hmetal3.mp3",
  "./assets/sounds/howl.mp3",
  "./assets/sounds/hstone1.mp3",
  "./assets/sounds/hstone2.mp3",
  "./assets/sounds/hstone3.mp3",
  "./assets/sounds/hwood1.mp3",
  "./assets/sounds/hwood2.mp3",
  "./assets/sounds/leaf1.mp3",
  "./assets/sounds/leaf2.mp3",
  "./assets/sounds/leaf3.mp3",
  "./assets/sounds/leaf4.mp3",
  "./assets/sounds/leather.mp3",
  "./assets/sounds/owl1.mp3",
  "./assets/sounds/owl2.mp3",
  "./assets/sounds/pant.mp3",
  "./assets/sounds/paper.mp3",
  "./assets/sounds/pebbles.mp3",
  "./assets/sounds/pecker.mp3",
  "./assets/sounds/punch.mp3",
  "./assets/sounds/rooster1.mp3",
  "./assets/sounds/rooster2.mp3",
  "./assets/sounds/sheep1.mp3",
  "./assets/sounds/sheep2.mp3",
  "./assets/sounds/sheep3.mp3",
  "./assets/sounds/shield_break.mp3",
  "./assets/sounds/shield_full.mp3",
  "./assets/sounds/shield_hit.mp3",
  "./assets/sounds/slice.mp3",
  "./assets/sounds/slice2.mp3",
  "./assets/sounds/snow1.mp3",
  "./assets/sounds/snow2.mp3",
  "./assets/sounds/snow3.mp3",
  "./assets/sounds/snow4.mp3",
  "./assets/sounds/splash.mp3",
  "./assets/sounds/step1.mp3",
  "./assets/sounds/step2.mp3",
  "./assets/sounds/step3.mp3",
  "./assets/sounds/step4.mp3",
  "./assets/sounds/swood1.mp3",
  "./assets/sounds/swood2.mp3",
  "./assets/sounds/swood3.mp3",
  "./assets/sounds/thunder1.mp3",
  "./assets/sounds/thunder2.mp3",
  "./assets/sounds/wade1.mp3",
  "./assets/sounds/wade2.mp3",
  "./assets/sounds/wail1.mp3",
  "./assets/sounds/wail2.mp3",
  "./assets/sounds/whisper1.mp3",
  "./assets/sounds/whisper2.mp3",
  "./assets/sounds/wolves1.mp3",
  "./assets/sounds/wolves2.mp3",
  "./assets/sounds/wolves3.mp3",
  "./assets/sounds/zap.mp3",
  "./assets/textures/leaves.webp",
  "./assets/textures/surfaces.webp",
  "./assets/textures/surfaces_n.webp",
  "./assets/ui/bar.webp",
  "./assets/ui/frame.webp",
  "./assets/ui/leather.webp",
  "./assets/ui/note.webp",
  "./assets/ui/paper.webp",
  "./assets/ui/ribbon.webp",
  "./assets/ui/ring.webp",
  "./assets/ui/seal.webp",
  "./assets/ui/slot.webp",
  "./assets/ui/socket.webp",
  "./assets/ui/wood.webp",
  "./css/forge.css",
  "./css/game.css",
  "./css/skin.css",
  "./css/touch.css",
  "./js/ambience.js",
  "./js/arms.js",
  "./js/audio.js",
  "./js/beasts.js",
  "./js/body.js",
  "./js/camera.js",
  "./js/clock.js",
  "./js/combat.js",
  "./js/controls.js",
  "./js/craft.js",
  "./js/crowd.js",
  "./js/feel.js",
  "./js/foes.js",
  "./js/folk.js",
  "./js/gather.js",
  "./js/gfx.js",
  "./js/hero.js",
  "./js/input.js",
  "./js/items.js",
  "./js/life.js",
  "./js/magic/compile.js",
  "./js/magic/fields.js",
  "./js/magic/magicfx.js",
  "./js/magic/parcels.js",
  "./js/magic/primer.js",
  "./js/magic/react.js",
  "./js/magic/recognize.js",
  "./js/magic/signs.js",
  "./js/magic/substance.js",
  "./js/main.js",
  "./js/mesh.js",
  "./js/mood.js",
  "./js/movement.js",
  "./js/moves.js",
  "./js/music.js",
  "./js/nests.js",
  "./js/net.js",
  "./js/orient.js",
  "./js/paint.js",
  "./js/peer.js",
  "./js/people.js",
  "./js/pose.js",
  "./js/quests.js",
  "./js/save.js",
  "./js/state.js",
  "./js/story.js",
  "./js/surfaces.js",
  "./js/touch.js",
  "./js/trade.js",
  "./js/ui/forge.js",
  "./js/ui/hud.js",
  "./js/ui/icons.js",
  "./js/ui/info.js",
  "./js/ui/map.js",
  "./js/ui/menus.js",
  "./js/ui/stage.js",
  "./js/update.js",
  "./js/util.js",
  "./js/wilds.js",
  "./js/world/air.js",
  "./js/world/brush.js",
  "./js/world/build.js",
  "./js/world/castle.js",
  "./js/world/cities.js",
  "./js/world/dens.js",
  "./js/world/flora.js",
  "./js/world/forms.js",
  "./js/world/geo.js",
  "./js/world/giant.js",
  "./js/world/lore.js",
  "./js/world/places.js",
  "./js/world/railroute.js",
  "./js/world/shade.js",
  "./js/world/sky.js",
  "./js/world/terrain.js",
  "./js/world/tiles.js",
  "./js/world/towns.js",
  "./js/world/vista.js",
  "./js/world/worker.js",
  "./manifest.webmanifest",
  "./vendor/build/three.module.min.js"
];

self.addEventListener("install", function (e) {
  /* Deliberately no skipWaiting() here: a new build installs, parks itself
     in "waiting", and takes over only when the page asks (the player
     pressed Reload) or every tab of the old build has closed. Swapping code
     out from under a journey is the failure this avoids.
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
