# Where the work stands

Paused on 2026-12-23. Working notes for whoever carries on; delete this file when the round is finished.
Branch only: none of this round has been merged, and the whole game has not had a full browser test since it began.

## Finished, and tried in the running game by script
- **Land**: landforms near and far (`world/shapes.js`), about 1% of the land empty, map picture redrawn.
- **Water**: 49 hill streams, 311 falls (12 named), surf, river current (`streams.js`, `water.js`, `sea.js`).
- **Railway**: loop Corrin, Dunmark, Vantry, Solenne, Merrow; broken spur to Mirehold; paid seat, stowaway, cinematic ride.
- **Gathering and crafting**: 53 materials, each with a source and a use (`tools/materials.mjs`), pot, anvil, needle, inkwell.
- **Nests**: 68, every rank E to S, cleared by chance and by guild quest.
- **World Tree** (`world/tree.js`): walked in, up the great root, out; updraft to the first bough; boss, reward, way home.
- **Floating castle** (`world/castle.js`): wind up, walked to the roof, dragon, reward, survivable fall.

## Partly done
- **Monsters**: every kind has a sculpted body, group fighting, bosses with phases. The builder was stopped while doing
  co-op notes and small fixes; `poseCode` and `setPose` in `foes.js` are written, and nothing in `net.js` calls them yet. No final report, so
  no measured cost of a host of 40 with a swarm of 60 is on record here.
- **Shacks** (`world/shacks.js`): all 56 build (about 3,000 triangles each). Pictures of the first four realms were looked at.
  To do: look at lumen, dusk and scar; the outsides are too alike (vary shape, size, porches, extensions, rot);
  walk through the doors; The Unposted Watch and the shut or sunken ones need checking; stand them on real ground.

## Not started
- **Story chests** (`caches.js`): wordless scenes with a chest or bag, all over the map, 45 or more kinds.

## Then
1. `node tools/validate.js --shell`, `tools/walk-check.mjs`, `tools/e2e.js` parts 1 and 2 (without `--shots`), `tools/mp-e2e`.
2. Co-op: nests, trains, tree and castle with a guest.
3. Rebake the map (`tools/bake-map.mjs`): dens changed after the last bake.
4. Known loose ends: Potato triangles up to 7% over the last round; the shore line on Potato hardly moves; far buttes look
   like pyramids; planning the streams takes about 170 ms; train lamps do not light what is round them; never tried:
   real phones and graphics cards, sound by ear, touch controls on the new pages, the favour at the broken railway.

## How the owner wants it run
No more agents: the work is done one part at a time. Pause everything near 97% usage. Not a pull request unless asked.
