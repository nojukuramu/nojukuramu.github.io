/* story.js — the parts somebody tells you: the opening, the Wardens, the end, and small talk. What Pip teaches is lessons.js's.
 *
 * The opening is shot in the real continent, not a film of it. What is in it is opening.js's; putting any such list of shots
 * on the screen is done here, the end's too, and either can be skipped.
 *
 * Between two shots the picture is black, and stays black until the next place is all there: "nextShot" is said and main.js answers with go(). It is seldom
 * long, because "ahead" was said a shot earlier and the place has been made ready behind the one on the screen. */
import { S, emit, on } from "./state.js"; import * as pip from "./pip.js"; import { hero, me, giveScript, award, equip, all, placeOf, move, moveTo, giveXp, give, giveCoin, cast, plan, stats, keep, answerLimit } from "./hero.js"; import { DRAGON_OF } from "./scripts.js"; import { substance } from "./magic/substance.js"; import { height } from "./world/terrain.js"; import { placeById, realmAt, places } from "./world/geo.js"; import * as sky from "./world/sky.js"; import { spawn, clearAll, WARDENS, wake } from "./foes.js"; import { makeBeast, poseBeast } from "./beasts.js"; import { scene } from "./gfx.js"; import { puff } from "./magic/magicfx.js"; import { setMain } from "./quests.js"; import * as I from "./items.js"; import { REALMS } from "./world/places.js"; import { clamp, lerp, smooth, damp, pick, wrapA } from "./util.js"; import { prop } from "./folk.js"; import { up } from "./world/towns.js"; import { newTrace } from "./world/brush.js"; import { OPENING } from "./opening.js";

/* ---------------------------------------------------------------
   Scenes
   --------------------------------------------------------------- */
const P = (id) => placeById[id];
/* A shot is either of two things. secs, from [x, y, z], to, look at from/to, line, hour: a line flown over the country (close(), below); or one of the opening's, which has people in it, and a lens of its own (opening.js). */
export { OPENING };
let play = null;
/* A shot is written down as two points and a line between, and towns are built (and rebuilt) without asking it: so before one is shown its line is flown in the dark. Wherever a wall, a roof or a tree is in
 * the way, or so near that it fills the glass, the line goes over it, and begins to rise well before and comes down well after, so that nobody sees it dodge. The same is asked of what stands between it
 * and what it is looking at, but only near by: a chimney far off is a town, a chimney at arm's length is a mistake. */
