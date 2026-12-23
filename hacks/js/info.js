/* ============================================================
   Hacks — the info sheet

   Lifted from Magic Sandbox (magic_sandbox/js/info.js), which lifted it from
   RouteCast (routecast/static/js/info.js): one sheet, one scrim, one
   registry, delegated clicks on anything carrying data-info="<key>". The
   house rule it exists for is the same — the interface says one line, and
   the explanation lives behind a small (i) beside the thing it explains.
   Changed: the topics, which are this game's.

   Bodies are trusted HTML written in this file; nothing from storage or the
   network ever reaches the sheet. The long teaching material — the lessons
   and the API reference — lives in hackdocs.js, in the hacks panel.
   ============================================================ */

const k = (s) => "<kbd>" + s + "</kbd>";

const TOPICS = {
  about: {
    title: "What this is",
    body:
      "<p>A movement shooter in the style of Source and Apex, with one difference: <b>cheating is the point</b>. " +
      "Press " + k("H") + " in a match and you can write hacks — ESP, bone drawing, aimbots, bunny hop and strafe " +
      "scripts, radars — in JavaScript, and watch them run.</p>" +
      "<p>It is a place to learn to program. Every lesson in the hacks panel is a real technique (vectors, " +
      "trigonometry, projectile motion, state machines) wearing a game's clothes.</p>" +
      "<p>Hacks can read everything, but can only ever change <i>you</i>. There is no way for a hack to touch " +
      "another player, anyone's health, or the score.</p>"
  },
  motion: {
    title: "Camera motion",
    body:
      "<p>How much your body moves your view: the bob of a run, leaning into a strafe, a slide's rumble, a glance down at a reload, the stagger when your shield breaks.</p>" +
      "<p>It never moves your aim. Whenever you can fire, the middle of the screen is where the shot goes, and aiming down sights quiets nearly all of it.</p>" +
      "<p>At 0 the view holds still. If moving pictures make you queasy, start there, and turn off <b>Widen the view at speed</b> too.</p>"
  },
  nogl: {
    title: "No 3D graphics",
    body:
      "<p>The game draws with WebGL, and your browser refused it several times in a row. Nothing in the game can switch it on, but one of these usually does:</p>" +
      "<p><b>Close the browser completely and open it again.</b> After its graphics crash a few times, Chrome keeps them off until it restarts.</p>" +
      "<p><b>Turn on graphics acceleration.</b> In Chrome: Settings, System, <b>Use graphics acceleration when available</b>, then relaunch.</p>" +
      "<p><b>Update your graphics driver</b>, or try another browser. In Chrome, the page <b>chrome://gpu</b> says whether WebGL is on, and why not.</p>"
  },
  startfail: {
    title: "The game did not start",
    body:
      "<p>Part of the game's code did not arrive, or stopped with the error shown. Check your connection and try again.</p>" +
      "<p>If it keeps happening, the browser's console (" + k("F12") + ") has the full error.</p>"
  },
  missing: {
    title: "Missing files",
    body:
      "<p>Some pictures or models did not download. <b>Try again</b> fetches them once more.</p>" +
      "<p><b>Play anyway</b> uses plain stand-ins: flat colours for textures, mannequins for bodies. The game itself plays the same.</p>"
  },
  howto: {
    title: "How to play",
    body:
      "<p><b>Keys</b> (all rebindable): " + k("W A S D") + " move · " + k("Space") + " or the wheel jump · " + k("Ctrl") + " crouch / slide · " +
      k("Shift") + " sprint · " + k("=") + " auto-run · " + k("Mouse 1") + " fire · " + k("Mouse 2") + " aim, or lunge with the blade · " + k("R") + " reload · " +
      k("V") + " quick melee · " + k("G") + " quick throw · " + k("Z") + " sniper zoom · " + k("1") + k("2") + k("3") + k("4") + " weapons and utility · " + k("B") + " buy · " + k("Tab") + " scores · " + k("H") + " hacks · " + k("Esc") + " menu.</p>" +
      "<p>Sprinting stands you up out of a crouch; aiming or firing ends a sprint.</p>" +
      "<p><b>Bunny hop.</b> Friction only happens on the ground. Press jump the moment you land — not before, not held — and you keep all your speed.</p>" +
      "<p><b>Air strafe.</b> In the air, hold " + k("A") + " or " + k("D") + " (not " + k("W") + ") and turn the mouse the same way, smoothly. " +
      "Each turn adds a little speed. Chain it with hops and you get faster every jump.</p>" +
      "<p><b>Surf.</b> The purple ridges are too steep to stand on. Land on a side, hold into it with " + k("A") + " or " + k("D") + ", and you glide along it with no friction.</p>" +
      "<p><b>Slide.</b> Crouch while sprinting. Downhill, a slide speeds up; jump out of it to keep the speed. On a ramp, crouching slides you down it from a standstill.</p>" +
      "<p><b>Wall climb.</b> Press jump into a wall, then keep pushing forward: you climb for as long as you hold " + k("W") + " (jump need not be held), and letting go lets go of the wall. Press jump while climbing to kick off backwards.</p>" +
      "<p><b>Mantle.</b> A ledge within reach of your hands is caught and climbed over by itself, Apex-style: jump at a crate holding " + k("W") + " and you are on it.</p>" +
      "<p><b>Wall ride.</b> Slide fast along a wall and you ride it, barely slowing; the view leans off the wall. In the air too: hold crouch along a wall and it holds you — the faster you go, the slower you fall. Jump to kick off it, keeping your speed along it. The teal slipways in each corner are made for it.</p>" +
      "<p><b>Banks.</b> Where each alley comes out, the floor curves up into the wall and round the corner, like a race track's turn. Come in fast and it carries you round; the faster, the higher you ride, up to the wall at its top.</p>" +
      "<p><b>Wall jump.</b> Beside a wall in the air, tap jump. You keep your speed along the wall. The red shafts are made for it.</p>" +
      "<p><b>Lunge.</b> With the blade out (" + k("3") + "), hold " + k("Mouse 2") + " on any surface — floor, wall, ceiling — and you stick to it and charge. Let go to launch where you look. " +
      "Facing straight away from the surface is the strongest launch.</p>" +
      "<p><b>Grapple.</b> Carried instead of a gun (Loadout), and drawn like one, by its slot's number. Hold " + k("Mouse 1") + ": the hook flies where you look and reels you in, and lets go by itself when you arrive. Steer with " + k("W A S D") + " to swing. " +
      "Hook a player and you are both pulled together — have your blade or shotgun ready. Let go to stop. The rope cannot pass through walls.</p>"
  },
  bots: {
    title: "Bots",
    body:
      "<p>Bots play by the same rules as people: they move with the same physics, have to see you before they shoot, " +
      "and turn no faster than their difficulty allows. Harder bots react sooner, aim closer, strafe more and bunny hop.</p>" +
      "<p>They find their way on a map of where a body can walk, jump, climb and fall, worked out from the level itself.</p>"
  },
  weapons: {
    title: "Weapons",
    body:
      "<p><b>Handguns.</b> Wasp P9 — quick and accurate. Brick .50 — six heavy rounds.</p>" +
      "<p><b>Full auto.</b> Hornet SMG — fast, close. Kestrel AR — the all-rounder.</p>" +
      "<p><b>Shotgun.</b> Mauler — ten pellets, deadly up close.</p>" +
      "<p><b>Snipers.</b> Talon .338 and Condor .50 — their rounds fly. The first stretch is instant; past it they take time to arrive and drop, so a far, moving target " +
      "has to be led. Aim down the scope, or they spray. " + k("Z") + " steps the scope to twice the zoom. Each shot is followed by the bolt being worked: the scope shakes and a ring by the crosshair fills until you can fire again.</p>" +
      "<p><b>Condor .50.</b> Heavy: slow to aim, slow to carry, a long bolt — and a hit anywhere kills.</p>" +
      "<p><b>Collateral.</b> Rounds go on through a body into the next, losing some damage each time: a sniper through three, a hand cannon through two, " +
      "most others through one, and a shotgun pellet barely. One round, two kills, is a collateral.</p>" +
      "<p><b>Blades</b> hit harder the faster you are going: twice as hard at 18 m/s. The multiplier shows by the crosshair.</p>" +
      "<p><b>Cannon.</b> A slow ball that falls as it flies and bursts where it lands. The blast hurts and throws everyone near it, you included (less), and the nearer the harder: fire it at your own feet and jump for a rocket jump.</p>" +
      "<p><b>Grappling gun.</b> Carried in place of a gun, primary or secondary.</p>" +
      "<p>Recoil lifts your view and does not come back on its own; pull down against it. Moving spreads your shots, jumping more.</p>" +
      "<p><b>Shields</b> sit on top of your health: 50 to start, and dealing damage evolves them a level at a time, 50 more each, to 200 — white, blue, purple, red. A shield takes damage first and charges back after a few quiet seconds, before your health does. Gas goes straight through it. A new life starts on the first level.</p>"
  },
  utility: {
    title: "Utilities",
    body:
      "<p>Slot 4 (" + k("4") + "), or thrown from anything with " + k("G") + ". They are on a cooldown, like an ability: two charges, and each one you throw comes back by itself ten to fifteen seconds later, for as long as you live. The chip by your ammo shows the charges and the seconds to the next.</p>" +
      "<p><b>Frag grenade.</b> Bounces, and bursts two seconds after it leaves your hand. Hurts and throws whoever is near — you too.</p>" +
      "<p><b>Flashbang.</b> Goes off a beat after landing. Looking at it, near, it burns the moment into your eyes: a dark, discoloured patch where it went off that heals slowly, the scene smeared as if several moments were on screen at once, and your ears ringing. With your back to it, only a little; behind a wall, nothing. It blinds bots too.</p>" +
      "<p><b>Tripmine.</b> Sticks where it lands and arms after a second; a red beam runs out from it, and an enemy who crosses it sets it off.</p>" +
      "<p><b>Gas mine.</b> Sticks and arms the same way; an enemy who comes near it gets a cloud that hurts for as long as they stay in it, straight through their shield.</p>" +
      "<p>Three mines of yours at most; a fourth takes the place of the oldest.</p>"
  },
  buy: {
    title: "Buying",
    body:
      "<p>In a match, " + k("B") + " opens the buy menu without stopping the game. " + k("1") + " primary, " + k("2") + " secondary, " + k("3") + " melee, " + k("4") + " utility, then a number for the thing itself. " +
      k("0") + " goes back; " + k("B") + " closes it. On a phone, tap the cart and then a row.</p>" +
      "<p>What you buy is your loadout from then on. In the first seconds of a life (any time, in practice) it is in your hands at once, full; after that it comes with your next life — the menu is not a way to refill a gun mid-fight.</p>"
  },
  gyro: {
    title: "Gyro aim",
    body:
      "<p>Turn the phone to turn your view, on top of the touch look, the way mobile shooters do it. It follows how fast the phone turns, so it never drifts, and putting the phone down never spins you round.</p>" +
      "<p><b>Always</b> or only <b>while aiming</b> down sights, so it fine tunes a shot and leaves the rest to your thumb. Set how fast it turns across and up and down separately, and flip either. <b>Steadiness</b> ignores a hand's tremor below it.</p>" +
      "<p>On iPhone the browser asks first, once. The motion is read on the phone and never leaves it.</p>"
  },
  lunge: {
    title: "The lunge",
    body:
      "<p>Both blades lunge. With the blade out, hold " + k("Mouse 2") + " (the Aim button on a phone): if you are touching anything — the floor, a wall, a ceiling — you stick to it and charge. Release to launch where you look.</p>" +
      "<p>The more squarely you face away from the surface, the harder the launch: looking straight up off the floor is full power; looking along it is weak. " +
      "In the air with nothing to push from, a lunge is a short dash.</p>" +
      "<p><b>Katana:</b> charges fast, lunges short, cuts a wide arc. <b>Lancer:</b> charges slowly, lunges far and hard, and only hits what is at its tip.</p>" +
      "<p>A lunge that meets someone hits them. A tap instead of a hold is a quick swing.</p>"
  },
  touch: {
    title: "Touch controls",
    body:
      "<p>The stick moves you. Push your thumb out past its ring to run; carry on up to the lock above it and let go there, " +
      "and you keep running with your thumb off the screen. Touch the stick to take over again.</p>" +
      "<p>With <b>Floating stick</b> on, a touch anywhere low on the left is the stick, centred where your thumb landed. " +
      "Drag anywhere else that is not a button to look.</p>" +
      "<p>The grapple is carried in place of a gun: its button draws it and puts it away (dimmed when you carry none), and while it is out Fire shoots the hook. " +
      "The grenade button throws your utility from anything; the cart opens the buy menu.</p>" +
      "<p><b>Hack buttons.</b> A running hack that waits for a key (its " + "<code>ui.key</code>" + ") gets a dashed button of its own, named after it, that presses that key while you hold it. They come and go with the hacks, and Move buttons places them like the rest.</p><p>" +
      "With the blade out, Aim is the lunge: hold to charge, let go to launch. The buttons change their pictures to say so.</p>" +
      "<p>Fire and Aim can be dragged while held, so you can aim as you shoot. Aim starts as a toggle; " +
      "every button that can hold or toggle has its own choice below.</p>" +
      "<p><b>Move buttons</b> lets you drag every button where your thumbs are, size it and fade it. " +
      "Sideways and upright each keep their own layout. Buttons can never be hidden, and never land on top of one another " +
      "or under the editor's own bar: a button dropped on another slides to the nearest free place.</p>"
  },
  landscape: {
    title: "Force landscape",
    body:
      "<p>Plays sideways however you hold the phone. On by default on phones; computers ignore it.</p>" +
      "<p>Where the browser allows it — Android, or the game installed to your home screen — the screen is locked sideways " +
      "(it may go fullscreen to do it). Where it does not, like Safari on iPhone, or while your phone's own rotation lock is on, " +
      "the game is drawn sideways instead: hold the phone with its top to your left.</p>" +
      "<p>The hacks panel always stays upright, so you can type with your keyboard the right way up.</p>"
  },
  modes: {
    title: "Hold, toggle or mixed",
    body:
      "<p><b>Hold</b> — on while you hold the button, off when you let go.</p>" +
      "<p><b>Toggle</b> — one press turns it on, the next turns it off.</p>" +
      "<p><b>Mixed</b> — a quick tap toggles it; press and hold, and it is on only for as long as you hold. " +
      "Tap Aim to stay aimed, or hold it for a quick look down the sights.</p>" +
      "<p><b>Always</b> (sprint only) — you sprint whenever you run forward.</p>" +
      "<p>Keys and touch buttons are set separately, so a phone can toggle what a keyboard holds. " +
      "A toggled sprint ends when you stop running, aim or fire, and everything is let go when you respawn. " +
      "With the blade out, Aim is the lunge and is always a hold.</p>"
  },
  multiplayer: {
    title: "Multiplayer",
    body:
      "<p>Browsers connect directly to each other. A public signalling service introduces them and then steps aside; " +
      "there is no game server.</p>" +
      "<p><b>What you share:</b> your name while you are in a room, and while a match is on, where you are, where you aim, " +
      "and what you shoot. Your hacks' code never leaves your browser — other people see what your hacks <i>do</i>, not what they are.</p>" +
      "<p>Leave is one tap from every multiplayer screen and from the pause menu.</p>"
  },
  servers: {
    title: "Servers",
    body:
      "<p>A server is a list of rooms. Whoever opens a server first keeps its list for everyone else, and when they leave the next browser takes over. " +
      "Nothing is stored anywhere once everyone has gone.</p><p>A private room is never listed; share its six-letter code.</p>"
  },
  rules: {
    title: "Hack rules",
    body:
      "<p>The room decides how much hacks may do:</p>" +
      "<p><b>Visual only</b> — read everything, draw on your own screen. ESP, bone drawing, radar, speedometers.</p>" +
      "<p><b>Assist</b> — and press your buttons and move your aim. Aimbots, triggerbots, bunny hop and strafe scripts, recoil control.</p>" +
      "<p><b>Full self</b> — and change your own body: velocity, gravity, speed, jump height, where you stand.</p>" +
      "<p>No setting lets a hack change another player, or anyone's health, ammo or score. A room's rules are applied by each player's own game.</p>"
  },
  announcer: {
    title: "The announcer",
    body:
      "<p>Kills that mean something get called out: first blood, double and triple kills, streaks, headshots, revenge, ending somebody's streak, long shots, " +
      "and the rare ones — a <b>collateral</b> and a <b>nut shot</b>. The words show under the crosshair either way; this slider is only the voice.</p>" +
      "<p>The voices are free recordings (credited in the game's files). The two lines no recording has are spoken by your device's own voice — " +
      "only one that runs on the device, so nothing is sent anywhere. Without one, those two are shown, not said.</p>"
  },
  update: {
    title: "Updates",
    body:
      "<p>Hacks installs its own copy so it opens instantly and plays offline. A new version never swaps itself in mid-match: " +
      "it waits, and the bar at the top offers it. Reloading keeps your hacks, binds and settings.</p>"
  },
  privacy: {
    title: "What is stored",
    body:
      "<p>Your settings, key binds, touch layouts, loadout, name and your hacks' code — in this browser only, under one key. " +
      "There are no accounts. Save a hack as a file to keep a copy anywhere else.</p>"
  }
};

