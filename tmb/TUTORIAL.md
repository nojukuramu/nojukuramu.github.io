# Teaching the game

Written before [`js/lessons.js`](js/lessons.js), which obeys it. The lessons that were here taught eleven things in a row, in the order they were invented, and stopped short of nearly everything that makes the game this one: no wall was ever ridden, nothing was ever thrown at anything else, and nobody was told that a cloak might open.

## What was looked at

| | What it says | What is done about it here |
|---|---|---|
| Andersen and others, [*The Impact of Tutorials on Games of Varying Complexity*](https://grail.cs.washington.edu/projects/game-abtesting/chi2012/chi2012.pdf), CHI 2012. Eight tutorials, three games, over 45,000 players | In the one complicated game, teaching each thing as it was needed had people play 75% more levels and 29% longer than no teaching; the same facts in a manual at the front, 25% and 12%. In the two simple games, neither did any good | This is a complicated game, so it teaches, and only what is about to be used. There is no manual |
| The same | Locking the player to the thing being taught helped nobody | Nothing is ever locked. You can wander off in the middle of a sentence |
| The same | Help to be asked for did good in the complicated game and harm in a simple one | It is there, under Paused, and nobody is sent to it |
| George Fan, [ten tutorial tips](https://www.gamedeveloper.com/design/gdc-2012-10-tutorial-tips-from-i-plants-vs-zombies-i-creator-george-fan), GDC 2012 | Do and not read; once is enough to learn it; few words; do not stop play; speak up only to whoever is stuck; use what people know already | A goal is one line, and what to press is pictures. More is said only after a while of not managing it (`help`) |
| Nintendo's four steps, as [Koichi Hayashida tells them](https://www.engadget.com/2015/03/17/super-mario-3d-world-design/) | A thing is met safely, grows, is turned round, and is finished with | Dash: on the ground, through a blow, then in the air. Fire: thrown, kept inside, put on steel, put in dust |
| Celeste's prologue, [taken apart](https://www.pointnthink.fr/en/celeste-philosophy/) | The place does the teaching, and the last move is taught at the moment it saves you | Each gap in the course can be crossed by the thing it is about, and by nothing else |
| Celia Hodent, *The Gamer's Brain* | Working memory is small; load it a little at a time, more as it becomes habit | One new thing to a step, and three to six steps to a chapter |
| Apple's [onboarding guidance](https://developer.apple.com/app-store/onboarding-for-games/) | Several short lessons at the right moments; a way past; a way back | Two short chapters at Wick, and nine more that are a favour in the next town, asked for one at a time; and any of them again whenever it is wanted |
| Players, on [games that begin strong and take it away](https://www.neogaf.com/threads/losing-your-powers-at-the-start-of-the-game-for-or-against.1268874/) | Some love it. Others say that being shown and robbed turns finding a thing from a wonder into a chore | It is lent and not taken: it is said beforehand, it ends when it was said to, and you are told how to get your own |

The last three rows are advice and opinion, and not measurement. The first is the only one with numbers, and its three games were not this one.

## Somebody to be

The very first thing after getting up is not a lesson. It is somebody who has already had all of them. She drops off a roof, slides, strings blows together with fire in the steel, puts up a stone arch, hangs from the underside of it, freezes the tall one from there and arrives, kicks off the leg of it, and lets the fire out over the last three; and then she walks up to you, and is polite, and goes. It is near the beginning because it is what the rest is *for*: each thing taught afterwards is a thing you have seen used. It is after the first steps and not before them, so that you are somebody by then, standing somewhere. It is filmed: the view leaves your shoulder as she drops, has a place for each thing she does, and comes back to your shoulder slowly while she walks up to you, so that the first thing you see out of your own eyes again is her.

It seems to be over, and then it is not. A bell goes, and forty ratlings come off the roofs and down both roads; and for those she writes a page on the sky. It is four rings, touching: a wind, swords out of the air when that ends, one great one a breath after, and what is left of it. It is a real page and could be drawn in the book. It is there because the first half shows what a *body* can be taught, and the thing this game has that others have not is the sentence. It can be left at any moment (*Seen enough*), it slows time only for whoever is alone, and nobody can be hurt while they are made to stand still.

She was not invented for it. She is First Edge of the Whetted School, can be met there, remembers you if you go, and does nothing here that is not said of her or of her school elsewhere. She is lent nothing and lends nothing: that is Pip's business, near the end.

## The rules

1. **Story first.** Every line has to be true in the story and in the lore. Wick was nineteen houses and went hollow in a night, so whoever you practise on lived there. What you run along is what they ran along. Every page is by whoever [`js/scripts.js`](js/scripts.js) says wrote it.
2. **The world asks and the hands answer.** If a gap can be crossed without the thing being taught, the gap is wrong. `tools/lessons.mjs` crosses each with it and tries to without.
3. **One new thing at a time**, and each comes back later beside another.
4. **Failing costs nothing.** Fall, and you are back where the part began, unhurt. After three falls, or most of a minute, Pip offers to do it.
5. **One thing at the start.** Wick teaches that a circle drawn on the air goes off, and that the same circle can be got ready on cloth. That is all of it. Everything else is a favour in Aldermill, *What Wick Remembers*, and each part of it is asked about first.
6. **What you are taught with, you are given**, when the chapter is done, but for the star, the dragon, the tether and the cloak, which are bought, found or made. The same scripts are sold by inscribers and dropped by what you fight, for whoever would sooner not be taught.
7. **What is lent goes back**, and nothing done with it is written in the journey. The list of it stays (Paused, Pip's lessons), with how to come by each; and when you have grown enough to have one, Pip says so, once.
8. **What is asked for is what does it.** Told to shoot somebody with the string right back, they do not go down to steel, fire or a tapped arrow (`kill`); got to the far side some other way, you are put back (`must`). Pip says why. *Let Pip do this one* is always the way past.
9. **The course is there for whoever is being taught on it**, and for nobody else. From the road there is a light in the low field and a mark on the compass.

## The chapters

| | Where | Teaches | Given for it |
|---|---|---|---|
| Waking | Wick | looking, walking; then a little over half a minute of [Dame Ilse Harrow](js/show.js) doing nearly everything there is, and then one thing hardly anybody can | |
| First words | Wick | a circle on the air, ghosted a mark at a time; the same one prepared on a page | a fireball, and whichever weapon you choose |
| Borrowed pages | the low field, Aldermill | fire kept inside, water, light; and the wheel of a wand | a wand with Kindled Arms, Quench and Mending in it |
| Steel | the low field | running, sliding, dashing; a string of blows, a dodge, a parry, a spell on the blade | Ring of Fire, Lantern |
| A longer reach | the low field | the full draw, the quick shots, a spell on the arrow | a bow |
| What Wick remembers | over the field | climbing, the wall kick, a downhill slide, the wall ride, the tether, the dash in the air | Gust |
| Up | over the field | the held launch, the launch on a spell, gliding, wings | Tailwind |
| One thing and another | the low field | dust and fire, water and ice, water and lightning, that a wall you made is a wall | the four scripts |
| On loan | the low field | all of it at once, and a reason for it | a ring |
| Your own | the low field | a page nobody has drawn | |
| The last of Wick | the low field | nothing new. Three rounds, with something off the rack before each, on people who take a great deal of hitting and hit softly | Thunder Strike, and what you finished with |

The two courses and the last fight are timed, against a time to beat and your own best.

A new lesson is a step in a list in `js/lessons.js`. A new thing to lend wants a line in `LENT`, so that nobody is shown what they are never told how to find.
