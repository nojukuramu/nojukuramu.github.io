/* ARCO — sound.js
 * The Sound drawer: which tone, and which pedals on top of it.
 *
 * A tone is chosen with one tap and is the whole instrument (see
 * js/engine.js). Pedals are remembered per tone, the way a player keeps a
 * board for each guitar: delay on the slasher stays on the slasher, and the
 * acoustic keeps its own reverb. Every tone starts from a board that suits
 * it; "None" switches every pedal off for the plainest, quickest sound, and
 * "Reset" brings the starting board back.
 *
 * Stored in localStorage as { tone: { pedal: [on, amount] } } — the same
 * keep-it-if-you-can rule as the settings: storage can be missing, and every
 * read falls back to the defaults.
 */
window.ARCO = window.ARCO || {};
(function (A) {
  "use strict";

  var STORE = "arco.pedals.v1";
  var boards = {};
  var $ = function (id) { return document.getElementById(id); };
  var onTone = null;

  function E() { return A.engine; }

  function load() {
    var o = null;
    try { o = JSON.parse(localStorage.getItem(STORE) || "null"); } catch (e) { o = null; }
    boards = {};
    if (!o || typeof o !== "object") return;
    E().TONE_ORDER.forEach(function (t) {
      var b = o[t];
      if (!b || typeof b !== "object") return;
      var clean = {};
      E().PEDAL_ORDER.forEach(function (p) {
        var v = b[p];
        if (Array.isArray(v) && v.length === 2 && typeof v[1] === "number") clean[p] = [!!v[0], Math.max(0, Math.min(1, v[1]))];
      });
      boards[t] = clean;
    });
  }

  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(boards)); } catch (e) { /* private mode */ }
  }

  /* The starting board of a tone: the pedals it names, at its amounts; every
   * other pedal off, at half. */
  function defaults(toneId) {
    var t = E().TONES[toneId] || {}, d = {};
    E().PEDAL_ORDER.forEach(function (p) {
      var amt = t.pedals && t.pedals[p];
      d[p] = [amt !== undefined, amt !== undefined ? amt : 0.5];
    });
    return d;
  }

  function boardOf(toneId) {
    if (!boards[toneId]) boards[toneId] = defaults(toneId);
    var b = boards[toneId], d = defaults(toneId);
    E().PEDAL_ORDER.forEach(function (p) { if (!b[p]) b[p] = d[p]; });
    return b;
  }

  /* As the engine wants it: { pedal: { on, amt } }. */
  function board(toneId) {
    var b = boardOf(toneId), out = {};
    E().PEDAL_ORDER.forEach(function (p) { out[p] = { on: b[p][0], amt: b[p][1] }; });
    return out;
  }

  function apply() {
    var id = A.input.state.tone;
    E().setPedals(board(id));
    save();
    render();
  }

  /* ---------------------------------------------------------------- drawer */

  function render() {
    var S = A.input.state;
    var tl = $("toneList");
    if (!tl) return;
    var tones = tl.querySelectorAll("[data-tone]");
    for (var i = 0; i < tones.length; i++) {
      var on = tones[i].dataset.tone === S.tone;
      tones[i].classList.toggle("on", on);
      tones[i].setAttribute("aria-pressed", on ? "true" : "false");
    }
    var b = boardOf(S.tone);
    var tiles = $("pedalList").querySelectorAll("[data-pedal]");
    for (i = 0; i < tiles.length; i++) {
      var p = tiles[i].dataset.pedal, v = b[p];
      var led = tiles[i].querySelector("button");
      var rng = tiles[i].querySelector("input");
      tiles[i].classList.toggle("on", v[0]);
      led.setAttribute("aria-pressed", v[0] ? "true" : "false");
      if (document.activeElement !== rng) rng.value = String(Math.round(v[1] * 100));
    }
    $("liteNote").hidden = !S.lite;
    $("pedalList").classList.toggle("bypassed", !!S.lite);
  }

  function build() {
    var tl = $("toneList");
    E().TONE_ORDER.forEach(function (id) {
      var t = E().TONES[id];
      var b = document.createElement("button");
      b.type = "button";
      b.className = "tone";
      b.dataset.tone = id;
      b.style.setProperty("--c", t.accent);
      var dot = document.createElement("i");
      var lbl = document.createElement("span");
      lbl.textContent = t.label;
      b.appendChild(dot);
      b.appendChild(lbl);
      tl.appendChild(b);
    });
    tl.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[data-tone]") : null;
      if (b && onTone) onTone(b.dataset.tone);
    });

    var pl = $("pedalList");
    E().PEDAL_ORDER.forEach(function (id) {
      var tile = document.createElement("div");
      tile.className = "pedal";
      tile.dataset.pedal = id;
      var led = document.createElement("button");
      led.type = "button";
      led.className = "led";
      led.setAttribute("aria-label", E().PEDALS[id].label + " on or off");
      var dot = document.createElement("i");
      var lbl = document.createElement("span");
      lbl.textContent = E().PEDALS[id].label;
      led.appendChild(dot);
      led.appendChild(lbl);
      var rng = document.createElement("input");
      rng.type = "range";
      rng.min = "0";
      rng.max = "100";
      rng.step = "1";
      rng.setAttribute("aria-label", E().PEDALS[id].label + " amount");
      tile.appendChild(led);
      tile.appendChild(rng);
      pl.appendChild(tile);

      led.addEventListener("click", function () {
        var b = boardOf(A.input.state.tone);
        b[id][0] = !b[id][0];
        apply();
      });
      rng.addEventListener("input", function () {
        var b = boardOf(A.input.state.tone);
        b[id][1] = Math.max(0, Math.min(1, (parseInt(rng.value, 10) || 0) / 100));
        /* Turning a knob on a pedal that is off means "I want this". */
        b[id][0] = true;
        apply();
      });
    });

    $("fxNone").addEventListener("click", function () {
      var b = boardOf(A.input.state.tone);
      E().PEDAL_ORDER.forEach(function (p) { b[p][0] = false; });
      apply();
    });
    $("fxReset").addEventListener("click", function () {
      boards[A.input.state.tone] = defaults(A.input.state.tone);
      apply();
    });
    $("soundClose").addEventListener("click", close);
  }

  function open() {
    if (A.chordui) A.chordui.close();
    render();
    $("sound").hidden = false;
  }

  function close() {
    var d = $("sound");
    if (!d || d.hidden) return false;
    d.hidden = true;
    return true;
  }

  function init(toneHandler) {
    onTone = toneHandler;
    load();
    build();
    render();
  }

  A.sound = {
    init: init,
    open: open,
    close: close,
    isOpen: function () { var d = $("sound"); return !!d && !d.hidden; },
    board: board,
    render: render
  };
})(window.ARCO);
