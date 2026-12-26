/* anatomy.js — what a body is made of: which bone is which, how far each joint goes, what each part weighs.
 *
 * For any skeleton at rest with its bones unturned: one table of joints serves a person, a wolf, a crane and a dragon. Each bone is given a role: by whoever registers
 * the rig (know), by the table of rigs below, or, for one nobody has described, by looking at it (guess): what hangs to the ground is a leg, what goes out and
 * does not is an arm or a wing, what goes on in front is a neck, and what is behind is a tail. A role is a line in ROLE: how far it goes each way, its share of the weight, how round it is, and how loosely it hangs.
 *
 * Three things ask: fit() holds every pose anybody writes, performs or bakes to what the joints can do; react.js springs the living
 * about these joints; ragdoll.js lets the fallen fall about them. Nothing here draws or needs a page, so tools/validate.js runs it in Node.
 *
 * Where the numbers come from. People: the usual goniometry (Luttgens and Hamilton: elbow 140, knee 150, shoulder 180 up and 50 back,
 * neck 60/75/45/80, back 50/25/25/30), and the weight of each part from de Leva's segment table. Four legs: hip 58..181, stifle 58..172,
 * shoulder 51..160, elbow 51..174 (healthy French bulldogs, and a Labrador is within a few degrees). Our legs have two bones where a dog's has
 * four, and a chest is one bone where a person's is twelve, so a joint here is allowed what the joints it stands for do together.
 *
 * A turn is taken apart into swing and twist (Müller and others, 2020, section 3.4.1): twist is about the bone's own length, and swing is held in a
 * squared-off ellipse with a different reach each way (a shoulder goes up and back together nearly as far as it goes either way alone). Limits are for the right side; the left is its mirror. */
