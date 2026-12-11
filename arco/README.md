# ARCO

A guitar for a phone held sideways. Live at `/arco/`.

No samples anywhere. The six strings are digital waveguides running in an
AudioWorklet, so they really vibrate, and hammer-ons, slides, bends and palm
mutes come out of the physics instead of being faked. Seven tones and seven
pedals sit on top of them, and a chord pad learns how your hand makes chords.

## The neck

The default layout is a guitar neck across the screen. The frets are on the
left, and the strings carry on into a body on the right. A guitarist already
knows the whole vocabulary, so nothing here needs a manual, and nothing is
off-limits: every fret of every string plays, in the key or not.

```
 ┌──┬─────┬─────┬─────┬─────┬─────┬──────────────┬─────┐
 │ e│     │     │     │     │     │              │ ////│
 │ B│     │     │     │     │     │    body      │ ////│
 │ G│     │  ●  │     │  ●  │     │  pick, strum │ mute│
 │ D│     │     │     │     │     │              │ ////│
 │ A│     │     │     │     │     │              │ ////│
 │ E│     │     │     │     │     │              │ ////│
 └──┴─────┴─────┴─────┴─────┴─────┴──────────────┴─────┘
  0    1     2     3     4     5
 [■■■■■■■|·····|·····|·····|·····]   the whole neck in miniature: drag the box
```

### Fretting hand

- **The highest fret held on a string is the note**, as on a real neck. That
  one rule gives you everything else:
- **Hammer-on**: hold a fret and tap a higher one on the same string.
- **Pull-off**: lift the higher one again.
- **Slide**: move along the string. The pitch steps through the frets like a
  real slide does.
- **Bend**: push across the string. The note only goes up, whichever way you
  push, and one string's width is a whole step. Rocking it is vibrato. Setup
  has a **bend limit**: half a tone up to three tones, or off, so a finger
  drifting across its string never pulls a chord sharp.
- **Lift** to stop the string. **Flick off**, still moving as you leave, and
  it becomes a pull-off to the open string instead.
- The **open strings** sit in a column behind the nut. The column stays there
  wherever the window is on the neck, since open strings turn up in half of
  all riffs.

### Moving along the neck, and fewer strings

The strip under the neck is the **whole neck in miniature**, open strings to
the 22nd fret, with a box over the frets on screen. Drag the box, or touch
anywhere on the strip and it jumps there. The fret numbers sit under the last
string.

Setup can **hide strings**. The ones left share the height, so each lane is
wider and has fewer neighbours to catch by mistake. Nothing plays a hidden
string, and a whole-step bend takes the same push however many show.
Lanes are separated by faint bands, and a bend only starts past a dead zone
that grows with the lane, so a thumb pressing harder does not go sour.

### Tap

With **tap** on (the default), a fret sounds the moment it is pressed, the
way two-handed tapping does. A riff then needs only one hand. That matters,
because the hard part of playing a phone is not the notes. It is timing two
thumbs against each other on glass that gives no feedback. With tap off, the
neck only stops the strings and the body makes the sound, as on a guitar.

### The body

- **Tap** a string to pick it, **sweep** across the strings to strum, and a
  quick **back-and-forth** on one string is tremolo picking.
- **Where** you pick sets the tone: round near the neck, bright and twangy
  near the bridge.
- The hatched strip at the bridge is a **palm mute**. The attack stays and the
  ring goes, so it is where chugs live.
- A strum skips the strings below your lowest fretted note, the way a chord is
  voiced from its root. Picking one of those strings on purpose still plays
  it, which is how pedal-tone riffs work.

### The strum pad

Setup can swap the body for a narrow **strum pad**, which gives the neck the
room. There is nothing on it to aim at: it reads the stroke. Toward the high
strings is a downstroke and toward the low ones an upstroke, in either string
view. Speed is strength: a quick stroke is loud and tight, a slow one soft and
spread out, and a light upstroke only catches the top four strings, as a real
one does. A tap that does not travel is a chuck. The bridge strip still
palm-mutes. A strum's strings are spaced in the worklet, to the sample, not by
timers on the page.

