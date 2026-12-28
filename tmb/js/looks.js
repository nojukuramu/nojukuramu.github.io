/* looks.js — everything about how you look that can be turned: one table, and what each line of it does to a body.
 *
 * Whoever is made of people.js had a sex, a height, a build and a pick of colours. What is here goes underneath: some seventy dials, each from one number to another with nought (as the sculptor
 * left it) somewhere between, kept in look.f only when they have been touched, and a dozen colours in look.c, any colour at all. The page that sets them (ui/looks.js), the save, the friend's
 * machine (net.js) and the sculpt itself all read this one table, so a dial added here is a dial everywhere.
 *
 *   bones      longer, wider: said to the tailor (people.js, fitting), who lets the whole of you out, clothes and plate and all
 *   flesh      moved where it lies (trunkOf, bodyBend): the sculpt's own points and the measures the tailor cuts to, by the same sum, so nothing you wear can end up inside you
 *   a face     bent (faceBend): skin, lids, lashes and lips by one field, so that an eye is still shut by its own lid whatever has been done to it
 *   an eye     drawn by the card (EYE): fifty-seven dots of paint are not many when somebody comes close
 *
 * Whole kinds of body and face are lists of these numbers too (SHAPES, FACES), and so are the broad sliders (BROAD): each pushes several dials at once by so much, and what you had set by
 * hand stays set.
 *
 * Children are drawn plain: a small body takes none of BUSTY, whatever its dials say. Pure. */
const D = (id, label, lo, hi, at, more) => Object.assign({ id, label, lo, hi, at: at || 0 }, more);
/** [group, name, dials]. A dial: from lo to hi, and where it starts. of: names for whole numbers. */
export const FINE = [
  ["head", "Head and neck", [D("head", "Head size", -1, 1), D("headW", "Head width", -1, 1), D("neckL", "Neck length", -1, 1), D("neckW", "Neck width", -1, 1)]],
  ["trunk", "Trunk", [D("shoulder", "Shoulder width", -1, 1), D("chestW", "Chest width", -1, 1), D("chestD", "Chest depth", -1, 1), D("bust", "Bust size", -1, 1), D("bustUp", "Bust height", -1, 1), D("bustGap", "Bust spacing", -1, 1), D("bustW", "Bust width", -1, 1), D("bustFull", "Upper fullness", -1, 1), D("waist", "Waist", -1, 1), D("belly", "Belly", -1, 1), D("hip", "Hip width", -1, 1), D("seat", "Seat", -1, 1), D("trunk", "Trunk length", -1, 1)]],
  ["arms", "Arms and hands", [D("armL", "Arm length", -1, 1), D("upArm", "Upper arm", -1, 1), D("foreArm", "Forearm", -1, 1), D("hand", "Hand size", -1, 1), D("handW", "Hand width", -1, 1)]],
  ["legs", "Legs and feet", [D("legL", "Leg length", -1, 1), D("thigh", "Thigh", -1, 1), D("calf", "Calf", -1, 1), D("foot", "Foot size", -1, 1), D("footW", "Foot width", -1, 1)]],
  ["shape", "Face shape", [D("faceW", "Face width", -1, 1), D("faceL", "Face length", -1, 1), D("cheek", "Cheeks", -1, 1), D("bone", "Cheekbones", -1, 1), D("jaw", "Jaw width", -1, 1), D("jawAngle", "Jaw angle", -1, 1), D("chinL", "Chin length", -1, 1), D("chinW", "Chin width", -1, 1), D("chinF", "Chin forward", -1, 1)]],
  ["nose", "Nose", [D("noseF", "Nose length", -1, 1), D("noseUp", "Nose height", -1, 1), D("noseW", "Nose width", -1, 1), D("tipAngle", "Nose tip tilt", -1, 1), D("bridge", "Bridge", -1, 1)]],
  ["mouth", "Mouth", [D("mouthW", "Mouth width", -1, 1), D("mouthUp", "Mouth height", -1, 1), D("smile", "Mouth corners", -1, 1), D("lipF", "Lip fullness", -1, 1), D("lip", "Lip colour strength", 0, 1)]],
  ["ears", "Ears and marks", [D("ear", "Ear size", -1, 1), D("earUp", "Pointed ears", 0, 1), D("blush", "Blush", 0, 1), D("freck", "Freckles", 0, 1)]],
  ["eyes", "Eye shape", [D("eye", "Eye size", -1, 1), D("eyeW", "Eye width", -1, 1), D("eyeH", "Eye height", -1, 1), D("eyeGap", "Eye spacing", -1, 1), D("eyeUp", "Eyes up or down", -1, 1), D("eyeTilt", "Eye tilt", -1, 1), D("lash", "Lash length", -1, 1)]],
  ["inner", "Inner eye", [D("iris", "Iris size", -1, 1), D("pupil", "Pupil size", -1, 1), D("pupilK", "Pupil shape", 0, 14, 0, { of: ["Oval", "Round", "Slit", "Star", "Heart", "Diamond", "Halo", "Cross", "Horizon", "Hexagon", "Crescent", "Bloom", "Sun", "Triangle", "Hourglass"] }), D("innerK", "Inner ring", 0, 1), D("ring", "Dark outer ring", 0, 1, 0.5), D("glow", "Light in the iris", 0, 1, 0.6), D("glint", "Glint", 0, 1, 0.5)]],
  ["brows", "Brows", [D("browUp", "Brow height", -1, 1), D("browTilt", "Brow tilt", -1, 1), D("browH", "Brow thickness", -1, 1), D("browW", "Brow length", -1, 1), D("arch", "Brow arch", -1, 1)]],
  ["hair", "Hair", [D("hairL", "Hair length", -1, 1), D("hairV", "Hair volume", -1, 1), D("wave", "Wave", 0, 1), D("sweep", "Side sweep", -1, 1), D("flare", "Flare", -1, 1), D("fringe", "Fringe length", -1, 1), D("tipK", "Coloured tips", 0, 1)]]
];
export const DIAL = Object.fromEntries(FINE.flatMap((g) => g[2]).map((d) => [d.id, d]));
/** What can be any colour. The first four have palettes in people.js, and go by those until they are given one of their own. */
export const TINTS = [["skin", "Skin"], ["hair", "Hair"], ["tip", "Hair tips"], ["eyeR", "Right eye"], ["eyeL", "Left eye"], ["inner", "Inner ring"], ["pupil", "Pupil"], ["white", "White of the eye"], ["lash", "Lashes"], ["brow", "Brows"], ["lip", "Lips"], ["blush", "Blush"]];
const TINT = new Set(TINTS.map((t) => t[0]));
export const BUSTY = ["bust", "bustUp", "bustGap", "bustW", "bustFull", "seat"];

