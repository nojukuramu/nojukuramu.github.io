# The physics of mana

Written before the interpreter, and the interpreter obeys it. If the game and this page disagree,
one of them is a bug. `js/magic/substance.js` is sections 2 and 3, `js/magic/compile.js` is sections 4
to 6, `js/scripts.js` is section 14, `js/magic/launch.js` is section 15, `js/magic/react.js` and `js/magic/parcels.js` are section 7, `js/magic/nature.js` and `js/magic/fields.js` are
section 8, `js/magic/aloft.js` is section 17, `js/magic/outline.js` is section 18, and `tools/validate.js` draws every
magic in section 1 and checks that it does what section 1 says. `tools/mana.mjs` does the same for what follows what, the sky and the drawn shape.

**There is no list of spells in the interpreter.** Nothing that runs a circle has heard of a fireball. There are drawings other
people made, and they are read by the same eyes as yours (section 14).

## 1. Working backwards

Start from the magics everybody expects a fantasy world to have, common and grand, and ask of each one
the same questions. The questions that keep coming back are the language.

| Magic | Of what | Where | What form | How it moves | How long | When | Then |
|---|---|---|---|---|---|---|---|
| Fireball | fire | hand | orb | thrown | till it lands | now | bursts |
| Ice lance | water, fire *inverted* | hand | lance | thrown hard | till it lands | now | |
| Lightning | fire = air | where I aim, above | lance | falls | an instant | now | |
| Gust | air | hand | mist | thrown | a moment | now | |
| Stone wall | earth | where I aim | wall | held | long | now | |
| Boulder to spike | earth, *taken* | hand | lance | thrown | till it lands | now | |
| Lava pool | fire + earth | where I aim | mist (it pools) | held | long | now | |
| Fog | water + air | me | mist | held | long | now | |
| Healing | light | me | *in the vessel* | | a while | now | |
| Stone skin | earth | me | *in the vessel* | | long | now | |
| Haste | air | me | *in the vessel* | | long | now | |
| Flame blade | fire | the sword | *in the vessel* | | long | now | |
| Flame that leaps off a blade | fire | the sword | blade | thrown | till it lands | on each swing | |
| Thorn ward | fire | the armour | orb | all round | an instant | when I am hurt | |
| Shadow cloak | dark | me | *in the vessel* | | a while | now | |
| Lantern | light | me | orb | circles me, held | long | now | |
| Seeker | any | hand | orb | thrown, seeks | till it lands | now | |
| Mine | any | where I aim | orb | held | long | when touched | bursts |
| **Meteor** | fire + earth | where I aim, far above | orb, huge | falls | till it lands | after gathering | bursts into fire |
| **Water dragon** | water | hand | serpent | along a drawn path | long | after gathering | |
| **Black hole** | dark | where I aim | orb | held | long | after gathering | bursts |
| **The six dragons** | one element each | hand | serpent | along a drawn path | long | after gathering | |
| Runaway wheel | earth | hand | wheel | rolls | till it stops | now | |
| Fangs | water, fire *inverted* | hand | fangs | up, in a row | a moment | now | |
| Breath | fire | hand | breath | where you turn | a while | now | |
| Noose | dark + air | where I aim | noose | draws shut | a moment | now | bursts |
| **Thunder strike** | fire = air, dense | where I aim, far above | lance | falls | an instant | after gathering | bursts |
| **Comet** | water, fire *inverted* | where I aim, far above | orb, huge | falls | till it lands | after gathering | breaks |
| **Storm** | fire = air | where I aim, above | lance, many | falls | | pulsing | |
| **Pillar of light** | light + fire | where I aim | pillar | held | a while | after gathering | |
| **Blizzard** | water, fire *inverted*, air | me | mist, wide | held | long | now | |
| **Last breath** | light | me | *in the vessel* | | | when nearly dead | |
| **Spell-eater** | any | me | dome | held | long | now | what it stops becomes strength |
| **Rain** | fire; *then* water + air; *then* fire inverted | where I aim; there; far above it | pillar, mist, mist | held | long, long, a moment | one after another | the sky does it |
| **Thunder out of a cloud** | the same, and then fire = air | above | mist | held | | | the sky does it |
| **Opened sky** | water *inverted*, then fire | where I aim, far above | mist | | | | it is a fine day |
| **Gate that comes to you** | earth, then *what is left of it* | hand | wheel, then wall | rolls | till somebody is near | | it stands |
| **Stone fruit** | earth, with fire *shut in it* | hand | orb | thrown | till it breaks, however it breaks | | the fire gets out |
| **Coat that answers** | fire, then *what is left of it* | the coat, then all round | *in the vessel*, then orb | | long | when I am struck | bursts |
| **One fire, three times** | fire, then what is left, then what is left of that | arms, boots, steel | *in the vessel* | | a while each | as each runs out | |
| **Barrel best left alone** | fire | a barrel | *in the vessel* | | long | when somebody is near | bursts |
| **Every edge at once** | air; *then* fire + earth, and fire + earth; *then* what is left | where I aim; far above it | noose, blades, one blade like a house, mist | draws shut; fall in turn; falls | a moment; till they land; long | one after another | the last one bursts |
| **Sword of stored fire** | whatever is in the sword | the sword | blade | thrown | | now | the enchantment leaves as a phenomenon |

