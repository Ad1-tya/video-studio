import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpDir, rm } from './helpers.mjs';
import { tasteRules } from '../scene-pack.mjs';
import { checkScene, declaredLimits, mergeLimits, literalWords } from '../check-scene.mjs';

const pack = path.resolve(import.meta.dirname, '..', 'scene-pack.mjs');
const check = path.resolve(import.meta.dirname, '..', 'check-scene.mjs');
const run = (...a) => spawnSync(process.execPath, a, { encoding: 'utf8' });

const SHOTS = { fps: 30, template: 'launch', shots: [
  { id: 1, scene: 'acme-open', fallback: 'statement', start_s: 0, end_s: 2, text: 'Say it', note: 'The ring rolls in. Then it stops' },
  { id: 2, scene: 'acme-ring', fallback: 'device', text: { headline: { value: 'Open up', role: 'headline', edited: true }, kicker: { value: 'New', role: 'label' } }, start_s: 2, end_s: 5, in: { move: 'object-carry', ms: 400 }, handoff: { id: 'ring', rect: [760, 340, 400, 400], r: 200, color: 'accent' }, hero: true },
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
    assert.match(s2, /Text fields \(the only words on screen[^\n]*`headline` \(headline\): "Open up" \*\*\(written by the user[^\n]*`kicker` \(label\): "New"/);
    assert.match(p, /You never type words/);
    assert.match(p, /## Text sizes\n\nThis is a launch film with no voice to follow: size text by the design/);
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
    fs.writeFileSync(f, 'import React from "react";\nexport const text = { headline: { max_chars: 8, hard_max_chars: 12, max_lines: 1 }, kicker: { max_chars: 4, hard_max_chars: 6, max_lines: 1 } };\nexport default function Ring() { return <div style={{ color: "#ff0000" }} />; }\n');
    r = run(check, d, 'acme-ring');
    assert.match(r.stdout, /^ok check-scene: acme-ring (compiles|has a default export)/);
    assert.match(r.stdout, /warning: hard-coded colours "#ff0000"/);
    const sc = JSON.parse(fs.readFileSync(path.join(d, 'state.json'), 'utf8')).build.scenes.find((x) => x.id === '2');
    assert.deepEqual([sc.status, sc.pct], ['compiled', 90]);
    if (checkScene(f).checked) { // the engine is installed: a syntax error is caught
      fs.writeFileSync(f, 'export default function Ring() { return <div>; }\n');
      assert.match(run(check, d, 'acme-ring').stdout, /^error: check-scene: acme-ring: .*\(acme-ring\.tsx:\d\)/);
    }
    assert.match(run(check, d, 'nope').stdout, /^error: check-scene: no custom\/scenes\/nope\.tsx/);
  } finally { rm(d); }
});

test('check-scene: words typed into a scene fail; the scene\'s declared limits are written into the shot\'s text fields', async () => {
  const d = tmpDir('checktext');
  try {
    fs.mkdirSync(path.join(d, 'custom', 'scenes'), { recursive: true });
    const shots = { shots: [
      { id: 1, scene: 'acme-open', fallback: 'statement', text: { headline: { value: 'Say what you need', role: 'headline' }, kicker: { value: 'New', role: 'label', edited: true } } },
      { id: 2, scene: 'acme-two', fallback: 'statement', text: { line: { value: 'Other', role: 'sub' } } },
    ] };
    fs.writeFileSync(path.join(d, 'shots.json'), JSON.stringify(shots));
    const f = path.join(d, 'custom', 'scenes', 'acme-open.tsx');
    const head = 'import React from "react";\n';
    fs.writeFileSync(f, head + 'export default function S() { return <div>Say what you need</div>; }\n');
    assert.ok((await literalWords(fs.readFileSync(f, 'utf8'))).length >= 1);
    let r = run(check, d, 'acme-open');
    assert.equal(r.status, 1);
    assert.match(r.stdout, /^error: check-scene: acme-open: words typed into the scene \(line 2 "Say what you need"\)/);
    const body = 'export default function S(p: any) { return <div className="row">{p.props.headline}</div>; }\n';
    fs.writeFileSync(f, head + body);
    assert.match(run(check, d, 'acme-open').stdout, /^error: check-scene: acme-open: the shot has text fields \(headline, kicker\) and the scene declares no limits/);
    fs.writeFileSync(f, head + "export const text = { headline: { max_chars: 22, hard_max_chars: 30, max_lines: 2, size_px: 120 } };\n" + body);
    assert.match(run(check, d, 'acme-open').stdout, /^error: check-scene: acme-open: no limits for text field "kicker"/);
    fs.writeFileSync(f, head + "export const text = {\n  headline: { max_chars: 22, hard_max_chars: 30, max_lines: 2, size_px: 120 }, // the big line\n  kicker: { max_chars: 8, hard_max_chars: 12, max_lines: 1 },\n};\n" + body);
    r = run(check, d, 'acme-open');
    assert.match(r.stdout, /^ok check-scene: acme-open .*limits for 2 text fields written/, r.stdout);
    const out = JSON.parse(fs.readFileSync(path.join(d, 'shots.json'), 'utf8')).shots;
    assert.deepEqual(out[0].text.headline, { value: 'Say what you need', role: 'headline', max_chars: 22, hard_max_chars: 30, max_lines: 2, size_px: 120 });
    assert.deepEqual(out[0].text.kicker, { value: 'New', role: 'label', edited: true, max_chars: 8, hard_max_chars: 12, max_lines: 1 }, 'the user\'s words and the edited mark are kept');
    assert.deepEqual(out[1], shots.shots[1], 'other shots are untouched');
  } finally { rm(d); }
  assert.equal(declaredLimits('export default 1;'), null);
  assert.throws(() => declaredLimits('export const text = { a: { max_chars: N } };'), /plain object/);
  const m = mergeLimits({ text: { a: { value: 'A very long line of words', role: 'sub' } } }, { a: { max_chars: 10, hard_max_chars: 12, max_lines: 1 }, b: { max_chars: 1, hard_max_chars: 1, max_lines: 1 } });
  assert.match(m.problems.join('\n'), /the words are 25 characters and your hard limit is 12/);
  assert.match(m.problems.join('\n'), /names "b", which is not a text field/);
});
