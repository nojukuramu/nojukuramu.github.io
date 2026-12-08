# Bulong

Voice whispers left in real places. You can only hear one standing where it
was left. The map shows that something is there, never what.

It is meant to feel like dusk in a barrio: a dimmed map under a sky that
follows your clock, fireflies gathering where a whisper waits, crickets and
wind if you want them, and Kislap, a small firefly who keeps you company and
says, one short line at a time, what is going on.

A static PWA: plain HTML, CSS and JavaScript, no build step, no SDK. Data
lives in the Firebase project's Firestore (`jeepneyroutesnoju`, the same one
PWG used), spoken to over REST.

## Before it works: four things to do in the Firebase console

Nothing below costs money on the free Spark plan. None of it has been done
for you; the app shows "Whispers are not switched on for this site yet"
until step 1 is.

1. **Turn on Anonymous sign-in.** Authentication → Sign-in method →
   Anonymous → Enable. This is the random, nameless id the daily limit and
   the erase button count against.

2. **Add Bulong's rules to your existing rules — do not replace them.**
   The project is shared with other apps. Open Firestore → Rules, and paste
   everything between `// ---- BULONG BEGIN` and `// ---- BULONG END` from
   [`firestore.rules`](firestore.rules) inside your existing
   `match /databases/{database}/documents { ... }` block, next to whatever
   is already there. Then Publish.

   **Check for a catch-all.** If your current rules contain something like
   `match /{document=**} { allow read, write: if true; }` (or the
   "test mode" rule with a date in it), Bulong's rules are meaningless: in
   Firestore, any rule that allows a request wins. That catch-all would let
   anyone list every clip, read every owner, and delete everything. It has to
   go, or be narrowed to the collections that actually need it, before Bulong
   is used by anyone.

   Never `firebase deploy` the file as-is: it would replace every other app's
   rules with Bulong's alone. `firebase.emulator.json` is named so that a
   bare `firebase deploy` will not find it.

3. **Restrict the API key to this site.** Google Cloud console → APIs &
   Services → Credentials → the "Browser key (auto created by Firebase)" →
   Application restrictions → Websites → add `https://nojukuramu.github.io/*`
   (and `http://localhost/*` if you test locally against the real project).
   The key is public by design — it has been in this repository's history
   since PWG — and this is what stops someone else's site from spending your
   quota with it.

4. **Optional: a TTL policy, so expired whispers delete themselves.**
   Firestore → TTL (Time-to-live) → create a policy on field `expiresAt` for
   each of `bulong_pins`, `bulong_audio` and `bulong_owners`. Without it,
   expired whispers are already unreadable (the rules refuse them) and the
   app clears away the ones it happens to see; TTL just makes the cleanup
   complete. If the console says TTL needs billing on your plan, skip it.
   (Votes in `bulong_votes` are a few bytes each and can stay.)

## How it is built, and why

| Choice | Why |
|--------|-----|
| Firestore over REST, no Firebase SDK | The SDK is ~500 KB for four calls: anonymous sign-in, one query, one read, one batched write. `static/js/fire.js` is about 250 lines. |
| Anonymous Auth | No names, no profiles, but the rules need *someone* to count a daily limit against and to check "is this yours" when erasing. |
| Pins and audio in separate collections | The map query moves a few hundred bytes per whisper. The 40–80 KB clip moves only when someone is standing there and presses play. Audio can never be listed, only fetched by id. |
| Owners in a third collection | A pin anyone can list must not say who left it, or two whispers could be tied to the same phone. `bulong_owners/{id}` is readable only by its owner. |
| Geohash-6 cells, one `in` query | "Near me" is `g6 in [my cell + 8 neighbours]`: one request, at least ~600 m in every direction, never a download of everything. |
| Opus at 16 kbit/s, base64 in a document | A clear voice at ~2 KB/s. 30 s is ~80 KB as text, well under Firestore's 1 MB document limit. Safari falls back to AAC. |
| Mist instead of markers | `BL.geo.hint`: a patch the whisper is always inside, never centred on it, tightening in steps as you approach and standing still within a step. |
| Coarse GPS until something is near | High accuracy only within 250 m of a whisper or while recording; the GPS stops when the app is hidden. |
| Leaflet + OpenStreetMap tiles | Already vendored for RouteCast; dimmed in CSS. No key. |
| Fireflies instead of pins (`static/js/fireflies.js`) | A canvas over the map: a small swarm inside each mist, more of them and warmer as you get closer, gathering and flashing together when you are in range and pulsing with the voice while it plays. Colour tells standing: gold for liked, pale for new, blue for doubted. 30 fps cap, stops when hidden, one still frame with reduced motion. |
| Kislap (`static/js/kislap.js`) | The status line, given a face. Inline SVG, moods in CSS (`excited`, `hush`, `sleepy`, `worried`), a typewriter that sizes its bubble up front so the text never jumps. The full line goes to a live region for screen readers. |
| The dusk scene (`static/art/dusk.svg`) | Drawn by `tools/draw-scene.js`, a seeded generator: sky, moon, hills, a nipa hut with a lit window, power lines with birds, palms, a child holding a jar of fireflies. Animates itself in CSS, holds still for reduced motion. Regenerate with `node tools/draw-scene.js`. |
| Sound (`static/js/sound.js`) | Playback through WebAudio so autoplay works after your first touch; short synthesized cues for near, found and left; optional night ambience (wind and crickets), all generated, no audio files. |

