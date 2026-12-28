/* torso.js — a back that is carried, and not a box that is moved.
 *
 * What made a body look like a machine from the waist up was that all of it was on one shaft: the hips went one way and the chest the other in the same instant, once a stride, and between one footfall and the next nothing
 * happened to it at all. A trunk is a weight on top of a spring, and it is dropped on a leg twice in every stride. So, over whatever the legs and the performance are doing, on the flat and on stairs alike:
 *   tips      a little forward as the body comes down on a leg and back as it is thrown up off it, twice a stride. The back goes first and the chest after it. Only a little: it falls in with the hips' own dip, and the two
 *             together are a body that nods
 *   sways     over the leg that has it, once a stride, the ribs bending back up over a hip that has dropped. Up and down twice for each time from side to side is a figure of eight lying down, which is what a walk is from behind
 *   turns     the shoulders go round against the hips, and it is they that swing the arms: they begin it, and the hands come after like anything hung on a string. How far is settled here, whoever's performance is being
 *             played and whatever the hips are doing under it. (It used to come out as it came out: too much of it in a man's run, hardly any in a woman's, and at a walk after the arms, which then seemed to swing by themselves)
 *   gives     and it has a weight of its own: how fast the hips are really going up or down is felt by a loose spring, so a landing, the lip of a stair, a hill or a sudden stop goes through it, and nobody has to say so
 *   the head  does not go with it. The neck takes out most of what the back puts in, so the eyes are held on where they are going
 *   the arms  are hung on it: they are left behind going up, and drop after it coming down
 * And no stride is quite the last one over again: each footfall is a little harder or softer than the one before, and a little to one side.
 *
 * Whose back it is counts (manner.js: f, a woman's share of it; k, a child's). Hers turns a little further from the waist and is softer all through: less jolt, less difference between one step and the next, the ribs bending
 * further over a hip that travels further, elbows in, and hands that trail. His goes with the shoulders.
 *
 * Only what is above the hips is touched, so nothing a foot has been told is undone. Pure: no three.js. */
const { sin, cos, exp, floor, min, PI } = Math, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const SPINE = 1, CHEST = 2, NECK = 3, HEAD = 4, ARM = [5, 8], FORE = [6, 9], HAND = [7, 10];
const chance = (n) => { const x = sin(n * 127.1 + 11.7) * 43758.5453; return x - floor(x); };
/** Turn a bone further, by small angles in what it hangs from: x tips it back, y turns it left, z bends it left. */
function more(bone, x, y, z) { const q = bone.quaternion, a = x / 2, b = y / 2, c = z / 2, w = 1 - (a * a + b * b + c * c) / 2, X = w * q.x + a * q.w + b * q.z - c * q.y, Y = w * q.y - a * q.z + b * q.w + c * q.x, Z = w * q.z + a * q.y - b * q.x + c * q.w, W = w * q.w - a * q.x - b * q.y - c * q.z, l = 1 / Math.hypot(X, Y, Z, W); q.set(X * l, Y * l, Z * l, W * l); }

/* Which way the shoulders are turned, about straight up, from where the whole body faces. */
const R = [0, 0, 0]; const TRUNK = [CHEST, SPINE, 0], FACE = [HEAD, NECK, CHEST, SPINE, 0]; function turned(b, l) { R[0] = 1; R[1] = R[2] = 0; for (const i of l) { const q = b[i].quaternion, [x, y, z] = R, X = 2 * (q.y * z - q.z * y), Y = 2 * (q.z * x - q.x * z), Z = 2 * (q.x * y - q.y * x); R[0] = x + q.w * X + q.y * Z - q.z * Y; R[1] = y + q.w * Y + q.z * X - q.x * Z; R[2] = z + q.w * Z + q.x * Y - q.y * X; } return Math.atan2(-R[2], R[0]); }

/**
 * After the legs have been put where they go.
 *  g: { on: is it going along on its feet, v: how fast, ph: where in the stride (0: the left foot comes down), low: how long since the hips were lowest, in turns of a step, back: is it going backwards,
 *       free: how much of the back is nobody else's just now (0..1), arms: the same of the arms }
 *  y: how high the hips are, in the world.  S is what it remembers. Gives back S.
 */
