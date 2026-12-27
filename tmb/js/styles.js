/* styles.js — how each weapon is fought with: the way it is carried, how you stand behind it, and its own cuts. Pure; pose.js plays them.
 *
 * A carry is two poses (on guard, on the move), written as pose.js writes them: positive x swings a hanging arm forward, right arm out is +z, left is -z.
 * A blow is a back, two feet, and a path for whatever is in the hand. The arms used to be written as angles too, three poses of them, and it showed: a point wandered off its line on the way out, and an edge met what it
 * cut flat. Now it is the weapon that is drawn, and pose.js puts the arm behind it.
 *
 *   cut(roll, a, b, o)   an arc. roll: which way the edge is going when it lands (0 right to left, 90 down, 180 left to right, 270 up). a: how many degrees back it is gathered; b: how far it goes through. It lands dead ahead.
 *   line(o)              a thrust. h: the hand from the shoulder, gathered, landed, after, in arm's lengths [right, up, back]; way: where the point is, at each. round: a circle of the point on the way in, which is a disengage.
 *   body(o, paths)       turn: which way the shoulders are, in degrees, at each of the three (minus is the right shoulder back). bend: leaning back, or minus forward. side: to the left. off: what the free arm does. feet: how it is stood.
 *   vary(a, b, ...)      the same word again in a string is the next of these. Only looks: a blow is worth what its name says it is (combos.js), here and for everybody it is sent to.
 *
 * `pair` is a weapon in each hand. Its left cuts are done with the left. The specials (combos.js, ALT) each have a movement nothing else has: they are in SPECIAL by name and not by weapon. */
const D = Math.PI / 180, r2 = (v) => Math.round(v * 1000) / 1000;
/* feet: [left, right] at each of the three, each [ahead, out]. The one that lands in front is the one that steps. */
const FEET3 = {
  right: [[[0.12, 0.05], [-0.28, 0.07]], [[-0.24, 0.06], [0.34, 0.05]], [[-0.3, 0.07], [0.38, 0.05]]], left: [[[-0.14, 0.06], [0.2, 0.05]], [[0.34, 0.05], [-0.24, 0.06]], [[0.38, 0.05], [-0.3, 0.07]]],
  broadR: [[[0.24, 0.1], [-0.38, 0.12]], [[-0.28, 0.11], [0.4, 0.08]], [[-0.38, 0.12], [0.46, 0.08]]], broadL: [[[-0.26, 0.11], [0.24, 0.1]], [[0.4, 0.08], [-0.3, 0.11]], [[0.44, 0.08], [-0.4, 0.12]]],
  lunge: [[[-0.18, 0.03], [0.12, 0.02]], [[-0.5, 0.04], [0.56, 0.02]], [[-0.44, 0.04], [0.5, 0.02]]], check: [[[-0.2, 0.03], [0.16, 0.02]], [[-0.3, 0.04], [0.36, 0.02]], [[-0.28, 0.04], [0.32, 0.02]]], pass: [[[0.26, 0.05], [-0.34, 0.07]], [[0.46, 0.04], [-0.4, 0.07]], [[0.44, 0.04], [-0.38, 0.07]]],
  wide: [[[0.2, 0.14], [-0.2, 0.14]], [[0.2, 0.14], [-0.2, 0.14]], [[0.2, 0.14], [-0.2, 0.14]]], squat: [[[0.12, 0.18], [-0.26, 0.2]], [[0.22, 0.2], [-0.3, 0.22]], [[0.22, 0.2], [-0.3, 0.22]]]
};
/* the arm that has nothing to do: thrown back as the other goes, across you and then open, held behind as a fencer's is, or folded in */
const FREE = {
  fling: [[[0.95, 0, -0.15], [0.7]], [[-0.35, 0, -0.65], [0.7]], [[-0.85, 0, -0.55], [0.55]]], open: [[[0.55, 0, 0.1], [1.35]], [[0.2, 0, -0.8], [0.8]], [[0.05, 0, -1.1], [0.6]]], fence: [[[-0.45, 0, -1.0], [1.85]], [[-1.2, 0, -0.7], [0.25]], [[-1.0, 0, -0.8], [0.6]]], tail: [[[-0.6, 0, -0.9], [1.6]], [[-0.75, 0, -0.95], [1.2]], [[-0.8, 0, -0.9], [1.1]]], tuck: [[[0.5, 0, -0.2], [1.7]], [[0.3, 0, -0.35], [1.6]], [[0.35, 0, -0.35], [1.5]]],
  aim: [[[1.35, 0, -0.05], [0.45]], [[-0.3, 0, -0.55], [1.1]], [[-0.25, 0, -0.5], [1.0]]], both: null
};
function body(o, paths) {
  const W = [0, 1, 2].map((i) => {
    const t = (o.turn || [0, 0, 0])[i] * D, x = (o.bend || [0, 0, 0])[i] * D, z = (o.side || [0, 0, 0])[i] * D, h = o.hips == null ? 0.2 : o.hips, K = { hips: [r2(x * 0.12), r2(t * h)], spine: [r2(x * 0.46), r2(t * (0.95 - h) * 0.38), r2(z * 0.5)], chest: [r2(x * 0.42), r2(t * (0.95 - h) * 0.62), r2(z * 0.5)], neck: [r2(-x * 0.2), r2(-t * 0.2)], head: [r2(-x * 0.62), r2(-t * 0.72), r2(-z * 0.6)], feet: FEET3[o.feet || "right"][i] }, f = o.off && FREE[o.off]; // the eyes stay on it, whatever the shoulders do
    if (f) { K.armL = f[i][0]; K.foreL = f[i][1]; } return Object.assign(K, o.keys && o.keys[i]);
  }); return Object.assign(W, paths);
}
const cut = (roll, a, b, o) => Object.assign({ arc: 1, roll, a, b, k: 0.62, r: [0.8, 0.95, 0.8], pitch: 6, off: [-0.22, -0.12, 0] }, o), line = (o) => Object.assign({ edge: [0, -1, 0] }, o);
/* the left's are written as the right's are, and played as the mirror of them */
const vary = (a, ...more) => Object.assign(a, { more });

/* a sword's, which are also the shape of most things' */
const F0 = [0, 0, -1], TIP = (x, y) => [x, y, -1];
const POINT = (o) => line(Object.assign({ h: [[0.2, -0.56, 0.3], [-0.24, 0, -0.97], [-0.2, -0.06, -0.72]], way: [TIP(-0.12, 0.06), F0, TIP(0, 0.05)] }, o));

const KNOCK = (a, b, c, way, edge) => line({ h: [a, b, c], way: [[0, 1, 0], way, [0, 1, 0]], edge: edge || [0, 0, -1] }), CHIN = KNOCK([0.02, -0.02, -0.46], [0.1, -0.02, -0.42], [0.05, -0.04, -0.46], [0, 1, 0]);

