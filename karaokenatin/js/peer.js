/* peer.js — WebRTC data channels over a public signalling rendezvous.
 *
 * There is no backend here. GitHub Pages serves static files, so the only thing
 * missing for peer-to-peer is a "meeting point": somewhere two browsers can
 * swap SDP offers/answers before they talk directly. We borrow the public
 * PeerJS broker for exactly that and nothing else — it relays a handful of JSON
 * messages keyed by peer id, then gets out of the way. No PeerJS library: the
 * broker protocol is ~40 lines of WebSocket, implemented below.
 *
 * The room code *is* the host's peer id (kn-<code>), so a guest needs no
 * out-of-band exchange: type the code, find the host.
 *
 * Robustness comes from redundancy at every layer:
 *   - the host registers on every broker at once; a guest asks the last good one
 *     and brings the others in if it is slow, so a dead broker costs nothing
 *   - ICE uses several STUN servers plus a public TURN relay for hard NATs
 *   - data channels are heartbeated, and *probed* rather than assumed dead
 *   - one attempt is in flight at a time, so a wake-up never starts a stampede
 *   - both roles wake on visibility, network, bfcache restore and clock gaps
 *   - guests reconnect with exponential backoff + jitter, and flush the
 *     commands they queued while offline
 *
 * The hard case this is built around is a phone that was put away mid-song.
 * Everything about that moment is a lie: the socket still says "open", the
 * timers that would have noticed did not run, and the browser reports nothing.
 * So on every wake-up we re-establish the truth by asking — a probe down the
 * channel, a liveness check on the signalling socket — instead of trusting
 * state that was frozen along with the page.
 */