Seven questions, then: **what, how much, where, what form, how it moves, how long, when** — and an
eighth, **then what**, which is only the seven asked again. So a magic circle is a sentence that answers
seven questions, and any answer it leaves out has a plain default. A circle with one sigil and nothing
else is legal: a pinch of that element, in your hand, that falls on your foot.

## 2. The six elements are not six colours of damage

An element is *what mana turns into*. Each is a small set of physical facts, and every one has an
opposite, because a quantity can go down as well as up.

| Element | It is | Its fact | Inverted | Inverted fact |
|---|---|---|---|---|
| Fire | motion inside things | heat | **Rime** | cold |
| Water | what flows | mass that wets, flows and carries heat away | **Drought** | dries, withers |
| Air | what moves | almost no mass, all push | **Stillness** | pulls instead of pushing: suction |
| Earth | what stays | heavy and hard | **Levity** | takes weight away |
| Light | order | mends the living, unmakes the hollow, shines | **Fading** | undoes the living |
| Dark | the pull of absence | draws in, hides, takes | **Dawn** | pushes away, reveals |

## 3. Mixtures are computed, not looked up

A mix is the mana-weighted sum of its elements, and then ordinary physics is asked what that would be:

- **Temperature** `T = 20 + 1200·fire`, less what the water in it soaks up.
- Hot past 480° with earth in it, the earth **melts**: hard becomes liquid. That is lava.
- Wet and past 100°, the water **boils**: steam, which scalds a little and hides a lot.
- Wet and below 0°, it **freezes**: water becomes as hard as stone and lighter. That is ice.
- Water carried in air is **fog**: hides, puts out small fires.
- Fire and air in balance are neither: heat with nothing to hold it splits into **charge**. That is
  lightning. Out of balance they are only a fanned flame, hotter and wider.
- Water in earth is **mud**: heavy, soft, it holds feet.
- Light on water or earth is **growth**: roots and vines. Light in earth alone is **crystal**.
- Light with fire is **sunfire**, dark with fire is **black flame**, dark with water is **blight**,
  dark in earth is **gravity**.
- Light and dark are opposites and cancel, and what is left is **null**: it hurts nothing and unmakes
  other magic.

All of these are regions of one continuous space. Seventy parts fire to thirty of earth is a different
lava from fifty-fifty, and the names in the page's margin are only labels on the map.

## 4. The laws

1. **Mana pays for everything.** Mass, heat, speed, height, time and number each have a price, and the
   page adds up the bill in front of you. Nothing is free and nothing is forbidden.
2. **What is made is real.** It has mass. It falls. It pushes with its momentum, and it cannot be in two
   places. A launch buys *energy*, so the same throw sends fire like an arrow and stone like a wagon.
3. **Form is held, not given.** Mana holds the shape; when the hold runs out, what is left is only the
   stuff, and it does what that stuff does.
4. **Inside or outside is a wall, not a kind.** The same parcel let out into the world is a phenomenon;
   shut inside a body or a blade it is a virtue of that thing. Heat outside is fire; inside a body it
   is strength; inside a sword it is a sword that burns.
5. **The wall is a door.** *Release* opens it: what is stored inside goes out, less a tenth. *Absorb*
   shuts it: what strikes you goes in, less three tenths. Nothing converts for free.
6. **Taking is cheaper than making.** Stone from a boulder, water from a lake, flame from a campfire
   costs less than half, and the boulder is gone.
7. **Opposites spend each other.** Hot meets cold, light meets dark: amounts cancel, whatever is over
   goes on, and the remains (steam, null) go into the world.
8. **What is left over is where the next begins.** Nothing that ends is gone. Its matter, its heat and its motion go to the ring that takes them up, less a tenth at
   the door; if none does, the ground has them (section 8); and what the ground does not have, the air does (section 17).
9. **Nobody does anything over there without first doing something here.** Magic has somebody at the near end of it. To begin a thing far off
   you reach for the place first, and the reach is yours, in front of you, for anybody to see. What was made in your hand instead has to *go* there, by the way there is.

A strong magic is a large ring. A great one is a short sentence. Power is bought with mana, and grammar with cloth, and only the second says anything that has not been said.

## 5. The circle

A circle is a function. It is read **from the centre outwards**, like everything else that grows.

- **The ring** closes the sentence. An open ring is a page of ink; a closed one is a spell. Its *size*
  is how much mana it pours. How truly it is round is how little it wastes.
- **Sigils**, in the middle, say *what*. The six are the old alchemists': fire a triangle, water a
  triangle on its point, air and earth the same with a bar across, light a sun, dark a crescent. More
  than one is a mixture, weighed by the size you draw them.
- **Signs**, between the middle and the rim, say the rest. A sign's **size is how much**, and for a sign
  that has a direction **where it stands is which way**: the top of the page is where you aim. Two
  throws side by side add; two throws face to face cancel, and what they threw hangs in the air.
- **The hand.** Everything on a page is drawn, and stays as it was drawn. A line is tidied: its shake goes, its corners are found, and half
  its lean. What is left over is waste, and past a point it is danger (section 16). A compass and a ruler hold a pen truer than a hand can. A page drawn true all
  through does **all** of what it says, and wakes an eighth sooner. A good hand loses hardly anything; a middling one a fifth; a poor one half;
  and below a certain point it is not a sentence any more, and breaks.
