/* lessons.js — Pip's lessons: what is taught, in what order, and what is only lent. TUTORIAL.md is the why of it.
 *
 * Eight chapters, each a list of steps, and a step is: a line from Pip, a thing to do, and how Pip can tell that it has been done. Nothing is explained that is not about to be used; nothing locks
 * your hands; whoever is stuck is told more, and after that may be let past. The first two and the last are the story and everybody has them. The rest are offered, one at a time, and can be had
 * again whenever they are wanted (Paused, Pip's lessons), since nobody remembers a wall ride from being told of it once.
 *
 * Half of what is shown is far beyond somebody who has just got up, and that is the point. Pip lends it (lend, giveBack): steel, script, cloak and tether, and as much mana as they want, out of what
 * last night left in the ground at Wick. It is said to be a loan before it is given, it goes back when the chapter ends, and LENT remembers what you have held and says, as you grow, how to come by one
 * of your own. A journey is not written down while anything in it is borrowed (S.lent), so it is always put down and picked up between chapters. */
import { S, emit, on } from "./state.js"; import * as H from "./hero.js"; import * as I from "./items.js"; import * as pip from "./pip.js"; import * as M from "./memory.js"; import { FROM } from "./course.js"; import { spawn, spawnGroup, clearAll } from "./foes.js"; import { placeById } from "./world/geo.js"; import { height } from "./world/terrain.js"; import * as fields from "./magic/fields.js"; import { substance } from "./magic/substance.js"; import { infuse } from "./magic/react.js"; import { setMain } from "./quests.js";

const P = (id) => placeById[id], K = (a) => `<k>${a}</k>`, near = (x, z, r) => Math.hypot(H.me.x - x, H.me.z - z) < r;
export const say = (t, secs) => { t = t.replace(/\*(.+?)\*/g, "<i>$1</i>"); pip.speak(t); emit("pip", t, secs || Math.max(4, t.length * 0.062)); };

/* ---------------------------------------------------------------
   What is lent
   --------------------------------------------------------------- */
let loan = null; const lentOne = (i) => { i.lent = 1; return i; };
/** Put these in your hands and on your back, and remember what was there. o: { hot: [...], second, cloak, feet }; a hole in hot is left as it is. */
function lend(o) {
  const h = H.hero; if (!loan) { loan = { hot: h.hot.slice(), eq: Object.assign({}, h.eq), sel: h.sel }; S.lent = true; } const put = (i) => i && lentOne(i); if (o.hot) { h.hot = o.hot.map((i) => (i === true ? loan.hot.find((q) => I.isArm(q)) || put(I.make("sword", 1, 1)) : i ? put(i) : null)); while (h.hot.length < 6) h.hot.push(null); h.sel = o.sel || 0; }
  for (const s of ["second", "cloak", "feet"]) if (o[s]) h.eq[s] = put(o[s]); else if (o[s] === null) delete h.eq[s]; H.refresh(true); emit("gear"); emit("selected");
}
/** All of it back, and yours where it was. Whatever you picked up meanwhile is yours. */
export function giveBack() {
  if (!loan) return; const h = H.hero, now = H.all(), l = loan, mine = now.filter((i) => !i.lent), had = new Set([...l.hot.filter((i) => i && typeof i === "object"), ...Object.values(l.eq), ...h.bag.filter((i) => !i.lent)]); loan = null; S.lent = false;
  h.hot = l.hot; h.sel = l.sel; for (const s of I.SLOTS) if (s !== "weapon") delete h.eq[s]; for (const s in l.eq) h.eq[s] = l.eq[s]; h.bag = h.bag.filter((i) => !i.lent); for (const i of mine) if (!had.has(i)) h.bag.push(i); if (H.me) { H.me.virt = H.me.virt.filter((v) => !v.lent); H.refresh(true); emit("gear"); emit("selected"); }
}
const script = (k) => I.scriptOf(k), boots = () => { const m = H.me; if (m.virt.some((v) => v.slot === "feet" && v.q > 7)) return; m.virt = m.virt.filter((v) => !(v.slot === "feet" && v.lent)); const v = infuse(m, { f: 0, w: 0, a: 1, e: 0, l: 0, d: 0 }, 12, 600, "feet"); if (v) v.lent = 1; };
/**
 * What you have been shown and have not got, by when you might: [id, name, from about which level, how to come by it, have you]. The first time you reach the level Pip mentions it, once.
 */
