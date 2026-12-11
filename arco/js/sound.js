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

  function apply(keep) {
    var id = A.input.state.tone;
    E().setPedals(board(id));
    if (keep !== false) save();
    render();
  }

  /* ---------------------------------------------------------------- knobs */

  /* A knob turns through 270 degrees, seven o'clock to five o'clock; the arc
   * behind the pointer is how far it is turned. */
  var K0 = 135, K1 = 405, KR = 15;
  function pol(deg, r) { var a = deg * Math.PI / 180; return [18 + r * Math.cos(a), 18 + r * Math.sin(a)]; }
  function arc(a0, a1) {
    var p0 = pol(a0, KR), p1 = pol(a1, KR);
    return "M" + p0[0].toFixed(2) + " " + p0[1].toFixed(2) + "A" + KR + " " + KR + " 0 " + (a1 - a0 > 180 ? 1 : 0) + " 1 " +
      p1[0].toFixed(2) + " " + p1[1].toFixed(2);
  }
  var NS = "http://www.w3.org/2000/svg";
  function svgEl(tag, attrs) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }

  function makeKnob(label) {
    var k = document.createElement("div");
    k.className = "knob";
    k.tabIndex = 0;
    k.setAttribute("role", "slider");
    k.setAttribute("aria-label", label);
    k.setAttribute("aria-valuemin", "0");
    k.setAttribute("aria-valuemax", "100");
    var sv = svgEl("svg", { viewBox: "0 0 36 36", "aria-hidden": "true" });
    sv.appendChild(svgEl("path", { "class": "trk", d: arc(K0, K1), fill: "none", "stroke-width": "3", "stroke-linecap": "round" }));
    var val = svgEl("path", { "class": "val", d: arc(K0, K0 + 1), fill: "none", "stroke-width": "3", "stroke-linecap": "round" });
    sv.appendChild(val);
    sv.appendChild(svgEl("circle", { "class": "cap", cx: "18", cy: "18", r: "10" }));
    var ptr = svgEl("line", { "class": "ptr", x1: "18", y1: "18", x2: "18", y2: "10", "stroke-width": "2", "stroke-linecap": "round" });
    sv.appendChild(ptr);
    k.appendChild(sv);
    k._val = val;
    k._ptr = ptr;
    return k;
  }

  function setKnob(k, v) {
    var a = K0 + (K1 - K0) * v;
    k._val.setAttribute("d", v > 0.004 ? arc(K0, a) : "M0 0");
    var p0 = pol(a, 3), p1 = pol(a, 8.5);
    k._ptr.setAttribute("x1", p0[0].toFixed(2)); k._ptr.setAttribute("y1", p0[1].toFixed(2));
    k._ptr.setAttribute("x2", p1[0].toFixed(2)); k._ptr.setAttribute("y2", p1[1].toFixed(2));
    k.setAttribute("aria-valuenow", String(Math.round(v * 100)));
  }

  /* Drag up or to the right to turn it up, as on a plug-in; arrow keys step
   * it. Turning a knob on a pedal that is off means "I want this", so it
   * switches the pedal on. */
  function wireKnob(k, id) {
    var drag = null;
    function set(v, keep) {
      var b = boardOf(A.input.state.tone);
      b[id][1] = Math.max(0, Math.min(1, v));
      b[id][0] = true;
      apply(keep);
    }
    k.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      try { k.setPointerCapture(e.pointerId); } catch (err) { /* synthetic */ }
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, v: boardOf(A.input.state.tone)[id][1] };
    });
    k.addEventListener("pointermove", function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      /* Up and to the right turn it up — as the player sees the page, which
       * is the screen turned round while the rotation is held by the page. */
      var way = A.shell && A.shell.flipped() ? -1 : 1;
      set(drag.v + way * ((drag.y - e.clientY) + (e.clientX - drag.x)) / 130, false);
    });
    function end(e) {
      if (!drag || e.pointerId !== drag.id) return;
      drag = null;
      save();
    }
    k.addEventListener("pointerup", end);
    k.addEventListener("pointercancel", end);
    k.addEventListener("keydown", function (e) {
      var v = boardOf(A.input.state.tone)[id][1], d = 0;
      if (e.key === "ArrowUp" || e.key === "ArrowRight") d = 0.05;
      else if (e.key === "ArrowDown" || e.key === "ArrowLeft") d = -0.05;
      else if (e.key === "Home") d = -1;
      else if (e.key === "End") d = 1;
      else return;
      e.preventDefault();
      e.stopPropagation();
      set(v + d);
    });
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
      var foot = tiles[i].querySelector(".foot");
      var knob = tiles[i].querySelector(".knob");
      tiles[i].classList.toggle("on", v[0]);
      foot.setAttribute("aria-pressed", v[0] ? "true" : "false");
      setKnob(knob, v[1]);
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
      var led = document.createElement("i");
      led.className = "led";
      var name = document.createElement("b");
      name.textContent = t.label;
      var note = document.createElement("span");
      note.textContent = t.note || "";
      b.appendChild(led);
      b.appendChild(name);
      b.appendChild(note);
      tl.appendChild(b);
    });
    tl.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[data-tone]") : null;
      if (b && onTone) onTone(b.dataset.tone);
    });

    var pl = $("pedalList");
    E().PEDAL_ORDER.forEach(function (id) {
      var label = E().PEDALS[id].label;
      var tile = document.createElement("div");
      tile.className = "pedal";
      tile.dataset.pedal = id;
      var foot = document.createElement("button");
      foot.type = "button";
      foot.className = "foot";
      foot.setAttribute("aria-label", label + " on or off");
      var led = document.createElement("i");
      led.className = "led";
      var lbl = document.createElement("span");
      lbl.textContent = label;
      foot.appendChild(led);
      foot.appendChild(lbl);
      var knob = makeKnob(label + " amount");
      tile.appendChild(foot);
      tile.appendChild(knob);
      pl.appendChild(tile);

      foot.addEventListener("click", function () {
        var b = boardOf(A.input.state.tone);
        b[id][0] = !b[id][0];
        apply();
      });
      wireKnob(knob, id);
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
    var b = $("btnTone");
    if (b) b.setAttribute("aria-expanded", "true");
  }

  function close() {
    var d = $("sound");
    if (!d || d.hidden) return false;
    d.hidden = true;
    var b = $("btnTone");
    if (b) b.setAttribute("aria-expanded", "false");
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
