/* ARCO — shell.js
 * Fullscreen, orientation lock, and installation.
 *
 * An instrument wants the whole screen: browser chrome eats the top of the fan,
 * and a stray edge-swipe in the middle of a strum is a wrong note. So there are
 * three ways in, in increasing order of permanence:
 *
 *   1. Double-tap the portrait screen — goes fullscreen and rotates for you.
 *   2. The fullscreen button — fullscreen at any time.
 *   3. Install it — launches fullscreen and landscape with no chrome at all,
 *      and works with no network, since nothing here is streamed.
 *
 * iPhone Safari has no Fullscreen API and no orientation lock, so on that one
 * platform installing is the only real route to fullscreen. The UI says so
 * rather than offering a button that silently does nothing.
 *
 * Rotation lock. Landscape has two sides, and a phone tipped past upright
 * while playing flips the whole instrument over mid-riff. Where the browser
 * will lock to one side — fullscreen or installed, on Android — it is asked
 * to. Where it will not (iPhone, a plain browser tab, most desktops), the
 * page does it itself: when the screen turns to the other side, the page
 * turns back by half a turn, so the strings stay where the hands are. The
 * input and the safe-area insets are mirrored to match (see input.js and the
 * --sa* properties in arco.css). The two layers are the shape of
 * hacks/js/orient.js (whose real lock came from here): its toApp() is
 * input.js's local(), its appRect() is pageRect() below, with a half turn
 * where it has a quarter.
 */