- **Balance.** Signs have weight. A page heavy on one side throws to that side and spills.
- **The ring that reaches.** A small ring with nothing in it but *where*, an Afar, an Above, or both, is the caster's own, and is read before anything else, whatever its size (law 9). It opens in front of whoever
  says it; a line goes out from it; and the rings joined to it open where it got to. Two rings on it open together. Nothing is poured through it, so it is free, and it asks of the cloth only what the sign in it asks.
  - **Afar or Above beside a sigil**, in one ring, is the older hand, and is still read. The stuff is made in the hand and sent: thirty-four metres in a second, in plain sight, and a wall in the way is in the way of it.
  - **Having reached, you are there.** The rest of the sentence is said from that place, and an Afar further on is only a word.
  - It is the same **into a friend or a barrel** (Afar, Vessel), for **what lies in wait** (Touch), and for **drinking** at a distance (Absorb). **Take** takes from about the place you have reached; if you only send, it takes from about your feet.
  - Around, Breath, Fangs and Noose begin at you, and need no reaching.
- **Joined circles.** A smaller ring touching the rim of another is *then what*. It runs where the
  first one ends, and it is a whole sentence of its own, with its own rings touching it.
  - **With no sigil in it**, it has nothing of its own to say what *of*, and goes on with what the last one left (law 8): all of it if that one's time ran out, two fifths if
    it landed, a quarter if it burst, and a tenth less at the door. It pays for what it does and not for the stuff. Two such rings on one rim share it.
  - **With a *when* in it**, it asks about the magic it hangs from and not about you: *Strike*, has that hit somebody; *Touch*, is anybody near it; *Hurt*, has it been struck;
    *Brink*, is it nearly spent; *Swing*, has it begun to fall; *Pulse*, again and again while it lasts. With no sigil as well, the thing itself becomes the next thing.
  - **Drawn wholly inside** another ring, touching nothing, it is shut *within* it. It has to be carried, so the outer one flies slower; and it gets out however that ends.
    What hangs on the rim is only reached if the first comes to its own end, and is lost if somebody quenches it.
- **Whose mark it is.** Where two joined rings overlap, a mark belongs to the ring it is the right size for. A ring touching two rims belongs to the nearer.
- **The figure pen** draws a form freehand: the outline is the form, and its points are how sharp it
  is. With *Wall*, *Pillar* or *Mist* beside it, it stands (section 18). **The path pen** draws a motion freehand: the line is where it flies.

### The signs

| Question | Signs |
|---|---|
| How much | **Draw** (denser: more mana in the same form), **Vast** (larger: the same mana in more room), **Many** (split into several), **Take** (use what is lying near) |
| Where | *(hand)*, **Afar** (where you aim), **Above** (raised; bigger is higher), **Around** (all round you), **Vessel** (inside: whatever the circle is drawn on) |
| Form | *(orb)*, **Lance**, **Edge**, **Wall**, **Dome**, **Mist**, **Pillar**, **Serpent**, **Wheel** (rolls, and likes a hill), **Fangs** (a row out of the ground), **Breath** (from the hand, where you turn), **Noose** (draws shut), or a figure |
| Motion | **Throw**, **Hold** (hangs where it is), **Seek**, **Orbit**, **Tie** (a strand to the last thing you tied), or a path |
| Time | **Bind** (lasts), **Wait** (delay before it goes on), **Each** (what there are several of goes one after another), **Gather** (slow to wake, cheaper and stronger) |
| Nature | **Invert**, **Mercy** (spares friends and you), **Burst** (all of it at once when it ends), **Shatter** (breaks into pieces that fly on), **Turn** (the nearest sigil comes in late) |
| Door | **Release** (inside to outside), **Absorb** (outside to inside) |
| When | *(when you cast it)*, **Strike** (when the weapon hits), **Swing**, **Hurt** (when you are hit), **Touch** (when something comes near), **Brink** (when nearly dead), **Pulse** (again and again) |

### How it is written

A page drawn on the air is written before it goes off (`js/magic/pen.js`): the ring that reaches, if there is one; then the sigil, the signs, and the ring that closes it, with whatever is in the hand. A sword writes further out than a finger, for its point is further out. It
takes about a second, and longer the more there is of it, and a blow that stops the hand stops the sentence. A script has been written already, by somebody with more time. Its circle only has to open.

### What it is drawn on

| On | Holds | Notes |
|---|---|---|
| The air | a little | drawn in the moment and gone with it; slower to wake |
| A canvas (a script, held in a hand) | by the canvas | section 14 |
| Skin (three tattoos) | some | always with you, never lost when you die |
| Gear (weapon, helm, chest, hands, feet, cloak) | by its quality | *Vessel* means that thing; is dropped with it |

Holding is measured in **strain**: every mark costs some, a joined circle costs more, and your Arcana
lifts the limit.

### Room, and turns

- **Vast is room and not stuff.** What flies grows by the whole of the sign, up to four times its size; what stands, spreads or shuts, which was large already, by the root of it. The mass is what it
  was, and so is the push. A thing spread thinner gives **less to each** it touches, by the root of how much larger it is, and for the same reason has more left for the next: a row of men is cut worse, and any one of them less badly. Its burst is wider
  by the same root, and thinner by it.
- **Each is a queue and not a crowd.** With *Many* or *Around* the copies leave in turn, up to six tenths of a second apart. What goes from your hand goes from where your hand is *by then* to where you are looking *by then*, and goes down one line and not
  a fan. What opens over there stays over there. By itself, with only one thing to send, it says nothing.
- **What is told to burst keeps half of itself back for it.** What is pointed goes on through whoever it meets, but no further than that: at half it has arrived. (It used to spend itself on the way, and burst with nothing.)

