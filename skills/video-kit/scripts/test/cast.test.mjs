import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { tmpDir, rm } from './helpers.mjs';
import { castName, idFor, rankCandidates, rewriteUrls, staticElement, staticRules, notesFor, candidateEntry, findChrome } from '../site-source.mjs';
import { exportedLiteral, castEntry, hexColours } from '../check-cast.mjs';
import { castSection, castLine } from '../scene-pack.mjs';
import { castLint } from '../shots-lint.mjs';
import { castDeps, castImports, syncCustom } from '../../remotion/custom-scenes.mjs';

const scripts = path.resolve(import.meta.dirname, '..');
const run = (...a) => spawnSync(process.execPath, a, { encoding: 'utf8' });
const runAsync = (args) => new Promise((res) => { const p = spawn(process.execPath, args); let out = ''; p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d)); p.on('close', (code) => res({ code, out })); });

test('castName and idFor give readable names from the page', () => {
  assert.equal(castName('device-tilt'), 'DeviceTilt');
  assert.equal(castName('3d-card'), 'Cast3dCard');
  assert.equal(idFor({ cls: 'flex w-full device js-x', tag: 'div', role: 'hero' }), 'device');
  assert.equal(idFor({ cls: 'css-1x2y3z sc-abcde', tag: 'div', role: 'hero' }), 'hero');
  assert.equal(idFor({ cls: 'nav__brand', tag: 'a', role: 'logo' }), 'logo');
  assert.equal(idFor({ pickId: 'Pricing Card', cls: 'x' }), 'pricing-card');
});

test('rankCandidates merges a wrapper and its object, folds parts into the whole, keeps picks and caps the list', () => {
  const motion = [{ id: 'kf-idle', impact: 'high' }, { id: 'device-tilt', impact: 'high' }, { id: 'kf-boot', impact: 'medium' }];
  const found = [
    { idx: 0, role: 'motion', motion: 'kf-idle', tag: 'div', cls: 'idle', rect: [0, 0, 360, 640], kind: 'html', contains: [1, 2] },
    { idx: 1, role: 'motion', motion: 'device-tilt', tag: 'div', cls: 'device', rect: [0, 0, 350, 638], kind: 'html', contains: [2] },
    { idx: 1, role: 'hero', tag: 'div', cls: 'device', rect: [0, 0, 350, 638], kind: 'html', contains: [2] },
    { idx: 2, role: 'motion', motion: 'kf-boot', tag: 'div', cls: 'dev-lcd', rect: [20, 20, 300, 260], kind: 'html', contains: [] },
    { idx: 3, role: 'logo', tag: 'a', cls: 'brand', rect: [0, 0, 120, 40], kind: 'html', contains: [] },
    { idx: 4, role: 'card', tag: 'article', cls: 'card', rect: [0, 900, 300, 200], kind: 'html', contains: [] },
  ];
  const r = rankCandidates(found, { motion });
  assert.deepEqual(r.map((c) => c.id), ['device', 'logo', 'card']);
  assert.deepEqual([...r[0].motion].sort(), ['device-tilt', 'kf-boot', 'kf-idle'], 'the wrapper\'s and the screen\'s motion join the device');
  // a pick inside a kept object stays its own object
  const picked = rankCandidates([...found, { idx: 2, role: 'pick', pickId: 'screen', tag: 'div', cls: 'dev-lcd', rect: [20, 20, 300, 260], kind: 'html', contains: [] }], { motion });
  assert.equal(picked[0].id, 'screen');
  assert.equal(rankCandidates(found, { motion, max: 2 }).length, 2);
  const canvas = rankCandidates([{ idx: 0, role: 'hero', tag: 'canvas', cls: 'scene', rect: [0, 0, 800, 600], kind: 'canvas', contains: [] }]);
  assert.equal(candidateEntry(canvas[0]).kind, 'canvas');
  assert.deepEqual(candidateEntry({ ...r[0], what: 'the console' }), { id: 'device', name: 'Device', what: 'the console', kind: 'html', source_dir: 'refs/source/device', size: [350, 638], motion: r[0].motion, texts: [], selector: null });
});