(function (global) {
  "use strict";

  var KN = (global.KN = global.KN || {});

  /* ---------------- configuration ---------------- */

  // Public PeerJS-protocol brokers. Order matters: first is tried first.
  // `window.KN_BROKERS` overrides the list — the end-to-end test in tools/
  // points it at a local stand-in so the suite never depends on a public host.
  var BROKERS = global.KN_BROKERS || [
    { host: "0.peerjs.com", port: 443, path: "/", key: "peerjs" },
    { host: "peerjs.92k.de", port: 443, path: "/", key: "peerjs" }
  ];

  /* `window.KN_ICE` replaces the lot, for tests or for a relay of your own.
   *
   * Both PeerJS's default TURN relays (`eu-0`/`us-0.turn.peerjs.com`) and the
   * old Open Relay public login are defunct (NXDOMAIN / retired), so listing
   * dead relays only stalls ICE gathering and spams errors. Public STUN still
   * gets most direct internet paths through; strict symmetric NATs need a
   * custom relay passed via `window.KN_ICE` or the same Wi-Fi. */
  var ICE = global.KN_ICE || {
    iceServers: [
      { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
      { urls: ["stun:stun.cloudflare.com:3478"] }
    ]
  };

  /* Stage one of every join: the same settings with nobody to ask. With no STUN
   * and no relay the only addresses on offer are the devices' own, so either
   * the two reach each other directly or it fails, and fails fast. */
  var ICE_LOCAL = Object.assign({}, ICE, { iceServers: [] });

  var HEARTBEAT_MS = 5000;        // broker keep-alive + data-channel ping
  var SILENCE_MS = 20000;         // no traffic for this long => assume dead
  var PROBE_MS = 2500;            // a wake-up probe waits this long for a pong
  var ICE_GRACE_MS = 8000;        // "disconnected" often heals; give it a moment
  var OFFER_TIMEOUT_MS = 12000;   // per-attempt ceiling for reaching the host
  var ANSWER_OPEN_MS = 15000;     // answer accepted; a relayed path is slow to form
  var LOCAL_OPEN_MS = 3000;       // same, for the local stage: a LAN is quick or it is not there
  var ICE_HOST_GRACE_MS = 300;    // host candidates only: wait this long for more
  var ICE_GATHER_MAX_MS = 1200;   // ceiling on holding a description back at all
  var SPREAD_MS = 2500;           // no answer by now => ask the next broker too
  var YOUNG_MS = 4000;            // a wake-up leaves an attempt this fresh alone
  var BLOCKED_AFTER = 2;          // answered-but-never-opened attempts => say so
  var SOCKET_OPEN_MS = 30000;     // a signalling socket gets this long to open; TVs are slow
  var SOCKET_STALE_MS = 25000;    // signalling socket idle this long => recycle
  var TIMESKIP_MS = 8000;         // clock jump that means the machine slept
  var SOFT_REOFFERS = 3;          // re-asks on one broker before moving on
  var ID_TAKEN_ROUNDS = 3;        // sweeps before a host surrenders its code

  /* ---------------- small helpers ---------------- */

  function randomBytes(n) {
    var buf = new Uint8Array(n);
    if (global.crypto && global.crypto.getRandomValues) global.crypto.getRandomValues(buf);
    else for (var i = 0; i < n; i++) buf[i] = Math.floor(Math.random() * 256);
    return buf;
  }

  function pick(alphabet, n) {
    var buf = randomBytes(n);
    var out = "";
    for (var i = 0; i < n; i++) out += alphabet[buf[i] % alphabet.length];
    return out;
  }

  function rid(n) { return pick("abcdefghijklmnopqrstuvwxyz0123456789", n); }

  /** Room codes drop I/O/0/1 so they survive being read aloud or typed. */
  var CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  function makeCode() { return pick(CODE_ALPHABET, 6); }

  function normalizeCode(s) {
    return String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  }

  function peerIdFor(code) {
    return "kn-" + normalizeCode(code).toLowerCase();
  }

  function hidden() {
    return typeof document !== "undefined" && document.hidden;
  }

  function emitter(obj) {
    var map = {};
    obj.on = function (name, fn) {
      (map[name] = map[name] || []).push(fn);
      return obj;
    };
    obj.off = function (name, fn) {
      map[name] = (map[name] || []).filter(function (f) { return f !== fn; });
      return obj;
    };
    obj.emit = function (name) {
      var args = [].slice.call(arguments, 1);
      (map[name] || []).slice().forEach(function (fn) {
        try { fn.apply(null, args); } catch (e) { console.error("[kn] handler", name, e); }
      });
    };
    return obj;
  }

  /* ---------------- the wake bus ----------------
   * Every way a browser can tell us "you were away and now you are back",
   * collapsed into one signal that both roles subscribe to.
   *
   * `visibilitychange` covers a backgrounded tab, `pageshow` a bfcache restore
   * (iOS Safari, where nothing else fires), `online` a network that returned.
   * The clock-gap check covers the case none of those do: a laptop that slept
   * with this tab in front, where the page never lost focus and every timer in
   * it simply stopped for twenty minutes.
   *
   * Wakes are debounced, because `focus` alone would otherwise fire on every
   * click back into the window.
   */
  var wakeBus = (function () {
    var subs = [];
    var started = false;
    var last = 0;

    function fire(reason, force) {
      var now = Date.now();
      if (!force && now - last < 2000) return;
      last = now;
      subs.slice().forEach(function (fn) {
        try { fn(reason); } catch (e) { console.error("[kn] wake", e); }
      });
    }

    function start() {
      if (started) return;
      started = true;

      if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", function () {
          if (!document.hidden) fire("visible", true);
        });
        // Cordova/WebView lifecycle, harmless where it never fires.
        document.addEventListener("resume", function () { fire("resume", true); });
      }
      if (global.addEventListener) {
        global.addEventListener("online", function () { fire("online", true); });
        global.addEventListener("pageshow", function (e) {
          fire(e && e.persisted ? "bfcache" : "pageshow", true);
        });
        global.addEventListener("focus", function () { fire("focus"); });
      }

      var tick = Date.now();
      setInterval(function () {
        var now = Date.now();
        var gap = now - tick;
        tick = now;
        // A hidden tab has its timers throttled to about once a minute, so a
        // gap there proves nothing. Only trust this while we are on screen.
        if (gap > TIMESKIP_MS && !hidden()) fire("timeskip", true);
      }, 1000);
    }

    return {
      on: function (fn) {
        start();
        subs.push(fn);
        return function () {
          subs = subs.filter(function (f) { return f !== fn; });
        };
      }
    };
  })();

  /* ---------------- broker socket ----------------
   * Speaks the PeerServer wire protocol: connect with ?key&id&token, wait for
   * OPEN, then exchange {type, src, dst, payload} envelopes. Everything the
   * broker sees is signalling — media and app data never touch it.
   *
   * Reconnection is the socket's own business: one timer, always cancellable,
   * and a `check()` the owner calls on wake-up to recycle a socket that says
   * "open" but has been asleep in a pocket for ten minutes.
   */
  function Broker(cfg, idSource, token) {
    var self = emitter({});
    var ws = null;
    var hb = null;
    var timer = null;
    var closed = false;
    var retry = 0;
    var lastActivity = 0;
    var idTaken = 0;
    var opening = null;

    self.cfg = cfg;
    self.open = false;
    self.id = typeof idSource === "function" ? null : idSource;

    function url(id) {
      var scheme = cfg.port === 443 ? "wss" : "ws";
      var p = cfg.path === "/" ? "/" : cfg.path;
      return (
        scheme + "://" + cfg.host + ":" + cfg.port + p + "peerjs" +
        "?key=" + encodeURIComponent(cfg.key) +
        "&id=" + encodeURIComponent(id) +
        "&token=" + encodeURIComponent(token)
      );
    }

    /* HEARTBEAT is the only thing to send here. 0.peerjs.com hangs up on a
     * socket that posts a message to its own id, so that cannot be used to
     * find out whether this one still delivers. */
    function beat() {
      clearInterval(hb);
      hb = setInterval(function () {
        if (ws && ws.readyState === 1) {
          ws.send(JSON.stringify({ type: "HEARTBEAT" }));
          lastActivity = Date.now();
        }
      }, HEARTBEAT_MS);
    }

    function drop() {
      clearInterval(hb);
      clearTimeout(opening);
      if (ws) {
        ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
        try { ws.close(); } catch (e) { /* already gone */ }
      }
      ws = null;
      self.open = false;
    }

    function connect() {
      if (closed) return;
      clearTimeout(timer);
      timer = null;

      self.id = typeof idSource === "function" ? idSource() : idSource;

      var sock;
      try {
        sock = new WebSocket(url(self.id));
      } catch (e) {
        return schedule();
      }
      ws = sock;
      lastActivity = Date.now();

      // A black hole neither opens nor closes; the browser would wait minutes.
      opening = setTimeout(function () {
        if (sock !== ws || self.open) return;
        drop();
        schedule();
      }, SOCKET_OPEN_MS);

      sock.onopen = function () { lastActivity = Date.now(); };

      sock.onmessage = function (ev) {
        if (sock !== ws) return;
        lastActivity = Date.now();
        var msg;
        try { msg = JSON.parse(ev.data); } catch (e) { return; }
        switch (msg.type) {
          case "OPEN":
            clearTimeout(opening);
            self.open = true;
            retry = 0;
            idTaken = 0;
            beat();
            self.emit("open");
            break;
          case "ID-TAKEN":
            // Almost always our own registration from a second ago: the server
            // has not reaped the socket we just lost. Retrying with the same
            // token gets the id back. Only a caller counting rounds can tell
            // that apart from someone else genuinely holding the id.
            idTaken++;
            self.emit("id-taken", idTaken);
            drop();
            schedule(Math.min(20000, 1500 * Math.pow(1.8, idTaken - 1)));
            break;
          case "ERROR":
            self.emit("error", (msg.payload && msg.payload.msg) || "broker error");
            break;
          default:
            self.emit("message", msg);
        }
      };

      sock.onclose = function () {
        if (sock !== ws) return;
        var was = self.open;
        drop();
        if (closed) return;
        if (was) self.emit("down");
        schedule();
      };

      sock.onerror = function () { /* onclose follows */ };
    }

    function schedule(fixed) {
      if (closed || timer) return;
      retry++;
      var wait = fixed != null
        ? fixed
        : Math.min(20000, 700 * Math.pow(1.8, Math.min(retry, 6) - 1));
      // While we are on screen someone is watching the badge; do not make them
      // wait out a backoff that was earned while the phone was in a pocket.
      if (!hidden()) wait = Math.min(wait, 6000);
      wait += Math.random() * 400; // jitter, so many clients don't sync up
      timer = setTimeout(function () { timer = null; connect(); }, wait);
    }

    /** Reconnect right now, backoff forgiven. */
    self.retryNow = function () {
      if (closed) return;
      clearTimeout(timer);
      timer = null;
      retry = 0;
      drop();
      connect();
    };

    /**
     * Called on every wake-up. A socket that has not carried a byte since
     * before the nap is assumed dead however cheerful `readyState` looks —
     * checking costs one WebSocket handshake, being wrong costs the room.
     */
    self.check = function () {
      if (closed) return;
      if (!ws || ws.readyState > 1) { self.retryNow(); return; }
      if (Date.now() - lastActivity > SOCKET_STALE_MS) { self.retryNow(); return; }
      if (!self.open && !timer) self.retryNow();
    };

    self.send = function (type, dst, payload) {
      if (!ws || ws.readyState !== 1) return false;
      ws.send(JSON.stringify({ type: type, dst: dst, payload: payload }));
      lastActivity = Date.now();
      return true;
    };

    self.isOpen = function () { return self.open && !!ws && ws.readyState === 1; };

    self.close = function () {
      closed = true;
      clearTimeout(timer);
      timer = null;
      drop();
    };

    connect();
    return self;
  }

  /* ---------------- one peer-to-peer link ----------------
   * Wraps RTCPeerConnection + a single reliable data channel, plus the
   * bookkeeping WebRTC leaves to you: buffering ICE candidates that arrive
   * before the remote description, and telling a quiet channel from a dead one.
   */
  function Link(opts) {
    var self = emitter({});
    var pc = new RTCPeerConnection(opts.local ? ICE_LOCAL : ICE);
    var dc = null;
    var pending = [];      // ICE candidates received before setRemoteDescription
    var remoteSet = false;
    var lastSeen = Date.now();
    var watchdog = null;
    var iceGrace = null;
    var dead = false;
    var pingSeq = 0;
    var probes = {};       // probe id -> resolve

    self.id = opts.connectionId;
    self.remote = opts.remote;
    self.pc = pc;

    function attach(channel) {
      dc = channel;
      dc.onopen = function () {
        lastSeen = Date.now();
        startWatchdog();
        self.emit("open");
      };
      dc.onclose = function () { self.destroy("closed"); };
      dc.onerror = function () { /* onclose follows */ };
      dc.onmessage = function (ev) {
        lastSeen = Date.now();
        var data;
        try { data = JSON.parse(ev.data); } catch (e) { return; }
        if (data.t === "__ping") { self.raw({ t: "__pong", n: data.n }); return; }
        if (data.t === "__pong") {
          var waiting = probes[data.n];
          if (waiting) { delete probes[data.n]; waiting(true); }
          return;
        }
        self.emit("message", data);
      };
    }

    /**
     * Ask the far end to say something, now. This is the only honest way to
     * know a channel is alive after the page was frozen: every local signal
     * (readyState, ICE state, time since last message) was frozen with it.
     */
    self.probe = function (ms) {
      return new Promise(function (resolve) {
        if (dead || !self.isOpen()) return resolve(false);
        var n = "p" + (++pingSeq);
        var settled = false;
        function finish(ok) {
          if (settled) return;
          settled = true;
          delete probes[n];
          resolve(ok);
        }
        probes[n] = function () { finish(true); };
        if (!self.raw({ t: "__ping", n: n })) return finish(false);
        var sentAt = Date.now();
        setTimeout(function () {
          // Any traffic at all counts as alive — a snapshot landing mid-probe
          // is better evidence than the pong we were waiting for.
          finish(lastSeen > sentAt);
        }, ms || PROBE_MS);
      });
    };

    /* A chained timeout rather than an interval, so the tick can see how long
     * it was actually away. Twenty seconds of silence means death; twenty
     * seconds of *not running* means nothing at all, and killing a good link
     * on that evidence is how a returning phone ends up rebuilding a channel
     * that was fine. */
    function startWatchdog() {
      stopWatchdog();
      var last = Date.now();
      function tick() {
        if (dead) return;
        var now = Date.now();
        var gap = now - last;
        last = now;
        if (gap > HEARTBEAT_MS * 4) {
          lastSeen = now;
          self.probe(PROBE_MS).then(function (alive) {
            if (!alive && !dead) self.destroy("stale");
          });
        } else {
          self.raw({ t: "__ping", n: ++pingSeq });
          if (now - lastSeen > SILENCE_MS) { self.destroy("timeout"); return; }
        }
        watchdog = setTimeout(tick, HEARTBEAT_MS);
      }
      watchdog = setTimeout(tick, HEARTBEAT_MS);
    }

    function stopWatchdog() { clearTimeout(watchdog); watchdog = null; }

    pc.onicecandidate = function (ev) {
      if (ev.candidate) opts.onCandidate(ev.candidate.toJSON ? ev.candidate.toJSON() : ev.candidate);
    };

    pc.onconnectionstatechange = function () {
      if (pc.connectionState === "failed") self.destroy("ice-failed");
    };

    /* "disconnected" is routinely transient — a Wi-Fi handover, a few lost
     * packets — and heals itself. Only a stretch of it is a real loss. */
    pc.oniceconnectionstatechange = function () {
      var s = pc.iceConnectionState;
      clearTimeout(iceGrace);
      if (s === "disconnected") {
        iceGrace = setTimeout(function () {
          if (!dead && pc.iceConnectionState === "disconnected") self.destroy("ice-disconnected");
        }, ICE_GRACE_MS);
      } else if (s === "failed") {
        self.destroy("ice-failed");
      }
    };

    if (opts.initiator) {
      attach(pc.createDataChannel("kn", { ordered: true }));
    } else {
      pc.ondatachannel = function (ev) { attach(ev.channel); };
    }

    self.createOffer = function () {
      return pc
        .createOffer()
        .then(function (offer) { return pc.setLocalDescription(offer); })
        .then(function () { return waitForIce(); })
        .then(function () { return pc.localDescription; });
    };

    self.acceptOffer = function (sdp) {
      return pc
        .setRemoteDescription(new RTCSessionDescription(sdp))
        .then(function () { remoteSet = true; drain(); return pc.createAnswer(); })
        .then(function (answer) { return pc.setLocalDescription(answer); })
        .then(function () { return waitForIce(); })
        .then(function () { return pc.localDescription; });
    };

    self.acceptAnswer = function (sdp) {
      return pc.setRemoteDescription(new RTCSessionDescription(sdp)).then(function () {
        remoteSet = true;
        drain();
      });
    };

    self.signalingState = function () { return pc.signalingState; };

    self.addCandidate = function (cand) {
      if (!remoteSet) { pending.push(cand); return; }
      pc.addIceCandidate(new RTCIceCandidate(cand)).catch(function () { /* stale candidate */ });
    };

    function drain() {
      pending.splice(0).forEach(self.addCandidate);
    }

    /* Candidates are trickled through the broker as they arrive, but half of
     * the public brokers drop messages under load — so the description also
     * carries everything gathered by the time it is sent. Waiting for the full
     * set is reliable but slow, and with a dead server in the list it never
     * ends. So go on the first reflexive or relayed candidate, or shortly after
     * the first local one; the rest trickle. (Lifted from routecast's copy.) */
    function waitForIce() {
      if (pc.iceGatheringState === "complete") return Promise.resolve();
      return new Promise(function (resolve) {
        var done = false;
        var hostGrace = null;
        function finish() {
          if (done) return;
          done = true;
          pc.removeEventListener("icegatheringstatechange", check);
          pc.removeEventListener("icecandidate", count);
          clearTimeout(hostGrace);
          clearTimeout(hard);
          resolve();
        }
        function check() { if (pc.iceGatheringState === "complete") finish(); }
        function count(ev) {
          var c = ev.candidate;
          if (!c || !c.candidate) return;
          // `type` is not populated everywhere; the candidate line always is.
          var type = c.type || (/ typ (\w+)/.exec(c.candidate) || [])[1] || "";
          if (type !== "host") return finish();
          if (!hostGrace) hostGrace = setTimeout(finish, ICE_HOST_GRACE_MS);
        }
        pc.addEventListener("icegatheringstatechange", check);
        pc.addEventListener("icecandidate", count);
        var hard = setTimeout(finish, ICE_GATHER_MAX_MS);
      });
    }

    /** Our description as it stands now, late candidates included. */
    self.description = function () {
      var d = pc.localDescription;
      return d && { type: d.type, sdp: d.sdp };
    };

    self.raw = function (obj) {
      if (!dc || dc.readyState !== "open") return false;
      try { dc.send(JSON.stringify(obj)); return true; } catch (e) { return false; }
    };

    self.send = function (obj) { return self.raw(obj); };

    self.isOpen = function () { return !dead && !!dc && dc.readyState === "open"; };

    self.destroy = function (reason) {
      if (dead) return;
      dead = true;
      stopWatchdog();
      clearTimeout(iceGrace);
      Object.keys(probes).forEach(function (k) {
        var fn = probes[k];
        delete probes[k];
        fn(false);
      });
      try { if (dc) dc.close(); } catch (e) { /* ignore */ }
      try { pc.close(); } catch (e) { /* ignore */ }
      self.emit("close", reason || "closed");
    };

    return self;
  }

  /** Names the peer connection behind an offer, however many times it is sent. */
  function offerKey(sdp) {
    var m = /a=ice-ufrag:(\S+)[\s\S]*?a=ice-pwd:(\S+)/.exec((sdp && sdp.sdp) || "");
    return m ? m[1] + ":" + m[2] : null;
  }

  /* ---------------- host side ----------------
   * Registers `kn-<code>` on every broker simultaneously, so a guest that can
   * only reach one of them still finds the room. The host is the thing guests
   * are looking *for*, so its own recovery matters most: a laptop that slept
   * has to be back on the brokers before anyone can find it again.
   */
  function host(code, opts) {
    opts = opts || {};
    var self = emitter({});
    var id = peerIdFor(code);
    // Reusing the token across reloads lets the broker recognise a returning
    // host and hand back the same id instead of reporting it as taken.
    var token = opts.token || rid(12);
    var links = {};          // connectionId -> Link
    var banned = {};         // connectionId -> true; kicked, and staying out
    var brokers = [];
    var surrendered = false;
    var stopped = false;
    var unwake = null;

    self.code = normalizeCode(code);
    self.peerId = id;
    self.token = token;

    BROKERS.forEach(function (cfg) {
      var b = Broker(cfg, id, token);
      brokers.push(b);

      b.on("open", function () {
        self.emit("broker", { host: cfg.host, up: true });
      });
      b.on("down", function () { self.emit("broker", { host: cfg.host, up: false }); });
      b.on("id-taken", function (round) {
        // One broker refusing the id is survivable — guests will find us on
        // another — and the usual cause is our own socket from a moment ago,
        // which the server has not reaped yet. The broker keeps retrying with
        // the same token; only a clean sweep that survives several rounds
        // means someone else really is on this code.
        self.emit("broker", { host: cfg.host, up: false });
        // A broker that is down has no vote: waiting for one left the host
        // "connecting" for good.
        var sweep = round >= ID_TAKEN_ROUNDS && brokers.every(function (x) {
          return !x.isOpen();
        });
        if (sweep && !surrendered) {
          surrendered = true;
          self.emit("code-taken");
        }
      });
      b.on("message", function (msg) { onSignal(b, msg); });
    });

    function onSignal(broker, msg) {
      var p = msg.payload || {};
      var wireCid = p.connectionId;
      if (!wireCid) return;
      // Stage two appends `_i` on the wire because 0.peerjs.com drops a second
      // OFFER with the same connectionId on an open socket; the guest identity
      // stays the base id so replacement, bans, and names stay stable.
      var cid = String(wireCid).replace(/_i$/, "");

      if (banned[cid]) return;   // kicked: their offers stop being interesting

      if (msg.type === "OFFER") {
        // The same offer again — over a second broker, or re-asked — belongs to
        // the link we already have. Replacing that one would answer with keys
        // the guest is no longer listening for, and neither would ever open.
        var key = offerKey(p.sdp);
        var held = links[cid];
        if (held && key && held.offerKey === key) {
          p.sdp.sdp.split(/\r?\n/).forEach(function (line) {
            if (line.indexOf("a=candidate:") === 0) {
              held.addCandidate({ candidate: line.slice(2), sdpMLineIndex: 0 });
            }
          });
          held.route(broker, msg.src);
          return;
        }

        // A rejoining guest reuses its connection id. If the link we already
        // hold is genuinely alive the guest would not be re-offering, so the
        // old one goes — but quietly, as a replacement rather than a guest
        // leaving, so the room does not flash someone out and back in.
        if (links[cid]) {
          var old = links[cid];
          delete links[cid];
          old.destroy("replaced");
        }

        var link = Link({
          initiator: false,
          // 0.peerjs.com closes sockets (1008) on non-standard top-level OFFER
          // keys, so the stage rides inside PeerJS's standard `metadata` field.
          local: !!(p.metadata ? p.metadata.local : p.local),
          connectionId: cid,
          remote: msg.src,
          onCandidate: function (c) {
            // Before the answer goes, its SDP is still collecting these itself.
            if (!answered) return;
            routes.forEach(function (r) {
              r.broker.send("CANDIDATE", r.dst, { candidate: c, connectionId: wireCid, type: "data" });
            });
          }
        });
        links[cid] = link;
        link.offerKey = key;

        var routes = [];         // every broker this guest has asked through
        var answered = false;
        var reply = function (r) {
          // 0.peerjs.com also rejects unknown top-level keys on ANSWER (1008),
          // so echo the offer key in PeerJS's standard `browser` field.
          r.broker.send("ANSWER", r.dst, {
            sdp: link.description(),
            browser: key ? "kn:" + key : "kn",
            connectionId: wireCid,
            type: "data"
          });
        };
        link.route = function (b, dst) {
          var r = routes.filter(function (x) { return x.broker === b && x.dst === dst; })[0];
          if (!r) routes.push(r = { broker: b, dst: dst });
          if (answered) reply(r);
        };
        link.route(broker, msg.src);

        link.on("open", function () { if (links[cid] === link) self.emit("guest-open", link); });
        link.on("message", function (data) {
          if (links[cid] === link) self.emit("guest-message", link, data);
        });
        link.on("close", function (reason) {
          if (links[cid] !== link) return;   // already replaced; not a departure
          delete links[cid];
          self.emit("guest-close", link, reason);
        });

        link
          .acceptOffer(p.sdp)
          .then(function () {
            answered = true;
            routes.forEach(reply);
          })
          .catch(function (e) {
            console.warn("[kn] answer failed", e);
            link.destroy("answer-failed");
          });
      } else if (msg.type === "CANDIDATE") {
        if (links[cid] && p.candidate) links[cid].addCandidate(p.candidate);
      }
    }

    /* Coming back from sleep, the host has two kinds of stale state: signalling
     * sockets nobody can reach it on, and data channels to guests who left
     * while the tab was frozen. Fix the first so it can be found, and prove the
     * second so the guest list is not a room full of ghosts. */
    function onWake() {
      if (stopped) return;
      brokers.forEach(function (b) { b.check(); });
      Object.keys(links).forEach(function (k) {
        var link = links[k];
        link.probe(PROBE_MS).then(function (alive) {
          if (!alive && links[k] === link) link.destroy("stale");
        });
      });
      self.emit("wake");
    }

    self.broadcast = function (obj) {
      Object.keys(links).forEach(function (k) { links[k].send(obj); });
    };

    self.guests = function () {
      return Object.keys(links)
        .map(function (k) { return links[k]; })
        .filter(function (l) { return l.isOpen(); });
    };

    /* Kicking is two things, and only doing the first is why "removed" guests
     * reappear a second later: drop the channel, and refuse the reconnect the
     * guest's own retry loop is already dialling. The ban is per connection id
     * and lives only as long as this room does. */
    self.kick = function (id) {
      var link = links[id];
      banned[id] = true;
      if (!link) return false;
      delete links[id];
      link.destroy("kicked");
      return true;
    };

    self.onlineBrokers = function () {
      return brokers.filter(function (b) { return b.isOpen(); }).length;
    };

    self.wake = onWake;

    self.stop = function () {
      if (stopped) return;
      stopped = true;
      if (unwake) { unwake(); unwake = null; }
      brokers.forEach(function (b) { b.close(); });
      Object.keys(links).forEach(function (k) { links[k].destroy("host-stopped"); });
      links = {};
    };

    if (opts.on) {
      Object.keys(opts.on).forEach(function (k) { self.on(k, opts.on[k]); });
    }

    unwake = wakeBus.on(onWake);
    return self;
  }

  /* ---------------- guest side ----------------
   * Asks for the host on the broker that last worked, brings in the others if
   * that one is slow, then keeps the link alive.
   *
   * Each attempt has two stages. Local first: no STUN, no relay, just the two
   * devices on the same Wi-Fi. If that does not open within a few seconds, the
   * same attempt starts over with the internet's help, on the broker socket it
   * already has. (The broker makes the introduction in both stages: a web page
   * has no way to find another device on the network by itself.)
   *
   * Exactly one attempt is ever in flight. That is the whole design: the old
   * shape here started a fresh attempt on every wake-up without cancelling the
   * one already scheduled, so a phone picked up twice was suddenly racing two
   * handshakes that shared a connection id — each one making the host discard
   * the other's link, each discard scheduling another attempt. A generation
   * counter makes stale callbacks harmless, and every timer that could revive
   * an abandoned attempt is owned and cleared.
   */
  function join(code, handlers) {
    var self = emitter({});
    var target = peerIdFor(code);
    var connectionId = "kn_" + rid(10);   // stable across reconnects
    var gen = 0;
    var att = null;          // the one attempt in flight
    var retryTimer = null;
    var attempt = 0;
    var brokerIndex = 0;
    var lastGood = 0;
    var blocked = 0;         // attempts the host answered but no path carried
    var preferInternet = false;
    var stopped = false;
    var outbox = [];
    var unwake = null;

    self.code = normalizeCode(code);
    self.state = "connecting";
    self.stage = "local";    // "local" | "internet": which stage we are on, or got in by

    function setState(s, detail) {
      self.state = s;
      self.emit("state", s, detail);
    }

    function teardown() {
      if (!att) return;
      var a = att;
      att = null;
      // Retire the attempt *before* tearing it down. Destroying its link fires
      // a close handler, and a close handler that still recognised itself as
      // current would schedule a retry of its own — the abandoned attempt
      // reaching out of the grave to start the very stampede this replaces.
      a.gen = -1;
      clearTimeout(a.timer);
      clearTimeout(a.spread);
      if (a.link) a.link.destroy("retry");
      a.routes.forEach(closeRoute);
    }

    function armTimeout(a, ms) {
      clearTimeout(a.timer);
      a.timer = setTimeout(function () {
        if (a.gen !== gen) return;
        fail("timeout");
      }, ms || OFFER_TIMEOUT_MS);
    }

    function startAttempt() {
      if (stopped) return;
      clearTimeout(retryTimer);
      retryTimer = null;
      teardown();

      var a = {
        gen: ++gen,
        at: Date.now(),
        first: brokerIndex,
        myId: "knc-" + rid(10),
        routes: [],          // one per broker asked so far
        via: null,           // the route that brought the answer
        link: null,
        stage: preferInternet ? "internet" : "local",
        offered: false,      // our description is ready to send
        connected: false,
        timer: null,
        spread: null
      };
      att = a;
      self.stage = a.stage;
      setState(blocked >= BLOCKED_AFTER ? "blocked" : "connecting",
               BROKERS[a.first % BROKERS.length].host);
      armTimeout(a);
      openRoute(a);
      // Gathering needs no broker, so it runs while the socket is connecting.
      buildLink(a);
    }

    function closeRoute(r) {
      clearTimeout(r.soft);
      r.broker.close();
    }

    /* Brokers are added one at a time, not all at once: usually the first
     * answers and the rest are never bothered. But a silent one must not cost a
     * whole attempt, which is what taking strict turns used to mean. Every
     * route carries the same offer, so whichever answers first is enough. */
    function openRoute(a) {
      clearTimeout(a.spread);
      if (a.gen !== gen || a.via || a.routes.length >= BROKERS.length) return;
      var index = (a.first + a.routes.length) % BROKERS.length;
      var r = {
        index: index,
        cfg: BROKERS[index],
        broker: Broker(BROKERS[index], function () { return a.myId; }, rid(12)),
        asked: false,
        reoffers: 0,
        soft: null
      };
      a.routes.push(r);
      a.spread = setTimeout(function () { openRoute(a); }, SPREAD_MS);

      r.broker.on("open", function () {
        // The socket can open more than once — it reconnects underneath us —
        // and asking again with the offer we already have is harmless.
        if (a.gen === gen) sendOffer(a, r);
      });

      r.broker.on("id-taken", function () {
        if (a.gen !== gen) return;
        a.myId = "knc-" + rid(10);   // ours to choose; just pick another
      });

      r.broker.on("message", function (msg) {
        if (a.gen !== gen) return;
        var p = msg.payload || {};
        var cid = a.stage === "local" ? connectionId : connectionId + "_i";
        if (p.connectionId && p.connectionId !== cid) return;

        if (msg.type === "ANSWER" && a.link) {
          // Asked through two brokers, answered through two. The first counts.
          if (a.via || !a.offered) return;
          // An answer to the local stage, arriving after we gave up on it.
          var ansOffer = (typeof p.browser === "string" && p.browser.indexOf("kn:") === 0)
            ? p.browser.slice(3)
            : p.offer;
          if (ansOffer && ansOffer !== offerKey(a.link.description())) return;
          var l = a.link;
          a.via = r;
          clearTimeout(a.spread);
          a.routes.forEach(function (x) { clearTimeout(x.soft); });
          if (a.stage === "local") {
            clearTimeout(a.timer);
            a.timer = setTimeout(function () { goInternet(a); }, LOCAL_OPEN_MS);
          } else {
            armTimeout(a, ANSWER_OPEN_MS);
          }
          l.acceptAnswer(p.sdp).catch(function () {
            if (a.gen === gen && a.link === l) fail("answer-rejected");
          });
        } else if (msg.type === "CANDIDATE" && a.link) {
          if (p.candidate) a.link.addCandidate(p.candidate);
        } else if (msg.type === "EXPIRE" || msg.type === "LEAVE") {
          // This broker has never heard of the room. The host may simply be
          // re-registering after its own nap, so ask again here a few times
          // before writing the broker off — and ask the others meanwhile.
          softRetry(a, r);
        }
      });
    }

    /** Stage two. Switch this attempt from local-only ICE to internet ICE. */
    function goInternet(a) {
      if (a.gen !== gen || a.connected || a.stage !== "local") return;
      var old = a.link;
      a.stage = self.stage = "internet";
      a.link = null;           // first, so the old link's close is nobody's news
      a.via = null;
      a.offered = false;
      a.routes.forEach(function (r) {
        r.asked = false;
        r.reoffers = 0;
        r.spent = false;
        clearTimeout(r.soft);
        r.soft = null;
      });
      if (old) old.destroy("retry");
      setState(blocked >= BLOCKED_AFTER ? "blocked" : "connecting", "");
      armTimeout(a);
      buildLink(a);
    }

    function buildLink(a) {
      var wireCid = a.stage === "local" ? connectionId : connectionId + "_i";
      var l = Link({
        initiator: true,
        local: a.stage === "local",
        connectionId: connectionId,
        remote: target,
        onCandidate: function (c) {
          a.routes.forEach(function (r) {
            // Anything gathered before the offer went out is already inside it.
            if (r.asked) r.broker.send("CANDIDATE", target, { candidate: c, connectionId: wireCid, type: "data" });
          });
        }
      });
      a.link = l;

      l.on("open", function () {
        if (a.gen !== gen) return;
        clearTimeout(a.timer);
        a.connected = true;
        attempt = 0;
        blocked = 0;
        if (a.via) {
          brokerIndex = lastGood = a.via.index;
          a.routes.forEach(function (r) { if (r !== a.via) closeRoute(r); });
          a.routes = [a.via];
        }
        setState("connected", a.via ? a.via.cfg.host : "");
        self.emit("open");
        outbox.splice(0).forEach(function (m) { l.send(m); });
      });

      l.on("message", function (data) {
        if (a.gen === gen) self.emit("message", data);
      });

      l.on("close", function (reason) {
        if (a.gen !== gen || a.link !== l) return;
        a.link = null;
        if (stopped) return;
        if (!a.connected && a.stage === "local") { goInternet(a); return; }
        if (a.connected) self.emit("closed", reason);
        // A link that was up and dropped usually comes straight back; a link
        // that never opened has something to work around, so it waits.
        fail(reason, a.connected ? 400 : null);
      });

      l.createOffer()
        .then(function () {
          if (a.gen !== gen || a.link !== l) return;
          // No address of our own to offer: nothing local to try.
          if (a.stage === "local" && l.description().sdp.indexOf("a=candidate:") < 0) {
            goInternet(a);
            return;
          }
          a.offered = true;
          a.routes.forEach(function (r) { if (r.broker.isOpen()) sendOffer(a, r); });
        })
        .catch(function () { if (a.gen === gen && a.link === l) fail("offer-failed"); });
    }

    function sendOffer(a, r) {
      if (!a.offered || !a.link || a.via) return;
      // Read afresh every time: a re-ask made seconds later should carry the
      // relay candidates that had not arrived when the first one left.
      var wireCid = a.stage === "local" ? connectionId : connectionId + "_i";
      r.asked = r.broker.send("OFFER", target, {
        sdp: a.link.description(),
        metadata: { local: a.stage === "local" },
        connectionId: wireCid,
        type: "data",
        label: "kn",
        reliable: true,
        serialization: "json",
        browser: "kn"
      }) || r.asked;
      armTimeout(a);
    }

    /** The host is not on this broker *yet*. Ask again before giving up on it. */
    function softRetry(a, r) {
      // One EXPIRE can come back per message sent, candidates included; they
      // are all the same news, and must not spend the budget between them.
      if (a.via || a.connected || r.soft) return;
      openRoute(a);
      if (r.reoffers >= SOFT_REOFFERS) {
        r.spent = true;
        // A broker that is not even open has no better news coming.
        if (a.routes.every(function (x) { return x.spent || !x.broker.isOpen(); })) fail("no-host");
        return;
      }
      r.reoffers++;
      setState("waiting", r.cfg.host);
      r.soft = setTimeout(function () {
        r.soft = null;
        if (a.gen === gen) sendOffer(a, r);
      }, 900 * r.reoffers + Math.random() * 300);
    }

    function fail(why, immediateMs) {
      if (stopped) return;
      var a = att;
      teardown();
      // A link that worked says its broker works: go straight back to it. Moving
      // on regardless used to send every dropped guest to the other broker, and
      // when that one was dead, to a twelve-second wait.
      if (a && a.connected) brokerIndex = lastGood;
      else brokerIndex++;
      if (a && a.via && !a.connected) blocked++;
      attempt++;

      var wait;
      if (immediateMs != null) {
        wait = immediateMs;
      } else {
        wait = Math.min(20000, 500 * Math.pow(1.6, Math.min(attempt, 8)));
        // A host that is merely re-registering is back within seconds; never
        // sit on a twenty-second timer waiting for someone who already is.
        if (why === "no-host" || why === "timeout") wait = Math.min(wait, 5000);
        // And while the tab is on screen, someone is watching this happen.
        if (!hidden()) wait = Math.min(wait, 6000);
      }
      wait += Math.random() * 400;

      setState(blocked >= BLOCKED_AFTER ? "blocked" : "retrying", why);
      clearTimeout(retryTimer);
      retryTimer = setTimeout(function () {
        retryTimer = null;
        startAttempt();
      }, wait);
    }

    /* Back from the pocket. Anything the page believed about the connection was
     * frozen along with it, so re-establish it by asking rather than trusting:
     * probe a channel that claims to be open, and if it does not answer, start
     * over immediately instead of waiting out a backoff earned while away. */
    function onWake(reason) {
      if (stopped) return;

      var a = att;
      if (a && a.link && a.link.isOpen()) {
        a.routes.forEach(function (r) { r.broker.check(); });
        var l = a.link;
        l.probe(PROBE_MS).then(function (alive) {
          if (stopped || att !== a || a.link !== l) return;
          if (alive) { self.emit("wake", reason); return; }
          attempt = 0;
          brokerIndex = lastGood;
          l.destroy("stale");     // its close handler restarts us straight away
        });
        return;
      }

      // Loading a page fires a wake-up of its own, and so does every tap back
      // into the window. An attempt seconds old by the wall clock has not slept
      // through anything, so restarting it would only throw progress away.
      if (a && reason !== "online" && Date.now() - a.at < YOUNG_MS) return;

      // Mid-handshake or waiting on a retry: neither deserves to survive a nap.
      attempt = 0;
      brokerIndex = lastGood;
      startAttempt();
    }

    self.send = function (obj) {
      if (att && att.link && att.link.isOpen()) return att.link.send(obj);
      outbox.push(obj);
      if (outbox.length > 50) outbox.shift();
      return false;
    };

    self.isOpen = function () { return !!(att && att.link && att.link.isOpen()); };

    self.retryNow = function () {
      if (stopped) return;
      attempt = 0;
      brokerIndex = lastGood;
      startAttempt();
    };

    /** Skip the local stage now and keep future retries on internet ICE. */
    self.useInternet = function () {
      if (stopped) return;
      preferInternet = true;
      if (att && !att.connected && att.stage === "local") {
        goInternet(att);
        return;
      }
      if (!self.isOpen()) {
        attempt = 0;
        brokerIndex = lastGood;
        startAttempt();
      }
    };

    self.stop = function () {
      if (stopped) return;
      stopped = true;
      gen++;
      clearTimeout(retryTimer);
      retryTimer = null;
      teardown();
      if (unwake) { unwake(); unwake = null; }
      setState("stopped");
    };

    if (handlers) {
      Object.keys(handlers).forEach(function (k) { self.on(k, handlers[k]); });
    }

    startAttempt();
    unwake = wakeBus.on(onWake);

    return self;
  }

  KN.net = {
    host: host,
    join: join,
    makeCode: makeCode,
    normalizeCode: normalizeCode,
    peerIdFor: peerIdFor,
    BROKERS: BROKERS
  };
})(typeof window !== "undefined" ? window : globalThis);