const owns = (...l) => l.some((k) => H.owns(k));
export const LENT = [
  ["launch", "Launch on a spell", 1, "Hold, throw anything while you hold, let go. Gust does it. Tailwind does it better.", () => owns("gust", "tailwind")],
  ["tether", "Tether", 2, "Any smith sells one. It goes in the off hand, or on the belt.", () => !!H.tether()],
  ["boots", "Wind in your boots", 4, "Draw a ring of air and Inside on your boots at an inscriber's, or have a gale stone set in them.", () => { const i = H.hero.eq.feet; return !!(i && (i.sock || i.el || i.page)); }],
  ["dust", "Dust, and a spark", 5, "Miller's Cough is a common script. Or draw it: air and earth, Afar, Mist.", () => owns("cough")],
  ["wings", "Wings", 6, "A cloak at +5 opens. So does one cut in Vantry, or one with air shut inside it.", () => H.sail() > 1],
  ["wall", "Stone from nothing", 7, "Stone Wall turns up in chests from here on. Or draw earth, Afar, Wall.", () => owns("wall", "archway")],
  ["ice", "Fire turned over", 10, "Water and fire in one ring, and Invert beside the fire. Ice Lance is that.", () => owns("icelance", "splinter", "teeth")],
  ["spark", "Lightning", 11, "Fire and air of one weight. The script is called Lightning, and is Rank C.", () => owns("spark", "thunder")],
  ["dragon", "A dragon", 27, "Each of the six Blades has one folded round its hilt.", () => owns("firedragon", "dragon", "galedragon", "earthdragon", "dawndragon", "nightdragon")],
  ["star", "A falling star", 38, "Rank S, and there is no original. Look where nobody comes back from.", () => owns("meteor", "comet")]
];
const held = (...ids) => { for (const k of ids) H.hero.flags["lent_" + k] = 1; };
on("levelled", (l) => { const f = H.hero && H.hero.flags; if (!f || !f.taught || T.ch) return; const q = LENT.find(([k, , at, , got]) => at <= l && at > 1 && f["lent_" + k] && !f["told_" + k] && !got()); if (!q) return; f["told_" + q[0]] = 1; setTimeout(() => say(`Do you remember this one? *${q[1]}.* You could have your own by now. ${q[3]}`, 12), 5200); });

/* ---------------------------------------------------------------
   The chapters
   --------------------------------------------------------------- */
/* A step: say, goal (a line), press [[action, what for]], go(), tick(dt), ok(), help [[seconds, what else to say]], from (where on the course it begins). T.did is what has been noticed since it began. */
const castEl = (el, test) => (d) => d.casts.some((c) => c.root && c.root.mix[el] > 0.4 && (!test || test(c.root))), W = () => P("wick");
/** Hollow in the square: n of them, so far off, as tough as that. */
function hollow(n, far, o) { o = o || {}; const m = H.me, y = S.view.yaw, w = W(), l = []; for (let i = 0; i < n; i++) { let x = m.x - Math.sin(y) * far, z = m.z - Math.cos(y) * far; if (Math.hypot(x - w.x, z - w.z) > 24) { const a = Math.atan2(w.x - m.x, w.z - m.z); x = m.x + Math.sin(a) * far; z = m.z + Math.cos(a) * far; } const a = i * 2.4; x += Math.cos(a) * (i ? 1.5 : 0); z += Math.sin(a) * (i ? 1.5 : 0); const b = spawn("hollow", x, z, 1, { quest: "lesson", tough: o.tough || 1 }); b.dmg *= o.dmg == null ? 0.4 : o.dmg; b.cd["cast:bolt"] = o.bolts ? 0 : 9999; if (o.still) { b.st.root = 9999; b.rest = 9999; b.lessonStill = 1; } l.push(b); } return l; }
const ours = () => S.foes.filter((b) => b.quest === "lesson" && !b.dead), noFoes = () => { for (const b of S.foes) if (b.quest === "lesson" && !b.dead) b.hurt(1e6, "light", null, { tick: true }); };
/** Keep somebody there to practise on. */
const keepUp = (n, far, o) => () => { if (T.t > 0.5 && !ours().length && (T.gone = (T.gone || 0) + T.dt) > 1.2) { T.gone = 0; hollow(n, far, o); } };
function fires() { const w = W(); for (let i = 0; i < 7; i++) { const a = i * 0.9, r = 7 + (i % 3) * 2.4; fields.soak(w.x + Math.cos(a) * r, w.z + 6 + Math.sin(a) * r, 1.3, substance({ f: 1 }), 7, null); } }
const square = () => { const w = W(); if (H.me.y > w.y + 12 || !near(w.x, w.z, 40)) { emit("blink"); H.moveTo(w.x + 3, w.z + 10, 0.2); } };
/* `slot`: where on the belt it goes, so that the lesson can say which. Whatever was there moves up. */
function teach(k, slot) { let i = H.all().find((q) => q.src === k); if (!i) i = H.giveScript(k); if (slot != null && H.hero.hot[slot] !== i) { const w = H.placeOf(i); if (w) H.move(w, "hot:" + slot); } }

