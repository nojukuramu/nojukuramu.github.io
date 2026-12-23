# The Magic Blades

A third-person fantasy sandbox where magic is something you write. A ring closes the sentence, a sigil says what, the signs
round it say how; an interpreter reads the drawing and hands plain physics to the world. There is no list of spells in the
code. There is a continent, twelve kilometres across, and a story lying on every part of it.

Plain JavaScript and three.js: no build step, no accounts, playable offline once installed, on a computer or a phone.

## The magic

[`MAGIC.md`](MAGIC.md) is the design, written before the interpreter: common and grand magics taken apart to find the
questions they all answer, six elements as physical facts, seven laws, and the circle's grammar. The game obeys it, and
`tools/validate.js` draws every page in [`js/magic/primer.js`](js/magic/primer.js) and checks the world does what the
document says.

- **Draw** freehand in the grimoire, or stamp. Or press T and draw on the air.
- **Outside or inside.** The same fire thrown is a fireball; shut in your arms it is strength; shut in a sword it is a sword
  that burns. *Release* and *Absorb* turn one into the other.
- **Mixtures are computed.** Fire and earth past 480° melt. Water and inverted fire freeze. Fire and air in balance are lightning.
- **Everything is real.** It has mass, falls, pushes, burns grass, freezes lakes you can walk on, and throws you when you throw it.
- **The figure and path pens** make any outline a form, and any line a flight.
- Inscribe circles on weapons, armour and skin, and have them run on a strike, a swing, a wound, or your last breath.

## You

No classes. Six tempers on a wheel ([`js/items.js`](js/items.js)): neighbours work together, opposites do not, and gear leans
you further the more you upgrade it. Dying drops what you wear and carry where you fell.

Movement is Hacks': slides, wall jumps, wall rides, climbs, mantles, the tether, and the held charge that launches you off
whatever you stand on. A cloak drifts; at +5, inscribed with air, or cut by Vantry, it opens into wings that fly by elytra rules.

## The world

[`js/world/geo.js`](js/world/geo.js) is a function, the same on every device: ranges, mesas, ravines, rivers and lakes, with
roads routed over the slopes and bridged. Six cities, each with its own shape and one thing only it can do
([`js/trade.js`](js/trade.js)):

| | Shape | Only there |
|---|---|---|
| Corrin | three rings on a hill | hot meals that last |
| Merrow | a canal city | best prices, a daily auction, ships |
| Vantry | islands over a chasm | wings, master bows |
| Dunmark | cut into a bowl of cliffs | upgrades past +7, reforging |
| Solenne | a white city in a lake | re-tempering, recovering what you lost |
| Mirehold | stilts under dead trees | night-ink tattoos, forged papers, forbidden pages |

Between them are about 440 smaller places. Every one has its own line or story ([`js/world/lore.js`](js/world/lore.js)), some
of them parts of longer ones.

## Two players

One of you shares a six-letter code, the other types it. No rooms, no list. A public signalling service introduces the two
browsers and steps aside; after that only your name, look, position and magic pass between you.

## Checks

```
node tools/validate.js           # magic, movement, balance, the continent; --shell rewrites sw.js's file list
node tools/e2e.js                # the game in Chromium
node tools/mp-e2e.js             # two browsers sharing a code
```

`window.TMB_VERSION` in `index.html` and `CACHE` in `sw.js` carry one number; raising both publishes an update.

Scans and fonts: [`assets/textures/CREDITS.md`](assets/textures/CREDITS.md). Sounds: [`assets/sounds/CREDITS.md`](assets/sounds/CREDITS.md).