/* ---------------- many at once ---------------- */
/** Broad sliders: [id, label, what it pushes, and how hard]. */
export const BROAD = [
  ["legsy", "Proportions", "Long body", "Long legs", { legL: 1, trunk: -0.7, head: -0.35, neckL: 0.3 }],
  ["curvy", "Curves", "Straight", "Curvy", { bust: 0.8, hip: 0.8, waist: -0.7, seat: 0.7, thigh: 0.45 }],
  ["strong", "Muscle", "Lean", "Strong", { shoulder: 0.8, chestW: 0.5, chestD: 0.7, upArm: 0.9, foreArm: 0.7, thigh: 0.5, calf: 0.6, neckW: 0.6 }],
  ["soft", "Weight", "Spare", "Soft", { belly: 0.9, waist: 0.8, hip: 0.4, thigh: 0.5, upArm: 0.35, cheek: 0.5 }]
], BROAD_FACE = [
  ["round", "Face", "Angular", "Round", { cheek: 0.9, faceL: -0.6, chinL: -0.6, jaw: 0.3, chinW: 0.5, bone: -0.6 }],
  ["firm", "Jaw", "Fine", "Firm", { jaw: 0.9, chinW: 0.7, chinF: 0.5, chinL: 0.3, faceW: 0.3 }],
  ["wide", "Eyes", "Narrow", "Wide open", { eye: 0.7, eyeH: 0.7, iris: 0.4, browUp: 0.4 }],
  ["fierce", "Look", "Gentle", "Fierce", { eyeTilt: 0.8, browTilt: 0.8, eyeH: -0.35, browH: 0.4 }]
];
/** Where a broad slider stands, from the dials it pushes: the more it pushes one, the more that one has to say. */
export const broadOf = (f, w) => { let n = 0, d = 0; for (const k in w) { n += (f[k] || 0) * w[k]; d += w[k] * w[k]; } return Math.max(-1, Math.min(1, n / d)); };
/** Move it to v: every dial by its own share of the difference, so that what was set by hand stays set beside the rest. */
export function push(f, w, v) { const by = v - broadOf(f, w); for (const k in w) set(f, k, (f[k] || 0) + by * w[k]); return f; }
/** One dial. At rest it is not kept. */
export function set(f, k, v) { const d = DIAL[k]; if (!d || !Number.isFinite(+v)) return f; v = Math.round(Math.max(d.lo, Math.min(d.hi, +v)) * 100) / 100; if (d.of) v = Math.round(v); if (v === d.at) delete f[k]; else f[k] = v; return f; }
export const val = (f, k) => (f && Number.isFinite(f[k]) ? f[k] : DIAL[k].at);
/** Whole bodies and whole faces: a list each, on top of nothing. */
export const SHAPES = [["As sculpted", {}], ["Slender", { waist: -0.5, shoulder: -0.3, chestW: -0.3, upArm: -0.5, foreArm: -0.4, thigh: -0.5, calf: -0.4, neckW: -0.4, legL: 0.3, hip: -0.2 }], ["Athletic", { shoulder: 0.4, chestD: 0.3, waist: -0.4, upArm: 0.35, foreArm: 0.3, thigh: 0.35, calf: 0.4, seat: 0.3, legL: 0.2, belly: -0.4 }], ["Curvy", { bust: 0.6, waist: -0.5, hip: 0.6, seat: 0.6, thigh: 0.4 }], ["Broad", { shoulder: 0.9, chestW: 0.7, chestD: 0.8, neckW: 0.8, upArm: 0.9, foreArm: 0.7, thigh: 0.4, calf: 0.4, hand: 0.3, waist: 0.1 }], ["Soft", { belly: 0.8, waist: 0.7, hip: 0.4, thigh: 0.4, upArm: 0.4, cheek: 0.6, bust: 0.3 }], ["Long-legged", { legL: 1, trunk: -0.6, head: -0.4, neckL: 0.4, calf: -0.2, armL: 0.2 }], ["Stout", { legL: -0.7, armL: -0.3, trunk: 0.3, shoulder: 0.5, belly: 0.5, upArm: 0.7, foreArm: 0.8, hand: 0.6, foot: 0.4, neckL: -0.6, neckW: 0.7 }]];
export const FACES = [["As sculpted", {}], ["Soft", { cheek: 0.5, jaw: -0.2, chinL: -0.3, eye: 0.3, eyeTilt: -0.3, browTilt: -0.3, noseF: -0.3 }], ["Sharp", { cheek: -0.6, bone: 0.6, jaw: -0.4, chinL: 0.5, chinW: -0.6, eyeTilt: 0.6, eyeH: -0.3, browTilt: 0.5, noseF: 0.3 }], ["Heart", { faceW: 0.3, bone: 0.4, jaw: -0.7, chinW: -0.7, chinL: 0.2, eye: 0.3 }], ["Square", { jaw: 0.9, chinW: 0.8, faceW: 0.3, chinF: 0.3, browH: 0.5, cheek: -0.2 }], ["Round", { cheek: 0.9, faceL: -0.6, chinL: -0.6, faceW: 0.4, eye: 0.3, iris: 0.3 }], ["Long", { faceL: 0.9, chinL: 0.3, faceW: -0.4, noseF: 0.3, cheek: -0.4, eyeH: -0.2 }], ["Keen", { eyeH: -0.5, eyeW: 0.5, eyeTilt: 0.8, iris: -0.3, browTilt: 0.6, browUp: -0.4, chinW: -0.4, bone: 0.4 }], ["Elfin", { earUp: 0.8, ear: 0.3, chinW: -0.6, bone: 0.5, eyeTilt: 0.5, eye: 0.2, faceL: 0.2, noseW: -0.4 }]];
SHAPES.push(
  ["Fencer", { shoulder: .32, armL: .55, legL: .5, waist: -.42 }],
  ["Smith", { foreArm: .88, hand: .55, shoulder: .65, neckW: .45 }],
  ["Dancer", { neckL: .6, calf: .38, waist: -.52, legL: .65 }],
  ["Sentinel", { trunk: .42, chestD: .72, neckW: .62, head: -.28 }],
  ["Sprinter", { thigh: .78, calf: .63, trunk: -.25, armL: .22 }],
  ["Scholar", { head: .48, shoulder: -.42, trunk: .44, handW: -.3 }],
  ["Archer", { shoulder: .6, upArm: .48, armL: .68, chestW: .3 }],
  ["Delver", { legL: -.65, handW: .6, footW: .5, belly: .35 }],
  ["Willow", { neckL: .7, trunk: .55, hip: -.4, armL: .52, shoulder: -.48 }],
  ["Mariner", { neckL: -.4, chestW: .58, waist: .55, foreArm: .65, calf: .4 }]
);
FACES.push(
  ["Fox", { eyeTilt: .78, cheek: -.36, chinW: -.68, earUp: .48 }],
  ["Moon", { faceW: .64, cheek: .82, eyeTilt: -.32, mouthW: -.3 }],
  ["Regal", { bridge: .68, noseF: .45, browUp: .46, chinF: .54 }],
  ["Imp", { earUp: 1, noseUp: .54, smile: .8, eyeGap: .38 }],
  ["Sage", { faceL: .56, browH: .68, noseF: .56, eyeH: -.38 }],
  ["Doll", { eye: .86, lipF: .6, chinL: -.5, noseF: -.42 }],
  ["Hawk", { noseF: .78, tipAngle: -.52, eyeTilt: .42, browTilt: .7 }],
  ["Merry", { cheek: .62, smile: .92, mouthW: .6, eyeH: -.22 }],
  ["Stoic", { jaw: .8, chinW: .56, browUp: -.48, mouthUp: -.3 }],
  ["Dreamer", { eyeTilt: -.58, lash: .74, arch: .58, lipF: .34, chinW: -.4 }]
);
const OF = (names) => new Set(FINE.filter((g) => names.includes(g[0])).flatMap((g) => g[2].map((d) => d.id)));
/** Which dials a body, a face and a head of hair have to themselves. */
export const BODY_DIALS = OF(["head", "trunk", "arms", "legs"]), FACE_DIALS = OF(["shape", "nose", "mouth", "ears", "eyes", "brows"]);
/** Put on a whole shape: its dials, and the others of that sort at rest. */
export function wear(f, list, among) { for (const k of among) delete f[k]; for (const k in list) if (among.has(k)) set(f, k, list[k]); return f; }
/** Anybody: the dials turned a little, the more the further from the middle of the dice. */
export function anyhow(rnd, among, most) { const f = {}; for (const k of among) { const d = DIAL[k], q = rnd() + rnd() - 1; if (d.lo < 0) set(f, k, q * (most || 0.6)); } return f; }

