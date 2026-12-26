/* clock.js — real time in, a whole number of fixed ticks out.
 * makeClock is lifted unchanged from Hacks (hacks/js/clock.js): it is the contract movement.js is written against. makeBeat is this game's.
 *
 * The game never advances by "one frame". Each frame reports how much real
 * time passed (its delta), that time is banked, and the simulation is paid
 * out of the bank in fixed ticks (movement.js TICK, 1/64 s). Whatever is left
 * over, as a fraction of a tick, is how far between the last two ticks the
 * renderer should draw.
 *
 * That is stronger than scaling each step by delta time: a variable step
 * changes the answer (a jump is a few centimetres higher at 30 fps than at
 * 240 with a naive Euler step, and a bunny hop's one-tick timing window
 * would change size). With a fixed step, 30, 60, 144 and 240 frames a second
 * produce the same ticks with the same numbers in them — tools/validate.js
 * runs the same movement through this clock at all four and compares.
 *
 * Pure. */

export function makeClock(tick, maxSteps) {
  let acc = 0;
  return {
    /**
     * Bank `dt` seconds and run `step(tick)` as many times as that pays for.
     * Returns how far into the next tick we are (0..1), for drawing between.
     * A stall longer than maxSteps ticks (a tab in the background, a
     * debugger) is forgiven rather than raced to catch up.
     */
    advance(dt, step) {
      acc += Math.max(0, Math.min(dt, 0.25));
      let n = 0;
      while (acc >= tick && n < maxSteps) { step(tick); acc -= tick; n++; }
      if (n === maxSteps && acc >= tick) acc = 0;
      return Math.min(1, acc / tick);
    },
    reset() { acc = 0; },
    get banked() { return acc; }
  };
}

/* The beat of the screen: V-Sync, as far as a page can have it. A browser already hands over whole pictures only, at the moments the screen turns over, so nothing here stops tearing: there is none.
 * What a page can still get wrong is time. It is told roughly when each turn was, sometimes a millisecond or three out, and it may want a picture on every turn of a fast screen and manage it on two in
 * three, which looks worse than one on every second. So: learn how long a turn is; call a picture that took nearly two of them two exactly; and on a fast screen that is not being kept up with,
 * draw on every second turn (or third), as long as that is still sixty a second or near it. Below that, uneven is better than slow, and gfx.js gives up sharpness instead. Pure. */
export function makeBeat() {
  const gaps = []; let before = 0, turn = 1 / 60, shown = 0, owed = 0, every = 1, late = 0, tryAt = 0, patience = 8;
  const learn = () => { const l = gaps.slice().sort((a, b) => a - b); turn = l[Math.floor(l.length * 0.2)] / 1000; };
  return {
    /** Every turn of the screen the page is told of, drawn on or not. */
    seen(now) { const d = now - before; before = now; if (d > 2 && d < 70) { gaps.push(d); if (gaps.length > 60) gaps.shift(); if (gaps.length > 20 && gaps.length % 10 === 0 || gaps.length === 60) learn(); } },
    /** Is this one to be drawn on? most: pictures a second, 0 for as many as there are. */
    due(now, most) {
      const step = Math.max(every, most ? Math.ceil(1 / turn / most - 0.15) : 1), n = Math.round((now - shown) / 1000 / turn); if (shown && n < step) return false;
      if (n < 12) { late += (Math.min(3, n / step - 1) - late) * 0.03; if (late > 0.18 && 1 / turn / (step + 1) > 55) { every = step + 1; late = 0; tryAt = now + patience * 1000; patience = Math.min(120, patience * 2); } else if (every > 1 && now > tryAt && late < 0.03) { every--; late = 0; } }
      shown = now; return true;
    },
    /** How long that picture was, in whole turns if it was near enough to them. What is shaved off is paid back, so that the clock on the wall and the one in the game agree. */
    even(dt) { const n = Math.max(1, Math.round(dt / turn)), w = n * turn; if (Math.abs(dt - w) > turn * 0.3 || n > 4) { const d = Math.max(0, dt + owed); owed = 0; return d; } owed += dt - w; if (Math.abs(owed) > turn * 0.5) { const d = w + owed; owed = 0; return d; } return w; },
    get turn() { return turn; }, get every() { return every; }
  };
}
