/* ============================================================
   Bulong — the map

   Leaflet and OpenStreetMap tiles, as RouteCast uses them, darkened in CSS
   (the "dim" treatment RouteCast gives raster maps) so a whole street of
   tiles is one quiet colour and the light on it is the whispers'.

   Each whisper is drawn as mist: a circle in a pane that is blurred as a
   whole, positioned by BL.geo.hint so it never gives away the spot, with
   its fireflies (BL.fireflies) drifting inside it. One that is open — you
   are standing in it — gets warmer and breathes. Mist is gold for a
   whisper people kept, pale blue for one they let fade.

   The map follows you until you drag it, and the round button brings it
   back. It only ever shows whispers around where you actually are; dragging
   it across town shows an empty town.
   ============================================================ */
BL.map = (function () {
  "use strict";

  var map = null, follow = true, ready = false;
  var me = null, meRing = null;
  var layers = {};        // id -> L.circle
  var mineLayers = {};    // id -> L.circleMarker
  var onFollow = null;

  function init(el) {
    if (typeof L === "undefined") return false;
    map = L.map(el, {
      zoomControl: false,
      attributionControl: true,
      minZoom: 13,
      maxZoom: 18,
      zoomSnap: 0.5,
      tap: false
    }).setView([14.5995, 120.9842], 16);
    map.attributionControl.setPrefix(false);

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      // keepBuffer 1: fewer off-screen tiles fetched and kept. This map is
      // looked at standing still, not flung around.
      keepBuffer: 1
    }).addTo(map);

    map.createPane("mist").style.zIndex = 410;
    map.createPane("glow").style.zIndex = 420;
    map.createPane("me").style.zIndex = 430;

    map.on("dragstart", function () { setFollow(false); });
    ready = true;
    return true;
  }

  function setFollow(on) {
    follow = on;
    if (onFollow) onFollow(on);
  }

  function showMe(fix) {
    if (!ready) return;
    var ll = [fix.lat, fix.lon];
    if (!me) {
      meRing = L.circle(ll, { pane: "glow", radius: fix.acc || 20, className: "bl-acc", interactive: false }).addTo(map);
      me = L.circleMarker(ll, { pane: "me", radius: 6, className: "bl-me", interactive: false }).addTo(map);
      map.setView(ll, 17, { animate: false });
    } else {
      me.setLatLng(ll);
      meRing.setLatLng(ll).setRadius(Math.min(fix.acc || 20, 300));
      if (follow) map.panTo(ll, { animate: true, duration: 0.6 });
    }
  }

  /* pins: [{id, lat, lon, createdAt, expiresAt}], fix: {lat, lon, acc},
     open: {id: true} for whispers you are standing in. */
  function draw(pins, fix, open) {
    if (!ready) return;
    var keep = {}, now = Date.now(), swarm = [];
    pins.forEach(function (p) {
      keep[p.id] = true;
      var d = BL.haversine(fix, p);
      var h = BL.geo.hint(p, d);
      var life = (p.expiresAt - now) / (p.expiresAt - (p.createdAt || p.expiresAt - BL_CONFIG.LIFETIME_H * 3600e3));
      var fade = 0.35 + 0.65 * BL.clamp(life, 0, 1);
      var isOpen = !!open[p.id];
      var st = BL.whispers.standing(p);
      var cls = "bl-mist is-" + st + (isOpen ? " is-open" : h.last ? " is-near" : "");
      var l = layers[p.id];
      if (!l) {
        l = layers[p.id] = L.circle([h.lat, h.lon], { pane: "mist", radius: h.r, className: cls, interactive: false }).addTo(map);
      } else {
        l.setLatLng([h.lat, h.lon]).setRadius(h.r);
      }
      // className is fixed at creation in Leaflet; the element is ours to change.
      var path = l.getElement && l.getElement();
      if (path) {
        path.setAttribute("class", cls + " leaflet-interactive");
        path.style.opacity = String(fade);
      }
      swarm.push({ id: p.id, lat: h.lat, lon: h.lon, r: h.r, step: h.step, standing: st, open: isOpen, fade: fade });
    });
    Object.keys(layers).forEach(function (id) {
      if (!keep[id]) { map.removeLayer(layers[id]); delete layers[id]; }
    });
    if (BL.fireflies) BL.fireflies.set(swarm);
  }

  /* Your own whispers: you were there, so they are shown where they are. */
  function drawMine(list) {
    if (!ready) return;
    var keep = {};
    list.forEach(function (m) {
      keep[m.id] = true;
      if (!mineLayers[m.id]) {
        mineLayers[m.id] = L.circleMarker([m.lat, m.lon], { pane: "glow", radius: 5, className: "bl-mine", interactive: false }).addTo(map);
      }
    });
    Object.keys(mineLayers).forEach(function (id) {
      if (!keep[id]) { map.removeLayer(mineLayers[id]); delete mineLayers[id]; }
    });
  }

  return {
    init: init,
    showMe: showMe,
    draw: draw,
    drawMine: drawMine,
    recenter: function (fix) {
      setFollow(true);
      if (ready && fix) map.setView([fix.lat, fix.lon], Math.max(map.getZoom(), 16));
    },
    onFollow: function (fn) { onFollow = fn; },
    following: function () { return follow; },
    invalidate: function () { if (ready) map.invalidateSize(); },
    leaflet: function () { return map; }
  };
})();
