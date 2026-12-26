/* finds.js — where Magic Scripts and blank canvases turn up: in what is opened, in what is won, and on whoever was carrying them.
 *
 * One table of chances, so that how often magic is found can be read in one place. What rank it is goes by how bad the country is
 * (scripts.js rankFor), and it is something you have not had, for as long as there is such a thing. The six dragons are never found:
 * each is given with the Blade it was drawn for (story.js). */
import { hero, give, giveScript, owns } from "./hero.js"; import { on, emit } from "./state.js"; import { canvasOf } from "./items.js"; import { rankFor, findScript, rankOf, RANK, TAUGHT } from "./scripts.js"; import { clamp } from "./util.js";
const R = Math.random;
/** A script fit for country of this level, now. up: ranks above what it ought to be. */
export const found = (lvl, luck, up) => giveScript(findScript(clamp(rankFor(lvl, luck, R) + (up || 0), 0, 5), owns, R));
export const blank = (lvl, n) => give(canvasOf(clamp(Math.floor(lvl / 11 + R() * 1.3 - 0.4), 0, 4), n || 1));
/** Perhaps a script; failing that, half as likely again, something to write one on. */
export function chance(p, lvl, luck) { if (!hero) return; if (R() < p) return found(lvl, luck); if (R() < p * 1.5) blank(lvl, 1 + Math.floor(R() * 2)); }
/* What a chest is, is most of what is in it: nobody keeps a page in a crate. */
const BOX = { gilt: 0.8, chest: 0.3, lockbox: 0.34, satchel: 0.24, pack: 0.14, purse: 0.03, crate: 0.04, basket: 0.03 };
export const inBox = (k, lvl, hard) => chance((BOX[k] || 0.1) * (1 + hard * 0.25), lvl, Math.min(1, 0.2 + hard * 0.25));
export const inSeal = (lvl, h) => chance(0.34 + h * 0.13, lvl + h * 3, 0.4 + h * 0.3);
/** One of the pages the lessons are taught with, that you have not got and could nearly read. Whatever you fight may have picked one up off the road. */
export function common(p, lvl) { if (!hero || R() >= p) return; const l = TAUGHT.filter((k) => !owns(k) && RANK[rankOf(k)].lvl <= lvl + 1); if (l.length) return giveScript(l[Math.floor(R() * l.length)]); }
/** Off the fallen: leaders and Wardens carry them, now and then something that could cast, and once in a while anything at all. */
export function fallen(b) { if (b.boss || b.quest === "lesson" /* they keep getting up */) return; if (b.lord) return chance(0.9, b.lvl + 3, 1); const reads = b.K && b.K.moves && b.K.moves.some((m) => String(m[0]).startsWith("cast")); if (b.elite) chance(0.2, b.lvl, 0.6); else if (reads && R() < 0.035) found(b.lvl, 0); else common(0.045, b.lvl); }
on("denLooted", (p, c) => { if (!hero) return; chance(0.45 + c * 0.12, 6 + c * 8, 0.5 + c * 0.1); void p; });
on("ranked", () => { if (hero) { emit("say", "The guild keeps a cupboard of old pages for its own."); found(4 + hero.guild.rank * 8, 1); } });
