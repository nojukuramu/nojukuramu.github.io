/* topics.js — the long explanations, one place, opened from the small (i)
 * buttons beside the things they explain (CLAUDE.md: keep the interface
 * quiet). A body may be a function, so a sheet can show live numbers. */

import { BIOMES, BIOME_M, REBIRTH_MIN } from "./data.js";

export const TOPICS = {
  about: {
    title: "Idle Falling",
    body: `<p>A ball falls down an endless shaft. Every box it lands on loses life; the number on the box is how much is left. A box that runs out breaks, pays gold, and the ball goes straight on through it.</p>
      <p>The shaft never ends and never stops getting tougher. Gold buys upgrades, breaking boxes levels you up, and every level-up is a draft: a new <b>ability</b> or a <b>perk</b>. When the ball slows to a crawl, <b>rebirth</b> for cores that make every fall after it stronger.</p>
      <p>It plays itself. Drag (or use the arrow keys) to steer for a hole; tap the ability buttons, or let them cast themselves once you have Instinct.</p>
      <p>Surfaces from <b>Poly Haven</b> and <b>ambientCG</b>, sounds from <b>BigSoundBank</b> (Joseph Sardin) and <b>Kenney</b>, piano and cello from <b>VSCO 2</b> (Simon Dalzell, Versilian Studios) — all CC0. Credits are in the source.</p>`
  },
  shop: {
    title: "Upgrades",
    body: `<p>Bought with gold, kept until you rebirth.</p>
      <ul><li><b>Power</b> — damage per hit. Every tenth level doubles it, which is what lets it keep pace with a shaft that multiplies its boxes' life row by row.</li>
      <li><b>Weight</b> — stronger gravity. The ball comes back down sooner after each bounce, so it lands more hits a second.</li>
      <li><b>Edge</b> — the chance of a critical hit, for triple damage.</li>
      <li><b>Greed</b> — more gold from everything.</li>
      <li><b>Drones</b> — small balls that fall with you and hit for a third of your damage.</li>
      <li><b>Splash</b> — every hit also lands a share on the boxes beside it.</li></ul>
      <p>Gold is paid as damage lands — a share with every hit, the rest when a box breaks — so even a ball stuck on something it cannot break yet is still earning toward the upgrade that will.</p>`
  },
  draft: {
    title: "Level-ups",
    body: `<p>Breaking boxes fills the experience bar; every level is a draft — pick one card of three. <b>Crystal</b> boxes and broken <b>Seals</b> each give a free one.</p>
      <p><b>Abilities</b> are buttons with a cooldown — you can hold four. Picking one you have makes it stronger, up to level 5. <b>Perks</b> are passive and stack.</p>
      <p>Level-ups wait for you; the fall goes on while you decide. With Instinct you can let them pick themselves.</p>`
  },
  abilities: {
    title: "Abilities",
    body: `<ul><li><b>Meteor</b> — the ball dives straight down at full speed, hitting four times as hard, until it meets something it cannot break.</li>
      <li><b>Overcharge</b> — damage ×3 (and more with each level) for several seconds.</li>
      <li><b>Chain Lightning</b> — strikes the nearest boxes, more with each level.</li>
      <li><b>Shockwave</b> — a blast around the ball that throws it back up for another go.</li>
      <li><b>Split</b> — four more full-strength balls for a few seconds.</li>
      <li><b>Drill Beam</b> — burns down through the whole column under the ball.</li></ul>
      <p>Keys 1 to 4 cast them in order.</p>`
  },
  fever: {
    title: "Fever",
    body: `<p>Breaking boxes fills the Fever bar, and it drains slowly when you stop. When it fills, six seconds of double damage and double gold. A broken Seal fills it at once.</p>`
  },
  boxes: {
    title: "What is in the shaft",
    body: `<ul><li><b>Boxes</b> of whatever the biome is built from, and <b>stone</b> ones with more life and more gold.</li>
      <li><b>Iron</b>, deeper down: seven times the life, five times the gold.</li>
      <li><b>TNT</b> — fragile, and when it goes, so does everything near it.</li>
      <li><b>Gold</b> boxes pay twelve times over. <b>Crystal</b> boxes give a free level-up.</li>
      <li>About every 100 m a <b>Seal</b> spans the shaft: no holes, a great deal of life, and a level-up behind it.</li></ul>`
  },
  biomes: {
    title: "The shaft",
    body: () => `<p>Every ${BIOME_M} m the shaft changes:</p><ul>${BIOMES.map((b, i) => `<li><b>${b.name}</b> — from ${(i * BIOME_M).toLocaleString("en-US")} m</li>`).join("")}</ul><p>Past the Drowned Sanctum it begins again, each echo stranger in its light than the last.</p>`
  },
  rebirth: {
    title: "Rebirth",
    body: `<p>Once the ball has passed ${REBIRTH_MIN} m you can start again from the top for <b>cores</b>. The deeper the run went, the more — and it grows faster than the depth does.</p>
      <p>A rebirth resets the gold, the upgrades, the level and the abilities of the run. It keeps the cores, everything bought with them, your skins and your best depth. Every core you have ever earned also adds 5% damage, spent or not.</p>
      <p>When to do it: when the ball has slowed to a crawl and the next upgrade is a long way off. The first rebirth usually pays for itself within minutes.</p>`
  },
  away: {
    title: "While you were away",
    body: `<p>Close the game and the fall pauses where it is — but your gold keeps coming, at a quarter of the rate you were earning when you left (more with Night Shift), for up to eight hours.</p><p>It is worked out when you come back, from the save in this browser. Nothing runs in the background and nothing is sent anywhere.</p>`
  },
  quality: {
    title: "Graphics",
    body: `<ul><li><b>Low</b> — for an older phone: one pixel per screen pixel, no glow, no shadows, fewer particles.</li>
      <li><b>Medium</b> — adds the glow (bloom) and more debris.</li>
      <li><b>High</b> — adds shadows, glass that bends the light behind it, and the 1k textures (about 3 MB more, fetched the first time and kept).</li>
      <li><b>Ultra</b> — every pixel the screen has, smoothed edges, sharper shadows and the most debris.</li>
      <li><b>Auto</b> — Medium on a phone, High on a computer, and it steps down by itself if the game cannot hold a smooth frame rate.</li></ul>`
  },
  update: {
    title: "Updates",
    body: `<p>Idle Falling works offline once it has been opened. It checks for a new version when it opens, every half hour while open, and when the connection comes back. A new version waits until you choose to reload — your fall is saved first and picks up at the same depth.</p>`
  },
  privacy: {
    title: "Your progress",
    body: `<p>Everything — the fall, gold, cores, skins and settings — is kept in this browser's local storage and nowhere else. There are no accounts and nothing is sent anywhere. Clearing the site's data, or Erase below, starts over.</p>`
  }
};
