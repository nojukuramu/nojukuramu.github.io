/* ============================================================
   Bulong — Kislap

   The app's one character: a firefly (kislap is "sparkle") who keeps you
   company, says the status line in a voice of its own, and shows how the
   place feels before you read a word — bright and hopping when a whisper
   is close, eyes shut while one plays, drowsy when the street is quiet.

   Drawn once here, as SVG, and stamped into every [data-kislap] in the
   page, so the intro and the top bar are the same creature and the art has
   one source. All the movement is CSS (static/css/app.css, "Kislap"): a
   bob, a flutter, a blink, a glow, each eased in and out, and each mood is
   a data-mood attribute on the wrapper.

   What Kislap says is typed out a letter at a time, the way somebody
   whispers. A screen reader gets the whole line at once from a separate,
   visually hidden live region; the typing is decoration.
   ============================================================ */
BL.kislap = (function () {
  "use strict";

  var ART =
    '<svg class="k-svg" viewBox="0 0 80 80" aria-hidden="true">' +
      '<defs>' +
        '<radialGradient id="kHalo{n}"><stop offset="0" stop-color="#FFD98A" stop-opacity=".55"/>' +
          '<stop offset=".45" stop-color="#FFB85C" stop-opacity=".18"/><stop offset="1" stop-color="#FFB85C" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="kLamp{n}" cx="50%" cy="60%" r="60%"><stop offset="0" stop-color="#FFFBE6"/>' +
          '<stop offset=".55" stop-color="#FFE08A"/><stop offset="1" stop-color="#F2A93B"/></radialGradient>' +
        '<linearGradient id="kWing{n}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9E3FF" stop-opacity=".85"/>' +
          '<stop offset="1" stop-color="#B7A6FF" stop-opacity=".35"/></linearGradient>' +
      '</defs>' +
      '<circle class="k-halo" cx="40" cy="50" r="30" fill="url(#kHalo{n})"/>' +
      '<g class="k-bob">' +
        '<g class="k-wing k-wing-l"><path d="M36 37 C 22 22, 8 28, 14 38 C 18 44, 30 42, 36 39 Z" fill="url(#kWing{n})" stroke="#E9E3FF" stroke-opacity=".5" stroke-width=".8"/></g>' +
        '<g class="k-wing k-wing-r"><path d="M44 37 C 58 22, 72 28, 66 38 C 62 44, 50 42, 44 39 Z" fill="url(#kWing{n})" stroke="#E9E3FF" stroke-opacity=".5" stroke-width=".8"/></g>' +
        '<ellipse class="k-lamp" cx="40" cy="53" rx="10.5" ry="12.5" fill="url(#kLamp{n})"/>' +
        '<path d="M31 47 Q40 51 49 47 M30.5 52 Q40 56 49.5 52" fill="none" stroke="#C98A2E" stroke-opacity=".35" stroke-width="1.2" stroke-linecap="round"/>' +
        '<path d="M36 44 l-4 6 M44 44 l4 6 M38 45 l-2 7 M42 45 l2 7" stroke="#2C2142" stroke-width="1.3" stroke-linecap="round"/>' +
        '<ellipse cx="40" cy="40" rx="8.5" ry="6.5" fill="#3A2C55"/>' +
        '<path d="M37 20 Q33 12 29 9 M43 20 Q47 12 51 9" fill="none" stroke="#4A3A6B" stroke-width="1.7" stroke-linecap="round"/>' +
        '<circle class="k-tip" cx="29" cy="9" r="2.1" fill="#FFD98A"/><circle class="k-tip" cx="51" cy="9" r="2.1" fill="#FFD98A"/>' +
        '<circle cx="40" cy="29" r="11" fill="#4A3A6B"/>' +
        '<path d="M31 25 Q40 17 49 25" fill="none" stroke="#6B5A8E" stroke-width="1.4" stroke-linecap="round" opacity=".7"/>' +
        '<g class="k-eyes">' +
          '<ellipse cx="35.6" cy="29.5" rx="3" ry="3.6" fill="#FFF6E4"/><ellipse cx="44.4" cy="29.5" rx="3" ry="3.6" fill="#FFF6E4"/>' +
          '<circle class="k-pupil" cx="36.3" cy="30.2" r="1.7" fill="#1B1430"/><circle class="k-pupil" cx="45.1" cy="30.2" r="1.7" fill="#1B1430"/>' +
          '<circle cx="35.4" cy="28.6" r=".7" fill="#fff"/><circle cx="44.2" cy="28.6" r=".7" fill="#fff"/>' +
        '</g>' +
        '<circle cx="32.2" cy="34" r="1.9" fill="#FF9DB0" opacity=".55"/><circle cx="47.8" cy="34" r="1.9" fill="#FF9DB0" opacity=".55"/>' +
        '<path class="k-mouth" d="M37.8 34.6 Q40 36.4 42.2 34.6" fill="none" stroke="#1B1430" stroke-width="1.1" stroke-linecap="round"/>' +
      '</g>' +
    '</svg>';

  var count = 0, typing = 0, current = "", moodNow = "calm";

  function stamp() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-kislap]"), function (el) {
      if (el.firstChild) return;
      el.innerHTML = ART.replace(/\{n\}/g, String(++count));
      el.setAttribute("data-mood", moodNow);
    });
  }

  function mood(m) {
    if (m === moodNow) return;
    moodNow = m;
    Array.prototype.forEach.call(document.querySelectorAll("[data-kislap]"), function (el) {
      el.setAttribute("data-mood", m);
    });
  }

  /* Type `text` into #say. The live region gets it whole. */
  function say(text, m) {
    if (m) mood(m);
    var out = BL.el("say-text"), live = BL.el("say-live"), bubble = BL.el("say");
    if (!out) return;
    bubble.hidden = !text;
    if (text === current) return;
    current = text;
    live.textContent = text;
    clearTimeout(typing);
    var ghost = document.createElement("span"), type = document.createElement("span");
    ghost.className = "say-ghost"; ghost.textContent = text;
    type.className = "say-type";
    out.textContent = "";
    out.appendChild(ghost);
    out.appendChild(type);
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !text) { type.textContent = text; return; }
    bubble.classList.remove("is-new");
    void bubble.offsetWidth;          // restart the little lift each new line
    bubble.classList.add("is-new");
    var i = 0;
    (function tick() {
      if (current !== text) return;
      var ch = text.charAt(i);
      type.textContent = text.slice(0, ++i);
      if (i >= text.length) return;
      // A breath after punctuation, as somebody whispering would take one.
      typing = setTimeout(tick, /[.,?!\u2026]/.test(ch) ? 190 : 24);
    })();
  }

  /* A little hop, for a moment worth one (a whisper left, a vote). */
  function hop() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-kislap]"), function (el) {
      el.classList.remove("is-hop");
      void el.offsetWidth;
      el.classList.add("is-hop");
    });
  }

  return { stamp: stamp, say: say, mood: mood, hop: hop, art: function () { return ART; } };
})();
