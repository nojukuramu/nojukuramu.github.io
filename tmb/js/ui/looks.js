/* ui/looks.js — the page where somebody is made (menus.js, create): looks.js's table, as things to turn.
 *
 * Coarse first and fine underneath. Each tab opens on whole shapes and a few broad sliders, which is as far as most people will want to go; under them every dial there is, in shut groups, so that
 * the page is short until it is asked not to be. A broad slider moves with the dials it pushes, and a dial that has been turned has a way back beside it.
 *
 * Nothing here draws the figure again: the plinth looks at the same `L` each picture (stage.js, sig) and sees for itself. */
import { h } from "../util.js"; import * as People from "../people.js"; import * as K from "../looks.js";

export const TABS = [["you", "You", "whole"], ["body", "Body", "whole"], ["face", "Face", "head"], ["eyes", "Eyes", "eyes"], ["hair", "Hair", "head"]], nearOf = (t) => (TABS.find((q) => q[0] === t) || TABS[0])[2];
const BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h9a5 5 0 0 1 0 10H9M5 9l4-4M5 9l4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const css = (c) => "#" + (c & 0xffffff).toString(16).padStart(6, "0"), sign = (v, d) => (d.of ? d.of[v] : d.lo < 0 ? (v > 0 ? "+" : "") + Math.round(v * 100) : Math.round(v * 100) + "%");

const makeUp = [0x632338, 0x99304b, 0xb92f36, 0xd85362, 0xec8884, 0xf7aa92, 0xb65c45, 0x7e4039, 0x974372, 0x542349];
const jewels = [0x211932, 0x603781, 0xdd69ac, 0xff7053, 0xffdb71, 0xabf482, 0x4adfc3, 0x4894ec, 0xbddfff, 0xfff5e5];
const swatches = { lip: makeUp, blush: makeUp, brow: People.HAIRS, lash: People.HAIRS, eyeR: People.EYES, eyeL: People.EYES };

