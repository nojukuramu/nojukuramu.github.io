#!/usr/bin/env node
/* cuts.mjs — every movement of a person cut short by every other: node tools/cuts.mjs
 * pose() is asked for A, then in the middle of it for B, and the furthest any limb turns in one frame is written down. A sixtieth of a second
 * is no time at all: past a radian and a half in it is not a movement, it is a limb that was there and is now here. Before inertia.js the worst was 3.0,
 * and 723 of 2,520 went over half a radian. The browser and the server are tools/e2e.js's; nothing is drawn, so it takes half a minute. */
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module"; import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright"), root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), TYPES = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp" };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html"; const f = path.join(root, p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); }).listen(0);
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 320, height: 200 } }); let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? "  ok " : "  FAIL ") + m); };
await p.goto(`http://localhost:${srv.address().port}/?nosw`); await p.waitForFunction("window.TMB && !document.getElementById('loading')", null, { timeout: 60000 }); await p.evaluate(() => { TMB.S.byHand = true; });
const r = await p.evaluate(async()=>{const P=await import('./js/pose.js'),PE=await import('./js/people.js'),M=await import('./js/moves.js');await M.load();const mk=()=>{const f=PE.makeFigure({body:.6,skin:1,hair:2,hairCol:2,eye:2,tall:1},{});return f};

    const act=(k,time)=>({mk:()=>({act:{k,t:0,time}}),step:(s,dt)=>{if(s.act){s.act.t+=dt/time;if(s.act.t>=1)s.act=null}}}),con=(o)=>({mk:()=>Object.assign({},o),step(){}}),foot=(k,time,foot,m,v0)=>({mk:()=>({speed:v0,act:{k,t:0,time,foot,m}}),step:(s,dt)=>{if(s.act){const u=s.act.t+=dt/time;s.speed=m?(u>.1&&u<.5?Math.sin((u-.1)/.4*Math.PI)*m*1.57/(.4*time):1):Math.max(0,s.speed-dt*45);if(u>=1)s.act=null}}});

    const A={idle:con({speed:0}),run:con({speed:6}),slashR:act('slashR',.45),slashL:act('slashL',.45),over:act('over',.55),thrust:act('thrust',.45),spin:act('spin',.6),rush:act('rush',.4),reap:act('reap',.6),rise:act('rise',.45),sweep:act('sweep',.45),plunge:act('plunge',.6),planted:foot('slashL',.4,'plant',0,5.4),stepped:foot('slashR',.4,'step',.75,5.4),lunged:foot('thrust',.45,'lunge',1.35,3),rooted:foot('over',.55,'root',0,7),turned_:foot('spin',.42,'turn',1,4),beat:con({beat:true}),parry:{mk:()=>({parry:0}),step:(s,dt)=>{s.parry=Math.min(1,s.parry+dt/.42)}},turned:{mk:()=>({turned:1}),step:(s,dt)=>{s.turned=Math.max(0,s.turned-dt/.35)}},cast:act('cast',.42),aim:con({aiming:true}),charge:con({charge:.6}),dash:con({dash:true,speed:20}),slide:con({slide:true,speed:9}),air:con({ground:false,vy:4,speed:5}),hit:{mk:()=>({stagger:1}),step:(s,dt)=>{s.stagger=Math.max(0,s.stagger-dt*2.5)}},sit:con({sit:true}),swim:con({swim:true,speed:3}),talk:con({talk:true}),dead:{mk:()=>({dead:0}),step:(s,dt)=>{s.dead+=dt}},glide:con({glide:true,ground:false,speed:8}),bow:con({bow:.7}),climb:con({climb:true}),drink:{mk:()=>({speed:6,over:{k:'drink',t:0}}),step:(s,dt)=>{s.over.t=Math.min(1,s.over.t+dt/.9)}},ice:con({frozen:true})};

    const { BLOWS } = await import("./js/combos.js");
    for (const key of ["whirl", "moulinet"]) A[key] = act(key, BLOWS[key].time);
    const base={fwd:1,ground:true,vy:0,aim:0,wind:0,speed:0};const N=17,q0=new Float32Array(N*4);const ang=(b,i)=>{const q=b.quaternion,o=i*4;return 2*Math.acos(Math.min(1,Math.abs(q.x*q0[o]+q.y*q0[o+1]+q.z*q0[o+2]+q.w*q0[o+3])))};
const out=[];let nan=0;
    for(const hold of ['sword','spear',null]){for(const a in A)for(const b in A){if(a==='dead')continue;for(const at of [.1,.24]){const f=mk();const o={hold};let s=Object.assign({},base,o),dt=1/60;const go=(st)=>P.pose(f,st,dt);for(let i=0;i<30;i++)go(s);let e=Object.assign({},base,o,A[a].mk());for(let t=0;t<at;t+=dt){go(e);A[a].step(e,dt)}for(let i=0;i<N;i++)f.bones[i].quaternion.toArray(q0,i*4);e=Object.assign({},base,o,A[b].mk());let w=0,wi=0;for(let j=0;j<2;j++){go(e);A[b].step(e,dt);for(let i=0;i<N;i++){const d=ang(f.bones[i],i);if(!(d>=0))nan++;if(d>w){w=d;wi=i}f.bones[i].quaternion.toArray(q0,i*4)}}out.push([w,hold+' '+a+'>'+b+' @'+at+' bone '+wi]);f.dispose()}}}
out.sort((x,y)=>y[0]-x[0]);const mean=out.reduce((s,x)=>s+x[0],0)/out.length;return { n: out.length, nan, mean, big: out.filter((x) => x[0] > 0.5).length, worst: out.slice(0, 8) }});
for (const [w, k] of r.worst) console.log("     " + w.toFixed(2) + "  " + k);
ok(r.nan === 0, "every angle is a number"); ok(r.worst[0][0] < 1.5, "no limb jumps: at worst " + r.worst[0][0].toFixed(2) + " radians in a frame, of " + r.n + " cuts"); ok(r.big / r.n < 0.16, "and few go far: " + r.big + " over half a radian, " + r.mean.toFixed(3) + " on the whole");
// Follow the rendered pelvis through each revolution, including wraparound.
for (const [key, turns, beats, missed] of await p.evaluate(async () => {
  const { BLOWS } = await import("./js/combos.js"), PE = await import("./js/people.js"), { pose } = await import("./js/pose.js");
  const out = [];
  for (const [key, hold] of [["whirl", "greatsword"], ["moulinet", "glaive"]]) {
    const { time, beats, foot } = BLOWS[key], dt = 1 / 60, f = PE.makeFigure(PE.defaultLook(), {});
    const state = { hold, speed: 0, ground: true, fwd: 1 }, v = f.root.position.clone();
    const yaw = () => { v.set(0, 0, -1).applyQuaternion(f.bones[0].quaternion); return Math.atan2(-v.x, -v.z); };
    for (let i = 0; i < 30; i++) pose(f, state, dt);
    let last = yaw(), angle = 0, missed = 0, hit = 0;
    for (let i = 0; i * dt < time; i++) {
      const t = i * dt / time;
      pose(f, { ...state, act: { k: key, time, t, foot } }, dt);
      const now = yaw(), delta = now - last;
      angle += Math.atan2(Math.sin(delta), Math.cos(delta)); last = now;
      if (t >= beats[hit]) {
        hit++;
        if (Math.abs(angle - 2 * Math.PI * hit) > Math.PI / 2) missed++;
      }
    }
    out.push([key, angle / (2 * Math.PI), beats.length, missed]);
    f.dispose();
  }
  return out;
})) ok(!missed && Math.abs(turns - beats) < 0.2, key + " makes " + turns.toFixed(2) + " turns for " + beats + " strikes, " + missed + " off beat");
await b.close(); srv.close(); process.exit(bad ? 1 : 0);
