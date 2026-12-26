/* facilities.js — what a town has to offer, in one table: what each thing is called, its picture, its colour and what it is for.
 *
 * The big map, the round one, the compass, the seals over the roofs, the lamps at the doors and the fingerposts in the
 * squares all read this, so that a quill on violet is an inscriber wherever you meet it. Nothing here touches the page or
 * the scene: build.js runs under node too. */
import { PATHS } from "./ui/icons.js";

/** kind → name, icon, colour of the disc it is on, what you go there for. Every colour is dark enough for cream on it. */
export const FAC = {
  inn: { name: "Inn", icon: "bed", c: 0xb8651c, does: "A bed, a meal, and the use of the kitchen." },
  smith: { name: "Smith", icon: "hammer", c: 0x55606f, does: "Steel, upgrades, and the lend of an anvil." },
  shop: { name: "Trader", icon: "bag", c: 0x2f7a48, does: "Armour, bows, cloaks and draughts. Buys anything." },
  ink: { name: "Inscriber", icon: "quill", c: 0x5c46ac, does: "Magic Scripts and canvas, and pages drawn on gear or skin." },
  dye: { name: "Dye House", icon: "vat", c: 0x9a2f86, does: "Colour for clothes, armour and arms, and paint that glows." },
  healer: { name: "Healer", icon: "heal", c: 0xb23a62, does: "Mends you, and stops the rot." },
  guild: { name: "Guild", icon: "flag", c: 0xa8342c, does: "The board: take work, hand work in." },
  coach: { name: "Coach", icon: "coach", c: 0x1f7480, does: "Rides to towns you have already been to." },
  stone: { name: "Waystone", icon: "stone", c: 0x2b6cb0, does: "Touch it, then step between any two you have touched." },
  station: { name: "Station", icon: "train", c: 0x3c3a44, does: "The train. Read the board on the platform." },
  book: { name: "Library", icon: "book", c: 0x7a3c74, does: "Books on magic, free to read." }
};
export const KINDS = Object.keys(FAC);
const ROLE = { inn: "inn", smith: "smith", shop: "shop", ink: "ink", dye: "dye", healer: "healer", clerk: "guild", coach: "coach", waystone: "stone" };
/** What the spots of a place (build.js) come to: [{ k, s }]. A library is a hundred books and one door, so it is told once. */
export function facsOf(spots) {
  const o = []; for (const s of spots) if (ROLE[s.role]) o.push({ k: ROLE[s.role], s });
  const books = spots.filter((s) => s.role === "tome"); if (books.length > 5) { const x = books.reduce((a, s) => a + s.x, 0) / books.length, z = books.reduce((a, s) => a + s.z, 0) / books.length; o.push({ k: "book", s: books.slice().sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0] }); }
  return o;
}

/* An icon as strokes, for whatever is carved and not printed. The icons are SVG paths; the world wants short straight
   lines from -1 to 1 with y down, as signs.js has them, and there is no page to ask for them under node. */
const known = {};
export function strokesOf(name) {
  if (known[name]) return known[name]; const d = PATHS[name], out = []; let cur = null, x = 0, y = 0, sx = 0, sy = 0, cx = 0, cy = 0, last = "";
  const to = (a, b) => { x = a; y = b; if (!cur) out.push((cur = [])); cur.push([(a - 12) / 12, (b - 12) / 12]); }, start = () => { if (!cur) { out.push((cur = [[(x - 12) / 12, (y - 12) / 12]])); } };
  const cubic = (a, b, c, e, X, Y) => { start(); const x0 = x, y0 = y, n = 5; for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; to(u * u * u * x0 + 3 * u * u * t * a + 3 * u * t * t * c + t * t * t * X, u * u * u * y0 + 3 * u * u * t * b + 3 * u * t * t * e + t * t * t * Y); } cx = c; cy = e; };
  const arc = (r, big, sweep, X, Y) => { start(); const dx = (x - X) / 2, dy = (y - Y) / 2, q = dx * dx + dy * dy; if (!q) return; r = Math.max(r, Math.sqrt(q)); const f = (big === sweep ? -1 : 1) * Math.sqrt(Math.max(0, r * r / q - 1)), mx = f * dy + (x + X) / 2, my = -f * dx + (y + Y) / 2, a = Math.atan2(y - my, x - mx); let da = Math.atan2(Y - my, X - mx) - a; if (sweep && da < 0) da += Math.PI * 2; if (!sweep && da > 0) da -= Math.PI * 2; const n = Math.max(2, Math.ceil(Math.abs(da) / 0.7)); for (let i = 1; i <= n; i++) to(mx + Math.cos(a + da * i / n) * r, my + Math.sin(a + da * i / n) * r); };
  for (const m of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    let c = m[1]; const v = (m[2].match(/-?(?:\d+\.?\d*|\.\d+)/g) || []).map(Number); if (/z/i.test(c)) { start(); to(sx, sy); cur = null; last = "z"; continue; }
    for (let i = 0; i < v.length;) {
      const R = c >= "a", ox = R ? x : 0, oy = R ? y : 0, C = c.toUpperCase();
      if (C === "M") { cur = null; x = ox + v[i++]; y = oy + v[i++]; sx = x; sy = y; c = R ? "l" : "L"; }
      else if (C === "L") { start(); to(ox + v[i++], oy + v[i++]); } else if (C === "H") { start(); to(ox + v[i++], y); } else if (C === "V") { start(); to(x, oy + v[i++]); }
      else if (C === "C") { cubic(ox + v[i], oy + v[i + 1], ox + v[i + 2], oy + v[i + 3], ox + v[i + 4], oy + v[i + 5]); i += 6; } else if (C === "S") { const k = last === "C" || last === "S"; cubic(k ? 2 * x - cx : x, k ? 2 * y - cy : y, ox + v[i], oy + v[i + 1], ox + v[i + 2], oy + v[i + 3]); i += 4; }
      else if (C === "A") { arc(v[i], v[i + 3], v[i + 4], ox + v[i + 5], oy + v[i + 6]); i += 7; } else throw new Error("no pen for " + c + " in " + name);
      last = C;
    }
  }
  return (known[name] = out);
}
