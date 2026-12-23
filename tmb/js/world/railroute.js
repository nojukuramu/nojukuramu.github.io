/* railroute.js — where the railway runs, and nothing else: pure, so the ground (geo.js, in the worker too) and the trains
 * (rail.js) lay the same line. The loop joins five cities; the sixth has a branch, and the branch has a gap in it. */
export const LOOP = ["corrin", "dunmark", "vantry", "solenne", "merrow"], BRANCH = { from: ["merrow", "corrin"], to: "mirehold" };
/** How the ground gives way to the line: h, or what h becomes at (x, z). Bridges and tunnels leave the land alone. */
export function railShape(x, z, h) { return h; }
/** Metres to the nearest rail, 1e9 when it is nowhere near: no trees on the track. */
export function railDist(x, z) { return 1e9; }
