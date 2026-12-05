# Idle Falling — an endless fall through boxes

A ball falls down a shaft that never ends. Every box in it carries a number of lives, written on
its face. A hit that empties a box breaks it, and the ball carries straight on through; a hit that
does not bounces the ball back up for another go. The shaft gets tougher row by row, forever, and
the ball gets stronger to match — with gold, with a draft of abilities and perks on every level,
and with the cores a rebirth pays.

In 3D with Three.js, lit by the ball itself: it is the only warm light down there. Six biomes of
real CC0 surfaces, real recordings for every material a box can be made of, and a score generated
on a sampled piano and cello. Plain ES modules, no build step. Plays offline once opened.

## Running it

Serve the folder (`npx http-server idle_falling` or any static server) and open it.

| Check | Command |
|-------|---------|
| Static and behaviour checks (86) | `node tools/validate.js` |
| The game in a real browser, every screen shape (30) | `node tools/e2e.js [--shots dir]` |

`validate.js` ends by letting an autopilot fall for twenty minutes three times — a first run, one
after a rebirth, and a veteran's — and prints how deep each got.

## How it plays

**The one rule.** A box that breaks does not bounce the ball. That is the whole pacing of the
game: while the ball outguns the shaft it pours downward, and when the shaft catches up it starts
bouncing and chipping — and earning — until an upgrade tips it back over. Nobody has to be told when
to upgrade; the ball slowing down says it.

**Gold** is paid as damage lands: a share with every hit, the rest when the box breaks. So a ball
sat on something it cannot break yet is still earning toward the upgrade that will — in an idle
game, a stall that earns nothing is a stall forever (`validate.js` checks it).

**Upgrades** (gold, this run): Power (doubles every tenth level — the milestone is what keeps damage
bought with gold in step with life that multiplies by the row), Weight (more hits a second), Edge
(crits), Greed, Drones, Splash. ×1, ×10 or Max.

**Level-ups.** Breaking boxes fills the experience bar; every level is a draft of three cards. Six
**abilities** you tap (or let cast themselves): Meteor, Overcharge, Chain Lightning, Shockwave,
Split, Drill Beam — hold up to four, each to level 5. Twelve **perks**: Heavy Core, Lucky, Brutal,
Midas, Rubber Soul, Aftershock, Hot Streak, Quick Hands, Momentum, Scholar, Twin, Drill Tip.

**The shaft.** Boxes of whatever the biome is built from, stone with more life, iron deeper down,
TNT that takes its neighbours with it, gold boxes, crystal boxes that are a free level-up, ice in
the Frozen Throat. About every 100 m a **Seal** spans the whole shaft: no holes, a great deal of
life, a level-up behind it. Rows start with two holes and close up as you go; steering for a hole
is the one skill, and dragging (or the arrow keys) steers.

**Fever.** Breaking things quickly fills it; full is six seconds of double damage and double gold.

**Rebirth.** Past 200 m you can start again for **cores**, more than the depth alone would suggest.
Cores buy multipliers that never go away (Might ×1.5 a level, Wealth ×1.4), Instinct (abilities and
level-ups can play themselves), Head Start, Wisdom (a fourth card), Night Shift and Dense Core.
Every core ever earned adds 5% damage, spent or not.

**While away.** The fall pauses when the page closes, but gold keeps coming at a quarter of the rate
you were earning, for up to eight hours — worked out from the save's timestamp when you come back.

**Biomes.** Topsoil, the Catacombs, the Old Mine, the Frozen Throat, the Magma Veins, the Drowned
Sanctum — 250 m each — and then echoes of them, each stranger in its light.

**Balls.** Ember, Chrome, Marble, Gilded, Magma, Glass and Void, unlocked by depth.

## Graphics

| Setting | What it does |
|---------|--------------|
| Low | One pixel per CSS pixel, no bloom, no shadows, frosted glass, fewer particles |
| Medium | Bloom, more debris and dust |
| High | Shadows, glass that refracts (transmission), the 1k textures — fetched the first time, kept after |
| Ultra | Every pixel the screen has, 4× MSAA in the composer, 2k shadows, the most debris |
| Auto | Medium on a touch screen, High otherwise, and steps itself down if it cannot hold ~38 fps |

Plus switches for the life numbers on the boxes, screen shake and a frame-rate counter.

