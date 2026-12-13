/* Dustlight — info sheet
   Lifted from campor/js/info.js (itself from routecast/static/js/info.js).
   One sheet, one registry, delegated clicks on anything carrying
   data-info="<key>". The panel says one line; the explanation lives here,
   so the same copy can be reached from a section header, the Open sheet and
   the menu without drifting. Bodies are trusted HTML written in this file:
   nothing from storage, a photo or the network ever reaches the sheet. */
"use strict";

var DL = DL || {};

DL.info = (function () {
  var TOPICS = {
    presets: {
      title: "Presets",
      body: "<p>Each preset is a full set of sliders, tuned for a different kind of night. The thumbnails are your photo with that preset applied, so pick by eye.</p><p>Applying one keeps what belongs to the photo rather than the look: exposure, white balance, the bottom trim and foreground protection. Everything else can be fine-tuned afterwards.</p><p><strong>Auto</strong> works the other way round: it measures the photo and sets white balance, dust and stars from what it finds. With a sky map, white balance comes from the real colours of the catalogue stars it matched.</p>"
    },
    light: {
      title: "Light",
      body: "<p>Applied first, to the photo as it came off the camera, so everything after it works on balanced light.</p><p><strong>Temperature</strong> and <strong>Tint</strong> are white balance. The tracks are coloured the way the photo will move.</p><p>These three are kept when you apply a preset.</p>"
    },
    sky: {
      title: "Sky",
      body: "<p>Light pollution and airglow lie over a night sky as a smooth gradient. Dustlight fits a smooth surface to the sky's background and takes it away, then lays a clean sky colour back at <strong>Sky level</strong>, tinted by <strong>Sky tone</strong>.</p><p><strong>Gradient model</strong> is how bendy that surface may be. Detailed follows a lumpy glow better but can start eating real structure; Simple cannot.</p><p>The ground is left out of the fit, so a dark hill does not drag the model down at the horizon. With a sky map, the Milky Way is left out too (<strong>Milky Way protection</strong>), so it is not mistaken for glow.</p><p><strong>Trim bottom</strong> crops the bottom of the frame away, for a foreground you do not want at all.</p>"
    },
    dust: {
      title: "Dust",
      body: "<p>The dust lanes and glow of the Milky Way are large, faint structures. With the stars lifted out and the gradient gone, what is left is boosted (<strong>Dust boost</strong>) at the size set by <strong>Dust scale</strong>, and finer detail is added back on top (<strong>Fine detail</strong>), smoothed by <strong>Noise reduction</strong>.</p><p>With a sky map, the boost can follow where the Milky Way really is (<strong>Milky Way focus</strong>), give known nebulae their colour (<strong>Nebula boost</strong>) and back off where cloud hides the stars (<strong>Cloud suppression</strong>).</p>"
    },
    stars: {
      title: "Stars",
      body: "<p>Stars are split from the sky and recombined at the end, so they can be dimmed or lifted separately from the dust.</p><p><strong>Star size</strong> sets what counts as a star: anything smaller is lifted out. <strong>Star floor</strong> drops the faintest points, which are mostly noise. <strong>Star color</strong> deepens or flattens their colours.</p>"
    },
    color: {
      title: "Color",
      body: "<p><strong>Saturation</strong> scales every colour; <strong>Vibrance</strong> lifts the muted ones more than the bright ones.</p><p><strong>Green removal</strong> takes out the green cast that airglow and sensors put into night skies. It does not touch protected ground, so grass stays green.</p>"
    },
    tone: {
      title: "Tone",
      body: "<p>The final curve, over the whole image, ground included. Brightness bends the midtones, Contrast is an S-curve, Blacks sets where black starts, and Highlights eases the brightest parts.</p>"
    },
    mask: {
      title: "Foreground mask",
      body: "<p>Sky edits are wrong for the ground. Removing a gradient, laying down a sky level and boosting dust turn a dark hill into a grey, noisy smear.</p><p>So Dustlight looks for the ground: parts of the frame darker than the sky and with no stars in them, connected to the bottom edge. Everything under a ground cell in its column counts too, because the ground does not float. With a sky map it also uses stars that should be visible and are not.</p><p><strong>Protect foreground</strong> sets how much of the sky work is skipped there. At 100% the ground gets only Light, Color and Tone, as shot otherwise. <strong>Mask sensitivity</strong> moves the line: higher calls more of the frame ground.</p><p><strong>Show mask</strong> paints the mask red over the photo, so you can check it.</p>"
    },
    skymap: {
      title: "Sky map",
      body: "<p>Dustlight matches the stars in your photo to a catalogue of about 5,000 stars, which tells it exactly which part of the sky you shot and how your lens draws it. That runs on this device, in a few seconds, every time a photo opens.</p><p>From that it knows where the Milky Way, the nebulae and the constellations are, and which catalogue stars are missing (cloud, or the ground). The sliders marked <strong>SKY</strong> use it.</p><p>It needs a fair number of clear stars. A wide field with a dark sky works best; a short lens on a bright town sky may not solve, and the editor works as usual without it.</p><p>The overlay is a picture only. It is drawn into an export only if you ask for labels.</p>"
    },
    open: {
      title: "What opens",
      body: "<p>JPEG, PNG and WebP open as they are.</p><p>A camera RAW file (RAF, DNG, CR2, CR3, NEF, ARW, ORF, RW2) opens through the full-size JPEG preview the camera stored inside it. That is the camera's own rendering, not the raw sensor data, so it carries the camera's white balance and noise reduction.</p><p>The photo never leaves this device. Nothing is uploaded; there is no server.</p>"
    },
    export: {
      title: "Export",
      body: "<p>The preview is worked at a reduced size so the sliders stay live. Export runs the whole edit again at the size you choose, so detail and stars are sharper than the preview.</p><p>Very large sizes need a lot of memory. If a size fails, a smaller one will work.</p>"
    },
    gestures: {
      title: "Shortcuts",
      body: "<p><strong>Hold</strong> the photo, or Before, to see the original.</p><p><strong>Double-tap</strong> a slider to put it back to its default.</p><p>On a keyboard: <kbd>\\</kbd> before and after, <kbd>Z</kbd> zoom, <kbd>Ctrl</kbd> <kbd>Z</kbd> undo, <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>Z</kbd> redo, <kbd>M</kbd> show the mask.</p>"
    }
  };

  var sheet = null, scrim = null;

  function open(key) {
    var topic = TOPICS[key];
    if (!topic) return;
    if (!sheet) build();
    sheet.querySelector(".info-title").textContent = topic.title;
    sheet.querySelector(".info-body").innerHTML = topic.body;
    sheet.hidden = false;
    scrim.hidden = false;
    sheet.focus();
  }

  function close() {
    if (sheet) sheet.hidden = true;
    if (scrim) scrim.hidden = true;
  }

  function build() {
    scrim = document.createElement("div");
    scrim.className = "info-scrim";
    scrim.hidden = true;
    scrim.addEventListener("click", close);
    document.body.appendChild(scrim);

    sheet = document.createElement("div");
    sheet.className = "info-sheet";
    sheet.hidden = true;
    sheet.tabIndex = -1;
    sheet.setAttribute("role", "dialog");
    sheet.innerHTML = '<div class="info-header"><h3 class="info-title"></h3><button class="info-close" aria-label="Close">' + DL.icons.icon("x") + '</button></div><div class="info-body"></div>';
    sheet.querySelector(".info-close").addEventListener("click", close);
    document.body.appendChild(sheet);

    sheet.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { close(); e.preventDefault(); }
    });
  }

  document.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-info]");
    if (btn) { open(btn.getAttribute("data-info")); e.preventDefault(); e.stopPropagation(); }
  }, true);

  return { open: open, close: close, keys: function () { return Object.keys(TOPICS); } };
})();
