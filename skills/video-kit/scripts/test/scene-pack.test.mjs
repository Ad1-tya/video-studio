import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpDir, rm } from './helpers.mjs';
import { tasteRules } from '../scene-pack.mjs';
import { checkScene } from '../check-scene.mjs';

const pack = path.resolve(import.meta.dirname, '..', 'scene-pack.mjs');
const check = path.resolve(import.meta.dirname, '..', 'check-scene.mjs');
const run = (...a) => spawnSync(process.execPath, a, { encoding: 'utf8' });

const SHOTS = { fps: 30, template: 'launch', shots: [
  { id: 1, scene: 'acme-open', fallback: 'statement', start_s: 0, end_s: 2, text: 'Say it', note: 'The ring rolls in. Then it stops' },
  { id: 2, scene: 'acme-ring', fallback: 'device', start_s: 2, end_s: 5, in: { move: 'object-carry', ms: 400 }, handoff: { id: 'ring', rect: [760, 340, 400, 400], r: 200, color: 'accent' }, hero: true },
  { id: 3, scene: 'acme-end', fallback: 'end-card', site_motion: 'kf-marquee', start_s: 5, end_s: 8, in: { move: 'colour-wipe' }, handoff: { id: 'ring', rect: 'full' } },
] };

test('scene-pack writes one pack and one file per shot, with the same hand-off spec on both sides of a cut', () => {
  const d = tmpDir('pack');
  try {
    fs.writeFileSync(path.join(d, 'shots.json'), JSON.stringify(SHOTS));
    fs.writeFileSync(path.join(d, 'brand.json'), JSON.stringify({ name: 'Acme', signature_motion: 'a ring that rolls and settles', motion_tokens: { stagger_ms: 60 }, notes: { hide: ['x'] },
      site_motion: [{ id: 'kf-marquee', what: 'a marquee of client names', where: { url: 'https://acme.test', selector: '.ticker' }, trigger: 'loop', duration_ms: 18000, easing: 'linear', properties: ['transform'], impact: 'high', frames: ['refs/motion/marquee-1.png'], recreate: 'a row of the real names moving sideways' }] }));
    fs.writeFileSync(path.join(d, 'assets.json'), JSON.stringify({ brand: { dir: '/brands/acme' } }));
    fs.writeFileSync(path.join(d, 'treatment.md'), 'The ring is the motif.');
    fs.writeFileSync(path.join(d, 'beats.json'), JSON.stringify({ bpm: 120, beats: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5], hits: [3], end_hit_s: 7 }));
    fs.writeFileSync(path.join(d, 'script.json'), JSON.stringify({ story: 'A ring.', shots: [{ id: 2, story: 'The ring opens', titles: [{ text: 'Open up', t_s: 2.5 }] }] }));
    fs.writeFileSync(path.join(d, 'taste.md'), '# Taste\n- **No gradients.** HARD\n');
    const r = run(pack, d, '--taste', path.join(d, 'taste.md'));
    assert.match(r.stdout, /^ok scene-pack: 3 shots, \d+ lines/, r.stdout);
    const p = fs.readFileSync(path.join(d, 'scene-pack.md'), 'utf8');
    for (const re of [/You never render and never bundle/, /a ring that rolls and settles/, /"stagger_ms":60/, /The ring is the motif/, /No gradients/, /120 BPM/, /useCarryOut/, /Entrances decelerate/]) assert.match(p, re);
    assert.doesNotMatch(p, /"notes"/, 'only the tokens a scene needs');
    const s1 = fs.readFileSync(path.join(d, 'pack', 'shot-1.md'), 'utf8');
    const s2 = fs.readFileSync(path.join(d, 'pack', 'shot-2.md'), 'utf8');
    const spec = '"handoff": {"id":"ring","rect":[760,340,400,400],"r":200,"color":"accent"}';
    assert.ok(s1.includes(spec) && s2.includes(spec), 'both neighbours get the identical spec');
    assert.match(s1, /You are the \*\*outgoing\*\* side/);
    assert.match(s1, /first shot: no cut into it/);
    assert.match(s2, /You are the \*\*incoming\*\* side/);
    assert.match(s2, /"Open up" at 0\.5 s into the shot/);
    assert.match(s2, /90 frames at 30 fps/);
    assert.match(s2, /Beats inside this shot.*: 0, 0\.5, 1, 1\.5, 2, 2\.5\. \*\*Hit at 1\*\*/);
    assert.match(s2, /hero moment/);
    assert.match(s2, /s02-window\.tsx/);
    assert.match(s2, /custom\/scenes\/acme-ring\.tsx/);
    assert.match(fs.readFileSync(path.join(d, 'pack', 'shot-3.md'), 'utf8'), /last shot/);
    // the site's own motion: listed in the pack, spelled out in the shot that is cast with it
    assert.match(p, /How the site itself moves[\s\S]*`kf-marquee`\*\* \(high, in shot 3\): a marquee of client names/);
    assert.match(p, /No static screenshot/);
    const s3 = fs.readFileSync(path.join(d, 'pack', 'shot-3.md'), 'utf8');
    assert.match(s3, /uses the site's own motion `kf-marquee`.*18000 ms, linear.*Rebuild it in code.*\/brands\/acme\/refs\/motion\/marquee-1\.png/);
    assert.doesNotMatch(s2, /site's own motion/);
    const b = JSON.parse(fs.readFileSync(path.join(d, 'state.json'), 'utf8')).build;
    assert.deepEqual(b.scenes.map((x) => [x.id, x.label, x.status]), [['1', 'The ring rolls in', 'pending'], ['2', 'acme-ring', 'pending'], ['3', 'acme-end', 'pending']]);
    assert.match(run(pack, tmpDir('packnone')).stdout, /^error: scene-pack: no shots/);
  } finally { rm(d); }
});

test('tasteRules keeps a short file whole, and from a long one the HARD rules and the craft sections for this type', () => {
  assert.equal(tasteRules('a\nb'), 'a\nb');
  const long = ['# Taste', '## Music', '- funk only HARD [general]', '- quiet intros', '## Motion and transitions', '- big moves [general]', '- jump cuts [type: reel]', '## Admin', ...Array.from({ length: 80 }, (_, i) => `- note ${i}`)].join('\n');
  const t = tasteRules(long, 'launch');
  assert.match(t, /funk only HARD/);
  assert.match(t, /big moves/);
  assert.doesNotMatch(t, /quiet intros|jump cuts|note 3/);
});

test('check-scene: a default export is required, colours are warned about, and the CLI marks the scene compiled', () => {
  const d = tmpDir('check');
  try {
    fs.mkdirSync(path.join(d, 'custom', 'scenes'), { recursive: true });
    fs.writeFileSync(path.join(d, 'shots.json'), JSON.stringify(SHOTS));
    const f = path.join(d, 'custom', 'scenes', 'acme-ring.tsx');
    fs.writeFileSync(f, 'export const Ring = () => null;\n');
    assert.match(checkScene(f).error, /no default export/);
    let r = run(check, d, 'acme-ring');
    assert.equal(r.status, 1);
    assert.match(r.stdout, /^error: check-scene: acme-ring: no default export/);
    fs.writeFileSync(f, 'import React from "react";\nexport default function Ring() { return <div style={{ color: "#ff0000" }} />; }\n');
    r = run(check, d, 'acme-ring');
    assert.match(r.stdout, /^ok check-scene: acme-ring (compiles|has a default export)/);
    assert.match(r.stdout, /warning: hard-coded colours "#ff0000"/);
    const sc = JSON.parse(fs.readFileSync(path.join(d, 'state.json'), 'utf8')).build.scenes.find((x) => x.id === '2');
    assert.deepEqual([sc.status, sc.pct], ['compiled', 90]);
    if (checkScene(f).checked) { // the engine is installed: a syntax error is caught
      fs.writeFileSync(f, 'export default function Ring() { return <div>; }\n');
      assert.match(run(check, d, 'acme-ring').stdout, /^error: check-scene: acme-ring: .*\(acme-ring\.tsx:1\)/);
    }
    assert.match(run(check, d, 'nope').stdout, /^error: check-scene: no custom\/scenes\/nope\.tsx/);
  } finally { rm(d); }
});