let sheet = null, scrim = null, titleEl = null, bodyEl = null, lastFocus = null;
const el = (id) => document.getElementById(id);

function ensure() {
  if (sheet) return true;
  sheet = el("info-sheet"); scrim = el("info-scrim"); titleEl = el("info-title"); bodyEl = el("info-body");
  return !!(sheet && titleEl && bodyEl);
}

export function open(key) {
  if (!ensure()) return false;
  const topic = TOPICS[key];
  if (!topic) return false;
  try { lastFocus = document.activeElement; } catch (e) { lastFocus = null; }
  titleEl.textContent = topic.title;
  bodyEl.innerHTML = topic.body;
  sheet.hidden = false;
  if (scrim) scrim.hidden = false;
  const close = el("info-close");
  if (close && close.focus) { try { close.focus(); } catch (e) {} }
  return true;
}

export function close() {
  if (!ensure() || sheet.hidden) return false;
  sheet.hidden = true;
  if (scrim) scrim.hidden = true;
  if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
  lastFocus = null;
  return true;
}
export function isOpen() { return ensure() && !sheet.hidden; }

export function init() {
  if (!ensure()) return;
  const closeBtn = el("info-close");
  if (closeBtn) closeBtn.addEventListener("click", close);
  if (scrim) scrim.addEventListener("click", close);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && isOpen()) { e.stopImmediatePropagation(); close(); } }, true);
  document.addEventListener("click", (e) => {
    const btn = e.target && e.target.closest ? e.target.closest("[data-info]") : null;
    if (!btn) return;
    e.preventDefault();
    open(btn.getAttribute("data-info"));
  });
}

export const has = (key) => !!TOPICS[key];
export const keys = () => Object.keys(TOPICS);