## Tones and pedals

A **tone** is the whole instrument and is fixed: how the string is struck, how
long it rings, and what it goes through. Clean, Crunch, Slasher and Metal go
through an amp and cabinet that break up harder the harder you play; Acoustic,
Piano and Bow go through a body. Piano is a felt hammer on two slightly
detuned strings. Bow bows the strings on the body, and the note lasts only
while you keep moving.

A tone could not have been a pedal preset: a piano is a hammer on two strings,
not an effect on a guitar. Being fixed, it costs only what it uses, so a tone
with no pedals is the plainest and quickest sound there is.

What makes them sound like the thing and not like a synthesiser:

- **Two planes of vibration.** A real string swings in two directions at
  slightly different rates, and a piano note is two strings. Each voice has
  a second loop a cent or so apart, so a note dies in two stages, a quick
  bloom and then a long tail, and shimmers slowly as it rings.
- **Bodies with resonances.** Acoustic, Piano and Bow ring through a handful
  of tuned body modes (the air cavity, the top plate), not just an EQ curve.
  The electric tones hear the string through a pickup near the bridge, which
  is what gives them their bite.
- **In tune everywhere.** The strings' delay lines are read with cubic
  interpolation, so every tone measures within a cent of true from the open
  strings to the 15th fret; `tools/validate.js` holds them to 5 cents.
- **The hands are heard.** The pick ticks as it leaves the string, brighter
  near the bridge; a hammer-on knocks; a finger sliding along a wound string
  squeaks, more for a faster slide, and stops when the finger does. Picking a
  ringing string again stops what it had first, so a fast pattern never
  climbs in volume, and no two strings of a strum are struck quite alike.

**Pedals** go on top, in signal order: wah (follows how hard you play), drive,
destroy (fuzz, then fewer samples, then fewer bits), chorus, trance (a
sixteenth-note gate that starts on your first note), delay and reverb. Each
tone keeps its own board and starts from one that suits it. **None** turns
every pedal off; a pedal that is off is skipped outright and costs nothing.
Switching fades over 20 ms, so nothing clicks. Tones are matched in loudness,
and `tools/validate.js` holds them to it.

## The chord pad

**Chords** turns the neck into a pseudo-fretboard. Touching it plays nothing:
it only watches the shape the hand makes, decides which chord of the active
**set** that is, and the body (always the strum pad here) strums it on every
string the chord does not mark **x**. Single strings cannot be picked; that is
the point, since a stray finger then never sounds.

- **Chords** are a fret per string or an x. 39 standard shapes are built in,
  and you can make your own on a small chord chart, named automatically from
  their notes. **Sets** keep a song's chords together.
- **Recording** teaches it your hand. Pick a chord, press it on the pad, lift,
  and again, as many times as you like. Each press is kept with how the
  fingers landed over time, so a chord can be recognised while it is still
  being placed, the way you place it. There is no limit on presses. Old ones
  stay stored, and the newest 360 moments of each chord are what a live hand
  is compared with.
- **Recognition** is nearest-neighbour in neck terms (frets and strings, so a
  recording survives a change of screen, view or hand). Each chord is as far
  from the hand as the mean of its three nearest recorded moments; a chord
  nobody has recorded is compared with its chart. A shape far from every
  chord, or a single finger that is not a one-finger chord, changes nothing,
  so a slip is never a wrong chord. In a simulation of hands landing a third
  of a fret or string off at random, it gets the next chord right 96-99% of
  the time, on charts alone or on recordings.
- **Look-alikes** (D and Dsus4, C and Cadd9: a single finger a fret apart)
  are settled by the finger they differ by. When the two closest chords are
  close to each other, each point where their shapes differ is checked on
  its own (is there a finger here, or not?) and that decides between them,
  instead of a distance that the three fingers they share would swamp. The
  chord list marks such pairs, since recording a few presses of each makes
  the difference clearer still.
