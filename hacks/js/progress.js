/* progress.js — the ledger of what is being fetched or built.
 *
 * Models and textures each used to keep their own count, which could say how
 * far along loading was but not what it was doing, or what had failed. Now
 * whoever fetches or builds something writes it here, and the loading screen
 * (loader.js) reads it. Nothing here knows about the page. */

const jobs = [];

/**
 * Something has started. `verb` is what the screen says ("loading textures"),
 * `name` the thing itself. Returns the two ways it can end; only the first
 * one called counts.
 */
export function begin(verb, name) {
  const job = { verb, name, state: "busy" };
  jobs.push(job);
  const end = (state) => () => { if (job.state === "busy") job.state = state; };
  return { done: end("done"), fail: end("lost") };
}

/** Where things stand: how many, how many over (either way), the oldest still going, and the names of the lost. */
export function status() {
  let settled = 0, now = null;
  const lost = [];
  for (const j of jobs) {
    if (j.state === "busy") { now = now || j; continue; }
    settled++;
    if (j.state === "lost") lost.push(j.name);
  }
  return { total: jobs.length, settled, now, lost };
}