test('static helpers: an element by a simple selector, the rules that name its classes, URL rewriting, notes', () => {
  const html = '<body><div class="hero"><div class="device big" id="d"><span class="lcd">Hi <b>there</b></span><img src="/a.png"></div><div class="device">2</div></div></body>';
  assert.equal(staticElement(html, '.device.big').html, '<div class="device big" id="d"><span class="lcd">Hi <b>there</b></span><img src="/a.png"></div>');
  assert.ok(staticElement(html, '.hero .device').html.startsWith('<div class="device big"'));
  assert.equal(staticElement(html, '.nope'), null);
  const css = '.device{border-radius:16px} .device-link{color:red} @media (min-width:600px){.lcd{animation:boot .4s}} @keyframes boot{from{opacity:0}to{opacity:1}} @keyframes other{}';
  const r = staticRules(css, staticElement(html, '.device.big').html);
  assert.match(r, /\.device \{border-radius:16px\}|\.device\{border-radius:16px\}/);
  assert.doesNotMatch(r, /device-link/);
  assert.match(r, /@media \(min-width:600px\) \{ \.lcd \{animation:boot \.4s\} \}/);
  assert.match(r, /@keyframes boot/);
  assert.doesNotMatch(r, /other/);
  assert.equal(rewriteUrls('url(https://x.test/a.png) https://x.test/a.png2', new Map([['https://x.test/a.png', 'assets/a.png'], ['https://x.test/a.png2', 'assets/a-2.png']])), 'url(assets/a.png) assets/a-2.png');
  const n = notesFor({ id: 'device', what: 'the console', kind: 'html', rect: [0, 0, 350, 638], motion: ['kf-idle'], texts: ['Press start'], selector: '.device' }, { url: 'https://x.test', motion: [{ id: 'kf-idle', impact: 'high', what: 'bobs', duration_ms: 7000 }] });
  for (const re of [/^# device: the console/, /`Device`/, /`kf-idle` \(high\): bobs/, /"Press start"/, /350 x 638 px/]) assert.match(n, re);
});

const PAGE = `<!doctype html><html><head><link rel="stylesheet" href="/s.css"><style>.btn:hover{transform:scale(1.04)}</style></head><body>
<header><a class="brand" href="/"><svg width="120" height="32" viewBox="0 0 120 32"><rect width="120" height="32" rx="6" fill="#6b4eff"/></svg></a></header>
<main><div class="stage"><div class="device"><div class="screen"><p class="greet">Press start</p><img src="/face.png" width="80" height="80"></div><button class="btn">Play</button></div></div>
<section class="grid"><article class="card"><h3>One</h3></article><article class="card"><h3>Two</h3></article><article class="card"><h3>Three</h3></article></section></main></body></html>`;
const CSS = `:root{--shell:#d3cfc7;--ink:#2f3317}
body{margin:0;font-family:sans-serif}
.stage{perspective:1400px;padding:40px}
.device{width:360px;height:600px;background:var(--shell);border-radius:16px 16px 84px 16px;animation:bob 7s steps(13,end) infinite;color:var(--ink)}
.screen{margin:20px;height:260px;background:#aaa82c;border-radius:8px}
.greet{font-size:14px;letter-spacing:2px}
@keyframes bob{50%{transform:translateY(-8px)}}
.card{width:300px;height:200px;border-radius:12px;box-shadow:0 4px 20px rgba(0,0,0,.2);display:inline-block;margin:10px}`;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

async function withSite(fn) {
  const srv = http.createServer((q, s) => {
    if (q.url === '/s.css') { s.writeHead(200, { 'content-type': 'text/css' }); s.end(CSS); }
    else if (q.url === '/face.png') { s.writeHead(200, { 'content-type': 'image/png' }); s.end(PNG); }
    else { s.writeHead(200, { 'content-type': 'text/html' }); s.end(PAGE); }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try { return await fn(`http://127.0.0.1:${srv.address().port}/`); } finally { srv.close(); }
}
const BRAND = { name: 'Acme', colors: [{ name: 'Violet', hex: '#6b4eff' }], site_motion: [{ id: 'kf-bob', impact: 'high', what: 'the console bobs', where: { selector: '.device' }, duration_ms: 7000, easing: 'steps(13,end)' }] };

test('site-source, static pass: element, author rules, assets, notes, cast_candidates merged into brand.json', async () => {
  const d = tmpDir('sitesource-static');
  try {
    fs.writeFileSync(path.join(d, 'brand.json'), JSON.stringify(BRAND));
    const r = await withSite((url) => runAsync([path.join(scripts, 'site-source.mjs'), url, '--brand-dir', d, '--static', '--budget', '20']));
    assert.match(r.out, /^ok site-source: 1 object \(device:html\), static/, r.out);
    const dir = path.join(d, 'refs', 'source', 'device');
    assert.match(fs.readFileSync(path.join(dir, 'element.html'), 'utf8'), /<img src="assets\/face\.png"/);
    const css = fs.readFileSync(path.join(dir, 'styles.css'), 'utf8');
    assert.match(css, /\.device ?\{width:360px/);
    assert.match(css, /@keyframes bob/);
    assert.ok(fs.existsSync(path.join(dir, 'assets', 'face.png')));
    assert.match(fs.readFileSync(path.join(dir, 'notes.md'), 'utf8'), /"Press start"[\s\S]*"Play"/);
    const b = JSON.parse(fs.readFileSync(path.join(d, 'brand.json'), 'utf8'));
    assert.equal(b.name, 'Acme', 'the rest of brand.json is kept');
    assert.deepEqual(b.cast_candidates.map((c) => [c.id, c.name, c.motion.join(), c.source_dir]), [['device', 'Device', 'kf-bob', 'refs/source/device']]);
  } finally { rm(d); }
});

test('site-source, browser pass: markup tagged data-cs, matched rules with variables and keyframes, computed style, screenshot', { skip: !findChrome() && 'no Chrome on this machine' }, async () => {
  const d = tmpDir('sitesource-browser');
  const P = tmpDir('sitesource-proj');
  try {
    fs.writeFileSync(path.join(d, 'brand.json'), JSON.stringify(BRAND));
    fs.writeFileSync(path.join(P, 'brief.json'), '{}');
    fs.writeFileSync(path.join(P, 'brand.json'), JSON.stringify(BRAND));
    const r = await withSite((url) => runAsync([path.join(scripts, 'site-source.mjs'), url, '--brand-dir', d, '--project', P, '--budget', '40']));
    assert.match(r.out, /^ok site-source: \d objects? \(.*device:html.*\), browser.*cast_candidates in 2 brand\.json/, r.out);
    const dir = path.join(d, 'refs', 'source', 'device');
    const html = fs.readFileSync(path.join(dir, 'element.html'), 'utf8');
    assert.match(html, /^<div class="device" data-cs="c0">/);
    assert.match(html, /src="assets\/face\.png"/);
    const css = fs.readFileSync(path.join(dir, 'styles.css'), 'utf8');
    assert.match(css, /--shell: ?#d3cfc7/);
    assert.match(css, /\.device \{[^}]*animation/);
    assert.match(css, /@keyframes bob/);
    assert.match(fs.readFileSync(path.join(dir, 'computed.css'), 'utf8'), /\[data-cs="c0"\] \{[^}]*width: 360px/);
    assert.ok(fs.statSync(path.join(dir, 'shot.png')).size > 100);
    assert.match(fs.readFileSync(path.join(dir, 'notes.md'), 'utf8'), /perspective: 1400px/);
    const idx = JSON.parse(fs.readFileSync(path.join(P, 'site-source.json'), 'utf8'));
    const dev = idx.cast_candidates.find((c) => c.id === 'device');
    assert.deepEqual([dev.motion, dev.size, dev.source_abs], [['kf-bob'], [360, 600], dir]);
    assert.ok(idx.cast_candidates.some((c) => c.id === 'logo'), 'the logo lockup');
    assert.ok(JSON.parse(fs.readFileSync(path.join(P, 'brand.json'), 'utf8')).cast_candidates.length >= 2);
  } finally { rm(d); rm(P); }
});

const COMPONENT = `import { useTokens } from "@kit/toolkit";
export const cast = {
  name: "Device", source: "device", what: "the handheld console, drawn from the site's own markup", size: [360, 600],
  site_motion: ["kf-bob"],
  props: {
    tilt: { type: "number 0..1", meaning: "0 faces the viewer, 1 is the site's resting turn", default: 1 },
    screenOn: { type: "number 0..1", meaning: "the screen powering on" },
    greeting: { type: "text", role: "ui", site_value: "Press start", meaning: "the line on the screen" },
  },
};
export default function Device({ tilt = 1, screenOn = 1, greeting }: { tilt?: number; screenOn?: number; greeting?: string }) {
  const t = useTokens();
  return <div style={{ width: 360, height: 600, background: "#d3cfc7", transform: \`rotateY(\${-32 * tilt}deg)\` }}><p style={{ opacity: screenOn, color: t.fg }}>{greeting}</p></div>;
}
`;

test('check-cast: the description is data, text props need a role, brand colours come from the tokens', () => {
  const meta = exportedLiteral(COMPONENT, 'cast');
  assert.deepEqual(meta.size, [360, 600]);
  assert.throws(() => exportedLiteral('export const cast = { a: () => 1 };', 'cast'), /plain data/);
  assert.equal(exportedLiteral('export const other = {};', 'cast'), null);
  const { problems, entry } = castEntry(meta, { name: 'Device', file: 'custom/cast/Device.tsx' });
  assert.deepEqual(problems, []);
  assert.equal(entry.import, 'import Device from "../cast/Device";');
  assert.deepEqual(entry.text_props, [{ prop: 'greeting', role: 'ui', site_value: 'Press start' }]);
  assert.match(castEntry({ ...meta, props: { label: { type: 'text', meaning: 'x' } } }, { name: 'Device' }).problems.join(), /give it a role/);
  assert.match(castEntry({ what: 'x', props: {} }, { name: 'Device' }).problems.join(), /cast\.size/);
  assert.deepEqual(hexColours(COMPONENT + 'const a = "#6B4EFF";', { colors: [{ hex: '#6b4eff' }] }), { brand: ['#6B4EFF'], other: ['#d3cfc7'] });
});

test('check-cast CLI: a pass goes into cast.json, typed words and brand hex fail, --give-up sets it aside', () => {
  const P = tmpDir('checkcast');
  try {
    fs.mkdirSync(path.join(P, 'custom', 'cast'), { recursive: true });
    fs.writeFileSync(path.join(P, 'brief.json'), '{}');
    fs.writeFileSync(path.join(P, 'brand.json'), JSON.stringify({ colors: [{ name: 'Violet', hex: '#6b4eff' }] }));
    const f = path.join(P, 'custom', 'cast', 'Device.tsx');
    fs.writeFileSync(f, COMPONENT);
    const ok = run(path.join(scripts, 'check-cast.mjs'), P, 'Device');
    assert.match(ok.stdout, /^ok check-cast: Device .*3 props \(1 text\), in cast\.json; warning: colours not in the brand \(#d3cfc7\)/, ok.stdout + ok.stderr);
    const doc = JSON.parse(fs.readFileSync(path.join(P, 'cast.json'), 'utf8'));
    assert.deepEqual(doc.members.map((m) => [m.name, m.file, m.size.join('x'), m.site_motion.join()]), [['Device', path.join('custom', 'cast', 'Device.tsx'), '360x600', 'kf-bob']]);
    fs.writeFileSync(f, COMPONENT.replace('{greeting}</p>', '{greeting} Press start</p>'));
    assert.match(run(path.join(scripts, 'check-cast.mjs'), P, 'Device').stdout, /^error: check-cast: Device: words typed into the component/);
    fs.writeFileSync(f, COMPONENT.replace('#d3cfc7', '#6B4EFF'));
    assert.match(run(path.join(scripts, 'check-cast.mjs'), P, 'Device').stdout, /^error: check-cast: Device: the brand's colours typed as hex \(#6B4EFF\)/);
    assert.match(run(path.join(scripts, 'check-cast.mjs'), P, 'Device', '--give-up').stdout, /^ok check-cast: Device set aside/);
    assert.ok(!fs.existsSync(f) && fs.existsSync(path.join(P, 'logs', 'cast-Device.broken.tsx')));
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(P, 'cast.json'), 'utf8')).members, []);
  } finally { rm(P); }
});

test('engine: a cast file changes only the hashes of the scenes that import it (directly or through a shared file)', () => {
  const P = tmpDir('casthash');
  try {
    const c = (f, s) => { fs.mkdirSync(path.dirname(path.join(P, 'custom', f)), { recursive: true }); fs.writeFileSync(path.join(P, 'custom', f), s); };
    c('cast/Device.tsx', 'export default function Device() { return null; }\n');
    c('cast/Card.tsx', 'import Device from "./Device";\nexport default function Card() { return Device(); }\n');
    c('parts.tsx', 'export { default as Card } from "./cast/Card";\n');
    c('scenes/a.tsx', 'import Device from "../cast/Device";\nexport default function A() { return Device(); }\n');
    c('scenes/b.tsx', 'export default function B() { return null; }\n');
    c('scenes/c.tsx', 'import { Card } from "../parts";\nexport default function C() { return Card(); }\n');
    const castDir = path.join(P, 'custom', 'cast');
    assert.deepEqual(castDeps(path.join(P, 'custom', 'scenes', 'c.tsx'), castDir).map((f) => path.basename(f)), ['Card.tsx', 'Device.tsx']);
    assert.deepEqual(castImports('import Device from "../cast/Device";\nimport x from "./y";'), ['Device']);
    const h1 = syncCustom(P).scenes;
    assert.deepEqual(h1.a.cast, ['Device']);
    c('cast/Device.tsx', 'export default function Device() { return 1 as any; }\n');
    const h2 = syncCustom(P).scenes;
    assert.notEqual(h2.a.hash, h1.a.hash);
    assert.notEqual(h2.c.hash, h1.c.hash, 'through the shared file and the other cast file');
    assert.equal(h2.b.hash, h1.b.hash, 'a scene without the cast keeps its cached segment');
    c('cast/New.tsx', 'export default function New() { return null; }\n');
    assert.equal(syncCustom(P).scenes.b.hash, h1.b.hash, 'a cast file landing late does not re-render the film');
  } finally { rm(P); }
});

test('the pack lists the cast with import lines and props; a shot names its members, built or not; the lint checks names', () => {
  const members = [{ name: 'Device', import: 'import Device from "../cast/Device";', what: 'the handheld console.', size: [360, 600], site_motion: ['kf-bob'], props: { tilt: { type: 'number 0..1', meaning: 'the turn', default: 1 }, greeting: { type: 'text', role: 'ui', site_value: 'Press start', meaning: 'the line' } }, text_props: [{ prop: 'greeting', role: 'ui' }] }];
  const sec = castSection(members);
  for (const re of [/## The cast/, /never draw it again/, /`import Device from "\.\.\/cast\/Device";` Natural size 360 x 600 px; site motion `kf-bob`/, /\| `tilt` \| number 0\.\.1 \| the turn \(default 1\) \|/, /\(role ui, on the site: "Press start"\)/]) assert.match(sec, re);
  assert.equal(castSection([]), '');
  const line = castLine({ cast: ['Device', 'Drawer'] }, members);
  assert.match(line, /Cast in this shot \(use them, never redraw them\):\*\* `import Device from "\.\.\/cast\/Device";` \(the handheld console; words through `greeting`\)/);
  assert.match(line, /draw this yourself[^\n]*`Drawer`/);
  assert.equal(castLine({}, members), '');
  const d = tmpDir('castpack');
  try {
    fs.writeFileSync(path.join(d, 'shots.json'), JSON.stringify({ fps: 30, shots: [{ id: 1, scene: 'x-open', fallback: 'statement', start_s: 0, end_s: 2, text: {}, cast: ['Device'] }] }));
    fs.writeFileSync(path.join(d, 'cast.json'), JSON.stringify({ members }));
    assert.match(run(path.join(scripts, 'scene-pack.mjs'), d).stdout, /^ok scene-pack/);
    assert.match(fs.readFileSync(path.join(d, 'scene-pack.md'), 'utf8'), /The cast is drawn once[\s\S]*## The cast/);
    assert.match(fs.readFileSync(path.join(d, 'pack', 'shot-1.md'), 'utf8'), /Cast in this shot/);
  } finally { rm(d); }
  const doc = { shots: [{ id: 1, scene: 'a', cast: ['Device'] }, { id: 2, scene: 'b', cast: ['Drawer', 'Ghost'] }] };
  const l = castLint(doc, { cast: { members }, candidates: [{ name: 'Drawer' }], scenes: { a: 'const nothing = 1;' } });
  assert.deepEqual(l.problems, ['shot 2: cast member "Ghost" is not in cast.json or brand.json cast_candidates (Device, Drawer)']);
  assert.match(l.warnings.join('\n'), /shot 1: lists cast member Device and its scene does not import it/);
  assert.match(l.warnings.join('\n'), /Drawer is not built \(yet\)/);
});

test('check-scene warns when the shot lists a built cast member the scene does not import', () => {
  const P = tmpDir('castscene');
  try {
    fs.mkdirSync(path.join(P, 'custom', 'scenes'), { recursive: true });
    fs.writeFileSync(path.join(P, 'shots.json'), JSON.stringify({ shots: [{ id: 1, scene: 'x-open', fallback: 'statement', text: {}, cast: ['Device'] }] }));
    fs.writeFileSync(path.join(P, 'cast.json'), JSON.stringify({ members: [{ name: 'Device' }] }));
    fs.writeFileSync(path.join(P, 'custom', 'scenes', 'x-open.tsx'), 'export default function X() { return null; }\n');
    const r = run(path.join(scripts, 'check-scene.mjs'), P, 'x-open', '--no-mark');
    assert.match(r.stdout, /^ok check-scene: x-open .*warning: the shot lists cast member Device and the scene does not import it: use import Device from "\.\.\/cast\/Device"/, r.stdout);
  } finally { rm(P); }
});

test('check-scene fails a text field drawn under the smallest size that reads for its role', () => {
  const P = tmpDir('floor');
  try {
    fs.mkdirSync(path.join(P, 'custom', 'scenes'), { recursive: true });
    fs.writeFileSync(path.join(P, 'shots.json'), JSON.stringify({ template: 'launch', shots: [{ id: 3, scene: 's03', fallback: 'statement', text: { cart: { value: 'Researcher', role: 'label' } } }] }));
    const f = path.join(P, 'custom', 'scenes', 's03.tsx');
    const scene = (px) => `export const text = { cart: { max_chars: 12, hard_max_chars: 14, max_lines: 1, size_px: ${px} } };\nexport default function S() { return null; }\n`;
    fs.writeFileSync(f, scene(26));
    assert.match(run(path.join(scripts, 'check-scene.mjs'), P, 's03', '--no-mark').stdout, /^error: check-scene: s03: text field "cart" is 26 px, under the smallest label that reads for a launch video \(28 px/);
    fs.writeFileSync(f, scene(30));
    assert.match(run(path.join(scripts, 'check-scene.mjs'), P, 's03', '--no-mark').stdout, /^ok check-scene: s03/);
  } finally { rm(P); }
});

test('check-scene summary: what the scene really uses, and the static problems the director sends back', async () => {
  const { sceneSummary } = await import('../check-scene.mjs');
  const shot = { id: 2, scene: 's02', text: { headline: { value: 'Open', role: 'headline' }, kicker: { value: 'New', role: 'label' } }, in: { move: 'object-carry' }, cast: ['Device'] };
  const good = 'import Device from "../cast/Device";\nconst B = useBeats(); const h = useHandoff();\nconst t = useText("headline");\n<FitText field="kicker" />';
  const r = sceneSummary(good, shot, { in: { move: 'match-cut' } }, ['Device']);
  assert.equal(r.line, 'cast Device; text 2/2; hand-off in yes, out yes; beats 1');
  assert.deepEqual(r.problems, []);
  const bad = sceneSummary('const t = useText("headline");', shot, { in: { move: 'match-cut' } }, ['Device']);
  assert.match(bad.line, /text 1\/2; hand-off in by hand\?, out by hand\?; beats by hand\?/);
  assert.deepEqual(bad.problems.map((p) => p.split(' ').slice(0, 3).join(' ')), ['text field kicker', 'cast Device listed']);
});

test('hand-offs: the pack names the frame-0 rect, check-scene flags a scene that never uses it, the timing counts bundles per cut', async () => {
  const { sceneSummary } = await import('../check-scene.mjs');
  const { rectText } = await import('../scene-pack.mjs');
  const { summary } = await import('../lib/timing.mjs');
  assert.equal(rectText({ id: 'window', rect: [660, 330, 600, 340] }), '[660, 330, 600, 340] (`window`)');
  const shot = { id: 10, scene: 's10', in: { move: 'object-carry' }, handoff: { id: 'window', rect: [660, 330, 600, 340] } };
  const startsFull = 'const WIN = [330, 105, 1260, 800]; const B = useBeats();';
  assert.match(sceneSummary(startsFull, shot).problems.join(), /does not start on its hand-off rect \[660, 330, 600, 340\]/);
  assert.deepEqual(sceneSummary('const REST = [660, 330, 600, 340]; useBeats();', shot).problems, []);
  assert.deepEqual(sceneSummary('const w = useCarryIn("window", { x: 1, y: 2, w: 3, h: 4 });', shot).problems, []);
  const L = (what, id, phase, extra = {}) => ({ ts: '2026-12-19T06:00:00.000Z', what, id, phase, ...extra });
  const run = [L('script', 'render-warm', 'start'), L('bundle', 'engine', 'start'), L('bundle', 'engine', 'end', { ms: 9000, key: 'k0' }),
    ...[1, 2].flatMap((i) => [L('script', 'render', 'start'), L('bundle', 'engine', 'start'), L('bundle', 'engine', 'end', { ms: 9000, key: `k${i}` })]),
    L('bundle', 'engine', 'end', { ms: 0, cached: true, key: 'k2' })];
  assert.deepEqual(summary(run).repeats.filter((r) => /bundled/.test(r)), [], 'one bundle per version of the code is fine');
  assert.match(summary([...run, L('bundle', 'engine', 'start'), L('bundle', 'engine', 'end', { ms: 9000, key: 'k2' })]).repeats.join(), /bundled 2 times for the same code \(k2\)/);
});