- **Changing chord** under ringing strings moves them to the new notes, a
  hammer-on rather than a new pick, so a strum of one chord carries on into
  the next without another stroke. The strings follow once the hand has
  stopped changing for 60 ms: fingers land one at a time, and two fingers of
  a C are an Em for the moment between them, which would otherwise be heard
  as a warble. A stroke never waits: it asks the hand what it is making as it
  lands, so a chord changed just before the strum is the chord the strum
  plays. Strings the new chord marks x are stopped.
- **Lifting the hand** is the fretting hand leaving the strings: what was
  ringing starts to fade at once and stops 130 ms later, unless the next
  chord lands first, in which case the strings carry on into it. A strum
  with no chord held is a muted scratch. Setup can **keep the chord**
  instead, the way the pad used to work.
- **Sharing**: Export writes the chords you made, your sets and every
  recorded press to one JSON file (through the share sheet on a phone).
  Import adds a file to what is there and never takes anything away: a chord
  already there is kept, a set of the same name is merged, and a press is
  never added twice. Everything in a file is checked before it is kept.

Everything stays in `localStorage` on the phone: `arco.chords.v1` for the
chords and sets, `arco.chordSamples.v1` for the presses.

## Latency

Everything that makes sound runs on the audio thread: the strings, the tone,
the pedals and a limiter that never looks ahead (the native compressor that
used to sit before the speaker held every note back 6 ms). Every command a
gesture produces goes to the worklet as one message at the end of the task
that made it, and a bend or a slide is sent from the pointer event itself,
not the next frame. The context asks for the smallest buffer the platform
offers, at the hardware's own rate.

**Low latency** in Setup goes further: pedals bypassed, the screen drawn
without glow or animation, and a desynchronized canvas that reaches the
display without waiting for the page. Setup shows what the browser reports
between ARCO and the speaker; Bluetooth headphones add a fifth of a second,
more than everything else together.

WebGPU is not used, deliberately. Sound has to be made on the audio thread,
which the GPU cannot reach without a round trip that costs more than it
saves, and Canvas 2D is already GPU-rasterised.

**Hide the controls** (the crossed eye) gives the strings the toolbar's room.
The eye in the bottom corner on the body side, or `Esc`, brings them back.

### Shapes: what one finger holds

| shape | holds |
| --- | --- |
| **note** | one string, one fret |
| **power** | root, fifth and octave on the next two strings |
| **oct** | root and its octave two strings up, the string between muted |
| **chord** | the chord the key builds on that root, so it is minor on ii and major on V |

Shapes are worked out from the tuning rather than memorised, so they are
correct in drop and open tunings too. In Drop D, a power chord on the low
string sits on a single fret across three strings, which is the one-finger
shape that tuning exists for. The strings a
shape keeps quiet get an **x** at the nut, like on a chord chart, and nothing
sounds them. Sliding a held shape moves the whole chord.

The power chord includes the octave on purpose. A phone speaker cannot
reproduce a low E at all, and the octave is what lets it still say where the
root is.

### The rest

- **Key and mode** mark their scale on the neck, numbered from the root (in
  teal). They mark but never restrict, and they are what the chord shape
  builds from.
- **Setup** is in tabs (Play, Chord pad, Sound, Screen, Learn, About). It has
  the tuning (standard, drop D, half and whole step down, drop C, open G,
  open D, DADGAD), how many frets show at once, tab view (low E at the
  bottom, the default) or player view, and a **left-handed** mirror.
- **The toolbar** holds what changes mid-song: key, frets or chord pad,
  shape, tap, and the tone. Toggles are a label with an LED, choices are
  segments, and anything that opens a panel has a caret. On a narrow phone
  the labels go before the controls do.
- **Tilt**, when switched on, moves the tone between warm and bright, and
  tipping the phone forward and back bends every string together like a
  whammy bar.

## The arcs

ARCO's original layout is still one tap away in Setup. The left thumb sweeps a
fan of scale degrees: angle picks the degree, reaching further out jumps an
octave, and a small wiggle bends. The right thumb picks or bows four strings
that always voice the chord of that degree. The fan is laid out in degrees,
not note names, so a melody is the same thumb motion in every key. **7th**,
**latch** and **diatonic** belong to this layout.

