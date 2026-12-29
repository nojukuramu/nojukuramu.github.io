/* academia.js — three academies and what is on their shelves.
 *
 * The Unbroken Ring argues about what a circle is, the Whetted School finds out what it does to somebody, and the
 * Workaday Institute wants it back by Friday, clean. Everything the books say of magic was measured in the game's own
 * laws (magic/*.js) before it was written down, so a reader draws a better circle afterwards. Where a scholar is wrong,
 * another book says so, and not always in the same library. Threads run between the three: a proof with somebody else's
 * laundry in it, a paper sent back, a student with one shoe, a page cut out of a diary, two people and a string of lamps,
 * and one question nobody will answer.
 *
 * A page is plain text: a new line is a new paragraph, *word* is said with weight. `page` is the primer circle that
 * finishing the book teaches; `fig` draws one beside the text. tools/books.mjs keeps it honest.
 *
 * Pure: words, and no imports. */

export const ACADEMIES = {
  ring: {
    name: "The Unbroken Ring", sub: "Academy of Pure Magic", motto: "Say it once, and close it.", line: "They have been arguing about one circle for two hundred and sixty years, and it is not finished yet. There is a gap on the north side.",
    founder: "Hesper Vail",
    story: "Hesper Vail came to the Mirror in the forty-first year of the Quiet with a slate and a wheelbarrow, and drew a ring on the shore wide enough to live in. The walls went up on the line of it. She left a gap in the north and would not say why, and every architect since has offered to close it. The scholars inside study what a circle is, which is a different thing from what it does, as they will tell you. In the evenings the founder used to row out on the lake by herself, with two cups.",
    head: { name: "Odile Farrant", title: "Rector", says: [
      "You are standing in a sentence. Do mind the punctuation, it is mostly steps.",
      "People expect us to be able to do more. I could throw a fire at that wall. I would rather know why the wall minds.",
      "What is it, how much, where, in what form, how does it move, how long, and when. Ask that of anything. I have asked it of my breakfast.",
      "The gap in the wall is not a gap. Somebody may need to come in.",
      "You may ask me nearly anything. You will know the other question when you come to it, because I shall offer you tea.",
      "Read the red ink. In this library the truth is generally in the margin."
    ] },
    folk: [
      { name: "Perpetua Lisle", role: "lecturer", says: ["Do you know what light weighs? About a third of a kilogram, to the plain ring. I had to hold my breath.", "A sigil counts by the size you drew it. So stop drawing them all the same size and then being surprised.", "I am not here on Thursdays. It is a standing arrangement. With a bench.", "If you want a man frozen, throw cold. If you want a hole in him, throw ice. You would be amazed who mixes those up."] },
      { name: "Anselm Crake", role: "lecturer", says: ["Eleven in twenty, and twenty-two in twenty-five. They are not my figures. I say so at the start of each lecture now. It takes no time at all.", "I had a prize. It is keeping a door open in Corrin, and I am told that it is doing it very well.", "Null? It is nothing. And here is what it does."] },
      { name: "Merrit Oake", role: "lecturer", says: ["Inside or outside. There is no third place. There is a door, and you are usually standing in it.", "You have three rooms in you. Keep something kind in one of them.", "The infirmary is up the little stair. Any hour. Knock."] },
      { name: "Griselda Fane", role: "librarian", says: ["You may take a book down. You may not turn down a corner. I have a list, and I have a drawer of corners.", "I came back from Corrin with a paper that we ought to have had five years ago. It is under S.", "The index behind the philosophy is not there. Second shelf, behind the philosophy."] },
      { name: "Jessop", role: "porter", says: ["I've been hit by everything they teach here, Miss, Sir. Null's the restful one.", "I take the Reader her letters. I don't read them. She reads them out.", "I kept him down as present, you know. It seemed like asking for it, to put the other thing.", "Mind the goat. That's Corollary. She follows from something."] },
      { name: "Oriel Finch", role: "student", says: ["I drifted into somebody's puddle and we got a whole new page out of it. Tobiah has not forgiven the puddle.", "Two throws, face to face, and it just hangs there. I use it for hats.", "It costs less by the lake. Water does. I thought I had got good."] },
      { name: "Mrs Quillon", role: "cook", says: ["They come in under a door that says a thing that isn't so, and they eat soup under it, and they grow up to be professors.", "Seventeen parts of fire to the hundred and it's steam. I didn't need a book, love, I've got a kettle.", "There's a cup goes out on the north step at night. It comes back washed."] }
    ],
    plaques: [
      ["Over the refectory door", "A THROW GIVES SPEED. (Below, in chalk, renewed daily:) It does not. It gives a push."],
      ["The founder's boat", "Two seats. The second has been re-varnished as often as the first."],
      ["The six weights", "One plain ring of each, in lead: stone twenty-five, water ten, dark three and a half, fire one, air a half, light a third. Please put light back. It is under the others."],
      ["The gap", "This is not a gap."],
      ["Experiment: two throws, face to face", "Begun Quiet 207. The apple has not moved. It is a different apple. We change it on Mondays."],
      ["Statue: Ambrose Tull", "HE SHOWED THAT A MIXTURE MAY BE CALCULATED. He is holding a tray of ice. The thumb is the sculptor's best guess."],
      ["A door, bricked to waist height", "Seminar room four. Fire on dust is lava. We now know."],
      ["A bed in the long dormitory", "Made each morning. On the pillow, a pencil, sharpened at both ends. W. PIKE."],
      ["The question stone", "Six questions cut in a ring for first-years to walk round. The sixth has been filled with plaster, and the plaster is warm."],
      ["Grave, by the water", "HESPER VAIL. AND THEN?"]
    ]
  },
  edge: {
    name: "The Whetted School", sub: "Academy of Sword Magic", motto: "Look, and then.", line: "Two hundred hammers down the hill, and up here somebody being taught, very patiently, to fall over.",
    founder: "Marrable Strake",
    story: "Marrable Strake walked behind the Stone Blade for nineteen days, as a carrier, and came back with one arm and very little to say. In the third year of the Quiet she opened a school above Hob's Anvil, with eleven pupils and a saucepan. She taught them to stand, and to fall, and to say what was in front of them before they drew anything at all. The rest has been added since: what to shut in a blade, how to let it out, and what to have sewn in your collar. They are very polite here. They have all been hit by one another.",
    head: { name: "Dame Ilse Harrow", title: "First Edge", says: [
      "Good morning. That is a nice sword. Now tell me what is in front of you.",
      "A blade is a vessel with an edge on it. Most people only ever learn the edge.",
      "I was beaten by a man with a lamp. I tell everyone. It saves them trying to find out.",
      "If you are near the end of your fire, do not go home with it. Open the door. I was brought up on a farm.",
      "Freeze him, and then arrive. Not a bit of each.",
      "The eleventh page is empty. It is not a threat. It is a hope that you will come back and write it."
    ] },
    folk: [
      { name: "Rhosyn Vey", role: "lecturer", says: ["Swing costs you eleven every time you wave your arm. Go on, wave your arm. Now do it nine times and tell me what you have got left.", "I count trains. It is a habit. It is a Thursday habit.", "Whatever you hang on yourself for later, hang it for somebody who is frightened. That is who will be using it."] },
      { name: "Osric Fell", role: "lecturer", says: ["Stone in your skin. Not in your sword. I have it on a sign, and I have it on a mug.", "Light in the blade for the hollow. For a living man, never. Go and look at the stone in the yard.", "Thirty weight of mail will halve a beginner and it will tickle a master. Your skin does not care which he is."] },
      { name: "Corporal Nettle Dunn", role: "librarian", says: ["I am eighty-two. Draw on me. Go on. ...Too slow, dear.", "The Founder's book has a leaf gone. I know where it is. I had a letter from a cook. I have not told Dame Ilse yet. I am waiting until she has sat down.", "Quiet in here, please. I am trying to hear if it's raining."] },
      { name: "Sister Amabel Root", role: "infirmarian", says: ["Sit. Which of you did it to the other? ...Both. Very thorough.", "Keep forty-five of mana. I do not care how splendid you are being. Forty-five.", "Knocking and running away is six a night. I leave the lamp on for them."] },
      { name: "Jory Slate", role: "student", says: ["Fifteen metres is free! After that you're paying.", "My brothers are Boulder, Cairn and Little Boulder. I'm the fast one. There had to be one.", "Air at your own feet, all at once. Three metres straight up, and it doesn't even singe. Dame Ilse calls it cheating, and then she does it."] },
      { name: "Big Hamo", role: "cook", says: ["Drew it on my arm instead of my sword. See? Everything I picked up for a minute, I broke. That was the good ladle.", "Third form sing in the scullery. I can't get it out of my head. *Wet him first.*", "One saucepan, she started with. It's that one. We don't let it go to the wash."] },
      { name: "Old Ferris", role: "porter", says: ["You'll want to leave your sword at the gate. No, I know. But you'll want to.", "Been a man on this gate since the third year. I'm the ninth. We've had one break-in, and he stayed on as bursar.", "There's a stone up there with a word cut in after. It wants a chisel like the one on that nail. I only dust it."] }
    ],
    plaques: [
      ["On the gatepost", "LEAVE YOUR SWORD. TAKE YOUR TIME."],
      ["The founder's saucepan", "Used daily. If you can read this you have not washed it properly."],
      ["Stone in the practice yard, no name", "HE PUT LIGHT IN IT. (Under this, in a stranger's cutting:) I never felt so well. I am sorry."],
      ["The long wall", "Launches, by reach. Third form to the first line, sixth form to the second. The mark on the bell-tower is Slate, J., and is under appeal."],
      ["A chisel on a nail", "M.S. Took her eleven years to find. Do not borrow."],
      ["Chart over bed four", "You will burn for THREE SECONDS. (Corrected in crayon:) FIVE. (Corrected again, in ink:) He is right. It is three, and it feels like five."],
      ["Experiment: sword filled with stone", "Has been hitting this post since Quiet 294. So has the sword beside it, that is filled with nothing. Visitors are invited to say which is which."],
      ["Statue: the first pupil", "Shown falling over. It is considered an extremely good fall."],
      ["Row of eleven pegs", "The first eleven. Ten coats. The other one is out in it."],
      ["Grave, facing east", "MARRABLE STRAKE. She had long arms."]
    ]
  },
  work: {
    name: "The Workaday Institute", sub: "Academy of Useful Magic", motto: "Who wants it?", line: "They built the railway. They would like you to wipe your feet.",
    founder: "Dorcas Pell",
    story: "Dorcas Pell washed other people's linen for thirty-one years and then founded an institute, because nobody at the other two could tell her about beetroot. The rule is hers: study any magic you like, so long as you can say who wants it, and write it down when it goes wrong. The railway was worked out here, thirty years ago, by a plumber. So were the platform lamps, the shuttering that holds up arches, and the drains, of which they are quietly proudest. There are nineteen volumes of failures on the open shelf, signed.",
    head: { name: "Tobit Ames", title: "Principal, and Drains", says: [
      "Mind the bucket. It is not an experiment. It is a bucket.",
      "A push is shared out by the weight. A pull goes by the square root. That is the whole of a railway, and it was up a drain in Merrow the entire time.",
      "Ask who wants it. If nobody wants it, it is philosophy, and there is a train to the lake at ten past.",
      "A circle is for lighting the lamp. It is not for being the lamp. That is the founder's. I have it over the boiler.",
      "She is always falling forwards, the engine. I think about that more than I ought to.",
      "Did it not work? Good. Volume nineteen, and sign it."
    ] },
    folk: [
      { name: "Hettie Bodkin", role: "lecturer", says: ["Never fire and air in one room with a wet floor. You will say that back to me, please.", "They gave me a silver mangle. It is a joke. It is quite a good one.", "He has the drain too far to the left. But anybody might do that."] },
      { name: "Wystan Pike", role: "cook", says: ["One part fire to four of earth. That's two hundred and sixty. BUNS ARE LESS.", "I had a shoe. It's all right. Someone's minding it.", "You can run right over a lake if you don't look down. I wouldn't, though. I'd take the train. I mean it, take the train."] },
      { name: "Marnie Loft", role: "porter", says: ["Thirty-one lamps. I light them by circle and I keep them by oil, and I say goodnight to them. That last one's not in the manual.", "Hang one. Walk on. Hang another. It's got to be you that hung them both, it won't hold on to a stranger's.", "I've a railway timetable framed over my kettle. It's the best thing anyone's written on the subject."] },
      { name: "Captain Dot Hask", role: "lecturer", says: ["Fire round you? Eat it. Fire, cup, Take. Four mana, and it's all gone inside nine metres. Then lift the beam.", "Cold puts it out. Water keeps it out. Learn which one you've just thrown.", "Eleven cats. Don't sit there, that's Regulation Nine."] },
      { name: "Ephra Quince", role: "librarian", says: ["It is an open shelf. You may read with your mouth full if you will put your name to it.", "The infants' books are at the bottom, where infants are. I would start there, if I were you. I mean that. Try page seven.", "Volume nineteen is out. Volume nineteen is always out."] },
      { name: "Clover", role: "student", says: ["A hundred and twelve circles to the acre. A boy with a can does it for a bun. I've made my peace with it.", "Every field leans. A farmer told me. There is a man who walked six realms with a thermometer to find that out.", "I made a slug very happy once."] },
      { name: "Gudrun Spale", role: "lecturer", says: ["Eighteen seconds. Then it isn't there. So what have you got ready?", "Lava's the better bridge. Half as long again as ice, and you don't fall on your back. No, nobody believes me.", "Forty bridges, nobody hurt. Two boulders I'd like to apologise for."] }
    ],
    plaques: [
      ["Over the front door", "WIPE THEM. D.P."],
      ["A length of rail, in a case", "The first ever laid. It was the wrong gauge. So was the second. This is a school."],
      ["The wash-house door, held open", "By a silver compass. FOR ORIGINAL THOUGHT. It is pointing at the mangle."],
      ["On the wash-house floor, two flags of paler stone", "ADA BIRCH, who could whistle through her teeth. PERRIN, who had come about some collars."],
      ["The beetroot cloth", "Attempts one to nineteen, numbered. There is a corner left for twenty."],
      ["Working model: the Square Root of a Train", "One marble pulls a hat. The same marble pulls a flat-iron. Time them both, and then sit down for a minute."],
      ["Statue: the founder", "She would not sit for it. It is of her coat, on a hook. People leave soap."],
      ["In the ice house, at the back", "One block. NOT FOR SALE. NOT DRIPPING. NOT OURS."],
      ["Kitchen sill, north side", "Bun. Please leave it. It is not for you, unless it is."],
      ["Grave, by the drying-green", "DORCAS PELL. Try again Thursday."]
    ]
  }
};