export const CHAPTERS = [
  { id: "wake", name: "Waking", line: "Walk, run, slide, dash", steps: [
    { say: "Oh good, you're not one of them. I'm Pip. I'm a spark. Off what, I'd rather not say. Up you get.", goal: "Look about, and walk to the light", press: [["look", "Look"], ["move", "Walk"]], go() { const w = W(); T.mark = [w.x + 2, height(w.x + 2, w.z + 3), w.z + 3]; }, ok: () => near(T.mark[0], T.mark[2], 3.5) },
    { say: `Legs work. Now faster. Run, then ${K("crouch")} while you're running. It's undignified and it's quicker.`, goal: "Run, then slide", press: [["sprint", "Hold to run"], ["crouch", "Slide, while you run"]], ok: () => H.me.sliding, help: [[14, `You have to be going first: ${K("sprint")} and a direction, count two, *then* ${K("crouch")}.`]] },
    { say: `One more for the feet. ${K("dash")} throws you a step, whichever way you're leaning. It costs a little mana, so mean it.`, goal: "Dash", press: [["move", "Which way"], ["dash", "Dash"]], ok: () => H.me.stepT > 0 } ] },

  { id: "words", name: "First words", line: "Draw fire, throw it, keep it", steps: [
    { say: "Right. Mana. It's in everything, and it does what the shape tells it. A ring closes the sentence. A sigil in the middle says *what*. A sign says *how*. Here's a bit of rag. Open the book.", goal: "Draw a ring, fire inside it, an arrow at the top", press: [["book", "Open the grimoire"]], go() { if (!H.all().some((i) => i.k === "canvas")) H.give(I.canvasOf(0, 2)); emit("lessonPage", "fire"); }, ok: (d) => d.drawn > 0 },
    { say: "That's a fireball. Nobody told it to be: you said fire, and you said go. Now, two hollow by the houses. Look at one, and let it have it.", goal: "Throw fire at the hollow", press: [["look", "Aim"], ["cast", "Throw, with the off hand"]], go() { hollow(2, 13, { tough: 0.55, dmg: 0.6 }); }, tick() { if (H.me.mana < 20) H.me.mana += 0.25; }, ok: () => T.t > 1 && !ours().length },
    { say: "They don't scream, have you noticed? They just look relieved. Next: the same fire, inwards. The sign like a cup means *inside*. This one's somebody else's, and old. Take hold of it.", goal: "Cast Kindled Arms on yourself", press: [["m2", "Take hold of it"], ["fire", "Cast, with the main hand"]], go() { teach("vigour", 1); }, ok: castEl("f", (n) => n.vessel) },
    { say: "Feel that? One wall is all the difference between a bonfire and a strong arm. Now the thatch. Heat would rather be in water than in a roof. Throw some.", goal: "Put out a fire with water", press: [["m3", "Take hold of it"], ["look", "Aim at the fire"], ["fire", "Throw water"]], go() { teach("quench", 2); T.fire = 0; fires(); }, tick(dt) { T.fire -= dt; if (T.fire < 0) { T.fire = 5; if (![...fields.cells.values()].some((c) => c.burn > 0)) fires(); } }, ok: (d) => d.hiss > 0 },
    { say: "And light. It isn't kind, light, it's *tidy*. A body that's been cut is untidy. Mend yourself.", goal: "Cast Mending", press: [["m4", "Take hold of it"], ["fire", "Mend"]], go() { teach("mending", 3); H.me.hp = Math.min(H.me.hp, H.me.maxHp * 0.6); }, ok: castEl("l", (n) => n.vessel) } ] },

  { id: "steel", name: "Steel", line: "Strings, dodging, parrying, and magic on the blade", offer: "You can throw fire. So can a chimney. Shall I show you what to do when one of them is *in front* of you?", steps: [
    { say: "Sword out. One blow is a blow. Three without stopping is an argument.", goal: "Strike three times without stopping", press: [["m1", "Your sword"], ["fire", "Strike, strike, strike"]], go() { square(); H.pick(H.hero.hot.findIndex((i) => I.isArm(i))); hollow(1, 6, { tough: 5, dmg: 0.15 }); }, tick: keepUp(1, 6, { tough: 5, dmg: 0.15 }), ok: (d) => d.string >= 3 && d.hits >= 2, help: [[16, "Nearer. Look straight at it, and keep pressing: each blow walks you into the next."]] },
    { say: "Now it's going to swing at you. Don't back off. Dash *through* it, as the arm comes down. You simply won't be there.", goal: "Dash as the blow lands", press: [["move", "Any way"], ["dash", "As its arm comes down"]], go() { if (!ours().length) hollow(1, 4, { tough: 5, dmg: 0.15 }); }, tick: keepUp(1, 4, { tough: 5, dmg: 0.15 }), ok: (d) => d.dodged > 0, slowly: true, help: [[14, "Watch the claw and not the face. Up is a warning. *Down* is when."], [30, "Too early is the usual trouble. Let it nearly have you."]] },
    { say: `There. Time stretched, didn't it? And you left it a gap to be hit in. The other way is to stand still: tap ${K("parry")} just as it lands.`, goal: "Parry a blow", press: [["parry", "Just as it lands"]], go() { if (!ours().length) hollow(1, 4, { tough: 5, dmg: 0.15 }); }, tick: keepUp(1, 4, { tough: 5, dmg: 0.15 }), ok: (d) => d.parried > 0, slowly: true, help: [[14, "One tap, not a hold. Face it. The claw starts down, and *then*."], [30, "Ears, not eyes. There's a breath before each one."]] },
    { say: "Last of it. Your hands stay warm for a moment after a spell. Throw fire, and strike at once: it goes on the blade.", goal: "Cast, then strike at once", press: [["cast", "Throw fire"], ["fire", "And strike, straight away"]], go() { lend({ hot: [true, null, null, null, null, null], second: script("fireball") }); if (!ours().length) hollow(1, 6, { tough: 4, dmg: 0.15 }); }, tick: keepUp(1, 6, { tough: 4, dmg: 0.15 }), ok: (d) => !!d.tech.woven, help: [[16, "Quicker. The moment it leaves your hand."]] } ] },

  { id: "feet", name: "What Wick remembers", line: "Climb, kick, slide, ride, swing", offer: "Everybody who ever ran through Wick is still in the ground here. I can hold it up for a bit, if you'd like to run where they did. It's high. You can't be hurt.", steps: [
    { say: "None of this is there any more. It's only remembered. Run at that wall, jump, and *keep going*.", from: "climb", to: "ledge", goal: "Jump at the wall, and keep pushing forward", press: [["sprint", "Run"], ["jump", "At the wall"], ["move", "Keep pushing forward"]], ok: () => M.on("ledge", H.me) && H.me.onGround, help: [[14, "Don't let go of forward. Your hands find the edge by themselves."]] },
    { say: "Too wide to jump. But there's a wall beside it, and a wall is only a floor that's shy. Jump along it, and jump *again* off it.", from: "kick", to: "far", goal: "Kick off the golden wall, across the gap", press: [["jump", "Towards the wall"], ["jump", "Again, beside it"]], ok: () => M.on("far", H.me) && H.me.onGround, help: [[18, "Go along the wall, not into it. Close enough to touch, then jump the second time."]] },
    { say: "Downhill, a slide doesn't stop. It *gains*. Slide the whole way, and jump at the very end: whatever speed you had, you keep.", from: "slide", to: "landing", goal: "Slide down, and jump off the end", press: [["crouch", "Slide, and hold it"], ["jump", "At the end"]], ok: () => M.on("landing", H.me) && H.me.onGround, help: [[16, "Get a run at it before you crouch. And hold it all the way down."]] },
    { say: "Now slide along that gold wall, and when the floor stops, *don't you stop*. Stay down. The faster you go the harder it holds you.", from: "ride", to: "ridden", goal: "Slide along the wall, off the edge, still crouching", press: [["sprint", "Run beside the wall"], ["crouch", "Slide, and don't let go"]], ok: () => M.on("ridden", H.me) && H.me.onGround, help: [[18, `Don't jump. A jump kicks you off it. Keep ${K("crouch")} held and lean on the wall.`]] },
    { say: "This is a tether. It's *lent*. Look at the gold stone, throw it, and hang on. Let go when you're flying.", from: "tether", to: "swung", goal: "Throw the line at the gold stone, and let go past it", press: [["look", "At the gold stone"], ["hook", "Throw, and hold"]], go() { lend({ hot: [true], second: I.make("tether", 2, 2) }); held("tether"); }, ok: () => M.on("swung", H.me) && H.me.onGround, help: [[18, "Run and jump first, then throw. Hold on till you're nearly at the stone, and let go."]] },
    { say: "And you've a dash in the air as well as on the ground. One. Jump, and spend it when you start to fall.", from: "dash", to: "dashed", goal: "Jump, then dash in the air", press: [["jump", "Off the edge"], ["dash", "As you start to fall"]], ok: () => M.on("dashed", H.me) && H.me.onGround, help: [[14, "Run at it. Jump from the very edge. Then dash."]] } ] },

  { id: "flight", name: "Up", line: "Launches, a cloak, and wings", offer: "You've done the ground. Do you want to see what's *over* it? None of this is yours yet. But it could be.", steps: [
    { say: `Hold ${K("aim")} and you stick to whatever you're standing on, and gather. Look up. Let go, and you leave.`, from: "launch", goal: "Hold, look up, and let go", press: [["aim", "Hold"], ["look", "Up"], ["aim", "Let go"]], ok: (d) => d.moves.lunge > 0 && (T.after = (T.after || 0) + T.dt) > 1.1, help: [[14, "Longer. A tap is only a parry. Hold it till you feel it pull."]] },
    { say: "That was legs. Now: wind in your boots, and a gust in your hand. Hold. Look up. *Throw it while you're holding.* What you throw, throws you.", from: "super", to: "tower", goal: "Hold, cast, look up, let go: reach the top", press: [["aim", "Hold on"], ["cast", "Cast, still holding"], ["look", "Up, and a little on"], ["aim", "Let go"]], go() { lend({ hot: [true], second: script("tailwind") }); held("launch", "boots"); }, tick() { boots(); }, ok: () => M.on("tower", H.me) && H.me.onGround, help: [[16, `All three at once: keep ${K("aim")} down the whole time. ${K("cast")} while it's down. Wait for the circle. Then let go.`], [36, "Look nearly straight up, and push forward at the top."]] },
    { say: "Somebody's cloak. Lent. Step off, and *hold* jump on the way down.", from: "drift", to: "drifted", goal: "Jump off, and hold jump to glide across", press: [["jump", "Hold it, falling"], ["move", "Steer"]], go() { lend({ hot: [true], second: null, cloak: I.make("cloak", 1, 1) }); }, ok: () => M.on("drifted", H.me) && H.me.onGround, help: [[14, "Let go of jump once, then hold it again as you fall. It opens by itself."]] },
    { say: `And this one was cut in Vantry. The same, and then ${K("sprint")}, and it isn't a cloak any more. Down is speed. Up spends it. Through the hoops, and home.`, from: "wings", goal: "Glide, then sprint to open the wings: fly the hoops", press: [["jump", "Hold it, falling"], ["sprint", "Open the wings"], ["look", "Steer"]], go() { lend({ hot: [true], second: null, cloak: I.make("cloak", 3, 3, { sail: 1 }) }); held("wings"); M.hoops(true); }, tick() { if (H.me.onGround && H.me.y < M.at()[1] - 26) T.down = (T.down || 0) + T.dt; if (T.down > 0.4 && M.hoops() < 1) { T.down = 0; back(); } }, floor: -45, ok: () => (T.down || 0) > 0.4, help: [[14, "Point your nose *down* first. Speed before anything."], [30, "Miss a hoop if you like. I'm not counting. I am, but I won't say."]] } ] },

  { id: "mana", name: "One thing and another", line: "Dust, ice, lightning, stone", offer: "Now the good part. Every spell leaves something lying about, and the next one *finds* it. Want to see what happens?", steps: [
    { say: "A miller drew this. It's only dust. Throw it over them. Then... has anybody got a light?", goal: "Throw dust over them, then fire into the dust", press: [["m2", "The dust"], ["fire", "Over them"], ["cast", "Then fire, off hand"]], go() { square(); lend({ hot: [true, script("cough")], sel: 1, second: script("fireball") }); held("dust"); hollow(3, 11, { still: 1, tough: 2 }); }, tick: keepUp(3, 11, { still: 1, tough: 2 }), ok: (d) => d.flash > 0, help: [[16, "The dust *hangs*. Fire goes in after it, while you can still see it."], [34, "Don't run in with them. I'm asking as a friend."]] },
    { say: "Wet things freeze, and stiff things *break*. Soak one. Then ice: that's only fire, turned over.", goal: "Water, and then ice, on the same one", press: [["m2", "Water"], ["m3", "Then the ice, while it drips"]], go() { noFoes(); lend({ hot: [true, script("quench"), script("icelance")], sel: 1, second: null }); held("ice"); T.gone = 0; hollow(1, 7, { still: 1, tough: 5 }); }, tick() { for (const b of ours()) if (b.st.wet > 0.12) b.st.chill = Math.max(b.st.chill, 0.8); /* it has been out in the cold all night: elsewhere it takes a lance or two more */ T.keep = T.keep || keepUp(1, 7, { still: 1, tough: 5 }); T.keep(); }, ok: (d) => d.froze > 0 && d.shatter > 0, help: [[18, "Water first, or it only stings. Then ice, before it's dry."]] },
    { say: "Lightning wants a way to go, and water's a very good one. Wet all three. Then pick any of them.", goal: "Soak them, then call lightning", press: [["m2", "Water, over them"], ["m3", "Then lightning"]], go() { noFoes(); lend({ hot: [true, script("quench"), script("spark")], sel: 1, second: null }); held("spark"); T.gone = 0; hollow(3, 8, { still: 1, tough: 4 }); }, tick: keepUp(3, 8, { still: 1, tough: 4 }), ok: (d) => d.wetZap > 0, help: [[18, "Throw the water at their feet. It's the puddle you want."]] },
    { say: "And it's all *real*. A wall you've made is a wall. So make one, and get on top of it.", goal: "Raise a stone wall, and climb it", press: [["m2", "Take hold of it"], ["fire", "Where you look"], ["jump", "At it, and keep pushing"]], go() { noFoes(); lend({ hot: [true, script("wall")], sel: 1, second: null }); held("wall"); }, ok: () => { const b = H.me.onGround && H.me.groundBrush; return !!(b && b.magic); }, help: [[16, "Look at the ground a few steps off, not at the sky. Then run at it and jump."]] } ] },

  { id: "taste", name: "On loan", line: "Everything at once, for one night", offer: "There's more of them coming up the road. A lot more. I could lend you... well. All of it. Just this once. *Do* give it back.", steps: [
    { say: "A star. A dragon. A storm. Wings, if you want them. Don't worry about the mana, that's on me. Here they come.", goal: "Clear Wick, with whatever you like", press: [["m2", "Fire dragon"], ["m3", "Falling star"], ["m4", "Thunder"], ["m1", "Steel"]], go() { square(); lend({ hot: [I.make("greatsword", 3, 3, { up: 5 }), script("firedragon"), script("meteor"), script("thunder"), script("tailwind"), script("ringfire")], sel: 1, second: I.make("tether", 3, 3), cloak: I.make("cloak", 3, 3, { sail: 1 }) }); held("dragon", "star"); T.host = 0; }, tick() {
      boots(); if (T.host < 3 && T.t > T.host * 9 + 2 && ours().length < 9) { T.host++; const w = W(), a = 0.7 + T.host * 2.2, x = w.x + Math.cos(a) * 25, z = w.z + Math.sin(a) * 25; for (const b of [...spawnGroup("hollow", 5 + T.host, x, z, 2, { quest: "lesson" }), ...(T.host === 3 ? [spawn("knight", x, z, 3, { quest: "lesson" })] : [])]) { b.dmg *= 0.4; b.aggro = H.me; b.leash = 200; } if (T.host === 3) say("That's the last of them. The big one's a knight. Was."); } }, ok: () => T.host >= 3 && T.t > 22 && !ours().length, help: [[45, "They're about somewhere. Get up high and look."]] },
    { say: "...Right. *Right.* I'll have those back, please. It's all out there, you know. Every bit of it. Somebody drew it, and it's lying in a box, or it's folded round a hilt, or you'll draw it yourself. I'll say, when you're near.", goal: "", go() { giveBack(); }, ok: () => T.t > 9 } ] },

  { id: "own", name: "Your own", line: "A page nobody has drawn", steps: [
    { say: "Last thing, and it's the whole thing. Nothing I've shown you is a spell. They're *sentences*. Put water next to fire. Put earth on its head. Go on, say something I haven't.", goal: "Draw a page with two sigils in it, and cast it", press: [["book", "Draw a page"], ["cast", "Cast it"]], go() { square(); teach("gust", 4); if (!H.all().some((i) => i.k === "canvas")) H.give(I.canvasOf(0, 1)); emit("lessonPage", "free"); }, ok: (d) => d.casts.some((c) => c.root && Object.values(c.root.mix).filter((v) => Math.abs(v) > 0.12).length > 1), help: [[60, `A ring. Two sigils side by side in it. An arrow at the top. ${K("draw")} draws one straight on the air, if you've no rag left.`]] },
    { say: `...Well. I'd have called it something else, but it's yours. Sun's coming up. Aldermill's down the road, there's a guild there, and somebody ought to be told about Wick.`, goal: "", ok: () => T.t > 5.2 } ] }
];
const index = (id) => CHAPTERS.findIndex((c) => c.id === id);