const N = 48, TR = newTrace(); let W = null; export const setWorld = (w) => { W = w; pip.init(w); };
const mix3 = (a, b, e) => [0, 1, 2].map((i) => lerp(a[i], b[i], e));
/** Is there room for a lens here, and does it see? */
export function open(p, l, near) {
  if (p[1] < Math.max(height(p[0], p[2]), 0) + (near ? 0.35 : 1.2)) return false; if (!W) return true; const R = near ? 0.3 : 0.9; W.trace(p[0], p[1], p[2], p[0], p[1] + 0.01, p[2], R, R, R, TR); if (TR.startsolid || TR.fraction < 1) return false;
  const dx = l[0] - p[0], dy = l[1] - p[1], dz = l[2] - p[2], d = Math.hypot(dx, dy, dz) || 1, k = Math.min(1, Math.min(9, d * 0.45) / d), r = near ? 0.15 : 0.35; W.trace(p[0], p[1], p[2], p[0] + dx * k, p[1] + dy * k, p[2] + dz * k, r, r, r, TR); return !TR.startsolid && TR.fraction >= 1;
}
/* Where a shot has the lens at u of its way, and what at: into QP and QL, which are written over and never made. */
const QP = [0, 0, 0], QL = [0, 0, 0]; let QF = 48;
function aim(q, u, t) { if (q.lens) { const o = play.film.lens(q, t); for (let i = 0; i < 3; i++) { QP[i] = o.p[i]; QL[i] = o.l[i]; } QF = o.fov; } else for (let i = 0; i < 3; i++) { QP[i] = lerp(q.a[i], q.b[i], u); QL[i] = lerp(q.la[i], q.lb[i], u); } }
/** How much higher than it was written, at each of N + 1 places along it. */
export function flight(q) {
  const up = [], low = q.near ? 0.35 : 1.2; for (let i = 0; i <= N; i++) { aim(q, i / N, i / N * q.t); const p = QP.slice(), l = QL.slice(); let r = Math.max(0, Math.max(height(p[0], p[2]), 0) + low - p[1]); while (r < 60 && !open([p[0], p[1] + r, p[2]], l, q.near)) r += q.near ? 0.1 : 0.5; up.push(r < 60 ? r : 0); }
  const far = up.map((_, i) => { let m = 0; for (let j = 0; j <= N; j++) m = Math.max(m, up[j] * smooth(16, 3, Math.abs(i - j))); return m; }); return far.map((v, i) => Math.max(v, (far[Math.max(0, i - 1)] + v * 2 + far[Math.min(N, i + 1)]) / 4));
}
export const scening = () => !!play;
/** Which place is on the screen: its name if it has one, or which of the shots. Null when nothing is being told. */
export const showing = () => (play ? play.shots[play.i].at || play.i : null);
/** Two shots in the same place are a cut, and nothing is waited for. Anything else has a black between. */
const joined = (a, b) => !!(a && b && a.at && a.at === b.at), there = (q) => { const n = q.a; S.cam.x = n[0]; S.cam.y = n[1]; S.cam.z = n[2]; };
/** Fly a list of shots. Resolves when it ends or is skipped. */
export function roll(shots, done) { play = { shots, film: shots.film || null, i: 0, t: 0, done, fade: 1, hold: false, wish: false }; there(shots[0]); S.mode = "scene"; if (play.film) { play.film.begin(shots); play.hold = true; } S.clock = shots[0].h || S.clock; emit("scene", true); emit("caption", shots[0].line); }
/** Behind the curtain it is remembered, and done as the curtain goes up. */
export function skip() { if (!play) return; if (S.busy) { play.wish = true; return; } const d = play.done, f = play.film; play = null; if (f) f.end(); emit("caption", ""); emit("scene", false); if (d) d(); }
/** The next place is ready: on with it. And whatever place comes after this one is begun on, behind it. */
export function go() { if (!play) return; play.hold = false; play.up = null; if (play.wish) return skip(); let j = play.i + 1; while (joined(play.shots[j], play.shots[play.i])) j++; const q = play.shots[j]; if (q) { emit("ahead", q.a[0], q.a[2]); if (play.film) play.film.ahead(q); } }
// Use the same monotone tangents as pose.js's weapon paths. The
// preflight clearances are evenly spaced, so we can sample directly.
// Linear segments made a long crane shot change velocity at each ray.
function clearance(path, at) {
  const i = Math.min(N - 1, Math.floor(at)), u = at - i, v = 1 - u;
  const a = path[i], b = path[i + 1], d = b - a;
  const before = i ? a - path[i - 1] : 0, after = i + 1 < N ? path[i + 2] - b : 0;
  const enter = before * d > 0 ? 2 * before * d / (before + d) : 0;
  const leave = after * d > 0 ? 2 * after * d / (after + d) : 0;
  return a + d * u * u * (3 - 2 * u) + u * v * (v * enter - u * leave);
}
export function sceneTick(dt, cam) {
  if (!play) return false; const q = play.shots[play.i], F = play.film; if (!play.hold) play.t += dt; const u = clamp(play.t / q.t, 0, 1), e = u * u * u * (10 + u * (6 * u - 15)); if (F) F.frame(q, play.t, dt, play.hold); aim(q, e, play.t); const low = q.near ? 0.35 : 1.2;
  if (!play.up && !S.hurry) { play.up = flight(q); aim(q, e, play.t); } if (play.up) QP[1] += clearance(play.up, (q.lens ? u : e) * N); const g = Math.max(height(QP[0], QP[2]), 0) + low; if (QP[1] < g) QP[1] = g;
  if (F) { const k = F.shake(dt), n = S.time; if (k > 0.004) { QP[0] += (Math.sin(n * 34) + 0.45 * Math.sin(n * 65 + 1)) * k * 0.05; QP[1] += (Math.sin(n * 41 + 2) + 0.5 * Math.sin(n * 61)) * k * 0.05; QL[0] += Math.sin(n * 34 - 0.4) * k * 0.055; } }
  cam.position.set(QP[0], QP[1], QP[2]); cam.up.set(0, 1, 0); cam.lookAt(QL[0], QL[1], QL[2]); cam.fov = q.lens ? QF : damp(cam.fov, 48, 2, dt); cam.updateProjectionMatrix(); S.cam.x = QP[0]; S.cam.y = QP[1]; S.cam.z = QP[2]; if (!F && q.h != null) S.clock = q.h;
  const was = joined(play.shots[play.i - 1], q), will = joined(play.shots[play.i + 1], q); play.fade = play.hold ? 1 : Math.max(was ? 0 : 1 - smooth(0, 0.9, play.t), will ? 0 : smooth(q.t - 0.7, q.t, play.t));
  if (play.t >= q.t) { play.i++; play.t = 0; play.up = null; if (play.i >= play.shots.length) skip(); else { const n = play.shots[play.i]; if (n.line) emit("caption", n.line); if (!joined(q, n)) { play.hold = true; play.fade = 1; there(n); if (F) F.set(n); emit("nextShot"); } } } return true;
}
export const fadeOf = () => (play ? play.fade : 0);