## 6. The bill

`Q` is the mana in the stuff itself: `Q = 10 · (ring/½)² · sigils · draw`. Everything else is priced on it.

| For | Price |
|---|---|
| the stuff | `Q`, and 0.4 `Q` if taken |
| each throw | 1.5 kJ for 4 mana; speed is `√(2E/m)`, never past 95 m/s |
| height | what it would cost to lift that mass there |
| lasting | a tenth of `Q` for each second past the second one |
| many | each copy is a full copy of a smaller thing: `n` parts of `1.15·Q/n` |
| seeking, orbit, path | a sixth, a tenth, a tenth more |
| mercy | a tenth more |
| turning, a strand | a seventh more each |
| breaking | a quarter more |
| gathering | *back*: an eighth off for each second waited, down to a half |
| a larger form | a fifth more for each time its own size |
| going one after another | nothing: it is the same stuff, later |
| an untidy ring, signs badly made, a lopsided page | up to half as much again |
| crowded lines | in each ring, past 30 mana, `x²/(x+30)` more, where `x` is what is over |
| a joined ring that runs again and again | each time |

**Crowded lines.** All that a ring pours goes through that ring's own ink. A little passes without the lines minding. A great deal heats them, and the loss
grows faster than what is sent, as it does in any wire. A small magic pays nothing for this; a dragon pays a quarter again. A joined ring has lines of its own, so a
hundred of mana through one ring costs a hundred and forty-nine, and through four costs a hundred. What stops you hanging rings for ever is strain, and that a page can
only keep hold of two dozen things at once.

Then your own nature: gear and attributes make mana go further outside (Arcana) or inside (Resonance).

## 7. What touching does

There is one rule for contact, and it is used by a spell, a burning tree, an arrow lit at a campfire, a
slime's body and the rain alike. When stuff with mana `q` touches a thing:

- **Heat** moves until they agree. Living things burn above what they can bear; what is dry and can burn,
  catches; what burns heats its neighbours.
- **Wet** quenches, chills faster, and lets **charge** walk from one wet thing to the next.
- Wet and cold **freezes**: a lake can be walked on, and whatever is frozen shatters easier.
- **Momentum** is momentum. `Δv = p / m`. A gale moves a crate, and will not move a golem.
- **Impact** hurts by energy, by how hard the stuff is, and by how sharp the form.
- **Mending** heals the living and burns the hollow, who have no order to mend.
- **Pull** pulls. **Hiding** hides. **Null** unmakes.
- Two magics that meet follow law 7, and push each other by law 2.

## 8. After it is made

The page says what a mixture is when it is drawn. Out in the world it goes on being matter.

**It has its own temperature**, which starts at what section 3 says and then moves. Mana keeps a thing at its own heat
fairly well on a mild day. Hard weather gets in: the air is colder up a mountain and by night, and never cooled over the
Scar. What crosses a line becomes the other thing, with all that means.

- Lava under rain or on snow crusts into **stone**. Stone struck with fire over and over **melts**, and a wall of it runs.
- An ice wall in a hot place, or beside a fire, slumps into **water**. Water thrown on the high snow arrives as **ice**.
- Rain wears a fire down, feeds water, and washes hanging dust down into fog or **mud**. Wind carries off clouds and fog.

**Two magics that touch are poured together.** Opposites spend each other first (law 7) and leave steam, or null. If
nothing cancelled, the mixture is worked out by the same sum as on the page: fire thrown into a cloud of air is lightning,
light on water is growth, whoever cast them. Proportion counts here too. The heavier flight carries the lighter off; what is
too light is caught where the other hangs. Whoever put in more owns what comes of it. Domes, orbiting things and what
stands solid are not poured into anything.

**The ground takes part.**

- Charge that comes down on wet ground goes through all the wet that is joined to it, and everyone in it.
- Frost on a puddle is **ice underfoot**: people slide, and whoever runs falls. In the snow a puddle does it by itself.
- Lava in deep water is a stepping stone for a while, and heat in any water is steam.
- What is *taken* is gone: the boulder, the puddle, the flame. A lake, the rain and the snow do not notice.

**The air takes part.**

- **Dust burns all at once.** Earth ground fine and hung in air is nearly all edge. Alone it hides you. Touched by a flame, a spark or
  a grass fire it goes off, and harder than the fire that lit it.
- **Hot air goes up.** Over burning grass, lava, or a cloud or pillar of anything hot, whoever has a cloak open is carried with it. So a fire
  is also a way up a cliff.
- **Metal is a road.** Charge goes further into whoever is in plate, up to half as much again: a knight, a Warden, or you.

**What it looks like is what it is.** `js/vfx.js` has no list either. It asks of a substance what section 3 has already worked out, and shows as much of each as there is: heat by its colour, dull red to white; what is hard falls as stones do; what is cold
sinks and what boils goes up; charge jumps; air is seen only by what it moves; what pulls draws in the dust. Rain gets at a fire, and under water there is only the steam of it.

## 9. The lie of the land

Mana is not spread evenly. `js/magic/ley.js` reads how much a place has, and which way it leans, off what the place is.

- Water leans by lakes, rivers, rain and snow; air on heights and in wind; earth in mountains, ravines and under ground; fire
  by burning ground and the Kiln; light at dawn, at noon and on holy ground; dark by night and in ruins. Each realm leans to
  its own element, a storm to fire and air together, and the Scar to fire and dark.
