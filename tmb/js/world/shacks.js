/* shacks.js — the abandoned shacks at the ends of the land (geo.js, sites t:"shack"). A stub so that build.js can lean on
 * it: for now only the thing to be read there. S: build.js's Site, p: the site { story, a, realm, name, line }. */
export function buildShack(S, p, rnd) { void rnd; S.go(p.x, p.z, p.a); S.spot("book", 0, 0, 0, { lore: p.id, line: p.line }); }