## Learning

**learn** lines up a melody's notes at the top. On the neck the next note
pulses wherever it can be played in the current window, and any octave counts.
Finish, press **new key**, and find it again.

## Desktop

`A W S E D F T G Y H U J` play the key's degrees (on the neck, at the nearest
place in the window), `Z`/`X` change octave, `space` strums, `1`–`6` pick a
string by guitar numbering (1 is the high e), and the arrows move up and down
the neck. On the chord pad, `A`–`L` choose the set's chords. `Esc` backs out of
whatever is open, then brings hidden controls back. The mouse plays the neck
too.

## Fullscreen, installing, updates

- **Double-tap the portrait screen** to go fullscreen and rotate in one
  gesture. This is bound to the portrait overlay only, never to the playing
  surface, because a fast repeated tap there is tremolo picking.
- **The fullscreen button** works at any time.
- **Lock rotation** (Setup, Screen) keeps ARCO on the side of landscape it is
  on, so tipping the phone past upright mid-song does not turn the whole
  instrument over. Where the browser offers an orientation lock (fullscreen
  or installed, on most Android phones) it holds the screen itself. Where it
  does not, the page holds it: when the screen turns over, ARCO turns itself
  half a turn back, with the touch coordinates, the safe-area insets and the
  tilt turned to match.
- **Install it** to launch fullscreen in landscape with no browser chrome. It
  plays with no network, since the strings are synthesised on the device.
  iPhone Safari has neither the Fullscreen API nor orientation lock, so there
  installing is the only real route to fullscreen, and the UI says so.
- **Updates** never swap themselves in mid-song. A new build installs and
  waits. A one-line bar offers it, and Setup shows the version with a manual
  check. This is the same `"skip-waiting"` handover as every other app here.
  `window.ARCO_VERSION` in `index.html` and `VERSION` in `sw.js` are one
  number, and bumping both is what publishes an update.

## Files

| file | what it does |
| --- | --- |
| `js/theory.js` | degrees, modes, voicings, chord and roman-numeral naming, all relative to the tonic |
| `js/dsp-worklet.js` | the whole signal chain on the audio thread: six waveguide strings (pluck, hammer, palm mute, bow), the tone's body or amp and cab, the pedals, a zero-lookahead limiter |
| `js/engine.js` | the tones and pedals, and the one ordered message channel to the worklet |
| `js/input.js` | pointers (raw updates where the browser has them), sensors and keyboard; the arc layout's geometry |
| `js/neck.js` | the neck: tunings, frets, shapes, hammer-ons, pull-offs, bends and their limit, hidden strings, picking, the strum pad, the chord pad, the position map |
| `js/chords.js` | chords, sets, recorded presses, and the recogniser; no DOM, so the harness runs it |
| `js/sound.js` | the tone and pedal drawer, and each tone's remembered board |
| `js/chordui.js` | the chords drawer: sets, chord diagrams, the chart editor, the recording strip, export and import |
| `js/render.js` | canvas and sizing, the low-latency canvas, skipping frames when nothing moves; draws the arcs |
| `js/fretboard.js` | draws the neck: cached board and scale layers, live strings, fingers, the chord pad, the map |
| `js/info.js` | the info sheet behind every (i), lifted from RouteCast |
| `js/update.js` | notices and offers a new version, lifted from RouteCast |
| `js/shell.js` | fullscreen, orientation and rotation lock (the browser's, or the page turning itself back), install prompt, service worker |
| `js/app.js` | toolbar, Setup, remembered settings, trainer, frame loop |
| `sw.js` | caches the whole shell so it plays offline |
| `tools/validate.js` | `node tools/validate.js`: static checks; the neck, strum pad and chord pad against a fake engine (chord changes, lifting, look-alikes, sharing); and the real engine and worklet rendering real samples (intonation, levels, pedals, bypass, timing, re-picking, squeak, idle) |

Needs AudioWorklet. Tilt needs HTTPS, and iOS asks permission the first time.
Installing and the service worker need HTTPS too, so both are inert on
`file://` and active on the deployed site.
