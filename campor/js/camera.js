/* Campor — the camera
 *
 * One source at a time: the live camera, or a still photo opened from the
 * device. Either way the rest of the app sees an element it can draw, its
 * size, and whether it moves.
 *
 * Zoom is split in two. Where the camera track offers a zoom constraint
 * (most Android phones), as much of the asked-for zoom as the sensor can
 * give is asked of the sensor, because a crop of the sensor is sharper than
 * a crop of the stream; whatever is left is a digital crop in the renderer. */
"use strict";

var CP = CP || {};

CP.camera = (function () {
  var video = null;
  var stream = null, track = null;
  var facing = "environment";
  var hw = { supported: false, min: 1, max: 1, current: 1 };
  var still = null;          /* { el, w, h } for a photo */

  function stopStream() {
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    stream = null; track = null;
    hw = { supported: false, min: 1, max: 1, current: 1 };
  }

  function start(face) {
    if (face) facing = face;
    stopStream();
    still = null;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return Promise.reject(new Error("unsupported"));
    }
    var want = {
      audio: false,
      video: {
        facingMode: { ideal: facing },
        width: { ideal: 1920 }, height: { ideal: 1440 },
        aspectRatio: { ideal: 4 / 3 },
        frameRate: { ideal: 30 }
      }
    };
    return navigator.mediaDevices.getUserMedia(want).then(function (s) {
      stream = s;
      track = s.getVideoTracks()[0];
      video.srcObject = s;
      video.muted = true;
      var caps = {};
      try { caps = track.getCapabilities ? track.getCapabilities() : {}; } catch (e) {}
      if (caps.zoom && caps.zoom.max > caps.zoom.min) {
        hw = { supported: true, min: caps.zoom.min, max: caps.zoom.max, current: 1 };
        try { hw.current = track.getSettings().zoom || 1; } catch (e) {}
      }
      var settings = {};
      try { settings = track.getSettings(); } catch (e) {}
      if (settings.facingMode) facing = settings.facingMode;
      return video.play().catch(function () {}).then(function () {
        return new Promise(function (resolve) {
          if (video.videoWidth) { resolve(); return; }
          video.addEventListener("loadedmetadata", function () { resolve(); }, { once: true });
        });
      });
    });
  }

  function openFile(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        stopStream();
        video.srcObject = null;
        /* Drawn once into a canvas so every later read is the decoded
           pixels, not a re-decode, and orientation is already applied. */
        var c = document.createElement("canvas");
        var s = Math.min(1, 3200 / Math.max(img.naturalWidth, img.naturalHeight));
        c.width = Math.round(img.naturalWidth * s);
        c.height = Math.round(img.naturalHeight * s);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        still = { el: c, w: c.width, h: c.height };
        resolve();
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("That file is not an image this browser can read.")); };
      img.src = url;
    });
  }

  /* Ask the sensor for what it can give of z; resolve with what it gave. */
  function setHardwareZoom(z) {
    if (!hw.supported || !track) return Promise.resolve(1);
    var target = Math.max(hw.min, Math.min(hw.max, z));
    if (Math.abs(target - hw.current) < 0.01) return Promise.resolve(hw.current);
    var p = track.applyConstraints({ advanced: [{ zoom: target }] }).then(function () {
      hw.current = target;
      return target;
    }, function () { return hw.current; });
    return p;
  }

  return {
    init: function (el) { video = el; },
    start: start,
    stop: stopStream,
    openFile: openFile,
    setHardwareZoom: setHardwareZoom,
    hardwareZoom: function () { return hw.supported ? hw.current : 1; },
    facing: function () { return facing; },
    live: function () { return !!stream; },
    /* What to draw, or null when there is nothing yet. */
    source: function () {
      if (still) return { el: still.el, w: still.w, h: still.h, still: true };
      if (stream && video.readyState >= 2 && video.videoWidth) return { el: video, w: video.videoWidth, h: video.videoHeight, still: false };
      return null;
    },
    canFlip: function () { return !!stream; }
  };
})();
