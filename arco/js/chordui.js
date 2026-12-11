/* ARCO — chordui.js
 * The Chords drawer and the recording strip, around js/chords.js.
 *
 * Three views in one drawer, so nothing stacks on anything else: the active
 * set's chords, a picker to add one, and an editor for one chord — a small
 * chord chart to tap the frets into, string by string, with an x for a string
 * that does not play.
 *
 * Recording happens on the pad itself, not in the drawer: the drawer closes,
 * a one-line strip says which chord is being recorded and how many presses it
 * has, and every press on the pad — fingers down, then all of them up — is
 * one more. There is no "enough"; more presses, made the way they are made
 * while playing, only make it surer.
 *
 * Chord names are typed by the player, so everything here is built with
 * textContent and never with markup.
 */
window.ARCO = window.ARCO || {};
(function (A) {
  "use strict";

  var C = null;
  var $ = function (id) { return document.getElementById(id); };
  var hooks = {};

  var ICON = {
    rec: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6" fill="currentColor"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>',
    remove: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z" fill="currentColor"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
  };

  /* list | add | edit */
  var view = { mode: "list", renaming: false, draft: null };

  /* ---------------------------------------------------------------- helpers */

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }

  function iconBtn(icon, label, onClick, cls) {
    var b = el("button", "mini icon" + (cls ? " " + cls : ""));
    b.type = "button";
    b.innerHTML = ICON[icon];
    b.setAttribute("aria-label", label);
    b.title = label;
    b.addEventListener("click", onClick);
    return b;
  }

  function textBtn(text, onClick, cls, icon) {
    var b = el("button", "mini wide" + (cls ? " " + cls : ""));
    b.type = "button";
    if (icon) b.innerHTML = ICON[icon];
    b.appendChild(document.createTextNode(text));
    b.addEventListener("click", onClick);
    return b;
  }

  /* x32010, or 10-12-12-11-10-10 once a fret has two digits. */
  function fretText(frets) {
    var wide = frets.some(function (f) { return f > 9; });
    return frets.map(function (f) { return f < 0 ? "x" : String(f); }).join(wide ? "-" : "");
  }

  function tuning() { return A.neck.tuning(); }

  /* A chord's preview: a downstroke through the engine, x strings quiet. */
  function play(frets) {
    if (!A.engine.isReady()) return;
    var tun = tuning(), k = 0;
    for (var s = 0; s < 6; s++) {
      if (frets[s] < 0) { A.engine.damp(s, 0.9); continue; }
      A.engine.pluck(s, 0.24, 0.5, 0, A.theory.midiToFreq(tun[s] + frets[s]), true, (k++) * 0.022);
    }
  }

  /* ---------------------------------------------------------------- views */

  function render() {
    var body = $("chordBody");
    if (!body) return;
    body.textContent = "";
    if (view.mode === "add") renderAdd(body);
    else if (view.mode === "edit" && view.draft) renderEdit(body);
    else renderList(body);
    var err = C.error();
    if (err) body.appendChild(el("p", "fine err", err));
  }

  function renderList(body) {
    var set = C.activeSet();

    var row = el("div", "setrow");
    if (view.renaming) {
      var inp = el("input", "txt");
      inp.type = "text";
      inp.maxLength = 32;
      inp.value = set.name;
      inp.setAttribute("aria-label", "Set name");
      var done = function () {
        var v = inp.value.trim();
        if (v) C.renameSet(set.id, v);
        view.renaming = false;
        render();
      };
      inp.addEventListener("keydown", function (e) {
        if (e.key === "Enter") done();
        if (e.key === "Escape") { e.stopPropagation(); view.renaming = false; render(); }
      });
      row.appendChild(inp);
      row.appendChild(iconBtn("check", "Save the name", done));
      setTimeout(function () { try { inp.focus(); inp.select(); } catch (e) {} }, 0);
    } else {
      var sel = el("select", "sel wide");
      sel.setAttribute("aria-label", "Chord set");
      C.sets().forEach(function (s) {
        var o = el("option", null, s.name);
        o.value = s.id;
        if (s.id === set.id) o.selected = true;
        sel.appendChild(o);
      });
      sel.addEventListener("change", function () { C.setActive(sel.value); sel.blur(); render(); });
      row.appendChild(sel);
      row.appendChild(iconBtn("plus", "New set", function () {
        C.createSet("Set " + (C.sets().length + 1));
        view.renaming = true;
        render();
      }));
      row.appendChild(iconBtn("edit", "Rename this set", function () { view.renaming = true; render(); }));
      row.appendChild(iconBtn("trash", "Delete this set", function () {
        if (!window.confirm("Delete the set “" + set.name + "”? Its chords and their recorded presses stay in the library.")) return;
        C.deleteSet(set.id);
        render();
      }));
    }
    body.appendChild(row);

    var list = el("ul", "chordlist");
    set.chords.forEach(function (id) {
      var c = C.chord(id);
      if (!c) return;
      var li = el("li", "crow");
      if (C.current() && C.current().id === id) li.classList.add("now");
      var name = el("button", "cname", c.name);
      name.type = "button";
      name.title = "Play it";
      name.addEventListener("click", function () { play(c.frets); });
      var n = C.sampleCount(id);
      li.appendChild(name);
      li.appendChild(el("span", "cfrets", fretText(c.frets)));
      li.appendChild(el("span", "ccount" + (n ? "" : " chart"), n ? String(n) : "chart"));
      li.appendChild(iconBtn("rec", "Record presses of " + c.name, function () { startRecording(id); }, "rec"));
      li.appendChild(iconBtn("edit", "Edit " + c.name, function () { edit(id); }));
      li.appendChild(iconBtn("remove", "Take " + c.name + " out of this set", function () { C.removeFromSet(set.id, id); render(); }));
      list.appendChild(li);
    });
    if (!set.chords.length) body.appendChild(el("p", "fine", "No chords in this set yet."));
    else body.appendChild(list);

    var acts = el("div", "acts");
    acts.appendChild(textBtn("Add chord", function () { view.mode = "add"; render(); }, null, "plus"));
    body.appendChild(acts);
  }

  function head(body, title) {
    var h = el("div", "vhead");
    h.appendChild(iconBtn("back", "Back", function () { view.mode = "list"; view.draft = null; render(); }));
    h.appendChild(el("strong", null, title));
    body.appendChild(h);
  }

  function renderAdd(body) {
    var set = C.activeSet();
    head(body, "Add to " + set.name);
    var grid = el("div", "cgrid");
    C.all().forEach(function (c) {
      if (set.chords.indexOf(c.id) >= 0) return;
      var b = el("button", "cpick");
      b.type = "button";
      b.appendChild(el("b", null, c.name));
      b.appendChild(el("span", null, fretText(c.frets)));
      b.addEventListener("click", function () { C.addToSet(set.id, c.id); view.mode = "list"; render(); });
      grid.appendChild(b);
    });
    body.appendChild(grid);
    var acts = el("div", "acts");
    acts.appendChild(textBtn("New chord", function () { edit(null); }, null, "plus"));
    body.appendChild(acts);
  }

  function edit(id) {
    var c = id ? C.chord(id) : null;
    var frets = c ? c.frets.slice() : [-1, 3, 2, 0, 1, 0];
    var fretted = frets.filter(function (f) { return f > 0; });
    var lo = fretted.length ? Math.min.apply(null, fretted) : 1;
    var hi = fretted.length ? Math.max.apply(null, fretted) : 1;
    view.mode = "edit";
    view.draft = {
      id: id, builtin: !!(c && c.builtin),
      name: c ? c.name : "",
      frets: frets,
      base: hi <= 5 ? 1 : lo
    };
    render();
  }

  function renderEdit(body) {
    var d = view.draft;
    var S = A.input.state;
    var tun = tuning();
    head(body, d.id ? (d.builtin ? d.name : "Edit " + d.name) : "New chord");

    var auto = C.nameFor(d.frets, tun);
    var nameRow = el("div", "row");
    nameRow.appendChild(el("span", "lbl", "Name"));
    var inp = el("input", "txt");
    inp.type = "text";
    inp.maxLength = 24;
    inp.value = d.name;
    inp.placeholder = auto || "Name it";
    inp.disabled = d.builtin;
    inp.setAttribute("aria-label", "Chord name");
    inp.addEventListener("input", function () { d.name = inp.value; });
    nameRow.appendChild(inp);
    body.appendChild(nameRow);

    /* The chart: strings in the same order as on the neck, the nut column
     * cycling open / x, five frets from the start fret. */
    var grid = el("div", "fgrid" + (d.builtin ? " ro" : ""));
    var order = [];
    for (var l = 0; l < 6; l++) order.push(S.lowTop ? l : 5 - l);
    var hdr = el("div", "frow hdr");
    hdr.appendChild(el("span", "slbl", ""));
    hdr.appendChild(el("span", "fnum", ""));
    for (var k = 0; k < 5; k++) hdr.appendChild(el("span", "fnum", String(d.base + k)));
    grid.appendChild(hdr);
    order.forEach(function (s) {
      var row = el("div", "frow");
      row.appendChild(el("span", "slbl", A.theory.noteName(tun[s] % 12, S.key)));
      var nut = el("button", "fcell nut" + (d.frets[s] < 0 ? " muted" : ""), d.frets[s] < 0 ? "x" : d.frets[s] === 0 ? "o" : "");
      nut.type = "button";
      nut.setAttribute("aria-label", "String " + (6 - s) + ": " + (d.frets[s] < 0 ? "not played" : d.frets[s] === 0 ? "open" : "fret " + d.frets[s]));
      nut.disabled = d.builtin;
      nut.addEventListener("click", function () {
        d.frets[s] = d.frets[s] === 0 ? -1 : 0;
        render();
      });
      row.appendChild(nut);
      for (var k = 0; k < 5; k++) (function (f) {
        var on = d.frets[s] === f;
        var b = el("button", "fcell" + (on ? " on" : ""));
        b.type = "button";
        b.disabled = d.builtin;
        b.setAttribute("aria-label", "String " + (6 - s) + ", fret " + f);
        b.setAttribute("aria-pressed", on ? "true" : "false");
        b.addEventListener("click", function () {
          d.frets[s] = d.frets[s] === f ? 0 : f;
          render();
        });
        row.appendChild(b);
      })(d.base + k);
      grid.appendChild(row);
    });
    body.appendChild(grid);

    var baseRow = el("div", "row");
    baseRow.appendChild(el("span", "lbl", "From fret " + d.base));
    var st = el("div", "stepper");
    st.appendChild(iconBtn("back", "Lower", function () { d.base = Math.max(1, d.base - 1); render(); }));
    var up = iconBtn("back", "Higher", function () { d.base = Math.min(18, d.base + 1); render(); }, "flip");
    st.appendChild(up);
    baseRow.appendChild(st);
    body.appendChild(baseRow);

    var playRow = el("div", "row");
    playRow.appendChild(el("span", "cfrets big", fretText(d.frets) + (auto ? "  ·  " + auto : "")));
    playRow.appendChild(textBtn("Play", function () { play(d.frets); }, null, "play"));
    body.appendChild(playRow);

    if (d.id) {
      var n = C.sampleCount(d.id);
      var recRow = el("div", "row");
      recRow.appendChild(el("span", "lbl", n ? n + " recorded press" + (n === 1 ? "" : "es") : "Not recorded: the chart is used"));
      var rb = el("span", "btns");
      rb.appendChild(textBtn("Record", function () { startRecording(d.id); }, "rec", "rec"));
      if (n) rb.appendChild(textBtn("Clear", function () {
        if (!window.confirm("Forget all " + n + " recorded presses of " + d.name + "?")) return;
        C.clearSamples(d.id);
        render();
      }));
      recRow.appendChild(rb);
      body.appendChild(recRow);
    }

    var acts = el("div", "acts");
    if (d.builtin) {
      acts.appendChild(textBtn("Copy and edit", function () {
        var copy = C.createChord(d.name + " (mine)", d.frets);
        var set = C.activeSet();
        var at = set.chords.indexOf(d.id);
        if (at >= 0) { C.removeFromSet(set.id, d.id); }
        C.addToSet(set.id, copy);
        edit(copy);
      }, null, "edit"));
    } else {
      acts.appendChild(textBtn("Save", function () {
        if (!d.frets.some(function (f) { return f >= 0; })) return;
        var name = (d.name || "").trim() || auto || "Chord";
        if (d.id) C.updateChord(d.id, name, d.frets);
        else {
          var id = C.createChord(name, d.frets);
          if (id) C.addToSet(C.activeSet().id, id);
        }
        view.mode = "list";
        view.draft = null;
        render();
      }, "go", "check"));
      if (d.id) acts.appendChild(textBtn("Delete", function () {
        if (!window.confirm("Delete " + d.name + " and its recorded presses?")) return;
        C.deleteChord(d.id);
        view.mode = "list";
        view.draft = null;
        render();
      }, null, "trash"));
    }
    body.appendChild(acts);
  }

  /* -------------------------------------------------------------- recording */

  function startRecording(id) {
    if (!C.startRecording(id)) return;
    if (hooks.chordPad) hooks.chordPad(true);
    close();
    renderRec("Press the chord on the pad, lift, and again.");
    $("recbar").hidden = false;
    if (hooks.layout) hooks.layout();
  }

  function stopRecording() {
    C.stopRecording();
    $("recbar").hidden = true;
    if (hooks.layout) hooks.layout();
  }

  function renderRec(msg) {
    var id = C.recording();
    if (!id) return;
    var c = C.chord(id);
    $("recName").textContent = c ? c.name : "";
    var n = C.sampleCount(id);
    $("recCount").textContent = n + (n === 1 ? " press" : " presses");
    if (msg !== undefined) $("recMsg").textContent = msg;
    $("recUndo").disabled = C.recordedNow() === 0;
  }

  /* ----------------------------------------------------------------- shell */

  function open() {
    if (A.sound) A.sound.close();
    if (view.mode === "edit" && view.draft && view.draft.id && !C.chord(view.draft.id)) { view.mode = "list"; view.draft = null; }
    render();
    $("chordsheet").hidden = false;
  }

  function close() {
    var d = $("chordsheet");
    if (!d || d.hidden) return false;
    d.hidden = true;
    view.renaming = false;
    return true;
  }

  function init(h) {
    C = A.chords;
    hooks = h || {};
    $("chordClose").addEventListener("click", close);
    $("recDone").addEventListener("click", stopRecording);
    $("recUndo").addEventListener("click", function () {
      var id = C.recording();
      if (id && C.dropLastSample(id)) renderRec("Took the last one back.");
    });
    C.on(function (what, d) {
      if (what === "sample" && C.recording()) {
        if (!d.ok) renderRec("Too quick: hold the shape a moment before lifting.");
        else if (d.saved === false) renderRec(C.error());
        else if (!d.undone) renderRec("Got it. Again, the way you would play it.");
      }
      if ((what === "data" || what === "chord") && !$("chordsheet").hidden && view.mode === "list" && !view.renaming) render();
      if (hooks.changed) hooks.changed(what);
    });
  }

  A.chordui = {
    init: init,
    open: open,
    close: close,
    isOpen: function () { var d = $("chordsheet"); return !!d && !d.hidden; },
    stopRecording: stopRecording,
    recording: function () { return !!C && !!C.recording(); }
  };
})(window.ARCO);