/* ---------------------------------------------------------------
   Pip
   --------------------------------------------------------------- */
export { at as pipAt, drop as dropPip, tick as pipTick } from "./pip.js";       // who Pip is, and where
import { say } from "./lessons.js"; export { say }; export { lesson, beginLessons, lessonTick, finish } from "./lessons.js"; // and what Pip teaches

/* Once in a long while (limit.js). It is said nowhere else. */
on("limitFull", () => { pip.speak("You have reached it."); emit("choice", { who: "Pip", steady: true, text: "You've reached Limit Break. You want to use it now?", opts: [["Yes", () => answerLimit(true)], ["Not yet", () => answerLimit(false)]] }); });

/* ---------------------------------------------------------------
   The Blades, and the Scar
   --------------------------------------------------------------- */
const SPOKE = { f: "The hilt is warm. Under the hum there is a tune, very slow, the kind you would sing to somebody small.", w: "You put your hand on it and for a moment you are being carried over water by somebody who is crying, politely.", a: "Wind. And in it, a voice asking what your name is. Not a threat. She would like to know.", e: "It is heavy with waiting. Something far below knocks: L, E, T. H, E, R.", l: "No light at all. Only a feeling of having been looked at by someone frightened, who was hoping you were somebody else.", d: "The hollow turn round, all of them, all at once, and do not come any closer. They were never guarding it from you." };
S.wardenUp = (el) => (el === "x" ? hero && (hero.flags.main || 0) === 4 && !hero.flags.ended : hero && !hero.blades[el]);
/** Hand on a Blade: wake its Warden, or, that being done, listen. */
export function touchBlade(el) {
  if (hero.blades[el]) return emit("say", "It hums. You know the tune now."); const w = S.foes.find((b) => b.boss && b.el === el && !b.dead); if (w && w.asleep) { emit("bossName", WARDENS[el].name, WARDENS[el].line); wake(el); return; } if (w) return emit("say", "Not while its Warden stands."); if (!hero.flags["w_" + el]) { spawn("warden", me.x + 5, me.z + 5, WARDENS[el].lvl, { el, asleep: false }); return emit("bossName", WARDENS[el].name, WARDENS[el].line); }
  hero.blades[el] = S.day; award(I.bladeOf(el)); giveScript(DRAGON_OF[el]); /* the page she drew first, folded round the hilt */ giveXp(300 + WARDENS[el].lvl * 120); giveCoin(200 + WARDENS[el].lvl * 30); puff(substance({ [el]: 1 }), me.x, me.y + 2, me.z, 1, 6, 90, 2); emit("bladeTaken", I.BLADES[el], SPOKE[el]); const n = Object.keys(hero.blades).length; if (n === 1) say("That tune. I know that tune. ...No. Never mind. Five more."); if (n === 3) say("Funny sort of lock, isn't it. That sings."); if (n >= 6) { setMain(4); say("That's all of them. I should tell you what I'm a spark off. Not here. At the Scar."); }
}
on("slain", (b) => { if (!b.boss || !hero) return; if (b.el === "x") setTimeout(ending, 2600); else { hero.flags["w_" + b.el] = 1; say("They looked relieved. Go on. Put your hand on it."); } });
export function scarWatch() { if (hero && hero.flags.main === 4 && me && !hero.flags.ended) { const s = P("scar"), b = S.foes.find((q) => q.el === "x"); if (b && b.asleep && Math.hypot(me.x - s.x, me.z - s.z) < 18) { emit("bossName", WARDENS.x.name, WARDENS.x.line); wake("x"); say("That's him. He stayed to keep her company. Three hundred years. I'm a splinter off the seventh sword: the one Orsolay broke because it asked to let her out."); } } }
function ending() { emit("choice", { who: "Pip", text: "She's down there. She was never coming in to hurt anyone. She fell, and she was little, and the sky wouldn't shut behind her, and they were frightened, and they made it a prison and she sang to it so it wouldn't be sad. Six swords. You're holding all of them. So.", opts: [["Hold it shut. Too many live here now.", () => close("hold")], ["Let her go home.", () => close("home")], ["Ask her what she wants.", () => close("ask")]] }); }
const ENDS = { hold: ["You drive them back in, one by one, and this time you are gentle about it.", "She does not stop singing. From now on, whoever passes the Scar sings back. It is in the charter.", "The hollow come and sit round the edge of an evening. Somebody brings bread."], home: ["You take your hand away, and the sky opens like an eye, and a very small barefoot person walks up out of the dark and looks at you.", "She presses something into your palm. It is warm. Then there is a great deal of light, and then there is only sky.", "All over Aurel the hum changes key. The bread rises a little less. The hollow lie down, at last, and sleep. In the rock by your feet there is one more footprint, pointing up."], ask: ["Nobody ever had.", "She thinks about it for a long time. Then she says she would like to see the sea, and have a turn at the kites, and be told how a loaf is made. After that she will see.", "They say she is about. A stranger at harvest, doing the work of three. If you meet someone with no shoes on, be civil, and walk with them a bit."] };
function close(k) { hero.flags.ended = k; hero.flags.main = 5; giveXp(20000); const s = P("scar"), v = [["f", "corrin"], ["a", "vantry"], ["w", "merrow"]]; roll(ENDS[k].map((line, i) => { const p = i === 0 ? s : P(v[i][1]); return { t: 11, h: [5.4, 6.4, 17.6][i], a: [p.x + 150, p.y + 70, p.z + 190], b: [p.x + 60, p.y + 48, p.z + 170], la: [p.x, p.y + 20, p.z], lb: [p.x, p.y + 24, p.z], abs: 1, line }; }).concat([{ t: 8, h: 18.4, a: [s.x + 30, s.y + 9, s.z + 40], b: [s.x + 6, s.y + 260, s.z + 60], la: [s.x, s.y + 6, s.z], lb: [s.x, s.y + 20, s.z], abs: 1, line: "<b>THE MAGIC BLADES</b><br>The road is still there, if you want it." }]), () => { S.mode = "play"; say(k === "home" ? "You can hear yourself think, can't you. I'm still here. I checked." : "Well? Come on. There's a whole country, and you've only read the exciting bits."); keep(); }); }

