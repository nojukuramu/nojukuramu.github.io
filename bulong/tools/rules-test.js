#!/usr/bin/env node
/* ============================================================
   Bulong — the security rules, attacked

   `node tools/rules-test.js` with the Firebase emulators running:

     npx firebase-tools emulators:start --only auth,firestore \
         --config firebase.emulator.json --project demo-bulong

   The happy paths go through the app's own whispers.js; the attacks are
   hand-made commits that a modified client could send, because the rules
   are the only thing a modified client cannot modify. "Bearer owner" is the
   emulator's admin bypass, used only to set up a state (an old quota, an
   expired whisper) that would otherwise take a day to reach.
   ============================================================ */
"use strict";

var sandbox = require("./sandbox");

var EMU = { auth: "http://127.0.0.1:9099", firestore: "http://127.0.0.1:8080", projectId: "demo-bulong" };
var DOCS = EMU.firestore + "/v1/projects/" + EMU.projectId + "/databases/(default)/documents";

var failures = 0, checks = 0;
function ok(name) { checks++; console.log("  \u2713 " + name); }
function bad(name, why) { checks++; failures++; console.log("  \u2717 " + name + (why ? " \u2014 " + why : "")); }

function check(n, c, d) { c ? ok(n) : bad(n, d); }
async function expectOk(name, p) {
  try { await p; ok(name); } catch (e) { bad(name, "denied: " + (e.status || e.message)); }
}
async function expectDenied(name, p) {
  try { await p; bad(name, "was allowed"); }
  catch (e) { (e.status === "PERMISSION_DENIED" || e.status === "QUOTA") ? ok(name) : bad(name, "failed otherwise: " + (e.status || e.message)); }
}

async function admin(method, path, body) {
  var res = await fetch(DOCS + path, {
    method: method, headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined
  });
  if (!res.ok) throw new Error("admin " + method + " " + path + ": " + res.status + " " + await res.text());
  return res.json();
}

function clip(bytes) {
  return { blob: new Blob([new Uint8Array(bytes || 4000).fill(7)], { type: "audio/webm;codecs=opus" }),
           mime: "audio/webm;codecs=opus", seconds: 5 };
}

var HERE = { lat: 14.5547, lon: 121.0244, acc: 12 };