- A circle costs up to three tenths **less** where the land leans its way, and up to three twentieths **more** where it leans to
  the opposite. Water and fire, air and earth, light and dark.
- Casting draws a place down, and mana comes back slowly to whoever stands on thin ground. It fills in about two minutes. The next
  field over is still full.
- **It remembers what was said.** What you cast hangs about for a minute or two and leans the place its way: the third fire is cheaper than the
  first, and water there dearer. Prepare the ground, and then fight on it. It leans for whoever comes next as well.
- It is richest under the World Tree, rich in the Scar, in woods and on holy ground, and a little thin in towns.

## 10. Inside

A body has three rooms for what is shut in it, and so has what it wears; a blade has one. Section 4 says the wall is what makes
a virtue of a phenomenon. This is what goes on behind the wall. `js/magic/react.js`.

- **It answers for you.** What is inside meets what comes at the skin, by law 7, and is spent in doing it. Water or cold inside
  takes up to three fifths of a fire; fire inside does the same for a frost, light for the dark. The room is that much emptier.
- **It is touched by the day.** A soaked body, or one out in the snow, keeps a fire at a cost, and the fire dries and thaws the
  body meanwhile. Cold is spent faster by whoever is burning, or stands in great heat. Light inside wears away blight.
- **It has weight.** Stone inside makes a body harder to throw about. Air or levity makes it easier. Water inside lets charge in.
- **Rooms that agree sound together.** Two mixtures side by side make a third between them, faintly: two fifths of the lesser
  room, worked out by the sum of section 3. Fire beside air is a little lightning in the arms. Earth beside light is crystal.
- **Rooms that are opposites wear through the wall.** Fire by water, light by dark, stone by air or levity: each has the good
  of both, and loses them more than half as fast again.
- **More than you can hold is not inside.** What is over the brim goes, a sixth of it in a second, and on the way out you feel a quarter of that as what it is, by section 7 like anything
  else. Fire burns you, frost chills you, a current goes through you. What has no way to hurt has a way to be in the way: stone is in your legs, and air has you off your balance. Light only leaks.
- **Like is drunk by like**, at the skin as between two blades: a third of what comes at you goes in instead, if it is the same stuff as what is there and there is room for it.
- **A current kept in you is height**, to lightning. You will be found.
- **It is kept as long as there is of it.** A little more of the same keeps a room a little longer: a crumb does not keep a loaf fresh. Null undoes as much as there is of it.

**And then what.** A room is only magic that is nowhere in particular, so what is joined to it means what it means outside (section 5).

- A joined ring **with a sigil** goes in *with* it, at once.
- **With a *when*** it waits in there, and asks after whoever is carrying it: *Hurt*, have they been struck; *Strike*, has their blow landed; *Touch*, is anybody near; *Swing*, have they begun to fall. *Brink* and *Pulse* ask the room.
- **With no sigil** it takes up what is left: all there is, if it was asked for; seven tenths, if the time ran out, since it is stale by then and that is what *Release* would have found. And a tenth less at the door.
- **With no sigil and *Vessel*** it goes from one part of you to another. **The page is you**, seen from behind, and where the ring hangs is where: the top is the helm, the right is the blade (or
  the glove, if the hand is empty), the foot is the boots, the left is the cloak (or the coat, if there is none). With nothing worn there it stays where it is.
- **Shut within**, it gets out however the room ends: run out, spent, undone, or with you.
- What nobody takes up goes out through the skin, and is the air's (section 17).

Nothing inside moves unless somebody drew it. It did once, and that was correct, and awful.

## 11. In things

A thing has one room. Whatever is poured into it is mixed there, by section 3, and what is opposite is spent first, by law 7.

- **Where it is worn is what it is good for.** Air in boots is speed and a longer jump; the same air in a cloak is a soft fall.
  Hands are for quickness and strength, a coat for hardness and mending, a helm for sight.
- **It pays for what it gives.** A blow costs the blade an eighth of what was felt, however many it lands on, and an arrow is a blow. After thirty there is two fifths of it left. (That is kinder than law 1. The rest is your arm.)
- **How fine it is** is how much it can hold before it leaks. A stone set in it, or a temper of its own, keeps magic of the same
  element half as long again, and wears out its opposite sooner.
- **It stays with the thing.** Put the sword away and its fire goes with it, and is there when it is drawn, that much older.
- **A coat or gloves with something in them** give a little of it to whoever strikes you.
- **The arm and the blade agree** as rooms do. Fire in the steel and air in the arm is a little lightning on the edge.
- **A blade can cut a spell** as it passes. The opposite of what is in the steel is cut down, and spends it. More of the same is
  drunk, and feeds it. Air turns a spell round and sends it where you strike. Plain steel only breaks what is hard.
- **Whatever has a wall has an inside.** *Afar* with *Vessel* shuts it in the barrel, the crate or the boulder you are looking at: as much as its size will hold, and more than that sets about the thing itself. It has no muscles, so
  strength is nothing to it, but what is hot burns whoever strikes it, what is light is easily pushed, and what is joined to it asks its questions there. Break the wall, and what was behind it is out. The ground, a lake and the air are not vessels: they have sections 8, 9 and 17.
- **An enemy is a vessel with a will.** It will not let you in from over there. *Strike* opens it, at the price of taking in, and then they have the use of what you gave them, for as long as that is all it is.

## 12. The door, both ways

Law 5 in full. Nothing is made or lost at the door but the toll: a tenth going out, three tenths coming in.

