/* ============================================================
   Bulong — the info sheet

   RouteCast's (routecast/static/js/info.js): one sheet, one registry of
   topics, a delegated click on anything carrying `data-info="<key>"`. The
   screen says one line; the explanation is one tap away behind a small (i),
   and lives here, in one place, so the same words can be reached from the
   intro, the record sheet and the menu without three copies drifting apart.

   The body of a topic is trusted HTML written here. Nothing from the network
   ever reaches this sheet.
   ============================================================ */
BL.info = (function () {
  "use strict";

  var C = BL_CONFIG;
  var DAYS = Math.round(C.LIFETIME_H / 24);

  var TOPICS = {
    about: {
      title: "Bulong",
      body:
        "<p>People leave short voice whispers in real places. You can only hear one " +
        "standing where it was left.</p>" +
        "<p>The map shows that something is there, never what. There is no list, no " +
        "feed, and nothing to listen to from your sofa. You have to go.</p>" +
        "<p>No names and no profiles. Every whisper fades after " + DAYS + " days.</p>" +
        "<p>Kislap, the firefly at the top, listens with you and tells you what it " +
        "hears.</p>"
    },

    mist: {
      title: "The mist",
      body:
        "<p>Each patch of light has a whisper somewhere inside it &mdash; not in the " +
        "middle, just inside.</p>" +
        "<p>Walk toward it and the patch tightens. It shifts a little each time it " +
        "does, so you will not find one by staring at the map; only by walking.</p>" +
        "<p>Gold ones are whispers other people kept glowing; pale blue ones, they " +
        "let fade. Fainter patches are older, closer to their last night.</p>"
    },

    votes: {
      title: "Glowing and fading",
      body:
        "<p>Once you have heard a whisper you can <b>keep it glowing</b> or <b>let it " +
        "fade</b>. One vote each, and not on your own.</p>" +
        "<p>A whisper with more glow than fade, that nobody has reported, plays by " +
        "itself when you walk into it &mdash; if the switch in the menu is on. Every " +
        "other whisper waits for you to press play.</p>" +
        "<p>A few fades only dim a whisper; you can still play it. It is gone for " +
        "good when fades outnumber glows by " + C.SINK_AT + ", or sooner if " +
        C.BURST_DOWN + " people let it fade within " + (C.BURST_WINDOW_H === 1 ? "an hour" : C.BURST_WINDOW_H + " hours") +
        " of each other while fades lead.</p>"
    },

    lock: {
      title: "Why you have to be there",
      body:
        "<p>A whisper opens within about " + C.UNLOCK_M + " m of where it was left, plus " +
        "however unsure your phone is of where you are, up to " + C.DRIFT_CAP_M + " m more. " +
        "Normal GPS drift will not lock you out; standing across the street will.</p>" +
        "<p>If your phone's position is vaguer than " + C.MAX_ACC_M + " m, nothing opens. " +
        "Step outside or away from tall buildings and wait a few seconds.</p>" +
        "<p>To be honest about it: a phone's location is whatever the phone says it " +
        "is, and no web app can prove otherwise. The lock is how Bulong is meant to " +
        "be used, kept by the app &mdash; not a vault.</p>"
    },

    leave: {
      title: "Leaving a whisper",
      body:
        "<p>Up to " + C.MAX_SECONDS + " seconds of your voice, pinned to where you are " +
        "standing, to within about 10 m. Anyone who comes here in the next " + DAYS +
        " days can hear it; then it is gone.</p>" +
        "<p>A whisper marks a place. Do not leave one at your home or anywhere that " +
        "says who you are, and remember your voice can be recognised.</p>" +
        "<p>You can erase any of yours, any time, from the menu.</p>"
    },

    privacy: {
      title: "What leaves your phone",
      body:
        "<p><b>Only what you leave.</b> A whisper is its clip, the place (rounded to " +
        "about 10 m), and when it fades. Nobody else can see that it was you, or that " +
        "two whispers came from the same phone.</p>" +
        "<p>Your phone gets a random anonymous id so the daily limit and the erase " +
        "button can work. It has no name, email or number behind it.</p>" +
        "<p>Your position is used on the phone to draw the map and open whispers. " +
        "Finding them sends only the rough area you are in, to about a kilometre, " +
        "never where you stand.</p>"
    },

    report: {
      title: "Reporting",
      body:
        "<p>If a whisper is cruel, sexual, gives away someone's private details, or " +
        "is spam, report it. A reported whisper never plays by itself again. After " +
        C.HIDE_AT_REPORTS + " people report it, it goes silent for everyone, and stays " +
        "on record for review.</p>" +
        "<p>For a whisper that is just not to your taste, let it fade instead.</p>" +
        "<p>Reports are anonymous too. One per person per whisper.</p>"
    },

    limits: {
      title: "Limits",
      body:
        "<p>" + C.DAILY_LIMIT + " whispers a day, at least a minute apart. Whispers are " +
        "meant to be found, not to fill a street.</p>"
    }
  };

  var sheet = null, scrim = null, titleEl = null, bodyEl = null, lastFocus = null;

  function ensure() {
    if (sheet) return true;
    sheet = BL.el("info-sheet");
    scrim = BL.el("info-scrim");
    titleEl = BL.el("info-title");
    bodyEl = BL.el("info-body");
    return !!(sheet && titleEl && bodyEl);
  }

  function open(key) {
    if (!ensure()) return false;
    var topic = TOPICS[key];
    if (!topic) return false;
    try { lastFocus = document.activeElement; } catch (e) { lastFocus = null; }
    titleEl.textContent = topic.title;
    bodyEl.innerHTML = topic.body;
    sheet.hidden = false;
    var close = BL.el("info-close");
    if (close && close.focus) { try { close.focus(); } catch (e) {} }
    return true;
  }

  function close() {
    if (!ensure() || sheet.hidden) return false;
    sheet.hidden = true;
    // Back to whatever opened it, so a keyboard is not dropped at the top of
    // the pane every time somebody checks what a switch does.
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
    lastFocus = null;
    return true;
  }

  function init() {
    if (!ensure()) return;
    var closeBtn = BL.el("info-close");
    if (closeBtn) closeBtn.addEventListener("click", close);
    if (scrim) scrim.addEventListener("click", close);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") close();
    });
    /* Delegated: the lists that carry these buttons are rebuilt from scratch
       on every render, and re-wiring them each time is how a button ends up
       doing nothing. */
    document.addEventListener("click", function (e) {
      var btn = e.target && e.target.closest ? e.target.closest("[data-info]") : null;
      if (!btn) return;
      e.preventDefault();
      open(btn.getAttribute("data-info"));
    });
  }

  return {
    init: init,
    open: open,
    close: close,
    has: function (key) { return !!TOPICS[key]; },
    /* Exposed for the harness: every data-info in the page must name a topic
       that exists, or it is a button that does nothing. */
    keys: function () { return Object.keys(TOPICS); }
  };
})();
