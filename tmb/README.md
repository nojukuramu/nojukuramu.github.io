# The Magic Blades

A third-person fantasy sandbox where magic is something you write. A ring closes the sentence, a sigil says what, the signs
round it say how; an interpreter reads the drawing and hands plain physics to the world. It has no list of spells, only
drawings, yours and other people's. There is a continent, twelve kilometres across, and a story lying on every part of it.

Plain JavaScript and three.js: no build step, no accounts, playable offline once installed, on a computer or a phone.

## Touch layouts

Choose **Pause → Layout** or **Settings → Controls**. Finger Thumb keeps both hands under your right thumb.
3 Finger Claw moves the main hand to your left index finger. 4 Finger Claw also moves the off hand to your
right index finger. Each preset remembers its own button placements for portrait and landscape.

## The magic

[`MAGIC.md`](MAGIC.md) is the design, written before the interpreter: common and grand magics taken apart to find the
questions they all answer, six elements as physical facts, eight laws, and the circle's grammar. The game obeys it, and
`tools/validate.js` draws every page in [`js/magic/primer.js`](js/magic/primer.js) and checks the world does what the
document says.

- **Draw** by hand in the grimoire, with a compass and a ruler to draw against and nothing that draws for you: your own lines stay on the page, tidied but still leaning the way you drew them, and how true they are counts ([`js/magic/hand.js`](js/magic/hand.js)). The page can fill the screen, and be brought nearer, dragged about and fitted back (two fingers, the wheel, or the buttons; F, +, - and 0 on a keyboard). It goes on a blank canvas: bought, found or stretched yourself, and the better it is the more it holds. Or press T and draw on the air, which keeps nothing, with the same two tools.
- **Magic Scripts**, some seventy-five of them, ranked E to S, each with an author, a story ([`js/scripts.js`](js/scripts.js)) and that author's own hand, good or bad ([`js/magic/scribes.js`](js/magic/scribes.js)): other people's circles, found in chests, behind sealed things, in hoards and in the backs of books, or given ([`js/finds.js`](js/finds.js)). They are items. Their lines are locked in the cloth, and the stronger one is the more its ink has faded. The physics of that is [MAGIC.md, section 14](MAGIC.md). The six dragons come with the six Blades.
- **Outside or inside.** The same fire thrown is a fireball; shut in your arms it is strength; shut in a sword it is a sword
  that burns. *Release* and *Absorb* turn one into the other.
- **Mixtures are computed.** Fire and earth past 480° melt. Water and inverted fire freeze. Fire and air in balance are lightning.
- **It goes on being matter.** What you made has its own temperature. Rain crusts lava, a hot place melts an ice wall, water thrown on the snow arrives as ice, and lightning goes through the whole puddle ([`js/magic/nature.js`](js/magic/nature.js)).
- **What you shut inside you works too**: water inside is spent against fire, fire beside air is a little lightning, and more than you can hold sets about *you*. A ring joined to it waits in there, and asks whether you have been struck; one with nothing in it moves what is left to your boots, or your blade, by where it hangs on the page, for the page is you. Barrels and boulders have an inside as well. Boots, coats and blades have a room each; a filled blade cuts spells out of the air, and *Absorb* and *Release* carry magic in, out and across.
- **Two spells that touch are poured together**, whoever cast them, by the same sum as on the page.
- **Great magic is a chain and not a big ring.** A ring joined to another begins where that one ends; one with no sigil goes on with whatever is left of it, so a rolling stone can stand up as a wall; one drawn inside another is carried in it. The grimoire draws a thread between them ([MAGIC.md, section 5](MAGIC.md)).
- **The weather is mana physics too.** There is no spell for rain. Warm the low air, give it water, chill what has gone up, in that order, and it rains. Dry a cloud, or blow it off, and the sky opens. Charge it, and it strikes whoever stands highest. The land up the wind goes without ([`js/magic/aloft.js`](js/magic/aloft.js), [section 17](MAGIC.md)).
- **The land leans.** Water is cheap by a lake and dark is cheap at night; casting draws a place down for a couple of minutes ([`js/magic/ley.js`](js/magic/ley.js)).
- **Everything is real.** It has mass, falls, pushes, burns grass, freezes lakes you can walk on, and throws you when you throw it.
- **The figure and path pens** make any outline a form, and any line a flight. With *Wall* your outline stands up, doorway and all; with *Pillar* it is a floor-plan that rises, with *Mist* a moat; and a line left open leaves a way in ([`js/magic/outline.js`](js/magic/outline.js)).
- **A bad hand is dangerous.** A crooked page may come apart, get away or go off in your hand, and the grimoire says how likely that is ([MAGIC.md, section 16](MAGIC.md)).
- Inscribe circles on weapons, armour and skin, and have them run on a strike, a swing, a wound, or your last breath.

## You

