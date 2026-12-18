import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpDir, rm } from './helpers.mjs';
import { parseCss } from '../site-motion.mjs';

const script = path.resolve(import.meta.dirname, '..', 'site-motion.mjs');
const CSS = `/* c */ @keyframes marquee { from { transform: translateX(0) } to { transform: translateX(-50%) } }
@keyframes rise { 0% { opacity: 0; transform: translateY(40px) } 100% { opacity: 1; transform: none } }
@keyframes unused { to { opacity: 0 } }
.ticker__row { animation: marquee 18s linear infinite; }
@media (min-width: 600px) { .hero h1 { animation: rise .8s cubic-bezier(.16,1,.3,1) .1s both; } }
.btn { transition: transform 240ms cubic-bezier(.2,.8,.2,1), background-color 240ms ease; }
.btn:hover { transform: scale(1.04); background: #111; }
body.has-cursor { cursor: none }`;
const HTML = `<html><head><link rel="stylesheet" href="/a.css"><style>.x{transition:opacity .3s ease}</style></head>
<body><video autoplay muted loop src="h.mp4"></video><div data-aos="fade-up"></div><div class="cursor"></div>
<script src="/app.js"></script></body></html>`;
const JS = `import{gsap}from"gsap";gsap.registerPlugin(ScrollTrigger);gsap.to(".a",{duration:1.2,ease:"power3.out"});gsap.to(".b",{duration:1.2,ease:"power3.out"});`;

test('parseCss: keyframes, where they are used, transitions and hovers', () => {
  const c = parseCss(CSS);
  assert.deepEqual(c.keyframes.map((k) => k.name), ['marquee', 'rise', 'unused']);
  assert.deepEqual(c.keyframes[1].properties, ['opacity', 'transform']);
  const m = c.animations.find((a) => a.name === 'marquee');
  assert.deepEqual([m.selector, m.duration_ms, m.easing, m.infinite], ['.ticker__row', 18000, 'linear', true]);
  const r = c.animations.find((a) => a.name === 'rise');
  assert.deepEqual([r.selector, r.duration_ms, r.delay_ms, r.easing], ['.hero h1', 800, 100, 'cubic-bezier(.16,1,.3,1)']);
  assert.deepEqual(c.transitions[0], { selector: '.btn', properties: ['transform', 'background-color'], duration_ms: 240, easing: 'cubic-bezier(.2,.8,.2,1)' });
  assert.equal(c.hovers[0].transform, 'scale(1.04)');
  assert.equal(c.cursorNone, true);
});

test('site-motion scans a page, its CSS and scripts, and ranks candidates in brand.json shape', async () => {
  const d = tmpDir('sitemotion');
  const srv = http.createServer((q, s) => {
    if (q.url === '/a.css') { s.writeHead(200, { 'content-type': 'text/css' }); s.end(CSS); }
    else if (q.url === '/app.js') { s.writeHead(200, { 'content-type': 'text/javascript' }); s.end(JS); }
    else { s.writeHead(200, { 'content-type': 'text/html' }); s.end(HTML); }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const out = await new Promise((res) => { let o = ''; const p = spawn(process.execPath, [script, `http://127.0.0.1:${srv.address().port}/`, '--out', path.join(d, 'site-motion.json')]); p.stdout.on('data', (x) => (o += x)); p.on('close', () => res(o)); });
    assert.match(out, /^ok site-motion: \d+ candidates \(\d high\), 3 keyframes, libraries: GSAP, GSAP ScrollTrigger/, out);
    const r = JSON.parse(fs.readFileSync(path.join(d, 'site-motion.json'), 'utf8'));
    assert.ok(r.libraries.includes('AOS'));
    assert.deepEqual(r.eases.js[0], { value: 'power3.out', count: 2 });
    assert.equal(r.transitions.count, 2);
    const ids = r.site_motion.map((x) => x.id);
    for (const id of ['hero-video', 'kf-marquee', 'scroll-reveal', 'kf-rise', 'cursor', 'hover-1']) assert.ok(ids.includes(id), id);
    assert.ok(!ids.includes('kf-unused'), 'keyframes nobody uses are not candidates');
    const impacts = r.site_motion.map((x) => x.impact);
    assert.deepEqual(impacts, [...impacts].sort((a, b) => ['high', 'medium', 'low'].indexOf(a) - ['high', 'medium', 'low'].indexOf(b)), 'strongest first');
    const mq = r.site_motion.find((x) => x.id === 'kf-marquee');
    assert.deepEqual([mq.impact, mq.trigger, mq.duration_ms, mq.easing, mq.where.selector], ['high', 'loop', 18000, 'linear', '.ticker__row']);
    assert.match(mq.recreate, /two copies end to end/);
    for (const c of r.site_motion) for (const k of ['id', 'what', 'where', 'trigger', 'properties', 'impact', 'recreate']) assert.ok(c[k] != null, `${c.id}.${k}`);
  } finally { srv.close(); rm(d); }
});