const RING = [
  { id: "ring_01", at: "ring", kind: "primer", title: "What a Circle Is", by: "Hesper Vail, founder", year: "Quiet 44", blurb: "Eight questions, and what happens to the ones you leave out.",
    fig: [{ on: 1, page: "vigour", cap: "The same fire, and one sign to say where: inside." }, { on: 3, page: "fireball", cap: "Three marks in a ring. Five questions were left to look after themselves." }],
    pages: [
`I taught for nine years before I noticed that I was teaching a list. Fire, thrown. Fire, on a sword. Fire, in the grate. The students learned the list and wanted a longer one.
So I burned it, and sat down with every magic I had ever seen or been told of, and asked each the same things. What is it made of? How much of it? Where does it begin? In what form? How does it move? How long does it last? When does it start? There was always an answer, and after the seventh there was nothing left to ask but *and then what?*, which is only the seven again.
Eight questions. A circle is a sentence that answers them. That is the whole of our art, and it fits on a plate. Everything else in this library is somebody disagreeing with me about the plate.`,
`Read from the centre outwards, as you would read a tree.
In the middle stand the sigils, and they say what. There are six. More than one is a mixture, and each counts for as much as the size you drew it.
Between the middle and the rim stand the signs, and they say everything else. A sign's size is how much of it you mean. Most signs do not mind where they stand. Throw minds very much: the top of the page is the way you are facing, and a Throw on the right-hand side goes to your right. Two side by side add. Two face to face cancel, and what they were throwing hangs in the air, looking from one to the other.
Last is the ring, which closes the sentence. Leave it open and you have a page of ink and nobody hurt.`,
`People ask me how large to draw the ring. Large enough, I say, and they write it down, which is how I know they were not listening.
The ring is how much mana you pour, and it pours by the space inside it and not by the distance across. Draw it twice as wide and you have asked for four times as much. The plain ring, half as wide as the page, takes ten of mana for one sigil. Half as wide again takes more than twenty-two. A small ring, a quarter of the page across, is two and a half, and will light a candle and frighten a cousin.
Beginners draw big because they are nervous. They then spend the rest of the lesson sitting down.
How truly round it is matters less than your aunt told you. A bad ring wastes a fifth at the very worst. A bad *idea* wastes the lot.`,
`Now the part that took me longest. *What you do not say is also an answer.*
Say nothing of where, and it begins in your hand. Say nothing of form, and it is an orb. Say nothing of motion, and it falls, since everything does. Say nothing of when, and it is now.
A triangle in a ring is therefore a perfectly good spell: a pinch of fire, in your hand, that drops on your foot. I have watched forty first-years discover this in one morning. There is a trough of water by the east door. It is not for the horses.
Put Throw at the top and the fire goes where you look. Put Burst at the bottom and it lets go of itself when it arrives. Now you have the magic that every village has a wall for. Nobody in this building will ever call it by a name. We say: fire, ahead, all at once.`,
`I am told that at supper they already argue over whether the circle *commands* the mana or only *describes* it. I founded this house for that argument, so I am not going to spoil it.
I will only say what I saw. I drew a circle once with a mistake in it. I had meant fire, and I drew the bar across, and it was air; and my hat went, and a window. The mana had not misunderstood me. It had read what was on the page with great attention, and done it. It has never once, in forty years, done what I meant.
So: write carefully. You are being listened to by something patient, which has no idea what you want, and would like to help.
The ring round this lake is not finished on the northern side. I left the gap on purpose. Somebody may need to come in.`
    ] },
  { id: "ring_02", at: "ring", kind: "treatise", title: "On Substance", by: "Perpetua Lisle, Reader in Substance", year: "Quiet 299", blurb: "Six elements on a kitchen scale, and why nobody should call them colours.",
    fig: [{ on: 3, page: "spike", cap: "Weight, hardness and a point: three ways of saying the same unkindness." }],
    pages: [
`The first-year essay always begins: there are six elements, and each defeats another, as in the children's game with the hands. I give it back with a scale.
Pour ten of mana, one plain ring, into each and weigh what you get. Stone: twenty-five kilograms, a sack you would think twice about. Water: ten. Dark, which people expect to weigh nothing: three and a half. Fire: one. Air: half of one. Light: about a third, and I had to borrow the pharmacist's balance and stop breathing.
There is your first real fact. The six are not six flavours of harm. They are six kinds of *stuff*, and the least interesting thing about any of them is what it does to a person. Earth is what stays. Air is what goes. Water carries. Fire is motion with nowhere to be. Of the last two I shall say what I can.`,
`Throw does not buy speed. This is the commonest error in the building, and it is carved over the door of the refectory.
Throw buys a *push*, always the same push for a Throw of the same size, and what is pushed decides the rest. One plain Throw sends our sack of stone off at eleven metres a second, water at seventeen, dark at twenty-nine, fire at fifty-five, air at seventy-seven.
To double the speed you want four pushes, not two. I had the sceptics carry the stones back each time until they agreed.
And there is a wall. Nothing leaves a circle faster than ninety-five metres a second. Light gets there on its first Throw with change left over, so a second Throw on light is four mana given to the poor. Fire gets there on its third. If you are putting a fourth Throw on fire, ask yourself what you are really angry about.`,
`Every element may be drawn *turned over*, with Invert standing nearest to it, since a quantity can go down as well as up.
Fire turned over is rime: two hundred and forty degrees below freezing, and almost no weight. It is not fire put out. It is fire owed.
Earth turned is levity, which takes weight away, and is what holds the good cushions up. Air turned is stillness, and draws in where air pushed. Water turned is drought. Light turned is fading, and undoes the living as light undoes the hollow. The hollow do not mind it in the least; I think they find it familiar. Dark turned is dawn, which pushes everything off and makes hidden things plain, and is the only one of the six that has ever made a class laugh.
Invert turns the *nearest* sigil. If two stand close, measure twice. I have made a great deal of accidental soup.`,
`Two apprentices, one push each: a ball of fire, a ball of stone. The same work went into both. Which hits harder?
Stone, by nearly five to one, if by *hits* you mean the blow. A blow is the push times how hard the stuff is, and fire has no hardness at all. Draw the stone as a lance and it is seven or eight to one, since a point spends the push on a smaller place.
But the fire has another hand. It leaves its heat behind, eight times what its blow was worth, and what is dry and passes a hundred and fifty degrees will catch and go on being hurt after everybody has gone home.
So the honest answer to *what is strongest* is a question. Is the target hard or soft? Wet or dry? Heavy? Are you in a hurry? Stone asks nothing of its victim. Fire asks them to be dry.`,
`Light, then. It is called kind. It is no kinder than a comb. Light is *order*: it puts a thing back the way that thing means to be. A cut arm means to be whole, so light mends it. It will do the same for a man who is trying to kill you, promptly and without being asked, and that is why sword schools bury so many of our graduates.
The hollow have nothing they mean to be. Light finds nothing to put in order, and goes on looking. In them it burns at nearly twice the strength it would have mended you with.
And dark I have weighed, and it is heavier than fire. It draws in. It hides. It takes a little and gives a third of that to whoever sent it. The textbooks call it the pull of absence. I asked the Rector, *whose?* and was told that it was not that sort of word.`
    ] },
  { id: "ring_03", at: "ring", kind: "treatise", title: "The Weighing of Mixtures", by: "Ambrose Tull, with corrections in red by P. Lisle", year: "Quiet 212", blurb: "Lava, ice, steam and mud, by the hundred parts. The margins are the good bit.",
    fig: [{ on: 1, page: "lava", cap: "Fire and earth of one size, and Mist to let it lie down." }, { on: 3, page: "icelance", cap: "Water larger, fire smaller, and Invert standing close by the fire." }],
    pages: [
`It is my contention that a mixture is not two things in a bag. It is one thing, with new manners, and its manners may be *calculated*.
Take a hundred parts. Share them out by the size at which each sigil was drawn: two of a size are fifty and fifty, and one drawn double beside its neighbour is sixty-seven to thirty-three. Then ask what the hundred parts would do if left alone in a room. No circle was ever cast that gave another answer.
(*In red:* This is correct, and he was laughed at for it for twenty years. One thing to add. A sigil drawn less than a third of its proper size still counts as a third, and more than twice counts as little over twice. So with two sigils you cannot draw a pinch finer than about one part in seven. Cooks, please note. P.L.)`,
`Of heat. Begin at twenty degrees, that being an ordinary afternoon. Add twelve for every part in the hundred that is fire. A circle of nothing but fire is thus one thousand two hundred and twenty, and I have the tongs to prove it.
Now let some of the hundred be earth. Earth past four hundred and eighty degrees runs. For this it is needful that fire be *full half* of the mixture, and the result is lava.
(*In red:* No. He never tried less. Do his own sum: thirty-eight parts of fire give four hundred and seventy-six, which is a very hot stone. Thirty-nine give four hundred and eighty-eight, and it runs down your sleeve. Draw the earth half as large again as the fire and you have forty, and forty is lava with a fifth more weight in it than he got. Half the ponds in Stonemarch were made by people who had read only the black ink. P.L.)`,
`Of water in the fire. Water carries heat off, and the more there is the more it carries. Take the heat the fire would have made, and let the water keep back seven-tenths of its own share. Half and half: six hundred of heat, less thirty-five in the hundred, and twenty for the afternoon. Four hundred and ten. It is steam, and it scalds, though less than you would hope, and hides you better than any cloak.
Sixteen parts of fire to eighty-four of water is ninety-nine degrees, and is hot water. Seventeen is steam. There is no more delicate line in nature.
(*In red:* True to a degree. I went and stood in it. Anyone who wishes to know what the seventeenth part feels like may read the infirmary book, under L. Past seventy parts of fire the water has stopped mattering, and you simply have a rather damp fire. P.L.)`,
`Of ice. Turn the fire over and it takes away: about two and a half degrees for each part, from the same twenty we began with. Seven parts of rime in a hundred of water leave it at two degrees, and wet. Eight, and it is ice.
Observe that ice is as hard as stone and not half its weight. It flies better. It has a colder temper. And if you go on adding rime it grows *softer*, not harder, for the water is what is hard. Past seventy parts you are throwing a bitter wind.
(*In red:* I have nothing to correct on this page and it has annoyed me for a week. The Ice Lance as taught has about thirty-eight parts of rime to sixty-two of water. For breaking a door, use less rime. For chilling what is behind the door, use nothing else. P.L.)`,
`Of the rest, briefly, as the lamp is low. Water in earth is mud, which holds the feet, and it is only truly mud when neither is more than two-thirds. Earth in air is dust, which blinds. Water in air is fog, which hides you, and hides *you* from yourself. Light in water is growth. Light in earth is crystal, nearly as hard as stone, and it still mends whoever leans on it. Dark in earth is gravity.
In each case about a third is the door. Below a third the lesser thing is a flavour; above it, there is a new thing in the room.
(*In red:* A third is a good rule for a man with a low lamp. But hot things obey the thermometer and not the rule: lava and steam come in early and stay late, and three parts of earth in a great fire will spit. He never says what light and dark make. He wrote *see next volume*. There is none. P.L.)`
    ] },
  { id: "ring_04", at: "ring", kind: "treatise", title: "On Charge, or the Balance of Fire and Air", by: "Professor Anselm Crake", year: "Quiet 274", blurb: "The celebrated proof. Awarded the Silver Compass. Do not ask the launderers.", page: "spark",
    fig: [{ on: 2, page: "spark", cap: "Equal fire and air, dropped as a lance from twelve metres up." }],
    pages: [
`It has been the good fortune of this author, alone and by the exercise of pure reason, to discover the origin of lightning.
Consider fire. Fire is heat, and heat must have something to sit in. Consider air. Air is push, and can hold nothing. Draw them together, and so long as one is plainly the master, the other serves: a large fire with a little air is a *fanned* fire, hotter and wider; a large air with a little fire is a warm wind.
But make them equals. Now the heat has nowhere to sit, and the push has nothing to lean on. Neither will serve. They come apart, and what flies out from between them is charge.
It is cold. That is the elegant part. Perfect lightning, by my calculation, stands at twenty degrees, the same as the room. What it does to people is not done by heat.`,
`I now give the famous limits, on which my reputation rests.
Divide the lesser of the two by the greater. If the answer is under eleven in twenty, there is no charge at all, however you may wave your arms. From eleven in twenty it begins. By twenty-two in twenty-five it is complete, and every part of both has gone over. Between those marks it is a quarrel only partly begun: fifty-eight of fire to forty-two of air is lightning, but there is nearly five hundred degrees of plain fire still in it, unspent.
In practice: draw the triangle and the barred triangle as *twins*. Not nearly twins. If one is smaller by an eighth you have lost nothing. If it is smaller by a third you have lost most of it, as any mangle will show.
The reader need not enquire how these figures were come by. They are beautiful, and that is sufficient.`,
`The circle that is taught in this house is as follows. Fire and air in the middle, side by side, of one size. On its rim, and read first, a small ring with two signs only: Afar, to begin where you look, and Above, a quarter over plain, for twelve metres up. That is *you*, reaching. In the great ring, to one side, Lance. To the other, Draw, which pours in seven parts more for every ten.
There is no Throw. Fire falls slowly and stone falls fast, but charge does not fall: it *arrives*. From the instant the circle is spent there is no time in which to step aside.
The height costs next to nothing, there being no weight to lift. The whole is twenty-two of mana. A single plain thrown lightning is seventeen, and does half as much; though if you throw it as a lance it will go down a whole file of men, leaving a third of itself in each.`,
`On water. Charge goes through what is wet. A soaked man takes it half as hard again as a dry one, and passes it to his neighbour; from him it will leap to a second, a third and a fourth, each getting three-fifths of the last. Wetness lengthens the leap.
Worse, or better: if it comes down upon wet *ground*, it goes through all the wet that is joined to that place, out to some nine metres, and into everybody whose feet are in it. The caster is not excused. It has been observed that persons at a distance are affected.
It follows that a bucket thrown first is worth more than a second bolt. It follows also that one ought not to work in fire and in air at the same time in any room with a wet stone floor of eleven flags by nine, a drain in the middle, and one door. I mention this figure merely as an example.`,
`Objections have been received. I am asked how a man who has never been seen in the practice yard obtained the figure of eleven in twenty. I answer: by thought.
I am asked why the example floor is eleven flags by nine. I answer: one must say something.
I am asked by a person in Corrin, who signs herself with an occupation, whether I have ever met anybody named Ada Birch, or a boy who came about some collars. I have not had that pleasure, and I have asked the porter not to bring me any more of those letters.
The Silver Compass is on the mantel in the senior common room. It is a handsome thing. I find that I sit with my back to it. The draught, I expect.
(*Below, in another hand, small and very neat:* Workaday Institute, report shelf, Quiet 270. Read it. G.F., Librarian.)`
    ] },
  { id: "ring_05", at: "ring", kind: "dispute", title: "Null: A Quarrel in Seven Letters", by: "A. Crake and P. Lisle", year: "Quiet 302", blurb: "What is left when light and dark are both right. Kept by the porter who carried it.",
    pages: [
`*Crake to Lisle.* Madam. You have told the second year that light and dark together make *something*. They make nothing. It is in the name. Kindly stop.
*Lisle to Crake.* Dear Professor. I drew them side by side, twins, in a plain ring, and threw the nothing at the junior porter, with his consent and a cushion. He had Stone Skin on, and a good breakfast's worth of mana. The nothing struck him about as hard as a rolled-up towel. He says his skin went soft like a turned-off tap, that every circle he tried for the next two seconds stayed on the page, and that he was thirteen of mana poorer than when he came in.
If that is nothing, I should like to know where it learned to pick pockets. I have paid him for his time. He would like it written down that his name is Jessop.`,
`*Crake to Lisle.* An absence may be *felt*, Madam. One feels a missing stair. The porter was struck by the lack of light and the lack of dark together. It is quite simple.
*Lisle to Crake.* I like the stair. But a missing stair does not hang in a doorway for four seconds after everyone has gone. When my light and your dark cross in the yard, thrown by two people from opposite ends, they spend each other part for part; and if there was enough of both, there is a pale cloud left where they met, and it belongs to nobody. I walked a lantern-moth through it. The moth was well. Its *light* went out.
And it is not all or none. Three parts light to one of dark is still called light, but it mends only half as well. There is an argument going on in there, and you can hear it through the wall.`,
`*Crake to Lisle.* You will be telling me next that it is useful.
*Lisle to Crake.* Dame Ilse Harrow of the Whetted School uses it every week, and has asked whether we do it by the barrel. She says the great trouble with a mage is all the things they have put on before breakfast. One touch of null, and off they come: strength, speed, the hard skin, whatever was in the sword. She calls it *knocking and waiting to be let in*.
It eats what stands, too. A stone wall of ten mana, meant to last a good while, was gone at the first throw. For each part of null, the other fellow's magic loses one and a half. I know of no other bargain like it.
It leaves on your own friends whatever they are wearing, but it will silence anyone it touches for a breath or two, and lighten their purse of mana. So do not stand in it either.`,
`*Crake to Lisle.* I have been to the yard. I went in the evening so as not to be a spectacle. Jessop held the lantern.
I drew the sun and the crescent. I do not believe I have drawn anything on the actual ground since I was a student. They came out of different sizes, and I got a rather poor shadow, and Jessop said, kindly, that it was a windy night. The second time they were twins.
Madam, I expected to see nothing. I had my sentence ready. It was *white*. It hung there, and I put my hand in it, and for a moment I was not holding up any of the things I hold up. I had not known they had a weight.
I do not concede the point. I merely report that I stood there until it went, and that it was longer than four seconds, or seemed so.`,
`*Lisle to Crake.* Then we have the same evidence at last, and may properly disagree.
You say: light is order, dark is the want of it, and null is the zero between. I say zero does not empty a porter's pockets. Light sets a thing in order; dark draws a thing away. Pull equally from both ends on the string that holds a spell together, and what happens to the *knot?*
It comes undone. That is all null is. It has no quarrel with bodies. It is what the world does to a circle when it is not taking sides.
*Crake to Lisle.* You have a gift for making a fact sound like a person. I shall go on calling it nothing, but I have changed the lecture. I now say: *it is nothing, and here is what it does.* They write that down a good deal more quickly.
You left your scarf in the yard. Jessop has it. He asks if there will be another cushion.`
    ] },
  { id: "ring_06", at: "ring", kind: "treatise", title: "The Door", by: "Merrit Oake, Canon of the Inner Side", year: "Quiet 287", blurb: "Fire outside is a fire. Fire inside is a strong arm. The wall is all there is to it.", page: "eater",
    fig: [{ on: 0, page: "mending", cap: "Light, and the cup that means: in here." }, { on: 4, page: "eater", cap: "Dark for hunger, Dome for a mouth, Absorb for a throat." }],
    pages: [
`There are not two kinds of magic. There is one kind and a door.
Let ten of mana go as fire and it burns the hedge. Draw the same fire with Vessel, the sign like a cup, and it is shut inside you instead. It is no cooler. But a body does not know what to do with heat except to *use* it, and you hit nearly half as hard again until it is gone.
Each of the six has its indoor manners. Stone within is a hard hide, and takes two-fifths off a blow. Air is quick feet and a longer jump. Water is breath and mana returning sooner. Light mends. Dark goes unnoticed. Lightning is quick *hands*, which is not the same as feet, and is wasted on people who have nothing in them. Levity lets you fall like a leaf.
Lava within does very little. It is too busy being angry with itself.`,
`Of rooms. A body has three. Fire in one, stone in another, light in the third: each keeps to itself and you have the good of all. Put in a fourth thing and the oldest is turned out into the street.
It was not always so with everybody. There are old pages that mix the lot in one great inner pot, and the entry for what happened then reads: *strength, followed by stone skin, followed by a small volcano, aged thirty-one.*
More of the *same* is let into the same room, and is a poor bargain. The room keeps the larger pouring whole, and a third or so of the smaller. And strength does not grow as the mana does: four times the mana for twice the arm. Better to be adequately strong and adequately fast than to be a giant who cannot find the door.`,
`Of what is heard through the wall. The rooms are apart, but nobody ever built a wall that was deaf.
Put fire beside air, and in the quiet you will find your hands are quicker than either accounts for. That is a little lightning, two-fifths as deep as the shallower room, made by neither and belonging to both. Earth beside light hums of crystal. Water beside light is *green*, and one heals like a hedge.
Put fire beside water and there is no music. Each does its work, and each wears at the other, and what should have lasted thirty-six seconds is gone in twenty-three.
They are not idle, either. Let somebody throw fire at you when there is water within, and the water gets up and goes to the door. It will meet three parts in five of what comes, if there is enough of it, and there is that much less of it after. Thank it. Then draw it again.`,
`Of how long. Whatever you shut in stays twelve seconds for the asking. After that you pay, but at the servants' rate, a fiftieth part of the whole for each second, where a thing held outside costs you a tenth. This is why the old are always warm and the young are always tired. One Bind of plain size makes twelve seconds into thirty-six; a second makes it a minute.
Of getting it out. Draw Release, with no sigil at all, and whatever is stored steps outside and becomes weather again. The door keeps a tenth. Do not let it go stale first: a thing nearly at the end of its time comes out as less than three-quarters of what a fresh one would. I have stood in the yard and watched a man open the door with great ceremony upon a warm draught.`,
`Now the door shut from the other side, which is Absorb: what strikes you goes in. The door keeps three tenths, being by this time rather tired of us.
It wants something to be struck, so we give it a Dome, a shell some two metres each way; and we make the shell of dark, which has the appetite. This is the Spell-Eater. It costs thirty-four, and stands near fourteen seconds. A fire thrown at it is not turned aside. It is *eaten*, and you are the stronger for it, in the very way that fire would have made you strong. A blow from a sword goes in as stone.
It is not bottomless. It will take one good fireball easily, and begins to groan at the second. And mark this: it stops what comes from *outside*. Whoever is within the shell when you raise it is your guest.`,
`They ask me why a canon should have charge of this, there being no god in it. I say, come and see the infirmary at night.
There was a girl here with a fever, in my second year. Nobody could throw light at her, because she would not lie still. So the Rector of that time sat by the bed, and drew the cup, and looked at the child, and put it *inside* her. That may be done. If you reach first, with Afar in a little ring of its own, and one of your own is where you are looking, it is they who are the vessel.
She is on the staff now and does not remember.
All day we tell the young that magic is what you throw. Somebody should be standing at the other side of the building to say that the greater part of it was never seen by anyone, and went in, and was kept warm there.`
    ] },
  { id: "ring_07", at: "ring", kind: "manual", title: "The Price of Everything, With Working", by: "Cuthwin Dray, Bursar", year: "Quiet 295", blurb: "How to read the bill. The Bursar would like you to read the bill.",
    fig: [{ on: 1, page: "wall", cap: "Thirty-two of mana. Twenty of it is for not falling down." }, { on: 3, page: "meteor", cap: "Two Gathers have paid two-fifths of this bill." }],
    pages: [
`I am not a mage. I am the person who was asked, in my first week, to find out why nine hundred candles had been bought by a school that can make light. I have since read every circle drawn in this building as I would read a tradesman's account, and it has saved us a roof.
Begin with *the stuff*. One sigil in a plain ring is ten. A second sigil does not make it twenty: it makes it about sixteen, if both are of proper size. The third adds less again. Draw, at its plain size, adds seven to every ten and gives you a denser thing in the same form.
Everything after that is priced *upon the stuff*. This is the only sentence in my book that matters. A large circle pays more for every small thing you ask of it.`,
`*What is dear.* Time is dear. A thing that stands about costs a tenth of its stuff for each second past the second. Our Stone Wall is twelve of stone and twenty of waiting. Before you draw Bind, ask how long the wolf is likely to be.
Height is dear if you lift stone, and nothing at all if you lift fire. Stone set eight metres up is three and a half; set thirty metres up it is thirteen. Fire at thirty is half of one.
Breaking is a quarter of the stuff. Seeking is a sixth. A strand and a turning are a seventh each. Circling, a drawn path and Mercy are a tenth each, and I will hear no complaint about the tenth for Mercy. A Throw is four, flat, whatever you throw. It is the one bargain that favours the large.`,
`*What is free.* I found, to my surprise and the staff's, a good deal that is free.
Form is free: lance, edge, wall, dome, all one price. (Mist outstays its welcome by a second and pays one tenth.) Burst is free. Afar is free, with its little ring. Wait is free, and unused. Around is free. The *whens* are free: Strike, Hurt, Touch and the rest ask only that you find them room.
Many is as good as free. The whole is fifteen in the hundred dearer than one large piece, and there are three of it, or five. But hang a joined ring from it, and each of the five carries that ring, and pays for it, five times over. This is how the Astronomy tower was lost.
Take is better than free. Stone from a boulder, water from a pond, flame from a hearth: four-tenths of the price of making it. The boulder is then gone. Apologise to whoever was sitting on it.`,
`*What pays you back.* One sign only: Gather. For each second you stand waiting, an eighth comes off the bill, down to a half; and what you get at the end is stronger, not weaker. Four seconds is the most that pays. After that you are merely posing.
Two plain Gathers make a little over three seconds. The great circles all have them. The Falling Star is seventy-seven of stuff and forty of height; it leaves the yard at seventy-two, and then the lines, past thirty of mana, keep a share, and a growing one. Ninety-five. I have the receipt framed.
Each ring keeps its own share. Two of twenty-five lose nothing. One of fifty loses eight.
*Waste.* An untidy ring may cost a fifth more. A page with all its signs on one side throws to that side, and may cost an eighth. I see these two every week, spilled on the floor and swept up by Jessop.`,
`*Where you are standing.* The same circle has two other prices, and neither is written on the page.
Drawn upon the air, it costs an eighth more than upon skin or steel, and takes above half as long again to wake. Have your daily circles put on something.
And the land has opinions: a kind place takes off as much as three-tenths, and a cross one adds half that. See Speight, whose boots I also pay for.
*How to be rich.* Stop. For three seconds after casting your mana creeps back. After three seconds it returns at one and seven-tenths the rate, and eight seconds after anybody last hurt you, faster still. The fellow who casts five small circles with a pause between has out-spent the fellow who casts without stopping. This is also true of money, but I have given up saying so.
The candles were for reading. The mages could not hold a light and a page.`
    ] },
  { id: "ring_08", at: "ring", kind: "journal", title: "The Lie of the Land", by: "Thorley Speight, Surveyor of Leanings", year: "Quiet 296", blurb: "One pair of boots, six realms, and what a candle costs in each of them.",
    fig: [{ on: 2, page: "fog", cap: "Half water, half air. I drew it by a lake in a wind and was nearly paid for it." }],
    pages: [
`*Mirror shore, dawn.* I have a circle for a single candle, a circle for a cup of water, and four others, all of ten mana on the page. I have been told to walk about Aurel casting them and to write down what they really cost. The Bursar has asked me to do it quietly.
By the lake at first light: water, eight and a fifth. Fire, near eleven. Light was cheap too, and I thought I had made a mistake, but the sun was just up. I cast all six again at noon and light was still cheap. I cast them at midnight and it was dear, and dark had come down in its place.
So the page is not wrong. It is only half of the bill. The other half is where you are standing, and what o'clock it is.`,
`*Hob's Anvil, then the Deep.* Under the mountain, stone is seven where the page says ten. That is the most I have ever had off. Air in the same gallery is eleven and a half, and it is the worst I have ever had put on.
I believe those two are the ends of the ruler. A place may forgive you three-tenths and may fine you half that. And it always fines you for the *opposite*: water against fire, air against earth, light against dark. A place cannot dislike a thing. It can only be fond of the other one.
Each realm has its own habit, faint and always there. Over the habit lies the weather. On the high road above Slate in a gale I threw stones about for the pleasure of being overcharged.`,
`*Of rime.* This one is worth your subscription. I had supposed that fire turned over would still be fire to the land. It is not. Beside a river, rime is *cheap*, and falls exactly as water does, because what the land weighs is which end of the see-saw you are on. Turn water over and drought is cheap by the Kiln. Turn earth over and levity is cheap upon a height.
So an ice circle on a lake shore is discounted twice, once for each sigil. Frost mages have always said they work better by water. They thought it was the view.
A storm leans to fire and to air at the same time. That is, it leans to lightning. If you have ever had the feeling, on a hill, in the thunder, that you ought to draw something: that is why. Go indoors.`,
`*Of wearing a place out.* I sat on a milestone and cast my candle until I was tired. Nothing changes in the price. What changes is *you*: the mana comes back slower. When I had spent a hundred in the one spot, it was returning at two-thirds. At two hundred, one-third, and there it stops; a place is never quite rude.
Then I got up and walked fifty paces, and it was as if I had never cast at all. The mana lies in fields, and each field keeps its own purse. Leave it alone and it is half full again in half a minute, and as good as new in two.
It is richest round the World Tree, more than twice what it is in any street. Woods are a little better than fields. Holy ground is good, whatever you believe. Towns are thin. We have been leaning on them.`,
`*Of warmth.* While I was at it I carried a thermometer. An ordinary day is eighteen degrees. Night takes off five, steady rain three. Above ninety metres or so you lose nearly half a degree with every metre you climb, so that a hundred and thirty metres up it is freezing at noon, and on the top of the Hale Wall it is sixteen below, and five worse than that when the sun is off it.
I set this down because a circle is *in* the weather. The page will tell you what you made. It will not tell you what will have happened to it by the time you have finished admiring it.
On mild ground a thing keeps the temperature you gave it. That is all a mild day is: a day on which the air has no opinions.`,
`*The Scar, from the rail.* They let me go as far as the last fence. It is rich there, two-fifths over what the fields have, and nothing grows. It leans to fire and to dark together. No other country does that.
The air is fourteen degrees warmer than it has any reason to be. Not hot. I took it at noon, and at dusk, and at four in the morning with my teeth going, and it was always the same fourteen. Weather goes up and down. A forge goes up and down. I held the glass and tried to think what I had ever met that stayed as warm as that, all night, without anyone feeding it.
I have written to the Rector asking what the mana in the Scar *is*. I had a very civil reply about my boots.`
    ] },
  { id: "ring_09", at: "ring", kind: "letters", title: "Letters from Hob's Anvil", by: "R. Vey. Found inside 'The Weighing of Mixtures'", year: "Quiet 300-303", blurb: "Not catalogued. The Librarian knows perfectly well they are here.",
    fig: [{ on: 3, page: "tieline", cap: "Drawn on the back of a grinding bill." }],
    pages: [
`Reader Lisle. You will not remember me. I am the one who asked, at the end of your lecture on fading, whether it would hurt a ghost, and you said, *only its feelings.* I have thought of very little else.
I teach third-form sword at the Whetted School. I am told you want practical numbers. Here is one. A sword with fire in it gives up about a quarter of its fire's worth with each blow, and is only *three parts in the hundred* the poorer. It is not poured out. It is more like introducing somebody at a party, who comes home a little tired. After thirty blows there is still two-fifths of it. Your book says otherwise on page ninety.
I liked your book.
Rhosyn Vey`,
`Dear Reader. Thank you for the correction to page ninety, and for the slip of paper with my name in the margin. My form have seen it. I will never hear the end of it.
You ask if I can test whether two spells might be held *together*, not mixed, only joined, so that each stays what it is and yet each knows about the other. You say it has been on your mind. You say it would need a sign like two posts with something slack hung between them.
I drew what I thought you meant, on the yard wall. I hung a light. I hung another. There is a line between them, Perpetua. It sags a little in the middle.
I am going to go on calling you that unless you object.`,
`Perpetua. Results, since you will scold me if I send only the rest.
It will reach thirty metres, and not a hand more. Once it is there you may stretch it to thirty-four. Whatever walks through the line is touched by *both* ends at once. Two fires make a fence. Two lightnings make a better one. I put up two lights and sent through a hollow, a farmer and a goat: the hollow regretted it, and the farmer's knee is better than it has been since harvest. The goat was well to begin with.
It passes me by, always. I drew it, so I may walk through. And if one end is strong and the other weak, they even out, slowly. In eight seconds you can hardly tell which was which.
I thought you would like that one.`,
`My dear. No. I did the sum as well. I was going to pretend I had not.
From my window to yours is two thousand three hundred and fifty metres. That is seventy-nine lengths of line, and eighty lamps. A lamp of the size you drew burns for fifteen seconds. One person must hang them all, for a line only runs between things that the same hand has tied. So I should have to go from Hob's Anvil to the Mirror in fifteen seconds with a pencil. The mare says no.
I tried it a different way and stood on the roof with one lamp, on the off chance.
The people at the Institute want to use the sign for signals. They have asked me what it is *called*. I said I would have to ask the person at the other end.`,
`P. All right. *Tie*. It is a good plain word and it was your turn.
I had a student stopped cold in a duel today by a man twice his size, and he told me afterwards that he had not been afraid, because he had one lamp in the yard and one behind him, and he could feel that they were level. I did not know what to say, so I told him his feet were wrong.
I have looked at the railway timetable. It is a dreadful document. But if I walk down to Dunmark on a Thursday, and you are on the train that leaves Vantry before noon, then there is a bench on the up platform, the fourth along. They do not run far apart. If one missed one's train, there would be another in about four minutes. One could go on missing them for some time.`
    ] },
  { id: "ring_10", at: "ring", kind: "treatise", title: "Two Spells in One Place", by: "P. Lisle and the second year", year: "Quiet 302", blurb: "What pours into what, who owns the puddle, and why not to stand in the seminar room.", page: "regrowth",
    fig: [{ on: 4, page: "regrowth", cap: "Light and water of one size. It is called Greenward, and does not ask your name." }],
    pages: [
`In the spring term we hung clouds in the seminar room, two at a time, and wrote down what we had when they touched. There were thirteen kinds of cloud, and seventy-eight pairs, and the ceiling is to be repainted.
The rule is dull and marvellous. *It is the same sum.* The world takes both magics, adds up what is in them by weight of mana, and works out what that would be, precisely as it would have done if one person had drawn the lot in one ring. Fire poured on air is lightning. Water on earth is mud. Light on water is growth, dark on fire is black flame, dark on earth is gravity.
So whatever can be drawn in one circle can be made out of two, by two people, who need not have been introduced. We found that a good thought in the first week and a very bad one by the fourth.`,
`*First, they settle their quarrels.* If there is hot in one and wet or cold in the other, or light in one and dark in the other, those spend each other part for part, before anything else is considered. What is over goes on. What is spent is left hanging where they met: steam from the first sort, null from the second.
This is why fire on water never gives you a nice even bath. It gives you less fire, less water, and a room you cannot see across.
*Only then are they poured.* And only if something *new* would come of it. Fire on lightning is still fire and lightning, side by side, not speaking. A cloud of fog and a cloud of water pass through one another like people from the same village.
It is by the *name* of the new thing that you know them poured. Of our seventy-eight pairs, thirty-eight made something. Jessop says thirty-nine, and means us.`,
`*Who carries whom.* If one is flying and the other hanging, weigh them. Let the flier be six-tenths as heavy as the hanger, and it carries the other off with it. If it is lighter, it is caught, like a wasp in jam. A fireball into a cloud of air goes in as fire and does not come out: there is only a cloud of lightning, much surprised.
A boulder thrown through a fire cloud comes out the far side *as lava*, still going, which won us our one broken window.
The lesser of the two gives up nine-tenths of itself to the whole. The last tenth is spent in the argument.
*Who owns it.* Whoever put in more. This matters extremely, as it decides whom the thing will spare. If you hang up a modest cloud of air, and an enemy puts a larger fire through it, that is the enemy's lightning.`,
`*What will not be poured.* A dome. Anything circling somebody. Anything that stands up on its own feet, a wall or a pillar of stone, ice or crystal; that has to be melted first, or broken. Bare mana, which has no opinions. And a mixture still waiting on its Turn is held apart by the mana that made it, and nothing gets in until it has come to its senses.
*Some surprises, in order of cost.* Dust on lava gives you stone: a cloud of dust is the quickest way to put a lid on a hot floor. Water into lightning is a *storm*, which is wet and charged at once, and you will be standing in it. Dark into lava is black flame. Light on dust is crystal, and pretty, and falls.
Fire on dust is lava too. This was the ceiling.`,
`The kindest thing we made all term was made by accident, when Oriel Finch's light drifted into Tobiah Rusk's puddle.
Growth. It smells of the morning after rain. Drawn properly, in one ring somewhat over plain, light and water twins, with a large Mist and a Bind across from it, it lies round your feet for fourteen seconds and takes fifty-two of mana. We call it Greenward. In five seconds it will mend a badly cut man entirely.
It mends *anyone*. It also takes hold of the feet of whoever is not your friend, and it does both of these to the same person, so that your enemy stands there rooted and getting better. Tobiah thinks it is a fault. Oriel says it is the only spell in the book that has ever given two people time to talk.
They are both writing papers.`
    ] },
  { id: "ring_11", at: "ring", kind: "treatise", title: "A Grammar of After", by: "Odile Farrant, Rector", year: "Quiet 292", blurb: "Joined rings, pointed corners, and things that arrive as something else.", page: "latefire",
    fig: [{ on: 0, page: "meteor", cap: "The small ring at the foot has nothing to say until the large one has finished." }, { on: 6, page: "latefire", cap: "Turn stands close by the fire. The fire is running late." }],
    pages: [
`Every sentence may be followed by another. Let a smaller ring touch the rim of a larger, and it means: *and then.* It is a whole sentence with its own middle and its own signs, and it wakes where the first one comes to an end, facing the way the first was going.
If the first was thrown, the second begins where it lands. If the first was held, when it fades. If the first was shut inside a vessel, the two go together, since a thing indoors has no end that anybody could stand beside.
Several rings may touch one rim, and they all wake together. And they may have rings of their own. I have seen five deep, on a table-cloth, and we all moved to another table.`,
`It is cheap to say *and then*. A small ring a little under half the size, touching a thrown stone, adds two of mana to fourteen. But each ring you hang costs the page *room*: two of strain for the ring itself, on top of every mark within it, and that, not mana, is what will stop you. Skin will bear five or six when you are young. A decent sword, four.
So be brief. The best joined ring I know says only: fire, all at once. It is the difference between a stone and a stone with an opinion.
Beware of *Many* in the first ring. Each of the five things you throw carries the whole of what follows. It will be what you asked for. It is nearly always what you asked for.`,
`*Of figures and paths.* The figure pen draws a form by hand, and the outline is the thing. People take pains over its beauty. The world looks only at its sharpest corner.
Measure that corner. If it is narrower than twenty-four degrees, the figure is as keen as any Lance. Up to sixty-three it will still go through a man and trouble the man behind him. A square corner stops in the first thing it meets. The wings touch whomever they pass over. The little face makes no difference whatever, and I would not dream of telling you to leave it out.`,
`*Of figures that stand.* A figure left to itself is thrown, and flies flat with the top of the page going first. But put a form beside it, and the form says how it *stands*. With Wall you have drawn a thing seen from the front: go round a doorway and there is a doorway. With Pillar you have drawn a floor-plan, and up it comes. With Mist it lies upon the ground, and keeps to the line.
Shut the line and it is solid. Leave its ends well apart and only the line is, and the gap is how one gets in. A pen, a moat, a lane.
The path pen draws a flight. The first point is your hand. A thing upon a path does not fall and is not hurried: it takes its whole life about it, so if you want it quick, do not Bind it.`,
`*Of what is left over.* I was sixty before I noticed this, and it had been on every page I ever marked.
Hang on the rim a ring with *no sigil in it*. For years I put a red line through these. It says how, and never says of what. But there is always a what: there is whatever the last ring left. All of it, if its time ran out. Two-fifths, if it landed, for the ground has had the rest. A quarter, if it burst. Less a tenth at the door, as ever. So a stone may roll, and then stand up as a wall, and it is one stone, and you have paid for one stone.`,
`*Of asking.* Put a *when* on a hanging ring, and it does not ask about you. It asks about the thing it hangs from. Has that struck somebody? Is anybody near it? Has it been hit? Is it nearly spent? Has it begun to fall?
And a ring drawn altogether *inside* another, touching nothing, is shut in it like a stone in a plum. It has to be carried. It comes out when the plum is opened, and does not mind who by. I have asked the kitchen to stop putting this to the test.`,
`*Of coming in late.* For some years I believed that a circle had one moment, and that all its sigils were in it together. Turn says otherwise. Set it close beside a sigil, and that one is late. The magic sets out *without* it, being whatever the others make, and part-way there the last one comes in at the door, out of breath, and it is all a different thing.
The circle taught here is earth and fire, with Turn beside the fire. It leaves the hand as stone. A little over a quarter of a second later, some five paces off, it is lava. A larger Turn is later.
What is it *for*? Weather and other people's magic cannot get into a thing that has not finished arriving. A pool of lava held in a thunderstorm is crusted over in four seconds. Bring its fire in late, and it lies as quiet stone for four, and only then begins.`,
`I am asked at every dinner whether a circle can have *before* as well as after. Whether there might be a ring that runs when the first begins to be thought of.
I do not know. I have a feeling about it, and a Rector ought not to have feelings in print.
But I will say this. All our *afters* are arranged by somebody who will not be there to see them. You draw the small ring now, while you still have the pencil. You say: when this ends, let there be a light. Then you let go of the page. It is as near as our trade comes to a promise.
The founder left the ring of this house open, on the northern side. I have often wondered whether she had simply not finished, or whether that gap is where the next one is meant to touch.`
    ] },
  { id: "ring_12", at: "ring", kind: "journal", title: "Stolen Notes for the Second Examination", by: "Wystan Pike", year: "Quiet 297", blurb: "Property of W. Pike. If found, return. If W. Pike not found, see last page.",
    fig: [{ on: 1, page: "quench", cap: "Q.4. 'Wet him FIRST.' Two marks, and one off for the capitals." }],
    pages: [
`GOT THESE FROM THE DESK. Will put them back. Answers are mine, so it is hardly even stealing.
*Q.1. A candidate wishes to boil a kettle. What share of fire?* One in six. Any less and it is only a hot bath. (*Red ink, not mine:* Correct. How did you get the red ink to answer you? Because I found these, Pike, and put them back in your bed. P.L.)
*Q.2. Which flies further, a stone or a fire, thrown up at the same slope?* Stone. It is heavier so it keeps going. (*Red:* No. Go outside. The stone came down at nine metres, the water at twenty. The fire was still going at a hundred and thirty when it ran out of time. What is thrown with one push goes further for being *lighter*.)`,
`*Q.3. State what a Throw buys.* A push, not a speed. I know that one because it says the opposite over the refectory.
*Q.4. You wish to freeze a man solid. You may cast twice.* First water, then rime. Rime alone wants two goes on a dry man and one on a wet one. Not the Ice Lance, it only chills him by a third of what you need, it is mostly for stabbing. WET HIM FIRST. He stays put about two and a half seconds. Bigger ones less. (*Red:* Good. Why does the lance not do it?) Because nearly all of it is ice, and ice is cold *and hard*, and it is the cold that freezes you. (*Red:* Pike, that is the best sentence you have written in this building.)`,
`*Q.5. A puddle lies under frost. Describe its uses.* It is ice underfoot, and anybody running falls down. Walking is all right. In the snow a puddle does it without being asked. Also did you know that if you put frost on a LAKE it holds you up. One plain throw of rime gives a patch about five paces across, and it stays near twenty seconds. If you throw the next one before the first has gone you could walk right over.
(*Red:* You could. The mathematics is quite sound. Fourteen of mana for each throw, and you get about seven a second back if you rest, and you will not be resting. Do the sum for the *middle* of the lake, Pike.)
Did it. Comes out all right if you run. But then it is slippery. Comes out all right if you *don't look down.*`,
`*Q.6. What is the mana in the Scar?* There is a line through this one. Somebody has put the line through so hard that it has gone through to Q.7.
I asked Jessop why. He said it is on the paper every year, because it was the founder's own question, and every year the Rector of the day takes it off. I asked what the answer was. He said he only knew it was warm.
I asked Professor Crake and he looked at the mantelpiece.
I have been thinking. Everyone keeps asking *what* it is. That is a substance sort of question. But my gran used to say, if there is a light on in a house, you do not ask what the light is made of. You ask who is up.
Nobody has marked this page.`,
`Midsummer. Cannot sleep. The Mirror is flat as a plate and there is somebody *on* it.
Right out in the middle. Small. Standing, or I think standing. Not in a boat. I thought it was a heron. A heron would not wave.
I have the rime page, and about ninety of mana, and it is by water so it will come cheap. I have done the sum. It is all right if I run. If I hold the cold on it properly the whole way I think the whole lake might take. It would only be for an hour. No one would mind for an hour.
I'll take my shoes off for the grip. No, the ice. *One* shoe.
(*Red:* The lake was frozen from shore to shore when we came down. It has not been explained. We found this book on the bank, and no footprints but his going out, and then beside his, for a little way, some smaller ones. We have left his bed made. P.L.)`
    ] },
  { id: "ring_13", at: "ring", kind: "minutes", title: "Minutes of the Faculty, Winter Term", by: "Taken by G. Fane, Librarian", year: "Quiet 298", blurb: "In which a paper on trains is refused, and somebody is sorry about it later.",
    pages: [
`*Present:* the Rector (O. Farrant), Professor Crake, Canon Oake, Reader Lisle, Surveyor Speight (muddy), the Bursar (uninvited).
*1. The refectory door.* Reader Lisle again asked that the words A THROW GIVES SPEED be taken down as false. The Bursar said it would be eleven coin to take down and nothing to leave up. Left up. Reader Lisle asked that it be minuted that forty students a day walk in to their soup under a lie.
*2. The gap in the north wall.* A letter from the town complains of the wind. The Rector read out the founder's words. It was agreed that the gap is not a gap. Surveyor Speight said that a goat had come through what was not a gap, and was in the cloakroom.`,
`*3. A paper submitted from outside.* From one Tobit Ames of the Workaday Institute, at Corrin: *On the Square Root of a Train.* Professor Crake summarised it. The author asserts that when dark and earth are drawn together, and held, the pull of the thing on a load does not fall off as the weight of the load, but only as the *root* of the weight. Make the load four times as heavy, and it is drawn not a quarter as briskly but half. He says that the trains have run on it these twenty-five years, and he thought that somebody ought to be told. He encloses a ticket.
Professor Crake called it vulgar, and asked if we were now to take natural philosophy from a plumber. Law two says that momentum is momentum. If the pull did not obey the weight, it would be a scandal.
Reader Lisle asked whether anyone had tried it.
*Refused*, four to one. Mr Ames's ticket was kept, as it was good until midnight.`,
`*4. The boy Pike.* Nothing further since midsummer twelvemonth. The boatmen have dragged the Mirror, as far as it has a bottom. They found a shoe, and it was not in the water. It was in a piece of *ice*, on the bed of the lake, last autumn. The ice was not melting. They put it back.
Canon Oake asked if we ought to write to the family again. Reader Lisle said that she had, and does, on the first of each month.
The Rector said that he had been marked present in the register every day since. She asked who was doing it. Nobody spoke for some time.
Jessop, who was bringing in the coal, said that it did not seem right to stop.`,
`*5. The examination.* The Rector proposed, as is customary, to strike out question six.
Surveyor Speight asked that this once it be left in. He said he had stood at the fence with a thermometer in his hand like an idiot, that it leans to fire and dark, that it is *warm*, and that there were four people in this room who had each written to him privately to say please not to ask again.
The Rector said that the question was not improper. She said there are questions that a scholar may not answer because he does not know, and one or two that he may not answer because he *does*, and everybody else would then have to decide what to do about it.
Struck out. Not put to the vote.
*6. Any other business.* The goat is called Corollary, and has been given the run of the north side.`,
`*Added by the Librarian, loose leaf, spring of 303.*
I have been to Corrin about some overdue books and came home by rail. I asked the driver how the engine is drawn. He showed me. There is a circle that hangs before the buffers: dark and earth. He told me who worked it out. He was quite proud of the man.
I weighed it up with a pencil on the back of the ticket, all the way from Dunmark, watching the hills go by. Double the train: seven-tenths of the pull, not a half. The vulgar gentleman is right. He was right five years ago, and he had enclosed a return.
I shall put his paper on the shelf under S. It never came back to us from the Professor, so I have borrowed the Institute's own copy, and I do not think that I shall hurry to return it.`
    ] },
  { id: "ring_14", at: "ring", kind: "index", title: "An Index of Questions Not to Be Put to the Rector", by: "Several hands", year: "Quiet 41 onward", blurb: "Kept behind the philosophy. Answers have been slipped in by people passing.",
    pages: [
`*After, whether there is a Before.* See the Rector's own Grammar, last page. Do not say you have read it.
*Blade, the seventh.* There are six. (*In green:* Then ask why the anvil at the Scar has a mark on it for one that broke. Ask at the Whetted School. They will offer you tea.)
*Bread, why it rises less well each year.* Not our department.
*Crake, the Compass of.* No.
*Dark, whose absence it is.* The Reader in Substance has asked this. She was told it was not that sort of word. (*In pencil:* What sort is it?)
*Dragon, the water one, whether alive.* It lasts seven seconds. It is hard to say what one would do differently.`,
`*Drought, whether it dries things.* It withers the living, at rather under half the rate that fading does. For shirts, use a fire. (*A stamp:* WORKADAY INSTITUTE LAUNDRY. NOT TOO MUCH FIRE.)
*Dust, in the rain.* Lays itself, if there is more earth than air in it, and is mud. (*In red:* I would not build on it. P.L.)
*Fever, cure of.* Canon Oake. Any hour. Knock.
*Hollow, whether they were people.* Yes.
*Hollow, whether they know it.* They light fires that they cannot feel, and lay tables. You may draw your own conclusion, and your own circle, and see if you still want to throw it.`,
`*Hum, the.* Heard in rivers, bread, the six Blades, and one's own ears at night. The note is F sharp. Slow. Repeats. (*In green:* Repeats *how often?* I counted at the Kiln. It comes round about as often as a person breathes, asleep.) (*In pencil:* Which person.)
*Lock, whether the Blades are one.* This is taught. (*In brown, very old:* I was there. We were told it was a lock. Nobody ever said what it was a lock *on*, and I was too tired to ask. M.S.)
*Mana, what it is.* It is why anything bothers to happen. If you need more than that, you want the second floor.
*Mana, in the Scar, what it is.*`,
`(*The entry above has been left blank by the first hand. What follows is on slips.*)
It is not blank because we do not know. It is blank because we stopped.
Fire: motion inside a thing. Dark: the pull of something that is not there. T.S.
What is warm, day and night, and *wants* somebody? I put this to the seminar as an exercise. They were very quick, and then very quiet. P.L.
A stove. A.C.
Anselm, a stove goes out.
I asked my mother, who has never read a book. She did not even look up from the potatoes. She said, well, that's a little one, isn't it. J.
There is a book for *children* in the Institute's library that has it right on the seventh page. We have been at this for two hundred and sixty years. G.F.`,
`*Rector, whether she sleeps.* Light seen under door at all hours. She says it is to read by.
*Ring, why unbroken, when it is broken.* On the northern side. Mind the goat.
*Shoe, in the ice.* See Pike. (*In a round hand, recent, ink not yet faded:* it was a good shoe but I am managing. Tell Miss Lisle that the sum was right but you have to not look down. I got asked to stay for tea and then it was winter. I am in Corrin, they have me on ovens. Please do not write it in the register any more, it makes me feel I am late.)
*Tea, whether there is any.* Always.
*Vail, Hesper, what she was looking for on the lake at the end.* She never said. She used to take two cups.`
    ] }
];

