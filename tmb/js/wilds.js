/* wilds.js — where the systems of the wild plug in: gathering, dens, the World Tree, the castle in the sky, the railway, what people left behind, whoever is about, what is locked, and what is grazing.
 *
 * main.js knows this file and nothing behind it. Each system is a module in LIST that may export any of:
 *   init(world)          once, before the first step
 *   update(dt, me)       every step in play (dt 0 while paused is not sent)
 *   contacts(world, me)  after each player movement tick
 *   far(dt)              every frame in every mode, for what is seen from miles off
 *   handy(me)            the nearest thing here to press E on: { d, label, icon?, go() } or null
 *   marks()              for map and compass: [{ x, z, name, kind }]
 *   busy()               is there more of it to put up round here?
 *   clear()              leaving a world: put everything away
 * One that will not load is left out, and the rest of the game goes on. Said on the bus, for anybody:
 *   "gathered" (key, n, x, y, z)   "denFound" (site)   "denCleared" (site, cls)   "wonder" (id, what) */
import { S, emit } from "./state.js";

const LIST = ["./world/water.js", "./gather.js", "./nests.js", "./world/tree.js", "./world/castle.js", "./world/rail.js", "./giants.js", "./caches.js", "./encounters.js", "./puzzles.js", "./fauna.js", "./scholars.js", "./world/seals.js", "./memory.js", "./show.js", "./lessons.js"], on = [];
const each = (k, ...a) => { for (const m of on) if (m[k]) try { m[k](...a); } catch (e) { if (!m.broken) { m.broken = 1; console.error("[tmb] wilds", m.id, e); } } };
export async function init(world) { for (const p of LIST) import(p).catch(() => {}); /* all asked for together, and taken in order */ for (const p of LIST) { try { const m = await import(p), w = { id: p, broken: 0 }; for (const k of ["init", "update", "contacts", "far", "handy", "marks", "clear", "busy"]) w[k] = m[k]; on.push(w); } catch (e) { console.warn("[tmb] without", p, e.message); } } each("init", world); }
export const contacts = (world, me) => each("contacts", world, me);
export const update = (dt) => { if (S.me && dt) each("update", dt, S.me); }, far = (dt) => each("far", dt), clear = () => each("clear");
export function handy(me) { let best = null; for (const m of on) if (m.handy) { const h = m.handy(me); if (h && (!best || h.d < best.d)) best = h; } return best && { t: "wild", d: best.d, label: best.label, icon: best.icon, go: best.go }; }
export const marks = () => on.flatMap((m) => (m.marks ? m.marks() || [] : []));
/** Has any of them more to put up round here? */
export const busy = () => on.some((m) => m.busy && !m.broken && (S.mode === "play" || m.far) && m.busy()); void emit;