const PI = Math.PI;
/* role: [x-, x+, y-, y+, z-, z+], length lies along (0 x, 1 y, 2 z), weight, round (share of its height), loose (how much it is thrown by a knock), quick (rad/s), hinge */
const R = (l, ax, m, r, loose, w, hinge) => ({ l, ax, m, r, loose, w, hinge: !!hinge });
export const ROLE = {
  root: R(null, 1, 11.2, 0.062, 0, 14),
  /* people, and whatever stands on people's bones */
  spine: R([-0.95, 0.62, -0.95, 0.95, -0.55, 0.55], 1, 16.3, 0.062, 0.8, 13), chest: R([-1.15, 0.7, -1.25, 1.25, -0.55, 0.55], 1, 16, 0.066, 1, 12), neck: R([-0.7, 0.8, -0.8, 0.8, -0.6, 0.6], 1, 1.4, 0.034, 0.7, 14), head: R([-0.9, 1.05, -1.5, 1.5, -0.7, 0.7], 1, 5.5, 0.056, 1.1, 13),
  arm: R([-1.45, 3.14, -2.6, 2.6, -2.05, 2.9], 1, 2.7, 0.028, 1.1, 10), fore: R([-0.06, 2.62, -1.7, 1.7, -1.4, 1.4], 1, 1.6, 0.023, 1, 11, 1), hand: R([-2.1, 1.3, -1.7, 1.7, -1.1, 1.1], 1, 0.6, 0.02, 0.5, 15),
  leg: R([-1.25, 2.7, -1.1, 1.1, -0.75, 1.35], 1, 14.2, 0.044, 0.25, 15), shin: R([-2.72, 0.02, -0.35, 0.35, -0.16, 0.16], 1, 4.3, 0.03, 0.25, 15, 1), foot: R([-1.15, 0.95, -0.6, 0.6, -0.6, 0.6], 1, 1.4, 0.022, 0.1, 18),
  /* four legs. Forward is -z, so a back is bent and a neck dropped about x, and both twist about z */
  trunk: R([-0.7, 0.7, -0.6, 0.6, -0.6, 0.6], 2, 34, 0.16, 0.6, 13), nape: R([-2.3, 1.1, -1.3, 1.3, -0.6, 0.6], 2, 7, 0.1, 1, 11), skull: R([-1.6, 1.3, -1.1, 1.1, -0.7, 0.7], 2, 6, 0.1, 1, 12), ear: R([-1.3, 1.5, -0.8, 0.8, -0.8, 0.8], 1, 0.2, 0.03, 1.4, 14),
  foreleg: R([-1.45, 1.6, -0.6, 0.6, -0.55, 0.75], 1, 3.4, 0.06, 0.2, 15), forepaw: R([-2.6, 1.0, -0.4, 0.4, -0.25, 0.25], 1, 1.4, 0.04, 0.2, 15, 1), hindleg: R([-1.65, 1.6, -0.6, 0.6, -0.55, 0.75], 1, 5.4, 0.07, 0.2, 15), hindpaw: R([-2.9, 1.5, -0.4, 0.4, -0.25, 0.25], 1, 1.8, 0.04, 0.2, 15, 1),
  tail: R([-1.1, 1.1, -1.2, 1.2, -0.8, 0.8], 2, 0.8, 0.03, 1.8, 7),
  /* wings lie along x; folded they turn right back on themselves */
  wing: R([-1, 1, -1.8, 1.8, -1.6, 1.6], 0, 2.4, 0.04, 0.9, 9), wing2: R([-0.7, 0.7, -2.6, 2.6, -1.4, 1.4], 0, 1.2, 0.03, 1, 9), jaw: R([-1.6, 0.25, -0.15, 0.15, -0.15, 0.15], 2, 1, 0.05, 0.6, 14, 1),
  /* six legs and eight: they go up over the knee and down */
  coxa: R([-0.7, 0.7, -0.9, 0.9, -1.25, 1.25], 0, 2, 0.04, 0.35, 13), tibia: R([-0.4, 0.4, -0.5, 0.5, -2.3, 2.3], 0, 1.4, 0.03, 0.4, 12), sac: R([-1.25, 0.9, -0.7, 0.7, -0.4, 0.4], 2, 34, 0.2, 1, 9), fang: R([-0.7, 0.9, -0.6, 0.6, -0.4, 0.4], 1, 0.6, 0.03, 0.6, 14),
  /* and what is not quite an animal */
  lid: R([-0.2, 2, -0.12, 0.12, -0.12, 0.12], 2, 14, 0.12, 0.8, 11, 1), tongue: R([-0.8, 0.8, -0.8, 0.8, -0.5, 0.5], 2, 1, 0.05, 1.5, 7), stub: R([-1.4, 1.4, -0.5, 0.5, -0.9, 0.9], 1, 2, 0.05, 0.3, 14), twig: R([-1.2, 2.6, -1.5, 1.5, -1.5, 1.8], 1, 2, 0.05, 0.75, 10), rag: R([-1.4, 1.4, -0.8, 0.8, -0.8, 0.8], 1, 0.6, 0.05, 1.6, 6),
  cloth: null
};
/* ---------------- which bone is which: a rig is known by who hangs from whom ---------------- */
const HUMAN = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 2, 17, 18, 4, 20], H_ = "root spine chest neck head arm fore hand arm fore hand leg shin foot leg shin foot cloth cloth cloth cloth cloth".split(" ");
const Q_ = "root trunk nape skull foreleg forepaw foreleg forepaw hindleg hindpaw hindleg hindpaw tail tail ear ear".split(" ");
const KNOWN = {
  "-1,0,1,2,1,4,1,6,0,8,0,10,0,12": ["quad", Q_], "-1,0,1,2,1,4,1,6,0,8,0,10,0,12,3,3": ["quad", Q_],
  "-1,0,0,2,0,4,0": ["bird", "root skull wing wing2 wing wing2 tail"], "-1,0,1,0,3,0,5,0,0,0,8,9": ["bird", "root nape skull wing wing2 wing wing2 tail stub stub forepaw forepaw"], "-1,0,0,0": ["bird", "root skull stub stub"],
  "-1,0,1,2,3,4,5,6,0,8,9,10,11,1,13,14,1,16,17,0,19,20,0,22,23,1,25,26,1,28,29": ["wyrm", "root trunk nape nape nape nape skull jaw tail tail tail tail tail foreleg forepaw hindpaw foreleg forepaw hindpaw hindleg hindpaw forepaw hindleg hindpaw forepaw wing wing2 wing2 wing wing2 wing2"],
  "-1,0,0,0,0,4,0,6,0,8,0,10,0,12,0,14,0,16,0,18": ["spider", "root sac fang fang" + " coxa tibia".repeat(8)], "-1,0,0,0,0,0,0,0,0": ["spider", "root fang fang coxa coxa coxa coxa coxa coxa"],
  "-1,0,0,2,0,0": ["hornet", "root skull sac sac cloth cloth"], "-1,0,0,2,3,0,0,0,0": ["mimic", "root lid tongue tongue tongue stub stub stub stub"], "-1,0,0,0,0,0": ["sapling", "root skull stub stub twig twig"], "-1,0,0,0,0": null            // a light with trailing ends is not a body
};
/** Tell it about a rig: which kind of body (what ragdoll.js's reflexes go by), and a role for each bone. `like` is its P. New roles go straight into ROLE. */
export const know = (like, kind, roles) => { KNOWN[like.join()] = [kind, roles]; };
/** A rig nobody has described, looked at: x across, y up, -z ahead. Says which kind of body it seems to be, and gives every bone a role. */
export function guess(P, J) {
  const n = P.length, kids = P.map((_, i) => P.reduce((l, p, k) => (p === i ? [...l, k] : l), [])), role = Array(n).fill("rag"), tall = Math.max(...J.map((j) => j[1])), low = Math.min(...J.map((j) => j[1])), high = tall - low || 1, end = (i) => { let e = i; const go = (k) => { if (Math.hypot(J[k][0] - J[i][0], J[k][1] - J[i][1], J[k][2] - J[i][2]) > Math.hypot(J[e][0] - J[i][0], J[e][1] - J[i][1], J[e][2] - J[i][2])) e = k; kids[k].forEach(go); }; go(i); return e; }, chain = (i, names) => { let d = 0; for (let k = i; k != null; k = kids[k][0]) role[k] = names[Math.min(d++, names.length - 1)]; };
  // the back: from the root on through whatever is in the middle and has something either side of it
  const mid = (i) => Math.abs(J[i][0]) < 0.02 * high + 1e-6, far = (k) => { const e = end(k); return Math.hypot(J[e][0] - J[k][0], J[e][1] - J[k][1], J[e][2] - J[k][2]); }, limb = (k) => !mid(k) && (far(k) > 0.15 * high || Math.abs(J[k][0]) > 0.25 * high) /* and not an ear */, back = [0], branches = [], on = (k) => mid(k) && kids[k].some((q) => limb(q) || on(q)); for (let i = 0; i != null;) { const next = kids[i].find(on); for (const k of kids[i]) if (k !== next) branches.push(k); if (next != null) back.push(next); i = next; }
  const legs = [], arms = [], front = [], rear = []; for (const i of branches) { const e = end(i), dx = Math.abs(J[e][0] - J[i][0]), dy = J[e][1] - J[i][1], dz = J[e][2] - J[i][2]; if (!mid(i)) (J[e][1] < low + high * 0.22 && e !== i || J[i][1] < low + high * 0.45 && e === i ? legs : arms).push([i, dx > Math.abs(dy) * 0.9 && dx > Math.abs(dz)]); else (dz > Math.abs(dy) * 0.6 && dz > 0 || J[i][2] > J[back[0]][2] + 0.02 && dy <= 0 ? rear : front).push(i); }
  const upright = back.length > 1 && J[back[back.length - 1]][1] - J[0][1] > Math.abs(J[back[back.length - 1]][2] - J[0][2]), kind = legs.length > 4 || arms.length > 3 ? "spider" : legs.length > 2 ? "quad" : legs.length === 2 && upright && arms.length === 2 && !arms[0][1] ? "biped" : arms.some((a) => a[1]) ? "bird" : "thing"; back.forEach((b, k) => { role[b] = k ? (upright ? (k === back.length - 1 ? "chest" : "spine") : "trunk") : "root"; });
  const z = legs.map(([i]) => J[i][2]), half = (Math.min(...z) + Math.max(...z)) / 2; for (const [i, flat] of legs) chain(i, flat || kind === "spider" ? ["coxa", "tibia"] : upright ? ["leg", "shin", "foot"] : legs.length > 2 && J[i][2] < half ? ["foreleg", "forepaw"] : ["hindleg", "hindpaw"]); for (const [i, flat] of arms) chain(i, kind === "spider" ? ["coxa", "tibia"] : flat ? ["wing", "wing2"] : ["arm", "fore", "hand"]); for (const i of rear) chain(i, ["tail"]); for (const i of front) { chain(i, [upright ? "neck" : "nape"]); let e = i; while (kids[e].length) e = kids[e][0]; role[e] = upright ? "head" : "skull"; }
  return [kind, role];
}
const roles = (P, J) => {
  if (P.length >= 22 && HUMAN.every((p, i) => p === P[i])) { const r = H_.slice(); for (let i = 22; i < P.length; i++) { const p = P[i], wing = p === 2 || (p >= 22 && /^wing/.test(r[p])), kids = P.includes(i); r.push(wing ? (p === 2 ? "wing" : "wing2") : p >= 22 || kids || P.length === 29 ? "tail" : "rag"); } return ["biped", r]; }
  const k = KNOWN[P.join()]; if (k === null) return null; return k ? [k[0], typeof k[1] === "string" ? k[1].split(" ") : k[1].slice(0, P.length)] : P.length > 3 && P[0] === -1 && P.every((p, i) => !i || p >= 0 && p < i) ? guess(P, J) : null;
};
/* The ends of a person that no further bone says: where a head, a hand and a foot stop. */
const END = { head: [0, 0.2, 0], hand: [0, -0.16, 0], foot: [0, -0.045, -0.15] };