- **Out: Release.** What comes out weighs what it weighs: the page gives the push, and stone leaves slower than fire. It opens the
  thing it is drawn on first, then the blade, then the body; a sigil on the page asks for a room that has some of that. A small sign lets
  out a share. One half as large again opens **every room at once**, and what was kept apart mixes in the air. Stale magic comes out
  as little as seven tenths.
- **In: Absorb.** On a dome it takes in what the dome stops. With nothing standing up to be struck it is a mouth: it takes loose
  magic near you, your own too, a burning field, a puddle, the rain, and whatever has struck you within the last half second. The ring
  is how much it can swallow, the sign how far it reaches, and a sigil makes it particular.
- **Across: Release with Vessel** pours from one room to another. Drawn on a sword, it is your arm's fire in the steel.

So a fire can be taken from a field into the arm, poured from the arm into a blade, and let go from the blade as a wave, and each door has
its toll.

## 13. Steel on steel

A blow is a mass with a speed, and there may be something shut in it. When two meet, both are weighed.

- **Sharp and heavy.** Everything you can be struck with is some of each. A thing with an edge goes *through*; a thing with weight *moves* what it meets.
  What is shut in it adds to one or the other by what it is. Air drawn thin, ice, crystal, a current, clean light, a hot wire: keener. Stone, water,
  gravity, repulsion, slag: heavier. Mud is no good to an edge at all. Mixtures do some of both. A keen blade does not notice some of the armour; a heavy one
  throws and staggers.
- **How it was made.** Ground *keen* it is quicker and lighter, ground *heavy* the other way about; drawn *long* it reaches, *short* it is quick. These
  are trades, and none is best. What it was *put out in* is how fast the heat was taken: brine and snow are fast, and leave steel hard and
  fine; oil and honey are slow, and leave it some give; and a flower in the water leaves a little of what the flower is.
- **The stronger has its way.** How hard each was struck, and how much is shut in each, added together. Much the stronger, a keen blade cuts through
  the other and a heavy one knocks it out of the hand. Near enough equal, both stop. Much the weaker, the guard goes and some of the blow arrives.
- **On time counts half as much again**, and never less than a stop.
- **Like meets like**, and the stronger drinks the weaker. **Opposites** wear each other out by three fifths of the lesser. **Any other two** are mixed there
  and then by section 3, and what they make goes off between them.
- **What is thrown** is a blow too. An arrow is cut, or knocked down, or sent home with a quarter of what is in your steel shut in it. A spell that is
  hard can be stopped by plain steel. One that is not can only be stopped by what is in the steel: drunk if it is alike, put out if it is opposite,
  and otherwise turned, and richer by what the blade gave it.
- **Letting go.** The sixth blow of six, and one from above, let some of what is in the weapon out: what is hard breaks up out of the
  ground, and anything else goes on as an edge of itself. What a circle has just left on your hands goes into the next blow.
- **What a guard costs.** To stop a thing is to be given what it was carrying. `brunt` in `js/magic/steel.js` is the sum, and it is the same for both of them. Weight throws you and an edge gets round you: a hammer sends
  you back along the ground, a rapier leaves you standing and lets a little of itself through. Ten times the mass is about twice the shove, for no arm puts all of a dragon behind it. What holds you is your own weight, with your metal and any stone inside you,
  your armour, your balance, a shield if there is one, and your feet, if they are on the ground.
  Up to a point you stand; then you slide; then you reel; and past what feet can hold, you leave them. On time, two fifths of it reaches you.
- **And it is still in the arm.** Whoever had the better of it strikes sooner the next time, and whoever had the worse strikes later: a third quicker at most, and half as slow. That goes for them as well.

## 14. On paper

A circle is a shape, and a shape has to be in something. Everybody is born with one sheet, which is the air in front of them, and it
does not keep. To say a thing twice you must write it down, and what you write it on matters.

**What is written on can be helped to bear it**, whatever it is. A better **ink** passes more with less heat: glow ink carries 1 of strain more, night-blooming 2.2, heart 3.6 and golden 5.5, in a
sword or in a page of your own. A sealed script has the groove, and has no use for it. And a **Binder's Ring** holds the back of whatever you cast from, the air and your skin and the cloth and the steel alike, by a point or
so when it is plain and three and a half at its finest, for as long as it is on. So the best cloth there is will carry 26 by itself, 31½ in gold, and 35 with a hand behind it. It is a wall that is thickened and
not a law that is bent: the bill is the same.

**Canvas is a wall** (law 4), a very thin one, with the sentence on the outside and nothing yet on the inside. What it can carry is
strain, like anything else: rag 7, linen 10, vellum 14, moonsilk 19, dawnweave 26. A page that asks more than its cloth can bear will
not wake. Better cloth also spills less and wakes sooner. No canvas, no page: there is only the slate, where anything can be tried and
nothing is kept.

**Dye is not ink.** Ink is ground with mana dust, and that is why mana will run along it. Dye repels mana, by its nature, so a circle painted on a coat at a dye house never wakes, however truly it is drawn. It is
a skin and not a wall: too thin to keep anything out, no harm to whoever wears it, and nothing to a page inscribed on the same coat, whose ink goes in under the colour and shows through it alight. Makers have always known this. The
circles on a good cloak or breastplate are worked in dyed thread and enamel, so that nobody's wardrobe goes off. What glows in glowing paint is the moss, which has no mana in it either. And a Blade takes no dye at all: there
is so much mana in one that the colour runs off.