export function carry(F, S, g, y, dt) {
  if (!S) S = { w: 0, y, v: 0, q: 0, u: 0, x: 0, vx: 0, p: 0, r: 0, hard: 1, side: 0, step: 0, n: Math.random() * 1000, run: 0, mean: 0, face: 0 }; if (!(dt > 0)) return S; const b = F.bones, scale = F.scale || 1;
  S.w += ((g.on ? smooth(0.35, 1.3, g.v) : 0) - S.w) * (1 - exp(-dt * 7)); const run = S.run += (smooth(2.4, 5.2, g.v) - S.run) * (1 - exp(-dt * 8)), fast = smooth(6.2, 8.2, g.v);
  /* its own weight. What is felt is the hips' pace changing; a jump from one place to another is not that */
  { const h = min(dt, 0.034), v = clamp((y - S.y) / dt, -7, 7), a = Math.abs(y - S.y) > 0.6 ? 0 : clamp((v - S.v) / h, -45, 45); S.y = y; S.v += (v - S.v) * (1 - exp(-dt * 30)); for (let i = 0; i < 2; i++) { S.u += (-a * 0.034 / scale - 210 * S.q - 10 * S.u) * h / 2; S.q = clamp(S.q + S.u * h / 2, -0.11, 0.11); }
    // and the same from side to side: a hip put out to the left leaves the ribs where they were
    const x = b[0].position.x, vx = clamp((x - S.x) / dt, -2, 2), ax = Math.abs(x - S.x) > 0.2 ? 0 : clamp((vx - S.vx) / h, -20, 20); S.x = x; S.vx += (vx - S.vx) * (1 - exp(-dt * 24)); for (let i = 0; i < 2; i++) { S.r += (ax * 0.12 - 120 * S.p - 9 * S.r) * h / 2; S.p = clamp(S.p + S.r * h / 2, -0.07, 0.07); } }
  const free = g.free, w = S.w * free, give = S.q * free; if (w < 0.004 && Math.abs(give) < 0.0015) return S;
  { const k = floor(g.ph * 2); if (k !== S.step) { S.step = k; S.n++; } const e = 1 - exp(-dt * 9); S.hard += (1 + (0.4 - 0.16 * (g.f || 0) + 0.15 * (g.k || 0)) * (chance(S.n) - 0.48) - S.hard) * e; S.side += ((chance(S.n + 0.5) - 0.5) * 0.03 - S.side) * e; }
  const T = 2 * PI, two = T * g.low, one = T * g.ph, dir = g.back ? -1 : 1, tip = (0.009 + 0.019 * run + 0.05 * run * (1 - run) + 0.012 * fast) * S.hard * (1 - 0.3 * (g.f || 0)) * w;
  const f = g.f || 0, k = g.k || 0;
  { const now = turned(b, TRUNK), far = (0.215 + 0.075 * run - 0.03 * fast) * (1 + 0.12 * f * (1 - 0.5 * run) + 0.12 * k) * (0.94 + 0.06 * S.hard), to = cos(one + 0.32) * far * dir; S.mean += (now - S.mean) * (1 - exp(-dt * 1.6)); const t = clamp(to - (now - S.mean), -0.45, 0.45) * 0.8 * w; more(b[SPINE], 0, t * 0.42, 0); more(b[CHEST], 0, t * 0.58, 0); more(b[NECK], 0, -t * 0.6, 0); }
  const back = -cos(two - 0.35) * tip * 0.75, chest = -cos(two - 1.05) * tip, bend = (sin(one - 0.45) * (0.014 + 0.025 * run + 0.01 * fast + (g.f || 0) * (0.03 - 0.012 * run)) * S.hard * dir) * w + S.p * free;
  more(b[SPINE], back + give * 0.5, 0, S.side * w - bend * 0.4); more(b[CHEST], chest + give * 0.75, 0, bend + S.side * 0.6 * w);
  const all = back + chest + give * 1.25; more(b[NECK], -all * 0.3, 0, -bend * 0.3 - S.side * 0.7 * w); more(b[HEAD], -all * 0.42 + cos(two - 1.9) * 0.008 * w, 0, -bend * 0.3 - S.side * 0.7 * w);
  /* and what the shoulders still do to the face is taken off it: looking somewhere else is slower than a stride, and is let be */
  { const a = turned(b, FACE); S.face += (a - S.face) * (1 - exp(-dt * 2.2)); const k = -clamp(a - S.face, -0.16, 0.16) * 0.7 * w; more(b[NECK], 0, k * 0.5, 0); more(b[HEAD], 0, k * 0.5, 0); }
  if (g.arms > 0.01) { const lift = (cos(two - 1.5) * (0.028 + 0.03 * run) * S.hard * S.w - S.q * 0.9) * g.arms, pull = cos(two - 1.9) * (0.05 + 0.05 * run) * S.w * g.arms; for (let j = 0; j < 2; j++) { more(b[ARM[j]], -all * 0.5 * g.arms, 0, (j ? 1 : -1) * lift); more(b[FORE[j]], pull, 0, 0); if (S.w > 0.02) { const s = j ? 1 : -1, trail = s * sin(one - 0.35) * dir * (0.05 + 0.13 * f) * (1 - 0.5 * run) * S.w * g.arms; more(b[HAND[j]], trail, 0, 0); } /* a wrist is the last to hear of it */ } }
  return S;
}