export const STYLES = {
  // A smith stops at bench height and lifts the head clear on the rebound.
  smith: { over: body({ turn: [-12, 3, 5], bend: [10, -15, -17], hips: 0.18, feet: "broadR" }, { R: cut(90, 98, 10, { stop: 12, k: 0.65, r: [0.72, 0.85, 0.81], off: [-0.22, -0.22, 0], pitch: 11 }) }) },
  /* the edge first, always, and out of the end of one into the beginning of the next */
  sword: {
    slashR: body({ turn: [-62, 16, 58], bend: [5, -10, -14], side: [-4, 3, 6], off: "fling" }, { R: cut(32, 138, 104) }),
    slashL: vary(body({ turn: [56, -8, -52], bend: [2, -8, -10], off: "open", feet: "left" }, { R: cut(172, 128, 108, { r: [0.72, 0.95, 0.88], off: [-0.12, -0.12, 0] }) }), body({ turn: [58, -6, -46], bend: [-12, -4, 8], side: [6, 0, -4], off: "open", feet: "left" }, { R: cut(216, 122, 104, { r: [0.7, 0.95, 0.9], off: [-0.12, -0.12, 0] }) })),
    thrust: body({ turn: [-66, 34, 26], bend: [3, -14, -10], off: "aim", feet: "lunge" }, { R: POINT() }),
    over: body({ turn: [-16, 6, 10], bend: [18, -20, -34], off: "fling" }, { R: cut(84, 146, 66, { k: 0.72, r: [0.85, 0.97, 0.9], off: [-0.24, 0, 0] }), both: [0.13, 0.13, 0.13] }),
    spin: body({ turn: [-58, 14, 40], bend: [0, -6, -8], hips: 0, off: "open", feet: "wide" }, { R: cut(8, 112, 86, { r: [0.95, 0.98, 0.85] }) }),
    reap: body({ turn: [-78, 18, 72], bend: [-4, -18, -16], hips: 0.34, off: "fling", feet: "broadR" }, { R: cut(18, 150, 118, { k: 0.66, r: [0.9, 0.98, 0.85] }) }),
    rise: body({ turn: [-44, 12, 34], bend: [-36, 2, 24], off: "open" }, { R: cut(282, 118, 112, { k: 0.8, r: [0.85, 0.95, 0.95] }) }),
    rush: body({ turn: [-70, 44, 36], bend: [-14, -34, -28], hips: 0.3, off: "aim", feet: "lunge" }, { R: POINT({ h: [[0.2, -0.6, 0.4], [-0.24, 0.04, -0.98], [-0.22, 0, -0.85]] }) })
  },
  /* all of the weight in the head: hauled up over the shoulder, let fall through, and it drags you round after it */
  axe: {
    carry: [{ armR: [0.35, 0, 0.4], foreR: [1.55], handR: [-0.35, -0.2], armL: [0.35, 0, -0.3], foreL: [1.2], spine: [-0.08], chest: [-0.05, -0.22, 0], head: [0.08, 0.2] }, { armR: [-0.1, 0, 0.6], foreR: [2.2], handR: [0.7, -0.25, -0.6] } /* over the shoulder, clear of the ear */], stance: { L: [0.2, 0.16], R: [-0.2, 0.17], low: 0.1, turn: -0.3, pace: 1.6 },
    slashR: vary(body({ turn: [-64, 20, 62], bend: [20, -22, -36], side: [-8, 6, 10], off: "fling" }, { R: cut(56, 152, 88, { k: 0.7, drag: 1, r: [0.82, 0.96, 0.8], pitch: 10 }), both: [0.1, 0.16, 0.16] }), body({ turn: [-82, 18, 76], bend: [2, -16, -18], hips: 0.34, off: "fling", feet: "broadR" }, { R: cut(12, 150, 124, { k: 0.66, drag: 1, r: [0.95, 0.98, 0.82] }), both: [0.1, 0.16, 0.16] })),
    slashL: body({ turn: [64, -12, -66], bend: [-16, -8, 8], hips: 0.3, off: "open", feet: "broadL" }, { R: cut(196, 136, 126, { k: 0.68, drag: 1, r: [0.78, 0.96, 0.92], off: [-0.14, -0.12, 0] }), both: [0.12, 0.16, 0.12] }),
    over: vary(body({ turn: [-10, 4, 6], bend: [28, -30, -50], off: "fling" }, { R: cut(90, 168, 62, { k: 0.74, drag: 1, r: [0.86, 0.97, 0.94], off: [-0.3, 0.02, 0], pitch: 16 }), both: [0.1, 0.16, 0.16], low: 0.05 }), body({ turn: [-40, 8, 28], bend: [30, -34, -54], side: [-10, 0, 8], off: "fling", feet: "broadR" }, { R: cut(74, 176, 70, { k: 0.74, drag: 1, r: [0.86, 0.97, 0.94], off: [-0.3, 0.02, 0], pitch: 18 }), both: [0.1, 0.16, 0.16], low: 0.09 })),
    spin: body({ turn: [-66, 16, 52], bend: [0, -12, -16], hips: 0, off: "open", feet: "wide" }, { R: cut(6, 118, 96, { drag: 1, r: [0.98, 0.98, 0.88] }), both: [0.1, 0.16, 0.16] }),
    reap: body({ turn: [-88, 20, 84], bend: [4, -26, -26], hips: 0.36, off: "fling", feet: "broadR" }, { R: cut(24, 160, 128, { k: 0.68, drag: 1, r: [0.95, 0.98, 0.84] }), both: [0.1, 0.16, 0.16], low: 0.04 }),
    rise: body({ turn: [-50, 14, 44], bend: [-46, 0, 26], off: "open" }, { R: cut(286, 124, 116, { k: 0.82, drag: 1, r: [0.92, 0.96, 0.95] }), both: [0.12, 0.16, 0.12] })
  },
  /* side on, the off arm behind for balance, and nothing in it that is not the point. What anybody else would cut with, this puts the point in with: over the guard, under it, round it */
  rapier: {
    carry: [{ armR: [0.95, 0, 0.16], foreR: [0.7], handR: [-1.45], armL: [-0.6, 0, -0.85], foreL: [1.7], spine: [0.02, -0.25], chest: [0.02, -0.75, 0], head: [0.02, 0.95] }, { armR: [-0.92, 0, 0.32], foreR: [0.5], handR: [-2.05] }], stance: { L: [-0.26, 0.04], R: [0.3, 0.02], low: 0.11, turn: 0.75, pace: 2.6 },
    thrust: vary(
      body({ turn: [-62, -30, -36], bend: [4, -12, -6], off: "fence", feet: "lunge" }, { R: POINT({ h: [[0.12, -0.42, -0.18], [-0.12, 0.02, -0.985], [-0.08, -0.04, -0.6]], way: [TIP(-0.04, 0.05), F0, TIP(-0.02, 0.03)] }) }),
      body({ turn: [-58, -34, -42], bend: [2, -6, -2], off: "fence", feet: "check" }, { R: POINT({ h: [[0.12, -0.3, -0.36], [-0.14, 0, -0.98], [-0.05, -0.1, -0.5]], way: [TIP(0.05, 0.08), F0, TIP(0, 0.04)], round: 0.2, edge: [0.2, -1, 0] }) }),
      body({ turn: [-70, -22, -30], bend: [6, -18, -10], off: "fence", feet: "lunge" }, { R: POINT({ h: [[0.3, -0.34, -0.12], [-0.16, 0.12, -0.98], [-0.1, 0.02, -0.62]], way: [TIP(-0.05, -0.07), TIP(0, -0.035), TIP(0, 0.02)], edge: [0.35, -1, 0] }) })),
    slashL: body({ turn: [-46, -28, -40], bend: [-12, -30, -16], off: "fence", feet: "lunge" }, { R: POINT({ h: [[-0.12, -0.42, -0.2], [-0.2, -0.2, -0.95], [-0.1, -0.22, -0.55]], way: [TIP(0.06, -0.02), TIP(0, -0.045), TIP(0, 0.03)], edge: [-0.3, -1, 0] }), low: 0.1 }),
    slashR: body({ turn: [-74, -20, -34], bend: [10, -4, 0], off: "fence", feet: "check" }, { R: POINT({ h: [[0.22, 0.32, -0.1], [-0.16, 0.3, -0.92], [-0.02, 0.1, -0.55]], way: [TIP(-0.1, -0.12), TIP(0, -0.05), TIP(0, 0.02)], round: -0.12, edge: [1, 0.1, 0] }) }),
    over: body({ turn: [-72, -16, -30], bend: [12, -14, -8], off: "fence", feet: "lunge" }, { R: POINT({ h: [[0.2, 0.52, -0.05], [-0.18, 0.34, -0.92], [-0.05, 0.1, -0.6]], way: [TIP(-0.08, -0.22), TIP(0, -0.1), TIP(0, 0)], edge: [1, 0.1, 0] }) }),
    rush: body({ turn: [-74, -12, -18], bend: [-6, -30, -24], hips: 0.3, off: "fence", feet: "lunge" }, { R: POINT({ h: [[0.16, -0.52, 0.12], [-0.16, 0.06, -0.99], [-0.14, 0.02, -0.9]], way: [TIP(-0.04, 0.03), F0, F0] }) }),
    rise: body({ turn: [-52, -26, -34], bend: [-34, -4, 6], off: "fence", feet: "check" }, { R: POINT({ h: [[0, -0.6, -0.1], [-0.16, 0.28, -0.93], [-0.1, 0.4, -0.7]], way: [TIP(0, 0.12), TIP(0, 0.2), TIP(0, 0.4)] }), low: 0.06 }),
    reap: body({ turn: [-80, -10, 10], bend: [4, -20, -16], hips: 0.32, off: "fence", feet: "lunge" }, { R: POINT({ h: [[0.3, -0.42, -0.05], [-0.12, 0, -0.985], [-0.5, -0.05, -0.7]], way: [TIP(-0.06, 0.03), F0, TIP(-0.9, 0)], edge: [-0.5, -1, 0] }) }),
    spin: body({ turn: [-60, -24, -30], bend: [0, -14, -8], hips: 0, off: "fence", feet: "wide" }, { R: POINT({ h: [[0.12, -0.42, -0.12], [-0.12, 0, -0.985], [-0.08, -0.04, -0.6]] }) }),
    sweep: body({ turn: [-56, -20, -26], bend: [-26, -34, -26], hips: 0, off: "fence", feet: "wide" }, { R: cut(4, 92, 70, { r: [0.8, 0.98, 0.85], pitch: 16 }) })
  },
  /* the edge laid out a long way off and the whole of you turned to bring it round: it starts late, and it is a long time stopping */
  greatsword: {
    slashR: vary(body({ turn: [-88, 14, 78], bend: [4, -14, -12], side: [-4, 4, 6], hips: 0.34, feet: "broadR" }, { R: cut(22, 152, 126, { k: 0.6, drag: 1, r: [0.84, 0.95, 0.84], off: [-0.4, -0.16, -0.05] }) }), body({ turn: [-84, 18, 82], bend: [-14, -10, 8], side: [6, 0, -4], hips: 0.34, feet: "broadR" }, { R: cut(-26, 146, 130, { k: 0.6, drag: 1, r: [0.86, 0.95, 0.86], off: [-0.4, -0.16, -0.05] }) })),
    slashL: vary(body({ turn: [82, -12, -80], bend: [6, -12, -12], side: [4, -3, -6], hips: 0.32, feet: "broadL" }, { R: cut(158, 146, 130, { k: 0.58, drag: 1, r: [0.74, 0.92, 0.9], off: [-0.24, -0.16, -0.05] }) }), body({ turn: [80, -10, -76], bend: [-12, -8, 6], hips: 0.32, feet: "broadL" }, { R: cut(186, 142, 126, { k: 0.58, drag: 1, r: [0.74, 0.92, 0.9], off: [-0.24, -0.16, -0.05] }) })),
    over: body({ turn: [-18, 4, 10], bend: [28, -24, -42], hips: 0.2, feet: "broadR" }, { R: cut(88, 172, 66, { k: 0.66, drag: 1, r: [0.8, 0.96, 0.92], off: [-0.4, 0, -0.04], pitch: 12 }), low: 0.06 }),
    spin: body({ turn: [-70, 14, 56], bend: [0, -12, -14], hips: 0, feet: "wide" }, { R: cut(6, 116, 96, { k: 0.55, drag: 1, r: [0.9, 0.96, 0.86], off: [-0.36, -0.18, -0.05] }) }),
    reap: body({ turn: [-100, 18, 96], bend: [2, -22, -22], hips: 0.38, feet: "broadR" }, { R: cut(10, 168, 142, { k: 0.56, drag: 1, r: [0.88, 0.96, 0.86], off: [-0.4, -0.18, -0.05] }), low: 0.05 }),
    rise: body({ turn: [-56, 10, 48], bend: [-46, 0, 26], hips: 0.26, feet: "broadR" }, { R: cut(284, 122, 124, { k: 0.72, drag: 1, r: [0.86, 0.95, 0.95], off: [-0.36, -0.1, -0.05] }) }),
    rush: body({ turn: [-78, 22, 16], bend: [-10, -30, -26], hips: 0.3, feet: "lunge" }, { R: POINT({ h: [[0.12, -0.6, 0.2], [-0.42, -0.02, -0.88], [-0.4, -0.05, -0.76]], way: [TIP(-0.08, 0.05), F0, TIP(0, 0.04)] }) })
  },
  /* slow up, gone, and then the ground stops it: it comes back off that a hand's breadth and is a dead weight again */
  hammer: {
    carry: [{ armR: [0.5, 0, -0.3], foreR: [0.6], handR: [-1.35, 0.1], spine: [-0.14], chest: [-0.1, -0.35, 0], head: [0.2, 0.3] }, { armR: [-0.1, 0, 0.6], foreR: [2.2], handR: [0.7, -0.25, -0.6], chest: [0, -0.1, 0] }], stance: { L: [0.22, 0.2], R: [-0.24, 0.2], low: 0.12, turn: -0.35, pace: 1.1 },
    slashR: body({ turn: [-98, 16, 88], bend: [-8, -18, 4], side: [-6, 4, -4], hips: 0.38, feet: "broadR" }, { R: cut(-16, 160, 126, { k: 0.56, drag: 1, r: [0.9, 0.96, 0.86], off: [-0.4, -0.2, -0.05] }), low: 0.04 }),
    slashL: vary(body({ turn: [88, -14, -88], bend: [10, -18, -24], hips: 0.34, feet: "broadL" }, { R: cut(148, 156, 122, { k: 0.58, drag: 1, r: [0.76, 0.94, 0.9], off: [-0.24, -0.18, -0.05] }), low: 0.04 }), body({ turn: [84, -10, -84], bend: [-10, -14, 2], hips: 0.34, feet: "broadL" }, { R: cut(192, 150, 124, { k: 0.58, drag: 1, r: [0.76, 0.94, 0.9], off: [-0.24, -0.18, -0.05] }), low: 0.04 })),
    over: vary(body({ turn: [-10, 2, 4], bend: [40, -42, -50], hips: 0.2, feet: "broadR" }, { R: cut(90, 192, 30, { stop: 16, k: 0.62, drag: 1, r: [0.84, 0.96, 0.95], off: [-0.4, 0.02, -0.04], pitch: 34 }), low: 0.12 }), body({ turn: [-52, 6, 20], bend: [38, -44, -54], side: [-10, 2, 6], hips: 0.28, feet: "broadR" }, { R: cut(76, 200, 32, { stop: 16, k: 0.62, drag: 1, r: [0.86, 0.96, 0.95], off: [-0.4, 0.02, -0.04], pitch: 36 }), low: 0.15 })),
    reap: body({ turn: [-108, 18, 104], bend: [-10, -26, -8], hips: 0.4, feet: "broadR" }, { R: cut(2, 176, 146, { k: 0.54, drag: 1, r: [0.92, 0.97, 0.88], off: [-0.4, -0.2, -0.05] }), low: 0.08 }),
    rise: body({ turn: [-54, 10, 46], bend: [-50, -4, 28], hips: 0.26, feet: "broadR" }, { R: cut(284, 118, 122, { k: 0.72, drag: 1, r: [0.9, 0.96, 0.95], off: [-0.36, -0.1, -0.05] }), low: 0.05 }),
    spin: body({ turn: [-74, 14, 60], bend: [0, -14, -16], hips: 0, feet: "wide" }, { R: cut(4, 116, 100, { k: 0.55, drag: 1, r: [0.94, 0.97, 0.88], off: [-0.36, -0.2, -0.05] }) })
  },
  /* the back hand drives it and the front one is only what it runs through */
  spear: {
    thrust: vary(body({ turn: [-74, 6, -10], bend: [2, -16, -10], hips: 0.3, feet: "pass" }, { R: POINT({ h: [[0.05, -0.62, 0.5], [-0.36, -0.42, -0.82], [-0.28, -0.52, -0.3]], way: [TIP(-0.08, 0.06), TIP(0, 0.03), TIP(-0.03, 0.05)] }), both: [-0.66, -0.2, -0.42] }), body({ turn: [-78, 2, -14], bend: [6, -12, -8], hips: 0.3, feet: "pass" }, { R: POINT({ h: [[0.3, 0.42, 0.15], [-0.34, 0.06, -0.86], [-0.24, -0.3, -0.35]], way: [TIP(-0.08, -0.07), TIP(0, -0.05), TIP(-0.03, 0.03)] }), both: [-0.6, -0.18, -0.42] })),
    slashR: body({ turn: [-70, 10, 62], bend: [2, -12, -12], hips: 0.3, feet: "broadR" }, { R: cut(14, 118, 96, { k: 0.5, r: [0.72, 0.8, 0.7], off: [-0.3, -0.36, 0] }), both: [-0.3, -0.34, -0.3] }),
    slashL: body({ turn: [62, -10, -62], bend: [2, -10, -10], hips: 0.3, feet: "left" }, { R: cut(170, 112, 100, { k: 0.5, r: [0.62, 0.78, 0.76], off: [-0.16, -0.36, 0] }), both: [-0.3, -0.34, -0.3] }),
    over: body({ turn: [-20, 4, 8], bend: [22, -22, -34], feet: "right" }, { R: cut(88, 130, 52, { k: 0.6, r: [0.7, 0.85, 0.8], off: [-0.3, -0.1, 0] }), both: [-0.3, -0.36, -0.32] }),
    spin: body({ turn: [-56, 10, 44], bend: [0, -10, -12], hips: 0, feet: "wide" }, { R: cut(4, 104, 84, { k: 0.5, r: [0.8, 0.88, 0.78], off: [-0.26, -0.34, 0] }), both: [-0.28, -0.3, -0.28] }),
    reap: body({ turn: [-84, 12, 76], bend: [0, -20, -18], hips: 0.36, feet: "broadR" }, { R: cut(10, 136, 118, { k: 0.5, r: [0.8, 0.88, 0.78], off: [-0.3, -0.34, 0] }), both: [-0.28, -0.26, -0.28] }),
    rush: body({ turn: [-86, 16, 8], bend: [-12, -32, -26], hips: 0.34, feet: "pass" }, { R: POINT({ h: [[0.12, -0.72, 0.45], [-0.36, -0.42, -0.82], [-0.34, -0.46, -0.66]], way: [TIP(-0.08, 0.04), F0, TIP(0, 0.03)] }), both: [-0.72, -0.14, -0.24] })
  },
  /* both hands far apart, and it is always coming round again */
  glaive: {
    carry: [{ armR: [0.17, 0, -0.2], foreR: [1.05], handR: [-1.0, 0.4], spine: [-0.04], chest: [0, -0.5, 0], head: [0.03, 0.5] }, { armR: [-0.17, 0, 0.33], foreR: [1.44], handR: [-0.8, 0.06], chest: [0, -0.4, 0], head: [0, 0.35] }], stance: { L: [0.26, 0.12], R: [-0.24, 0.14], low: 0.07, turn: -0.5, pace: 2 },
    slashR: vary(body({ turn: [-84, 10, 80], bend: [6, -12, -12], side: [-6, 3, 8], hips: 0.32, feet: "broadR" }, { R: cut(28, 156, 140, { k: 0.48, r: [0.78, 0.86, 0.76], off: [-0.3, -0.24, 0] }), both: [-0.3, -0.34, -0.3] }), body({ turn: [-80, 14, 84], bend: [-14, -8, 10], side: [6, 0, -6], hips: 0.32, feet: "broadR" }, { R: cut(-30, 150, 144, { k: 0.5, r: [0.78, 0.86, 0.8], off: [-0.3, -0.24, 0] }), both: [-0.3, -0.34, -0.3] })),
    slashL: body({ turn: [80, -10, -82], bend: [-12, -8, 6], hips: 0.32, feet: "broadL" }, { R: cut(200, 146, 142, { k: 0.48, r: [0.66, 0.82, 0.82], off: [-0.16, -0.26, 0] }), both: [-0.3, -0.34, -0.3] }),
    spin: vary(body({ turn: [-62, 12, 56], bend: [0, -10, -12], hips: 0, feet: "wide" }, { R: cut(8, 118, 104, { k: 0.48, r: [0.86, 0.9, 0.8], off: [-0.26, -0.3, 0] }), both: [-0.28, -0.3, -0.28] }), body({ turn: [-60, 8, 50], bend: [16, -20, -30], hips: 0, feet: "wide" }, { R: cut(52, 150, 88, { k: 0.52, r: [0.84, 0.9, 0.8], off: [-0.28, -0.16, 0] }), both: [-0.28, -0.32, -0.28] })),
    reap: body({ turn: [-92, 12, 90], bend: [14, -24, -26], hips: 0.36, feet: "broadR" }, { R: cut(38, 172, 136, { k: 0.5, r: [0.82, 0.9, 0.78], off: [-0.3, -0.18, 0] }), both: [-0.28, -0.3, -0.28], low: 0.05 }),
    over: body({ turn: [-20, 4, 12], bend: [26, -24, -38], feet: "broadR" }, { R: cut(86, 160, 60, { k: 0.56, r: [0.74, 0.88, 0.82], off: [-0.3, -0.06, 0] }), both: [-0.3, -0.36, -0.32] }),
    thrust: body({ turn: [-74, 6, -10], bend: [2, -16, -10], hips: 0.3, feet: "pass" }, { R: POINT({ h: [[0.05, -0.62, 0.5], [-0.36, -0.42, -0.82], [-0.28, -0.52, -0.3]], way: [TIP(-0.08, 0.06), TIP(0, 0.03), TIP(-0.03, 0.05)] }), both: [-0.66, -0.2, -0.42] })
  },
  /* no reach to speak of, so it is all wrist and shoulder: in, across, and out of the way again before the other one */
  daggers: {
    slashR: vary(body({ turn: [-40, 18, 38], bend: [2, -14, -14] }, { R: cut(24, 104, 88, { k: 0.7, r: [0.62, 0.92, 0.7] }), L: line({ h: [[0.1, -0.3, -0.42], [0.05, -0.42, -0.1], [0.1, -0.45, 0]], way: [TIP(-0.2, 0.25), TIP(-0.15, 0.2), TIP(-0.1, 0.2)] }) }), body({ turn: [-46, 24, 30], bend: [2, -18, -14], feet: "lunge" }, { R: POINT({ h: [[0.24, -0.45, 0.02], [-0.26, 0.02, -0.97], [-0.1, -0.12, -0.5]], way: [TIP(-0.1, 0.05), F0, TIP(-0.05, 0.08)] }), L: line({ h: [[0.05, -0.25, -0.5], [0.1, -0.4, 0], [0.1, -0.4, 0]], way: [TIP(-0.2, 0.25), TIP(-0.1, 0.15), TIP(-0.1, 0.2)] }) })),
    slashL: vary(body({ turn: [42, -18, -40], bend: [2, -14, -14], feet: "left" }, { L: cut(24, 104, 88, { k: 0.7, r: [0.62, 0.92, 0.7] }), R: line({ h: [[0.1, -0.3, -0.42], [0.05, -0.42, -0.1], [0.1, -0.45, 0]], way: [TIP(-0.2, 0.25), TIP(-0.15, 0.2), TIP(-0.1, 0.2)] }) }), body({ turn: [46, -24, -30], bend: [2, -18, -14], feet: "left" }, { L: POINT({ h: [[0.24, -0.5, 0.02], [-0.26, -0.12, -0.96], [-0.1, -0.2, -0.5]], way: [TIP(-0.1, 0.08), TIP(0, 0.05), TIP(-0.05, 0.08)] }), R: line({ h: [[0.05, -0.25, -0.5], [0.1, -0.4, 0], [0.1, -0.4, 0]], way: [TIP(-0.2, 0.25), TIP(-0.1, 0.15), TIP(-0.1, 0.2)] }) })),
    thrust: body({ turn: [-8, 0, 0], bend: [12, -26, -18], feet: "lunge" }, { R: POINT({ h: [[0.25, -0.5, 0.2], [-0.2, 0.02, -0.96], [0.15, -0.1, -0.7]], way: [TIP(-0.1, 0.05), F0, TIP(0.3, 0.05)] }), L: POINT({ h: [[0.25, -0.5, 0.2], [-0.2, -0.12, -0.95], [0.15, -0.15, -0.7]], way: [TIP(-0.1, 0.05), F0, TIP(0.3, 0.05)] }) }),
    spin: vary(body({ turn: [-34, 10, 32], bend: [0, -10, -12], hips: 0, feet: "wide" }, { R: cut(10, 92, 70, { r: [0.9, 0.97, 0.75] }), L: cut(170, 60, 96, { r: [0.7, 0.8, 0.95] }) }), body({ turn: [-30, 10, 30], bend: [8, -20, -24], hips: 0, feet: "wide" }, { R: cut(48, 120, 70, { r: [0.85, 0.97, 0.8] }), L: cut(62, 110, 66, { r: [0.85, 0.94, 0.85] }) })),
    over: body({ turn: [-6, 0, 2], bend: [22, -26, -36] }, { R: cut(66, 140, 70, { k: 0.76, r: [0.8, 0.95, 0.8], off: [-0.2, 0, 0] }), L: cut(66, 140, 70, { k: 0.76, r: [0.8, 0.95, 0.8], off: [-0.2, 0, 0] }) })
  },
  /* the blades point back at you: it goes out round the far side of them, and everything is a pull */
  sickles: {
    carry: [{ armR: [0.75, 0, 0.75], foreR: [1.5], handR: [-1.0], armL: [0.75, 0, -0.75], foreL: [1.5], handL: [-1.0], spine: [-0.14], chest: [-0.1, 0.12, 0], head: [0.2, -0.1] }, { armR: [-0.1, 0, 0.42], foreR: [1.3], handR: [-0.8], armL: [-0.1, 0, -0.42], foreL: [1.3], handL: [-0.8] }], stance: { L: [0.1, 0.2], R: [-0.12, 0.2], low: 0.16, turn: 0.12, pace: 2.9 },
    slashR: vary(body({ turn: [-52, 14, 48], bend: [-4, -18, 6], feet: "right" }, { R: cut(18, 128, 118, { k: 0.72, r: [0.9, 0.98, 0.42] }), L: line({ h: [[0.4, -0.1, -0.3], [0.42, -0.25, -0.2], [0.4, -0.3, -0.1]], way: [TIP(-0.5, 0.5), TIP(-0.5, 0.5), TIP(-0.5, 0.5)] }) }), body({ turn: [-46, 16, 40], bend: [14, -24, -4], feet: "right" }, { R: cut(62, 142, 82, { k: 0.78, r: [0.86, 0.98, 0.4] }), L: line({ h: [[0.4, -0.1, -0.3], [0.42, -0.25, -0.2], [0.4, -0.3, -0.1]], way: [TIP(-0.5, 0.5), TIP(-0.5, 0.5), TIP(-0.5, 0.5)] }) })),
    slashL: body({ turn: [54, -14, -48], bend: [-4, -18, 6], feet: "left" }, { L: cut(18, 128, 118, { k: 0.72, r: [0.9, 0.98, 0.42] }), R: line({ h: [[0.4, -0.1, -0.3], [0.42, -0.25, -0.2], [0.4, -0.3, -0.1]], way: [TIP(-0.5, 0.5), TIP(-0.5, 0.5), TIP(-0.5, 0.5)] }) }),
    spin: vary(body({ turn: [-30, 8, 28], bend: [0, -12, -10], hips: 0, feet: "wide" }, { R: cut(8, 96, 80, { r: [0.96, 0.98, 0.7] }), L: cut(172, 70, 100, { r: [0.8, 0.9, 0.97] }) }), body({ turn: [-26, 6, 24], bend: [-24, -20, -10], hips: 0, feet: "wide" }, { R: cut(-20, 100, 84, { r: [0.96, 0.98, 0.7], pitch: 22 }), L: cut(200, 70, 100, { r: [0.8, 0.9, 0.97], pitch: 22 }), low: 0.1 }), body({ turn: [-30, 6, 26], bend: [14, -24, -16], hips: 0, feet: "wide" }, { R: cut(56, 130, 84, { k: 0.76, r: [0.9, 0.98, 0.5] }), L: cut(56, 130, 84, { k: 0.76, r: [0.9, 0.98, 0.5] }) }))
  },
  /* carried upright, as in a procession, until it is not */
  sceptre: {
    carry: [{ armR: [0.55, 0, 0.12], foreR: [1.55], handR: [-0.55], armL: [0.05, 0, -0.3], foreL: [1.3], chest: [0.03, -0.1, 0], head: [0, 0.1] }, { armR: [-0.1, 0, 0.6], foreR: [2.2], handR: [0.7, -0.25, -0.6] }], stance: { L: [0.1, 0.08], R: [-0.1, 0.09], low: 0.02, turn: -0.12, pace: 1.1 },
    slashR: body({ turn: [-58, 16, 52], bend: [12, -14, -20], off: "fling" }, { R: cut(46, 138, 84, { k: 0.68, drag: 1 }) }),
    slashL: body({ turn: [54, -10, -52], bend: [0, -8, -4], off: "open", feet: "left" }, { R: cut(176, 124, 100, { drag: 1, r: [0.7, 0.94, 0.88], off: [-0.12, -0.12, 0] }) }),
    thrust: body({ turn: [-56, 26, 18], bend: [2, -12, -8], off: "open", feet: "lunge" }, { R: POINT({ way: [TIP(-0.1, 0.5), TIP(0, 0.06), TIP(0, 0.2)] }) }),
    over: body({ turn: [-14, 4, 8], bend: [22, -24, -38], off: "fling" }, { R: cut(88, 152, 56, { k: 0.72, drag: 1, r: [0.86, 0.97, 0.9], off: [-0.26, 0.02, 0], pitch: 12 }), both: [0.12, 0.12, 0.12] }),
    cast: vary(body({ turn: [-26, 10, 6], bend: [12, -8, -3], off: "open", feet: "right" }, { R: line({ h: [[0, 0.45, -0.1], [-0.2, 0.22, -0.92], [-0.12, 0.05, -0.7]], way: [[-0.1, 1, 0.25], TIP(0, 0.28), TIP(0, 0.6)] }) }), body({ turn: [30, -12, -16], bend: [6, -6, -2], off: "tuck", feet: "left" }, { R: line({ h: [[-0.6, 0.1, -0.35], [-0.02, 0.2, -0.95], [0.12, 0.05, -0.75]], way: [[-0.6, 1, -0.1], TIP(0, 0.3), TIP(0.1, 0.6)] }) }))
  },
  /* a pole with something burning at one end: that end is what is shown to them, and the other is for when they are too close */
  staff: {
    cast: vary(body({ turn: [-46, 24, 16], bend: [8, -12, -6], off: "aim" }, { R: line({ h: [[0.25, -0.5, 0.05], [-0.22, 0.02, -0.94], [-0.14, -0.1, -0.66]], way: [[0.05, 1, 0.2], TIP(0, 0.12), TIP(0, 0.45)] }), one: 1 }), body({ turn: [40, -14, -22], bend: [6, -8, -4], off: "open", feet: "left" }, { R: cut(200, 100, 46, { k: 0.8, r: [0.7, 0.95, 0.85], off: [-0.1, 0, 0], pitch: -8 }), one: 1 })),
    slashR: body({ turn: [-66, 14, 58], bend: [2, -12, -12], hips: 0.28 }, { R: cut(24, 132, 104, { k: 0.52, r: [0.76, 0.86, 0.76], off: [-0.3, -0.24, 0] }), both: [-0.28, -0.3, -0.28] }),
    slashL: body({ turn: [60, -10, -58], bend: [2, -10, -10], hips: 0.28, feet: "left" }, { R: cut(168, 124, 104, { k: 0.5, r: [0.64, 0.82, 0.8], off: [-0.16, -0.26, 0] }), both: [-0.28, -0.3, -0.28] }),
    over: body({ turn: [-14, 4, 8], bend: [24, -24, -38] }, { R: cut(88, 158, 56, { k: 0.6, r: [0.76, 0.92, 0.88], off: [-0.3, -0.02, 0], pitch: 12 }), both: [0.28, 0.28, 0.28], low: 0.05 }),
    thrust: body({ turn: [-60, 10, 0], bend: [2, -14, -8], feet: "pass" }, { R: POINT({ h: [[0.05, -0.5, 0.4], [-0.34, -0.3, -0.84], [-0.26, -0.4, -0.4]] }), both: [-0.5, -0.2, -0.34] })
  },
  /* the elbow in, the wrist loose, and the other hand well out of the way */
  wand: {
    carry: [{ armR: [0.7, 0, 0.12], foreR: [1.15], handR: [-1.0, 0.1], armL: [-0.35, 0, -0.35], foreL: [1.35], chest: [0.02, -0.55, 0], spine: [0.02, -0.15], head: [0.02, 0.65] }, { armR: [0.2, 0, 0.35], foreR: [1.4], handR: [-0.9] }], stance: { L: [-0.18, 0.05], R: [0.2, 0.04], low: 0.05, turn: 0.45, pace: 2.2 },
    cast: vary(body({ turn: [-52, -18, -26], bend: [6, -8, -3], off: "tail", feet: "check" }, { R: line({ h: [[0.16, -0.36, -0.34], [-0.14, 0.04, -0.97], [-0.08, 0.02, -0.68]], way: [[0.05, 1, 0.35], TIP(0, 0.02), TIP(0, 0.3)] }) }), body({ turn: [-36, -28, -34], bend: [-8, 0, 6], off: "tail", feet: "check" }, { R: line({ h: [[-0.1, -0.5, -0.35], [-0.12, 0.14, -0.95], [-0.06, 0.3, -0.7]], way: [TIP(0, -0.9), TIP(0, 0.04), TIP(0, 0.7)] }) }), body({ turn: [-60, -12, -20], bend: [10, -14, -8], off: "tail", feet: "lunge" }, { R: line({ h: [[0.2, -0.42, -0.18], [-0.16, 0.06, -0.98], [-0.12, 0, -0.75]], way: [[-0.5, 0.9, -0.1], F0, TIP(0, 0.15)], round: 0.35 }) })),
    flick: vary(body({ turn: [6, -30, -48], bend: [2, -4, 0], off: "tail", feet: "check" }, { R: cut(180, 88, 58, { k: 0.6, r: [0.62, 0.92, 0.82], off: [-0.08, -0.06, 0], pitch: 0 }) }), body({ turn: [-56, -14, 4], bend: [3, -5, -2], off: "tail", feet: "check" }, { R: cut(0, 84, 62, { k: 0.6, r: [0.66, 0.92, 0.72], off: [-0.14, -0.06, 0], pitch: 0 }) }), body({ turn: [-44, -22, -30], bend: [8, -8, -8], off: "tail", feet: "check" }, { R: cut(90, 96, 44, { k: 0.6, r: [0.66, 0.94, 0.8], off: [-0.12, 0, 0], pitch: 0 }) }))
  },
  /* nothing in them: straight from the shoulder, round the side, under and over, and the other one stays up by the chin. What a weapon has along it a fist has across it, so its way is where the thumb is */
  fists: {
    slashR: body({ turn: [-44, 44, 22], bend: [2, -12, -6], feet: "right" }, { R: KNOCK([0.22, -0.3, -0.3], [-0.34, 0.12, -0.94], [-0.1, -0.08, -0.5], [-1, 0.15, 0]), L: CHIN }),
    slashL: vary(body({ turn: [20, -34, -14], bend: [0, -8, -3], feet: "check" }, { L: KNOCK([0.15, -0.16, -0.42], [-0.26, 0.12, -0.96], [-0.05, -0.02, -0.5], [-1, 0.15, 0]), R: CHIN }), body({ turn: [54, -34, -58], bend: [-4, -10, -8], side: [6, -3, -6], feet: "left" }, { L: KNOCK([0.72, -0.12, -0.12], [-0.3, 0.1, -0.74], [-0.72, 0.08, -0.36], [0, 1, 0]), R: CHIN })),
    thrust: body({ turn: [-54, 48, 26], bend: [-12, -26, -14], feet: "lunge" }, { R: KNOCK([0.2, -0.5, 0.05], [-0.32, -0.26, -0.9], [-0.1, -0.25, -0.5], [0, 1, 0]), L: CHIN, low: 0.1 }),
    rise: body({ turn: [-46, 30, 48], bend: [-34, 0, 14], side: [-8, 2, 8], feet: "right" }, { R: KNOCK([0.18, -0.82, 0], [-0.3, 0.05, -0.74], [-0.34, 0.68, -0.42], [0.6, 0.3, 0.3], [0, 1, -0.4]), L: CHIN }),
    over: body({ turn: [-56, 36, 56], bend: [18, -26, -34], side: [-8, 2, 8], feet: "right" }, { R: KNOCK([0.42, 0.56, 0.12], [-0.3, 0.16, -0.9], [-0.42, -0.5, -0.5], [-0.8, 0.5, 0]), L: CHIN, low: 0.05 })
  },
  /* one high, one low, and never both in the same place. The left is as good as a hand */
  pair: {
    carry: [{ armR: [0.55, 0, 0.45], foreR: [0.95], handR: [-1.0, -0.15], armL: [1.1, 0, -0.35], foreL: [1.0], handL: [-1.35, 0.2], spine: [-0.08], chest: [-0.04, -0.3, 0], head: [0.08, 0.3] }, { armR: [-0.92, 0, 0.45], foreR: [0.42], handR: [-2.0], armL: [-0.92, 0, -0.45], foreL: [0.42], handL: [-2.0] }], stance: { L: [0.24, 0.14], R: [-0.22, 0.16], low: 0.1, turn: -0.3, pace: 2.3 },
    slashR: vary(body({ turn: [-56, 18, 54], bend: [4, -12, -14], feet: "right" }, { R: cut(34, 134, 102), L: line({ h: [[0.1, -0.2, -0.55], [0.4, -0.3, -0.35], [0.7, -0.3, 0]], way: [TIP(-0.4, 0.6), TIP(0.1, 0.4), TIP(0.6, 0.2)] }) }), body({ turn: [-54, 16, 56], bend: [-14, -8, 6], feet: "right" }, { R: cut(-28, 124, 108), L: line({ h: [[0.1, 0, -0.55], [0.4, -0.2, -0.35], [0.7, -0.2, 0]], way: [TIP(-0.5, 0.8), TIP(0.1, 0.5), TIP(0.6, 0.3)] }) })),
    slashL: vary(body({ turn: [56, -18, -54], bend: [4, -12, -14], feet: "left" }, { L: cut(34, 134, 102), R: line({ h: [[0.1, -0.2, -0.55], [0.4, -0.3, -0.35], [0.7, -0.3, 0]], way: [TIP(-0.4, 0.6), TIP(0.1, 0.4), TIP(0.6, 0.2)] }) }), body({ turn: [54, -16, -56], bend: [-14, -8, 6], feet: "left" }, { L: cut(-28, 124, 108), R: line({ h: [[0.1, 0, -0.55], [0.4, -0.2, -0.35], [0.7, -0.2, 0]], way: [TIP(-0.5, 0.8), TIP(0.1, 0.5), TIP(0.6, 0.3)] }) })),
    spin: body({ turn: [-40, 10, 40], bend: [0, -8, -10], hips: 0, feet: "wide" }, { R: cut(8, 100, 76, { r: [0.96, 0.98, 0.8] }), L: cut(172, 70, 100, { r: [0.8, 0.9, 0.97] }) }),
    thrust: body({ turn: [-6, 0, 0], bend: [12, -26, -18], feet: "lunge" }, { R: POINT({ h: [[0.25, -0.52, 0.22], [-0.18, 0.04, -0.96], [0.1, -0.05, -0.75]], way: [TIP(-0.08, 0.05), F0, TIP(0.25, 0.05)] }), L: POINT({ h: [[0.25, -0.52, 0.22], [-0.18, -0.14, -0.95], [0.1, -0.15, -0.75]], way: [TIP(-0.08, 0.05), F0, TIP(0.25, 0.05)] }) }),
    over: body({ turn: [-6, 0, 2], bend: [24, -24, -38], feet: "right" }, { R: cut(76, 148, 66, { k: 0.74, off: [-0.16, 0, 0], r: [0.84, 0.96, 0.86] }), L: cut(76, 148, 66, { k: 0.74, off: [-0.16, 0, 0], r: [0.84, 0.96, 0.86] }), low: 0.04 })
  }
};
/* What a weapon has no word of its own for, it says as whatever is nearest it does: the ones made of nothing but weight as each other, and all that is left as a sword. A sweep along the ground is everybody's */
const LOW = (o) => body({ turn: [-54, 12, 46], bend: [-34, -36, -32], hips: 0, off: "open", feet: "wide" }, { R: cut(2, 108, 86, Object.assign({ r: [0.95, 0.98, 0.88], pitch: 24 }, o)) }), DOWN = (o, both) => body({ turn: [-8, 2, 2], bend: [30, -38, -46], off: "fling" }, Object.assign({ R: cut(90, 160, 34, Object.assign({ k: 0.72, r: [0.86, 0.96, 0.92], off: [-0.26, 0.04, 0], pitch: 38 }, o)) }, both && { both }));
{ const S = STYLES, lend = (to, by, ks) => { for (const k of ks) if (!S[to][k]) S[to][k] = S[by][k]; }, long = { k: 0.55, drag: 1, off: [-0.36, -0.2, -0.05] }, pole = { k: 0.5, r: [0.86, 0.9, 0.8], off: [-0.28, -0.3, 0] };
  for (const k of ["axe", "sceptre", "sword"]) { S[k].sweep = LOW(k === "sword" ? null : { drag: 1 }); S[k].plunge = DOWN(null, [0.13, 0.13, 0.13]); } for (const k of ["greatsword", "hammer"]) { S[k].sweep = LOW(long); S[k].plunge = DOWN({ stop: 14, k: 0.66, off: [-0.4, 0.02, -0.04] }); } for (const k of ["spear", "glaive", "staff"]) { S[k].sweep = Object.assign(LOW(pole), { both: [-0.28, -0.3, -0.28] }); S[k].plunge = body({ turn: [-20, 4, 4], bend: [26, -34, -40] }, { R: line({ h: [[-0.3, 0.45, -0.4], [-0.3, -0.2, -0.72], [-0.3, -0.36, -0.6]], way: [TIP(0, -0.5), TIP(0, -0.55), TIP(0, -0.6)], edge: [0, -1, 0.5] }), both: [-0.34, -0.3, -0.3] }); }
  S.rapier.plunge = body({ turn: [-40, -10, -10], bend: [16, -34, -38], off: "fence" }, { R: POINT({ h: [[-0.25, 0.5, -0.4], [-0.2, -0.24, -0.88], [-0.2, -0.3, -0.8]], way: [TIP(-0.1, -0.5), TIP(0, -0.62), TIP(0, -0.66)] }) });
  for (const k of ["daggers", "sickles", "pair"]) { const two = (p) => ({ R: p, L: p }); S[k].plunge = body({ turn: [-4, 0, 0], bend: [28, -38, -46] }, two(cut(84, 152, 36, { k: 0.76, r: [0.84, 0.96, 0.9], off: [-0.16, 0.04, 0], pitch: 38 }))); S[k].rise = body({ turn: [-10, 0, 6], bend: [-40, 0, 24], off: null }, two(cut(276, 112, 108, { k: 0.82, r: [0.85, 0.95, 0.95], off: [-0.14, -0.1, 0] }))); S[k].sweep = body({ turn: [-34, 8, 30], bend: [-32, -34, -30], hips: 0, feet: "wide" }, { R: cut(4, 96, 74, { r: [0.95, 0.98, 0.8], pitch: 24 }), L: cut(176, 66, 96, { r: [0.8, 0.9, 0.96], pitch: 24 }) }); S[k].reap = body({ turn: [-72, 18, 70], bend: [-2, -20, -18], hips: 0.34, feet: "broadR" }, { R: cut(14, 142, 116, { k: 0.66, r: [0.92, 0.98, 0.84] }), L: cut(166, 40, 112, { k: 0.6, r: [0.6, 0.8, 0.95] }) }); S[k].rush = body({ turn: [-40, 26, 20], bend: [-10, -34, -28], hips: 0.3, feet: "lunge" }, { R: POINT(), L: line({ h: [[0.1, -0.2, -0.5], [0.35, -0.35, 0.3], [0.35, -0.35, 0.35]], way: [TIP(-0.2, 0.2), TIP(0.3, -0.4), TIP(0.3, -0.4)] }) }); }
  lend("sickles", "pair", ["thrust", "over"]); lend("hammer", "greatsword", ["rush"]); lend("glaive", "spear", ["rush"]); lend("staff", "spear", ["rush", "spin", "reap"]); S.hammer.thrust = S.greatsword.thrust = S.greatsword.rush; for (const k of ["spear", "glaive", "staff"]) S[k].rise = body({ turn: [-48, 8, 42], bend: [-40, 0, 22], hips: 0.26, feet: "broadR" }, { R: cut(284, 112, 112, { k: 0.56, r: [0.74, 0.86, 0.9], off: [-0.28, -0.2, 0] }), both: [-0.28, -0.32, -0.28] });
  for (const k of ["axe", "sceptre"]) lend(k, "sword", ["thrust", "rush", "spin", "reap", "rise", "over"]); lend("wand", "sword", ["slashR", "slashL", "thrust", "over", "spin", "reap", "rise", "rush", "sweep", "plunge"]);
}

