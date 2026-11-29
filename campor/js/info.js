/* Campor — info sheet
   Lifted from rubiks/js/info.js (itself from routecast/static/js/info.js).
   One sheet, one registry, delegated clicks. Copy lives here, not in the
   markup. */
"use strict";

var CP = CP || {};

CP.info = (function () {
  var TOPICS = {
    depth: {
      title: "The depth map",
      body: "<p>Every frame, a small neural network (<strong>Depth Anything V2 Small</strong>) guesses how far away each part of the picture is. That map alone decides how much each pixel is blurred, so a shoulder in front of the face blurs differently from a wall behind it.</p><p>It runs <strong>on this device</strong>: on the graphics chip where the browser allows it (GPU), otherwise on the processor (CPU). Nothing is uploaded. The chip shows which, and how long one map takes.</p><p>The model is about 27 MB. It downloads once and is kept, so the next launch starts at once. While it loads the first time, a stand-in map shaped like a portrait is used, so the camera works from the first frame.</p><p>The picture is drawn at your screen's frame rate; the depth map updates as fast as the device can make one, and the picture always uses the newest.</p>"
    },
    aperture: {
      title: "Aperture",
      body: "<p>The f-number of the simulated lens. <strong>Smaller numbers blur more</strong>: f/1.4 melts the background, f/8 keeps most of the scene recognisable, f/16 is nearly everything sharp.</p><p>As with a real lens, the blur grows with distance from the focal plane, on both sides of it: things nearer than the subject blur too.</p><p>Bright points in the background become discs (<strong>bokeh</strong>). Turn that off in settings for a smoother blur.</p>"
    },
    focus: {
      title: "Focus",
      body: "<p><strong>AF</strong> keeps the focus on the subject and follows it as it moves.</p><p>Drag the slider to focus by hand: left is near, right is far. That switches to <strong>MF</strong>, and the focus stays where you put it until you press AF again.</p><p>Tapping the picture picks a subject and goes back to AF.</p>"
    },
    subject: {
      title: "The subject",
      body: "<p>The subject decides one thing: <strong>where the lens is focused</strong>. The blur itself comes from the depth map alone, as through a real lens: the further something is from the subject's distance, in front or behind, the softer it gets. Nothing is cut out and pasted sharp.</p><p>In <strong>Auto</strong>, the camera looks for people and focuses on the face of the nearest, most central one. With nobody in frame it focuses on the nearer part of the middle of the picture.</p><p><strong>Tap a person</strong> to pick them; the focus follows their face as they move. <strong>Tap anything else</strong> (a cup, a flower) to focus at that spot. Double-tap, or press Auto, to go back.</p><p>Because it is a real depth of field, a wide aperture can leave an ear or a shoulder a little soft while the eyes are sharp. Close the aperture to bring more of the person in.</p>"
    },
    zoom: {
      title: "Zoom",
      body: "<p>Where the camera can zoom (most Android phones), as much of each step as it can is done by the camera itself, which is sharper. The rest is a crop of the picture, and 5x and 10x on most phones are mostly crop.</p><p>Longer lenses blur the background more at the same f-number, and so does this.</p>"
    },
    view: {
      title: "Views",
      body: "<p>The layers button cycles through three views of the same live picture.</p><p><strong>Photo</strong> is the finished image.</p><p><strong>Depth</strong> shows the depth map: near is pale, far is dark violet. The thin cyan line is where the focal plane cuts through the scene.</p><p><strong>Focus zone</strong> greys out everything that will be blurred and keeps in colour what this aperture holds sharp. Close the aperture and watch it grow.</p>"
    },
    quality: {
      title: "Quality",
      body: "<p>How finely the blur is computed. <strong>Auto</strong> starts in the middle and moves down if frames take too long, or up if there is room.</p><p>The saved photo is always drawn at the camera's full resolution, whatever this is set to; quality only changes the smoothness of the blur.</p>"
    },
    photos: {
      title: "Your photos",
      body: "<p>Photos are kept <strong>in this tab only</strong>, until you save or share them. Nothing is uploaded and nothing is stored on a server.</p><p>Closing or reloading the tab drops any photo you have not saved, so save the ones you want.</p><p>The camera turns off whenever the app is out of sight, and on again when you come back.</p>"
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
    sheet.innerHTML = '<div class="info-header"><h3 class="info-title"></h3><button class="info-close" aria-label="Close">' + CP.icons.icon("x") + '</button></div><div class="info-body"></div>';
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