async function main() {
  await fetch(DOCS.replace("/v1/", "/emulator/v1/"), { method: "DELETE" }).catch(function () {});

  var A = sandbox.phone({ emulator: EMU }), B = sandbox.phone({ emulator: EMU }),
      C = sandbox.phone({ emulator: EMU }), D = sandbox.phone({ emulator: EMU });
  var uidA = await A.BL.fire.signIn(), uidB = await B.BL.fire.signIn();
  await C.BL.fire.signIn(); await D.BL.fire.signIn();
  var W = A.BL.fire.W;
  var exp = function (h) { return new Date(Date.now() + h * 3600e3); };

  console.log("\nLeaving and finding");
  var pin = await A.BL.whispers.leave(clip(), HERE);
  ok("a whisper is left in one commit");
  var seen = await B.BL.whispers.nearby(HERE.lat + 0.003, HERE.lon);
  seen.some(function (p) { return p.id === pin.id; }) ? ok("another phone ~330 m away finds its pin") : bad("another phone finds its pin");
  var raw = await B.BL.fire.get("bulong_pins", pin.id);
  !("uid" in raw) && Object.keys(raw).sort().join() === "burst,burstAt,createdAt,down,dur,expiresAt,g6,id,lat,lng,reports,up"
    ? ok("a pin says nothing about who left it") : bad("pin fields", Object.keys(raw).join());
  var heard = await B.BL.whispers.listen(pin.id);
  heard.blob.size === 4000 ? ok("its audio comes back whole") : bad("audio size", heard.blob.size);

  console.log("\nWhat stays private");
  await expectDenied("audio cannot be listed", B.BL.fire.whereIn("bulong_audio", "mime", ["audio/webm;codecs=opus"], 10));
  await expectDenied("someone else's owner record cannot be read", B.BL.fire.get("bulong_owners", pin.id));
  await expectOk("your own owner record can", A.BL.fire.get("bulong_owners", pin.id));
  await expectDenied("someone else's quota cannot be read", B.BL.fire.get("bulong_quota", uidA));
  await expectDenied("pins cannot be listed 500 at a time", B.BL.fire.whereIn("bulong_pins", "g6", [raw.g6], 500));
  await expectDenied("reports cannot be read", B.BL.fire.get("bulong_reports", pin.id + "_" + uidB));

  console.log("\nForged whispers");
  var id = "forged000000000001";
  var good = function (over) {
    var f = { g6: raw.g6, lat: HERE.lat, lng: HERE.lon, expiresAt: exp(168), dur: 5, reports: 0, up: 0, down: 0, burst: 0 };
    Object.keys(over || {}).forEach(function (k) { if (over[k] === undefined) delete f[k]; else f[k] = over[k]; });
    return f;
  };
  var whole = function (pinFields, audio, quotaWrite, ownerUid) {
    var e = pinFields.expiresAt;
    return [
      W.create("bulong_pins", id, pinFields, ["createdAt", "burstAt"]),
      W.create("bulong_audio", id, audio || { mime: "audio/webm", data: "AAAA", expiresAt: e }),
      W.create("bulong_owners", id, { uid: ownerUid || uidB, expiresAt: e }),
      quotaWrite || W.create("bulong_quota", uidB, { n: 1 }, ["since", "last"])
    ];
  };
  await expectDenied("a pin without its audio", B.BL.fire.commit([W.create("bulong_pins", id, good(), ["createdAt"])]));
  await expectDenied("a pin without a quota tick", B.BL.fire.commit(whole(good()).slice(0, 3)));
  await expectDenied("a pin carrying a user id", B.BL.fire.commit(whole(good({ uid: uidB }))));
  await expectDenied("a pin that lasts a month", B.BL.fire.commit(whole(good({ expiresAt: exp(24 * 30) }))));
  await expectDenied("a pin longer than 30 s", B.BL.fire.commit(whole(good({ dur: 31 }))));
  await expectDenied("a pin with reports already hidden away", B.BL.fire.commit(whole(good({ reports: -5 }))));
  await expectDenied("a pin born with up votes", B.BL.fire.commit(whole(good({ up: 9 }))));
  await expectDenied("audio over the size limit", B.BL.fire.commit(whole(good(), { mime: "audio/webm", data: "A".repeat(240001), expiresAt: good().expiresAt })));
  await expectDenied("audio that is not audio", B.BL.fire.commit(whole(good(), { mime: "text/html", data: "AAAA", expiresAt: good().expiresAt })));
  await expectDenied("a whisper owned by someone else's id", B.BL.fire.commit(whole(good(), null, null, uidA)));
  await expectDenied("a quota that starts at zero", B.BL.fire.commit(whole(good(), null, W.create("bulong_quota", uidB, { n: 0 }, ["since", "last"]))));
  await expectDenied("audio swapped into an existing whisper", B.BL.fire.commit([W.remove("bulong_audio", pin.id),
    W.create("bulong_audio", pin.id, { mime: "audio/webm", data: "AAAA", expiresAt: new Date(raw.expiresAt) })]));
  // The control: every forgery above is this batch with one thing wrong. If
  // this were refused too, they would all be passing for the wrong reason.
  await expectOk("the same batch, unforged, is accepted", B.BL.fire.commit(whole(good())));
  await expectDenied("a pin moved after it was left", B.BL.fire.commit([W.patch("bulong_pins", pin.id, { lat: 0 })]));

  console.log("\nLimits");
  await expectDenied("a second whisper inside the minute (rules)", A.BL.fire.commit([
    A.BL.fire.W.create("bulong_pins", "gap00000000000000001", good(), ["createdAt", "burstAt"]),
    A.BL.fire.W.create("bulong_audio", "gap00000000000000001", { mime: "audio/webm", data: "AAAA", expiresAt: good().expiresAt }),
    A.BL.fire.W.create("bulong_owners", "gap00000000000000001", { uid: uidA, expiresAt: good().expiresAt }),
    A.BL.fire.W.patch("bulong_quota", uidA, { n: 2 }, ["last"])
  ]));
  await expectDenied("a second whisper inside the minute (app)", A.BL.whispers.leave(clip(), HERE));
  var ago = function (min) { return { timestampValue: new Date(Date.now() - min * 60e3).toISOString() }; };
  var setQuota = function (n, sinceMin, lastMin) {
    return admin("PATCH", "/bulong_quota/" + uidA, { fields: { n: { integerValue: String(n) }, since: ago(sinceMin), last: ago(lastMin) } });
  };
  await setQuota(8, 60, 2);
  await expectDenied("a ninth whisper in a day", A.BL.whispers.leave(clip(), HERE));
  await expectDenied("a ninth whisper, the app's check skipped", A.BL.fire.commit([
    W.create("bulong_pins", "nine0000000000000001", good(), ["createdAt", "burstAt"]),
    W.create("bulong_audio", "nine0000000000000001", { mime: "audio/webm", data: "AAAA", expiresAt: good().expiresAt }),
    W.create("bulong_owners", "nine0000000000000001", { uid: uidA, expiresAt: good().expiresAt }),
    W.patch("bulong_quota", uidA, { n: 9 }, ["last"])
  ]));
  await expectDenied("resetting the day early", A.BL.fire.commit([
    W.create("bulong_pins", "nine0000000000000002", good(), ["createdAt", "burstAt"]),
    W.create("bulong_audio", "nine0000000000000002", { mime: "audio/webm", data: "AAAA", expiresAt: good().expiresAt }),
    W.create("bulong_owners", "nine0000000000000002", { uid: uidA, expiresAt: good().expiresAt }),
    W.patch("bulong_quota", uidA, { n: 1 }, ["since", "last"])
  ]));
  await expectDenied("deleting your quota", A.BL.fire.commit([W.remove("bulong_quota", uidA)]));
  await setQuota(7, 60, 2);
  await expectOk("the eighth whisper in a day", A.BL.whispers.leave(clip(), HERE));
  await setQuota(8, 25 * 60, 2);
  await expectOk("a new day starts the count again", A.BL.whispers.leave(clip(), HERE));

  console.log("\nReports");
  await expectDenied("a report count bumped with no report", B.BL.fire.commit([W.increment("bulong_pins", pin.id, "reports")]));
  await expectDenied("a report filed in someone else's name", B.BL.fire.commit([
    W.create("bulong_reports", pin.id + "_" + uidA, { pin: pin.id, uid: uidA, reason: "spam" }, ["at"]),
    W.increment("bulong_pins", pin.id, "reports")]));
  await expectOk("a first report", B.BL.whispers.report(pin.id, "spam"));
  await expectDenied("the same person reporting twice", B.BL.whispers.report(pin.id, "harm"));
  await expectOk("a second report", C.BL.whispers.report(pin.id, "harm"));
  var cold = sandbox.phone({ emulator: EMU });
  await expectOk("two reports: still audible", cold.BL.whispers.listen(pin.id));
  await expectOk("a third report", D.BL.whispers.report(pin.id, "private"));
  var colder = sandbox.phone({ emulator: EMU });
  await expectDenied("three reports: the audio is withheld", colder.BL.whispers.listen(pin.id));
  var after = await colder.BL.whispers.nearby(HERE.lat, HERE.lon);
  !after.some(function (p) { return p.id === pin.id; }) ? ok("...and the pin is off the map") : bad("hidden pin still listed");

  console.log("\nVotes");
  var voters = [];
  for (var vi = 0; vi < 8; vi++) { var ph = sandbox.phone({ emulator: EMU }); await ph.BL.fire.signIn(); voters.push(ph); }
  var E = sandbox.phone({ emulator: EMU });
  await E.BL.fire.signIn();
  var vp = await E.BL.whispers.leave(clip(), HERE);
  var pinOf = async function (who, pid) { return (await who.BL.whispers.nearby(HERE.lat, HERE.lon)).filter(function (p) { return p.id === pid; })[0]; };
  var st = function (p) { return E.BL.whispers.standing(p); };
  var p0 = await pinOf(voters[0], vp.id);
  check("a new whisper stands as new", st(p0) === "new");
  await expectDenied("voting on your own whisper", E.BL.whispers.vote(Object.assign({}, p0), 1));
  await expectDenied("an up count bumped with no vote", voters[0].BL.fire.commit([W.increment("bulong_pins", vp.id, "up")]));
  var uidV0 = voters[0].BL.fire.uid();
  await expectDenied("a down vote counted as an up", voters[0].BL.fire.commit([
    W.create("bulong_votes", vp.id + "_" + uidV0, { pin: vp.id, uid: uidV0, v: -1 }, ["at"]),
    W.increment("bulong_pins", vp.id, "up")]));
  await expectDenied("a vote worth five", voters[0].BL.fire.commit([
    W.create("bulong_votes", vp.id + "_" + uidV0, { pin: vp.id, uid: uidV0, v: 5 }, ["at"]),
    W.increment("bulong_pins", vp.id, "up")]));
  await expectOk("an up vote", voters[0].BL.whispers.vote(Object.assign({}, p0), 1));
  await expectDenied("the same person voting again", voters[0].BL.whispers.vote(Object.assign({}, p0), -1));
  var p1 = await pinOf(voters[1], vp.id);
  check("one up: it is warm, and will play by itself", st(p1) === "warm" && p1.up === 1);
  await expectOk("a down vote", voters[1].BL.whispers.vote(p1, -1));
  await expectOk("a second down vote", voters[2].BL.whispers.vote(await pinOf(voters[2], vp.id), -1));
  var p3 = await pinOf(voters[3], vp.id);
  check("more downs than ups: dim, plays only by hand", st(p3) === "dim" && p3.down === 2 && p3.burst === 2);
  await expectOk("...but still plays by hand", voters[3].BL.whispers.listen(vp.id));
  await expectDenied("a down that skips the burst count", voters[3].BL.fire.commit([
    W.create("bulong_votes", vp.id + "_" + voters[3].BL.fire.uid(), { pin: vp.id, uid: voters[3].BL.fire.uid(), v: -1 }, ["at"]),
    W.patch("bulong_pins", vp.id, {}, null, ["down"])]));
  await expectDenied("a down that restarts the burst inside the hour", voters[3].BL.fire.commit([
    W.create("bulong_votes", vp.id + "_" + voters[3].BL.fire.uid(), { pin: vp.id, uid: voters[3].BL.fire.uid(), v: -1 }, ["at"]),
    W.patch("bulong_pins", vp.id, { burst: 1 }, ["burstAt"], ["down"])]));
  await expectOk("a third down inside the hour", voters[3].BL.whispers.vote(p3, -1));
  var cold3 = sandbox.phone({ emulator: EMU });
  await expectDenied("three quick downs: removed, unplayable", cold3.BL.whispers.listen(vp.id));
  await expectDenied("no more votes on a removed whisper", voters[4].BL.fire.commit([
    W.create("bulong_votes", vp.id + "_" + voters[4].BL.fire.uid(), { pin: vp.id, uid: voters[4].BL.fire.uid(), v: 1 }, ["at"]),
    W.increment("bulong_pins", vp.id, "up")]));
  await cold3.BL.whispers.nearby(HERE.lat, HERE.lon);
  await new Promise(function (r) { setTimeout(r, 800); });
  (await cold3.BL.fire.get("bulong_pins", vp.id)) === null ? ok("...and the next phone to see it clears it away") : bad("voted-away whisper not cleared");

  // The same three downs spread out do not remove it: only the slow sink.
  var F = sandbox.phone({ emulator: EMU });
  await F.BL.fire.signIn();
  var sp = await F.BL.whispers.leave(clip(), HERE);
  var setPin = function (pid, fields) {
    var body = { fields: {} }, mask = [];
    Object.keys(fields).forEach(function (k) { mask.push("updateMask.fieldPaths=" + k); body.fields[k] = fields[k]; });
    return admin("PATCH", "/bulong_pins/" + pid + "?" + mask.join("&"), body);
  };
  await setPin(sp.id, { down: { integerValue: "2" }, burst: { integerValue: "2" }, burstAt: ago(90) });
  await expectDenied("a down after the hour that keeps counting the old burst", voters[5].BL.fire.commit([
    W.create("bulong_votes", sp.id + "_" + voters[5].BL.fire.uid(), { pin: sp.id, uid: voters[5].BL.fire.uid(), v: -1 }, ["at"]),
    W.patch("bulong_pins", sp.id, {}, null, ["down", "burst"])]));
  var spOld = await pinOf(voters[5], sp.id);
  spOld.burstAt = Date.now();   // a stale view: the phone thinks the burst is fresh
  await expectOk("a third down after the hour, from a phone with a stale view", voters[5].BL.whispers.vote(spOld, -1));
  var sp3 = await pinOf(voters[6], sp.id);
  check("three slow downs: dim, not removed (burst restarted at 1)", st(sp3) === "dim" && sp3.burst === 1 && sp3.down === 3);
  await expectOk("...and still playable by hand", voters[6].BL.whispers.listen(sp.id));
  await setPin(sp.id, { down: { integerValue: "4" }, burstAt: ago(600) });
  await expectOk("a fifth down, slowly", voters[6].BL.whispers.vote(await pinOf(voters[6], sp.id), -1));
  await expectDenied("five more downs than ups: removed", voters[7].BL.whispers.listen(sp.id));

  console.log("\nErasing and expiry");
  var mine = A.BL.whispers.mine();
  var second = mine[0].id;
  await expectDenied("deleting a reported whisper before review", B.BL.fire.commit([
    W.remove("bulong_pins", pin.id), W.remove("bulong_audio", pin.id), W.remove("bulong_owners", pin.id)]));
  await expectDenied("erasing someone else's whisper", B.BL.whispers.erase(second));
  await expectOk("erasing your own", A.BL.whispers.erase(second));
  (await B.BL.fire.get("bulong_pins", second)) === null ? ok("...and it is gone") : bad("erased pin still there");

  var old = mine[1].id;
  await admin("PATCH", "/bulong_audio/" + old + "?updateMask.fieldPaths=expiresAt", { fields: { expiresAt: ago(1) } });
  await admin("PATCH", "/bulong_pins/" + old + "?updateMask.fieldPaths=expiresAt", { fields: { expiresAt: ago(1) } });
  await admin("PATCH", "/bulong_owners/" + old + "?updateMask.fieldPaths=expiresAt", { fields: { expiresAt: ago(1) } });
  var fresh = sandbox.phone({ emulator: EMU });
  await expectDenied("expired audio cannot be heard", fresh.BL.whispers.listen(old));
  await expectOk("anyone may clear an expired whisper away", fresh.BL.fire.commit([
    W.remove("bulong_pins", old), W.remove("bulong_audio", old), W.remove("bulong_owners", old)]));

  console.log("\n" + (checks - failures) + "/" + checks + " passed");
  process.exit(failures ? 1 : 0);
}

main().catch(function (e) { console.error(e); process.exit(1); });
