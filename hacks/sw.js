/* Hacks service worker — the game's shell, cached so it opens instantly
   and plays with no connection.

   The shape is Magic Sandbox's sw.js, the house pattern every installable
   app here follows (CLAUDE.md): the worker never takes over by itself, it
   answers "skip-waiting" when the page asks, and CACHE carries the same
   number as window.HK_VERSION in index.html — tools/validate.js refuses to
   let the two drift. Bumping it is what publishes an update. */
var CACHE = "hacks-v19";
var SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/game.css",
  "./js/boot.js",
  "./js/progress.js",
  "./js/armory.js",
  "./js/stage.js",
  "./assets/art/loading.webp",
  "./assets/fonts/barlow-condensed-500.woff2",
  "./assets/fonts/barlow-condensed-700.woff2",
  "./assets/fonts/big-shoulders-stencil-800.woff2",
  "./js/main.js",
  "./js/clock.js",
  "./js/state.js",
  "./js/util.js",
  "./js/save.js",
  "./js/controls.js",
  "./js/brush.js",
  "./js/movement.js",
  "./js/map.js",
  "./js/nav.js",
  "./js/skeleton.js",
  "./js/weapons.js",
  "./js/modes.js",
  "./js/game.js",
  "./js/bots.js",
  "./js/render.js",
  "./js/models.js",
  "./js/gear.js",
  "./js/gunsmith.js",
  "./js/grit.js",
  "./js/ground.js",
  "./js/water.js",
  "./js/torrent.js",
  "./js/materials.js",
  "./js/structures.js",
  "./js/plants.js",
  "./js/ruin.js",
  "./js/garden.js",
  "./assets/plants/plants.webp",
  "./js/rig.js",
  "./js/figures.js",
  "./js/viewmodel.js",
  "./js/camfx.js",
  "./js/shieldfx.js",
  "./js/orient.js",
  "./js/input.js",
  "./js/touch.js",
  "./js/hud.js",
  "./js/audio.js",
  "./js/acoustics.js",
  "./js/surfaces.js",
  "./js/light.js",
  "./js/post.js",
  "./js/medals.js",
  "./js/menus.js",
  "./js/icons.js",
  "./js/info.js",
  "./js/update.js",
  "./js/hackapi.js",
  "./js/hackworker.js",
  "./js/hackui.js",
  "./js/hackdocs.js",
  "./js/editor.js",
  "./js/peer.js",
  "./js/lobby.js",
  "./js/net.js",
  "./js/mpui.js",
  "./js/worldfx.js",
  "./js/fx.js",
  "./js/buy.js",
  "./js/gyro.js",
  "./js/loader.js",
  "./vendor/build/three.module.min.js",
  "./vendor/jsm/loaders/GLTFLoader.js",
  "./vendor/jsm/utils/BufferGeometryUtils.js",
  "./vendor/jsm/utils/SkeletonUtils.js",
  "./vendor/jsm/environments/RoomEnvironment.js",
  "./assets/textures/brick.webp",
  "./assets/textures/brick_arm.webp",
  "./assets/textures/brick_n.webp",
  "./assets/textures/concrete.webp",
  "./assets/textures/concrete_arm.webp",
  "./assets/textures/concrete_n.webp",
  "./assets/textures/container.webp",
  "./assets/textures/container_arm.webp",
  "./assets/textures/container_n.webp",
  "./assets/textures/floor.webp",
  "./assets/textures/floor_n.webp",
  "./assets/textures/galv.webp",
  "./assets/textures/galv_arm.webp",
  "./assets/textures/galv_n.webp",
  "./assets/textures/grating.webp",
  "./assets/textures/grating_n.webp",
  "./assets/textures/panels.webp",
  "./assets/textures/panels_arm.webp",
  "./assets/textures/panels_n.webp",
  "./assets/textures/planks.webp",
  "./assets/textures/planks_arm.webp",
  "./assets/textures/planks_n.webp",
  "./assets/textures/ramp.webp",
  "./assets/textures/ramp_arm.webp",
  "./assets/textures/ramp_n.webp",
  "./assets/textures/roof.webp",
  "./assets/textures/roof_arm.webp",
  "./assets/textures/roof_n.webp",
  "./assets/textures/rust.webp",
  "./assets/textures/rust_arm.webp",
  "./assets/textures/rust_n.webp",
  "./assets/textures/steel.webp",
  "./assets/textures/steel_arm.webp",
  "./assets/textures/steel_n.webp",
  "./assets/textures/tiles.webp",
  "./assets/textures/tiles_arm.webp",
  "./assets/textures/tiles_n.webp",
  "./assets/textures/tread.webp",
  "./assets/textures/tread_arm.webp",
  "./assets/textures/tread_n.webp",
  "./assets/textures/boards.webp",
  "./assets/textures/boards_arm.webp",
  "./assets/textures/boards_n.webp",
  "./assets/textures/peeled.webp",
  "./assets/textures/peeled_arm.webp",
  "./assets/textures/peeled_n.webp",
  "./assets/textures/plaster.webp",
  "./assets/textures/plaster_arm.webp",
  "./assets/textures/plaster_n.webp",
  "./assets/textures/slabedge.webp",
  "./assets/textures/slabedge_arm.webp",
  "./assets/textures/slabedge_n.webp",
  "./assets/textures/glass.webp",
  "./assets/textures/glass_n.webp",
  "./assets/textures/mesh.webp",
  "./assets/textures/mesh_n.webp",
  "./assets/models/human.glb",
  "./assets/sounds/bolt.mp3",
  "./assets/sounds/brick.mp3",
  "./assets/sounds/brick_far.mp3",
  "./assets/sounds/chop.mp3",
  "./assets/sounds/clank.mp3",
  "./assets/sounds/clip.mp3",
  "./assets/sounds/condor.mp3",
  "./assets/sounds/condor_far.mp3",
  "./assets/sounds/dink.mp3",
  "./assets/sounds/draw.mp3",
  "./assets/sounds/grunt.mp3",
  "./assets/sounds/hornet.mp3",
  "./assets/sounds/hornet_far.mp3",
  "./assets/sounds/kestrel.mp3",
  "./assets/sounds/kestrel_far.mp3",
  "./assets/sounds/mauler.mp3",
  "./assets/sounds/mauler_far.mp3",
  "./assets/sounds/pump.mp3",
  "./assets/sounds/rack.mp3",
  "./assets/sounds/reload_mag.mp3",
  "./assets/sounds/reload_rifle.mp3",
  "./assets/sounds/shell.mp3",
  "./assets/sounds/slice.mp3",
  "./assets/sounds/slice2.mp3",
  "./assets/sounds/step1.mp3",
  "./assets/sounds/step2.mp3",
  "./assets/sounds/step3.mp3",
  "./assets/sounds/step4.mp3",
  "./assets/sounds/talon.mp3",
  "./assets/sounds/talon_far.mp3",
  "./assets/sounds/vo_annihilation.mp3",
  "./assets/sounds/vo_combo_breaker.mp3",
  "./assets/sounds/vo_dominating.mp3",
  "./assets/sounds/vo_double_kill.mp3",
  "./assets/sounds/vo_fight.mp3",
  "./assets/sounds/vo_final_round.mp3",
  "./assets/sounds/vo_first_blood.mp3",
  "./assets/sounds/vo_flawless_victory.mp3",
  "./assets/sounds/vo_game_over.mp3",
  "./assets/sounds/vo_headshot.mp3",
  "./assets/sounds/vo_killshot.mp3",
  "./assets/sounds/vo_multi_kill.mp3",
  "./assets/sounds/vo_precision_kill.mp3",
  "./assets/sounds/vo_rampage.mp3",
  "./assets/sounds/vo_revenge_kill.mp3",
  "./assets/sounds/vo_round_winner.mp3",
  "./assets/sounds/vo_team_deathmatch.mp3",
  "./assets/sounds/vo_triple_kill.mp3",
  "./assets/sounds/vo_unstoppable.mp3",
  "./assets/sounds/wasp.mp3",
  "./assets/sounds/wasp_far.mp3",
  "./assets/sounds/splash.mp3",
  "./assets/sounds/wade1.mp3",
  "./assets/sounds/swood1.mp3",
  "./assets/sounds/swood2.mp3",
  "./assets/sounds/swood3.mp3",
  "./assets/sounds/smetal1.mp3",
  "./assets/sounds/smetal2.mp3",
  "./assets/sounds/smetal3.mp3",
  "./assets/sounds/sgrate1.mp3",
  "./assets/sounds/sgrate2.mp3",
  "./assets/sounds/hmetal1.mp3",
  "./assets/sounds/hmetal2.mp3",
  "./assets/sounds/hmetal3.mp3",
  "./assets/sounds/hwood1.mp3",
  "./assets/sounds/hwood2.mp3",
  "./assets/sounds/hwood3.mp3",
  "./assets/sounds/hstone1.mp3",
  "./assets/sounds/hstone2.mp3",
  "./assets/sounds/hstone3.mp3",
  "./assets/sounds/hglass1.mp3",
  "./assets/sounds/hglass2.mp3",
  "./assets/sounds/debris1.mp3",
  "./assets/sounds/debris2.mp3",
  "./assets/sounds/drip1.mp3",
  "./assets/sounds/drip2.mp3",
  "./assets/sounds/drip3.mp3",
  "./assets/sounds/wade2.mp3",
  "./assets/sounds/yelp.mp3",
  "./assets/sounds/cannon.mp3",
  "./assets/sounds/explode.mp3",
  "./assets/sounds/crunch.mp3",
  "./assets/sounds/shield_hit.mp3",
  "./assets/sounds/shield_break.mp3",
  "./assets/sounds/shield_charge.mp3",
  "./assets/sounds/shield_full.mp3",
  "./assets/sounds/bounce.mp3",
  "./assets/sounds/gas.mp3",
  "./assets/sounds/beep.mp3",
  "./assets/sounds/zap.mp3",
  "./assets/sounds/punch.mp3",
  "./assets/sounds/grab.mp3",
  "./assets/sounds/buy.mp3",
  "./assets/sounds/deny.mp3",
  "./assets/icons/icon.svg",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/maskable-512.png",
  "./assets/icons/apple-touch.png"
];

self.addEventListener("install", function (e) {
  /* Deliberately no skipWaiting() here: a new build installs, parks itself
     in "waiting", and takes over only when the page asks (the player
     pressed Reload) or every tab of the old build has closed. Swapping code
     out from under a match in progress is the failure this avoids.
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