/** Work out a body. P: who hangs from whom, J: joints at rest, girth: [end x, y, z, how round] for each bone, measured off its skin, or null for a person. Null when it has no bones worth the name, or they do not hang from one another. */
export function anatomy(P, J, girth) {
  const what = roles(P, J); if (!what) return null; const [kind, role] = what, n = P.length, lim = new Float64Array(n * 6), axis = new Uint8Array(n), hinge = new Uint8Array(n), tip = new Float64Array(n * 3), len = new Float64Array(n), round = new Float64Array(n), mass = new Float64Array(n), loose = new Float64Array(n), quick = new Float64Array(n), side = new Int8Array(n), sim = []; let tall = 0, all = 0; { const reach = (c) => Math.max(...J.map((j) => j[c])) - Math.min(...J.map((j) => j[c])); tall = Math.max(0.6 * reach(0), 0.6 * reach(2), ...J.map((j) => j[1])); /* what flies is reckoned from its middle, and is as big as it is wide */ }
  for (let i = 0; i < n; i++) {
    const o = ROLE[role[i]]; axis[i] = o ? o.ax : 1; side[i] = J[i][0] > 0.004 ? 1 : J[i][0] < -0.004 ? -1 : P[i] >= 0 ? side[P[i]] : 0; if (!o) continue; sim.push(i); hinge[i] = o.hinge ? 1 : 0;
    if (o.l) for (let c = 0; c < 6; c++) lim[i * 6 + c] = o.l[c]; if (o.l && side[i] < 0) for (const c of [2, 4]) { lim[i * 6 + c] = -o.l[c + 1]; lim[i * 6 + c + 1] = -o.l[c]; }
    const kid = P.findIndex((p, k) => p === i && ROLE[role[k]]), g = girth && girth[i], e = kid >= 0 ? [0, 1, 2].map((c) => J[kid][c] - J[i][c]) : g ? g.slice(0, 3) : END[role[i]] || [0, -0.1 * tall, 0]; if (Math.hypot(...e) < 0.02) e[o.ax] += o.ax === 1 ? 0.04 : -0.04;
    tip.set(e, i * 3); len[i] = Math.hypot(...e); round[i] = g ? g[3] : Math.min(o.r * tall * (kind === "biped" ? 1.05 : 1.3), len[i] * 0.9); mass[i] = o.m; all += o.m; loose[i] = o.loose; quick[i] = o.w;
  }
  for (let i = 0; i < n; i++) mass[i] /= all || 1;
  const up = P.map((p) => { while (p >= 0 && !ROLE[role[p]]) p = P[p]; return p; }), of = (r) => sim.filter((i) => role[i] === r);
  return { kind, n, P: up, J, role, lim, axis, hinge, tip, len, round, mass, loose, quick, side, sim, tall, arms: of("arm"), legs: of("leg").concat(of("foreleg"), of("hindleg")), of };
}