/* ---------------------------------------------------------------
   Going through them
   --------------------------------------------------------------- */
const fresh = () => ({ casts: [], hits: 0, string: 0, dodged: 0, parried: 0, hiss: 0, drawn: 0, flash: 0, froze: 0, shatter: 0, wetZap: 0, tech: {}, moves: {} });
const T = { ch: null, step: -1, t: 0, dt: 0, did: fresh(), mark: null, only: null, falls: 0, told: 0, asked: false };
/** The step under way, or null. */ export const lesson = () => (T.ch ? T.ch.steps[T.step] || (T.asked ? OFFERED : null) : null); const OFFERED = { goal: "" };
export const chapter = () => T.ch; export const done = (id) => !!(H.hero && H.hero.flags["ch_" + id]);
/** From the first word, or from the chapter a journey was put down in. */
export function beginLessons() { const w = W(), at = Math.max(0, index(H.hero.flags.ch)); S.noWild = true; clearAll(); H.moveTo(w.x + 3, w.z + 10, 0.2); S.clock = 4.2; S.view.pitch = -0.1; H.hero.flags.main = 0; T.only = null; open(at); }
/** One of them again, from wherever you are; and then back there. False: not now. */
export function again(id) { const m = H.me; if (!m || m.dead || S.riding || S.net.role !== "solo" || lesson() || index(id) < 0) return false; const was = { x: m.x, y: m.y, z: m.z, yaw: S.view.yaw, clock: S.clock, wild: S.noWild }, w = W(); emit("whisk", () => { S.noWild = true; H.moveTo(w.x + 3, w.z + 10, 0.2); S.clock = 5; }, () => { T.only = was; open(index(id), true); }); return true; }
/** Enough of that. */
export function leaveOff() { if (!T.only) return finish(true); shut(); home(); }
function home() { const q = T.only; T.only = null; emit("lesson", ""); emit("whisk", () => { S.noWild = q.wild; H.moveTo(q.x, q.z, q.yaw, q.y); S.clock = q.clock; }, () => {}); }
function open(i, sure) {
  const c = T.ch = CHAPTERS[i]; T.step = -1; T.asked = false; T.mark = null; M.point(null); if (!T.only) { H.hero.flags.ch = c.id; H.keep(); } if (!c.offer || sure) return next(); T.asked = true; // the ones that are offered: nobody is taught what they did not ask to be
  emit("lesson", ""); setTimeout(() => { if (T.ch !== c || !T.asked) return; emit("choice", { who: "Pip", steady: true, text: c.offer.replace(/\*/g, ""), opts: [["Show me.", () => { T.asked = false; next(); }], ["Later. I'll ask.", () => { T.asked = false; follow(); }], ...(c.id === "steel" ? [["I've done this before. Let me go.", () => { T.asked = false; shut(); open(index("own")); }]] : [])] }); }, 900);
}
/* Whatever a chapter had going, stopped. */
function shut() { noFoes(); giveBack(); M.point(null); M.hoops(false); M.lower(); T.ch = null; T.step = -1; T.mark = null; if (H.me) { H.me.hook = 0; } }
function follow() { const i = CHAPTERS.indexOf(T.ch); shut(); if (T.only) return home(); if (i + 1 < CHAPTERS.length) open(i + 1); else finish(); }
function next() {
  const c = T.ch; T.step++; T.t = T.told = T.falls = 0; T.did = fresh(); T.mark = null; T.after = T.down = T.gone = 0; const s = c.steps[T.step]; if (!s) { H.hero.flags["ch_" + c.id] = 1; if (!T.only) H.giveXp(8 * c.steps.length); return follow(); }
  if (s.from) { if (!M.standing()) M.raise(); if (T.step === 0 || !onCourse()) { emit("blink"); back(true); } if (s.to) mark(s.to); } else M.point(null); if (s.go) s.go(); if (T.mark) M.point(T.mark); say(s.say, Math.max(9, s.say.length * 0.075)); emit("lesson", s.goal, s.press, { name: c.name, n: T.step + 1, of: c.steps.filter((q) => q.goal).length }); if (!S.lent) H.keep();
}
const onCourse = () => H.me.y > M.at()[1] - 24;
/* The far end of what is being crossed is where the light stands. */
const FAR = { ledge: [0, 3.4, -11], far: [-2, 3.4, -27], landing: [0, -5.2, -73], ridden: [1, -11.2, -97], swung: [0, -11.2, -131], dashed: [0, -12.4, -153.5], tower: [0, 0.9, -171], drifted: [49, -12.5, -171] }; function mark(id) { T.mark = M.world(...FAR[id]); }
/** Put back to where this part begins, with nothing lost by it. */
function back(first) { const s = T.ch && T.ch.steps[T.step]; if (!s || !s.from) return; const [x, y, z, yaw] = FROM[s.from], q = M.world(x, y + 0.05, z); if (!first) { T.falls++; emit("blink"); } H.moveTo(q[0], q[2], yaw, q[1]); S.view.pitch = -0.12; if (s.from === "wings") M.hoops(true); if (!first && T.falls === 1) say("Got you. Again."); if (!first && T.falls === 3 && s.help) say(s.help[s.help.length - 1][1]); }
export function finish(skipped) {
  const h = H.hero; if (T.ch) shut(); T.ch = null; T.only = null; S.noWild = false; emit("lesson", ""); if (!h.eq.second) { teach("fireball"); H.equip(H.all().find((i) => i.src === "fireball"), "second"); } for (const k of ["vigour", "quench", "mending", "gust", "lantern"]) teach(k); H.give(I.canvasOf(0, 3)); h.flags.taught = 1; delete h.flags.ch; if (S.clock < 6 || S.clock > 20) S.clock = 6.4; setMain(1); h.stones.wick = 1;
  if (!h.eq.cloak) H.give(I.make("cloak", 0, 0)); if (!skipped) { say(`Oh, and take a cloak off the line, they won't be wanting it. Hold ${K("jump")} on the way down from somewhere high. If you forget how any of it goes, ask me: it's under Paused.`); emit("coach", [["jump", "Hold in the air to glide"]], 14); }
}
/** Past the step under way, for whoever has had enough of it. */
export function past() { const s = lesson(); if (!s || T.asked) return; say("I'll do that one. You watch the road."); if (s.to) { emit("blink"); H.moveTo(T.mark[0], T.mark[2], S.view.yaw, T.mark[1] + 0.05); } next(); }
/** What there is to press E on, when it has been long enough (wilds.js asks). */
export function handy() { const s = lesson(); return !s || T.asked || !s.goal || T.ch.id === "taste" || !(T.falls >= 3 || T.t > 55) ? null : { d: 2.9, label: "Let Pip do this one", icon: "pip", go: past }; }
export function lessonTick(dt) {
  const s = lesson(), m = H.me; if (S.lent && m && !m.dead) { m.mana = Math.min(H.stats.maxMana, m.mana + dt * H.stats.maxMana * 0.3); m.stam = Math.min(H.stats.maxStam, m.stam + dt * 14); }
  if (!s || S.mode !== "play") return; if (m.dead) { m.dead = false; m.ghost = false; m.deadT = 0; m.hp = m.maxHp; say("Up. I've got you. This once."); } if (S.clock > 5.8 && T.ch.id !== "own" && !T.only) S.clock = 5.8; if (T.asked) return;
  T.dt = dt; T.t += dt; if (m.comboN > T.did.string) T.did.string = m.comboN; if (s.tick) s.tick(dt); if (s !== lesson()) return; if (s.from && m.hp < m.maxHp) m.hp = m.maxHp; if (s.from) { const y = m.y - M.at()[1], low = s.floor || Math.min(FROM[s.from][1], s.to ? FAR[s.to][1] : 99) - 7; if (y < low) back(); }
  const h = s.help && s.help[T.told]; if (h && T.t > h[0]) { T.told++; say(h[1], 8); } if (T.t > 0.6 && s.ok(T.did)) next();
}
/* What is noticed. */
const D = (f) => (...a) => { if (T.ch && !T.asked) f(T.did, ...a); };
on("cast", D((d, p) => { const s = lesson(), c = p.c; setTimeout(() => { if (lesson() === s) d.casts.push(c); }, 1100); /* time to see what it did */ })); on("lessonDrawn", D((d) => { d.drawn++; })); on("hiss", D((d) => { d.hiss++; })); on("quenched", D((d) => { d.hiss++; })); on("flashover", D((d) => { setTimeout(() => { d.flash++; }, 1400); })); on("froze", D((d) => { d.froze++; })); on("shattered", D((d) => { d.shatter++; }));
on("move", (e, b) => { if (T.ch && b === S.me) T.did.moves[e] = (T.did.moves[e] || 0) + 1; }); on("technique", D((d, n, id) => { d.tech[id] = 1; })); on("hitSome", D((d) => { d.hits++; })); on("dodged", (b) => { if (T.ch && b === S.me) T.did.dodged++; }); on("parried", (b, f, q) => { if (T.ch && b === S.me && q.how !== "break") T.did.parried++; });
on("hurt", D((d, b, v, kind, from) => { if (kind === "charge" && b.st && b.st.wet > 0 && b.quest === "lesson") setTimeout(() => { d.wetZap++; }, 1200); }));
/* Dash and parry are for this moment, so this is when they are mentioned, turn about: something is about to land on you. Three times each at most, and never again once you have done it. In the lesson that is about them, the arm comes down slowly. */
let toldAt = -99; on("windup", (b) => { const s = lesson(); if (s && s.slowly && b.aggro === S.me && S.net.role === "solo") { S.beat = Math.max(S.beat || 0, 0.5); return; } const f = H.hero && H.hero.flags; if (!f || !f.taught || f.dodged && f.parried || (f.dashTold | 0) >= 6 || S.time - toldAt < 25 || !H.me || b.aggro !== H.me || Math.hypot(b.x - H.me.x, b.z - H.me.z) > 7) return; toldAt = S.time; f.dashTold = (f.dashTold | 0) + 1; emit("coach", f.dodged || !f.parried && f.dashTold % 2 === 0 ? [["parry", "Parry, just as it lands"]] : [["dash", "Dash out of the way"]], 3.5); });
on("parried", (b, from, q) => { if (b === H.me && H.hero && q.how !== "break") H.hero.flags.parried = 1; });
/* Somewhere else altogether: whatever was borrowed was never written down, and is not there. */
export function clear() { if (T.ch || S.lent) { loan = null; S.lent = false; T.ch = null; T.only = null; T.asked = false; T.step = -1; emit("lesson", ""); } }