window.ARCO = window.ARCO || {};
(function (A) {
  "use strict";

  var deferredPrompt = null;
  var listeners = [];
  function emit() {
    for (var i = 0; i < listeners.length; i++) listeners[i](status());
  }

  var isIOS = /iP(hone|ad|od)/.test(navigator.platform || "") ||
    (/Mac/.test(navigator.platform || "") && navigator.maxTouchPoints > 1) ||
    /iPhone|iPad|iPod/.test(navigator.userAgent);

  function fsElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  function canFullscreen() {
    var el = document.documentElement;
    return !!(el.requestFullscreen || el.webkitRequestFullscreen);
  }

  function isInstalled() {
    return (window.matchMedia && (
      window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: fullscreen)").matches
    )) || window.navigator.standalone === true;
  }

  function status() {
    return {
      fullscreen: !!fsElement(),
      canFullscreen: canFullscreen(),
      installed: isInstalled(),
      installable: !!deferredPrompt,
      ios: isIOS,
      rotLock: rot.on ? (rot.hard ? "browser" : "page") : "off",
      flipped: rot.flipped
    };
  }

  function requestFullscreen() {
    var el = document.documentElement;
    var fn = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!fn) return Promise.reject(new Error("no-fullscreen"));
    try {
      var r = fn.call(el, { navigationUI: "hide" });
      return r && r.then ? r : Promise.resolve();
    } catch (e) {
      return Promise.reject(e);
    }
  }

  function exitFullscreen() {
    var fn = document.exitFullscreen || document.webkitExitFullscreen;
    if (!fn || !fsElement()) return Promise.resolve();
    try {
      var r = fn.call(document);
      return r && r.then ? r : Promise.resolve();
    } catch (e) {
      return Promise.resolve();
    }
  }

  function lockTo(type) {
    var o = screen.orientation;
    if (!o || !o.lock) return Promise.reject(new Error("no-lock"));
    try {
      var r = o.lock(type);
      return r && r.then ? r : Promise.resolve();
    } catch (e) {
      return Promise.reject(e);
    }
  }

  function lockLandscape() { return lockTo(rot.on && rot.side ? rot.side : "landscape"); }

  /* ------------------------------------------------------- rotation lock */

  /* Which landscape side the screen is on now. The angle is the reliable part
   * across browsers (iOS has only window.orientation); the type names are
   * made up from it. */
  function screenAngle() {
    if (screen.orientation && typeof screen.orientation.angle === "number") return screen.orientation.angle;
    if (typeof window.orientation === "number") return window.orientation;
    return 0;
  }
  function sideNow() {
    var a = ((screenAngle() % 360) + 360) % 360;
    if (a === 90) return "landscape-primary";
    if (a === 270) return "landscape-secondary";
    return window.innerWidth >= window.innerHeight ? "landscape-primary" : "portrait";
  }

  var rot = { on: false, side: null, hard: false, flipped: false };

  /* An element's box in the page's own terms. getBoundingClientRect()
   * answers in the screen's, which run the other way round while the page
   * is turned half a turn — about its middle, the body filling the screen. */
  function pageRect(el) {
    var r = el.getBoundingClientRect();
    if (!rot.flipped) return r;
    var W = window.innerWidth, H = window.innerHeight;
    return { left: W - r.right, right: W - r.left, top: H - r.bottom, bottom: H - r.top, width: r.width, height: r.height };
  }

  function setFlip(f) {
    if (f === rot.flipped) return;
    rot.flipped = f;
    document.documentElement.classList.toggle("flip180", f);
    emit();
  }

  /* With the page doing the locking, every turn of the screen is checked: the
   * other landscape side is turned back; portrait is left alone (the page
   * asks to be turned sideways there anyway). */
  function checkSide() {
    if (!rot.on || rot.hard) { setFlip(false); return; }
    var now = sideNow();
    if (now === "portrait") { setFlip(false); return; }
    setFlip(now !== rot.side);
  }

  /* on: lock to the side the screen is on now. Resolves with how: "browser"
   * when the browser holds it, "page" when the page does, "off". */
  function lockRotation(on) {
    rot.on = !!on;
    if (!rot.on) {
      rot.side = null;
      var was = rot.hard;
      rot.hard = false;
      setFlip(false);
      emit();
      /* Back to either landscape side, where the browser allows a lock at all. */
      return (was ? lockTo("landscape").catch(function () {}) : Promise.resolve()).then(function () { return "off"; });
    }
    var side = sideNow();
    rot.side = side === "portrait" ? "landscape-primary" : side;
    return lockTo(rot.side).then(function () {
      rot.hard = true;
      setFlip(false);
      emit();
      return "browser";
    }, function () {
      rot.hard = false;
      checkSide();
      emit();
      return "page";
    });
  }

  /* Fullscreen first, then the rotation lock — Chrome only honours a lock while
   * the document is actually fullscreen. Both are best-effort: plenty of
   * browsers refuse one or the other, and refusing is not an error worth
   * interrupting anyone over. Resolves with what actually happened. */
  function goImmersive() {
    var got = { fullscreen: false, locked: false };
    return requestFullscreen()
      .then(function () { got.fullscreen = true; })
      .catch(function () {})
      .then(function () {
        return lockLandscape()
          .then(function () { got.locked = true; })
          .catch(function () {});
      })
      .then(function () {
        emit();
        return got;
      });
  }

  function toggleFullscreen() {
    if (fsElement()) return exitFullscreen().then(function () { emit(); return status(); });
    return goImmersive().then(status);
  }

  function install() {
    if (!deferredPrompt) return Promise.resolve("unavailable");
    var p = deferredPrompt;
    deferredPrompt = null;
    emit();
    p.prompt();
    return p.userChoice.then(function (c) {
      return c && c.outcome ? c.outcome : "dismissed";
    }).catch(function () { return "dismissed"; });
  }

  /* Two taps in quick succession, close together. Deliberately bound only to
   * the portrait screen — the playing surface must never treat a fast repeat
   * tap as a gesture, because that is exactly what tremolo picking is. */
  function onDoubleTap(el, fn) {
    var lastT = 0, lastX = 0, lastY = 0;
    el.addEventListener("pointerup", function (e) {
      var now = performance.now();
      var dx = e.clientX - lastX, dy = e.clientY - lastY;
      if (now - lastT < 420 && (dx * dx + dy * dy) < 60 * 60) {
        lastT = 0;
        fn(e);
      } else {
        lastT = now;
        lastX = e.clientX;
        lastY = e.clientY;
      }
    });
  }

  /* The registration goes to update.js, which watches it for a newer build
   * and offers it — the worker itself never takes over on its own. */
  function registerSW() {
    if (!("serviceWorker" in navigator) || location.protocol === "file:") {
      if (A.update) A.update.init(null);
      return;
    }
    navigator.serviceWorker.register("sw.js").then(function (reg) {
      if (A.update) A.update.init(reg);
    }).catch(function () {
      /* Installability is a bonus; the app runs fine without it. */
      if (A.update) A.update.init(null);
    });
  }

  function init() {
    registerSW();

    window.addEventListener("beforeinstallprompt", function (e) {
      e.preventDefault();
      deferredPrompt = e;
      emit();
    });
    window.addEventListener("appinstalled", function () {
      deferredPrompt = null;
      emit();
    });

    /* Leaving fullscreen takes the browser's lock away with it, and coming
     * back is a chance to have it again; either way the page covers the gap. */
    function fsChanged() {
      if (rot.on) {
        if (fsElement()) {
          lockTo(rot.side).then(function () { rot.hard = true; setFlip(false); emit(); }, function () { rot.hard = false; checkSide(); });
        } else if (!isInstalled()) {
          rot.hard = false;
          checkSide();
        }
      }
      emit();
    }
    document.addEventListener("fullscreenchange", fsChanged);
    document.addEventListener("webkitfullscreenchange", fsChanged);
    window.addEventListener("orientationchange", checkSide);
    window.addEventListener("resize", checkSide);
    if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener("change", checkSide);
  }

  A.shell = {
    init: init,
    status: status,
    goImmersive: goImmersive,
    toggleFullscreen: toggleFullscreen,
    exitFullscreen: exitFullscreen,
    install: install,
    onDoubleTap: onDoubleTap,
    isInstalled: isInstalled,
    lockRotation: lockRotation,
    flipped: function () { return rot.flipped; },
    pageRect: pageRect,
    on: function (fn) { listeners.push(fn); }
  };
})(window.ARCO);
