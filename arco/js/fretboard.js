/* ARCO — fretboard.js
 * Draws the neck layout; render.js hands over to this when the neck is up.
 *
 * Three layers, bottom to top:
 *   base   the board, lanes, frets, inlays, the body and the rail — cached,
 *          redrawn only when the window, the tuning or the screen changes
 *   live   the strings, which vibrate between the fret you hold and the
 *          bridge with the energy the worklet actually reports
 *   marks  the key's scale — cached, and laid over the strings so a marker
 *          reads as a marker rather than as a bead threaded on a string
 * and then the fingers, picks, the chord pad's hand and trainer targets on
 * top of all of it.
 *
 * In low-latency mode the live layer is drawn plainly — straight strings
 * that brighten instead of swing, no glow — because shadow blur is the most
 * expensive thing a 2D canvas does, and every millisecond it takes is one the
 * main thread is not reading the next touch.
 *
 * Everything is positioned in the neck's logical x and mirrored at the last
 * moment by X(), which is all the left-handed layout needs.
 */
window.ARCO = window.ARCO || {};
(function (A) {
  "use strict";

  var T = A.theory;
  var SANS = "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
  var MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";
  var TEAL = "52,224,192";

  /* Intervals from the tonic, the way guitarists name the notes of a box. */
  var INTERVAL = ["1", "♭2", "2", "♭3", "3", "4", "♭5", "5", "♭6", "6", "♭7", "7"];
  var INLAY = { 3: 1, 5: 1, 7: 1, 9: 1, 15: 1, 17: 1, 19: 1, 21: 1 };

  var ctx = null, W = 0, H = 0, dpr = 1, S = null, g = null;
  var base = null, marks = null, cacheKey = "";

  function X(x) { return S.lefty ? W - x : x; }

  /* A rectangle given in logical x, which may come out mirrored. */
  function rect(c, xa, xb, y0, y1) {
    var a = X(xa), b = X(xb);
    c.rect(Math.min(a, b), y0, Math.abs(b - a), y1 - y0);
  }

  function theme() { return A.render.theme(); }
  function lite() { return !!S.lite; }

  function stringY(s) { var l = A.neck.laneOf(s); return l < 0 ? -1 : A.neck.laneY(l); }

  function layer(old) {
    var c = old || document.createElement("canvas");
    c.width = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
    var cx = c.getContext("2d");
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.clearRect(0, 0, W, H);
    return c;
  }

  /* ------------------------------------------------------------- base */

  function drawBase(c) {
    var bg = c.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#0a0c15");
    bg.addColorStop(0.55, "#080910");
    bg.addColorStop(1, "#05060b");
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);

    var ac = theme();
    var padT = g.laneH * 0.22;
    var yA = g.top - padT, yB = Math.min(g.bottom + padT, g.railT - 1);
    var xEnd = g.xEnd;

    /* The body: a pool of light where a soundhole would be, so the picking
     * area reads as a place rather than as leftover screen. */
    var cxb = X((g.xb + g.xm) / 2), cyb = (g.top + g.bottom) / 2;
    var rg = c.createRadialGradient(cxb, cyb, 0, cxb, cyb, (g.xe - g.xb) * 0.95);
    rg.addColorStop(0, ac.glow + (g.strum ? "0.14)" : "0.10)"));
    rg.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = rg;
    c.beginPath(); rect(c, g.xb, g.xe, yA, yB); c.fill();

    if (g.strum) drawStrumPad(c, yA, yB);

    /* The palm-mute strip: hatched, like a hand lying across the strings. */
    c.save();
    c.beginPath(); rect(c, g.xm, g.xe, yA, yB); c.clip();
    c.fillStyle = "rgba(255,255,255,0.025)";
    c.fillRect(0, yA, W, yB - yA);
    c.strokeStyle = "rgba(200,212,245,0.06)";
    c.lineWidth = 1;
    for (var hx = -H; hx < W + H; hx += 9) {
      c.beginPath(); c.moveTo(hx, yA); c.lineTo(hx + (yB - yA), yB); c.stroke();
    }
    c.restore();

    /* The bridge saddle, where every string ends. */
    c.fillStyle = "rgba(233,226,207,0.55)";
    c.beginPath(); rect(c, g.xe - 4, g.xe - 1, g.top - padT * 0.6, g.bottom + padT * 0.6); c.fill();

    /* The fingerboard itself. */
    var fb = c.createLinearGradient(0, yA, 0, yB);
    fb.addColorStop(0, "#161a2a");
    fb.addColorStop(0.5, "#121626");
    fb.addColorStop(1, "#0e111e");
    c.fillStyle = fb;
    c.beginPath(); rect(c, g.xn, xEnd, yA, yB); c.fill();

    /* The open column sits behind the nut, on the headstock side. */
    c.fillStyle = "rgba(12,14,24,0.9)";
    c.beginPath(); rect(c, g.x0, g.xn, yA, yB); c.fill();

    /* Every other lane is a shade lighter, neck to bridge, so the eye can
     * tell where one string's ground ends and the next begins — most missed
     * strings are a finger landing on the line between two. */
    c.fillStyle = "rgba(200,214,255,0.028)";
    for (var l = 1; l < g.nl; l += 2) {
      c.beginPath(); rect(c, g.x0, g.xe, g.top + l * g.laneH, g.top + (l + 1) * g.laneH); c.fill();
    }

    /* Inlays, in the usual places, so a player can find the fifth fret
     * without counting. */
    c.fillStyle = "rgba(220,228,255,0.085)";
    var dotR = Math.max(3, Math.min(g.fw, g.laneH) * 0.15);
    var midY = (g.top + g.bottom) / 2, span = g.bottom - g.top;
    for (var k = 0; k < g.n; k++) {
      var f = S.pos + k;
      var mx = X(g.xn + (k + 0.5) * g.fw);
      if (INLAY[f]) {
        c.beginPath(); c.arc(mx, midY, dotR, 0, Math.PI * 2); c.fill();
      } else if (f % 12 === 0) {
        c.beginPath(); c.arc(mx, g.top + span * 0.25, dotR, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.arc(mx, g.top + span * 0.75, dotR, 0, Math.PI * 2); c.fill();
      }
    }

    /* Fret wires. */
    for (k = 1; k <= g.n; k++) {
      var wx = X(g.xn + k * g.fw);
      c.fillStyle = "rgba(190,200,228,0.42)";
      c.fillRect(wx - 1, yA, 2, yB - yA);
      c.fillStyle = "rgba(255,255,255,0.10)";
      c.fillRect(wx - 1, yA, 1, yB - yA);
    }

    /* The nut when the window starts at the first fret; otherwise a plain
     * wire and a gap, so it is obvious the window is further up the neck. */
    if (S.pos === 1) {
      c.fillStyle = "rgba(233,226,207,0.85)";
      c.beginPath(); rect(c, g.xn - 3, g.xn + 3, yA, yB); c.fill();
    } else {
      c.fillStyle = "rgba(190,200,228,0.42)";
      c.beginPath(); rect(c, g.xn - 1, g.xn + 1, yA, yB); c.fill();
      c.fillStyle = "#080910";
      c.beginPath(); rect(c, g.xn - 5, g.xn - 2, yA, yB); c.fill();
    }

    /* The fret numbers, small, along the bottom edge of the last lane: below
     * its string and its scale marks, clear of both. */
    c.textAlign = "center";
    c.textBaseline = "middle";
    var fs = Math.max(7, Math.min(9.5, g.laneH * 0.2));
    var ny = g.bottom - fs * 0.8;
    for (k = 0; k < g.n; k++) {
      f = S.pos + k;
      var mark = INLAY[f] || f % 12 === 0;
      c.font = (mark ? "700 " : "500 ") + fs.toFixed(1) + "px " + MONO;
      c.fillStyle = mark ? "rgba(225,233,255,0.5)" : "rgba(190,205,245,0.24)";
      c.fillText(String(f), X(g.xn + (k + 0.5) * g.fw), ny);
    }

    if (S.chordPad) {
      /* The pseudo-fretboard says what it is, once, where it costs nothing:
       * under the open column, shrunk to fit it on a small phone rather than
       * running across the nut. */
      c.font = "700 " + fs.toFixed(1) + "px " + SANS;
      var room = g.xn - g.x0 - 4, tw = c.measureText("chord pad").width;
      var lfs = tw > room ? fs * room / tw : fs;
      if (lfs >= 6.5) {
        c.font = "700 " + lfs.toFixed(1) + "px " + SANS;
        c.fillStyle = ac.glow + "0.55)";
        c.fillText("chord pad", X((g.x0 + g.xn) / 2), ny);
      }
    }

    drawRail(c);
  }

  /* The narrow body: a lane of chevrons pointing both ways, the strokes it
   * takes. */
  function drawStrumPad(c, yA, yB) {
    var cx = (g.xb + g.xm) / 2, ac = theme();
    c.save();
    c.strokeStyle = ac.glow + "0.16)";
    c.lineWidth = 2;
    c.lineCap = "round";
    c.lineJoin = "round";
    var w = Math.min(16, (g.xm - g.xb) * 0.18);
    for (var i = 0; i < 2; i++) {
      var up = i === 0;
      var y = up ? g.top + (g.bottom - g.top) * 0.2 : g.top + (g.bottom - g.top) * 0.8;
      var d = up ? -1 : 1;
      c.beginPath();
      c.moveTo(X(cx - w), y - d * w * 0.5);
      c.lineTo(X(cx), y + d * w * 0.5);
      c.lineTo(X(cx + w), y - d * w * 0.5);
      c.stroke();
    }
    c.restore();
  }

  /* Under the neck: the whole neck in miniature, open column to the 22nd
   * fret, with a box over the frets that are showing. Drag the box, or touch
   * anywhere along it to jump there. */
  function drawRail(c) {
    var y0 = g.railT, y1 = g.railB, y = (y0 + y1) / 2;
    var ac = theme();
    var mf = A.neck.MAX_FRET;
    c.save();
    c.fillStyle = "rgba(255,255,255,0.035)";
    c.beginPath(); rect(c, g.mapX0, g.mapX0 + (mf + 1) * g.cw, y0, y1); c.fill();

    /* The window. */
    var bx0 = g.mapX0 + S.pos * g.cw, bx1 = g.mapX0 + (S.pos + g.n) * g.cw;
    c.fillStyle = ac.glow + "0.16)";
    c.beginPath(); rect(c, bx0, bx1, y0 + 1, y1 - 1); c.fill();
    c.strokeStyle = ac.glow + "0.7)";
    c.lineWidth = 1.2;
    c.beginPath(); rect(c, bx0, bx1, y0 + 1, y1 - 1); c.stroke();

    /* The nut, and every fret as a tick; the marked ones as numbers. */
    c.fillStyle = "rgba(233,226,207,0.5)";
    c.beginPath(); rect(c, g.mapX0 + g.cw - 1, g.mapX0 + g.cw + 1, y0 + 3, y1 - 3); c.fill();
    c.fillStyle = "rgba(190,205,245,0.14)";
    for (var f = 2; f <= mf; f++) {
      c.beginPath(); rect(c, g.mapX0 + f * g.cw - 0.5, g.mapX0 + f * g.cw + 0.5, y1 - 6, y1 - 2); c.fill();
    }
    var fs = Math.min(9.5, (y1 - y0) * 0.5, g.cw * 0.62);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "600 " + fs.toFixed(1) + "px " + MONO;
    for (f = 1; f <= mf; f++) {
      if (!(INLAY[f] || f % 12 === 0 || f === 1)) continue;
      var inWin = f >= S.pos && f < S.pos + g.n;
      c.fillStyle = inWin ? "rgba(240,246,255,0.85)" : "rgba(190,205,245,0.38)";
      c.fillText(String(f), X(g.mapX0 + (f + 0.5) * g.cw), y);
    }

    /* What the body does, in a word or two each — except under the button
     * that brings the controls back, which sits there while they are hidden. */
    if (!S.hideUI) {
      c.font = "600 " + Math.min(10, (y1 - y0) * 0.5).toFixed(1) + "px " + SANS;
      c.fillStyle = "rgba(190,205,245,0.34)";
      var what = S.instrument === "violin" ? "bow" : g.strum ? "strum" : "pick · strum";
      c.fillText(what, X((g.xb + g.xm) / 2), y + 0.5);
      c.fillText("mute", X((g.xm + g.xe) / 2), y + 0.5);
    }
    c.restore();
  }

  /* ------------------------------------------------------------- marks */

  function drawMarks(c) {
    var tun = A.neck.tuning();
    var scale = T.scaleOf(S.mode);
    var r = Math.max(5, Math.min(11, Math.min(g.laneH, g.fw) * 0.21));
    var fs = Math.max(7.5, Math.min(11, r * 1.05));
    var dots = S.scaleDots && !S.chordPad;

    c.textAlign = "center";
    c.textBaseline = "middle";

    for (var l = 0; l < g.nl; l++) {
      var s = A.neck.stringAtLane(l);
      var y = A.neck.laneY(l);

      /* The open column carries the tuning, like the tuners on a headstock,
       * tinted when the open string is in the key. */
      var off0 = ((tun[s] - S.key) % 12 + 12) % 12;
      c.font = "700 " + Math.min(13, g.laneH * 0.36).toFixed(1) + "px " + MONO;
      c.fillStyle = off0 === 0 ? "rgba(" + TEAL + ",0.95)"
        : (dots && scale.indexOf(off0) >= 0) ? "rgba(228,235,255,0.72)" : "rgba(190,205,245,0.38)";
      c.fillText(T.noteName(tun[s] % 12, S.key), X((g.x0 + g.xn) / 2), y + 0.5);

      if (!dots) continue;
      for (var k = 0; k < g.n; k++) {
        var f = S.pos + k;
        var off = ((tun[s] + f - S.key) % 12 + 12) % 12;
        if (scale.indexOf(off) < 0) continue;
        var x = X(g.xn + (k + 0.5) * g.fw);
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        if (off === 0) {
          c.fillStyle = "rgba(" + TEAL + ",0.30)";
          c.fill();
          c.strokeStyle = "rgba(" + TEAL + ",0.75)";
        } else {
          c.fillStyle = "rgba(20,24,40,0.78)";
          c.fill();
          c.strokeStyle = "rgba(165,185,240,0.30)";
        }
        c.lineWidth = 1;
        c.stroke();
        if (r >= 7) {
          c.font = "600 " + fs.toFixed(1) + "px " + SANS;
          c.fillStyle = off === 0 ? "rgba(" + TEAL + ",1)" : "rgba(214,224,255,0.62)";
          c.fillText(INTERVAL[off], x, y + 0.5);
        }
      }
    }
  }

  /* ------------------------------------------------------------- live */

  var THICK = [3.0, 2.5, 2.0, 1.6, 1.25, 1.0];

  /* The lanes with a finger in them, lit faintly across the neck: the string
   * a press landed on is visible before it is heard. */
  function drawHeldLanes() {
    var fingers = A.neck.fingers(), seen = {};
    ctx.fillStyle = theme().glow + "0.07)";
    for (var id in fingers) {
      var l = A.neck.laneOf(fingers[id].s);
      if (l < 0 || seen[l]) continue;
      seen[l] = true;
      ctx.beginPath();
      rect(ctx, g.x0, g.xb, g.top + l * g.laneH, g.top + (l + 1) * g.laneH);
      ctx.fill();
    }
  }

  function drawStrings(now, h) {
    var ac = theme();
    var scale = Math.min(1.15, Math.max(0.7, g.laneH / 44));
    var plain = lite();
    for (var l = 0; l < g.nl; l++) {
      var s = A.neck.stringAtLane(l);
      var y = A.neck.laneY(l);
      var vis = S.ringVis[s];
      var amp = plain ? 0 : vis * g.laneH * 0.28;
      var hs = h[s];

      /* The string vibrates between where it is stopped and the bridge. With
       * a finger down that is the fret wire, pushed sideways by a bend; with
       * none, it is the nut. */
      var startX = g.xn, startY = y, fx = null, by = 0;
      if (hs && hs.f > 0) {
        var fg = hs.finger;
        if (fg.bend > 0) by = Math.max(-1.6 * g.laneH, Math.min(1.6 * g.laneH, fg.y - fg.yDown));
        if (A.neck.visible(hs.f)) {
          fx = A.neck.colMid(hs.f);
          startX = A.neck.colRange(hs.f)[1];
        } else {
          fx = hs.f < S.pos ? g.xn : g.xEnd;
          startX = fx;
        }
        startY = y + by;
      }

      ctx.beginPath();
      ctx.moveTo(X(g.x0), y);
      ctx.lineTo(X(g.xn), y);
      if (fx !== null) ctx.lineTo(X(fx), y + by);
      ctx.lineTo(X(startX), startY);
      if (plain) {
        ctx.lineTo(X(g.xe - 2), y);
      } else {
        var steps = 40;
        var phase = now / (40 + s * 3);
        var len = g.xe - 2 - startX;
        for (var i = 1; i <= steps; i++) {
          var t = i / steps;
          var env = Math.sin(t * Math.PI);
          var off = amp * env * Math.sin(t * Math.PI * 2 + phase);
          ctx.lineTo(X(startX + len * t), startY + (y - startY) * t + off);
        }
      }

      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = THICK[s] * scale;
      var lit = Math.min(1, 0.36 + vis * 1.5);
      /* Wound strings are bronze, plain ones steel. */
      ctx.strokeStyle = (s <= 2 ? "rgba(236,214,178," : "rgba(228,236,252,") + lit.toFixed(3) + ")";
      if (vis > 0.03 && !plain) {
        ctx.shadowColor = ac.accent;
        ctx.shadowBlur = 3 + vis * 16;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
  }

  /* The last shape played — or on the chord pad, the chord — big and faint in
   * the body, where it is readable at a glance and never in the way of a
   * finger. */
  function drawReadout(now) {
    var cx = X((g.xb + g.xm) / 2);
    var cy = g.top + (g.bottom - g.top) * 0.42;
    var big = Math.min(44, g.laneH * 1.3, (g.xm - g.xb) * 0.32);
    var nm, on;
    if (S.chordPad) {
      var c = A.chords.current();
      var st = A.chords.status();
      var rec = A.chords.recording();
      nm = { big: c ? c.name : "–", small: rec ? "rec · " + A.chords.sampleCount(rec) : (A.chords.activeSet() || {}).name || "" };
      on = A.chords.pressing() && !st.unknown;
      if (A.chords.pressing() && st.unknown) nm.small = "?";
    } else {
      var fg = A.neck.latest() || lastShown;
      if (!fg) return;
      lastShown = fg;
      var fingers = A.neck.fingers();
      on = !!fingers[fg.id] && fingers[fg.id] === fg;
      nm = A.neck.shapeName(fg);
    }
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "800 " + big.toFixed(1) + "px " + SANS;
    ctx.fillStyle = on ? "rgba(240,246,255,0.42)" : "rgba(240,246,255,0.16)";
    ctx.fillText(nm.big, cx, cy);
    ctx.font = "600 " + Math.max(10, big * 0.36).toFixed(1) + "px " + SANS;
    ctx.fillStyle = theme().glow + (on ? "0.6)" : "0.3)");
    var small = nm.small;
    if (small.length > 14) small = small.slice(0, 13) + "…";
    ctx.fillText(small, cx, cy + big * 0.72);
    if (S.chordPad && A.chords.recording()) {
      /* Recording: a red dot that breathes. */
      ctx.beginPath();
      ctx.arc(cx, cy - big * 0.78, 4 + (lite() ? 0 : Math.sin(now / 220) * 1.2), 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,88,88,0.9)";
      ctx.fill();
    }
    ctx.restore();
  }
  var lastShown = null;

  function drawFingers(h) {
    var ac = theme();
    var fingers = A.neck.fingers();
    var r = Math.max(10, Math.min(20, Math.min(g.laneH, g.fw) * 0.36));
    var tun = A.neck.tuning();
    var plain = lite();

    for (var id in fingers) {
      var fg = fingers[id];
      var by = fg.bend > 0 ? Math.max(-1.6 * g.laneH, Math.min(1.6 * g.laneH, fg.y - fg.yDown)) : 0;

      /* The strings a shape keeps quiet, marked the way a chord chart marks
       * them — an x at the nut. */
      for (var m = 0; m < fg.mutes.length; m++) {
        var ms = fg.mutes[m];
        if (h[ms]) continue;
        drawX(g.xn + 9, stringY(ms));
      }

      for (var i = 0; i < fg.stops.length; i++) {
        var st = fg.stops[i];
        if (!A.neck.visible(st.f) || A.neck.laneOf(st.s) < 0) continue;
        var sounding = h[st.s] && h[st.s].finger === fg && h[st.s].f === st.f;
        var x = X(A.neck.colMid(st.f));
        var y = stringY(st.s) + (st.f > 0 ? by : 0);
        var rr = i === 0 ? r : r * 0.86;

        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, rr, 0, Math.PI * 2);
        if (sounding) {
          ctx.fillStyle = ac.accent;
          if (!plain) { ctx.shadowColor = ac.accent; ctx.shadowBlur = 18; }
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.lineWidth = i === 0 ? 2 : 1.2;
          ctx.strokeStyle = "#fff";
          ctx.stroke();
        } else {
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = ac.glow + "0.6)";
          ctx.stroke();
        }
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = "700 " + (rr * 0.82).toFixed(1) + "px " + SANS;
        ctx.fillStyle = sounding ? "#0a0c15" : "rgba(230,238,255,0.7)";
        ctx.fillText(T.noteName((tun[st.s] + st.f) % 12, S.key), x, y + 0.5);
        ctx.restore();
      }
    }
  }

  function drawX(lxp, y) {
    if (y < 0) return;
    var mx = X(lxp);
    ctx.save();
    ctx.strokeStyle = "rgba(255,150,130,0.75)";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(mx - 4, y - 4); ctx.lineTo(mx + 4, y + 4);
    ctx.moveTo(mx + 4, y - 4); ctx.lineTo(mx - 4, y + 4);
    ctx.stroke();
    ctx.restore();
  }

  /* The chord pad: where the chord's notes are on the neck, small and
   * filled — what the strum will play — and the hand that is making it,
   * hollow, so the two can never be mistaken for each other. */
  function drawChordPad(now) {
    var ac = theme();
    var c = A.chords.current();
    var r = Math.max(6, Math.min(12, Math.min(g.laneH, g.fw) * 0.22));
    if (c) {
      for (var s = 0; s < 6; s++) {
        var y = stringY(s);
        if (y < 0) continue;
        var f = c.frets[s];
        if (f < 0) { drawX(g.xn + 9, y); continue; }
        if (f === 0) {
          ctx.beginPath();
          ctx.arc(X(g.xn - 9), y, 4, 0, Math.PI * 2);
          ctx.strokeStyle = ac.glow + "0.8)";
          ctx.lineWidth = 1.5;
          ctx.stroke();
          continue;
        }
        if (!A.neck.visible(f)) continue;
        ctx.beginPath();
        ctx.arc(X(A.neck.colMid(f)), y, r, 0, Math.PI * 2);
        ctx.fillStyle = ac.glow + "0.55)";
        ctx.fill();
      }
    }

    var pts = A.neck.padTouches();
    var st = A.chords.status();
    var R = Math.max(16, Math.min(26, g.laneH * 0.5));
    for (var id in pts) {
      var p = pts[id];
      ctx.beginPath();
      ctx.arc(X(p.x), p.y, R, 0, Math.PI * 2);
      ctx.lineWidth = 2;
      ctx.strokeStyle = st.unknown ? "rgba(255,160,140,0.8)" : "rgba(240,246,255,0.8)";
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(X(p.x), p.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = "#fff";
      ctx.fill();
    }
  }

  function drawPicks(now) {
    var ac = theme();
    var picks = A.neck.picks();
    for (var id in picks) {
      var p = picks[id];
      if (!p.pad) {
        /* The lane the thumb is on lights up, so a strum can be aimed. */
        ctx.fillStyle = ac.glow + "0.08)";
        ctx.beginPath();
        rect(ctx, g.xb, g.xe, g.top + p.lane * g.laneH, g.top + (p.lane + 1) * g.laneH);
        ctx.fill();
      }
      var sp = Math.min(1, p.pad ? p.speed / 1.8 : p.speed / 1200);
      var x = X(p.x);
      ctx.beginPath();
      ctx.arc(x, p.y, 8 + sp * 9, 0, Math.PI * 2);
      ctx.fillStyle = ac.glow + (0.2 + sp * 0.4).toFixed(3) + ")";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, p.y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = "#fff";
      ctx.fill();
    }
  }

  /* The last stroke, for a moment: an arrow down or up the pad, as big as it
   * was hard — the only way to see that the pad heard a soft upstroke as a
   * soft upstroke. */
  function drawStroke(now) {
    var st = A.neck.lastStroke();
    if (!st) return;
    var age = performance.now() - st.t;
    if (age > 260) return;
    var a = 1 - age / 260;
    var cx = (g.xb + g.xm) / 2, cy = (g.top + g.bottom) / 2;
    var ac = theme();
    ctx.save();
    ctx.globalAlpha = a;
    if (st.chuck) {
      ctx.strokeStyle = "rgba(255,160,140,0.9)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(X(cx - 12), cy); ctx.lineTo(X(cx + 12), cy);
      ctx.stroke();
    } else {
      /* Down the strings is toward the high e, which is up the screen in tab
       * view. */
      var upScreen = st.down !== !!S.lowTop;
      var len = (g.bottom - g.top) * (0.18 + 0.22 * st.strength);
      var d = upScreen ? -1 : 1;
      var w = 8 + 8 * st.strength;
      ctx.strokeStyle = st.pm ? "rgba(255,190,150,0.9)" : ac.accent;
      ctx.lineWidth = 2 + 2 * st.strength;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(X(cx), cy - d * len * 0.5);
      ctx.lineTo(X(cx), cy + d * len * 0.5);
      ctx.moveTo(X(cx - w), cy + d * (len * 0.5 - w));
      ctx.lineTo(X(cx), cy + d * len * 0.5);
      ctx.lineTo(X(cx + w), cy + d * (len * 0.5 - w));
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawRailActive() {
    if (!A.neck.railActive()) return;
    ctx.fillStyle = theme().glow + "0.14)";
    ctx.beginPath();
    rect(ctx, g.mapX0, g.mapX0 + (A.neck.MAX_FRET + 1) * g.cw, g.railT, g.railB);
    ctx.fill();
  }

  /* The trainer's next note, at every place on the visible neck it can be
   * played — so the melody can be found in whatever position the hand is. */
  function drawTargets(now) {
    var tgt = A.app && A.app.trainerTarget ? A.app.trainerTarget() : null;
    if (!tgt || S.chordPad) return;
    var midi = A.app.targetMidi(tgt);
    var list = A.neck.positionsOf(midi);
    var pulse = lite() ? 0.7 : 0.45 + 0.35 * Math.sin(now / 260);
    var r = Math.max(11, Math.min(21, Math.min(g.laneH, g.fw) * 0.38));
    ctx.save();
    ctx.lineWidth = 2.2;
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = "rgba(255,255,255," + pulse.toFixed(3) + ")";
    for (var i = 0; i < list.length; i++) {
      var q = list[i];
      ctx.beginPath();
      ctx.arc(X(A.neck.colMid(q.f)), stringY(q.s), r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawTilt() {
    if (!S.motion) return;
    var cx = X((g.xb + g.xm) / 2), cy = g.top + 12, w = 46, hh = 14;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = "rgba(180,198,245,0.16)";
    ctx.lineWidth = 1;
    ctx.strokeRect(-w / 2, -hh / 2, w, hh);
    ctx.rotate(S.tiltLR * 0.34);
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 4, -S.tiltFB * (hh / 2 - 2));
    ctx.lineTo(w / 2 - 4, -S.tiltFB * (hh / 2 - 2));
    ctx.strokeStyle = theme().glow + "0.75)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  /* ------------------------------------------------------------- entry */

  function draw(c, w, hgt, ratio, now) {
    S = A.input.state;
    g = A.neck.geom();
    if (!g) return;
    ctx = c; W = w; H = hgt; dpr = ratio;

    var key = [W, H, dpr, S.pos, S.frets, S.key, S.mode, S.scaleDots, S.tuning, S.lefty, S.lowTop,
      S.tone, S.shown, S.body, S.chordPad, S.hideUI, g.top, g.xb, g.railT, g.nl].join("|");
    if (key !== cacheKey) {
      cacheKey = key;
      base = layer(base);
      drawBase(base.getContext("2d"));
      marks = layer(marks);
      drawMarks(marks.getContext("2d"));
    }

    var h = A.neck.held();
    ctx.drawImage(base, 0, 0, W, H);
    drawRailActive();
    drawHeldLanes();
    drawReadout(now);
    drawStrings(now, h);
    ctx.drawImage(marks, 0, 0, W, H);
    if (S.chordPad) drawChordPad(now);
    drawTargets(now);
    drawPicks(now);
    if (g.strum) drawStroke(now);
    drawFingers(h);
    drawTilt();
  }

  A.fretboard = {
    draw: draw,
    invalidate: function () { cacheKey = ""; }
  };
})(window.ARCO);
