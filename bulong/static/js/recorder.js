/* ============================================================
   Bulong — recording a whisper

   MediaRecorder, mono, with the phone's own echo cancellation and noise
   suppression on, at 16 kbit/s. That is a phone call's worth of voice and
   about 2 KB a second, so the longest whisper is ~60 KB before it becomes
   text. Opus in WebM is asked for first (Chrome, Firefox, Android, newer
   Safari); Safari that cannot gives AAC in MP4, which it then plays back
   too. Whatever was recorded, its type travels with it.

   The microphone is released the moment recording stops, so the phone's
   "in use" light goes out when the person expects it to.
   ============================================================ */
BL.recorder = (function () {
  "use strict";

  var TYPES = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm"];

  function pick() {
    if (typeof MediaRecorder === "undefined") return null;
    for (var i = 0; i < TYPES.length; i++) {
      try { if (MediaRecorder.isTypeSupported(TYPES[i])) return TYPES[i]; } catch (e) {}
    }
    return "";
  }

  function supported() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && pick() !== null);
  }

  /* start({onLevel(0..1), onTick(seconds)}) resolves to a handle with
     stop() -> Promise<{blob, mime, seconds}> and cancel(). */
  function start(opts) {
    opts = opts || {};
    return navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: false
    }).then(function (stream) {
      var mime = pick();
      var rec;
      try {
        rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: BL_CONFIG.BITRATE }
                                             : { audioBitsPerSecond: BL_CONFIG.BITRATE });
      } catch (e) {
        rec = new MediaRecorder(stream);
      }
      var chunks = [], t0 = Date.now(), done = null, cancelled = false;
      var ac = null, an = null, buf = null, raf = 0, tick = 0;

      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        an = ac.createAnalyser();
        an.fftSize = 512;
        buf = new Uint8Array(an.fftSize);
        ac.createMediaStreamSource(stream).connect(an);
      } catch (e) { ac = null; }

      function level() {
        if (an) {
          an.getByteTimeDomainData(buf);
          var sum = 0;
          for (var i = 0; i < buf.length; i++) { var v = (buf[i] - 128) / 128; sum += v * v; }
          if (opts.onLevel) opts.onLevel(Math.min(1, Math.sqrt(sum / buf.length) * 4));
        }
        raf = requestAnimationFrame(level);
      }

      function release() {
        cancelAnimationFrame(raf);
        clearInterval(tick);
        stream.getTracks().forEach(function (t) { t.stop(); });
        if (ac) { try { ac.close(); } catch (e) {} }
      }

      var finished = new Promise(function (resolve, reject) {
        rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        rec.onstop = function () {
          release();
          if (cancelled) { reject(new Error("cancelled")); return; }
          var type = rec.mimeType || mime || "audio/webm";
          resolve({ blob: new Blob(chunks, { type: type }), mime: type,
                    seconds: Math.min(BL_CONFIG.MAX_SECONDS, (Date.now() - t0) / 1000) });
        };
        rec.onerror = function (e) { release(); reject(e.error || new Error("recorder")); };
      });
      finished.catch(function () {});

      function stop() {
        if (rec.state !== "inactive") rec.stop();
        return finished;
      }

      rec.start(1000);
      level();
      tick = setInterval(function () {
        var s = (Date.now() - t0) / 1000;
        if (opts.onTick) opts.onTick(s);
        if (s >= BL_CONFIG.MAX_SECONDS && !done) done = stop();
      }, 100);

      return {
        stop: stop,
        cancel: function () { cancelled = true; stop(); },
        mime: mime
      };
    });
  }

  return { start: start, supported: supported, pick: pick };
})();