/* ---------------------------------------------------------------
   Small talk
   --------------------------------------------------------------- */
const TALK = {
  hearth: ["The bread's good this year. The bread's always good. It's the only thing I'd swear to.", "Wick? I bought eggs in Wick. On Tuesday.", "My gran could light a stove by looking disappointed at it.", "If you're going past the crossroads, tell Tam I still have his ladder.", "Don't sit on that wall, that's the Hearthwarden's nephew's first inscription. It's thinking."], tide: ["You're standing in what'll be the river, come spring.", "We don't say 'drowned'. We say 'gone to look'.", "The Lockmother told the sea to mind its manners, and it did, on her side.", "The eel's fresh. The eel's always looked like that."], gale: ["Hold your hat. No: hold it.", "It's the ones who aren't scared of the edge you want to watch.", "Washing day tomorrow. The whole city goes quiet and prays.", "I went down to the ground once. Lovely. Very flat. Nobody warned me about cows."], stone: ["Mind your head. You'll think there's room.", "There's a knock you do and a knock you don't.", "My brother's a surface man. We don't hold it against him.", "Steel remembers how you spoke to it."], lumen: ["The candles aren't for show. Well. They are. But not for you.", "You'll be asked if you have any doubts. The trick is to have small ones.", "Three hundred years and never a lamp out. We do check. We check rather a lot.", "The bees voted. We're having lavender."], dusk: ["Evening. It's nearly always evening.", "If it knocks three times it's my cousin. If it knocks politely, don't.", "Oh, the hollow? You get used to them. They hold the gate for you.", "Light a lamp and mean it."], scar: ["You shouldn't be here. Nor should I. Biscuit?"]
}, ANY = ["I had a dream there was someone at the door with no shoes on. I gave her mine.", "Adventurer, are you? You've got the look. And the bill.", "They say if you lay a map of the whole country flat and squint, it's a circle.", "My boy drew a ring on the cat. The cat's fine. The cat's a bit warm."], ROLES = { clerk: ["Rank, name, next of kin. In that order.", "The board's on the wall. The burial fund's in the tin."], smith: ["Mind the sparks. Unless they talk, then introduce me."], ink: ["Paper forgets. Skin remembers. Steel holds a grudge. Which would you like?"], dye: ["My hands? Tuesday was indigo.", "Everything is a colour already. I only argue with it.", "Do not lean on that. Or do. It would suit you.", "Paint all the circles you like. Dye and mana cannot stand each other. It is the safest magic there is, in that it is not."], inn: ["Bed, bath, or both? I'd recommend both."], shop: ["Look with your eyes, buy with your purse."], coach: ["We leave when I've finished this pie."], healer: ["Sit. Don't tell me it's nothing, I can see it from here."], guard: ["Move along. Or don't. It's a long shift."], lord: ["You will find us grateful, within the budget."], toll: ["Papers. And coin. And if you've a sandwich, that."], idler: ["I'm between quests. I've been between quests since spring.", "Rank E? Everyone's an E. I was an E for nine years."], vendor: ["Two for three! Or three for four, I'm not proud."] };
export function chatter(b) { if (b.role === "scholar" && S.academia) return S.academia.speak(b); const r = b.at && b.at.realm, l = [...(ROLES[b.role] || []), ...(ROLES[b.role] ? [] : TALK[r] || []), ...(Math.random() < 0.3 ? ANY : [])]; if (hero.eq.weapon && hero.eq.weapon.el && Math.random() < 0.25) return "Is that...? No. No, I didn't see it. Good day."; if (Object.keys(hero.blades).length > 2 && Math.random() < 0.15) return "The hum's different lately. Have you noticed? It's more like a question."; if (hero.eq.cloak && hero.eq.cloak.up >= 5 && Math.random() < 0.1) return "Was that you up there? My hens have stopped laying."; return pick(Math.random, l.length ? l : ANY); }
void cast; void plan; void stats; void sky; void REALMS; void realmAt; void places; void prop;
