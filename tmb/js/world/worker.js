/* worker.js — a second pair of hands: works out pieces of the continent off the main thread. */
import { JOBS } from "./tiles.js";
onmessage = (e) => {
  const { id, job, a, b } = e.data, r = JOBS[job](a, b), move = [];
  for (const k in r) if (r[k] && r[k].buffer) move.push(r[k].buffer);
  postMessage({ id, r }, move);
};
postMessage({ ready: true });
