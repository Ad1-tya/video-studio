import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpDir, rm } from './helpers.mjs';
import { lint, originality, overlap, tokens } from '../shots-lint.mjs';

const script = path.resolve(import.meta.dirname, '..', 'shots-lint.mjs');
const shot = (id, start, end, extra = {}) => ({ id, scene: 'statement', start_s: start, end_s: end, ...extra });

// a slideshow: same reveal, same push, even lengths, no carries, no signature, a long end card
const SLIDESHOW = { template: 'launch', length_s: 20, shots: [
  shot(1, 0, 3.3, { type: { reveal: 'mask-up' }, camera: { push: 1.04 } }),
  shot(2, 3.3, 6.6, { type: { reveal: 'mask-up' }, camera: { push: 1.04 }, in: { type: 'cut' } }),
  shot(3, 6.6, 9.9, { type: { reveal: 'mask-up' }, camera: { push: 1.04 }, in: { type: 'wipe-torn' } }),
  shot(4, 9.9, 13.2, { scene: 'device', type: { reveal: 'mask-up' }, camera: { push: 1.04 }, in: { type: 'push' } }),
  shot(5, 13.2, 16.5, { scene: 'end-card', type: { reveal: 'mask-up' }, camera: { push: 1.04 }, props: { urlAt: 0.5 }, in: { type: 'over' } }),
] };

const GOOD = { template: 'launch', length_s: 20, shots: [
  shot(1, 0, 1.2, { type: { reveal: 'stamp' } }),
  shot(2, 1.2, 5.5, { type: { reveal: 'mask-up' }, camera: { push: 1.04 }, signature: true, hero: true, in: { type: 'match-cut' } }),
  shot(3, 5.5, 7, { scene: 'device', type: { reveal: 'line' }, in: { type: 'push' }, carry: 'screen-fill' }),
  shot(4, 7, 13, { scene: 'pile', type: { reveal: 'stamp' }, camera: { drift: [10, 0] }, in: { type: 'wipe-torn' } }),
  shot(5, 13, 15, { scene: 'statement', type: { reveal: 'word-stagger' }, camera: { push: 1.08 }, in: { type: 'object' } }),
  shot(6, 15, 20, { scene: 'end-card', type: { reveal: 'mask-up' }, props: { urlAt: 3 }, in: { type: 'over' } }),
] };

test('shots-lint fails a slideshow on every rule', () => {
  const text = lint(SLIDESHOW).problems.join('\n');
  for (const re of [/hero/, /same reveal/, /same camera move/, /near-uniform/, /carry/, /signature/, /same layout/, /end card holds 2\.8 s/]) assert.match(text, re);
});

test('shots-lint passes a varied shot list', () => {
  assert.deepEqual(lint(GOOD).problems, []);
});

test('shots-lint CLI: error line and exit 1 on problems, ok line on a pass, report file written', () => {
  const d = tmpDir('lint');
  try {
    fs.writeFileSync(path.join(d, 'shots.json'), JSON.stringify(SLIDESHOW));
    const bad = spawnSync(process.execPath, [script, d, '--history', path.join(d, 'none.jsonl')], { encoding: 'utf8' });
    assert.equal(bad.status, 1);
    assert.match(bad.stdout, /^error: shots-lint: 8 problems/);
    assert.equal(JSON.parse(fs.readFileSync(path.join(d, 'shots-lint.json'), 'utf8')).pass, false);
    fs.writeFileSync(path.join(d, 'shots.json'), JSON.stringify(GOOD));
    const ok = spawnSync(process.execPath, [script, path.join(d, 'shots.json'), '--history', path.join(d, 'none.jsonl')], { encoding: 'utf8' });
    assert.match(ok.stdout, /^ok shots-lint: 6 shots, 3 carries/, ok.stdout);
  } finally { rm(d); }
});

test('originality: fails on another brand\'s sequence or hero, notes the same brand, allows a series', () => {
  const other = GOOD.shots.map((s) => ({ ...s }));
  let r = originality(GOOD, 'acme', [{ brand: 'preamb', type: 'launch', date: '2026-12-18', shots: other }]);
  assert.match(r.problems.join('\n'), /overlaps 100% with preamb/);
  assert.match(r.problems.join('\n'), /hero or signature shot reuses preamb/);
  const fresh = [
    { id: 1, scene: 'quote', in: { type: 'cut' } }, { id: 2, scene: 'number', in: { type: 'push' } },
    { id: 3, scene: 'team', carry: 'team-pop', hero: true }, { id: 4, scene: 'logo-build', in: { type: 'over' } },
  ];
  r = originality(GOOD, 'acme', [{ brand: 'preamb', shots: fresh }]);
  assert.deepEqual(r.problems, []);
  assert.equal(overlap(tokens(GOOD.shots), tokens(fresh)), 0);
  // a bespoke hero scene of another brand can't be reused even with a different carry
  r = originality({ shots: [{ id: 1, scene: 'paper-drop', hero: true }] }, 'acme', [{ brand: 'preamb', shots: [{ id: 9, scene: 'paper-drop', hero: true, carry: 'drop-flip' }] }]);
  assert.match(r.problems.join(), /reuses preamb's \(paper-drop\)/);
  r = originality(GOOD, 'acme', [{ brand: 'Acme', shots: other }]);
  assert.deepEqual(r.problems, []);
  assert.match(r.warnings[0], /earlier video of this brand/);
  assert.deepEqual(originality({ ...GOOD, series: true }, 'acme', [{ brand: 'acme', shots: other }]).warnings, []);
});

test('originality via the CLI reads history.jsonl, with shots given as a path', () => {
  const d = tmpDir('lintorig');
  try {
    fs.writeFileSync(path.join(d, 'shots.json'), JSON.stringify({ ...GOOD, brand: 'acme' }));
    fs.writeFileSync(path.join(d, 'old-shots.json'), JSON.stringify(GOOD));
    fs.writeFileSync(path.join(d, 'history.jsonl'), JSON.stringify({ brand: 'preamb', type: 'launch', shots: path.join(d, 'old-shots.json') }) + '\n');
    const r = spawnSync(process.execPath, [script, d, '--history', path.join(d, 'history.jsonl')], { encoding: 'utf8' });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /overlaps 100% with preamb/);
  } finally { rm(d); }
});