const EDGE = [
  { id: "edge_01", at: "edge", kind: "manual", title: "The First Lesson Is the Scabbard", by: "Dame Ilse Harrow, First Edge", year: "Quiet 289", blurb: "What steel can carry, what skin can, and why you read the label.",
    fig: [{ on: 1, page: "flameblade", cap: "Drawn on steel this is a burning sword. Drawn on your arm it is a strong arm." }],
    pages: [
`Put it down. You have been holding that sword since breakfast and you are frightening the porter.
You came here because somebody told you we set swords on fire. We do. A child can do it: a triangle in a ring, and the cup at the top that means *inside*. It is the first page in the armoury, and we give it to anyone who can stand up straight. What we teach is the rest of the day. When to light it. What to put in it instead. How to stop.
A sword is a vessel with an edge. Remember the first half. Whatever is shut in it stays there, is not used up by hitting people, and goes where the blade goes, including back into the scabbard, across your own leg, in front of your mother.`,
`The same page is two different spells, and it is the *thing it is drawn on* that decides.
Kindled Arms, drawn on your skin, shuts fire in your body, and you hit nearly half as hard again with anything you pick up. Flame Blade is the same marks, with a Bind to make it last. Draw it on the steel and the fire is in the steel, and goes into whatever you strike. It does not make you any stronger.
You may have both. We recommend it. The mistake is to draw Flame Blade in haste upon the wrong one. Read what is in the ring; then read what the ring is *on*. There is a man in the kitchens who will show you his forearm if you bring him an onion.
Twelve seconds comes free. With one Bind you have thirty-six, and that is longer than most arguments.`,
`Every mark weighs on what carries it. We call it strain, and add it up so. One for the first ring, two for each ring joined to it. Six-tenths for a sigil. One for a sign. Flame Blade is three and six-tenths.
A plain iron sword carries three and eight-tenths. There, you see, somebody planned that. Each better metal carries nearly two more, and so does each step of fineness. Improving the edge adds a quarter each time. Ink adds from one to five and a half, by how much you paid the inker and what died for it.
Your skin begins under six and grows as you do. It is the only thing you own that nobody can take off you in a ditch. Put there what you would want in a ditch.
If the page is too heavy it does not work badly. It does not work.`,
`New hands think the circle on the sword is for the fight. Mostly it is for the *second before*.
A page upon steel or skin wakes in a little under a third of a second. The same page thrown out of a grimoire into the air wants more than half, and costs an eighth more. You will learn what can be done to you in a quarter of a second. Dunn will demonstrate. She is the Librarian. She is sixty-eight.
So we go armed with three things already written, and one of them we hope never to read. One on the blade. One on the skin. And one, across the collar, that runs by itself if we fall. The rest you may compose in the saddle, like poetry, and most of it will be about as much use.
Now pick up the sword. Slower. It has been in there all night and does not know you yet.`
    ] },
  { id: "edge_02", at: "edge", kind: "treatise", title: "What to Put in a Sword, and What Not", by: "Osric Fell, Armourer", year: "Quiet 294", blurb: "Fourteen fillings, tried on a post, a pig carcass and a volunteer.",
    fig: [{ on: 0, page: "flameblade", cap: "The ordinary filling. Still the best for a dry day." }],
    pages: [
`I filled one sword fourteen times, with one plain ring a time, and hit things with it three times each. I set it down in the order that people ask.
*Fire.* Each blow leaves six of burning on top of the cut. Three quick ones and he is alight, and that is worth more than all the rest together, for it goes in under armour, and no shield is any help. But he must be dry.
*Rime.* Half as much for the hurt. But each blow chills. On a dry man you will be there all night. On a *soaked* one, the third blow sets him solid.
*Water.* Does no harm whatever, and I would not be without it. It is what you put in the *other* sword, to go before rime, or lightning.
*Air.* Shoves him a pace for every three. Good on a wall-top.`,
`*Stone.* Now. Everybody wants to put stone in a sword. It stands to reason: hard, heavy, better sword. I am here to tell you it does *nothing at all*. I weighed it, I timed it, I hit the post till dinner. A blow gets its weight from the arm and the steel. What is shut in the blade is only laid against him as it passes, and a stone laid against you, politely, is no hardship.
Put stone in your *skin*, and it takes two-fifths off everything that lands. That is where it wants to be.
Lava the same. It has only the heat of a poor fire, and it will not melt anybody at that dose.
So: hot, cold, sharp, hungry, rotten, these pass through a blade. Weight does not. I have had this argued with me by a man holding a greatsword full of gravel.`,
`*Dark.* A little hurt, and a third of it comes back up the hilt to you. It is a nasty warm feeling. Do not get fond of it.
*Black flame.* Dark and fire, twins. Burns harder than fire at the first touch, and pays you back a bit as well. The best filling I know for a long, bad evening.
*Blight.* Dark and water. Poor at once and does its work later, as much again after you have gone. It goes under armour too.
*Fading.* Hurts the living nicely, and the hollow not a jot. They have already been.
*Lightning.* Fire and air, true twins. Half as much again as fire, every blow, wet or dry, and half as much on top of that when he is wet, and it never sets light to the barn. If I had to have just one, I would have that. People say it is too heavy a page for plain iron. It is not, and I say how at the end.`,
`*Light.* Read this page twice.
Put light in a sword and hit a hollow with it, and it is the best thing in the armoury. It burns them more than fire would.
Put light in a sword and hit a *man*, and you will mend him. You will cut him and mend him in the one stroke. Light does not know that you are cross. If your arm is weak and your light is good, he will go home better than he came.
I do not say this to be funny. The stone in the yard with no name on it is for a graduate of the Ring, a very sweet boy, who had read that light was the strongest. He fought a highwayman for a quarter of an hour. The highwayman came to the funeral. He said that he had never felt so well in his life and he did not know what to do about it.`,
`*Of filling twice.* A body has three rooms. A blade has one. Pour a second thing into it and the two are mixed, there and then, on your belt. You will not get a sword that is on fire and wet. You will get a hiss, and whatever was left over, and people will laugh.
So mix it on the page, where you can see. *Now, the plain iron trick.* Fire and air, twins, and the cup, in one ring. Leave out the Bind. That is three and two-tenths of strain, and the cheapest sword in the shop will bear it: twelve seconds of lightning, for thirteen of mana. Most fights are shorter than people remember.
The same filling twice only adds a third. And you may of course have two swords.
*Null* I tried last, for Dame Ilse. The sword did nothing. But the volunteer had on Stone Skin, Runner's Mark and a small charm of his mother's, and after one tap he had on a shirt.`
    ] },
  { id: "edge_03", at: "edge", kind: "manual", title: "The Door in the Hilt", by: "Dame Ilse Harrow", year: "Quiet 291", blurb: "How to ask a sword to give back what you put in it.", page: "ember",
    fig: [{ on: 1, page: "ember", cap: "No sigil in the middle. It is asking the sword what it has got." }, { on: 4, page: "pour", cap: "From the arm to the steel." }],
    pages: [
`Osric will have told you that a blade is hardly emptied by striking. True. It will still be warm at its thirtieth blow, and then its time will be up and it will go out with nobody any the better for it.
That offends me. I was brought up on a farm.
So near the end of a fight, or in the middle of a bad one, *open the door*. There is a sign for it, one stroke across and one down: Release. What was shut in the steel steps out, all of it together, as weather. A sword that has been warming its owner's hand for half a minute throws one great edge of fire down the length of the yard, and is just a sword again.
People who have fought you for thirty seconds believe that they know how long your arm is.`,
`The page is odd to look at. There is *no sigil*. A new hand says it must be unfinished. It is a question. It says: whatever is in there. Come out. In this form, and going that way.
Release at the foot. Throw at the top, half as large again as plain. Edge on either side, so that it leaves as a crescent and sweeps wide. It costs under eleven.
Put a fire sigil in the middle by all means, if you want to. It will be added to what comes out, and mixed with it. But the point of the bare page is that it fits everything. Fire in the blade, and it throws fire. Rime, and it throws a killing wind. Light, and it is the one honest way to throw a sword's worth of mending at a friend, across a field, over the heads of people who disagree.`,
`*Freshness.* A blade opened at once gives you the whole of what is in it, less the door's tenth. A blade that is nearly spent gives you less than three-quarters of that. So there is a right moment, and it is always earlier than you feel it is.
Drill. Light the blade. Count aloud. Strike on two, four, six and eight. At ten, step back out of his reach, for he will come after you, and he will come *straight*. Open.
If he does not follow, do not open. Go back in. He has read this book.
The door will look first in the blade. If there is nothing there, it looks in your *body*, and will throw your own strength across the yard, and you after it, in a manner of speaking. Know what you have on.`,
`*Other people's.* You will have been told that steel cannot stop a spell. Plain steel cannot. It will crack a stone in the air, if you are lucky, and that is all.
But a blade with something in it is a room with an edge, and a spell that goes through a room is *in* it. Put fire in the sword and cut a ball of water: the water is gone, and so is some of your fire. Cut a ball of *fire* with it, and the sword drinks it, and is the better by half of what was thrown. I once fought a very angry student for four minutes on his own mana.
Air is the rude one. Fill the blade with air, meet the thing in the middle of its flight, and it goes where your blow was going. That is generally back.
You must be early. You are swinging at where it will be. Begin with somebody who throws slowly, and likes you.`,
`*And filling it.* Hand to Hilt is Release and Vessel on one ring, drawn upon the sword. Whatever is in your arm goes into the steel, less a tenth. So one page of Kindled Arms does for both, the arm first and the blade after.
The best of it is the mouth. Absorb, with no dome and no sigil, takes in what is lying loose: a cloud, a puddle, somebody's burning hedge. Draw it on the sword and stand in the hedge. Three tenths are lost on the way in, and I have never heard anybody complain of it, least of all the owner of the hedge.
Or draw it on your skin, and wait to be hit. For half of one second the blow is still on you, and may be kept. Half a second is a long time. I have seen people spend it saying *ow*.`,
`*The page wants somewhere to live.* The weapon is full: Flame Blade takes nearly all that plain iron can bear, and the opening page is five of strain, and will not go on the same sword until it is a much better sword. We put the opening on skin, on the inside of the wrist. It will still ask the blade first. It is quite clever about that.
*A finishing exercise for two.* One of you fills with fire. The other fills with air, the same size. Stand well apart with a wet sack between you, and open both at once.
Osric has asked me to say that this must be done outdoors, that it is *not* to be shown to the kitchen, and that the sack does not come back. You should each be holding a sword which is only a sword, and looking at one another, and slightly deaf. That is the moment to find out whether you can fence.`
    ] },
  { id: "edge_04", at: "edge", kind: "manual", title: "When", by: "Rhosyn Vey, Third Form", year: "Quiet 299", blurb: "Six signs that go off without you, and what each of them costs if you let it.", page: "thorns",
    fig: [{ on: 1, page: "leapfire", cap: "Swing, at the foot. Eleven of mana every time you wave your arm." }, { on: 2, page: "thorns", cap: "Hurt, Around, Many, Burst. Small, quick, and extremely rude." }],
    pages: [
`Your enemy decides when you are hit. He decides when you are too busy to read. It is worth having some pages that do not wait for you to be ready.
A *when* is a sign like any other, costs no mana to draw, and changes everything: the page must be on something you wear or hold, and it will run by itself, and *you will be billed.* If you have not got the mana it does not run and does not apologise.
There are six. Strike, when your weapon lands. Swing, when you swing it, and I will be coming back to that. Hurt, when something hurts you. Touch, which lies on the ground and waits. Brink, when you are nearly gone. Pulse, over and over, until you say stop or run dry. The seventh is *now*, and needs no sign.`,
`*Swing* is what everybody asks for: a flame that leaps off the sword each time you cut. It looks like a ballad. It costs eleven.
A one-handed sword is swung about five times in two seconds. You have, on a good day in your first year, a hundred and a bit. I will wait.
Yes. Nine swings. You will be out of mana in under four seconds, standing in a field you have set fire to, and your enemy will be behind the wall eating an apple. Put it on a *greatsword*, that swings less often. Or make the ring small. Or put it on a bow, since loosing counts as swinging, and nobody has ever loosed five arrows in two seconds outside a song.
*Strike* only pays when you hit, and rests for half a second after. It begins at the wound. It is the thrifty one.`,
`*Hurt* I would give to every one of you if I could, and to one or two I would give nothing else.
Thorn Ward: a small fire, split, sent out on every side at once, bursting. Under ten of mana. It goes on the chest. It does no great harm, and that is not what it is for. It is for the moment after somebody has got inside your guard, and has his weight on the wrong foot, and is pleased with himself.
It rests a second and a half between. Three men hitting you at once set it off once.
It answers *anything* that hurts. Rosebushes. Your friend's elbow. Do not wear it to a dance. Do not wear it in a hayloft. If you must do both of those on the same evening, take it off, and I do not want to hear about it.`,
`*Touch* you lay down and walk away from. It is awake after most of a second, so do not stand on it to admire it. It will wait three minutes. You may have four; lay a fifth and the first gives up. It does not mind your friends. It minds anybody else, including the ones you were hoping to surprise with a cake.
*Brink* has its own book, in the infirmary, and Sister Root's opinion of you is written in the front.
Now a word from me rather than from the manual. These pages are all promises made by someone calm on behalf of someone who will not be. When you draw one, picture that second person. She is frightened and there is something in her eyes. What would she thank you for?
It is never the big fire. It is usually a step backwards and a bit of light.`,
`*And now the good part*, which is not in the old edition, because I only found it out in the spring.
You can hang a small ring on a page that puts something *inside* you. It does not run. It waits in there with the rest. Give it one of the six and it asks after whoever is carrying it: has she been hit, has she hit somebody, is there anyone near, has she begun to fall.
Leave the middle of it empty, and it needs no mana of its own. It uses what is in you. So a warm coat may be a warm coat all morning, and at the first rude hand upon it, be everything it has got, all at once.
Empty, with a cup in it, it only *moves* things. Hang it at the foot of the page for your boots, on the right for your sword arm. My arm was warm, then my feet, and then I toasted a crumpet on the blade. *R.V.*`
    ] },
  { id: "edge_05", at: "edge", kind: "treatise", title: "Cold Iron", by: "Ansgar Holt, sometime of this school", year: "Quiet 283", blurb: "On freezing a man, breaking a man, and which of those you came to do.", page: "splinter",
    fig: [{ on: 0, page: "icelance", cap: "For piercing. It is not for freezing. Write that out." }, { on: 3, page: "splinter", cap: "The same lance, and a sign like a dropped plate." }],
    pages: [
`The common soldier knows two things about ice. It is sharp, and it freezes you. They are both true and they are *two different spells*, and more good men have died of not knowing it than ever died of ice.
What is sharp is water that has set. It is as hard as stone and less than half its weight. You throw it for the point. The Ice Lance goes at twenty-six metres a second and will go through a man, and it leaves him cold, cross and still walking. Throw four, a second apart, and his feet still work.
What freezes is *rime*, the cold by itself, which weighs nothing and pierces nothing. One plain throw upon a man who is soaked, and he is a statue. On a dry man it wants two, close together, for the chill wears off at about a fifth part each second.`,
`So wet him. A thrown water of ten soaks a man through, and does no harm, and costs fourteen, and he will laugh at you. Let him. Then the rime, fourteen more.
He will stand for two and a half seconds. A thing of four times his weight, rather less than two. A golem you may freeze if you are obstinate, for about one. The great wardens, for a blink.
What will you do with your two and a half seconds? That is the entire art. I have seen a boy freeze a troll handsomely, and turn round to see who was watching.
Any fire that touches the frozen man thaws him. So keep your burning sword *off* him. Yes: I know that you had just lit it. That is why this is a hard school to be good at, and an easy one to be brave in.`,
`Now break him. What is frozen shatters easily. A real blow, not a tap, lands for *six-tenths more* than it would, and part of that goes in where armour is no use to him. And it frees him. You have one. There is no second.
Therefore do not freeze a man and then stab at him with a knife. Freeze him and *arrive*. The greatsword, gathered a full second, comes across the yard at thirty-three metres a second, and a blade that is travelling so quickly lands more than twice as hard for that alone. I have worked out what the three together come to. I did it on the wall by the pump, and the figure was so ugly that somebody has planted a creeper in front of it.
A hurled stone will do as well, if you were not born to run at people.`,
`*Splinter.* This was brought to us by a girl who had dropped a plate.
Take the Ice Lance. Add at the side the sign called Shatter, a stem with three branches. It flies exactly as before and pierces exactly as before; and when it lands *upon* something, it breaks into four, and the four go on, each a small lance, carrying four-fifths of what was left between them. It costs a quarter of the ice extra, and three and a half in mana, give or take, over the plain one.
It is not for the man you hit. He notices no difference. It is for his friends, who were standing behind him because it seemed the safe place.
Throw it *past* a corner at the wall beyond. Throw it at a shield. And lift your hand beyond a dozen paces, because ice falls; all my worst throws have killed the same patch of grass.`,
`I will finish with what I got wrong, as Dame Harrow makes us all do.
I taught for eleven years that cold was *strong*. I had the frost on my own blade every day of the winter, and I thought that I had become a hard man, and people were careful round me, and I mistook that.
Then I had to carry a frozen child down from Slate. A puddle had done it, and the wind. I had fire in my skin to warm her with, and I had taught myself not to use it, as being soft. It took me half the way down to remember the page.
She keeps goats. I left the school that spring and I grow beans.
Cold is not strong. It is only that everything has stopped arguing with you. *Put the fire in your arms. Pick them up.* The rest of this book is for killing people, and you will not need it as often as you have been told.`
    ] },
  { id: "edge_06", at: "edge", kind: "manual", title: "Fighting in the Rain", by: "Corporal Nettle Dunn, Librarian", year: "Quiet 280", blurb: "Everything you know, damp. With a list of what to leave in the tent.",
    fig: [{ on: 2, page: "spark", cap: "On a wet field this is not aimed at anybody. It is aimed at the field." }],
    pages: [
`RULE ONE. It is raining on *him* as well.
They tell you fire is no good in rain. I was told it by a sergeant, a good one, and he was wrong, and he is dead of something else. A thrown fire crosses twenty metres in less than half a second. Rain has not the time to do a thing to it. What it hits, though, has been standing about in the weather. A man who is properly rained on takes *half* the heat, and does not catch, and if he was already burning he goes out by himself.
A fire that *hangs about* is another matter. In a downpour, half of it is gone in five seconds. A lava floor has a crust in four that you could dance on. In mere drizzle it takes eleven. So throw your fire, and do not leave it lying.`,
`RULE TWO. Everything you were saving, spend now. Lightning is half as dear again to receive when you are wet through. Rime sets a wet man at the first try. In a dry season these are tricks for the clever; on a wet Thursday any fool with the page can do it, and there are plenty of them on the other side.
RULE THREE. *Look at your feet.* Rain does not make puddles for you, not that will carry a charge. You have to put one there. One thrown water does it, five good paces across. After that, lightning does not need to hit anyone. It wants to come down *in the wet*, and it will find them.
Including you, for about a third of it. It knows your friends and goes round them, which is more than I can say for the sergeant.`,
`RULE FOUR. Get your back to something dry.
Fourteen of us held the ford at Oxley, the year of the great rain, against a hundred and some hollow. We could not burn them. Every fire went out. We stood on the bank, and Tib Marrow had the bucket page and I had the bolt. Tib wet the shallows. They came down into it, holding each other's sleeves, as they do.
It went through forty of them. There was a sort of sigh.
I am asked to put that in the book as an example of a wet field used properly, and it is one. Plain ring, equal fire and air, twelve metres up. I drew it thirty-one times. What I would like put in is that they were in their good coats.`,
`RULE FIVE. *Mud, frost, wind.*
Mud slows a man to about half pace, for as long as he is in it and a second after. That is worth more than a wound.
Frost upon a puddle makes a floor that no one can run on. You can walk. *You know it is there.* He does not. Stand on the far side of it looking tired.
Fog you make yourself: water and air, twins, a large Mist, about you. But look at the flags first. A strong wind walks it off you, nearly a pace a second, and your enemy will be standing there with his arms folded, watching you be revealed.
And *do not put anything that matters under the only tree.*
RULE SIX. Change your socks. I have been forty years a soldier. I have forgotten most of the names. I have never once regretted dry socks.`
    ] },
  { id: "edge_07", at: "edge", kind: "manual", title: "Momentum, for People in a Hurry", by: "Jory Slate, sixth form, with Dame Ilse's leave", year: "Quiet 302", blurb: "Arriving is a weapon. The arithmetic, and the bruises.",
    fig: [{ on: 2, page: "tailwind", cap: "Throw at the foot of the page: behind you. You go the other way." }],
    pages: [
`There is a thing the old hands do not say, because they think you have noticed. *A sword does not know how strong you are.* It knows how fast it was going.
Walk up to a man and hit him: that is one. Up to a good run it is still one. But past eight and a half metres a second it climbs, and by sixteen or seventeen it is one and three-quarters, and at twenty-five it is *two and a half times* the blow, and there it stops. You could spend a year in the weights shed for less.
So all this business of sticking to a wall, and gathering, and letting go: it is not showing off. (I was told to write that.) It is how a small person hits a large person properly.
I am a small person. My brothers are called things like Boulder.`,
`*Which weapon, how long to gather, how fast you leave.* Knives: a third of a second, twenty-five. Sword: a bit over half a second, twenty-seven. Spear: nine-tenths, thirty-eight, and it goes through people like a rumour. Greatsword: a whole second, thirty-three.
That is the *weapon*. You will not get it on your legs. Legs are a good hop, and a poor blow at the end of it. Put air in your boots and you have a bit over half. Now stay braced, throw something behind you, and *then* let go: there is the rest. Light and dark together get you nowhere at all. Fire in the boots and water from the hand is steam, and I shall say no more, as I am still paying for the ceiling.
You go through. You do not stop at the first. Think about where you will be standing afterwards, with all that surprise wearing off behind you. I did not, the first time. It was the duck pond.`,
`*What you throw throws you.* Air weighs nothing but it is all push, and so it is the only one worth being thrown by. The page is Gust with its Throw put at the *foot*. It goes out behind and you are shoved ahead at five metres a second, on top of whatever you were doing. In the air, under a cloak, that is a second pair of legs.
Stone thrown forward pushes you back at nearly three. Bear it in mind on a wall-top. Fire, hardly a nudge.
Or burst something at your own toes. A fire: up half a metre, and hurt. A stone: up six, and hurt worse. *Air*, with a Throw and a Burst: nearly three metres, straight up, and does not so much as singe you. That one is worth a place on your boots.`,
`*Coming down.* I have collected this personally.
Fifteen metres is free. It is a bit of a grunt. After that you are travelling at more than twenty-four, and every extra metre a second costs you more than the last one did.
But if you have levity in you, Feather, the ordinary one with two small Binds, nearly a minute of it, then it is *all* free. Any height. Off the top of anything. The ground comes up and you just sort of meet.
Dame Ilse says I should finish with a principle. Here is mine. Everyone is taught to stand firm. I think *firm* is only what you call it when you have nowhere to go. I would sooner be somebody the fight happens *to* for one second out of thirty, and somewhere up a chimney for all the rest.
She has written underneath: *see me.* But she drew a little chimney.`
    ] },
  { id: "edge_08", at: "edge", kind: "treatise", title: "Of Mail and Wards", by: "Osric Fell, Armourer", year: "Quiet 298", blurb: "Four things that stand between you and a blow, in the order the blow meets them.",
    fig: [{ on: 1, page: "eater", cap: "Dark, and hungry. A stone dome turns away three times as much and gives you nothing." }, { on: 2, page: "stoneskin", cap: "Weighs nothing on the scale, and two-fifths comes off the blow." }],
    pages: [
`A blow comes at you. I want you to follow it in.
First it meets the *ward*, if there is one standing. Then the *steel*. Then whatever is in your *skin*. Then you. Each of them takes its share of what the last let through. So four middling defences are worth much more than one tremendous one, and it is always the tremendous one that people order.
A shield stands before all of it, if you are facing him, with your feet down, and *not swinging*. It takes over a quarter off. The moment that you strike, it is a thing hanging on your arm. That is what a shield is for: it is for thinking behind.
And there is what comes in by none of these doors. Burning. Rot. A long fall. For those there is water, there is light, and there is looking where you put your feet.`,
`*The ward.* This is a Dome, and it costs what its stuff costs, and time. With one plain ring and one Bind you have a shell two metres each way for ten and a half seconds, for eighteen and a half of mana. What it is *made of* is up to you, and I have taken a mallet to most of them.
Dark or air: forty of beating, and it is down. Ice: about a hundred. Stone: a hundred and twenty. Crystal, that is light and earth: a hundred and forty, and it mends you a little while you stand in it, though being two sigils it is nearer twenty-four.
Stone and ice will also put a man *out*, gently, by the shoulders. But he can walk about beside you and wait.
Spells wear a ward three times as fast as their mana. An arrow wears it by its hurt and no more. And nothing that begins *inside* is any business of the ward's.`,
`*The steel.* Armour is worth what the other man is not. I have a table, and nobody can read it, so I say it like this. Take thirty weight of armour, a good mail shirt with its friends. On your first day, against somebody else on his, it halves the blow. Against a master, that same shirt will take off a sixth.
You have not got worse. He knows where the rings are.
So mail must be bettered as you climb, or left at home. Skin does not fall behind in that way. Stone Skin takes two-fifths off a novice and two-fifths off a warden. It costs under fifteen, lasts thirty-six seconds, and may be lying on you already when the shouting starts. The heavier you load yourself, the slower you wake a page. I have known a man killed by his own good breastplate, in that he was still drawing.`,
`*What to write on it.* A thing is good for what it is worn for: air in a boot is a quick foot, and in a cloak it is only a slow fall. On the chest, Thorn Ward, or something else that answers. On the feet, air. On the helm, light with a Vessel in it, a small one: it is a lantern, and leaves you a hand. On the gauntlets I would have nothing that bursts. The cloak will take air as well, if it is half air or better, and *opens*; the people in Vantry charge nine hundred for that.
Remember that each is dropped when you drop. Skin is not. What is on your skin goes down with you and gets up with you.
I make armour. It is a good living. I am still bound to tell you that the best protection I ever saw was on a woman in her shirt, on the pass by Slate, who said *shall we not?* and was listened to.`
    ] },
  { id: "edge_09", at: "edge", kind: "journal", title: "The Founder's Book", by: "Marrable Strake", year: "Quiet 0-3", blurb: "In her own hand, the left. One leaf has been cut out, by somebody with a good knife.",
    pages: [
`They have asked me to put down how it was, as I was there and can write.
I was not one of the Six. I carried for one of the Six. Her name was Ansa Tolley, and she had the Stone Blade, and the thing weighed whatever it felt like weighing that day, so there were two of us to it as far as the Table, and then only her.
They cut it on a stone, afterwards, that all of them went gladly. I have been to look at it. The lettering is very good.
I do not know about the other five. I walked behind Ansa for nineteen days. She talked about her sister's baby and a kind of cheese. The last night she said, Marrable, I should like it noted that I would sooner not. I said who shall I tell? She said, oh, well.
I noted it. It took me eleven years to find a chisel.`,
`The way that a thing gets decided is that people who are frightened sit down at a table, and it is raining, and somebody has already made a sword.
I stood at the back with the coats. There were six chairs, and the smith on a box. Orsolay had very little to say. She had lost her voice over the fourth one and wrote on a slate. It was all about *where*, and *how deep*, and was the ground sound. Nobody said *what for*. I thought, they must have talked about that yesterday, when I was seeing to the mules.
Then the smith wrote something and held the slate up, and they looked, and one of them said, not unkindly, we have been over that. She rubbed it out with her sleeve.
I was behind her. I could see the back of the slate, and that is all that I could see.`,
`On the ninth day they wanted someone to go down to the edge, and look over, and say what was there, so that it could be written in the order. They did not want one of the Six to go, in case. They looked round the room and there I was, with the coats.
(*Here a leaf has been cut away close to the stitching. The cut is very straight.*)
and that was how I lost the arm, so it was nobody's fault, and I will not have it said that anything *took* it. I put it out. I was not quick enough and then the first Blade went in.
What I told them was: nothing there that carries a weapon. It was true. I have thought since of nine or ten other true things I could have said. They wrote down NOTHING THERE, and underlined it, and went in to supper.`,
`I am opening a school.
People think it is because of the swords. They come up the hill and want to know about the Six, and how you hold a thing like that, and is it so that they hum. I teach them to stand, first. Then how to fall over. Then how to look at what is in front of them and say what it *is*, out loud, in plain words, before they draw anything at all. I am strict about that. They find it tiresome. They think it is a kind of manners.
A blade is a small matter. Any fool can be taught to make a hole. I wish somebody had taught six clever people and one with the coats to say: wait. How big is it? What is it doing? Has anybody asked?
We have eleven pupils and one good saucepan. Hob's people have lent us a roof.`,
`Three years. I am better with the left than I was with the right.
I went down again to the edge this spring, as near as you may. There is a very decent fence. It hums there. I am told it is the Blades, and that it is the sound of a lock holding. I know what a lock sounds like. I sat and ate my bread. After a bit I found that I was rocking, the way you do.
I have cut a page out of this. I had put down what I saw, and what I ought to have done, and I could not have it in a house with children in it. But I could not burn it either. I have wrapped it round something, for somebody going a long way off who would not read it.
I hope it was a good cheese.
*Teach them to look.* That is the whole of the school. The rest is exercise.`
    ] },
  { id: "edge_10", at: "edge", kind: "manual", title: "Eleven Duels, Mostly Lost", by: "Collected by Dame Ilse Harrow", year: "Quiet 300", blurb: "Nobody learns a thing from the ones you win.",
    fig: [{ on: 1, page: "gust", cap: "He weighed forty kilos. She had read his boots." }, { on: 3, page: "lantern", cap: "What beat the best sword in Stonemarch." }],
    pages: [
`*The First: Berrow against the Hedge-mage.* Berrow had the reach and the steel. The mage had put on Stone Skin, Runner's Mark and Kindled Arms before breakfast. He was laughing. Berrow could not mark him.
What he should have done is wait. *Thirty-six seconds.* The man had pinned on everything he owned at once, and there was no fourth room. Walk backwards round a cart until it all goes out together, as it will, and there in front of you is a cold person in a hurry.
*The Second: the same, a year on.* Berrow walked backwards round a cart. The mage, who was no fool, had this time put on Stone Skin and *nothing else*, and kept the other two in his pocket.
Everybody in this book has read some of this book.`,
`*The Fourth: Ruddock against Little Wen.* On a wall-top. Ruddock was the better sword, and light on his feet, and forty kilos in his boots. Wen looked at the boots. She drew Gust.
A gust is half a kilogram of air. It does not hurt. But a push is a push, and what it does to you is divided by what you *weigh*. It sends a seventy-kilo man back at five metres a second. It sent Ruddock at nine. It would have stirred a golem's moss.
*The Fifth: Wen against the golem.* She was very fond of Gust by then.
The lesson of both is one lesson. Before you ask what your magic does, ask *what it is doing it to*. Heavy, light. Wet, dry. Alive or not. Then draw. Wen has got a new hip and teaches geography.`,
`*The Sixth: The Prior's Man against the Tide Widow.* She had water in one sword and rime in the other. He had never seen that before and he was interested. He was heard to say *oh, I see*, and then he was a statue.
*The Seventh: Hale Dunn against his brother.* Neither would open. They stood in the yard with their swords lit, each waiting for the other to throw his fire first, until both of them went out, and they were called in to supper.
I have put that one down as a draw. It is the best fight in here. Their mother, who is our Librarian, says that the two had not spoken for a year, and that the thirty-six seconds did them good.
I have since set it as an exercise. It is remarkable what people say to one another with four seconds to go.`,
`*The Ninth: myself against a lamp.* I was thirty and I had never been beaten in Stonemarch. A man came up the hill, no armour, walking stick. I lit my blade. He drew a very small circle. A light came up and went round him, and round him, at about the height of the eyes.
It could not have hurt me. But it was dusk, and my own fire was in my own face, and I was looking at his *light*. I looked at it for perhaps half a second. He hit me behind the knee with the stick.
He said, I am sorry, Miss, I am only after the road to Slate, and you were standing in it.
*The Eleventh.* I have left the page empty after this one. It is yours. Come back and write it. If you do not come back, then somebody will write it for you, and Dunn's spelling is terrible.`
    ] },
  { id: "edge_11", at: "edge", kind: "treatise", title: "The Six, Considered as Weapons", by: "Dame Ilse Harrow and Osric Fell", year: "Quiet 301", blurb: "What Orsolay made, what it cost her, and why the armourer will not sleep near them.",
    fig: [{ on: 3, page: "ember", cap: "Release with nothing drawn in the middle. It asks what is in there." }],
    pages: [
`We are often asked to lecture upon the Six as swords. The first point is that they are not. Ember is a greatsword, and so is Stone. Dawn is a sword, plain and good. *Tide is a spear. Gale is a bow. Dusk is a pair of knives*, of which one always seems to be a little behind the other. Orsolay kept that quiet. It is thought that the people at the table had asked for six swords, and that nobody had liked to go back and say.
Osric has handled two of them, with leave, and gloves. He reports that the balance is perfect, that there is no maker's mark, and that he had the strong impression of being held, rather than the reverse. He then went for a walk.
We have copied the outlines. They make handsome blades. They do not hum.`,
`*What each one cost.* She wrote it on her anvils, and they are standing about the country yet, for anyone who will walk.
Ember had her temper. Tide had her grief, on loan. Gale had her voice. Dawn had her sight, all but the gold. For Dusk she paid nothing, and set down that this was how she knew.
You will count five. Nobody has ever found the anvil for Stone. We have looked, it being in our own country, and it ought to be; there is an old tale in Hob's that it says only ASK THE GIRL WHO CARRIED IT.
Now, a smith knows what goes into a blade. You put in what you want to come out. Fire, for burning. So we ask our sixth form this. *What was it for*, that wanted a temper, a grief, a voice, and the sight of somebody's hair? Nobody would build a lock out of that.`,
`*An experiment.* We cannot draw upon one of the Blades. They will not take ink. But we stood in the Kiln, with the wardens' leave, on a feast day when it was asleep, and Osric took off his glove and wrote down what he felt. I have his sheet.
*Warm. Not like a forge. Even. About the same as me.*
*Hums. F sharp. Slow. I know it.*
*I do not know where I know it from.*
*It stops for a bit, and starts again at the beginning. As you would if you thought that somebody had dropped off, and they had not.*
Osric has five children. He came out and he sat down on the step, and he did not say anything until we had got as far as Tansy Green, and then he said that he wanted to go home by way of the school-house.`,
`*And the seventh.* There is a shape in the iron at the Scar where a hot blade was laid to cool, and it is broken across the middle. Everyone who has read this far in the shelf knows our trade's great question: *what is in there, and if you opened the door, what would come out?* We teach a page for it. You draw Release, and you put no sigil, because you do not know.
We believe that she made the seventh to do that. We believe it was not a sword at all, in the sense of the others. They are all for putting *in*.
Then she broke it. A smith does not break good work because it is bad. She breaks it because somebody is coming to take it away from her.
We have no evidence for this. Fell has asked that it be recorded that he does not need any.`
    ] },
  { id: "edge_12", at: "edge", kind: "letters", title: "Letters from the Lake", by: "P. L. Kept in a boot-box, in order", year: "Quiet 300-303", blurb: "Lent to the library by R. Vey, who says it is for the arithmetic.",
    fig: [{ on: 2, page: "tieline", cap: "The first one drawn. The paper has been folded a good deal." }],
    pages: [
`Dear Miss Vey. You are right about page ninety, and I am not in the least gracious about it. I had supposed that the fire in a sword is *spent* by the blow, like a coin. You say it is more like introducing somebody at a party. I went down to the yard with a borrowed sword and struck a sandbag thirty times. By page ninety it should have been stone cold at the fifth. At the thirtieth it was two-fifths as hot as at the first. Then I had to sit on the sandbag.
How do you do that every day? I ask as a scholar. My arms have gone.
I enclose the correction as it will be printed. You will see that I have put your name. I thought about it for a while and could not see any other honest way of doing it.
P. Lisle, Reader in Substance`,
`Dear Rhosyn. I lost a student. It was at midsummer three years ago. I do not know why I am telling you now, except that I was marking, and I turned up a page of his. He wrote in capitals when he was sure.
He had asked me whether the sum for crossing the lake was right, and I told him, in red ink, to do it again for the middle. I have gone over it. It was a good answer. It is what you say to a boy who is going to do a sum. It is not what you say to one who is going to go out of the *door*.
Everybody here is so careful of ideas, and they are not careful of each other's shoes.
What do you do, at your school, when one does not come home? I do not want to be comforted. I should just like to know what you *do*.`,
`Rhosyn. Thank you. I have done as you said. I have set out his cup, and I have told somebody one thing about him that was funny. It was Jessop. It took us the whole evening, and we did not stop at one thing.
Now, work. *Not mixed. Joined.* You have seen how it goes in my trade. Two things touch and there is one thing, or there is nothing, or steam. I have proved it seventy-eight ways. I am the greatest living authority on the ways there are for two to stop being two.
There ought to be another way. Each stays what it is. Each has its own time to burn. But there is something between them, and if one is low the other goes a little lower and brings it up.
I think it is two posts, and a slack line. Would you try it? I have not anybody here that I would care to try it with.`,
`Dearest R. Eighty lamps. I got eighty as well. I had hoped that you would find my mistake.
I have been to the window, all the same. There was a light on your side of the hills, and I am a scientist, and I know perfectly well that it was a farm.
You asked what the thing is called. I have been calling it, in my notes, *the Vey-Lisle Persistent Non-Commutative Bond*. Please do better. You have better words than we do. I think it comes of having to shout them across a yard.
My Rector has read our paper. She did not say anything at all about the mathematics. She said: *does it hold if you walk away from it?* I said, to thirty-four metres. She said that it was further than most, and gave me Thursday off. She gave me *all* of the Thursdays.`,
`R. It is the fourth bench. I know, because I sat on it for an hour, two weeks before I ever told you, to see if it was any good.
Things I noticed today and did not say. You have a scar on your left thumb that is quite straight, and I think it is a bread knife and not a duel. You count the trains under your breath. When you are about to be kind you look cross first.
There is a boy in charge of the ovens at Corrin who sent up two buns with the guard, *for the ladies on the bench*. He has very large, very round handwriting. I have seen it somewhere, in capitals. He had put his name to the bill.
I have got to go and tell Jessop. I shall have to sit down first. Oh, my dear. He says that he is *managing*. He says that the sum was right.`
    ] },
  { id: "edge_13", at: "edge", kind: "songbook", title: "Songs for the Grindstone", by: "The Third Form, various years", year: "Quiet 250 onward", blurb: "To be sung while sharpening. The rude ones have been moved to the back and are missing.",
    pages: [
`*The Filling Song* (one voice asks, the rest answer, a stroke of the stone to each line)
What'll you put in the sword, my lad? Fire, if the day be dry.
What'll you put when it's teeming down? Lightning, and so would I.
What'll you put for the hollow, lad? Light, and I'll shut my eye.
What'll you put for a living man? *Not that, not that, not that, not that,*
He'll thank you, and you'll die.
What'll you put in the sword, my lad, to make it as strong as stone?
You can put in a hill and a house as well, and it won't go in to the bone.
Where'll you put your stone, my lad? Put it in here, in the skin.
Who shall you ask to supper, my lad? The first that will come in.
(*Note in a teacher's hand:* Correct in every particular. Thirty years' lectures, and they learned it off the third form.)`,
`*Wet Him First* (a round, for three; the second comes in at 'laugh')
Water don't hurt him, he'll stand there and laugh,
*Wet him first, wet him first,*
He'll shake it all out like a dog in a bath,
*Wet him first, my darling.*
Then cold on the wet, and he's stuck to the ground,
He'll stand there for two and a half, I'll be bound,
And you with your greatsword come twice the way round,
*Wet him first, my darling.*
But never the lance if you're wanting him froze,
For all that will do is go in at his clothes,
And out at the back again, there where it snows,
*Wet him first, my darling.*
(It is held to be bad luck to sing this in the infirmary. It is also held to be bad luck to be the tenor.)`,
`*What They Sing at the Bottom of the Hill*
You will not find this in the third form's book. I got it from my grandmother, who had it at the fence, where she kept a pie-stall for the watch. She said that you do not so much hear it as find you have been humming. She only ever got the words when there was no wind, and she did not get many.
*Hush now, the hammer is still.*
*Hush, there is snow on the sill.*
*I counted six at the foot of the bed,*
*and* (here she could never hear it) *said.*
*Hush, I am here on the hill.*
She said it is a woman's tune, but that it is not a woman who is singing it. She said it was more as if somebody had been sung to, for a good long time, and was now by themselves, and doing both parts.
N. Dunn, Librarian. I do not do requests.`,
`*Going Up the Hill* (for marching; quite slow)
Eleven went up with a saucepan and lid,
*And how do you hold it? You hold it like so.*
She showed them to fall, and they fell, and they did,
*And what do you see there, before you let go?*
She'd only the left, and she'd only the one,
*And how do you hold it? You hold it like so.*
She said there was something that ought to be done,
*And what do you see there, before you let go?*
I've stood in the rain and I've stood in the line,
I've had a man's blade come as near me as mine,
And the thing that has kept me since I was nine
Is *what do you see there*, and *what do you see there*,
And *what do you see there, before you let go?*
(This is sung for anyone who has left us. We sing it standing, and then somebody burns the soup.)`
    ] },
  { id: "edge_14", at: "edge", kind: "journal", title: "The Infirmary Ledger", by: "Sister Amabel Root", year: "Quiet 285 onward", blurb: "Injuries, by cause. The commonest cause is confidence.", page: "lifeline",
    fig: [{ on: 1, page: "mending", cap: "Twelve of mana. A fifth of it now, and the rest over the soup." }, { on: 3, page: "lifeline", cap: "Drawn large, with two Draws. Sew it in the collar and forget about it." }],
    pages: [
`This ledger is open to students, as I am tired of saying things.
*By cause, last quarter.* Own fire, eleven. Own fire, in a hayloft, one. Fell off something, nine, of whom seven were *showing somebody*. Drew Flame Blade on arm instead of sword, three; not burned, but would not stop hitting the furniture. Light in sword, during bout: nobody hurt, and I should like both of them to consider why I am cross. Null, in the corridor, at a boy who was being held up at the time by his own levity: broken wrist. Hornet.
*Seen by appointment:* a gentleman who had put four things into his body and wished to know where the first had gone.
Knocked, and ran away: about six each evening. I know who you are. I leave the lamp on.`,
`*What light does, since you are all so sure.*
Mending: a ring a little over plain, one sun, the cup. Twelve of mana. It gives you about a fifth of its good on the instant, and then sits down beside you and does the rest over twelve seconds. In all it is worth fifty or so, and an ordinary first-year is made of a hundred.
It will slow a rot. It does not put out a fire: water first, *then* light, or you are filling a bucket with a hole.
It goes further on some people than on others. I am not going to tell you who. They know, and they are generally the ones who came in carrying somebody else.
If your friend is down, and you have the page with Afar on it as well as the cup, look *at* them. Not at the enemy. It goes where you look. I cannot tell you how many good mendings have gone into a wall.`,
`*On fire, again.* You are burning. You will be burning for some three seconds, if you do nothing, and longer if the thing was lava. It feels like more.
Do not run. The air is no help. Get wet. *Any* wet will do: the trough, the ditch, a friend with sense, rain if there is enough of it. If you have a page for water with a Vessel in it, that puts you out from the inside, and you will feel very well besides.
You will notice I did not say *be brave*. There is a chart over bed four with the numbers. They are small numbers. Three seconds; half a metre; one bucket.
I had a boy who counted aloud the whole time I was dressing his hands. I asked what he was counting. He said: *how much longer it is than she said.* He was perfectly right. I altered the chart.`,
`*The Brink.* I am asked for this more than for anything, by people who will not look me in the eye. Good. It means that they have understood it.
Draw it large, seven-tenths of the page across. One sun. Vessel at the top. Brink at the foot. Draw on either side, for depth. It weighs five and six-tenths, so it wants decent cloth or better skin. Sew it in where you will not see it.
When you are below a third of yourself, and are hit again, it runs. It gives back more than most of you are made of. Then it rests, for two minutes, and so should you.
*Read this line.* It costs forty-five. If you have spent everything on being splendid, and there is no mana left, it cannot run. I have written that on four certificates. *Keep forty-five.*
Whoever drew it did it on a quiet evening, for somebody she had not met.`
    ] }
];