Two hands. Each has its own trigger, which does what the thing in it does: a sword strikes, a script is cast, a shield parries, a hook is thrown. A **wand** keeps three scripts and leaves the other hand free; a **staff** keeps six and wants both. Hold, pull towards one and let go, and it is cast there and then; a tap casts the last one again ([`js/focus.js`](js/focus.js), [`js/wheel.js`](js/wheel.js)). It is the same for a mouse, a thumb and a stick, and nothing slows down for it. Drag things about in the bag, or point at one and press 1 or 2 for a hand. Pick anything to read what it is, what it does and where it came from ([`js/tales.js`](js/tales.js)); work in the journal and on the board opens the same way ([`js/briefs.js`](js/briefs.js)).

**Equipment cast.** Beside the hands is a picture of each thing you wear. One with a circle on it is a button (1 to 9, or a wheel on a pad's RB), and pressing it says what is on it, whatever is in your hands.

**Every weapon its own way** ([`js/styles.js`](js/styles.js), [`js/combos.js`](js/combos.js)). Each is carried, stood behind and swung differently, and each has one thing nothing else does, on the off hand's trigger when that hand has nothing to say: an axe hooks people in, a glaive goes three times round, a hammer hits the ground and not you. Knives, sickles, greatsword, hammer, glaive and staff take both hands. A sword, axe, rapier or sceptre in each is a pair: the blows go from hand to hand, the off trigger is the left, and both together is a cross.

Touch a hand's place and what is in it is put away; **H** does both. Using a hand takes out what is in it on the same press, and when a fight is over everything goes away by itself.

You look like a man or a woman, and any hair, height and build goes with either. Under those there are seventy-six dials and a dozen colours, any colour at all ([`js/looks.js`](js/looks.js)): whole shapes and broad sliders first, then every part, from the bust and the length of a leg to the tilt of an eye, the ring inside the iris and the shape of the pupil. Choose from twenty hair options, then adjust length, volume, wave, side sweep, flare, fringe length and coloured tips. Each colour has swatches and accepts a hex value. It can all be changed later (Paused, How you look). How you carry yourself goes with it ([`js/manner.js`](js/manner.js)): a woman, a man and a child each walk, run, jump, crouch, cast and stand about in their own way, and so does everybody you pass. Left alone, you stretch, put a hand on a hip or hop on one leg; by a fire you warm your hands, by water you wash your face. Dogs, cats and cows can be stroked. A cloak is cloth ([`js/cape.js`](js/cape.js)).

**Bag → Gear → Wardrobe** lets you change the look of equipped clothing for free. Choose All worn to dress in one of ten sets or select Head, Body, Hands, Feet or Cloak to mix pieces. Only occupied slots appear. Each item keeps its look when you take it off. Original look removes the style from the selected pieces. Your dyes and painted details stay on top, and combat stats are unchanged.

![Ten wardrobe sets in the character renderer](docs/wardrobe.webp)

No classes. Each level gives three points for Vitality, Strength, Dexterity, Precision, Intellect or Spirit, and each of those raises its own few numbers (physical and magic damage, attack and cast speed, criticals, both defences, mana, stamina and more: `STATS` in [`js/items.js`](js/items.js)); the page says what the next point would do, and what you are turning into. Every weapon has a base attack speed, a beginner is slow with all of them, and spells follow the same rule. Under the attributes are six tempers on a wheel: neighbours work together, opposites do not, and gear leans
you further the more you upgrade it. Fifteen kinds of weapon, each with its own reach, pace and string of blows, a ring and a charm beside the armour, and most things do one small thing of their own besides ([`js/items.js`](js/items.js), `mods`). Every weapon was made by somebody ([`js/makers.js`](js/makers.js)): some signed, some left only a mark, and the six are Orsolay's. At an anvil you choose what yours is made of, how it is ground and drawn, what it is put out in, and what it is called. An axe is held as a sword is, so a new kind is a line in a table and a shape. Dying drops what you wear and carry where you fell.

Movement is Hacks': slides that carry on along any wall they meet, on the floor or jumped out of, wall jumps, wall rides, climbs, mantles, and the held charge that launches you off
whatever you stand on: on legs alone it is a better jump, and what makes it more is magic in your boots and whatever you cast while holding it ([MAGIC.md, section 15](MAGIC.md), [`js/magic/launch.js`](js/magic/launch.js)). A cloak drifts; at +5, inscribed with air, or cut by Vantry, it opens into wings that fly by elytra rules. A dash (F, or its button) is a burst any way you like, once on the ground and once in the air, for a little mana, and its speed is yours to keep: it runs down to your own pace, or goes with you into a jump, a slide or a wall; what would have hit you during it does not, gives the mana back, and leaves a gap for your next blow. A tether, for the off hand, pulls you to what it bites and costs mana and breath.

Jump almost straight into a steep wall and keep moving forward to climb. To kick away, release Jump and press it again while climbing or pulling up to a ledge. You can keep holding forward and steer sideways during the kick.

A tap of the launch button (or C) parries; only held for some two fifths of a second does it begin to gather for a launch. Whoever is stronger has their way, and what is shut in the steel counts: some of it makes an edge keener, some a blow heavier, and by that their weapon is cut or knocked away and an arrow or a spell goes back where it came from ([MAGIC.md, section 13](MAGIC.md)). One button strikes, and which blow it is depends on what your body is doing: six in a row standing, and others off a dash, a slide, a sprint, a wall, crouched, in the air and coming down. A string is struck from the feet, stop and go: one blow steps in, the next is planted and stops your run, the third lunges; wait a breath between two of them and the next press is a different blow (`FEET`, `WALK` and `HELD` in [`js/combos.js`](js/combos.js)).

A bow is held to draw and let go to shoot. Stand still at full draw and it steadies: further, flatter and harder. A circle said with the string back rides the arrow and goes off where it lands. Tapped, it has a string of its own, and other shots out of a dash, a slide, a sprint, a crouch, a wall and the air ([`js/archery.js`](js/archery.js)).

The camera comes nearer and goes further with two fingers. A tap of the eye (V, or R3) looks at whoever is in front of you; held, it locks the view between you and everybody after you, far enough back for the largest of them, until it is tapped again ([`js/camera.js`](js/camera.js)). Anything enormous is measured, wings and all, and the lens stands far enough back for the two of you, with its head below its own health bar, whether you hold it or it has only come for you.

**What flies about.** [`js/particles.js`](js/particles.js) walks it and [`js/vfx.js`](js/vfx.js) says what of, worked out from the substance ([`MAGIC.md`](MAGIC.md)) and not from a list. Settings, Spell particles says how many there may be, how much memory they may have, and how much of the screen they may cover; past that the big soft ones stop being born. Shapes with a body of their own, dragons and swords and what falls from the sky, are [`js/magic/forms.js`](js/magic/forms.js)'s.

**Writing.** You draw on the air, and to cast it the hand writes it out, with whatever is in it ([`js/magic/pen.js`](js/magic/pen.js)). A script only opens. What happens over there is reached for first, in a small ring of the caster's own, so that anybody can see whose it is ([`MAGIC.md`](MAGIC.md), law 9). For either the lens comes in close and goes on looking at whoever is held; with a giant it opens wider, so that all of it is still there (`close`, in [`js/camera.js`](js/camera.js)).

**Who a blow is for.** Whoever you hold, always. With nobody held it goes to whoever comes first of those in reach: the nearest, whoever has least health, or the smallest share of it (Settings, Fighting; [`js/target.js`](js/target.js)). A switch beside it makes a blow take hold of whoever it was for. The sword and the eye both ask there; add an order to `ORDER` and a line to `best`.

In a full screen the browser gives up its shortcuts, Ctrl+W among them, and a notice asks for one until it is had: large, then small at the edge (F11, the pause page, or a press; Settings, Comfort stops it). In a window the page refuses what it may, and leaving with Ctrl down is asked about ([`js/full.js`](js/full.js)).

Every key can be changed (Settings, Keys), a pad's buttons too, and on a phone every button and every piece of the hud can be moved, sized or hidden (all of it starts at a size taken from the height of the screen, `css/size.css`) (small, large or left-handed to start from). Whatever you are holding, the prompts are drawn for it ([`js/ui/prompts.js`](js/ui/prompts.js)).

Pip teaches it ([`js/lessons.js`](js/lessons.js); [`TUTORIAL.md`](TUTORIAL.md) is the why of it). At Wick there is one thing to learn: a circle drawn on the air goes off, and the same circle can be prepared on a page; and then you choose a weapon. The rest is a favour for the inscriber in Aldermill, *What Wick Remembers*: nine lessons in the low field north of the walls, along a course in the air made of what the village remembers ([`js/memory.js`](js/memory.js)), with a last fight at the end. Each pays with the scripts and gear it was taught with, and the scripts are also sold by inscribers and dropped by foes. The list of it, how to come by your own, and any chapter again are under Paused, Pip's lessons.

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

And three academies, each with a library you can walk into and read, classes going on, and a different idea of what magic is for
([`js/world/academies.js`](js/world/academies.js) builds them, [`js/world/academia.js`](js/world/academia.js) is what they know, [`js/scholars.js`](js/scholars.js) is what goes on there):

| | What it studies | Where |
|---|---|---|
| The Unbroken Ring | magic itself | the high country by the Mirror lake |
| The Whetted School | swords and magic | the foothills above Hob's Anvil |
| The Workaday Institute | ovens, drains, lamps, trains | between Corrin and Tansy Green |

The books are true: what they say about circles is what the game does.

Between them are about 440 smaller places. Every one has its own line or story ([`js/world/lore.js`](js/world/lore.js)), some
of them parts of longer ones.

**Walls.** Climbing, ledges, sliding along a wall, hanging from one or from a ceiling: hands and feet are put on real holds and stay on them ([`js/anim/hold.js`](js/anim/hold.js)). Winding up a launch on a wall turns the view straight out from it; any look of yours has the last word.

**Backs.** The trunk is a weight on a spring and not a box ([`js/anim/torso.js`](js/anim/torso.js)): it tips into each footfall and out of it, follows the hips a little late, feels every real bump, and leaves the head where it was looking. `node tools/torso.mjs` measures it against a real one.

**Clothes.** What hangs is cloth: a cloak ([`js/cape.js`](js/cape.js)), and every shirt tail, frock, tabard, coat, robe, wide sleeve and hood ([`js/drape.js`](js/drape.js)). It goes the way the wind goes, when the gust in the grass gets to you, streams behind a runner, fills in a fall, winds round in a turn and lies over the knees. One net carries all the layers, so a lining stays under its coat. What is cut close to the body stays close. `node tools/drape.mjs` asks it to do all that.

**Stairs.** Every flight in the world is built one way ([`js/world/stairs.js`](js/world/stairs.js)), and is gone up and down tread by tread by whoever it is, a child or a giant ([`js/anim/stairs.js`](js/anim/stairs.js)): every step at a walk, two at a time at a run, three at a sprint, and that is what says how fast. `node tools/stairs.mjs` measures it and films it; `node tools/stair-check.mjs` walks every one there is.

**How the great ones move.** [`js/heavy.js`](js/heavy.js): a dragon's feet are put down first, from the ground going by under it, and its legs bent to them, so it can crouch, lunge and rear over feet that stay; necks and tails get it joint by joint; a blow gathers, is thrown, and has to be picked up again. Two-legged giants have the same laid over people's movements. When a blow lands is still foes.js's: 0.4 of the way.

**Fighting something enormous.** Anything about three metres tall is solid to you ([`js/giants.js`](js/giants.js)): climb its leg, stand on its back, hang off its side with a lunge held. After a while it shivers, and then throws you, unless you are holding on. The ground round every Blade, the Scar and every den of rank D or worse is made for it too ([`js/world/arena.js`](js/world/arena.js)): a perch with stairs for whoever casts, a cleft to kick up between, a wall to ride, a needle to climb, a hump to slide off, and low cover. What is up on a perch is out of reach but not out of a rock's way.

### Out in it

- **The railway** runs a loop through Corrin, Dunmark, Vantry, Solenne and Merrow in real time, tunnels and bridges and all. Pay for a window seat or ride the roof. The branch to Mirehold is broken, and there is a reason.
- **Nests** of nine kinds, ranked E to S like the guild: cleared by paid notice or by walking into one. Hosts, swarms, pairs that fight as one, and dragons.
- **Gathering and making**: sixty-five materials, each with somewhere it comes from and something it is for. Pot, anvil, needle and inkwell.
- **Dye houses**, one in every town with a guild. Clothes, armour and arms can be dipped whole, done a part at a time, or painted by hand, front and back, on a sheet that is the thing itself ([`js/ui/dye.js`](js/ui/dye.js), [`js/coat.js`](js/coat.js)). Any colour is mixed out of five common pigments and salt ([`js/dyes.js`](js/dyes.js)); paint that glows wants glowmoss and amber too, which is dear. What you paint is kept, and a friend sees it. Dye repels mana, so a painted circle is only a picture ([MAGIC.md, section 14](MAGIC.md)); a page an inscriber draws on your gear is real, and shows on it, alight.
- **Animals**, twenty-two kinds, each where it would be: herds on the plains with their young, coveys in the grass, geese overhead, ibex where you cannot follow. They mind your noise and the wind. Most have one among them that hardly anybody has seen ([`js/quarry.js`](js/quarry.js) says who, [`js/fauna.js`](js/fauna.js) gives them their lives).
- **The World Tree** has a way in under its roots. **Caer Nod** is a castle, and it is up there somewhere.
- **Shacks** at the ends of the land, fifty-six of them, and in most squares of the map **something somebody left behind**: a chest or a bag, and round it what happened, with no words. Some want digging up, cutting down or thawing out.
- **People in the middle of something**, fifty kinds of it, anywhere from the blind end of an alley to country where nobody goes ([`js/meetings.js`](js/meetings.js) says who, where and what they say; [`js/encounters.js`](js/encounters.js) puts them up). Somebody with a story, a purse being stolen, a cow on trial, a queue for nothing, a patrol with more wolves than it wanted. Who is about changes every three hours of the day, and whoever you have met before comes round less. Fights go on without you; help, and you are paid.
- **Everybody finds their own way** ([`js/ways.js`](js/ways.js)): over stairs, bridges and quays, round stalls and walls. A crowd shares the finding of it: one map to a place, one way along a street, and a pack goes where its leader went. Children who get somewhere play tag there.
- **Your face** says what is going on ([`js/face.js`](js/face.js)), and **Pip** ([`js/pip.js`](js/pip.js)) keeps out of the picture.
- **Sealed things**, about a thousand, of nineteen kinds, and not a word of explanation on any of them ([`js/riddles.js`](js/riddles.js) thinks, [`js/puzzles.js`](js/puzzles.js) shows). Hand, blade, arrow or spell, all of them work. What you have opened, and what you left half done, is kept on this device.

## Two players

One of you shares a six-letter code, the other types it. No rooms, no list. A public signalling service introduces the two
browsers and steps aside; after that only your name, look, position and magic pass between you.

## How things are made

Models are code or sculpture; there is nothing drawn in a modelling program. Weapons ([`js/arms.js`](js/arms.js)), armour
([`js/people.js`](js/people.js)), buildings and props are written; beasts are cut out of a solid by `tools/bake-beasts.py` and
`tools/bake-fauna.py`. All of them are dressed from one array of surfaces ([`js/surfaces.js`](js/surfaces.js)): the land and its buildings, and nine that
were drawn for the game by `tools/bake-crafted.py`. Every inn, smith, shop, inscriber, dye house, healer, guild, coach, waystone, station and library has one picture and one colour ([`js/facilities.js`](js/facilities.js)), and
the maps, the compass, the lamps at the doors, the posts in the squares and the seals over the roofs ([`js/world/seals.js`](js/world/seals.js)) all take it from there. What is written on a sword, a cloak, a waystone or a golem is always the grimoire's own
signs ([`js/marks.js`](js/marks.js)), so whoever has learned to draw a circle can read them.

## How it looks

An anime background with drawn people in front of it, under a real sky, and never loud. The colours go through three hands: the film (`FILM` in [`js/paint.js`](js/paint.js)), the hour's and the land's
grade ([`js/world/sky.js`](js/world/sky.js)), and the look over both (`LOOK`): shade tinted and not merely darkened, the loudest colours hushed and skin let be.
Settings, Graphics, Colour grade has them. Open sky is what everybody gets: a film of its own with deep darks and a long shoulder, so that cloud and plaster never burn out (`clearFilm`), lit grass olive and the same grass teal in shade, blue that is azure and shade that is slate (`clearLook`). Fantasy is the softer, more violet one it had before, Faded legend is quieter still, Vivid is for those who want it.
The air takes blue first, as air does (`AIR`), so a hill some way off is blue before it is pale. `node tools/hues.mjs <folder>` photographs the same places at the same hours and measures their light and colour.
Far things lose their own colour to the air before they are hidden by it, and a softening glass lies over the bright parts, as it has over anime since there was film.

- **Surfaces** are painted, not photographed: stone, streets, walls, roofs, ground and bark by `tools/bake-painted.py`, leaves by `tools/bake-leaves.py`, steel and cloth by `tools/bake-crafted.py`. Each has its colour, relief, roughness, occlusion and whether it is metal, and is lit as a material (GGX), so rain makes a street shine. None of them shows its tile: turf, soil, rock and road jump to another part of the picture every few metres (`look` in [`js/surfaces.js`](js/surfaces.js)), and no picture has a patch in it lighter than the rest (`even` in `tools/bake-painted.py`).
- **Stone is never smooth**: wherever land is steep it is broken into buttresses, gullies and ledges and has rock standing out of it, by one rule and not a list of places (`broken` and `crags` in [`js/world/geo.js`](js/world/geo.js)); what hangs in the air has a torn underside, the same shape from the next valley as from under it (`hang` in [`js/mesh.js`](js/mesh.js)). It is all worked out when a thing is built, so it costs nothing after. `node tools/cliff-check.mjs` sees that no road, rail, town or puzzle was moved; `node tools/stone.mjs <folder>` photographs it.
- **Boulders and crags** are cut, chipped along their edges and worn (`wear` in [`js/world/shapes.js`](js/world/shapes.js)), then painted where they stand: beds, rain stains, lichen, and turf in the very colour of the ground round them climbing over the top and up the foot (`STONE_GLSL` in [`js/paint.js`](js/paint.js)). In snow it is snow.
- **Undergrowth** comes in drifts, one thing to a drift, and gathers round stones: spires of flowers in each land's own colours, long grass gone to seed, broad leaves (`undergrowth` in [`js/world/geo.js`](js/world/geo.js); the shapes are `small` in [`js/world/flora.js`](js/world/flora.js)). It is only to be looked at, and there is less of it on lower settings and on phones.
- **Trees** carry their leaves in shelves, wide flat boughs with sky between, three of each kind (`tree` in [`js/world/flora.js`](js/world/flora.js)), and the leaves are small.
- **Snow** has an edge: high up, each point of the ground is asked whether it is level enough to hold any (`LAND` in [`js/world/terrain.js`](js/world/terrain.js)), so it lies along the ledges and the rock between is bare.
- **People** are finished by what they are made of and never by where on a body it is, so it is right on any body the sliders can make: hair shines in a ring and is broken by its locks, cloth goes to a deeper dye in the shade, and plain cloth has a band at the hem and the cuffs by where it is on the pattern (`TRIM` and `STUFF` in [`js/body.js`](js/body.js)). `node tools/gallery.mjs <folder> folk` stands every sort of body and dress in a row.
- **Over the clothes** go two things of your own choosing, or nothing: one about the shoulders (half-cape, shoulder cape, long scarf) and one at the waist (side wrap, laced belt, travel rig). They are items like any other, in the slots `mantle` and `sash`: worn, taken off, bought, made at a needle, dyed and painted. You start in plain clothes with one of each in your bag. They are cut by asking the body how far out it is and let out with it (`over` in [`js/people.js`](js/people.js)), so they fit any proportions and lie over plate as over a shirt; a passer-by has whatever their colouring gives them, often none. `node tools/gallery.mjs <folder> over` shows every one, `folkrun` has everybody running.
- **Grass** grows in tufts, with a finer layer under it close by, a sheen the wind drives, and the sun through its tips; each land has a flower of its own ([`js/world/flora.js`](js/world/flora.js)).
- **You** are drawn finer than the country round you: a window of the picture, with you in it and everything in front of you, is taken again at up to two dots for each of the glass (`frameYou` in [`js/gfx.js`](js/gfx.js); Settings, Graphics, Your figure). Your eyes are worked out by the card and not painted (`EYE` in [`js/body.js`](js/body.js)).
- **Weather**, fourteen kinds at any hour, some likelier in one land than another: `KINDS` and `ODDS` in [`js/world/sky.js`](js/world/sky.js). Snow settles. Lamps and windows go by how dark it is and not by the clock.
- **Light in the air**: beams from the sun or the moon wherever something stands in their way, seen in fog, haze, woods and low sun, and a glow round lamps and spells ([`js/gfx.js`](js/gfx.js)).
- **Sound** is recordings ([`js/audio.js`](js/audio.js), laid together by `tools/bake-foley.py`): eight kinds of ground under a foot, what you wear moving on you, steel by its weight. A spell has three moments, the gathering, the letting go and the landing, each said by what it is made of, and a mixture is two of them at once.
- **Music**: one player in each land who is heard nowhere else ([`js/voices.js`](js/voices.js)), and other hands for the tune by night.

What was looked at: notes on miHoYo's talk about Genshin Impact's console pipeline ("fresh, bright, clean and anime-like"), Kuro Games on Wuthering Waves (grading strong enough to read as a filter,
and care for gradients) and its open country, measured: slate-teal darks, olive in the sun, lights that stop well short of white; Ghost of Tsushima's clumped grass and few plants to a place, how Genshin gives a region its own instruments and Breath of the Wild its silences, and 80.lv on painting stone.

## Bodies

Every movement in the game, drawn, acted or baked, a person's or a crane's, ends in [`js/anim`](js/anim/README.md), which knows nothing of the game and works on any skeleton: one nobody has described, it looks at and works out.

- **Anatomy**: each bone is a leg, a neck, a wing; each joint goes as far as that joint goes and no further.
- **Feet** are placed. Where the next one will land is worked out from how the animation has been walking, the ground there is tried, and the swing is bent to the best of it. One that is down stays where it is put. Pushed over, a body puts a foot where that would stop the fall.
- **Blows** land where they land: that part gives, slackens and comes back, and a hand goes to it.
- **Falling** is a body with muscles still trying: it stumbles, reaches for the ground, tucks its chin, and lies still, after which it costs nothing. Settings, Graphics, Ragdoll turns that off.

## How it stays smooth

Nothing heavy may happen while somebody is watching. These are the rules.

- **The curtain waits.** Before a scene is shown its first second is played in the dark (`rehearse` in [`js/main.js`](js/main.js)): houses up, people at their posts, every shader made, and a look each way so that the card has been sent it all. [`js/wardrobe.js`](js/wardrobe.js) holds up one of each thing that is not there yet, a wolf or a fireball, so that the first real one costs nothing. A shader once made is kept (`hold` in [`js/gfx.js`](js/gfx.js)).
- **All of a place, or none of it.** A town, or a ring of new country, is built and sent to the card out of sight, and comes into the picture in one frame (`group` in [`js/cull.js`](js/cull.js), `send` in [`js/gfx.js`](js/gfx.js)).
- **The next place is made while you watch this one.** Each shot of the telling has the one after it built behind it (`fetch` in [`js/world/terrain.js`](js/world/terrain.js) and [`js/world/towns.js`](js/world/towns.js)), and the cut stays dark until it is all there. The title does it for your last journey, and dying for your bed. Places you leave are kept for a while, whole.
- **What is behind a hill is not drawn**, nor what is smaller than a pixel ([`js/cull.js`](js/cull.js)): from a twentieth to a third of it, by the lie of the land.
- **One heavy thing to a frame.** Whoever builds something that can wait asks `turn()` in [`js/state.js`](js/state.js).
- **What will be wanted is fetched and made early.** `index.html` asks for every script and shape at the start (`--shell` writes that list too). While the title is up, the shaders for people, beasts and spells are begun one at a time, and the landforms are shaped. Behind the curtain a country's own monsters and the animals are sent to the card.
- **What moves is drawn where it is.** The world runs in ticks of 1/64 s and you are drawn between the last two (`place` in [`js/hero.js`](js/hero.js)); the camera follows that same place, near foes are posed for every picture, and the sun's picture is taken for each while you run. V-Sync (Settings, Graphics) counts time in whole turns of the screen (`makeBeat` in [`js/clock.js`](js/clock.js)).
- **What nobody sees costs nothing.** No bones for the hidden, no pictures behind a black curtain, thirty a second behind a page, and what never moves is not asked whether it has.
- **Long sums stop half way.** Towns, the shore and what is hidden in the grass are generators that do a few milliseconds a frame; sums with nothing to draw go to the worker.

### Our three.js

The engine is three.js r160 with fifty-five places changed, made from their source by [`tools/bake-three.mjs`](tools/bake-three.mjs); each change is written down with its reason in [`tools/three/patches.mjs`](tools/three/patches.mjs). It is baked like a texture is: the game itself still has no build step.

- **Many to a call.** A mesh that says `still = true` is kept in a shared page of memory with its neighbours, a third smaller, and all of one material are drawn at once ([`tools/three/arena.js`](tools/three/arena.js)). It must be baked where it stands: matrix the identity, not transparent, no `onBeforeRender`.
- **People go by together.** No two are alike, so what is one person's own (pose, dyes, tint, fade, how far the face is pulled) is written in a table on the card, and all their shapes, all different, are drawn in a few calls that look up whose each is ([`js/parade.js`](js/parade.js)). A portrait is still drawn alone.
- **Nothing is said twice.** Where a shape's numbers are, which texture is where, which shader a material wants on a house and on a tree: all of it was said again every picture, and is now remembered.
- **What stands still is left alone.** Bones that have not moved are not worked out, nor sent. `matrixWorldAutoUpdate = false` is really obeyed: under a stock scene it never is.
- **Only what is asked for is let out**, 529 KB for 670. A new `THREE.Something` in the game wants a new baking; `validate.js` says so.

By `tools/engine.mjs --ms`, in software and with the drawing left out: in a town, three quarters fewer calls to the card, and about half the processor's time for a picture with everybody moving. No shader can be shipped ready compiled: a browser takes only the text. What can be done about that is above.

What was looked at: MDN's WebGL best practices (compile in parallel, and never ask a card how it is getting on while it works) and three.js's `compile`, which has to be told the target that will really be drawn to; and, for leaving things out, three.js's forum on first-render hitches (it is the sending of shapes as much as the shaders) and on what one draw costs. Batching everything into one (`BatchedMesh`) was not taken: most of the world is already merged or instanced by the square, and is let go of by the square.

## Checks

```
node tools/validate.js           # magic, movement, balance, the continent; --shell syncs the cache version and file list
node tools/mana.mjs              # what follows what, the drawn shape and the sky (validate.js runs it too); --sky prints how each kind of day answers
node tools/e2e.js                # the game in Chromium
node tools/hues.mjs <folder>      # the country over your shoulder at every hour and in every land, and what its colours measure; --root for another copy, --grade, --preset
node tools/gallery.mjs <folder>   # every model photographed on contact sheets: arms, armour, beasts, fauna, forms, boxes…; --one "wolf,bear" for one from four sides
node tools/cuts.mjs              # every movement of a person cut short by every other: does a limb jump?
node tools/bodies.mjs            # everybody killed and struck: joints, rest and ground; --shots <folder> to look at them
node tools/steps.mjs             # where feet go on stairs, hills and rough ground, before and after
node tools/flinch.mjs            # the same for beasts and monsters, and tools/manners.mjs for townspeople
node tools/steel.mjs             # parries and strings of blows, against things that hit back
node tools/bow.mjs               # every shot, what rides the arrow, and the hand on the string; --shots <folder> to look at them
node tools/fluid.mjs              # do you shake on the screen as you run, at even frame rates and at uneven ones?
node tools/full.mjs               # whose keys are they? the full screen notice, the shortcuts refused, a phone, an iPhone; --shots <folder>
node tools/cursor.mjs             # is there a cursor on every page? each road to one walked with the pointer held, or asked for and not yet given
node tools/gate.mjs               # the launcher: nothing new, something new, no network, a download that stalls
node tools/smooth.mjs            # does it stand still? shaders made in view (none), and the worst frame after a curtain, in the open and in a fight
node tools/engine.mjs            # our three.js against theirs: the same pictures? how much less is asked? --ms how much faster
node tools/parade.mjs            # everybody drawn together against everybody drawn alone, nose to nose too; --bare as an old browser would
node tools/hidden.mjs            # does leaving things out leave anything out? the same picture with it and without, laid over one another
node tools/pace.mjs              # attack speed is the same pressed as held: every weapon, at several speeds of thumb
node tools/clash.mjs             # every action of yours begun in the middle of every other, with every weapon, and strings of them at random
node tools/lessons.mjs            # can Pip's lessons be done? each gap with what it teaches and without; then every chapter played. --sums for the first half, --part steel,feet
node tools/opening.mjs            # is the opening a film? who each shot is of is in it, the lens in the open, and nothing left behind however it is stopped. --shots folder, --size 844x390, --preset 0, --only wick
node tools/holds.mjs              # hands and feet on walls, edges and ceilings: do they hold, and hold still? --only still, --film file.mp4
node tools/hands.mjs              # two hands, wands and staffs, the wheel, equipment cast, pairs, and every weapon's special
node tools/holster.mjs            # hands put away and taken out: script, steel, shield, bow and tether, in a fight and after one
node tools/cloak.mjs              # does a cloak go through whoever wears it, what they have on, or what hangs on them? --all for every garment and weapon, --only "sprint|lean"
node tools/grips.mjs              # is a weapon held as somebody would: clear of the head, both hands on it, the edge leading? --all prints every answer
node tools/particles.mjs          # what flies about: how many, how many bytes, how long; every substance let go; and what a guard does to you. --part cost,look,brunt --shots folder
node tools/pen.mjs                # does the hand write what is written, with every kind of thing in it?
node tools/great.mjs              # are you and a giant both in the picture, do its feet stay put, and does a blow go to who it is for? --part see,feet,aim --only dragon --shots folder
node tools/gallery.mjs out film-dragon   # a giant's every movement, eight pictures to a row
node tools/giants.mjs             # is a giant somewhere you can go, and does what carries you (a titan, a train) carry you smoothly? --part train,shape,ride
node tools/climb.mjs              # climb entry angles, wall jumps, corners and overhangs at several tick rates
node tools/arenas.mjs             # every kind of standing stone, climbed, kicked and ridden; and all sixty-seven places that have them. --sums, --places 0/2
node tools/looks.mjs              # every dial at both ends: skin the right way out, eyes that shut, the page that sets them; --shots <folder> for a sheet of faces, --sums without a browser
node tools/dye.mjs                # mixing, the bill, every way of dyeing, and is what you paint where you painted it? --sums without a browser, --part page|look, --shots <folder>
node tools/pane.mjs               # are you drawn finer than the world, and is what is in front of you still in front of you?
node tools/mp-e2e.js             # two browsers sharing a code; --wilds meets them in a den, under the Tree, on the castle and by the trains
node tools/bake-plans.mjs         # after moving anything in a town: where every shop is and the shape of the streets, for the map
node tools/ways.mjs               # can the crowd walk every street it has been given?
node tools/crowd.mjs              # townspeople and children, turned for a while: in a wall, in the air, in each other? --root for a before and an after
node tools/pip.mjs                # is Pip ever in the way, does your face say what is happening, the close-ups in the bag; --part pip|face|bag, --shots <folder>
node tools/walk-check.mjs         # every gate to every shop, on foot; shack-check.mjs for the shacks
node tools/riddles.mjs            # every kind of sealed thing dealt and solved, and where they stand
node tools/caches.mjs build      # where things were left, and that each scene can be built
node tools/encounters.mjs         # who is met where, and how often, over the whole map (validate.js runs it too)
node tools/meet.mjs               # all of them met in a browser, talked to and fought beside; --part 1 to 4 side by side, --shots <folder>, --only "patrol,queue"
```

The picture can be drawn small and enlarged with FidelityFX Super Resolution 1 or Contrast Adaptive Sharpening, or only sharpened, and smoothed over time ([`js/taa.js`](js/taa.js)) (Settings, Graphics, Upscaling; [`js/fsr.js`](js/fsr.js)). All of that is off until it is asked for.

`window.TMB_VERSION` in `index.html` and `CACHE` in `sw.js` carry one number; raising both publishes an update. The launcher ([`js/gate.js`](js/gate.js)) looks for one three times before the game starts, and there, where nobody is in the middle of anything, fetches it and starts again by itself; once you are playing it is only offered.

Textures and fonts: [`assets/textures/CREDITS.md`](assets/textures/CREDITS.md). Sounds: [`assets/sounds/CREDITS.md`](assets/sounds/CREDITS.md).


## Releasing an update

Increment `TMB_VERSION` in `index.html` once per release merge, starting from the version on main.
Run `node tools/validate.js --shell` to copy the version into `sw.js` and refresh the offline file list.
Include both files in the merge. Changes within the same release share that version.