**Ink is spent.** All the mana of a circle goes through its lines, every time, and the door has its toll (law 5): each casting takes a
little of the ink along with it. So a script fades, and it fades by *how much has gone through it*. A village fireball cast every
Saturday for a year is a little brown. Something that has called down a star nine times is blank cloth with a hum in it. That is what
the ranks are, E to S: a measure of what has passed. Strong magic is not hard to read because it is secret. It is hard to read because
it is strong.

**Cloth learns.** Where mana goes often it wears a groove, and in the end the groove is in the weave and not in the ink. Then the
script is *sealed*. It works as well as it ever did, with hardly a line showing, but the pen has nothing left to move: scraping the ink
off changes nothing, and drawing over it is only drawing. Your own pages are in fresh ink on cloth that has learned nothing, and can be
redrawn for as long as you like.

- What can still be read can be copied out by hand on a canvas of your own, or traced by an inscriber: ranks E to C.
- A groove was worn by a particular hand. Until yours is as steady the magic slops against its sides: up to a fortieth more mana for
  each level you are short, and slower.
- A groove fills before anything comes out of the end of it, and the deeper it is worn the more that takes: from a twentieth more at C to
  over a quarter at S, whoever you are. A copy in fresh ink has no groove, and pays only its bill.
- Not everybody who wrote a page could draw. A professor, a mason or a glazier draws true, a miller does not, and what has been copied out by grandmothers
  for four hundred years is as good as the last grandmother. A sealed page does as much as its lines do, whoever holds it: a fair copy in your own
  hand may well be better. Orsolay's are perfect, or as near as makes no matter.
- A script is cast from the hand that holds it. One with a *when* on it (Hurt, Brink, Strike) is listening for as long as it is held.
- One that was made to lie on steel goes into the steel, if there is any in the other hand.
- What is sent along a path has left your hand as surely as if it were thrown. It does not touch you, and its head strikes with its whole
  momentum before the rest of it goes by.

**Every Edge at Once** is Dame Ilse Harrow's, and is here because people do not believe it is a page. A noose of wind, to bring them in. Six swords, in turn. A seventh, vast, that bursts. What is left. It asks 31 of strain and sixty-odd
of mana, so it wants dawnweave with golden ink in it, and nothing else that a beginner has not got. What comes down over Wick (`js/show.js`) is that page and no more than that page, and the checks throw it at forty rats with nobody
helping.

**The six pages.** Orsolay drew before she forged. The door had to be held by something that would never sleep, and she drew six dragons,
one for each thing the world is made of, on six sheets of dawnweave. Each did something, and none of it was guarding a door. So she
made swords, which do not have opinions, and folded each page round the hilt of the sword it had become.

## 15. Leaving the ground

*What you throw throws you* (law 2). A launch is that sentence with somebody braced in the middle of it. There are three things to leave on.

- **Legs.** A somewhat better jump, and a poor blow at the end of it. They cost breath and nothing else.
- **What is in your boots.** Magic shut under you pushes when you do. Boots count whole, the body a third, the rest hardly. Speed is the root of
  energy, so twice the mana is not twice the launch, and at best this is two fifths of what the weapon could do. The launch takes up to a fifth
  of what was in them. A stone set in boots does a little of it every time, on three of your own mana.
- **What you cast while you were braced.** Feet planted, a throw does not move you: it presses you into what you stand on, and is given back
  when you let go. All of it is kept if you threw it *behind* you, most of it thrown ahead, a quarter if it went off where you aimed, over
  there. What you shut inside yourself is counted as being inside.

How hard a substance pushes is asked of the substance. Air, charge, steam and repulsion throw you; heat swells; levity makes you less to throw;
stone and water are only something to kick against. And **what is in the boots and what you cast are poured together first**, by section 3:

- Fire in the boots and water from the hand is **steam**, which beats either. Fire and air in balance is **charge**.
- Light and dark is **null**, and you stay where you are.

Whoever you go through is touched by what you left on, and struck by how fast you were going.

**Mana comes back slowly**, and slower for whoever is casting or being hit. So a fight is mostly spent on what you brought to it: boots filled
beforehand, a circle ready in the hand, and a *deep draught* drunk on the doorstep, which gives back more than a blue one but takes most of a minute.

## 16. A bad hand

A shape that is only nearly right holds only nearly all of what is poured into it (laws 1 and 3). The rest does not vanish. It is out, it is
the same stuff, and nobody is holding it.

- **What makes a page dangerous**: a ring that is not round, signs badly made, a page that leans, ink lying outside every ring, two forms asked for at once. A
  fair hand is quite safe; the danger begins where a page is plainly bad, and the grimoire says how many times in a hundred.
- **It weakens before it goes.** The truer a page the more of itself it is, from all of it down to a tenth. Under a fifth true there is nothing
  there to read, and it goes wrong every time.
- **What it is on** can be asked for more than it holds, up to three fifths more, and the more it is asked for the likelier it goes. So can
  you: a script worn by a hand twelve levels steadier than yours begins to slip.
- **What happens** is by how bad it was. It comes apart, weak and crooked. Or it gets away, in pieces, every way at once. Or it bursts: in your
  hand, or, if you had reached, sometimes where it was going. What was meant to go inside you goes in crooked.
- What has got away is **nobody's**. It has no friends. The mana is spent all the same.

There are pages like that about, copied out for years by people who ought to have known better. They are strong, and cheap, and they are not safe.

