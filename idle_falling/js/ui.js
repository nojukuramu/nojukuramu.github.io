/* ui.js — everything that is not the shaft: the HUD over it, the sheet of
 * upgrades beside it, and the screens that stop the fall (the title, a
 * level-up draft, pause and settings, the rebirth, the earnings while you
 * were away).
 *
 * Ballzooka's structure (ballzooka/js/ui.js): one container per surface,
 * rebuilt from a template string, clicks delegated through data-act, so a
 * screen is markup and nothing else; the HUD is long-lived and only touched
 * when a number on it actually changes. What is new is the sheet: an idle
 * game is played in its shop, so the shop does not stop the fall — it sits
 * at the foot of a phone or beside the shaft on a wide screen while the
 * ball keeps going. */

import { S, save, wipe } from "./save.js";
import { UPGRADES, upgradeCost, ABILITIES, ABILITY_MAX, PERKS, CORES, coreCost, SKINS, BIOMES, REBIRTH_MIN, coresFor } from "./data.js";
import { icon, hydrateIcons } from "./icons.js";
import { fmt, metres, clock } from "./fmt.js";
import * as sim from "./sim.js";
import * as upd from "./update.js";
import * as audio from "./audio.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let H = {}, current = null, data = null, tab = "upgrades", mult = 1;

export function init(handlers) {
  H = handlers;
  $("screen").addEventListener("click", onAct);
  $("sheetBody").addEventListener("click", onAct);
  $("sheetBody").addEventListener("pointerdown", () => { pressing = true; });
  window.addEventListener("pointerup", () => { pressing = false; });
  window.addEventListener("pointercancel", () => { pressing = false; });
  $("screen").addEventListener("input", onInput);
  $("menuBtn").addEventListener("click", () => H.pause());
  $("rebirthBtn").addEventListener("click", () => { audio.sfx.click(); openSheet("cores"); });
  $("shopBtn").addEventListener("click", () => { audio.sfx.click(); if (sheetOpen() && tab === "upgrades") closeSheet(); else openSheet("upgrades"); });
  $("draftBtn").addEventListener("click", () => H.draft());
  $("sheetClose").addEventListener("click", closeSheet);
  document.querySelectorAll(".sheet-tabs [data-tab]").forEach((b) => b.addEventListener("click", () => { audio.sfx.click(); openSheet(b.dataset.tab); }));
  $("abilities").addEventListener("click", (e) => { const b = e.target.closest("[data-ab]"); if (b) H.cast(b.dataset.ab); });
  upd.onChange(() => { if (current === "pause") show("pause"); });
}
function onAct(e) {
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  audio.unlock();
  if (ACTS[b.dataset.act]) ACTS[b.dataset.act](b.dataset.arg, b);
}
function onInput(e) {
  const t = e.target;
  if (t.dataset && t.dataset.vol) { S.set[t.dataset.vol] = +t.value; H.applySettings(); save(); }
}
export const screenName = () => current;

/* ---------- toasts ---------- */
let toastT = 0;
export function toast(html) {
  const t = $("toast");
  t.innerHTML = html; t.hidden = false; t.classList.remove("in"); void t.offsetWidth; t.classList.add("in");
  hydrateIcons(t);
  clearTimeout(toastT);
  toastT = setTimeout(() => { t.hidden = true; }, 2800);
}