/* ---------------- the joint itself ---------------- */
/** The turn bound() last gave: x y z w. */
export const OUT = new Float64Array(4); const OV = 0.35;
const over = (L, o, u, v, a, b) => { const p = u < 0 ? -L[o + a] : L[o + a + 1], q = v < 0 ? -L[o + b] : L[o + b + 1]; const x = u / Math.max(p, 0.01), y = v / Math.max(q, 0.01), X = x * x, Y = y * y; return Math.sqrt(Math.sqrt(X * X + Y * Y)); };
/** Hold a joint's turn (against the bone it hangs from) to what it can do. True if it had gone too far; the answer is in OUT either way.
 * any: an elbow or a knee may bend in whatever plane it was drawn in, so long as it is no further than it bends. Whoever drew it (a performer, a hand put on a hip) has left the
 * turn of the upper bone out of it, and putting that right would wring the sleeve; what matters is the angle. */
export function bound(A, i, x, y, z, w, any) {
  if (w < 0) { x = -x; y = -y; z = -z; w = -w; } OUT[0] = x; OUT[1] = y; OUT[2] = z; OUT[3] = w; const L = A.lim, o = i * 6; if (!L[o] && !L[o + 1]) return false;
  const ax = A.axis[i], a = ax === 0 ? x : ax === 1 ? y : z, h = Math.sqrt(a * a + w * w), ta = h > 1e-6 ? a / h : 0, tw = h > 1e-6 ? w / h : 1; let u, v, U, V;
  // q = swing * twist, so swing is q with the twist taken off its right hand side; u and v are its two parts across the bone
  if (ax === 0) { U = 2; V = 4; u = y * tw - z * ta; v = z * tw + y * ta; } else if (ax === 1) { U = 0; V = 4; u = x * tw + z * ta; v = z * tw - x * ta; } else { U = 0; V = 2; u = x * tw - y * ta; v = y * tw + x * ta; }
  const s = Math.sqrt(u * u + v * v), phi = 2 * Math.atan2(s, h), g = s > 1e-6 ? phi / s : 2; u *= g; v *= g; let bad = false;
  // straight up behind the head is a little past half a turn one way, or a little short of it the other: take whichever the joint can nearly do
  if (phi > 1.9 && over(L, o, u, v, U, V) > 1) { const k = (phi - 2 * PI) / phi; if (over(L, o, u * k, v * k, U, V) < over(L, o, u, v, U, V)) { u *= k; v *= k; } }
  if (any && A.hinge[i] && ax === 1) { const f = Math.hypot(u, v), m = Math.max(-L[o], L[o + 1]); if (f > m) { u *= m / f; v *= m / f; bad = true; } }
  else if (A.hinge[i]) { // an elbow goes sideways only as much as it is bent: what that is, is the upper arm turned in its socket
    const p = ax === 0 ? v : u, r = ax === 0 ? u : v, PQ = ax === 0 ? V : U, RQ = ax === 0 ? U : V, p1 = p < L[o + PQ] ? L[o + PQ] : p > L[o + PQ + 1] ? L[o + PQ + 1] : p, m = Math.min(1, Math.abs(p1) / 0.6 + 0.12), r1 = r < L[o + RQ] * m ? L[o + RQ] * m : r > L[o + RQ + 1] * m ? L[o + RQ + 1] * m : r; if (p1 !== p || r1 !== r) { bad = true; if (ax === 0) { v = p1; u = r1; } else { u = p1; v = r1; } }
  } else { const e = over(L, o, u, v, U, V); if (e > 1) { u /= e; v /= e; bad = true; } }
  const f = Math.hypot(u, v), sw = Math.cos(f / 2), T = o + ax * 2, wide = any && A.hinge[i] ? PI : sw < OV ? PI * (1 - sw / OV) : 0; let t = 2 * Math.atan2(a, w); const lo = L[T] - wide, hi = L[T + 1] + wide; if (t < lo) { t = lo; bad = true; } else if (t > hi) { t = hi; bad = true; }      // bent right back, a bone has no telling how it is twisted
  if (!bad) return false; const sn = f > 1e-6 ? Math.sin(f / 2) / f : 0.5, su = u * sn, sv = v * sn, c = Math.cos(t / 2), d = Math.sin(t / 2);
  if (ax === 0) { OUT[0] = sw * d; OUT[1] = su * c + sv * d; OUT[2] = sv * c - su * d; } else if (ax === 1) { OUT[1] = sw * d; OUT[0] = su * c - sv * d; OUT[2] = sv * c + su * d; } else { OUT[2] = sw * d; OUT[0] = su * c + sv * d; OUT[1] = sv * c - su * d; } OUT[3] = sw * c; return true;
}
/** Bring joint i (at x y z w) back inside what it can do, on the screen: put into q. The turn that takes it there is kept in fix, three numbers a joint, and grows and goes only so fast. Something on its way from one thing to
 *  another may pass a long way outside a joint, and which side of the joint is nearest changes there from one frame to the next: put straight at once, the limb jumps. This way however far out it was it comes home, and nothing does. */