**Every screen.** The camera backs off until the shaft's full width fits a phone held upright, or
on a wide screen until about 15 m of shaft show top to bottom — with the cut face of the rock
filling the sides. The upgrades sheet sits at the foot of a phone and beside the shaft on a wide
screen, and the fall carries on while it is open. `e2e.js` checks a phone both ways up, a small
phone, a tablet, a laptop and an ultrawide.

## How it is built

| File | What it is |
|------|------------|
| [`js/sim.js`](js/sim.js) | the game: the ball, the shaft, damage, gold, the draft, abilities, rebirth. Pure — no DOM — so the validator imports it into Node |
| [`js/data.js`](js/data.js) | every table: biomes, boxes, upgrades, abilities, perks, cores, skins |
| [`js/render.js`](js/render.js) | the shaft in 3D, the overlay with every box's life, all the juice, the quality tiers |
| [`js/audio.js`](js/audio.js) | recordings by material with synthesised stand-ins, and the generated score |
| [`js/ui.js`](js/ui.js) | the HUD, the sheet, the draft, settings, rebirth, the away screen |
| [`js/main.js`](js/main.js) | input, the loop, the save, earnings while away, Auto quality, the service worker |
| [`js/topics.js`](js/topics.js) | the long explanations behind each (i) |
| [`js/fmt.js`](js/fmt.js) | 1.23K, 4.56Qa, 7.89e45 |
| `js/update.js`, `js/info.js`, `js/rng.js`, `js/icons.js`, `js/save.js`, `sw.js`, `vendor/` | lifted — see below |

**3D over a flat game.** `sim.js` is a 9 m wide shaft in metres, y down, and knows nothing of the
camera. Boxes are InstancedMeshes, one per surface, so a screen of them is a dozen draw calls, with
a per-instance colour for the hit flash and the darkening of a hurt box, and three instanced layers
of drawn cracks over boxes below 85%, 55% and 25%. Walls are six recycled chunks of 10 m, each
wearing the biome of its depth. The life numbers, damage numbers, banners and lightning are drawn
on a 2D canvas over the 3D one, projected from the world, so they stay crisp at any size.

**The shaft is a function of its seed.** A row's contents depend only on the run's seed and the
row's index, so a run restored from the save rebuilds the rows ahead exactly (checked), and the ball
wakes in the gap above the next whole row, never inside a box.

**Reused, not rewritten** (CLAUDE.md). `update.js`, `info.js`, `sw.js` and `rng.js` are Ballzooka's
— which are Bloomworks', Aeons', Hacks' and RouteCast's — with the version name and the reload
question changed. `vendor/` is Ballzooka's vendored three r160 and post-processing, plus Hacks'
RoomEnvironment for reflections. `render.js` keeps Ballzooka's renderer setup; the texture packing
(colour, OpenGL normal, ARM) and the HD swap are Longlight's; `audio.js` is Ballzooka's shape with
Longlight's loading and its sampled piano and cello. `icons.js`, `save.js`, `ui.js` and the CSS keep
Ballzooka's shapes. The validator and e2e harness are Ballzooka's, with this game's checks.

**Assets.** All CC0 and credited file by file in [`assets/textures/CREDITS.md`](assets/textures/CREDITS.md),
[`assets/sounds/CREDITS.md`](assets/sounds/CREDITS.md) and [`assets/music/CREDITS.md`](assets/music/CREDITS.md):
twelve Poly Haven surfaces and ambientCG's Lava004 (with its emission map) fetched for this game,
ambientCG's Ice003 from Longlight; ten recordings cut from BigSoundBank for this game, the rest lifted
from Hacks, Longlight and Last Flame; the piano and cello are Longlight's VSCO 2 samples.

**Auto-update.** The house pattern: the worker never calls `skipWaiting()` on install, answers
`"skip-waiting"` when the page asks, and the page checks on load, every 30 minutes, on return from
hidden and when the network comes back. A bar offers the reload; Settings shows the version and a
"Check for updates" button. The fall is saved first and resumes at the same depth.
`window.IF_VERSION` in `index.html` and the worker's `idle-falling-v<N>` cache name are one number,
and the validator refuses to let them drift — bumping it is what publishes an update.

**Privacy.** Everything is in localStorage and nowhere else. No network requests beyond the game's
own files.