const WORK = [
  { id: "work_01", at: "work", kind: "primer", title: "Magic for People With Something on the Stove", by: "Dorcas Pell, founder", year: "Quiet 188", blurb: "For readers who have four minutes and one dry hand.",
    fig: [{ on: 0, page: "quench", cap: "The most useful circle in the world. Copy it on the wall by the stove." }, { on: 2, page: "lantern", cap: "Small ring, long time. A great deal of comfort for fifteen." }],
    pages: [
`Wipe your hands. Draw a ring. In it, a triangle standing on its point: that is water. At the top, an arrow. At the bottom, a star. There. If the fat catches, look at it and say so, and ten litres of water will go where you are looking and burst.
*Not on the fat.* On the curtain. On the fat you put a lid.
I was a washerwoman for thirty-one years. In all that time, I saw a good deal of magic go by the window on its way to do something important, and not one of them ever stopped to ask if I would like the copper lit. So I learned. It is not hard. It is a language, and mostly it is nouns. The grand people have made it sound like singing, since they do not want you to notice that it is only asking.`,
`*The three things that you will get wrong.*
You will draw it too big. Twice as wide is *four times* the mana. If you are lighting a pipe, draw it as wide as an egg.
You will draw it and then look round to see if anybody is watching. It goes where you *look*. That is how the parson's hat went.
And you will not put how long. A thing you make lasts a few breaths, and then there is nothing in your hand. That is not it going wrong. It is the shape being let go. Everything that we make with a circle is borrowed; the only thing you may keep is what it *did*. The fire goes; the water stays hot. The wind goes; the sheets stay dry. When you sit down to think of a new use for it, start there. Do not ask what can I make. Ask what will be left on the table when it has gone.`,
`*A light you can work by.* One star of six points, small ring, not much more than a third of the page. Put the open loop at the top, so it goes round you, and then you have never got your own shadow on the potatoes. At the foot, the figure like an eight lying down: draw that large. A small heart on either side. It gives you eighteen seconds, for fifteen of mana.
That does not sound long. It is long enough to find the candles, and that is the point. *A circle is for lighting the lamp. It is not for being the lamp.* I have had young men in this kitchen nearly in tears, trying to hold up a light all evening by strength of mind, with a shelf of tallow behind them.
Know when the ordinary thing is better. It is most of the time. That is not a disappointment. That is Tuesday.`,
`*Why I am opening an institute, at my age.*
There is a college up by the lake for people who want to know what it is. There is a school in the hills for people who want to know if it hurts. I have been to both of them with the laundry. They were quite civil. I asked each of them if they had anything on getting beetroot out of linen. One of them wrote it down as a *paradox*.
So here is a third place. It has got a roof, and drains, and I do the soup. The rule is that you may study any magic whatever, so long as you can say who wants it. You must write down what you did when it did not work, *especially* then, and you must sign it, and it goes on the open shelf where a child could reach.
And you wipe your feet. I have scrubbed that floor since before there were doors in it.`
    ] },
  { id: "work_02", at: "work", kind: "journal", title: "Nan Tidy's Kitchen Book", by: "Nan Tidy, first cook, and whoever had the pencil after", year: "Quiet 188 onward", blurb: "Ovens, kettles, eggs, and something that came round a cheese.",
    fig: [{ on: 1, page: "lava", cap: "What you get if the fire is as big as the earth. NOT AN OVEN." }],
    pages: [
`*Kettles.* The scholars say one part of fire to five of water is the boil, and it is so. Less is hot water and more is steam in your face. With two marks in the ring, you cannot do worse than one in seven even if you draw the fire no bigger than a pea. That is eighty-odd. It will do for tea if you do not like tea.
*Eggs.* You want sixty-five. It cannot be got with two marks. Put in *two waters*, as large as they will go, and one small fire, and there you are at one in ten, and the yolk will stand up and thank you.
Why use a circle at all when there is a stove? Because there are two hundred of them for breakfast. And because it is the only way I ever found to have the water hot and the pan *cold*, and then you can pick it up.`,
`*Bread.* An oven is a stone that is warm all through. So draw a stone that is warm all through! But mind the sizes. *Fire is the pinch and earth is the flour.* A fire a quarter as wide as the earth, that is one part in five, and gives two hundred and sixty. A good hard loaf. A bit less fire for buns.
If you have them equal you get lava. I have done it. It went through the table and the floor, and into Mr Pell's marrows.
One part in three glows but holds. At two in five, get out of the kitchen.
Now, an oven out of a circle stands for eighteen seconds and costs you nearly fifty. No loaf was ever baked in that. So you stand it up against the *real* bricks, and it gives them its heat, and it goes, and the bricks are still hot. Six of us did it in turn, the week of the big snow, and nobody went without.`,
`*What to do about cold.* Rime in the churn, NO. It goes too far, every time. Rime in the water *round* the churn.
*Things that have been said to me about soup by clever people.* That if light mends the living it ought to improve soup. (It does nothing. It is soup.) That light might be put in the *cook*. (Yes! Do that. On your feet since four, and a Mending costs twelve, and it is as good as a sit-down.) That null would take out too much salt. (It took out everything I had on under my apron, magically speaking, and the salt stayed in.)
*Things that do not need magic.* Pastry. Being spoken to nicely. Peas.
*In a later hand:* There is a new lad on the ovens. He came in off the Vantry train with one shoe on, and asked if there was anything to eat, and then he fixed the damper. We have not asked. He sings.`,
`*Pinned here to keep it flat.* This came round a cheese. My gran had it from hers, and it has always been kept with the recipes, for there is the way to do a soft rind on the back. It is good paper. It is cut very straight down the one side.
*...so I got down on my front, and put my head over. They had told me it would be a mouth or an eye. It was a hole in the light, that is all, about as wide as a barn, and warm air coming up. And there on a ledge, no farther down than a hayloft, was the size of thing you would lift on to a wall to see a procession.*
*It had got no shoes on. It was not doing anything. It looked up. I had my hand out before I knew. I have long arms. It put up both of its own, as they do.*
*Then behind me somebody shouted NOW.*`,
`*After that there is only the rind.* (Wash it every second day in salt water with a rag. Turn it. Do not rush. It will come.)
I cannot say who wrote the front. Mr Quince from our library wanted to send it to the college. I said they may come and see it here, and wash their hands. He tells me that there is a leaf gone from a book in the sword school, and that they have been wondering for three hundred years. Well, they only had to ask in a kitchen.
I will say what I think, as I have had six. You do not need to know what the mana is, in that place. It is warm, and it is wanting somebody. *Any fool who has ever been up in the night knows what that is.*
I have started doing one extra bun, and putting it out on the sill on the north side. It goes. It is very likely birds.`
    ] },
  { id: "work_03", at: "work", kind: "minutes", title: "Report on the Fire at the Steam Laundry", by: "Hettie Bodkin, Forewoman", year: "Quiet 270", blurb: "Accident report. Two dead. Causes, figures, and what we changed.",
    fig: [{ on: 2, page: "spark", cap: "Drawn afterwards, by one hand, to prove what two had done by mistake." }],
    pages: [
`*Place.* Drying-room, Institute Laundry, Corrin. Stone floor, eleven flags by nine, drain in the middle, one door.
*Time.* Twenty past ten in the forenoon, washing day.
*Who was in it.* Ada Birch, mangler, forty-four. A boy, Perrin, ten or so, who had come about some collars. Myself, in the doorway.
*What happened.* We dry with two pages. One is air, a wide Mist, for moving the damp off. One is fire, wide Mist, small, for the warm. They are used by turns. It is on the wall. That morning the line was behind, and Ada had the air going, and Lil Marsh in the next room thought she would help. She put the fire in through the hatch.
It was not warm wind. There was a white light, and a noise like a sheet torn, and it was in the *floor*.`,
`*What it was not.* It was not an explosion: nothing was thrown down. It was not heat. I had my hand on the door-frame and it was cold. A basket of dry linen a yard from where they lay was not even scorched. I should like that noted, because Lil has been saying that she burned them, and she did not.
*What I have done.* I have hung the two clouds together in the yard a hundred and sixty-two times, in every size, on a dry floor. I measure each against the other with the mangle gauge.
If the smaller is under *eleven parts to twenty* of the larger, it is a warm wind or a windy fire, and no harm in it. Over that, it starts. At *twenty-two to twenty-five* there is no fire left in it at all, and no wind. It is all the other thing.
They were very nearly the same size, that morning. She had wanted to be a proper help.`,
`*Findings.* One. Fire and air in like amounts do not make hot air. They make lightning. It does not matter if it is one person or two, or if they know one another, or are fond of one another.
Two. It is no hotter than the room.
Three. It goes through whatever is wet. Out to nine paces from the place, if the wet joins up. Ada and Perrin were both standing in it. I was on the sill.
Four. We could have had it happen on any washing day in thirty-one years.
*What we have changed.* The hatch is bricked. Only one page is allowed in a room. There are duckboards. The small fire is to be drawn the *smallest it will go*, and the air the largest, and that is one to six, and is safe; it will dry a soaked man in eight seconds, where he would take nearer thirty by himself, though he will be a bit pink.`,
`*Sent to.* The town. The other laundries. The guild. And the college at the Mirror, for I thought somebody there would want to know it for its own sake, and might be able to say *why*. Eleven to twenty is an odd sort of number to come upon in a laundry.
*Answer from the college.* None as yet.
*Added, Quiet 274.* I have been shown a printed book.
*Added, Quiet 275.* I do not want a compass. I have written to him seven times to say so. I want it to say, somewhere in that book, that there was a floor, and who was standing on it.
*Added, Quiet 303.* The librarian at the Ring came down by train, and brought me his copy. She has written our shelf number in it, by hand, on the last page. It is quite small. I looked at it for a while. I said: *well, that is something.* She stopped for tea.`
    ] },
  { id: "work_04", at: "work", kind: "treatise", title: "On the Square Root of a Train", by: "Tobit Ames, Plumber", year: "Quiet 298", blurb: "Refused by the Unbroken Ring, four to one. You came here on it.",
    fig: [{ on: 1, page: "hole", cap: "Dark and earth, held. The great one is for ending wars. Ours is the size of a cabbage." }],
    pages: [
`The trains have been going round for five and twenty years on what is in this paper. It was put to me lately that nobody had written down *why*.
A train is a very long, heavy thing that wants to stay where it is. The first idea everybody has is to *push* it. A circle on the back, throwing air, and off you go. I did that first too. One good Tailwind will shove a grown man along at five metres a second. Put the same on an engine, and it is the same push divided by sixty tonnes. I sat on the tender and I cast it until I had to lie down. The train did move. A snail that had set off with us got to the points first.
That is because a shove is a shove: *it is shared out by weight*, and no way round it. The scholars are quite right about that. They stopped there, and had lunch.`,
`I was mending a drain in Merrow. (It is how all my papers begin.) There was a fellow showing off on the quay with a small Quiet, dark and earth together, held in the air. It was pulling hats. It pulled hats very fast. Then it got hold of a *barge*.
Now, a barge is ten thousand hats. It ought to have sat there and laughed. It *came*. Not quick, but it came, and I stood with my rod in my hand, and I thought: that is not a ten-thousandth.
I borrowed him for the afternoon. We had him pull a boy, a cart, a cart with sacks, two carts and a pony, and the barge again. A pull is *not* shared out by weight. Make the load four times as heavy, and it comes along half as smartly. A hundred times as heavy: a tenth. It goes by the *square root*.`,
`I do not know why. I will say so in plain ink. Perhaps a heavy thing has more in it to get hold of, and so gives the half of it back. The Ring may have that for nothing.
But look at what it does for a man with a railway. *Two trains of thirty tonnes want nearly half as much mana again as one train of sixty.* The longer the better! It is the first thing I ever met that was cheaper to do properly.
There is a difficulty, and it is a good one. A pull does not pull *whoever drew it*. That is well known. It is why nobody has ever flown home on one. If the engine draws the circle, then the engine will sit there and everything else on the platform will come to it.
So the engine does not draw it. *The driver does.* He is not being pulled. He is only sitting on something that is.`,
`*The working arrangement.* Dark and earth, twins, held a few metres before the buffers, inside its own reach, which for a middling circle is about seven metres and no more. It takes a load of sixty tonnes from nothing to twenty-five metres a second in three-quarters of a minute, and nobody's soup is spilled. We could be quicker. We tried. I have still got the soup on that coat.
She is always falling forwards. That is all an engine is. She falls towards a place just in front of her that she is not ever going to get to, and the rails see to it that she does it in the right direction.
It costs less than you would suppose. Once she is up to speed there is only the wind to pay for.
*Conclusion.* I enclose a ticket. It goes all the way round. You can bring a sandwich.`,
`*Correspondence, bound in.*
From the Ring, Quiet 298, in a very good hand: *The Faculty regrets that Mr Ames's communication is not of a character to be received.*
From the same, Quiet 303, in pencil, on the back of a railway ticket: *Dear Mr Ames. Double the train, seven-tenths of the pull. I have now worked it four ways and I cannot make it come out wrong. I should have voted to try it, and I was only there to take the minutes, but I might have coughed. I have your paper here. I am afraid that I have become attached to it. G. Fane.*
(*T.A.:* She can keep it. I have written back to ask if she knows that there is a second bit, about the brakes. If you put the thing *behind* you, you stop. It is so simple that I forgot to put it in. She is coming on Friday to look at the brakes.)`
    ] },
  { id: "work_05", at: "work", kind: "manual", title: "The Driver's Handbook", by: "The Loop Railway Company", year: "Quiet 296, amended", blurb: "How she goes, how she stops, and what to do about the lamp at the trestle.",
    fig: [{ on: 1, page: "hole", cap: "Not this large. See Rule 4." }],
    pages: [
`*Rule 1.* She runs to the clock. The loop is twenty-one kilometres, less a bit, and she goes round it in twenty minutes and twenty-five seconds, and stands thirty-two seconds at each of five platforms. There are ten of her. Five go one way and five go the other. So there is a train each way about every four minutes, by day and by night, and nobody need ever run.
They run. Allow for it.
*Rule 2.* She gets up to twenty-five metres a second in three-quarters of a minute and wants the same to stop in. That is more than half a kilometre each. If you can see it, it is too late. So *whistle*.
*Rule 3.* Up to four metres and a bit in the hundred, she will climb anything. She has not been asked to climb more. The man who surveyed it was fond of her.`,
`*Rule 4. The circle.* It is drawn before the buffers, by *you*, never by a passenger however keen. Dark and earth of one size. Hold. The Bind is refreshed at each platform. If it is too large, she snatches, and the couplings remember it.
Do not look into it. There is nothing to see. It is only that people do not like how *interested* they feel.
*Rule 5.* Anything loose within seven metres will come along. Hats. Leaves. A goose, once, and she has had a ticket ever since, as it seemed simplest.
*Rule 6. Braking.* Let the forward one go; draw another behind you; then whatever is loose on the line behind will follow you in to the platform. Mind the hats.
*Rule 7.* In thunder, keep your fire and your fan in different ends of the cab. You have all read Bodkin. If you have not read Bodkin, get down off my engine.`,
`*Rule 8. Bridges and tunnels.* Three kilometres and a half of her road is in the air, and three of it is in the dark. In the tunnels, earth comes cheap and air is dear, and the circle pulls a little better for the same money; you will feel her lean. Do not take up the slack. On the bridge by the Mirror you may go gently, if it is a clear evening. There is no rule about that. It is only that everybody does.
*Rule 9. Persons on the roof.* You will hear them. The conductor has a speech.
*Rule 10. Persons on the bench at Dunmark.* Up platform, the fourth bench. Thursdays, from noon. Two ladies. *They are not waiting for a train.* Do not hold it. Do not call out to them that this is the last. I have let nine go by myself, slowly, with the lamps up.`,
`*Rule 11. The Mirehold branch.* Closed since Quiet 292. The points are locked. You will be asked about it, and you may say that the trestle is out.
Among ourselves. It is mended, every time; I have walked on it. Joss Keel had her out there the last night, and got forty people off, and home on foot, and has never driven since. There was a signal showing clear, at a place where there is no signal. It was a lamp. There was someone holding it. He says she looked past him, down the train, at each of the windows, one after another. The way you do.
If you should be on the loop some night with the branch side open, and see a light down there, you are not to stop.
You might dip your lamps. That is not a rule. I am only telling you what I do.`
    ] },
  { id: "work_06", at: "work", kind: "manual", title: "Lamps, Signals and the Tied Light", by: "Marnie Loft, Night Porter", year: "Quiet 302", blurb: "What a light costs by the second, and how to make two of them look after one another.", page: "tieline",
    fig: [{ on: 2, page: "tieline", cap: "Tie at the side. The first has nobody. The second finds it." }],
    pages: [
`I have the platform lamps at Corrin, thirty-one of them, dusk to dawn, so I have had time to work it out.
*What does a light cost to keep up?* You can do it two ways. Pulse: a little light, again and again. Or Bind: one little light, and hold it. A small ring, a quarter of the page across, is two and a half of mana.
Pulse at its plain size goes off every two seconds and a bit, and you pay for the whole of it each time. More than one mana a second. Bind it once, and it comes to less than half of one. Two large Binds, and it is *three-tenths*, and that is about as low as it ever gets.
It is the making that costs, you see, and not the keeping. So make it once and look after it. My mum said that about coats.`,
`*Then why are there oil lamps on the platforms?* A person who is sitting down gets back five or six of mana a second in town. That ought to keep eighteen lights going. It would. But the longest that I can Bind one, with a page that skin will carry, is under a minute. Eighteen lamps, and each wants doing again every forty-four seconds, all night, and you may not go to the lavatory.
Down in Lantern Row they keep forty. They do it with oil, and a rota. I went to see. There are no clever circles there at all. There is a list on a door, and everyone looks at the list.
We light ours by circle and we burn them on oil. *It is the lighting that is magic. The staying lit is somebody's job.*`,
`*The Tie.* This is new. A teacher at the sword school and a lady at the lake thought of it, and they let us have it for signals.
Draw a light: a ring rather under plain, one sun, Hold at the foot, and a little ring to reach with, Afar in it. At one side, the new sign, two posts and a slack line. Across from it a Bind, large. Twenty of mana, and it hangs for fifteen seconds. Now walk on, and look somewhere else, and draw it *again*.
There is a line between them. The second one looks for the last that you tied, and takes hold. It must be yours, and it must be within thirty metres.
Hang one, hang another. Each holds on to the one before. You can go right down a dark track like that, with a line of light behind you, going out one at a time from the far end. I do it when there is no need.`,
`*What it is good for.*
*A tripwire that is kind.* If any stranger crosses the line, both lights touch them. Being light, it mends them. We have a pair over the crossing at Oxley, and all the drunks in the parish have remarkably good knees.
*A fence that is not.* Two fires, two lightnings. Not on railway property.
*Lending.* If one is strong and one is weak, they draw level. In about eight seconds, you could not say which was which. And it is the same with heat: a warm one and a cooling one will come to the middle. So a poor lamp may be kept up by a good one, for as long as the good one lasts; and then of course it is the turn of the other.
I put that in a report to the company as *mutual support of luminaires*. They asked me what I meant. I said, well, have you got a sister?`,
`*What it is not good for.* It will not join two that were hung by different people. I have tried it with the day porter, and we get on.
It is not for sending words. I had a gentleman from the Exchange who wished to know if Merrow could be tied to Corrin, for the price of eels. It is four thousand metres, as the gull goes. I showed him the sum.
And somebody has already done that sum. When the sign came to us it had a bit of paper with it, by accident I should think. It said *79 lengths, 80 lamps, 15 seconds. No.* And then, underneath, in the other lady's writing, *No.* And then, a good bit lower down, there was a train time.
I have had that framed, for over my kettle. When the new lads ask what the theory of it is, I say: there you are. That is the theory. *If you can't make the line long enough, go and stand nearer.*`
    ] },
  { id: "work_07", at: "work", kind: "manual", title: "Shuttering: How to Borrow a Wall", by: "Gudrun Spale, Mason", year: "Quiet 276", blurb: "It will hold for eighteen seconds. Please have the real one ready.", page: "wall",
    fig: [{ on: 0, page: "wall", cap: "A reach, a Wall, and two Binds to give you time to swear." }],
    pages: [
`Everybody's first wall is their last one, for a while, because they lean on it.
Here is the page. A ring just over plain. Earth. First a little ring with only Afar in it, so it comes up where you look. Wall at the foot. Bind on either side. It is thirty-two of mana. You get near five metres of good stone, over your head, square across your way.
It will take a cart. It will take a wind. *It will be there for eighteen and a half seconds, and then it will not be there at all.*
It does not crumble or creak. There is no warning. The mana that was holding it goes home. If you have put your dinner on it, then your dinner will be on the floor.`,
`So what is it for? *It is for the gap.* It is for the eighteen seconds between the old prop coming out and the new one going in.
All of building is like that. There is always a bit, when nothing is holding it up, and everyone is being very cheerful. We used to do that bit with timber, and we lost a man about every second bridge. Now one of the gang stands well back with this page. The keystone is slung. He raises the wall *under* the arch. We knock out the timbers, we drop the stone, we shout, and it goes, and the arch is sitting there on its own.
Forty bridges. Nobody. I keep that number on the wall at home. A real wall.`,
`*To make it last.* Each plain Bind puts on eight seconds and about ten mana. Four at their largest, and it will stand for over a minute, and you will be sitting down, grey in the face, having paid seventy-five for it. Better: have *two people*, turn and turn about, and overlap. The second wall goes up a stride behind. Never in the same place. Stone will not be poured into stone, and you will have two half-walls, arguing.
*To make it cheaper.* Take. Put Take on the page, and stand by a boulder, and the stuff is under half price. In a quarry that is most of the bill. The boulder goes. Make sure that it was not holding up anything. (See *The Register of Honest Failures*, Spale, G., all entries.)
Under a hill it comes to seven-tenths by itself. I have never known why. A gentleman with a thermometer said that the hill was *fond* of it.`,
`*Other things you can stand on.* Ice, over water: one throw of plain rime gives a raft of five squares, two metres to a square, for near twenty seconds.
But *lava* is better. I know. Nobody believes it until they have done it. You throw it in deep water, and it goes black before it can sink, and there is a crust of real stone nine squares across, and it stays for *thirty*. It costs three more than the ice did. It is not slippery. Give it a breath before you step, and do not hop up and down.
*Things you cannot.* A wall that somebody is throwing fire at. Two good ones and it is running down your boots. An ice wall, on a hot day, which for ice is anything over thirty degrees. Anything that your apprentice says will be fine.
Prop first. Then trust it. In that order, all your life.`
    ] },
  { id: "work_08", at: "work", kind: "manual", title: "Lifts, Falls and Ladders", by: "Pardoe Twine, of Windlass", year: "Quiet 293", blurb: "Going up by stone, coming down by feather, and the bit in the middle.", page: "feather",
    fig: [{ on: 1, page: "feather", cap: "Earth in the ring, and the sign that turns it on its head." }],
    pages: [
`I come from Windlass, where everything goes up on a rope, and I was forty before I saw a staircase. So the Institute sent for me about lifts.
*Up, quickly.* A pillar of earth. Afar, Pillar, a plain ring, ten of mana with no Bind at all. Look at your own feet when you cast it. It comes up under you, all in one go, and there you are, three and a bit metres up, with your knees by your ears. It stands for two and a half seconds. *Step off at the top.* That is the whole of the training.
A larger ring is not much higher. Four times the mana gives you little more than half as much again of height. If you want to go up two storeys, do it twice, and have a landing.
It will lift whoever is standing there. It does not ask if they were ready. We now have a line painted on the floor.`,
`*Down, slowly.* Levity is only earth turned over. Where earth is weight, that is the *lack* of it. Shut it inside yourself, and you are still you, but the ground takes much less interest.
One earth. Vessel at the top. Invert at the foot. A Bind on either side, small. Fourteen of mana, and it lasts near enough fifty seconds, and I would not send a man up on a roof in Vantry without it.
Without: fall fifteen metres, and you may walk away from it. Fall twenty, and somebody else will be doing the walking. *With*: I have gone off the top of the Corrin clock, with a cup of tea, for a bet.
You will jump a good deal higher, too. New lads forget that. There are eleven dents in the workshop ceiling and I could put a name to each of them.`,
`*Goods.* You may throw levity *at* a thing, or at a person, and for three seconds or so the ground pulls it with hardly more than a quarter of the usual. That is enough time to heave a piano over a sill, if you have got four people who can count.
But it is *weight* that you have taken off, not the size of the shove that will stop it. A crate that has been made light will still go through a window if you swing it, and it will still have your fingers. I have a diagram. I drew it with the other hand.
*Never on a thing that is holding something down.*
And here is one for nothing. In high places, levity comes cheap, along with air. Down a mine it is as dear as you will ever find it. So lift from the top. I could have told them that at Windlass; we have been pulling from the top for three hundred years.`,
`*Ropes.* I get asked if we shall still want ropes.
You draw your circle, and it is a good one, and you have got fifty seconds. A lot can go wrong in fifty-one. You may have been stopped by some fool's null. You may be on your own and have fainted. A circle knows exactly what you told it and has never met you.
There is a hair spun into each rope we make, that comes off the head of the one who made it. Mine is in forty of them. I do not know if it does anything. The college asked me what I supposed was the *mechanism*. I said, if you are up on a wet roof at night, and have got hold of a rope, would you sooner it was one that somebody had put a bit of themselves in, or not?
He wrote that down. Then he said: *in.*
So, feather, for falling. Rope, for up there. Both. Every time.`
    ] },
  { id: "work_09", at: "work", kind: "manual", title: "The Fire Brigade's Pocket Book", by: "Captain Dot Hask", year: "Quiet 290", blurb: "Three ways to put a fire out, one of which is to eat it.",
    fig: [{ on: 0, page: "quench", cap: "Water, ahead, all at once. Aim at the foot of it." }],
    pages: [
`*1. WATER.* Quench. Fourteen mana. Aim low. It does a patch about five squares across, two metres to the square. Then it is out, and it is wet, and it *stays* out. That is what you are paying for: grass that has had water on it will not catch from next door.
Do not throw one great circle. Doubling the ring is four times the stuff, and wets about two and a half times the ground. Two or three ordinary ones, side by side, are the better bargain.
*2. Work from downwind.* Grass fire walks, and it walks the way the wind does. It does not matter how pretty the flames are at the back of it. Go round to the front, wet a strip that it has not reached yet, and stand behind that with your arms folded.
A fire has never once been put out by somebody running after it.`,
`*3. COLD.* Rime, with a Burst. Same price as water, and in one throw it will knock out as much as two of water would. It looks wonderful. Everyone cheers.
Then *turn round*. There is not a drop of wet on that ground. It is as good as it was before to burn, and there is still a hedge alight over there. So: cold to save a life, now, this second. Water after it, to save the parish.
Wet cloaks. A person who is soaked will take little more than a third of the heat a dry one does, and does not catch. Do that before the ladder and not after. I have a scar for each time that I was in a hurry.
Rain is on your side, but it is lazy. A real downpour will do a grass fire by itself. In a drizzle you had better put your boots on.`,
`*4. EATING IT.* This one is mine, and I am prouder of it than of the medal.
Everybody knows Kindled Arms: a fire, and the cup, and you are strong for twelve seconds. It costs ten, for the fire has to be *made*. But suppose there is fire lying about already? Put the sign called Take across from the cup. The page now says: take what fire is near here, and put it in me.
It costs *four*. And law six says that what is taken is *gone*.
Everything that is burning on the ground goes out. All of it. Nine metres round you, every way, at once, like a hand put down. And there you are standing in the middle in the dark with arms like a blacksmith, which is handy, because there is generally a beam.
I found that at a barn, by accident. I had only wanted to lift a door.`,
`*Mind this about it.* If there is a *thing* alight, a cart, a barrel, a tree, then it takes the nearest one of those, and that is all it takes. So do the cart, then do the floor. Two goes, eight mana.
There must be a fire within nine metres, or the page will not start at all.
It does the same for water. A water sign, and Take, and the cup: four mana, and each puddle inside nine metres is gone. The drains people think that they thought of that.
*5. What I tell them last.* You will be too late, some nights. You will have been quick, and right, and too late. There will be someone in the road in a nightshirt, and they will ask you if you got the cat.
Go back and *look* for the cat. It is not in the regulations. Do it anyway. I have got eleven cats.`
    ] },
  { id: "work_10", at: "work", kind: "minutes", title: "Rain by the Acre", by: "Committee of the Fields; minutes, B. Loam", year: "Quiet 297", blurb: "Can a farm be watered by circle? The farmers have views.",
    fig: [{ on: 1, page: "regrowth", cap: "Tried on turnips. It mends whatever is alive. The slugs were very well." }],
    pages: [
`*Present:* Gaffer Loam (chair), Mrs Pickle, both the Hobbs, a student from the Institute with a slate.
*The student's proposal.* A circle of water: Afar, a wide Mist, one Bind. Twenty mana. She had tried it in the yard, and it wetted nine squares, of two metres to the side. That is thirty-six square metres well damped, in under two seconds.
*Mrs Pickle* said how many was that to the acre. The student worked it on the slate. It came to a hundred and twelve circles, and two thousand two hundred and forty of mana.
*Gaffer Loam* asked how much there was in a person. The student said about a hundred.
There was a silence. The younger Hobb said that his boy did it with a can, for a bun.`,
`*Improvements.* The student said, not to be cast down. The Bind might be left out, since wet ground stays wet of itself: that was eleven. If you stood by the pond, you might put *Take* on it, and a pond does not notice: that was five. And beside water, water is a fifth cheaper: four. She now had it down to four hundred and fifty.
*Mrs Pickle* said, if you are standing by the pond, then you have got a pond.
*The elder Hobb* asked if it would not be better to make things *grow*. The student said that was light and water, twins. She had tried it on his turnips on Tuesday. He said, *that* was what it was. He said the turnips were just the same, but that he had seen a slug as long as his hand, looking extremely pleased.
It mends what is alive. Nobody had told it which.`,
`*The proposal that was carried.* Proposed by Mrs Pickle, who had not said that she knew anything about magic.
You do not water a field with a circle. *You look after the ditch with it.* When there is a stone in the ditch, that is one page. When the bank has gone, that is a wall for eighteen seconds, and four of you with spades behind. When it is blocked with ice, that is a small fire. When a puddle is standing in the low corner and rotting the roots, that is Take and the cup, for four mana, and you feel so well after that you might do the hedge.
And when the grass is on fire you go straight for the *strip in front*.
*That is five pages, and it comes to under eighty mana, and the water does its own walking.*
Carried. The student was seen to rub out her slate.`,
`*Any other business.* The student asked leave to read a letter. It was very short. It said that we had spent two evenings asking how to carry water to a field, and nobody had asked how it generally got there.
It is lying about in the air. That is what a damp morning *is*. It goes up if you warm it from below, as any washing will tell you. High up, it wants something cold to gather on, and then it comes down by itself.
She has it in three rings: a fire that stands, then fog, then rime thirty metres over that. Thirty-eight of mana. In any other order it is no use whatever, since the cold has nothing up there to work upon. On a day without a cloud it does nothing, because there is nothing to be had.
*Gaffer Loam* asked whose water it was. The student said she supposed that it had been going somewhere.
It was agreed to leave that out of the minutes.`,
`*Any other business.* The elder Hobb said that his land by the Kiln side was *sour* to water. It always had been. His father used to say that you had to ask it twice. The student got quite excited and said that there was a man with a thermometer who would pay to be told that.
Gaffer Loam said that he would tell him for nothing. *Every field leans.* You find out which way it wants to go, and plant that. Barley where it is warm. Cress where it is wet. In the field where nothing will come, you put a bench. He said that he would have thought they knew it, up at the lake.
*The student* asked if she might stop on until the harvest. It was put to the vote.
She was asked what they called her. She said it was Clover, really, and that she had never liked to say so at the Institute. Agreed that it was a good name.`
    ] },
  { id: "work_11", at: "work", kind: "journal", title: "The Ice House Ledger", by: "Ivo Marl, Cold Stores", year: "Quiet 291-303", blurb: "In, out, and dripped. With remarks on one block that never did.",
    fig: [{ on: 1, page: "icelance", cap: "The same water, the same cold. We do ours as a brick." }],
    pages: [
`*Quiet 291, spring.* I have been asked to run the ice house off circles, to save on carting. Very well. I shall write down what comes of it.
*Day 1.* Eight parts in the hundred of cold will turn water. It is the least that you need, so I used little more. The block came out clear as a window. It was a puddle before I had put down the pencil.
*Day 2.* Made it at one part in seven: sixteen below. Four seconds. *Day 3.* One in five: thirty-two below. Ten seconds. *Day 4.* One in three, sixty-seven below, and it was seventeen seconds, with me watching, and I have got chilblains.
A thing you make warms up to meet the day by some four and a half degrees in each second, if there is about a plain ring of it. So the cold you put in is just *how long you have got*. `,
`*Day 9.* If you make ten times as much in one block it keeps better, for its size; I got the same cold to last twice as long. That is why a pond stays froze when a bucket has gone.
*Day 12.* The other half of it is, it does not matter how cold, if the hold runs out. Then you have no block. The Bursar, up at the lake, told me what it would come to for a night. My wife reads this.
*Day 13.* We are going to go on carting.
*But* here is what I have learned to do. In the real snow, a hundred and thirty metres up and over, the air itself is under freezing. You do not have to make anything. So the circle goes on the *cart*: a cold Mist round the load, at each toll. The mountain makes the ice, and I only keep the day off it. We have lost one block in twenty, where we used to lose nine.`,
`*Quiet 294.* Somebody has asked me why ice is slippery. I said, get in.
*Quiet 296, midsummer.* A bad week. Thirty degrees and over. Anything over thirty, and made ice goes at a gallop: thirteen seconds where you had twenty-two. At forty-five, it is under four. I had the lads sleep in the straw with the blocks. For the blocks.
*Quiet 297, midsummer.* A very odd thing. All of the ice in the house *rang*. Just the once, in the night, all together, like when you flick a glass. I was there. I went out to see if there was anybody about.
The guard on the early train said that the Mirror was froze over from side to side, in that heat, and people were standing about on the shore in their nightshirts. It had gone in an hour. He had not got any more to tell. He said it was very quiet.`,
`*Quiet 298.* One block, not ours. It came down from the Ring on the goods, packed in hay, with no letter. It is about so big. There is a shoe in it.
I weighed it in. I put it at the back. It has not dripped.
*Quiet 299.* It has not dripped.
*Quiet 301.* I had it out on the step for all of a hot forenoon with the door shut. Not a drop. I put my hand on it, and it was not really *cold*. It was more that it had been told to wait.
*Quiet 303.* Young Pike came down from the ovens about the butter, and I showed it to him, for a curiosity. He looked at it for some time. He said that it was a good shoe.
I said, do you want it out? He said, no. He said somebody had been holding his hand at the time, and had said that she would mind it for him till he got back.`
    ] },
  { id: "work_12", at: "work", kind: "songbook", title: "Count With Me", by: "Miss Pell the younger, Infants' Room", year: "Quiet 281", blurb: "A first book of numbers. The corners have been chewed.",
    fig: [{ on: 0, page: "lantern", cap: "One light. Can you see where it is going?" }],
    pages: [
`*ONE* is a ring. Put your finger on it and go all the way round. Did you come back to where you began? Then it is shut, and the magic will stay in. If there is a gap, the magic gets out, and goes home, and has its tea.
*One* ring. *One* light in the middle. *One* light going round your head. Do not try to catch it. It is not cross with you. It is only keeping you company till you find the matches.
*One* nose. Is it yours? *One* cat, asleep on the warm pipe. How many cats would there be if another cat came? Do not tell me yet. That is on the next page, and we are not there.
What is there only *one* of, in the whole world? Yes. That is right. It is you.`,
`*TWO* is a cat, and another cat.
*Two* is fire and water. Are they friends? They cannot sit next to each other. If they do, they both get up and go, and there is only a lot of steam, and nobody can find their shoes. So we put them at different ends of the table.
*Two* is fire and air. They get on *too* well. Never put those two together in the wash-house. Say it with me. *Never in the wash-house.* Good. We always say it twice. *Never in the wash-house.*
*Two* arrows. If they both go the same way, the ball goes further. If they look at each other, the ball does not go anywhere! It just hangs there, like you when you do not want to get out of the bath.
*Two* hands. Hold one out.`,
`*THREE* is how many rooms there are inside you. Did you know that? You can keep a warm thing in one of them, and a quick thing in another, and a strong thing in the third. If you try to put in a *fourth* thing, then the first one has to go out in the rain.
So what shall we keep in our three rooms? Dolly says a biscuit, a dog and a biscuit. That is very sensible.
*Three* wavy ducks. *Three* wet boots. *(Whose is the other one?)*
*Three* seconds is how long to sit still, when you have done a big magic, before the magic starts to come back quickly. Shall we do it? Sit on your hands. One. Two. Three. There! Did you feel it? It is like when you have been running, and then you stop, and you can hear the birds again.`,
`*FOUR* legs on a goat. *Four* wheels on a cart. *Four* pieces, when you drop the plate. Nobody is cross. It was an accident. But we do not pick up the pieces, we fetch a grown-up, and we do not say that it was the goat.
*Four* small rings are as big as *one* ring that is twice as wide. That is a hard one! Get four pennies, and a saucer. Draw round them. Colour them in. Did the saucer use up all the crayon? That is why we draw small magic. Then there is crayon left for tomorrow.
*FIVE* fingers. *Five* loaves. *Five* platforms with a train at them. Where does the train go? All the way round. Then where? *All the way round.* It likes it.
How many trains is it if there are five going this way, and five going that way? Use both your hands.`,
`*SIX* is all the things that there are. Sit up. We shall say hello to them.
Hello, *Fire*. You are hot. We do not touch you. Hello, *Water*. You go everywhere in the end. Hello, *Air*. We cannot see you! We can see the washing, though. Hello, *Earth*. You are very heavy, and you stay where we put you, and that is nice.
Hello, *Light*. You make things better. Hello, *Dark*. We were not going to leave you out. It is all right. You are only where somebody has not come home yet.
Each one of them can stand on its head. When fire stands on its head, it is *cold*. When earth stands on its head, it *floats*. What happens when you stand on your head? Mind the lamp.`,
`*SIX* again, for there are such a lot of sixes.
*Six* swords, in the ground, a long way from one another. Here is the map. Can you put a button on each of them? One by the warm hill. One under the sea stairs. One up in the wind. One down in the mountain. One in the white place. One in the marsh, with all the quiet people standing round.
Now, get some wool. Go from button to button to button, and all the way back to the first. What have you made? That is right. *It is a ring.* It has come out wobbly, because it is a big country, and you have only got small arms.
And what do we always say about a ring? *It is shut, and what is in the middle has to stay in.*
Put your finger in the middle. Is it warm there? That is where the lamp was.`,
`*SEVEN* is very quiet. We must whisper this page.
Here is the ring that we made, and here is the middle. It is dark in there, and it is warm. What do we know that is dark, and warm, and shut, and you are inside of it, and there is somebody singing?
Clever. It is *bed.*
So who is in it? Somebody little. How little? Look at the footprints. Put your foot in one. *That* little.
Is she being bad? No. She is not doing anything. She is a long way from home, and it is a very long night, and she has sung the song so many times that she is having to do all the voices.
We are not frightened of seven. We count her, very softly, so as not to wake her. And then we count her again. That is so that she knows somebody did.`,
`*EIGHT* seconds, till two tied lamps are just the same. (*This line has been added, in blue, by a night porter.*) *Eight* legs, on a spider. She lives here. She is allowed.
*NINE* houses and *ten* more houses is Wick. That is too many to do on fingers. We will borrow some toes.
*Nine* pence, in the tin, for the seaside.
*TEN* is all of your fingers, and then you are full up, and you have got to start again at one. That is how it goes. You get to the end, and it was not the end. It is only a ring.
Now shut the book. Who can tell me how many we counted today? Ten? *Are you sure?*
Who did we have to whisper for?
Good. Coats on.`
    ] },
  { id: "work_13", at: "work", kind: "dispute", title: "In the Matter of a Mangle", by: "H. Bodkin, seven letters; and one answer", year: "Quiet 274-303", blurb: "Correspondence with a Professor, who took a little while to reply.",
    pages: [
`*First letter, Quiet 274.* Dear Professor Crake. I have been lent your book, by a lady who thought that it would interest me. It has. I believe that you have come by some of my figures. I expect that my report got put on your desk along with other things, and you forgot where you had seen it. It is easily done. If you would just put it right in the next printing, we need say no more. H. Bodkin, Forewoman.
*Second letter.* Dear Professor. I dare say that the first one went astray. You have *eleven flags by nine* on your fourth page. It is our floor.
*Third letter.* I have now read it right through. It is good. You have found out how to say *why*, and I never could. I would have been glad to be told it. You had only to write.`,
`*Fourth letter, Quiet 275.* I see that they have given you a prize. I do not want it. I would not know where to put it.
I will tell you what I do want, as I have been thinking how to say it. You put, *it has been observed that persons at a distance are affected.* I observed it. I was on the sill. The persons were Ada Birch, that could whistle through her teeth, and owed me fourpence; and a boy called Perrin, who had come about some collars for his father's wedding.
There is no need to put about the fourpence.
You say that the figures were come by *through thought*. Sir, they were come by with a rope, in a yard, in the wind, one hundred and sixty-two times. I thought too. I was thinking the whole time.`,
`*Fifth letter, Quiet 281.* Lil Marsh died this week. She had not lit a fire in her own house for eleven years. I had told her about your book. She liked the piece where it says that it is *cold*, and she had me read her that. *What it does to people is not done by heat.* She said: he has put it very nicely. She said to thank you, so I am.
*Sixth letter, Quiet 290.* I have retired. They have given me a mangle. It is a joke, and it is quite a small one, made of silver.
I still think that you will write.
*Seventh letter, Quiet 299.* I am eighty-one, and I shall not write again. I went by on the train last week, and I saw your lake. There was a light on in one of the windows, very late. I wondered if that was you.`,
`*The answer, Quiet 303.* Dear Miss Bodkin. It was.
I had your report on my desk for four years before I wrote a word. I did not forget where I had seen it. I told myself that it was only *material*. I was forty-six, and I had never found anything out in my life, and there it was, tied up with laundry tape.
I have had all of your letters. I told the porter not to bring them. He brought them. He used to put them down and say, *from the lady, sir*, and wait a moment.
Last autumn I drew a circle in our yard for the first time in thirty years. I put my hand in it. I shall not try to describe that. But I had for a moment the sense of having put down something heavy; and then I had to pick it up again, and I saw what it was.`,
`(*The same, second sheet.*)
There is a new printing. I enclose the first page. It says: *By H. Bodkin, of the Workaday Institute, who found it; with an explanation, by A. Crake.* On the next leaf there is a drawing of a floor, eleven by nine, and two names on it. I drew that myself. I hope that I have got the drain in the right place.
I am sending the Compass by the same train. You said you would not know where to put it.
*Note by E. Quince, Librarian.* She read it standing up. Then she said the drain was a bit far over to the left, but that anybody might do that. She has written to tell him so. It was quite a long letter.
We have the Compass in the wash-house. It keeps the door open. He came down himself on the Friday, and she showed him how the hatch had been.`
    ] },
  { id: "work_14", at: "work", kind: "index", title: "The Register of Honest Failures", by: "All staff. Signing is compulsory", year: "Quiet 188 onward", blurb: "Volume nineteen. Founder's rule: write down what you did when it did not work.", page: "haste",
    fig: [{ on: 3, page: "haste", cap: "Entry 1,204. It is the only thing in the book that worked, and we looked everywhere for the catch." }],
    pages: [
`*Entry 3. D. Pell.* Tried to dry sheets with air by itself. They blew about beautifully, and were just as wet. Air does not dry. It is *warm* that dries, and air that takes it round.
*Entry 58. A bath that heats itself.* One fire to six of water, on a Pulse. Eighty-seven degrees, and every two seconds a *new* bath. Mr Osk got out faster than he had ever done anything.
*Entry 112. Mercy on the kitchen fires, so nobody is burned.* Nobody was. Mercy spares your friends. It has never heard of *furniture*.
*Entry 113.* New table.
*Entry 240. Walking home on stepping stones of lava, across the mill-pond.* A complete success. *Entry 241.* The carp. *Entry 242.* Letter of apology to the miller. *Entry 243.* An excellent supper.`,
`*Entry 377. Spale, G.* Took a boulder for a wall. The boulder was the other wall.
*Entry 378. Spale, G.* See above. It was the same farmer.
*Entry 391. Warning bell for the level crossing.* A Touch, with a Gust in it. It lies there and goes off when somebody comes near. But a Touch only minds *strangers*, and goes off once, and in three minutes it gets bored and leaves. We had forgotten all three.
*Entry 402. To keep pigeons off the station roof with a small dark.* Dark draws things in.
*Entry 403. Pigeons, removal of, from inside station clock.*
*Entry 466. A gale to blow the snow off the line.* It did. It blew it on to the *other* line. We are ten trains, and one of them was coming. This is now done with a small fire and a large broom.`,
`*Entry 590. Fog, to keep the sun off the lettuces.* It hid them from the sun. It also hid them from the wind, the gardener, and a donkey, who found them.
*Entry 733. A lamp in each house, for ever.* We had forty of us in the hall, and each held up one light. Somebody sneezed. *(See Loft, on oil.)*
*Entry 734. E. Quince.* I should like it written down that before the sneeze it was forty lights for nearly eleven seconds, and you could see every single face.
*Entry 818. Asking the hollow to stop.* I went down to the branch line, and stood on the bank. I had a circle ready, a light one, a big one. There were nine of them. They had brought a chair. I think that it was for *me*. I did not know what to do. So I sat in it for a bit.
*Result:* None. *Signed:* J. Keel, formerly driver.`,
`*Entry 1,204. The post.* The Couriers' Guild has a page, and *counts* them, and would not tell us what is in it. So we worked it out. One air in a plain ring. The cup at the top, so it goes in and not out. One Bind at the foot. You are more than a third quicker on your feet for thirty-six seconds, and jump farther, and it costs under fifteen.
We looked for the catch for a month. This is all we found. Under fifteen, in thirty-six seconds, is *four-tenths of a mana a second*. Anybody at all, walking about, gets back three or four. So you can do it again when it runs out. And again.
*You can do it all day.* It is the only engine that anyone has ever built that is cheaper than what it runs on. It was in us the whole time. The parcels are now there before noon.`,
`*Entry 1,377. T. Ames.* I have been Principal for four years, and somebody has to do this page.
We have failed to make a stove that minds itself. A roof that mends itself. A clean floor. We have failed at beetroot *nineteen times*. We have failed to be taken seriously, and lately we have started failing at that as well; and I had a professor in here the other day, drying up.
Entry 1 is in the founder's own hand. She never told us what it was that she had been trying to do. It just says: *Did not work. Try again Thursday.* She put a line under it, quite cheerful.
I used to think that this was the book of what we got wrong. I have been through all nineteen volumes. I cannot find one single page where anybody was trying to do a *bad* thing.
Leave room at the foot. Somebody will be along.`
    ] }
];

export const BOOKS = [...RING, ...EDGE, ...WORK];
