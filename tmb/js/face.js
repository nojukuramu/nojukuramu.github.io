/* face.js — what your face is doing about all this.
 *
 * The sculptor left six things a face can do (blink, smile, open the mouth, sorrow, anger, surprise) and pose.js pulled one of them
 * at a time, all the way. People do not: a smirk is a little of one and a squint, and being brave is anger with worry under it.
 * So an expression here is a mixture, and there is always exactly one that is meant:
 *   - something that has just happened (a blow, a parry, a treasure) comes first, in one or two beats: you wince, and then you mind;
 *   - then what your body is in the middle of: a swing, a fall, a wound, being out of breath;
 *   - then what sort of place and hour it is, read from S.mood like everything else that has feelings about it;
 *   - and if there is nothing at all, a small private thought, changed every so often, because a face at rest is a mask.
 * people.js (F.feel) does the moving, quick to come and slow to go. Only looks: nothing here is a rule of the game. */
import { S, on } from "./state.js";
/* blink, smile, open, sorrow, anger, surprise */
export const FACES = {
  calm: [0, 0.06, 0, 0, 0, 0], content: [0.06, 0.4, 0, 0, 0, 0], smile: [0.04, 0.72, 0, 0, 0, 0.06], grin: [0.12, 1, 0.22, 0, 0, 0.12], laugh: [0.7, 1, 0.55, 0, 0, 0.1], smirk: [0.26, 0.55, 0, 0, 0.3, 0], cheeky: [0.1, 0.8, 0.1, 0, 0.28, 0.1],
  intense: [0.14, 0, 0, 0, 0.62, 0], fierce: [0.05, 0, 0.3, 0, 1, 0], shout: [0, 0, 0.85, 0, 1, 0.1], aim: [0.3, 0, 0, 0, 0.42, 0], chant: [0.18, 0, 0.3, 0, 0.45, 0.12], brave: [0.04, 0, 0.06, 0.4, 0.62, 0.12],
  pain: [0.8, 0, 0.5, 0.75, 0.35, 0], wince: [0.6, 0, 0.12, 0.45, 0.3, 0], hurting: [0.2, 0, 0.26, 0.85, 0.2, 0], annoyed: [0.24, 0, 0, 0.12, 0.55, 0], fedup: [0.34, 0, 0.08, 0.35, 0.38, 0], yuck: [0.55, 0, 0.12, 0.45, 0.5, 0],
  sad: [0.24, 0, 0, 0.95, 0, 0], worried: [0, 0, 0.04, 0.55, 0, 0.3], scared: [0, 0, 0.45, 0.6, 0, 0.85], shocked: [0, 0, 0.6, 0.1, 0, 1], alert: [0, 0, 0.08, 0, 0.2, 0.6], awe: [0, 0.3, 0.3, 0, 0, 0.6], delighted: [0, 0.9, 0.35, 0, 0, 0.6], thrilled: [0.05, 0.95, 0.5, 0, 0.1, 0.3],
  relieved: [0.62, 0.35, 0.28, 0.1, 0, 0], tired: [0.34, 0, 0.32, 0.4, 0, 0], sleepy: [0.5, 0.05, 0, 0.12, 0, 0], cold: [0.22, 0, 0.12, 0.55, 0.12, 0], thoughtful: [0.12, 0, 0, 0.1, 0.22, 0], curious: [0, 0.12, 0, 0, 0, 0.34], dead: [1, 0, 0.16, 0.25, 0, 0]
};
const now = () => performance.now() * 0.001; let beats = [], rank = 0, shown = "calm", since = 0, idle = "calm", idleT = 0, wet = 0, still = 0, chatT = 0;
/** Something has happened. A few faces one after another, with how long each lasts; nothing lesser interrupts them. */
export function react(k, ...l) { const t = now(); if (beats.length && t < beats[beats.length - 1][1] && k < rank) return; rank = k; beats = []; let at = t; for (let i = 0; i < l.length; i += 2) beats.push([l[i], (at += l[i + 1])]); }
const mine = (b) => b && b === S.me, near = (b, r) => S.me && b && Math.hypot(b.x - S.me.x, b.z - S.me.z) < r;
on("hurt", (b, v) => { if (!mine(b) || b.dead) return; const k = v / Math.max(1, b.maxHp); if (k > 0.12) react(6, "pain", 0.5, "annoyed", 1.3); else if (k > 0.015) react(4, "wince", 0.24, "annoyed", 0.8); });
on("parried", (b) => { if (mine(b)) react(5, "fierce", 0.16, "cheeky", 1); }); on("dodged", (b) => { if (mine(b)) react(4, "alert", 0.2, "smirk", 1.2); });
on("slain", (b, from) => { if (from !== S.me) return; if (b.boss || b.lord || b.elite) react(8, "shout", 0.7, "laugh", 1.4, "grin", 2.4); else if (!S.foes.some((q) => q !== b && !q.dead && q.aggro === S.me)) react(4, "relieved", 0.9, "smirk", 1.6); });
on("fizzle", (b) => { if (mine(b)) react(3, "shocked", 0.18, "annoyed", 1.5); }); on("misfire", () => react(7, "shocked", 0.6, "annoyed", 1.6)); on("deny", () => react(1, "annoyed", 0.7));
on("levelled", () => react(7, "shocked", 0.25, "delighted", 1.2, "grin", 2.6)); on("ranked", () => react(8, "delighted", 1.2, "laugh", 1.4, "grin", 2)); on("deed", () => react(5, "grin", 2.6)); on("bladeTaken", () => react(9, "awe", 3, "brave", 2.5));
on("found", () => react(3, "awe", 2.4, "smile", 1.6)); on("vista", () => react(3, "awe", 3.5, "content", 3)); on("got", (i) => { if (i && i.r > 2) react(5, "shocked", 0.3, "delighted", 2.4); else if (i && i.r > 1) react(2, "smile", 1.4); });
on("drank", (k) => { if (typeof k === "string") react(3, "yuck", 0.55, "relieved", 1.1); }); on("wardenWake", () => react(8, "shocked", 1.1, "scared", 0.8, "brave", 2)); on("noticed", (b, n) => { if (mine(n) && b) react(b.boss || b.lord ? 7 : 2, "alert", 0.7); }); on("folkDown", (b) => { if (near(b, 14)) react(4, "shocked", 0.7, "worried", 1.8); });
on("thunder", () => react(1, "alert", 0.5)); on("limitFull", () => react(6, "shocked", 0.4, "thrilled", 2)); on("forged", () => react(4, "delighted", 0.8, "smile", 2)); on("respawn", () => react(5, "tired", 2, "fedup", 2)); on("freed", () => react(5, "relieved", 1, "smile", 2)); on("shattered", () => react(5, "shocked", 0.6, "sad", 2.2));

