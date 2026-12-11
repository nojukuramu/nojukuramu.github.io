/* ARCO — info.js
 * The info sheet: one sheet, one registry of topics, delegated clicks.
 *
 * Lifted from routecast/static/js/info.js — same mechanics, ARCO's copy. A
 * control opts in with data-info="<key>"; the click is delegated from the
 * document, so nothing needs wiring per button. What is left on the panes is
 * one line each; the explanation is one tap away, and written once here so the
 * start screen and Setup can both reach it without two copies drifting apart.
 *
 * Bodies are trusted HTML written in this file. Nothing from anywhere else ever
 * reaches the sheet.
 */
window.ARCO = window.ARCO || {};
(function (A) {
  "use strict";

  var TOPICS = {
    neck: {
      title: "Playing the neck",
      body:
        "<p>It is a guitar neck. The <b>highest fret held</b> on a string is the note, so " +
        "everything a left hand does on a real one works here.</p>" +
        "<p><b>Hammer-on</b>: hold a fret, tap a higher one on the same string. " +
        "<b>Pull-off</b>: lift the higher one again. <b>Slide</b>: move along the string. " +
        "<b>Bend</b>: push across the string — up or down, the note only goes up, a whole step " +
        "per string's width, as far as the bend limit in Setup lets it. Rock it for vibrato.</p>" +
        "<p><b>Lifting</b> stops the string, the way easing off a fret does. <b>Flicking off</b> " +
        "— still moving as you leave — is a pull-off to the open string instead.</p>" +
        "<p>The column behind the nut is the <b>open strings</b>, and it is always there " +
        "wherever you are on the neck.</p>" +
        "<p>The strip under the neck is the <b>whole neck in miniature</b>: drag the box on it, " +
        "or touch anywhere along it, to move up and down the neck.</p>"
    },

    tap: {
      title: "Tap",
      body:
        "<p>With <b>tap</b> on, a fret sounds the moment you press it, like two-handed " +
        "tapping. A riff then needs one hand, and nothing has to be timed between two pieces " +
        "of glass — which is the genuinely hard part of playing a phone.</p>" +
        "<p>With it off, the neck only stops the strings and the body makes the sound, as on a " +
        "real guitar. Hammer-ons, pull-offs and slides still ring either way, because they " +
        "move a string that is already sounding.</p>"
    },

    pick: {
      title: "The body",
      body:
        "<p>Where the body would be, the strings carry on. <b>Tap</b> a string to pick it. " +
        "<b>Sweep</b> across them to strum — slowly and it arpeggiates. A quick " +
        "<b>back-and-forth</b> on one string is tremolo picking.</p>" +
        "<p><b>Where</b> you pick is tone: round towards the neck, bright and twangy towards " +
        "the bridge.</p>" +
        "<p>The hatched strip at the bridge is a <b>palm mute</b>: the attack stays, the ring " +
        "does not. Chug there.</p>" +
        "<p>A strum skips the strings below your lowest fretted note, the way a chord is " +
        "voiced from its root. Picking one of those on purpose still plays it — that is a " +
        "pedal tone. A string a shape marks with an <b>x</b> stays quiet either way.</p>" +
        "<p>With the <b>Bow</b> tone, moving along a string here bows it, and the note lives " +
        "only while you keep moving.</p>" +
        "<p>Setup can swap this body for a narrow <b>strum</b> pad that gives the neck more room.</p>"
    },

    shapes: {
      title: "Shapes",
      body:
        "<p>What one finger holds.</p>" +
        "<p><b>note</b> — one string, one fret.</p>" +
        "<p><b>power</b> — root, fifth and octave on the next two strings: the rock power " +
        "chord. The octave matters on a phone, whose speaker cannot reproduce a low E at all " +
        "and still hears where the root is.</p>" +
        "<p><b>oct</b> — the root and its octave two strings up, the one in between muted.</p>" +
        "<p><b>chord</b> — the chord the key builds on that root, so it comes out minor on ii " +
        "and major on V by itself. <b>7th</b> adds the seventh.</p>" +
        "<p>Shapes are worked out from the tuning, not memorised, so they are right in drop " +
        "and open tunings too. Sliding a held shape slides the whole chord.</p>"
    },

    scale: {
      title: "Key and scale",
      body:
        "<p>The key and mode at the top mark their scale on the neck — numbered from the " +
        "root, which is teal — so the box for a riff is visible in any position.</p>" +
        "<p>They mark; they never restrict. Every fret plays.</p>" +
        "<p>They also decide what the <b>chord</b> shape builds.</p>"
    },

    layout: {
      title: "Neck or arcs",
      body:
        "<p><b>Neck</b> is a guitar: frets on the left, the body on the right, played with any " +
        "fingers you like.</p>" +
        "<p><b>Arcs</b> is ARCO's original two-thumb layout. The left thumb sweeps a fan of " +
        "scale degrees — angle picks the degree, reaching further out jumps an octave, a " +
        "wiggle bends. The right thumb picks or bows four strings that always voice the chord " +
        "of that degree.</p>" +
        "<p>On the arcs a melody is the same motion in every key, which is its whole " +
        "argument. The neck trades that for being a guitar.</p>"
    },

    arcchords: {
      title: "Chords on the arcs",
      body:
        "<p>The four strings are a voicing of whatever degree the left thumb holds, bass to " +
        "treble: root, third, fifth, and the degree itself an octave up.</p>" +
        "<p><b>7th</b> swaps the fifth for the seventh. <b>Latch</b> freezes the chord under " +
        "the lower three strings and lets the melody string keep following the thumb — " +
        "comp underneath, tune on top.</p>" +
        "<p><b>Diatonic</b> hides the chromatic wedges; <b>chromatic</b> shows them.</p>"
    },

    rail: {
      title: "Moving along the neck",
      body:
        "<p>The strip under the neck is the <b>whole neck in miniature</b>, open strings to the " +
        "22nd fret, and the box on it is the part on screen. Drag the box, or touch anywhere " +
        "along the strip and it jumps there.</p>" +
        "<p><b>Frets shown</b> sets how wide the box is: fewer frets are bigger targets, more " +
        "frets reach further without moving.</p>" +
        "<p>The open strings keep their column behind the nut wherever the box is. On a " +
        "keyboard, the arrow keys step one fret.</p>"
    },

    bend: {
      title: "Bend limit",
      body:
        "<p>How far a push across a string can bend it, in tones: <b>½</b> is a half step, " +
        "<b>1</b> the usual whole-step bend, and on up to <b>3</b>, which no real string " +
        "would survive.</p>" +
        "<p><b>Off</b> stops bends altogether. A finger that drifts across its string then " +
        "never pulls the note sharp — worth having for chords and fast runs.</p>" +
        "<p>On the arcs a wiggle bends a little under a half step at most, unless this is off.</p>"
    },

    strings: {
      title: "Hiding strings",
      body:
        "<p>Tap a string's note to take it off the neck. The strings left share the height, " +
        "so each gets a wider lane and fewer neighbours to catch by mistake — four for bass " +
        "lines, two or three for riffs.</p>" +
        "<p>A hidden string is not played by anything: not a strum, a shape or the chord pad. " +
        "At least one string always stays.</p>" +
        "<p>A bend still takes the same push as on six strings, so a whole step feels the same " +
        "however many show.</p>"
    },

    strum: {
      title: "Pick or strum",
      body:
        "<p><b>Pick</b> is the full body: the strings carry on across it, to pick one, strum " +
        "several or tremolo, and aim.</p>" +
        "<p><b>Strum</b> is a narrow body that gives the neck the room. There is nothing on it " +
        "to aim at; it reads the stroke instead. Toward the high strings is a <b>downstroke</b>, " +
        "toward the low ones an <b>upstroke</b>, and how fast is how hard: a quick stroke is " +
        "loud and tight, a slow one soft and spread out, and a light upstroke only catches the " +
        "top strings, as a real one does. A tap without a stroke is a <b>chuck</b>.</p>" +
        "<p>The strip at the bridge end palm-mutes. The chord pad always uses this body.</p>"
    },

    hide: {
      title: "Hiding the controls",
      body:
        "<p>The toolbar goes and the strings take its room: the neck runs up to the top of the " +
        "screen.</p>" +
        "<p>To bring it back, tap the <b>eye</b> in the bottom corner on the body side, or press " +
        "<b>Esc</b> on a keyboard. Everything else keeps working as it was.</p>"
    },

    tones: {
      title: "Tones",
      body:
        "<p>A tone is the whole instrument, and it is fixed: how the string is struck, how long " +
        "it rings, and what it is played through — a wooden body with its own resonances for " +
        "<b>Acoustic</b>, <b>Piano</b> and <b>Bow</b>; a pickup, an amp and a cabinet for " +
        "<b>Clean</b>, <b>Crunch</b>, <b>Slasher</b> and <b>Metal</b>, the bridge pickup biting " +
        "and the neck pickup round. The amps answer how hard you play: dig in and they break up " +
        "more.</p>" +
        "<p>The hands are heard too: the pick ticks, a finger squeaks sliding along a wound " +
        "string, and a hammer-on knocks.</p>" +
        "<p><b>Piano</b> strikes two slightly detuned strings with a felt hammer. <b>Bow</b> " +
        "bows them on the body: keep moving and the note lives.</p>" +
        "<p>Tones are built, not stacked out of pedals, so a tone with no pedals is the " +
        "plainest and quickest sound there is. <b>Pedals</b> go on top, and each tone keeps its " +
        "own board.</p>"
    },

    pedals: {
      title: "Pedals",
      body:
        "<p>In signal order, as they would sit on the floor. <b>Wah</b> follows how hard you " +
        "play, a quack on every pick. <b>Drive</b> pushes the tone into overdrive. " +
        "<b>Destroy</b> is fuzz, then fewer samples, then fewer bits. <b>Chorus</b> thickens. " +
        "<b>Trance</b> chops the sound into sixteenths, starting with your first note. " +
        "<b>Delay</b> echoes side to side, <b>Reverb</b> puts it in a room.</p>" +
        "<p>The switch turns a pedal on; the slider is how much, and moving it turns the pedal " +
        "on too.</p>" +
        "<p><b>None</b> switches every pedal off — the bare tone. <b>Reset</b> brings back the " +
        "board the tone starts with. A pedal that is off costs nothing at all.</p>"
    },

    latency: {
      title: "Low latency",
      body:
        "<p>Everything that makes sound already runs on the audio thread, on the smallest " +
        "buffer the browser offers, with nothing in front of the speaker that waits to look " +
        "ahead. <b>Low latency</b> goes further: the pedals are bypassed, the screen draws " +
        "without glow or animation, and the canvas is handed to the display without waiting " +
        "for the page.</p>" +
        "<p>The number under it is what the browser reports between ARCO and the speaker. " +
        "Bluetooth headphones add a fifth of a second on their own, more than everything else " +
        "together: wired or the phone's speaker are what make it feel immediate.</p>" +
        "<p>Why not the GPU: sound has to be made on the audio thread, which the GPU cannot " +
        "reach without a round trip that costs more than it saves, and the drawing is already " +
        "done by the GPU.</p>"
    },

    chordpad: {
      title: "The chord pad",
      body:
        "<p>With <b>chords</b> on, the neck stops being frets. It watches the shape your hand " +
        "makes and decides which chord of the set it is, and the body strums that chord on " +
        "every string except the ones it marks <b>x</b>. There is no picking single strings " +
        "here: that is what keeps a stray finger from ever sounding.</p>" +
        "<p>Out of the box it compares the hand with each chord's chart. <b>Record</b> a chord " +
        "and it learns your hand instead: press it on the pad, lift, and again — as many times " +
        "as you like, the way you really play it, quick changes and lazy fingers included. Each " +
        "press is kept with how the fingers landed over time, and the more there are, the surer " +
        "it is. They stay on this phone.</p>" +
        "<p>A touch it cannot place keeps the chord you had, so a slip is never a wrong chord. " +
        "Changing chord while it rings moves the strings to the new notes at once; lifting the " +
        "hand lets them go, unless the next chord lands straight away. A <b>set</b> keeps a " +
        "song's chords together; make your own chords from any frets, with any strings muted. " +
        "On a keyboard, <b>A</b> to <b>L</b> choose the set's chords.</p>" +
        "<p>Chords that look nearly alike — a D and a Dsus4, a G and a Cadd9 — are told apart " +
        "by the finger where they differ, not by everything they share. The list marks pairs " +
        "like that, so their presses can make the difference clear.</p>"
    },

    lift: {
      title: "Lifting the hand",
      body:
        "<p>On the chord pad, lifting every finger is the fretting hand leaving the strings: " +
        "what was ringing starts to fade at once, and stops a moment later. Come straight back " +
        "with the next chord and the strings carry on into it instead, the way they do through " +
        "a quick change on a guitar. A strum with no chord held is a dead, muted scratch.</p>" +
        "<p><b>Keep the chord</b> lets the chord ring on after the hand lifts and stay ready, so " +
        "a strum with no hand on the pad still plays it.</p>"
    },

    share: {
      title: "Sharing chords",
      body:
        "<p><b>Export</b> writes everything you have taught the chord pad to one file: the " +
        "chords you made, your sets, and every recorded press, of the built-in chords too. On " +
        "a phone it opens the share sheet, so it can go straight into a message; elsewhere it " +
        "downloads.</p>" +
        "<p><b>Import</b> adds such a file to what is here and never takes anything away: chords " +
        "that already exist are kept, sets with the same name are merged, and a press already " +
        "here is not added twice.</p>" +
        "<p>The file holds chord and set names, frets, and finger positions with their timing " +
        "— nothing about you.</p>"
    },

    rotation: {
      title: "Locking the rotation",
      body:
        "<p>Landscape has two sides, and a phone tipped past upright mid-song turns the whole " +
        "instrument over. <b>Lock rotation</b> keeps it on the side it is on now.</p>" +
        "<p>Where the browser allows a lock — fullscreen or installed, on most Android phones — " +
        "it holds the screen itself. Where it does not, on an iPhone or in a plain browser tab, " +
        "ARCO turns itself back whenever the screen turns over, so the strings stay where your " +
        "hands are.</p>"
    },

    tilt: {
      title: "Tilt",
      body:
        "<p>Rolling the phone moves the tone between warm and bright. Tipping it forward and " +
        "back bends every string together — a whammy bar on the neck.</p>" +
        "<p>Tilt never picks a note. Thumbs are precise and tilt is not.</p>" +
        "<p>Tapping the back of the phone knocks on the body.</p>" +
        "<p><b>Set neutral pose</b> takes however you are holding it now as level.</p>"
    },

    learn: {
      title: "Learn",
      body:
        "<p>Pick a melody and its notes line up at the top; the next one pulses wherever it " +
        "can be played on the neck.</p>" +
        "<p>Then press <b>new key</b>. The melody moves, and on the neck you find it again — " +
        "or, on the arcs, you play it with exactly the same motion.</p>"
    },

    install: {
      title: "Installing",
      body:
        "<p>Installed, ARCO launches fullscreen in landscape with no browser around it, and " +
        "plays with no network — there are no samples to download; the strings are " +
        "synthesised on the phone.</p>" +
        "<p>On an iPhone, that is <b>Share, then Add to Home Screen</b>. Safari there has no " +
        "fullscreen otherwise.</p>"
    },

    update: {
      title: "Updates",
      body:
        "<p>ARCO keeps its own copy so it opens instantly and plays offline. That copy is " +
        "replaced when a new version is published.</p>" +
        "<p>A new version never swaps itself in while you play — it waits, and a bar at the " +
        "top offers it. Reloading takes a second and keeps your settings.</p>"
    }
  };

  var sheet = null, scrim = null, titleEl = null, bodyEl = null, lastFocus = null;

  function el(id) { return document.getElementById(id); }

  function ensure() {
    if (sheet) return true;
    sheet = el("info-sheet");
    scrim = el("info-scrim");
    titleEl = el("info-title");
    bodyEl = el("info-body");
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
    var close = el("info-close");
    if (close && close.focus) { try { close.focus(); } catch (e) {} }
    return true;
  }

  function close() {
    if (!ensure() || sheet.hidden) return false;
    sheet.hidden = true;
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
    lastFocus = null;
    return true;
  }

  function init() {
    if (!ensure()) return;
    var closeBtn = el("info-close");
    if (closeBtn) closeBtn.addEventListener("click", close);
    if (scrim) scrim.addEventListener("click", close);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") close();
    });
    document.addEventListener("click", function (e) {
      var btn = e.target && e.target.closest ? e.target.closest("[data-info]") : null;
      if (!btn) return;
      e.preventDefault();
      open(btn.getAttribute("data-info"));
    });
  }

  A.info = {
    init: init,
    open: open,
    close: close,
    isOpen: function () { return !!(sheet && !sheet.hidden); },
    has: function (key) { return !!TOPICS[key]; },
    /* For the harness: every data-info in the page must name a topic. */
    keys: function () { return Object.keys(TOPICS); }
  };
})(window.ARCO);