## 17. The sky

The air is matter in two storeys, and it is in the world like everything else. There is no circle for rain. There is warm air, which goes up; there is water in it, which goes with it;
and there is cold, up there, which it gathers on. `js/magic/aloft.js`.

**Five numbers and a wind.** Water *low*, in the air you stand in. Water *high*. How *unsteady* the air is: warm below or cold above makes it so, warm above or cold below settles
it. *Seeds*, which are frost and dust. *Charge*. Rain, cloud and fog are not among them. They are what the air cannot hold, and are worked out, as lava is (section 3). The names of the
weather are labels on a map too: each is an air that blows in, and one that nobody touches stays exactly as it came.

**Everything gives itself to the air**, a tenth in a second while it lasts, which is what the bill calls *lasting*, and the rest when it ends. A cloud gives freely and a lump
hardly at all, being mostly inside. Low down, heat lifts; thirty metres up it is a lid. A fire on a lake is a kettle. A meadow on fire is a fire.

- **In order, or not at all.** Fire, then fog, then rime above it: on a fair day it rains in half a minute, for under forty of mana. The same three backwards do nothing, as the cold had
  nothing up there to work on. So does any one of them, however large: two hundred and forty of water thrown at the sky is a wet field.
- **Dry air has nothing to give**, whoever asks. Where it was going to rain, a very little will do.
- **Charge** is parted where ice and rain rub past each other going up. When there is enough, it lets go. More can be put there, if there is cloud to keep it apart in, and what is there can
  be *taken*.
- **Lightning has whoever stands highest** for how near they are: a tree, a tower, a wall you raised, or you on a ridge. It does not look for metal, but metal carries it further in
  (section 8). It says where, a moment before. It is nobody's, and has no friends.
- **To open a sky**: dry it, blow it away, or warm it, and those are three different things. Dried, it is gone. Blown, it is somebody else's. Warmed, the water is all still there, and it will be back. Cold
  brings it down on your head and then it is thinner. To lift a *fog*, light a fire at the foot of it. To make a drizzle into a storm, do the same.
- **It forgets** in a minute or two, as the ground does.
- **It was somebody's.** Rain that was called had been on its way somewhere. The land up the wind goes short by it for about a day: less water in the air, and fewer wet days. Nobody keeps an account but the ditches.

Under a roof, or under ground, it is not the sky's air, and you may burn what you like.

## 18. The drawn shape

A figure is a noun. The form sign beside it is how it stands. `js/magic/outline.js`.

- **By itself** it lies flat and is thrown, with the top of the page going first, and it touches whom its outline touches. A hoop can go round somebody.
- **With Wall** it is seen from the front, and stands on its lowest edge. Go round a doorway with the pen and there is a doorway.
- **With Pillar** it is a plan, seen from above with the top of the page away from you, and it comes up out of the ground.
- **With Mist** it is a plan that the cloud keeps to: a moat, a lane, a letter ten metres long.

**The ring closes the sentence, and the line closes the shape.** A line brought back to its beginning goes round something solid. One left well open is only itself, a fence, and the gap is how one gets in. Where a line crosses itself there is a hole.

The mana buys so much stuff, whatever is drawn. What is thin therefore goes further, up to a point. What is nearly all edge is got at from every side: a star of lava crusts sooner than a disc, and a
snowflake gives itself to the sky better than a snowball.

Forms that are not on this list do not say how a thing stands, and the figure flies. A wall that is *thrown* stands where it comes down.

## 19. What was argued

These three sections, and the end of section 10, were argued out before they were written, by three who did not agree: one who had read about other people's magic, one who had read about weather, and one who had to make it work on a telephone.

- *Given up:* a toll on handing unlike things to each other, which changed pages that people already had. The rim as a clock, on which a ring two degrees left of the top runs last and one two degrees right of
  it runs first. A ring hung on two others, waiting for both, as rings touch two rims by accident. Eight drifting skies, of which only one is ever over you. A ledger that only added, in which order could not matter.
- *Kept, from other people's books, as ideas and not as words:* that how two rings meet is grammar (Kamome Shirahama's *Witch Hat Atelier*); that a link costs, and that what is lost goes somewhere (Patrick Rothfuss);
  that a carrier has a payload and a condition (*Noita*); that the grand thing is cheap steps in order, and the sky pays; and that rain here may be drought there (Ursula K. Le Guin).
- *Kept, from the weather:* a lid, a level where water gathers, the heat that gives back, and the cold downdraught that puts a storm out; seeding, which works on a cloud and not on a clear sky; burning fuel along a runway to lift fog, which was done.
- *Given up, about what is inside:* magic that finds its own way from room to room. A path drawn through the body, with seven places under one fingertip. A fever, which was a law for fire alone. A toll for pouring too much at once, which nobody would have seen. Steel that cracks. Doors, and the ground, as things to put magic in.
- *Kept, for the inside:* that to store and to spend at one rate loses nothing, and haste loses something (Brandon Sanderson's *Feruchemy*); that a condition is worth something (Yoshihiro Togashi's *nen*); that too much bursts the vessel, as every cultivator knows; and that a thing ought not to be either *always* or *when struck*, and never both.
- *Given up, about far off:* things that simply began over there. Nobody could say whose they were. A toll on reaching, which would have been a tax on pages people already had.
- *Never:* a sign called Rain. A bonus that multiplies at a door.

Everything a player finds in this game that is not on this page, they invented.
