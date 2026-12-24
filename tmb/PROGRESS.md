# Where the work stands

Working notes for whoever carries on; delete this file when the round is finished.
Branch only: none of this round has been merged. The full browser and co-op tests pass.

## Finished, and tried in the running game by script
- **Land**: landforms near and far (`world/shapes.js`), about 1% of the land empty, map picture redrawn.
- **Water**: 49 hill streams, 311 falls (12 named), surf, river current (`streams.js`, `water.js`, `sea.js`).
- **Railway**: loop Corrin, Dunmark, Vantry, Solenne, Merrow; broken spur to Mirehold; paid seat, stowaway, cinematic ride.
- **Gathering and crafting**: 65 materials, each with a source and a use (`tools/materials.mjs`), pot, anvil, needle, inkwell.
- **Nests**: 68, every rank E to S, cleared by chance and by guild quest.
- **World Tree** (`world/tree.js`): walked in, up the great root, out; updraft to the first bough; boss, reward, way home.
- **Floating castle** (`world/castle.js`): wind up, walked to the roof, dragon, reward, survivable fall.

- **Shacks** (`world/shacks.js`, `world/shackyard.js`): 56 rooms, 56 outlines and yards; `tools/shack-check.mjs` walks into every one.
- **Story chests** (`strewn.js` where, `scenes.js` what, `caches.js` opening): 54 scenes and 4 long trails, 92% of land squares; `tools/caches.mjs`.
- **Puzzles** (`riddles.js` logic, `knots.js` where, `puzzles.js` shown): 19 kinds, about 1,040 on the map, saved in `hero.knots`; `tools/riddles.mjs`.
- **Wild animals** (`quarry.js` who, `fauna.js` lives, `gaits.js` poses, `tools/bake-fauna.py` shapes): 22 kinds, 13 rare ones, 12 new materials, 8 dishes, one set; local to each player. About 0.07 ms a step.
- **Mana after it is made** (`magic/nature.js`, `magic/ley.js`, `magic/react.js`, MAGIC.md sections 8 to 12): temperature, weather, mixing, puddles, ice, land mana, the rooms inside a body and in things, the door both ways; signs Tie, Shatter, Turn. Checked in `tools/validate.js`.
- **Academies** (`world/academies.js`, `world/academia.js`, `scholars.js`): three, 14 books each, classes, lessons cast for real. The older sites did not move. `tools/walk-check.mjs` walks to every book.
- **Graphics round** (`lod.js`, `gfx.js`, `paint.js`): lighter far figures, soft corners, mirrored water, smoothing on Low.
- **Monsters over the wire**: what a creature is doing travels with it; `tools/mp-e2e.js` and `--wilds` cover it. A hundred at once cost 1.3 ms a step.
- **Railway ends, touch**: Mirehold and the trestle, the favour from end to end, night lamps, phone layouts.

## Left
- Nobody has tried it by hand: how hard the puzzles feel, the sounds by ear, a real phone, a real graphics card.
- Planning the streams takes about 170 ms at the start; Potato draws up to 7% more triangles than the round before.

## How the owner wants it run
One helper at most. Everything on this branch until they say merge. No pull request unless asked.
