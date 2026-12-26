/* course.js — what Wick remembers: the way through the air that Pip's lessons go (lessons.js), as numbers.
 *
 * Each piece asks one question that has one answer, and the answer is what is being taught: a gap a little too wide for a run, with a wall beside it. So nobody has to be told whether they have got
 * it. Every distance here was measured with movement.js itself and is walked by tools/lessons.mjs, once with the thing that is being taught, which must get over, and once without, which must not.
 *
 * Metres, from O: north is -z, and y 0 is where you begin, thirty-seven metres over the well. Pure. */
import { box, prism } from "./world/brush.js";

export const UP = 37;
/* [x0, y0, z0, x1, y1, z1], in the order you meet them. */
const B = (id, ...b) => ({ id, b });
export const PIECES = [
  B("start", -7, -1.2, -9, 7, 0, 8), B("ledge", -7, -1.2, -16, 7, 3.4, -9),
  B("kick", 4, 0.4, -31, 4.8, 9, -16), B("far", -9, 2.2, -34, 4, 3.4, -24),
  { id: "slope", ramp: [[-34, 3.4], [-62, -3.6], [-62, -4.8], [-34, 2.2]], x: [-5, 4] }, B("lip", -5, -4.8, -63, 4, -3.6, -62), B("landing", -6, -6.4, -82, 6, -5.2, -70),
  B("ride", 5, -13.5, -96, 5.8, 0.5, -77), B("ridden", -7, -12.4, -106, 6, -11.2, -92),
  B("stone", -1.1, -1.3, -118, 1.1, 0.9, -116), B("swung", -7, -12.4, -141, 7, -11.2, -128),
  B("dashed", -7, -13.6, -166, 7, -12.4, -151),
  B("tower", -7, -13.6, -177, 7, 0.9, -166),
  B("drifted", 41, -13.7, -179, 57, -12.5, -162)
];
/** Hoops to fly through, and how wide they are. */
export const HOOPS = [[47, -18.2, -128], [37, -21.7, -86], [20, -25.2, -44]], HOOP = 5.5;
/** Where you stand to begin each part, and which way you look: where you are put back to, as well. */
export const FROM = { climb: [0, 0, 5, 0], kick: [1.5, 3.4, -10, 0], slide: [-0.5, 3.4, -29, 0], ride: [3, -5.2, -71.5, 0], tether: [0, -11.2, -98, 0], dash: [0, -11.2, -131, 0], launch: [0, -12.4, -154, 0], super: [0, -12.4, -159, 0], drift: [0, 0.9, -171.5, -Math.PI / 2], wings: [49, -12.5, -174, Math.PI] };
/** The bodies of it, moved to where it hangs. ox, oy, oz: O. */
export const brushes = (ox, oy, oz) => PIECES.map((p) => Object.assign(p.ramp ? prism(p.ramp.map(([z, y]) => [oz + z, oy + y]), "x", ox + p.x[0], ox + p.x[1], { kind: "floor" }) : box(ox + p.b[0], oy + p.b[1], oz + p.b[2], ox + p.b[3], oy + p.b[4], oz + p.b[5], { kind: "floor" }), { memory: p.id }));
/** Is (x, y, z), counted from O, on top of that piece? */
export function on(id, x, y, z) { const p = PIECES.find((q) => q.id === id).b; return x > p[0] - 0.4 && x < p[3] + 0.4 && z > p[2] - 0.4 && z < p[5] + 0.4 && Math.abs(y - p[4]) < 0.35; }