/** Which it is, just now. A: hero.js's reading of the body; hot, chat, sp: in a fight, who you are talking to, how fast. */
function choose(me, A, hot, chat, sp, t) {
  const M = S.mood || {}, m = (k) => M[k] || 0, st = me.st; if (me.dead) return "dead"; while (beats.length && t >= beats[0][1]) beats.shift(); if (beats.length && !(rank < 4 && (hot || A.limp > 0.55))) return beats[0][0]; /* nobody admires the view with a wolf on them */ if (!beats.length) rank = 0;
  if (!me.onGround && me.vy < -15 && !me.gliding && !me.wings && me.hook !== 2) return me.vy < -24 ? "scared" : "shocked";
  if (st.burn > 0) return "pain"; if (me.act) return me.act.t > 0.25 && me.act.t < 0.6 ? "shout" : "fierce"; if (me.lunge) return "fierce"; if (me.bow > 0) return "aim"; if (me.cast) return Math.sin(t * 9) > 0 ? "chant" : "aim";
  if (A.limp > 0.55) return hot ? "brave" : "hurting"; if (me.stagger > 0.3) return "wince"; if (hot && m("fight") > 0.3) return m("boss") > 0.5 || m("hurt") > 0.5 ? "brave" : "intense";
  if (chat) return chatT % 9 > 6 ? "smile" : chatT % 9 > 4.6 ? "curious" : m("grief") > 0.4 ? "sad" : "content"; if (A.sigh > 0.1) return "relieved"; if (me.wings || me.gliding && sp > 9) return "thrilled"; if (m("grief") > 0.25) return "sad"; if (me.doing && /^pet/.test(me.doing)) return "smile"; if (S.happy > S.time || m("joy") > 0.3) return "grin"; if (A.tired > 0.72) return "tired"; if (m("wonder") > 0.35) return "awe"; if (st.rot > 0) return "yuck";
  if (hot) return "intense"; if (m("near") > 0.35) return "alert"; if (m("scar") > 0.4 || m("danger") > 0.5) return "worried"; if (A.cold > 0.45) return "cold"; if (wet > 25) return "fedup"; if (wet > 7) return "annoyed"; if (me.sliding || sp > 11) return "cheeky"; if (still > 40) return "sleepy"; return null;
}
/** The mixture to wear, every picture. */
export function feeling(me, dt, A, hot, chat, sp) {
  const M = S.mood || {}, t = now(); wet = (M.wet || 0) > 0.45 && !(M.under > 0.4) && !me.swim ? wet + dt : Math.max(0, wet - dt * 4); still = sp < 0.3 && !hot && !chat ? still + dt : 0; chatT = chat ? chatT + dt : 0; idleT -= dt;
  if (idleT < 0) { idleT = 4 + Math.random() * 7; const nice = (M.calm || 0) > 0.5 && !(M.night > 0.6) ? ["content", "calm", "content", "curious", "smile"] : ["calm", "thoughtful", "calm", "curious"], town = M.town > 0.5 ? ["content", "curious", "smile"] : []; const l = [...nice, ...town]; const q = l.filter((k) => k !== idle); idle = q[Math.floor(Math.random() * q.length)]; }
  let k = choose(me, A, hot, chat, sp, t) || idle; /* what it is like here does not flicker; what has just happened to you may */ if (k !== shown && !beats.length && t - since < 0.4 && !me.act && !me.dead) k = shown; if (k !== shown) { shown = k; since = t; } return FACES[k];
}
export const showing = () => shown;
/** You in a glass (the bag): as you are, if you have only just come from it or are badly hurt; and otherwise pleased with how you look. */
export function mirror(me) { const t = now(); while (beats.length && t >= beats[0][1]) beats.shift(); if (beats.length) return FACES[beats[0][0]]; const hp = me ? me.hp / Math.max(1, me.maxHp) : 1; if (hp < 0.3) return FACES.hurting; const u = t % 17; return FACES[u < 7 ? "smile" : u < 10 ? "curious" : u < 13 ? "content" : u < 14.5 ? "smirk" : "smile"]; }
