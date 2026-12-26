/* gate.js — the launcher: before the game there is one question, whether this is the newest of it.
 *
 * It runs instead of main.js, and starts it. Three times it asks for the worker (sw.js, never from a cache: that is the browser's own rule), since a phone waking up often has no network for its first
 * second and one answer of "nothing new" from then is worth nothing. If there is something new the whole of it is fetched, with a bar that says how far, and the page starts again by itself: nobody is
 * in the middle of anything here, which is the one moment that is true, so this is the one place an update does not wait to be told (js/update.js, once you are playing, still asks first).
 *
 * What a page cannot do is be sure. With no network, a slow one, or a browser that keeps no worker, it says so and gives you the button, and the button always starts the game: a check must never be the
 * reason somebody cannot play. Shape from js/update.js; new here are the three goes, the bar, and the way out of it. */
const TIMES = 3, PATIENCE = 5000, STALL = 25000, KEY = "tmb:restarts", $ = (id) => document.getElementById(id), nap = (ms) => new Promise((r) => setTimeout(r, ms));
const line = $("loadLine"), bar = $("loadBar").firstElementChild, box = $("gate"), say = (t, k) => { line.textContent = t; if (k != null) bar.style.width = Math.round(k * 100) + "%"; };
const within = (p, ms) => Promise.race([p, nap(ms).then(() => { throw new Error("slow"); })]);
let started = false;
/** On into the game. main.js draws the same line and the same bar. */
function play() { if (started) return; started = true; box.hidden = true; say("Opening the book", 0); import("./main.js").catch((e) => { console.error(e); say("Something did not arrive: " + e.message); offer("Try again", () => location.reload()); }); }
function offer(text, go, more, then) { box.hidden = false; box.textContent = ""; for (const [t, f, c] of [[text, go, "go"], [more, then, ""]]) if (t) { const b = document.createElement("button"); b.textContent = t; b.className = c; b.onclick = f; box.append(b); } }
const again = () => { box.hidden = true; ask().catch(lost); };
const lost = (e) => { if (started) return; say(e && e.message === "stalled" ? "The new version is slow to arrive." : navigator.onLine === false ? "No network. The version you have will do." : "Could not check for updates.", 0); offer("Play", play, "Check again", again); };

/* The page is started again no more than twice in a row: a worker that will not hand over must not shut anybody in a circle. */
const tries = (v) => { try { if (v != null) sessionStorage.setItem(KEY, v); return +sessionStorage.getItem(KEY) || 0; } catch (e) { return 9; } };
function restart(reg) {
  if (tries() >= 2) { tries(0); return play(); } tries(tries() + 1); say("Starting again with the new version", 1); let gone = false; const off = () => { if (!gone) { gone = true; location.reload(); } };
  navigator.serviceWorker.addEventListener("controllerchange", off); reg.waiting.postMessage("skip-waiting"); setTimeout(off, 3000);
}
/** All of it here, or a reason why not. */
function arrive(reg) {
  return new Promise((done, fail) => {
    const w = reg.installing; if (!w) return reg.waiting ? done() : fail(new Error("gone")); let at = Date.now(); say("Downloading the new version", 0);
    const hear = (e) => { const d = e.data; if (d && d.kept) { at = Date.now(); say(`Downloading the new version, ${Math.floor(d.kept / d.of * 100)}%`, d.kept / d.of); } }, end = (f, v) => { clearInterval(t); navigator.serviceWorker.removeEventListener("message", hear); f(v); };
    const t = setInterval(() => { if (Date.now() - at > STALL) end(fail, new Error("stalled")); }, 1000); navigator.serviceWorker.addEventListener("message", hear); navigator.serviceWorker.startMessages();
    const look = () => { if (w.state === "installed") end(done); else if (w.state === "redundant") end(fail, new Error("gone")); }; w.addEventListener("statechange", look); look();
  });
}
async function ask() {
  say("Checking for updates", 0); const mine = !!navigator.serviceWorker.controller, reg = await within(navigator.serviceWorker.register("sw.js"), PATIENCE); if (!mine) return play(); /* the first visit is the newest there is, and is kept while you play */
  let answers = 0; for (let i = 0; i < TIMES && !reg.waiting && !reg.installing; i++) { say(`Checking for updates, ${i + 1} of ${TIMES}`, i / TIMES); if (i) await nap(250); try { await within(reg.update(), PATIENCE); answers++; } catch (e) { if (navigator.onLine === false) break; } }
  if (reg.installing) await arrive(reg); if (started) return; if (reg.waiting) return restart(reg); if (!answers) throw new Error("unanswered"); tries(0); say("Up to date", 1); play();
}
if (!("serviceWorker" in navigator) || !location.protocol.startsWith("http") || /[?&]nosw/.test(location.search)) play(); else ask().catch(lost);