/* ---------------- from anywhere ---------------- */
/** A save's, a friend's or a form's dials and colours, made safe. */
export function cleanFine(l) { const f = {}, c = {}; if (l && l.f && typeof l.f === "object") for (const k of Object.keys(l.f)) if (Object.hasOwn(DIAL, k)) set(f, k, l.f[k]); if (l && l.c && typeof l.c === "object") for (const k of Object.keys(l.c)) if (TINT.has(k) && Number.isFinite(l.c[k])) c[k] = l.c[k] & 0xffffff; return { f, c }; }
/** Everything that would need another figure, as one string. */
export const keyOf = (l) => JSON.stringify([l.f || 0, l.c || 0]);

/* ---------------- flesh ---------------- */
const bell = (x, s) => Math.exp(-(x * x) / (s * s)), ramp = (a, b, v) => { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
/**
 * What is added to a trunk, in the stance and at the heights the tailor cuts to (people.js joints: hips 0.95, chest 1.2): (x, y, z) into out, moved. null when there is nothing to do.
 * grown: 1 for a grown body, 0 for a child's. woman: whose sculpt it is, since hers has a bust to take away.
 */
export function trunkOf(f, grown, woman) {
  f = f || {};
  const b = (f.bust || 0) * grown, bl = f.belly || 0, st = (f.seat || 0) * grown;
  const up = (f.bustUp || 0) * 0.02 * grown, gap = 0.052 + (f.bustGap || 0) * 0.009 * grown;
  const width = (f.bustW || 0) * grown, fullness = (f.bustFull || 0) * grown;
  const shift = woman && (up || gap !== 0.052 || width || fullness);
  if (!b && !bl && !st && !shift) return null;
  const drop = Math.max(0, b), c0 = 1.258 - drop * 0.014, long = 0.1 + drop * 0.035;
  const under = 0.062 + drop * 0.01, wide = 0.074 + drop * 0.006;
  const h = b > 0 ? b * 0.036 : b * (woman ? 0.024 : 0.007), hb = bl > 0 ? bl * 0.036 : bl * 0.014, hs = st > 0 ? st * 0.03 : st * 0.016;
  return (x, y, z, out) => {
    const a = Math.abs(x), s = x < 0 ? -1 : 1, front = ramp(0.0, -0.06, z), rear = ramp(0.0, 0.05, z);
    // Change the shoulder slope and lateral span independently of projection.
    // Subtract the original profile on a sculpt that already has volume.
    const at = (g, c, span, slope) => {
      const dy = y - c, u = (a - g) / span, U = Math.max(0, 1 - u * u) ** 2;
      if (dy > 0) return U * ramp(slope, 0, dy) * front;
      const v = dy / under;
      return U * Math.max(0, 1 - v * v) ** 2 * front;
    };
    /* A drop, hung from the collarbone: a long easy slope above, the weight of it low, and round underneath to where it meets the ribs. It was the same bump up and down, which stood out like a shelf. The larger, the lower it hangs and the longer the slope */
    const profile = at(gap, c0 + up, wide * (1 + width * 0.18), long * (1 + fullness * 0.23));
    const w = h * profile + (shift ? 0.012 * grown * (profile - at(0.052, c0, wide, long)) : 0);
    let X = x + s * ramp(0, 0.045, a) * w * 0.28, Z = z - w; // out, and a little to the side
    Z -= hb * bell(x, 0.099) * bell(y - 1.055, 0.085) * front; X += s * hb * 0.35 * bell(y - 1.055, 0.085) * ramp(0.03, 0.09, a) * ramp(0.20, 0.14, a); Z += hs * bell(a - 0.052, 0.066) * bell(y - 0.925, 0.073) * rear; out[0] = X; out[1] = y - (b > 0 ? w * 0.38 : 0); out[2] = Z; return out;
  };
}
/** The same for the sculpt's own points, which stand a little taller and a hair further back than ours: body is one of people.json's. */
export function bodyBend(go, body) { if (!go) return null; const y0 = body.J[0][1], k = body.S[1][1], dz = body.J[0][2], o = [0, 0, 0]; return (p) => { const y = 0.95 + (p[1] - y0) * k; if (y < 0.78 || y > 1.42 || Math.abs(p[0]) > 0.2) return p; go(p[0], y, p[2] - dz, o); p[0] = o[0]; p[1] += (o[1] - y) / k; p[2] = o[2] + dz; return p; }; }
// Shape the muscle belly about the actual rest-bone axis. As in
// hacks/js/rig.js, measure each segment from its two joints. Here the
// skin weights also let seams, sleeves and trouser legs follow the taper.
export const LIMB_DIALS = ["upArm", "foreArm", "thigh", "calf"];
const peaks = [0.49, 0.31, 0.38, 0.34];
export function limbProfile(index, u, strength) {
  const peak = peaks[index];
  return 0.115 * strength * ramp(0, peak, u) * ramp(1, peak, u);
}
export function limbBend(body, values) {
  const segments = [];
  for (const [index, i] of [5, 6, 11, 12].entries()) {
    const strength = values[index];
    if (!strength) continue;
    for (const bone of [i, i + 3]) {
      const a = body.J[bone], d = body.J[bone + 1].map((x, c) => x - a[c]);
      segments[bone] = { a, d, inv: 1 / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2), index, strength };
    }
  }
  if (!segments.length) return null;
  return (p, vertex, joints, weights) => {
    const x = p[0], y = p[1], z = p[2];
    for (let j = vertex * 4; j < vertex * 4 + 4; j++) {
      const seg = segments[joints[j]];
      if (!seg || !weights[j]) continue;
      const { a, d, inv, index, strength } = seg;
      const u = ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) * inv;
      if (u <= 0 || u >= 1) continue;
      const w = limbProfile(index, u, strength) * weights[j];
      p[0] += (x - a[0] - u * d[0]) * w;
      p[1] += (y - a[1] - u * d[1]) * w;
      p[2] += (z - a[2] - u * d[2]) * w;
    }
    return p;
  };
}