export function home(A, i, q, x, y, z, w, fix, dt) {
  const o = i * 3; let a = 0, b = 0, c = 0; if (bound(A, i, x, y, z, w, true)) { const [X, Y, Z, V] = OUT; let u = w * V + x * X + y * Y + z * Z; const s = u < 0 ? -1 : 1; u *= s; a = (w * X - x * V - y * Z + z * Y) * s; b = (w * Y + x * Z - y * V - z * X) * s; c = (w * Z - x * Y + y * X - z * V) * s; const m = Math.hypot(a, b, c), g = m < 1e-7 ? 0 : 2 * Math.atan2(m, u) / m; a *= g; b *= g; c *= g; } else if (!fix[o] && !fix[o + 1] && !fix[o + 2]) { q.set(x, y, z, w); return false; }
  a -= fix[o]; b -= fix[o + 1]; c -= fix[o + 2]; const l = Math.hypot(a, b, c), k = l > 4 * dt ? 4 * dt / l : 1; a = fix[o] += a * k; b = fix[o + 1] += b * k; c = fix[o + 2] += c * k; const m = Math.hypot(a, b, c), g = m < 1e-6 ? 0.5 : Math.sin(m / 2) / m, X = a * g, Y = b * g, Z = c * g, V = Math.cos(m / 2); if (m < 1e-6) fix[o] = fix[o + 1] = fix[o + 2] = 0;
  q.set(w * X + x * V + y * Z - z * Y, w * Y - x * Z + y * V + z * X, w * Z + x * Y - y * X + z * V, w * V - x * X - y * Y - z * Z); return true;
}
/** Hold a whole pose to it: at once (whoever bakes), or with fix and dt a little at a time (home). Gives back how many joints had been asked for more than they have. */
export function fit(A, bones, fix, dt) { let n = 0; for (const i of A.sim) { const q = bones[i].quaternion; if (fix) { if (home(A, i, q, q.x, q.y, q.z, q.w, fix, dt)) n++; } else if (bound(A, i, q.x, q.y, q.z, q.w, true)) { q.set(OUT[0], OUT[1], OUT[2], OUT[3]); n++; } } return n; }
