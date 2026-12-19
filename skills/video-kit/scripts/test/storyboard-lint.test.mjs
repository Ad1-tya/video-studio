import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpDir, rm } from './helpers.mjs';
import { lint, report, context } from '../storyboard-lint.mjs';

const CLI = path.resolve(import.meta.dirname, '..', 'storyboard-lint.mjs');
const CTX = { sections: ['s1-hero', 's2-problem', 's3-how', 's4-proof', 's5-price'], objects: ['asterisk'], files: ['shot.png', 'recordings/scroll.mp4'],
  recordings: [{ id: 'scroll', file: 'scroll.mp4' }], motion: [{ id: 'kf-marquee', impact: 'high' }] };
const pic = (frame, uses, extra = {}) => ({ uses, frame, layout: 'a card row centred', ground: 'Paper', moves: 'cards rise', in: 'push', out: 'wipe', from_site: null, ...extra });
const sec = (ref) => ({ kind: 'section', ref, how: 'live cards' });
const good = () => ({ world: 'The brand is a desk of cards.', shots: [
  { id: 1, picture: pic('hero-type', [{ kind: 'type' }], { in: '' }) },
  { id: 2, picture: pic('card-row', [sec('s2-problem')]) },
  { id: 3, picture: pic('full-bleed', [sec('s3-how')], { from_site: 'kf-marquee' }) },
  { id: 4, picture: pic('split', [{ kind: 'recording', ref: 'scroll' }, sec('s4-proof')]) },
  { id: 5, picture: pic('end-card', [{ kind: 'logo' }], { out: '' }) },
] });

test('a real storyboard passes and counts', () => {
  const r = lint(good(), CTX);
  assert.deepEqual(r.problems, []);
  assert.equal(report(r).text, 'ok storyboard-lint: 5 shots, 3 with real material, 3 sections used, 5 frames');
});

test('missing pieces are named per shot', () => {
  const s = good();
  delete s.world; delete s.shots[1].picture.layout; s.shots[2].picture.in = ''; s.shots[3].picture.uses = []; delete s.shots[4].picture;
  const p = lint(s, CTX).problems.join('\n');
  for (const re of [/no top-level "world"/, /shot 2: picture.layout/, /shot 3: picture.in/, /shot 4: picture.uses is empty/, /shot 5: no picture/]) assert.match(p, re);
});

test('refs must resolve and are named', () => {
  const s = good();
  s.shots[1].picture.uses = [sec('s9-nope'), { kind: 'object', ref: 'ghost' }, { kind: 'image', ref: 'missing.png' }];
  const p = lint(s, CTX).problems.join('\n');
  assert.match(p, /section "s9-nope"/); assert.match(p, /object "ghost"/); assert.match(p, /image "missing.png"/);
  s.shots[1].picture.uses = [{ kind: 'image', ref: 'shot.png' }, { kind: 'recording', ref: 'scroll.mp4' }];
  assert.doesNotMatch(lint(s, CTX).problems.join('\n'), /does not exist/);
});

test('real material and sections used', () => {
  const s = good();
  for (const x of s.shots) x.picture.uses = [{ kind: 'type' }];
  const p = lint(s, CTX).problems.join('\n');
  assert.match(p, /only 0 of 5 shots use real material/); assert.match(p, /uses 0 different sections/);
  // a brand with fewer than 3 sections is not held to it
  assert.doesNotMatch(lint(s, { ...CTX, sections: ['a'] }).problems.join('\n'), /real material/);
});

test('variety: neighbours, share, one object everywhere', () => {
  const s = good();
  s.shots[2].picture.frame = ' Card-Row ';
  assert.match(lint(s, CTX).problems.join('\n'), /shot 3: same frame/);
  const t = good();
  t.shots = t.shots.concat(good().shots.map((x, i) => ({ ...x, id: 6 + i })));
  t.shots.forEach((x, i) => { x.picture.frame = i % 2 ? 'card-row' : `f${i}`; x.picture.uses = [{ kind: 'object', ref: 'asterisk' }]; });
  const p = lint(t, CTX).problems.join('\n');
  assert.match(p, /the frame "card-row" is on 5 of 10/); assert.match(p, /the film leans on asterisk in 10 of 10 shots/);
});

test('site motion is a warning, not a failure', () => {
  const s = good(); s.shots[2].picture.from_site = null;
  const r = lint(s, CTX);
  assert.deepEqual(r.problems, []);
  assert.match(report(r).text, /^warn: no shot takes its motion/);
  assert.equal(report(r).fail, false);
});

test('footage-led scripts are skipped', () => {
  assert.equal(report(lint({ template: 'talking-head', shots: [{ id: 1 }] }, CTX)).text, 'ok storyboard-lint: skipped (footage-led)');
});

test('CLI reads the project files, exits 1 on a failure, --help prints usage', () => {
  const d = tmpDir('sbl');
  try {
    fs.mkdirSync(path.join(d, 'public'), { recursive: true });
    fs.writeFileSync(path.join(d, 'brand.json'), JSON.stringify({ sections: CTX.sections.map((id) => ({ id })), cast_candidates: [{ id: 'asterisk' }], site_motion: [{ id: 'kf-marquee', impact: 'high' }] }));
    fs.mkdirSync(path.join(d, 'public', 'recordings'), { recursive: true });
    fs.writeFileSync(path.join(d, 'public', 'recordings', 'recordings.json'), JSON.stringify({ clips: [{ id: 'scroll', file: 'scroll.mp4' }] }));
    fs.writeFileSync(path.join(d, 'script.json'), JSON.stringify(good()));
    const run = (...a) => spawnSync(process.execPath, [CLI, ...a], { encoding: 'utf8' });
    const ok = run(d);
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    assert.match(ok.stdout, /^ok storyboard-lint: 5 shots/);
    assert.equal(context(d).sections.length, 5);
    const bad = good(); delete bad.world; fs.writeFileSync(path.join(d, 'bad.json'), JSON.stringify(bad));
    const f = run(d, '--script', path.join(d, 'bad.json'));
    assert.equal(f.status, 1);
    assert.match(f.stdout, /fail storyboard-lint: 1 problem/);
    assert.match(run('--help').stdout, /^usage: storyboard-lint/);
  } finally { rm(d); }
});