/** The movements of the specials, by the name combos.js gives them. */
export const SPECIAL = {
  cross: body({ turn: [-6, 0, 0], bend: [18, -22, -28] }, { R: cut(158, 118, 104, { k: 0.8, r: [0.72, 0.95, 0.94], off: [0, -0.06, 0] }), L: cut(158, 118, 104, { k: 0.8, r: [0.72, 0.93, 0.94], off: [0, -0.14, 0] }) }),
  pommel: body({ turn: [-50, 32, 20], bend: [4, -16, -10], off: "aim" }, { R: line({ h: [[0.3, -0.2, -0.28], [-0.28, 0.12, -0.86], [-0.18, 0, -0.62]], way: [[0.1, 1, 0.3], [0.12, 0.62, 1], [0.12, 0.9, 0.7]], edge: [0, 0, -1] }) }),
  hookin: body({ turn: [-18, 24, -56], bend: [4, -24, 14], off: "open" }, { R: line({ h: [[0.1, 0.35, -0.3], [-0.3, 0.05, -0.98], [0.2, -0.45, 0.3]], way: [[-0.3, 1, 0.1], TIP(-0.25, 0.1), TIP(-0.35, 0.25)], edge: [-0.5, -0.8, 0.3] }) }),
  gather: body({ turn: [0, 0, 0], bend: [-2, -24, 16] }, { R: line({ h: [[0.75, 0.15, -0.4], [0.15, 0.02, -0.98], [0.05, -0.35, 0.2]], way: [TIP(0.8, 0.2), TIP(-0.15, 0.05), TIP(-0.7, 0.25)], edge: [-1, -0.2, 0.3] }), L: line({ h: [[0.75, 0.15, -0.4], [0.15, -0.1, -0.98], [0.05, -0.4, 0.2]], way: [TIP(0.8, 0.2), TIP(-0.15, 0.05), TIP(-0.7, 0.25)], edge: [-1, -0.2, 0.3] }) }),
  whirl: body({ turn: [-70, 10, 64], bend: [-2, -10, -10], hips: 0, feet: "wide" }, { R: cut(4, 108, 100, { k: 0.5, drag: 1, r: [0.94, 0.97, 0.88], off: [-0.34, -0.2, -0.05] }) }),
  quake: body({ turn: [-4, 0, 0], bend: [54, -62, -66], feet: "squat" }, { R: cut(90, 205, 10, { stop: 16, k: 0.6, drag: 1, r: [0.86, 0.97, 0.96], off: [-0.4, 0, -0.04], pitch: 48 }), low: 0.2 }),
  moulinet: body({ turn: [-52, 6, 48], bend: [8, -8, -10], hips: 0, feet: "wide" }, { R: cut(14, 116, 106, { k: 0.48, r: [0.86, 0.92, 0.84], off: [-0.26, -0.1, 0] }), both: [-0.28, -0.3, -0.28] }),
  toll: body({ turn: [-12, 0, 0], bend: [24, -24, -18], feet: "squat", keys: [{ armL: [1.4, 0, -0.9], foreL: [0.5] }, { armL: [0.6, 0, -1.2], foreL: [0.4] }, { armL: [0.8, 0, -1.4], foreL: [0.3] }] }, { R: line({ h: [[-0.05, 0.85, -0.3], [-0.12, -0.22, -0.7], [-0.12, -0.16, -0.66]], way: [[0, 1, -0.05], [0, 1, 0.02], [0, 1, -0.05]], edge: [0, 0, -1] }), low: 0.1 }),
  clear: body({ turn: [-72, 10, 66], bend: [-4, -14, -10], hips: 0.32, feet: "wide" }, { R: cut(4, 126, 118, { k: 0.5, r: [0.82, 0.88, 0.8], off: [-0.3, -0.3, 0] }), both: [-0.3, -0.34, -0.3], low: 0.05 }),
  bash: [{ armL: [0.4, 0, -1.2], foreL: [1.6], handL: [-0.3], armR: [0.4, 0, 0.5], foreR: [1.5], chest: [0.05, 0.8, 0], head: [0, -0.8], feet: FEET3.left[0] }, { armL: [1.55, 0, 0.1], foreL: [0.3], handL: [0.1], armR: [0.1, 0, 0.6], foreR: [1.3], chest: [-0.22, -0.5, 0], spine: [-0.18, -0.2], head: [0.25, 0.5], feet: FEET3.left[1] }, { armL: [1.3, 0, 0.5], foreL: [0.6], armR: [0, 0, 0.6], foreR: [1.2], chest: [-0.12, -0.7, 0], head: [0.15, 0.7], feet: FEET3.left[1] }],
  shove: [{ armR: [0.7, 0, 0.3], foreR: [2.0], handR: [0.6], armL: [0.7, 0, -0.3], foreL: [2.0], handL: [0.6], chest: [0.2], spine: [0.1], feet: FEET3.right[0] }, { armR: [1.5, 0, 0.05], foreR: [0.1], handR: [0.9], armL: [1.5, 0, -0.05], foreL: [0.1], handL: [0.9], chest: [-0.35], spine: [-0.3], head: [0.5], feet: FEET3.right[2] }, { armR: [1.35, 0, 0.1], foreR: [0.35], handR: [0.6], armL: [1.35, 0, -0.1], foreL: [0.35], handL: [0.6], chest: [-0.25], spine: [-0.2], head: [0.35], feet: FEET3.right[2] }],
  flick: STYLES.wand.flick
};
