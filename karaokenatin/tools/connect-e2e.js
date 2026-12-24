/* tools/connect-e2e.js — a phone reaching the host when the network is unhelpful.
 *
 * The other suites give the room one healthy broker and a direct path. Real
 * rooms have a broker that has quietly died and a phone on mobile data. Each
 * check here stands for a way joining used to stall or never finish:
 *
 *   - the first broker accepts connections and then says nothing
 *   - a dropped link going to the dead broker instead of the one that worked
 *   - the same offer arriving through two brokers and breaking its own link
 *   - a phone on the same Wi-Fi, which should need no server at all
 *   - a local stage that fails, which must hand over to the internet by itself
 *   - no direct path at all, so everything has to go through a relay
 *   - no path whatsoever, which has to be said rather than spun on
 *   - a host whose broker keeps hanging up on it
 *   - a taken code on the only broker that is up
 *
 * The relay is routecast's stand-in TURN server, borrowed rather than copied.
 *
 * Run: node tools/connect-e2e.js   (needs playwright)
 */
"use strict";

const http = require("http");
const net = require("net");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const broker = require("./broker");
const turn = require("../../routecast/tools/turn");

const ROOT = path.resolve(__dirname, "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript" };
let failures = 0;

function check(name, ok, extra) {
  console.log((ok ? "  ok   " : "  FAIL ") + name + (extra === undefined ? "" : "  → " + extra));
  if (!ok) failures++;
}

function listen(server) {
  return new Promise((r) => server.listen(0, "127.0.0.1", () => r(server.address().port)));
}

/* Only the transport is under test, so the page is peer.js and nothing else. */
const site = http.createServer((req, res) => {
  const rel = req.url.split("?")[0].slice(1);
  if (rel !== "js/peer.js") { res.writeHead(200, { "Content-Type": "text/html" }).end("<!doctype html><title>t</title>"); return; }
  res.writeHead(200, { "Content-Type": TYPES[".js"] });
  fs.createReadStream(path.join(ROOT, rel)).pipe(res);
});