Reused from elsewhere in the repository: Leaflet (`routecast/vendor`), the
update flow (`routecast/static/js/update.js`), the info sheet
(`routecast/static/js/info.js`), `haversine`/`bearing`/`store`
(`routecast/static/js/util.js`), the service worker's shape
(`routecast/sw.js`), the validation harness's shape, and the film grain
(`static/home/css/home.css`, the site's home page).

## Votes, and what plays on its own

Once you have heard a whisper (not your own) you can keep it glowing or let
it fade: one vote per person per whisper, recorded in `bulong_votes` as
`{pin}_{uid}` so it cannot be cast twice, and counted on the pin as `up` and
`down`. Each whisper's standing, worked out the same way in
`BL.whispers.standing` and in the rules:

| Standing | When | Plays by itself? | Can you play it? |
|----------|------|------------------|------------------|
| warm | more ups than downs, never reported | yes, when you arrive (switchable in the menu) | yes |
| new | no votes, or even | no | yes |
| dim | more downs than ups | no | yes |
| quiet | reported at least once | no | yes |
| gone | 3 reports, or 5 more downs than ups, or 3 downs within an hour while downs lead | no | no, the rules refuse its clip |

So autoplay needs two things: other people have liked the whisper, and you
have not heard it yet. It never plays your own. A burst of downs is tracked
with `burst`/`burstAt` on the pin: the first down after an hour starts a new
window, and the rules check the arithmetic either way, so a client cannot
forge a count or reset someone else's window.

A whisper voted away is cleared by whoever sees it next (the rules allow
deleting a sunk pin and its clip). A reported one is silenced but kept, so
you can look at it before deleting it.

## What the rules guarantee, and what they cannot

They guarantee that every whisper arrives whole (pin, clip, owner and a quota
tick in one atomic batch), is at most 30 s and 240 KB, carries no user id,
lasts at most 7 days, is counted against 8 a day at least a minute apart,
can be erased only by whoever left it, and goes silent after 3 reports from
3 different people. Votes are one per person, never on your own whisper,
and must match the counters they change; a whisper voted away can no longer
be fetched. `node tools/rules-test.js` attacks each of these.

They cannot check where the listener is standing. A request carries no
location, and a phone's location is whatever the phone says it is — this is
true of any web app, with or without a server. The lock is how Bulong is
meant to be used, kept by the app, not a vault; someone with developer tools
can fetch a clip by id. The app's info sheet says so too.

Also worth knowing: a determined spammer can clear site data to get a fresh
anonymous id, and with it a fresh daily limit. Firebase App Check
(reCAPTCHA) is the next step if that ever happens; it was left out because
it needs another key and another console.

## Reports

Reports land in `bulong_reports` (`{pin, uid, reason, at}`); nobody reads them
from the app. Look at them in the Firestore console. A whisper with 3 reports
is already silent; delete its `bulong_pins`, `bulong_audio` and
`bulong_owners` documents to remove it entirely.

## Checks

```
node tools/validate.js            # static + behaviour, no dependencies

# the rules and the whole app, against the local emulators:
npx firebase-tools emulators:start --only auth,firestore \
    --config firebase.emulator.json --project demo-bulong
node tools/rules-test.js          # 71 attacks and their controls
node tools/e2e.js [shots-dir]     # six phones: leave, hear, vote, autoplay, report
TILES=live node tools/e2e.js      # the same, over real map tiles
```

The emulator needs Java. On `localhost` the app talks to the emulators only
when `window.BL_EMULATOR` is set (the e2e does this); everywhere else it is
ignored.

## Publishing an update

Bump `BL_VERSION` in `static/js/config.js` and the cache name in `sw.js`
together; `validate.js` refuses to pass if they differ.