/* ---------- the HUD ---------- */
const last = {};
function set(id, v, html) {
  if (last[id] === v) return;
  last[id] = v;
  const el = $(id);
  if (el) { if (html) el.innerHTML = v; else el.textContent = v; }
}
function width(id, f) {
  const v = Math.round(Math.max(0, Math.min(1, f)) * 1000) / 10;
  if (last[id] === v) return;
  last[id] = v; $(id).style.width = v + "%";
}
export function hud(g, boss) {
  if (!g) return;
  set("depthTxt", metres(g.depth));
  set("biomeTxt", BIOMES[g.biome % BIOMES.length].name + (g.biome >= BIOMES.length ? " · echo " + Math.floor(g.biome / BIOMES.length) : ""));
  set("goldTxt", fmt(g.gold));
  set("rateTxt", g.rate > 0 ? "+" + fmt(g.rate) + "/s" : "");
  set("lvlTxt", "LV " + g.lvl);
  width("xpFill", g.xp / g.xpNext);
  width("feverFill", g.feverT > 0 ? g.feverT / 6 : g.fever);
  const fev = g.feverT > 0;
  if (last.fev !== fev) { last.fev = fev; $("hud").classList.toggle("feverOn", fev); }
  // the level-up button counts what is waiting
  const pend = g.pending;
  if (last.pend !== pend) { last.pend = pend; $("draftBtn").disabled = !pend; const n = $("draftN"); n.hidden = pend < 1; n.textContent = pend; }
  // a dot on Upgrades when something can be bought
  let can = false;
  for (const id of Object.keys(UPGRADES)) { const l = g.upg[id] | 0; if (l < UPGRADES[id].max && upgradeCost(id, l) <= g.gold) { can = true; break; } }
  if (last.can !== can) { last.can = can; $("shopDot").hidden = !can; }
  // boss
  const bb = $("bossBar");
  if (boss) { bb.hidden = false; width("bossFill", boss.hp / boss.max); set("bossTxt", fmt(Math.max(0, boss.hp))); } else if (!bb.hidden) bb.hidden = true;
  abilities(g);
}
function abilities(g) {
  const ids = Object.keys(g.ab);
  const sig = ids.map((k) => k + g.ab[k].lv).join(",");
  const wrap = $("abilities");
  if (last.absig !== sig) {
    last.absig = sig;
    wrap.innerHTML = ids.length ? ids.map((k, i) => '<button class="ab" data-ab="' + k + '" style="--c:' + ABILITIES[k].color + ';--cd:0" aria-label="' + ABILITIES[k].name + '"><kbd>' + (i + 1) + "</kbd>" + icon(ABILITIES[k].icon) + "<b>" + (g.ab[k].lv > 1 ? "Lv" + g.ab[k].lv : "") + "</b></button>").join("")
      : '<div class="empty">Level up for abilities</div>';
  }
  wrap.querySelectorAll(".ab").forEach((b) => {
    const a = g.ab[b.dataset.ab]; if (!a) return;
    const f = a.cd > 0 ? a.cd / sim.cooldown(g, b.dataset.ab) : 0;
    const v = Math.round(f * 100) / 100;
    if (b._cd !== v) { b._cd = v; b.style.setProperty("--cd", v); const r = v === 0; if (b._r !== r) { b._r = r; b.classList.toggle("ready", r); } }
  });
}
export function resetHud() { for (const k of Object.keys(last)) delete last[k]; }
export function showHud(v) { $("hud").hidden = !v; }

/* ---------- helpers ---------- */
function btn(act, arg, label, cls, ico, dis) {
  return '<button class="btn ' + (cls || "") + '" data-act="' + act + '"' + (arg != null ? ' data-arg="' + esc(arg) + '"' : "") + (dis ? " disabled" : "") + ">" + (ico ? icon(ico) : "") + "<span>" + label + "</span></button>";
}
const info = (k) => '<button class="info" data-info="' + k + '" aria-label="More about this">' + icon("info") + "</button>";
const lvOf = (o, k) => o[k] | 0;

