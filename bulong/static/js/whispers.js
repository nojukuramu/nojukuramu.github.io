/* ============================================================
   Bulong — whispers, as Firestore holds them

   Five collections, all prefixed `bulong_` because the Firebase project is
   shared with other apps and a bare `pins` would one day collide:

     bulong_pins/{id}     where, when it fades, how long, how many reports.
                          No user id, no audio. This is all the map reads.
     bulong_audio/{id}    the clip, as base64 text, and its mime type. Only
                          ever read one at a time, by id, never listed.
     bulong_owners/{id}   whose it is — readable only by that person, so a
                          pin can be erased by its owner without the pins
                          (which anyone can list) saying who left them.
     bulong_quota/{uid}   how many you have left today. Your own only.
     bulong_reports/{pin}_{uid}  one per person per whisper. Write-only.
     bulong_votes/{pin}_{uid}    up or down, one per person, final.

   The split is the point: the map query moves a few hundred bytes per
   whisper, and the 40-80 KB of audio moves only when somebody is standing
   there and asks for it.

   Every write is one atomic commit, and firestore.rules checks the pieces
   against each other (a pin needs its audio, its owner and a quota tick in
   the same batch), so a modified client cannot leave half a whisper or skip
   the count.
   ============================================================ */
BL.whispers = (function () {
  "use strict";

  var C = BL_CONFIG;
  var PINS = "bulong_pins", AUDIO = "bulong_audio", OWNERS = "bulong_owners",
      QUOTA = "bulong_quota", REPORTS = "bulong_reports", VOTES = "bulong_votes";
  var DAY_MS = 24 * 3600 * 1000;

  var swept = {};       // ids this session already tried to clear away
  var sweeps = 0;

  function toPin(d) {
    return { id: d.id, lat: d.lat, lon: d.lng, g6: d.g6, createdAt: d.createdAt,
             expiresAt: d.expiresAt, dur: d.dur, reports: d.reports || 0,
             up: d.up || 0, down: d.down || 0, burst: d.burst || 0, burstAt: d.burstAt || d.createdAt || 0 };
  }

  /* How a whisper stands, in one word, the same test the rules make:
       gone   silenced by reports, or voted away. Not shown, not playable.
       quiet  reported at least once. Plays only by hand.
       dim    more downs than ups. Plays only by hand.
       warm   more ups than downs, never reported. Plays by itself when you
              walk into it (if you let it).
       new    nobody has said yet. Plays by hand. */
  function standing(p) {
    if (p.reports >= C.HIDE_AT_REPORTS) return "gone";
    if (p.down - p.up >= C.SINK_AT) return "gone";
    if (p.burst >= C.BURST_DOWN && p.down > p.up) return "gone";
    if (p.reports > 0) return "quiet";
    if (p.down > p.up) return "dim";
    if (p.up > p.down) return "warm";
    return "new";
  }

  /* ---------------------------------------------------------
     Finding
     --------------------------------------------------------- */
  function nearby(lat, lon) {
    var cells = BL.geo.around(lat, lon, C.CELL_PRECISION);
    return BL.fire.whereIn(PINS, "g6", cells, C.QUERY_LIMIT).then(function (docs) {
      var now = Date.now(), live = [], dead = [];
      docs.forEach(function (d) {
        var p = toPin(d), st = standing(p);
        // Expired and voted-away ones are cleared; reported ones are left
        // alone for review, just never shown.
        if (!(p.expiresAt > now) || (st === "gone" && p.reports < C.HIDE_AT_REPORTS)) dead.push(p.id);
        else if (st !== "gone") live.push(p);
      });
      sweep(dead);
      return live;
    });
  }

  /* Expired whispers are deleted by Firestore's TTL policy if one is set up
     (README.md), within a day or so. Until then, whoever's phone happens to
     see one clears it: the rules let anybody delete a whisper whose time is
     up, or that has been voted away. A handful per session at most — it is housekeeping, not a job. */
  function sweep(ids) {
    ids.forEach(function (id) {
      if (swept[id] || sweeps >= 5) return;
      swept[id] = true;
      sweeps++;
      BL.fire.commit([
        BL.fire.W.remove(PINS, id),
        BL.fire.W.remove(AUDIO, id),
        BL.fire.W.remove(OWNERS, id)
      ]).catch(function () {});
    });
  }

  /* ---------------------------------------------------------
     Your quota, as the rules will see it
     --------------------------------------------------------- */
  function quota() {
    return BL.fire.signIn().then(function (uid) {
      return BL.fire.get(QUOTA, uid);
    }).then(function (q) {
      var now = Date.now();
      if (!q) return { ok: true, fresh: true, left: C.DAILY_LIMIT, q: null };
      if (now - q.last < C.GAP_S * 1000) {
        return { ok: false, why: "gap", waitS: Math.ceil((C.GAP_S * 1000 - (now - q.last)) / 1000), q: q };
      }
      if (now - q.since > DAY_MS) return { ok: true, reset: true, left: C.DAILY_LIMIT, q: q };
      var left = C.DAILY_LIMIT - q.n;
      if (left <= 0) return { ok: false, why: "day", at: q.since + DAY_MS, q: q };
      return { ok: true, left: left, q: q };
    });
  }

  /* ---------------------------------------------------------
     Leaving one
     --------------------------------------------------------- */
  function leave(clip, fix) {
    var lat = BL.geo.round(fix.lat), lon = BL.geo.round(fix.lon);
    var id = BL.randomId(20);
    var exp = new Date(Date.now() + C.LIFETIME_H * 3600 * 1000);
    var W = BL.fire.W;

    return Promise.all([quota(), toBase64(clip.blob)]).then(function (r) {
      var qs = r[0], data = r[1];
      if (!qs.ok) { var e = new Error(qs.why); e.status = "QUOTA"; e.quota = qs; throw e; }
      if (data.length > C.MAX_B64) { var big = new Error("too long"); big.status = "TOO_BIG"; throw big; }
      var uid = BL.fire.uid();
      var q;
      if (qs.fresh) q = W.create(QUOTA, uid, { n: 1 }, ["since", "last"]);
      else if (qs.reset) q = W.patch(QUOTA, uid, { n: 1 }, ["since", "last"]);
      else q = W.patch(QUOTA, uid, { n: qs.q.n + 1 }, ["last"]);

      return BL.fire.commit([
        W.create(PINS, id, {
          g6: BL.geo.encode(lat, lon, C.CELL_PRECISION),
          lat: lat, lng: lon, expiresAt: exp,
          dur: Math.max(C.MIN_SECONDS, Math.min(C.MAX_SECONDS, Math.round(clip.seconds))),
          reports: 0, up: 0, down: 0, burst: 0
        }, ["createdAt", "burstAt"]),
        W.create(AUDIO, id, { mime: clip.mime, data: data, expiresAt: exp }),
        W.create(OWNERS, id, { uid: uid, expiresAt: exp }),
        q
      ]);
    }).then(function () {
      var mine = BL.store.get("mine", []);
      mine.unshift({ id: id, lat: lat, lon: lon, exp: exp.getTime(), at: Date.now() });
      BL.store.set("mine", mine.slice(0, 50));
      return { id: id, lat: lat, lon: lon, expiresAt: exp.getTime(), createdAt: Date.now(),
               dur: Math.round(clip.seconds), reports: 0, up: 0, down: 0, burst: 0,
               burstAt: Date.now(), mine: true };
    });
  }

  function toBase64(blob) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () {
        var s = String(fr.result);
        resolve(s.slice(s.indexOf(",") + 1));
      };
      fr.onerror = function () { reject(fr.error); };
      fr.readAsDataURL(blob);
    });
  }

  function fromBase64(b64, mime) {
    var bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  }

  /* ---------------------------------------------------------
     Hearing one. The clip is cached for the session so a second listen
     costs nothing.
     --------------------------------------------------------- */
  var clips = {};
  function listen(id) {
    if (clips[id]) return Promise.resolve(clips[id]);
    return BL.fire.get(AUDIO, id).then(function (d) {
      if (!d || !d.data) { var e = new Error("gone"); e.status = "NOT_FOUND"; throw e; }
      clips[id] = { blob: fromBase64(d.data, d.mime), mime: d.mime };
      return clips[id];
    });
  }

  /* ---------------------------------------------------------
     Reporting: a report document and a +1 on the pin, together. The rules
     only take the +1 alongside a report that did not exist before, so one
     person cannot hide a whisper alone.
     --------------------------------------------------------- */
  var REASONS = ["harm", "sexual", "private", "spam", "other"];
  function report(id, reason) {
    if (REASONS.indexOf(reason) < 0) return Promise.reject(new Error("reason"));
    return BL.fire.signIn().then(function (uid) {
      return BL.fire.commit([
        BL.fire.W.create(REPORTS, id + "_" + uid, { pin: id, uid: uid, reason: reason }, ["at"]),
        BL.fire.W.increment(PINS, id, "reports")
      ]);
    }).then(function () {
      var r = BL.store.get("reported", []);
      r.push(id);
      BL.store.set("reported", r.slice(-200));
    });
  }

  /* ---------------------------------------------------------
     Voting. An up is +1 on the pin. A down is +1 too, and also counts
     toward the burst: within BURST_WINDOW_H of the burst's start it adds
     one, after that it starts a new burst of one. The phone guesses which
     from the pin it has; if the server's clock says otherwise the rules
     refuse it, and the other guess is tried once.
     --------------------------------------------------------- */
  function vote(p, v) {
    var W = BL.fire.W;
    function attempt(uid, fresh) {
      var pinWrite;
      if (v === 1) pinWrite = W.increment(PINS, p.id, "up");
      else if (fresh) pinWrite = W.patch(PINS, p.id, { burst: 1 }, ["burstAt"], ["down"]);
      else pinWrite = W.patch(PINS, p.id, {}, null, ["down", "burst"]);
      return BL.fire.commit([
        W.create(VOTES, p.id + "_" + uid, { pin: p.id, uid: uid, v: v }, ["at"]),
        pinWrite
      ]);
    }
    return BL.fire.signIn().then(function (uid) {
      var fresh = Date.now() - (p.burstAt || 0) > C.BURST_WINDOW_H * 3600e3;
      return attempt(uid, fresh).catch(function (e) {
        if (v === 1 || e.status !== "PERMISSION_DENIED") throw e;
        return attempt(uid, !fresh);
      });
    }).then(function () {
      if (v === 1) p.up++; else p.down++;
      var votes = BL.store.get("votes", {});
      votes[p.id] = v;
      BL.store.set("votes", votes);
    });
  }

  /* ---------------------------------------------------------
     Yours
     --------------------------------------------------------- */
  function mine() {
    var now = Date.now();
    var list = BL.store.get("mine", []).filter(function (m) { return m.exp > now; });
    BL.store.set("mine", list);
    return list;
  }

  function erase(id) {
    var W = BL.fire.W;
    return BL.fire.commit([W.remove(PINS, id), W.remove(AUDIO, id), W.remove(OWNERS, id)])
      .then(function () {
        BL.store.set("mine", BL.store.get("mine", []).filter(function (m) { return m.id !== id; }));
      });
  }

  return {
    nearby: nearby, quota: quota, leave: leave, listen: listen,
    report: report, mine: mine, erase: erase, REASONS: REASONS,
    vote: vote, standing: standing,
    voted: function (id) { return BL.store.get("votes", {})[id] || 0; },
    isMine: function (id) { return BL.store.get("mine", []).some(function (m) { return m.id === id; }); },
    reported: function (id) { return BL.store.get("reported", []).indexOf(id) >= 0; },
    // exposed for the harness
    _toBase64: toBase64, _fromBase64: fromBase64
  };
})();
