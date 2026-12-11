/* ARCO — chordui.js
 * The Chords drawer and the recording strip, around js/chords.js.
 *
 * Three views in one drawer, so nothing stacks on anything else: the active
 * set's chords, a picker to add one, and an editor for one chord — a small
 * chord chart to tap the frets into, string by string, with an x for a string
 * that does not play. Every chord is shown as a little diagram drawn the way
 * the neck is drawn, strings across, so it reads at a glance.
 *
 * Recording happens on the pad itself, not in the drawer: the drawer closes,
 * a one-line strip says which chord is being recorded and how many presses it
 * has, and every press on the pad — fingers down, then all of them up — is
 * one more. There is no "enough"; more presses, made the way they are made
 * while playing, only make it surer.
 *
 * Export writes everything taught here — chords, sets, presses — to one JSON
 * file, through the phone's share sheet where there is one and as a download
 * where not; import adds such a file to what is here. Chord and set names in
 * a file are somebody's typing, so everything here is built with textContent
 * and never with markup.
 */
window.ARCO = window.ARCO || {};
(function (A) {
  "use strict";

  var C = null;
  var $ = function (id) { return document.getElementById(id); };
  var hooks = {};

  function svgIcon(body, fill) {
    return '<svg viewBox="0 0 24 24" fill="' + (fill || "none") + '" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
  }
  var ICON = {
    rec: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5.5" fill="currentColor"/></svg>',
    edit: svgIcon('<path d="M4.5 19.5h4l10-10-4-4-10 10z"/><path d="M13 7l4 4"/>'),
    remove: svgIcon('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
    plus: svgIcon('<path d="M12 6v12M6 12h12"/>'),
    trash: svgIcon('<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5"/>'),
    back: svgIcon('<path d="M14.5 6l-6 6 6 6"/>'),
    fwd: svgIcon('<path d="M9.5 6l6 6-6 6"/>'),
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5l11 6.5-11 6.5z" fill="currentColor"/></svg>',
    check: svgIcon('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    rename: svgIcon('<path d="M4 18h16"/><path d="M6.5 14.5l7.5-7.5 2.5 2.5-7.5 7.5H6.5z"/>'),
    export: svgIcon('<path d="M12 14.5V4M8 8l4-4 4 4"/><path d="M5 13.5v4a2.5 2.5 0 0 0 2.5 2.5h9a2.5 2.5 0 0 0 2.5-2.5v-4"/>'),
    import: svgIcon('<path d="M12 4v10.5M8 10.5l4 4 4-4"/><path d="M5 13.5v4a2.5 2.5 0 0 0 2.5 2.5h9a2.5 2.5 0 0 0 2.5-2.5v-4"/>')
  };

  /* list | add | edit */
  var view = { mode: "list", renaming: false, draft: null, msg: "", fresh: false };
  var shownMode = null;

  /* ---------------------------------------------------------------- helpers */

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }

  function iconBtn(icon, label, onClick, cls) {
    var b = el("button", "ibtn sm" + (cls ? " " + cls : ""));
    b.type = "button";
    b.innerHTML = ICON[icon];
    b.setAttribute("aria-label", label);
    b.title = label;
    b.addEventListener("click", onClick);
    return b;
  }

  function textBtn(text, onClick, cls, icon) {
    var b = el("button", "btn sm" + (cls ? " " + cls : ""));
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

  /* ---------------------------------------------------------------- diagram */

  var NS = "http://www.w3.org/2000/svg";
  function svgEl(tag, attrs) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }

  /* A chord as a four-fret chart, strings across in the neck's own order —
   * low E at the bottom in tab view — so it looks like what the hand does. */
  function diagram(frets) {
    var S = A.input.state;
    var fretted = frets.filter(function (f) { return f > 0; });
    var hi = fretted.length ? Math.max.apply(null, fretted) : 0;
    var lo = fretted.length ? Math.min.apply(null, fretted) : 1;
    var base = hi <= 4 ? 1 : lo;
    var x0 = 12, fw = 7.5, y0 = 4.5, sh = 4.6;
    var sv = svgEl("svg", { "class": "diagram", viewBox: "0 0 44 36", role: "img", "aria-label": "Chart " + fretText(frets) });
    for (var k = 0; k <= 4; k++) {
      var x = x0 + k * fw;
      sv.appendChild(svgEl("line", { "class": k === 0 && base === 1 ? "nut" : "frt", x1: x, y1: y0 - 1, x2: x, y2: y0 + 5 * sh + 1 }));
    }
    for (var s = 0; s < 6; s++) {
      var lane = S.lowTop ? s : 5 - s;
      var y = y0 + lane * sh;
      sv.appendChild(svgEl("line", { "class": "str", x1: x0, y1: y, x2: x0 + 4 * fw, y2: y }));
      var f = frets[s];
      if (f < 0) {
        sv.appendChild(svgEl("path", { "class": "xx", d: "M4.6 " + (y - 1.6) + "l3.2 3.2M7.8 " + (y - 1.6) + "l-3.2 3.2" }));
      } else if (f === 0) {
        sv.appendChild(svgEl("circle", { "class": "opn", cx: 6.2, cy: y, r: 1.7 }));
      } else if (f >= base && f < base + 4) {
        sv.appendChild(svgEl("circle", { "class": "dot", cx: x0 + (f - base + 0.5) * fw, cy: y, r: 2.3 }));
      }
    }
    /* Up the neck, which fret the chart starts at: under its first column,
     * where it is never in the way of an x. */
    if (base > 1) {
      var t = svgEl("text", { "class": "base", x: x0 + fw / 2, y: 35, "text-anchor": "middle" });
      t.textContent = base + "fr";
      sv.appendChild(t);
    }
    return sv;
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
    if (err && view.mode !== "list") body.appendChild(el("p", "err", err));
    /* Another view starts at its top; the same one, drawn again, stays put. */
    if (view.mode !== shownMode) { body.scrollTop = 0; shownMode = view.mode; }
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
      var sel = el("select", "select");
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
      row.appendChild(iconBtn("rename", "Rename this set", function () { view.renaming = true; render(); }));
      row.appendChild(iconBtn("trash", "Delete this set", function () {
        if (!window.confirm("Delete the set “" + set.name + "”? Its chords and their recorded presses stay in the library.")) return;
        C.deleteSet(set.id);
        render();
      }));
    }
    body.appendChild(row);

    var list = el("ul", "clist");
    set.chords.forEach(function (id) {
      var c = C.chord(id);
      if (!c) return;
      var li = el("li", "crow");
      if (C.current() && C.current().id === id) li.classList.add("now");
      li.appendChild(diagram(c.frets));
      var main = el("button", "cmain");
      main.type = "button";
      main.title = "Play it";
      main.appendChild(el("span", "cname", c.name));
      main.appendChild(el("span", "cfrets", fretText(c.frets)));
      /* A pair a hand can mistake for each other says so, so the presses
       * recorded for them can make the difference clear. */
      var like = C.lookalikes(id).map(function (o) { return C.chord(o).name; });
      if (like.length) main.appendChild(el("span", "chint", "close to " + like.slice(0, 2).join(", ")));
      main.addEventListener("click", function () { play(c.frets); });
      li.appendChild(main);
      var n = C.sampleCount(id);
      li.appendChild(el("span", "ccount" + (n ? "" : " chart"), n ? String(n) : "chart"));
      var acts = el("div", "cacts");
      acts.appendChild(iconBtn("rec", "Record presses of " + c.name, function () { startRecording(id); }, "rec"));
      acts.appendChild(iconBtn("edit", "Edit " + c.name, function () { edit(id); }));
      acts.appendChild(iconBtn("remove", "Take " + c.name + " out of this set", function () { C.removeFromSet(set.id, id); render(); }));
      li.appendChild(acts);
      list.appendChild(li);
    });
    if (!set.chords.length) body.appendChild(el("p", "fine", "No chords in this set yet."));
    else body.appendChild(list);

    /* What an export or an import just did, by the buttons that did it. */
    var err = C.error();
    var note = err ? el("p", "err", err) : view.msg ? el("p", "fine", view.msg) : null;
    if (note) body.appendChild(note);

    var foot = el("div", "acts");
    foot.appendChild(textBtn("Export", exportChords, "ghost", "export"));
    foot.appendChild(textBtn("Import", importChords, "ghost", "import"));
    foot.appendChild(el("span", "grow"));
    foot.appendChild(textBtn("Add chord", function () { view.mode = "add"; view.msg = ""; render(); }, null, "plus"));
    body.appendChild(foot);
    if (note && view.fresh) {
      view.fresh = false;
      body.scrollTop = body.scrollHeight;
    }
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
      b.appendChild(diagram(c.frets));
      b.appendChild(el("b", null, c.name));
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
    st.appendChild(iconBtn("fwd", "Higher", function () { d.base = Math.min(18, d.base + 1); render(); }));
    baseRow.appendChild(st);
    body.appendChild(baseRow);

    var playRow = el("div", "row");
    playRow.appendChild(el("span", "cfrets", fretText(d.frets) + (auto ? "  ·  " + auto : "")));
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
      }, "ghost"));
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
      if (d.id) acts.appendChild(textBtn("Delete", function () {
        if (!window.confirm("Delete " + d.name + " and its recorded presses?")) return;
        C.deleteChord(d.id);
        view.mode = "list";
        view.draft = null;
        render();
      }, "ghost danger", "trash"));
      acts.appendChild(el("span", "grow"));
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
      }, "primary", "check"));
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

  /* --------------------------------------------------------- export, import */

  function say(msg) {
    view.msg = msg;
    view.fresh = true;
    if (hooks.note) hooks.note(msg);
    if (isOpen() && view.mode === "list") render();
  }

  function count(n, one, many) { return n ? n + " " + (n === 1 ? one : many) : ""; }
  function listOf(parts) {
    parts = parts.filter(Boolean);
    if (parts.length < 2) return parts[0] || "nothing yet";
    return parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1];
  }

  function stamp() {
    var d = new Date();
    function two(n) { return (n < 10 ? "0" : "") + n; }
    return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate());
  }

  /* The share sheet where the phone has one, so the file can go straight to
   * a message or a drive; otherwise an ordinary download. The same
   * share-or-save as RouteCast's ride card (routecast/static/js/recap.js). */
  function exportChords() {
    var data = C.exportData();
    var text = JSON.stringify(data);
    var name = "arco-chords-" + stamp() + ".json";
    var what = listOf([
      count(data.chords.length, "chord of yours", "chords of yours"),
      count(data.sets.length, "set", "sets"),
      count(C.totalPresses(), "press", "presses")
    ]);
    var file = null;
    try { file = new File([text], name, { type: "application/json" }); } catch (e) { file = null; }
    if (file && navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: "ARCO chords" }).then(function () {
        say("Shared " + what + ".");
      }).catch(function (e) {
        if (e && e.name === "AbortError") return;
        download(text, name, what);
      });
      return;
    }
    download(text, name, what);
  }

  function download(text, name, what) {
    var url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    var a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    say("Saved " + what + " as " + name + ".");
  }

  function importChords() { $("chordFile").click(); }

  function readFile(file) {
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) { say("That file is too big to be a set of chords."); return; }
    var r = new FileReader();
    r.onload = function () {
      var o = null;
      try { o = JSON.parse(String(r.result)); } catch (e) { o = null; }
      var res = C.importData(o);
      if (!res.ok) { say(res.error); return; }
      var got = listOf([count(res.chords, "chord", "chords"), count(res.sets, "set", "sets"), count(res.presses, "press", "presses")]);
      say(res.chords || res.sets || res.presses ? "Added " + got + "." : "Nothing new in that file: it is all here already.");
      if (hooks.changed) hooks.changed("data");
    };
    r.onerror = function () { say("That file could not be read."); };
    r.readAsText(file);
  }

  /* ----------------------------------------------------------------- shell */

  function isOpen() { var d = $("chordsheet"); return !!d && !d.hidden; }

  function open() {
    if (A.sound) A.sound.close();
    if (view.mode === "edit" && view.draft && view.draft.id && !C.chord(view.draft.id)) { view.mode = "list"; view.draft = null; }
    render();
    $("chordsheet").hidden = false;
    var b = $("btnSet");
    if (b) b.setAttribute("aria-expanded", "true");
  }

  function close() {
    var d = $("chordsheet");
    if (!d || d.hidden) return false;
    d.hidden = true;
    view.renaming = false;
    var b = $("btnSet");
    if (b) b.setAttribute("aria-expanded", "false");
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
    $("chordFile").addEventListener("change", function () {
      var f = this.files && this.files[0];
      this.value = "";
      readFile(f);
    });
    C.on(function (what, d) {
      if (what === "sample" && C.recording()) {
        if (!d.ok) renderRec("Too quick: hold the shape a moment before lifting.");
        else if (d.saved === false) renderRec(C.error());
        else if (!d.undone) renderRec("Got it. Again, the way you would play it.");
      }
      if ((what === "data" || what === "chord") && isOpen() && view.mode === "list" && !view.renaming) render();
      if (hooks.changed) hooks.changed(what);
    });
  }

  A.chordui = {
    init: init,
    open: open,
    close: close,
    isOpen: isOpen,
    stopRecording: stopRecording,
    recording: function () { return !!C && !!C.recording(); },
    exportChords: exportChords,
    importChords: importChords,
    diagram: diagram
  };
})(window.ARCO);