/* ---------- the sheet ---------- */
export const sheetOpen = () => !$("sheet").hidden;
export function openSheet(t) {
  tab = t || tab;
  $("sheet").hidden = false;
  document.body.classList.add("sheetOpen");
  document.querySelectorAll(".sheet-tabs [data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === tab));
  refreshSheet(true);
}
export function closeSheet() { $("sheet").hidden = true; document.body.classList.remove("sheetOpen"); }
let sheetSig = "";
/** Rebuilt only when what it shows has changed — gold ticking up every frame must not eat taps. */
let pressing = false;
export function refreshSheet(force) {
  if (!sheetOpen() || (pressing && !force)) return;
  const g = H.game();
  if (!g) return;
  const html = SHEET[tab](g);
  // Text that changes by the second is marked data-live and patched in
  // place; only a change to what the buttons are rebuilds them, so a
  // button is never swapped out from under a finger on its way down.
  const sig = tab + html.replace(/(<[^>]+data-live="[^"]*"[^>]*>)[^<]*/g, "$1");
  const body = $("sheetBody");
  if (!force && sig === sheetSig) {
    const tmp = document.createElement("div"); tmp.innerHTML = html;
    tmp.querySelectorAll("[data-live]").forEach((n) => { const o = body.querySelector('[data-live="' + n.dataset.live + '"]'); if (o && o.textContent !== n.textContent) o.textContent = n.textContent; });
    return;
  }
  sheetSig = sig;
  const top = body.scrollTop;
  body.innerHTML = html;
  hydrateIcons(body);
  body.scrollTop = top;
}
const SHEET = {
  upgrades(g) {
    let h = '<p class="sub">Spend gold ' + info("shop") + '<span class="mult">' + [1, 10, 0].map((m) => '<button data-act="mult" data-arg="' + m + '"' + (mult === m ? ' class="on"' : "") + ">" + (m ? "×" + m : "Max") + "</button>").join("") + '</span></p><div class="list">';
    for (const id of Object.keys(UPGRADES)) {
      const u = UPGRADES[id], l = lvOf(g.upg, id), maxed = l >= u.max;
      const want = mult || 1e4, can = sim.affordable(g, id, want);
      // what the button would buy: the affordable run, or (if none) the next level's price
      let n = can.n, cost = can.cost;
      if (mult && n < mult) { n = Math.min(mult, u.max - l); cost = 0; for (let i = 0; i < n; i++) cost += upgradeCost(id, l + i); }
      if (!mult && n === 0) { n = 1; cost = upgradeCost(id, l); }
      const ok = !maxed && cost <= g.gold && n > 0;
      h += '<div class="item"><span class="ic">' + icon(u.icon) + '</span><div class="txt"><b>' + u.name + "<small>Lv " + l + (maxed ? " · max" : "") + "</small></b><small>" + u.line + "</small></div>" +
        (maxed ? '<span class="maxed">' + icon("check") + "</span>" : '<button class="btn small buy' + (ok ? " primary" : "") + '" data-act="buy" data-arg="' + id + '"' + (ok ? "" : " disabled") + "><span>" + icon("coin") + " " + fmt(cost) + "</span><small>+" + n + "</small></button>") + "</div>";
    }
    h += "</div>";
    const perks = Object.keys(g.perks);
    if (perks.length) h += '<p class="sub" style="margin-top:12px">Perks this run ' + info("draft") + '</p><div class="list">' + perks.map((k) => '<div class="item"><span class="ic">' + icon(PERKS[k].icon) + '</span><div class="txt"><b>' + PERKS[k].name + "<small>×" + g.perks[k] + "</small></b><small>" + PERKS[k].line + "</small></div></div>").join("") + "</div>";
    return h;
  },
  cores(g) {
    const gain = coresFor(g.maxDepth), can = gain > 0;
    let h = '<div class="rebirth"><span class="sub" style="margin:0">Rebirth now for ' + info("rebirth") + '</span><span class="big">' + icon("core") + fmt(gain) + "</span>" +
      (can ? btn("rebirth", null, "Rebirth", "core", "down") : '<small class="sub" style="margin:0">Reach ' + REBIRTH_MIN + " m first — deepest this run <span data-live=\"deep\">" + metres(g.maxDepth) + "</span></small>") + "</div>";
    h += '<p class="sub">Cores <b style="color:var(--core)">' + fmt(S.coreBank) + "</b> · each one ever earned +5% damage</p><div class=\"list\">";
    for (const id of Object.keys(CORES)) {
      const c = CORES[id], l = lvOf(S.cores, id), maxed = l >= c.max, cost = coreCost(id, l), ok = !maxed && cost <= S.coreBank;
      h += '<div class="item"><span class="ic core">' + icon(c.icon) + '</span><div class="txt"><b>' + c.name + (c.max > 1 ? "<small>Lv " + l + "</small>" : "") + "</b><small>" + c.line + "</small></div>" +
        (maxed ? '<span class="maxed">' + icon("check") + "</span>" : '<button class="btn small buy' + (ok ? " core" : "") + '" data-act="core" data-arg="' + id + '"' + (ok ? "" : " disabled") + "><span>" + icon("core") + " " + fmt(cost) + "</span></button>") + "</div>";
    }
    return h + "</div>";
  },
  skins() {
    const FILL = { ember: "radial-gradient(circle at 35% 30%, #fff1d8, #ff8a2a 60%, #b0400a)", chrome: "radial-gradient(circle at 35% 30%, #fff, #9aa6b8 50%, #2b313b)", marble: "radial-gradient(circle at 35% 30%, #fff, #e8ddd0 60%, #8a7d70)", gold: "radial-gradient(circle at 35% 30%, #fff6c8, #ffc94a 50%, #8a5a00)", magma: "radial-gradient(circle at 35% 30%, #ffd36b, #ff4a10 50%, #3a0a00)", glass: "radial-gradient(circle at 35% 30%, #fff, rgba(160,220,255,.5) 50%, rgba(40,90,140,.6))", void: "radial-gradient(circle at 35% 30%, #7a4ac0, #12051f 60%, #000)" };
    let h = '<p class="sub">Unlocked by depth — your best is ' + metres(S.best) + '</p><div class="skins">';
    for (const id of Object.keys(SKINS)) {
      const s = SKINS[id], open = S.best >= s.need, on = S.skin === id;
      h += '<button class="skin' + (on ? " on" : "") + (open ? "" : " locked") + '" data-act="skin" data-arg="' + id + '"><i class="swatch" style="--fill:' + FILL[id] + ";--glow:" + s.light + '"></i><b>' + s.name + "</b><small>" + (on ? "On" : open ? "Use" : s.line) + "</small></button>";
    }
    return h + "</div>";
  },
  stats(g) {
    const d = sim.damage(g);
    let li = 0;
    const st = (v, l) => '<span><b data-live="s' + (li++) + '">' + v + "</b>" + l + "</span>";
    return '<div class="stats">' +
      st(fmt(d), "damage") + st(Math.round(sim.critChance(g) * 100) + "%", "crit") + st("×" + sim.critMult(g).toFixed(1), "crit hit") +
      st("×" + fmt(sim.goldMult(g)), "gold") + st(sim.droneCount(g), "drones") + st(metres(g.maxDepth), "deepest") +
      st(fmt(g.kills), "boxes") + st(g.bosses, "seals") + st(clock(g.t), "this run") +
      "</div><p class=\"sub\" style=\"margin-top:12px\">All time</p><div class=\"stats\">" +
      st(metres(S.best), "best depth") + st(S.rebirths, "rebirths") + st(fmt(S.lifetimeCores), "cores earned") + st(fmt(S.stats.kills + g.kills), "boxes") + st(clock(S.stats.time + g.t), "played") +
      "</div>" + '<p class="sub" style="margin-top:12px">' + info("biomes") + "The shaft " + info("boxes") + "What is in it " + info("abilities") + "Abilities " + info("fever") + "Fever</p>";
  }
};

/* ---------- screens ---------- */
const VIEWS = {
  title() {
    return '<div class="title">' +
      '<h1 class="logo"><span class="l1">IDLE</span><span class="l2">FALLING</span></h1>' +
      '<p class="tag">Break the boxes. Keep falling. Forever.</p>' +
      '<div class="col" style="max-width:280px">' + btn("begin", null, S.run ? "Keep falling" : "Fall", "big primary", "down") + "</div>" +
      '<p class="sub" style="justify-content:center">' + info("about") + "How it works</p></div>";
  },
  draft() {
    const g = data, d = g.draft;
    if (!d) return "";
    let h = '<div class="modal wide" style="align-items:center;text-align:center"><h2 style="color:var(--xp)">LEVEL UP</h2><p class="sub" style="justify-content:center">Pick one' + (g.pending > 1 ? " — " + g.pending + " waiting" : "") + ". " + info("draft") + '</p><div class="cards" style="--n:' + d.length + '">';
    d.forEach((c, i) => {
      const isAb = c.kind === "ab", T = isAb ? ABILITIES[c.id] : PERKS[c.id];
      const have = isAb ? (g.ab[c.id] ? g.ab[c.id].lv : 0) : lvOf(g.perks, c.id), max = isAb ? ABILITY_MAX : T.max;
      h += '<button class="card' + (isAb ? " isab" : "") + '" data-act="pick" data-arg="' + i + '" style="--i:' + i + (isAb ? ";--c:" + T.color : "") + '"><span class="ic">' + icon(T.icon) + '</span><span class="txt"><span class="kind">' + (isAb ? (have ? "ABILITY +" : "NEW ABILITY") : "PERK") + "</span><br><b>" + T.name + "</b><br><small>" + T.line + "</small></span>" +
        (max > 1 ? '<span class="pips">' + Array.from({ length: max }, (_, j) => '<i class="' + (j < have ? "on" : j === have ? "new" : "") + '"></i>').join("") + "</span>" : "") + "</button>";
    });
    return h + "</div>" + btn("later", null, "Later", "small", null) + "</div>";
  },
  pause() {
    const s = S.set, inst = lvOf(S.cores, "instinct") > 0;
    const sw = (k, label, ico, dis, inf) => '<div class="set">' + icon(ico) + '<span class="lbl">' + label + (inf ? info(inf) : "") + '</span><button class="switch' + (s[k] ? " on" : "") + '" data-act="toggle" data-arg="' + k + '" role="switch" aria-checked="' + !!s[k] + '" aria-label="' + label + '"' + (dis ? " disabled" : "") + "><i></i></button></div>";
    const seg = (k, opts) => '<span class="seg">' + opts.map(([v, l]) => '<button data-act="seg" data-arg="' + k + ":" + v + '"' + (s[k] === v ? ' class="on"' : "") + ">" + l + "</button>").join("") + "</span>";
    const range = (k, label, ico) => '<div class="set">' + icon(ico) + '<label for="r-' + k + '">' + label + '</label><input id="r-' + k + '" type="range" min="0" max="1" step="0.05" value="' + s[k] + '" data-vol="' + k + '"></div>';
    const u = upd.state();
    return '<div class="modal wide"><div class="row" style="justify-content:space-between"><h2>Paused</h2>' + btn("resume", null, "Resume", "primary", "play") + "</div>" +
      "<h3>Graphics " + info("quality") + "</h3>" +
      '<div class="set">' + icon("screen") + '<span class="lbl">Quality</span>' + seg("quality", [["auto", "Auto"], ["low", "Low"], ["medium", "Med"], ["high", "High"], ["ultra", "Ultra"]]) + "</div>" +
      sw("numbers", "Life on every box", "eye") + sw("shake", "Screen shake", "motion") + sw("fps", "Frame rate", "chart") +
      "<h3>Sound</h3>" + range("sfx", "Effects", "sound") + range("music", "Music", "music") + sw("haptics", "Vibration", "vibrate") +
      "<h3>Play " + (inst ? "" : '<small style="text-transform:none;letter-spacing:0">— needs the Instinct core</small>') + "</h3>" +
      sw("autocast", "Cast abilities for me", "auto", !inst) + sw("autopick", "Pick level-ups for me", "cards", !inst) +
      "<h3>Version " + info("update") + '</h3><div class="set"><span class="lbl">Idle Falling ' + esc(u.version) + ' <small id="updState" class="sub" style="margin:0">' + (u.ready ? "A new version is ready." : u.supported ? "Checked every 30 minutes." : "Updates need the installed app.") + "</small></span>" +
      btn(u.ready ? "updApply" : "updCheck", null, u.ready ? "Reload" : "Check for updates", "small") + "</div>" +
      "<h3>Progress " + info("privacy") + '</h3><div class="set"><span class="lbl">Start over <small class="sub" style="margin:0">Erases everything.</small></span>' + btn("wipe", null, "Erase", "small danger", "trash") + "</div>" +
      '<p class="sub">' + info("about") + 'About · <a href="../">More things from nojukuramu</a></p></div>';
  },
  away() {
    const d = data;
    return '<div class="modal away"><h2>While you were away</h2><p class="sub" style="justify-content:center">' + clock(d.secs) + " gone " + info("away") + "</p><b>" + icon("coin") + "+" + fmt(d.gold) + "</b>" + btn("resume", null, "Keep falling", "big primary", "down") + "</div>";
  },
  rebirth() {
    const g = data, gain = coresFor(g.maxDepth);
    return '<div class="modal"><h2 style="color:var(--core)">Rebirth?</h2><p class="sub" style="justify-content:center">Back to the top with <b style="color:var(--core)">' + fmt(gain) + ' cores</b>.</p><p class="sub" style="justify-content:center">Gold, upgrades, level and abilities start again. Cores, skins and your best depth stay. ' + info("rebirth") + '</p><div class="col">' + btn("rebirthGo", null, "Rebirth", "big core", "down") + btn("resume", null, "Not yet", "", null) + "</div></div>";
  }
};

export function show(name, d) {
  current = name; data = d === undefined ? data : d;
  const el = $("screen");
  el.innerHTML = VIEWS[name]();
  el.hidden = false;
  el.className = "s-" + name;
  hydrateIcons(el);
}
export function hide() { current = null; const el = $("screen"); el.hidden = true; el.innerHTML = ""; }

/* ---------- actions ---------- */
const ACTS = {
  begin: () => H.begin(),
  resume: () => H.resume(),
  later: () => H.resume(),
  pick: (i) => H.pick(+i),
  mult: (m) => { mult = +m; audio.sfx.click(); refreshSheet(true); },
  buy: (id) => H.buy(id, mult || 1e4),
  core: (id) => {
    const l = lvOf(S.cores, id), c = coreCost(id, l);
    if (l >= CORES[id].max || c > S.coreBank) { audio.sfx.deny(); return; }
    S.coreBank -= c; S.cores[id] = l + 1;
    audio.sfx.buy(); H.haptic(15); save(); H.coresChanged(); refreshSheet(true);
  },
  skin: (id) => {
    if (S.best < SKINS[id].need) { audio.sfx.deny(); toast("Reach <b>" + SKINS[id].need.toLocaleString("en-US") + " m</b> to unlock " + SKINS[id].name + "."); return; }
    S.skin = id; save(); H.skin(id); audio.sfx.click(); refreshSheet(true);
  },
  rebirth: () => { audio.sfx.click(); H.askRebirth(); },
  rebirthGo: () => H.rebirth(),
  toggle: (k) => { S.set[k] = !S.set[k]; save(); H.applySettings(); audio.sfx.click(); show(current); },
  seg: (arg) => { const [k, v] = arg.split(":"); S.set[k] = v; save(); H.applySettings(); audio.sfx.click(); show(current); },
  wipe: () => { if (!window.confirm("Erase everything — the fall, cores, skins — and start over?")) return; wipe(); save(); location.reload(); },
  updCheck: () => { const st = $("updState"); if (st) st.textContent = "Checking…"; upd.checkNow().then((r) => { const s2 = $("updState"); if (s2) s2.textContent = r === "ready" ? "A new version is ready." : r === "current" ? "You are up to date." : r === "downloading" ? "Downloading a new version…" : r === "offline" ? "Offline: could not check." : "Updates need the installed app."; }); },
  updApply: () => upd.apply()
};