/** b: where it goes. L: the look, turned where it lies. ui: what is remembered while the page is open. redraw(): all of the page again. */
export function panel(b, L, ui, redraw) {
  L.f = L.f || {}; L.c = L.c || {}; const f = L.f, tab = ui.look_ || "you", seen = [], tell = () => { for (const q of seen) q(); }, open = ui.open_ = ui.open_ || {};
  const back = (t, on) => { const x = h("button", "undo", BACK); x.type = "button"; x.title = t; x.setAttribute("aria-label", t); x.onclick = (e) => { e.preventDefault(); on(); tell(); }; return x; };
  const range = (lo, hi, st, on, name) => { const i = h("input"); i.type = "range"; i.min = lo; i.max = hi; i.step = st; i.setAttribute("aria-label", name); i.oninput = () => { on(+i.value); tell(); }; return i; };
  /* one dial */
  const dial = (d) => { const e = h("div", "set fine", `<span>${d.label}</span>`), i = range(d.lo, d.hi, d.of ? 1 : 0.01, (v) => K.set(f, d.id, v), d.label), o = h("output"), x = back("Put " + d.label.toLowerCase() + " back", () => K.set(f, d.id, d.at)); seen.push(() => { const v = K.val(f, d.id); if (+i.value !== v) i.value = v; o.textContent = sign(v, d); i.setAttribute("aria-valuetext", o.textContent); e.classList.toggle("moved", v !== d.at); }); e.append(i, o, x); return e; };
  const kinds = (d) => { const g = h("div", "seg picks"); d.of.forEach((n, i) => { const q = h("button", "", n); q.type = "button"; q.onclick = () => { K.set(f, d.id, i); tell(); }; seen.push(() => { const on = K.val(f, d.id) === i; q.classList.toggle("on", on); q.setAttribute("aria-pressed", on); }); g.append(q); }); const e = h("div", "kinds", `<span>${d.label}</span>`); e.append(g); return e; };
  /* a push on several */
  const broad = (l) => { const g = h("div", "broad"); for (const [, name, lo, hi, w] of l) { const e = h("div", "set wide", `<b>${name}</b><span>${lo}</span>`), i = range(-1, 1, 0.02, (v) => K.push(f, w, Math.abs(v) < 0.03 ? 0 : v), name); seen.push(() => { if (document.activeElement !== i || !i.matches(":active")) i.value = K.broadOf(f, w); }); e.append(i, h("span", "", hi)); g.append(e); } b.append(g); };
  const whole = (title, l, among) => { b.append(h("h3", "", title)); const g = h("div", "seg shapes"), same = (list) => [...among].every((k) => Math.abs((f[k] || 0) - (list[k] || 0)) < 0.005 || K.DIAL[k].lo === 0 && !(k in list)); for (const [n, list] of l) { const q = h("button", "", n); q.type = "button"; q.onclick = () => { K.wear(f, list, among); tell(); }; seen.push(() => { const on = same(list); q.classList.toggle("on", on); q.setAttribute("aria-pressed", on); }); g.append(q); } b.append(g); };
  /* a shut group of dials */
  const groups = (ids) => { for (const [id, name, ds] of K.FINE) { if (!ids.includes(id)) continue; const d = h("details", "fineGroup"), s = h("summary", "", `<b>${name}</b><small></small>`); d.open = !!open[id]; d.ontoggle = () => { open[id] = d.open; }; seen.push(() => { const n = ds.filter((q) => K.val(f, q.id) !== q.at).length; s.querySelector("small").textContent = n ? n + " changed" : ds.length + " sliders"; }); d.append(s); for (const q of ds) d.append(q.of ? kinds(q) : dial(q)); b.append(d); } };
  /**
   * A colour. keys: whose (one, or both eyes). pal: [the colours to pick from, which field of the look says so]. Behind the chip: red, green and blue, each on a strip that shows where it leads,
   * and the number for whoever has one.
   */
  const tint = (label, keys, pal) => {
    const k0 = keys[0], now = () => People.tintOf(L, k0) & 0xffffff, put = (c) => { for (const k of keys) L.c[k] = c & 0xffffff; }, id = "rgb" + label, box = h("div", "tint"), d = h("details", "rgb"), s = h("summary", "", `<i></i><b>${label}</b><small></small>`), hex = h("input", "in hex"); d.open = !!open[id]; d.ontoggle = () => { open[id] = d.open; };
    { const g = h("div", "sws"); (pal?.[0] || swatches[k0] || jewels).forEach((c, i) => { const q = h("button"); q.type = "button"; q.style.setProperty("--c", css(c)); q.setAttribute("aria-label", label + " " + (i + 1)); q.onclick = () => { if (pal) { L[pal[1]] = i; for (const k of keys) delete L.c[k]; } else put(c); tell(); }; seen.push(() => { const on = now() === c; q.classList.toggle("on", on); q.setAttribute("aria-pressed", on); }); g.append(q); }); box.append(g); }
    d.append(s); ["Red", "Green", "Blue"].forEach((n, i) => { const sh = 16 - i * 8, e = h("div", "set chan", `<span>${n}</span>`), r = range(0, 255, 1, (v) => put(now() & ~(255 << sh) | v << sh), label + ", " + n.toLowerCase()), o = h("output"); seen.push(() => { const c = now(), v = c >> sh & 255; if (+r.value !== v) r.value = v; o.textContent = v; r.style.setProperty("--a", css(c & ~(255 << sh))); r.style.setProperty("--z", css(c | 255 << sh)); }); e.append(r, o); d.append(e); });
    hex.type = "text"; hex.maxLength = 7; hex.spellcheck = false; hex.setAttribute("aria-label", label + ", as a number"); hex.oninput = () => { const m = /^#?([0-9a-f]{6})$/i.exec(hex.value.trim()); if (m) { put(parseInt(m[1], 16)); tell(); } }; const last = h("div", "set chan", "<span>Number</span>"), x = back("Put " + label.toLowerCase() + " back", () => { for (const k of keys) delete L.c[k]; }); last.append(hex, x); d.append(last);
    seen.push(() => { const c = css(now()); s.firstChild.style.background = c; s.querySelector("small").textContent = c; if (document.activeElement !== hex) hex.value = c; last.classList.toggle("moved", keys.some((k) => L.c[k] != null)); }); box.append(d); b.append(box);
  };
  const h3 = (t) => b.append(h("h3", "", t));

  if (tab === "you") { h3("Skin"); tint("Skin", ["skin"], [People.SKINS, "skin"]); }
  if (tab === "body") { whole("Shape", K.SHAPES, K.BODY_DIALS); broad(K.BROAD); h3("Every part"); groups(["head", "trunk", "arms", "legs"]); }
  if (tab === "face") { whole("Face", K.FACES, K.FACE_DIALS); broad(K.BROAD_FACE.slice(0, 2)); broad(K.BROAD_FACE.slice(3)); h3("Every part"); groups(["shape", "nose", "mouth", "ears", "brows"]); h3("Paint"); tint("Lips", ["lip"]); tint("Blush", ["blush"]); tint("Brows", ["brow"]); }
  if (tab === "eyes") {
    h3("Colour"); const two = ui.two == null ? (ui.two = People.tintOf(L, "eyeR") !== People.tintOf(L, "eyeL")) : ui.two; if (two) { tint("Right eye", ["eyeR"]); tint("Left eye", ["eyeL"]); } else tint("Both eyes", ["eyeR", "eyeL"], [People.EYES, "eye"]);
    const q = h("label", "set", "<span>One of each colour</span>"), sw = h("button", "sw" + (two ? " on" : "")); sw.type = "button"; sw.setAttribute("role", "switch"); sw.setAttribute("aria-checked", two); sw.setAttribute("aria-label", "One of each colour"); sw.onclick = () => { ui.two = !two; if (two) { const c = People.tintOf(L, "eyeR"); L.c.eyeR = L.c.eyeL = c; } redraw(); }; q.append(sw); b.append(q);
    broad(K.BROAD_FACE.slice(2)); h3("Every part"); open.inner = open.inner == null ? true : open.inner; groups(["inner", "eyes"]); h3("Inner colours"); tint("Inner ring", ["inner"]); tint("Pupil", ["pupil"]); tint("White of the eye", ["white"]); tint("Lashes", ["lash"]);
  }
  if (tab === "hair") { h3("Style"); const g = h("div", "seg"); People.HAIR_STYLES.forEach((n, i) => { const q = h("button", "", n); q.type = "button"; q.onclick = () => { L.hair = i; tell(); }; seen.push(() => { q.classList.toggle("on", L.hair === i); q.setAttribute("aria-pressed", L.hair === i); }); g.append(q); }); b.append(g); h3("Colour"); tint("Hair", ["hair"], [People.HAIRS, "hairCol"]); open.hair = open.hair == null ? true : open.hair; groups(["hair"]); tint("Tips", ["tip"]); }
  tell();
}
/** Somebody else altogether: a passer-by's colouring, and every dial of the body and the face a little off the middle. */
export function surprise(L) { const r = Math.random; Object.assign(L, People.randomLook(r, true)); L.f = Object.assign(K.anyhow(r, K.BODY_DIALS, 0.45), K.anyhow(r, K.FACE_DIALS, 0.75)); L.c = {}; if (r() < 0.3) { L.c.eyeR = L.c.eyeL = Math.floor(r() * 0x1000000) | 0x303030; } if (r() < 0.12) L.c.eyeL = Math.floor(r() * 0x1000000) | 0x303030; if (r() < 0.25) K.set(L.f, "tipK", 0.3 + r() * 0.5); if (r() < 0.3) K.set(L.f, "freck", r()); if (r() < 0.2) K.set(L.f, "innerK", r()); return L; }