async function main() {
  const sitePort = await listen(site);
  const deadPort = await listen(net.createServer((s) => s.on("error", () => {})));
  const A = await broker.start(0);
  const B = await broker.start(0);
  const relay = await turn.start({ port: 0 });
  const at = (port) => ({ host: "127.0.0.1", port, path: "/", key: "peerjs" });
  const browser = await chromium.launch({
    args: ["--disable-features=WebRtcHideLocalIpsWithMdns", "--no-sandbox"]
  });

  async function page(brokers, ice) {
    const p = await (await browser.newContext()).newPage();
    p.on("pageerror", (e) => check("no page errors", false, e.message));
    await p.addInitScript(([b, i]) => { window.KN_BROKERS = b; window.KN_ICE = i; }, [brokers, ice || { iceServers: [] }]);
    await p.goto(`http://127.0.0.1:${sitePort}/`);
    await p.addScriptTag({ url: "/js/peer.js" });
    return p;
  }
  const hostRoom = (p, code) => p.evaluate((c) => {
    window.opens = 0; window.got = [];
    window.h = KN.net.host(c, { on: {
      "guest-open": () => window.opens++,
      "guest-message": (l, d) => window.got.push(d.n)
    } });
  }, code);
  const joinRoom = (p, code) => p.evaluate((c) => {
    window.states = []; window.t0 = performance.now();
    window.g = KN.net.join(c, {
      state: (s) => window.states.push(s),
      open: () => { window.took = Math.round(performance.now() - window.t0); }
    });
  }, code);
  const up = (p, ms) => p.waitForFunction(() => window.g.isOpen(), null, { timeout: ms })
    .then(() => true, () => false);

  async function deadBroker() {
    const brokers = [at(deadPort), at(A.port)];
    const h = await page(brokers), g = await page(brokers);
    await hostRoom(h, "DEADAA");
    await h.waitForFunction(() => window.h.onlineBrokers() === 1);
    await joinRoom(g, "DEADAA");
    const ok = await up(g, 20000);
    const took = await g.evaluate(() => window.took);
    check("a silent first broker costs seconds, not an attempt", ok && took < 6000, took + "ms");

    await g.evaluate(() => { window.t0 = performance.now(); window.took = 0; });
    await h.evaluate(() => window.h.guests().forEach((l) => l.destroy("test")));
    await g.waitForFunction(() => window.took > 0, null, { timeout: 20000 }).catch(() => {});
    const back = await g.evaluate(() => window.took);
    check("a dropped link goes back to the broker that worked", back > 0 && back < 2500, back + "ms");
  }

  async function twoBrokers() {
    const brokers = [at(A.port), at(B.port)];
    const h = await page(brokers), g = await page(brokers);
    await hostRoom(h, "TWICEE");
    await h.waitForFunction(() => window.h.onlineBrokers() === 2);
    // Lose the first answer in the post, so the second has to be asked too
    // and the host hears one offer twice.
    await h.evaluate(() => {
      const send = WebSocket.prototype.send;
      window.answers = 0;
      WebSocket.prototype.send = function (d) {
        if (d.includes('"ANSWER"') && window.answers++ === 0) return;
        return send.call(this, d);
      };
    });
    await joinRoom(g, "TWICEE");
    const ok = await up(g, 10000);
    await g.evaluate(() => window.g.send({ n: 7 }));
    await h.waitForFunction(() => window.got.includes(7), null, { timeout: 3000 }).catch(() => {});
    const s = await h.evaluate(() => ({ opens: window.opens, got: window.got, answers: window.answers }));
    const states = await g.evaluate(() => window.states);
    check("one offer through two brokers makes one working link",
      ok && s.opens === 1 && s.got[0] === 7 && s.answers === 2 && !states.includes("retrying"),
      JSON.stringify({ s, states }));
  }

  async function relayed() {
    const ice = {
      iceTransportPolicy: "relay",
iceServers: [relay.iceServer]
    };
    const h = await page([at(A.port)], ice), g = await page([at(A.port)], ice);
    await hostRoom(h, "RELAYY");
    await h.waitForFunction(() => window.h.onlineBrokers() === 1);
    await joinRoom(g, "RELAYY");
    check("with no direct path the relay carries the room", await up(g, 15000), await g.evaluate(() => window.took) + "ms");
  }

  async function stages() {
    const near = await turn.start({ port: 0 }), far = await turn.start({ port: 0 });
    const via = (t, only) => ({ iceServers: [t.iceServer], iceTransportPolicy: only ? "relay" : "all" });

    let h = await page([at(A.port)], via(near)), g = await page([at(A.port)], via(near));
    await hostRoom(h, "NEARRR");
    await h.waitForFunction(() => window.h.onlineBrokers() === 1);
    await joinRoom(g, "NEARRR");
    let ok = await up(g, 10000);
    let stage = await g.evaluate(() => window.g.stage);
    check("on one network the link is local and no server is used",
      ok && stage === "local" && near.stats.allocations === 0, stage + ", " + await g.evaluate(() => window.took) + "ms");

    // This host has no local address to give, so stage one cannot succeed.
    h = await page([at(A.port)], via(far, true)); g = await page([at(A.port)], via(far));
    await hostRoom(h, "FARRRR");
    await h.waitForFunction(() => window.h.onlineBrokers() === 1);
    await joinRoom(g, "FARRRR");
    ok = await up(g, 15000);
    const s = await g.evaluate(() => ({ stage: window.g.stage, took: window.took, states: window.states }));
    check("when local fails the internet takes over in the same attempt",
      ok && s.stage === "internet" && s.took < 6000 && !s.states.includes("retrying"), JSON.stringify(s));
    await g.evaluate(() => window.g.send({ n: 9 }));
    check("and that link carries messages",
      await h.waitForFunction(() => window.got.includes(9), null, { timeout: 3000 }).then(() => true, () => false));
  }

  async function noPath() {
    const ice = { iceTransportPolicy: "relay", iceServers: [] };
    const h = await page([at(B.port)], ice), g = await page([at(B.port)], ice);
    await hostRoom(h, "BLOCKD");
    await h.waitForFunction(() => window.h.onlineBrokers() === 1);
    await joinRoom(g, "BLOCKD");
    const said = await g.waitForFunction(() => window.states.includes("blocked"), null, { timeout: 45000 }).then(() => true, () => false);
    check("a network with no path is reported as blocked", said);
  }

  async function steadyHost() {
    const h = await page([at(B.port)]);
    await hostRoom(h, "STEADY");
    await h.waitForFunction(() => window.h.onlineBrokers() === 1);
    const first = B.peers.get("kn-steady").socket;
    await h.waitForTimeout(32000);             // every periodic message, at least once
    const now = B.peers.get("kn-steady");
    check("an idle host keeps the one socket it opened", !!now && now.socket === first);
  }

  async function takenCode() {
    A.peers.set("kn-takenn", { socket: { write() {}, destroy() {}, end() {} }, token: "somebody-else" });
    const h = await page([at(A.port), at(deadPort)]);
    await h.evaluate(() => { window.h = KN.net.host("TAKENN", { on: { "code-taken": () => { window.taken = true; } } }); });
    const told = await h.waitForFunction(() => window.taken, null, { timeout: 20000 }).then(() => true, () => false);
    check("a taken code is given up even when the other broker is dead", told);
  }

  await Promise.all([deadBroker(), twoBrokers(), relayed(), stages(), noPath(), steadyHost(), takenCode()]);
  await browser.close();
  process.exit(failures ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