/** And for the table of how far out the trunk is all the way round, which is what clothes are cut to. */
export function girthOf(go, t) { if (!go) return t; const o = [0, 0, 0]; return { y0: t.y0, dy: t.dy, z: t.z, r: t.r.map((row, i) => { const y = t.y0 + t.dy * i, z = t.z[i] / 2000; return row.map((r, j) => { const a = (j + 0.5) / 32 * Math.PI * 2, d = r / 2000; go(Math.cos(a) * d, y, z + Math.sin(a) * d, o); return Math.hypot(o[0], o[2] - z) * 2000; }); }) }; }

/* ---------------- a face ---------------- */
/* Where things are on each of the two sculpted faces: the eye's middle, the brow's, the tip of the nose, the mouth, the chin. */
const AT = { F: { ex: 0.047, ey: 1.582, bx: 0.0535, by: 1.625, ny: 1.546, my: 1.521, cy: 1.488 }, M: { ex: 0.0435, ey: 1.597, bx: 0.0385, by: 1.625, ny: 1.557, my: 1.532, cy: 1.494 } };
export const FACE_KEYS = [...OF(["shape", "nose", "mouth", "eyes", "brows"]), "ear", "earUp", "iris"];
/** bend(p, dye, glint) moves one point of a face; the same contour is applied to every expression. dye says what the point is of (body.js): 3 iris, 4 lash, 5 brow. */
export function faceBend(f, which) {
  f = f || {}; const A = AT[which], v = (k) => f[k] || 0, turn = (x, y, a) => { const c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };
  const sx = 1.045 * (1 + v("eye") * 0.17) * (1 + v("eyeW") * 0.15), sy = (which === "M" ? 1.075 : 0.97) * (1 + v("eye") * 0.17) * (1 + v("eyeH") * 0.22), tilt = v("eyeTilt") * 0.24, bt = v("browTilt") * 0.26;
  return (p, dye, glint) => {
    let [x, y, z] = p; const s = x < 0 ? -1 : 1; let a = Math.abs(x); const Y = y, fore = ramp(0.02, -0.055, z), brow = dye === 5, eye = dye === 3 || dye === 4 || glint;
    if (dye === 3 || glint) { const k = 1 + v("iris") * 0.2; a = A.ex + (a - A.ex) * k; y = A.ey + (y - A.ey) * k; }
    if (brow) { let X = (a - A.bx) * (1 + v("browW") * 0.22), H = (y - A.by) * (1 + v("browH") * 0.45) + v("arch") * 0.005 * bell(X - 0.009, 0.015); [X, H] = turn(X, H, bt); a = A.bx + X; y = A.by + H + v("browUp") * 0.008; z += X * X * v("browW") * 1.5; } else {
      const dx = a - A.ex, dy = y - A.ey, r = Math.hypot(dx / 1.15, dy) / 0.031, w = eye ? 1 : (1 - ramp(0.75, 1.8, r)) * fore * ramp(0.004, 0.026, a) /* and not across the nose */; if (w > 0) { let [X, H] = turn(dx * (1 + (sx - 1) * w), dy * (1 + (sy - 1) * w), tilt * w); if (dye === 4) { const k = 1 + v("lash") * 0.16 * ramp(0.55, 1.1, r); X *= k; H *= k; } a = A.ex + X + v("eyeGap") * 0.006 * w; y = A.ey + H + v("eyeUp") * 0.007 * w; } }
    if (!eye) { // the skin: from the outside in
      // Round the point of the chin into the jaw and carry the cheek plane
      // forward under the eyes. Work in metres before the individual dials.
      const jaw = bell(Y - A.cy - 0.018, 0.027) * fore;
      a *= 1 + jaw * (which === "M" ? 0.115 : 0.075);
      y += 0.005 * bell(Y - A.cy, 0.016) * fore;
      z -= 0.0035 * fore * bell(a - 0.06, 0.025) * bell(Y - A.ey + 0.027, 0.019);
      const ridge = fore * bell(a, 0.012);
      z -= ridge * (0.003 * bell(Y - A.ny - 0.02, 0.022) + 0.002 * bell(Y - A.ny, 0.01));
      // Ease the corners of the resting mouth without separating the lip seam.
      const smile = fore * bell(Y - A.my, 0.011) * bell(a - 0.022, 0.012);
      y += (0.0021 + v("smile") * 0.0045) * smile;
      y += v("tipAngle") * 0.0035 * ridge * bell(Y - A.ny, 0.009);
      y += v("jawAngle") * 0.008 * bell(a - 0.071, 0.024) * bell(Y - A.cy - 0.034, 0.027);
      a *= 1 + 0.085 * smile;
      const side = ramp(0.045, 0.088, a); a *= 1 + v("faceW") * 0.09 * side * ramp(1.7, 1.62, Y) * ramp(1.475, 1.51, Y); a *= 1 + v("jaw") * 0.17 * bell(Y - (A.cy + 0.03), 0.026) * ramp(0.018, 0.055, a); a *= 1 + v("chinW") * 0.42 * bell(Y - (A.cy + 0.004), 0.017) * fore * (1 - ramp(0.04, 0.065, a));
      const ck = bell(a - 0.064, 0.026) * bell(Y - (A.my + 0.024), 0.024) * v("cheek"); a += ck * 0.006; z -= ck * 0.0045 * fore; const bn = bell(a - 0.078, 0.022) * bell(Y - (A.ey - 0.018), 0.014) * v("bone"); a += bn * 0.005; z -= bn * 0.003;
      const mid = 1 - ramp(0.012, 0.022, a), nose = bell(Y - A.ny, 0.0105) * mid * fore; z -= nose * v("noseF") * 0.0085; y += nose * v("noseUp") * 0.006; a *= 1 + v("noseW") * 0.5 * nose; z -= bell(Y - (A.ny + 0.03), 0.017) * (1 - ramp(0.006, 0.018, a)) * fore * v("bridge") * 0.0055;
      const lip = bell(Y - A.my, 0.0095) * (1 - ramp(0.03, 0.042, a)) * fore; a *= 1 + v("mouthW") * 0.34 * lip; y += lip * v("mouthUp") * 0.0055; z -= lip * v("lipF") * 0.0022 * (dye === 1 ? 1 : 0.6);
      const ch = bell(Y - A.cy, 0.018) * ramp(-0.04, -0.078, z) * (1 - ramp(0.045, 0.075, a)); y -= ch * v("chinL") * 0.011; z -= ch * v("chinF") * 0.009;
      const e = dye === 1 ? ramp(0.068, 0.088, a) * ramp(-0.03, -0.012, z) * bell(Y - (A.ey - 0.01), 0.05) : 0; if (e > 0) { const k = v("ear") * 0.32 * e; a += (a - 0.08) * k; y += (Y - (A.ey - 0.012)) * k; z += (z - 0.005) * k; const t = ramp(A.ey - 0.008, A.ey + 0.03, Y) * v("earUp") * e; y += t * t * 0.034; a += t * 0.013; z += t * t * 0.02; }
    }
    if (v("faceL")) y += v("faceL") * 0.16 * Math.min(0, Y - (A.ey - 0.03)) * fore; p[0] = s * a; p[1] = y; p[2] = z; return p;
  };
}
/** Hair, about the head's own joint: longer or shorter from the ears down, fuller or flatter all round. */
// Appended after Bare in save order. Each cut starts from a weighted sculpt.
export const CUTS = [
  { name: "Pixie", base: 5, length: -.8, fringe: -.8, sweep: .85 },
  { name: "Bell bob", base: 2, flare: 1, length: .48, volume: .4 },
  { name: "Sea foam", base: 0, wave: .85, volume: .9, length: .8 },
  { name: "Mermaid", base: 3, wave: 1, length: .6, flare: .52 },
  { name: "Ribbon tails", base: 6, wave: .82, length: .42, flare: .8 },
  { name: "Windblown", base: 4, sweep: -1, wave: .5, drift: -.13 },
  { name: "Razor bob", base: 2, slope: .65, sweep: -.9, fringe: .38 },
  { name: "High crest", base: 1, crest: .09, fringe: -.6 },
  { name: "Cloud bob", base: 2, wave: .9, volume: 1, length: -.45, flare: -.65 },
  { name: "Silk veil", base: 3, length: .95, flare: -.55, fringe: .62 },
  { name: "Kite tails", base: 6, length: -.85, flare: 1.25, fringe: -.45 },
  { name: "Swan curl", base: 4, length: -.4, drift: .11, wave: 1, sweep: .72 }
];
export function hairBend(f = {}, style) {
  const cut = CUTS[style - 8] || {}, add = (key, dial = key) => (cut[key] || 0) + (f?.[dial] || 0);
  const l = Math.max(-1.3, Math.min(1.4, add("length", "hairL"))), v = Math.max(-1, Math.min(1.6, add("volume", "hairV"))), wave = add("wave"), sweep = add("sweep"), fringe = add("fringe"), flare = add("flare");
  if (!l && !v && !wave && !sweep && !fringe && !flare && !cut.crest && !cut.slope && !cut.drift) return null;
  const unit = x => Math.max(0, Math.min(1, x));
  return p => {
    const [x,y,z] = p, fall = unit((.12-y)/.17), end = unit((.065-y)/.3);
    const front = unit((-z-.045)/.065) * unit((.2-y)/.1) * unit((y+.02)/.09);
    const r = 1 + v*.13 + flare*.36*fall*fall;
    const curl = wave*.014*fall, phase = 48*y + 16*x;
    p[0] = x*r + sweep*.043*front + (cut.drift || 0)*end + curl*Math.sin(phase);
    p[2] = .01 + (z-.01)*(1 + v*.13) + curl*Math.cos(phase);
    p[1] += Math.max(0,y-.1)*v*.16 + Math.min(0,y-.03)*l*(l>0 ? .75 : .5)
      - fringe*.028*front + (cut.slope || 0)*x*fall
      + (cut.crest || 0)*unit((y-.12)/.1)*Math.exp(-x*x*260);
    return p;
  };
}
/** Move every point of a list by bend, and turn its normals to suit: how a surface leans after is asked of the bend itself, a hair to each side. */
export function bendAll(P, N, from, to, bend) {
  const e = 4e-4, a = [0, 0, 0], q = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; for (let i = from; i < to; i++) {
    const o = i * 3, x = P[o], y = P[o + 1], z = P[o + 2]; a[0] = x; a[1] = y; a[2] = z; bend(a, i); if (N) for (let c = 0; c < 3; c++) { const b = q[c]; b[0] = x; b[1] = y; b[2] = z; b[c] += e; bend(b, i); for (let k = 0; k < 3; k++) b[k] = (b[k] - a[k]) / e; }
    P[o] = a[0]; P[o + 1] = a[1]; P[o + 2] = a[2]; if (!N) continue; // the normal goes by the cofactors: right for any bend that does not fold
    const [u, v, w] = q, n0 = N[o], n1 = N[o + 1], n2 = N[o + 2], cr = (p, r) => [p[1] * r[2] - p[2] * r[1], p[2] * r[0] - p[0] * r[2], p[0] * r[1] - p[1] * r[0]], A = cr(v, w), B = cr(w, u), C = cr(u, v), n = [0, 1, 2].map((k) => A[k] * n0 + B[k] * n1 + C[k] * n2), l = Math.hypot(...n); if (l > 1e-6) { N[o] = n[0] / l; N[o + 1] = n[1] / l; N[o + 2] = n[2] / l; }
  }
}
