/* ============================================================
   Dustlight — install to home screen

   Lifted from routecast/static/js/pwa.js with the namespace changed. The
   RouteCast-only part (clearing its old full-screen preference) is left
   out; everything else is the same flow:

     * Chrome, Edge and Android fire beforeinstallprompt. It is kept, and
       the install button appears; pressing it shows the browser's own
       prompt.
     * iOS Safari never fires it, and only "Add to Home Screen" installs,
       so the button opens a card that says where that is.
     * Turning the offer down hides it for 30 days. Installed, it never
       shows at all.

   The menu's "Install" row calls DL.pwa.install(), so there is one way in
   whichever button is pressed.
   ============================================================ */
var DL = DL || {};

DL.pwa = (function () {
  "use strict";

  var DISMISS_MS = 30 * 24 * 60 * 60 * 1000;
  var deferredPrompt = null;
  var listeners = [];

  function isStandalone() {
    try {
      // display_override can land an installed app on minimal-ui rather than
      // standalone; checking only standalone left the button showing inside it.
      return (window.matchMedia && (
          window.matchMedia("(display-mode: standalone)").matches ||
          window.matchMedia("(display-mode: fullscreen)").matches ||
          window.matchMedia("(display-mode: minimal-ui)").matches)) ||
        window.navigator.standalone === true;
    } catch (e) { return false; }
  }

  function isIOS() {
    var ua = navigator.userAgent || "";
    if (/iPhone|iPad|iPod/.test(ua)) return true;
    // iPadOS 13+ reports as "Macintosh" but exposes multi-touch.
    return /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  }

  function isIOSSafari() {
    // Other iOS browsers embed WebKit too but name themselves; none of them
    // can drive "Add to Home Screen".
    return isIOS() && !/CriOS|FxiOS|EdgiOS|OPiOS|mercury/i.test(navigator.userAgent || "");
  }

  function dismissedRecently() {
    var at = DL.store.get("installDismissedAt", 0);
    return at && (Date.now() - at) < DISMISS_MS;
  }
  function rememberDismissal() { DL.store.set("installDismissedAt", Date.now()); }

  /* What can be offered right now: "prompt", "ios", "installed" or "none". */
  function state() {
    if (isStandalone()) return "installed";
    if (deferredPrompt) return "prompt";
    if (isIOSSafari()) return "ios";
    return "none";
  }

  function render() {
    var btn = DL.el("install-btn");
    var s = state();
    if (btn) btn.hidden = !((s === "prompt" || s === "ios") && !dismissedRecently());
    listeners.forEach(function (fn) { try { fn(s); } catch (e) {} });
  }

  function openIOS() { var c = DL.el("ios-install"); if (c) c.hidden = false; }
  function closeIOS() {
    var c = DL.el("ios-install");
    if (!c || c.hidden) return;
    c.hidden = true;
    rememberDismissal();
    render();
  }

  function install() {
    if (deferredPrompt) {
      var evt = deferredPrompt;
      deferredPrompt = null;
      evt.prompt();
      evt.userChoice.then(function (choice) {
        if (!choice || choice.outcome !== "accepted") rememberDismissal();
        render();
      }, function () { rememberDismissal(); render(); });
    } else if (isIOSSafari()) {
      openIOS();
    }
  }

  function init() {
    if (!isStandalone()) {
      window.addEventListener("beforeinstallprompt", function (e) {
        e.preventDefault();
        deferredPrompt = e;
        render();
      });
      window.addEventListener("appinstalled", function () {
        deferredPrompt = null;
        render();
        DL.toast("Dustlight is installed.");
      });
    }
    var btn = DL.el("install-btn");
    if (btn) btn.addEventListener("click", install);
    var close = DL.el("ios-install-close"), scrim = DL.el("ios-install-scrim");
    if (close) close.addEventListener("click", closeIOS);
    if (scrim) scrim.addEventListener("click", closeIOS);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeIOS(); });
    render();
  }

  return {
    init: init,
    install: install,
    state: state,
    onChange: function (fn) { listeners.push(fn); fn(state()); }
  };
})();
