import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpDir, rm } from './helpers.mjs';

const script = path.resolve(import.meta.dirname, '..', 'events.mjs');
const sh = (...a) => spawnSync('node', [script, ...a], { encoding: 'utf8' });

test('events emit, start, end', () => {
  const d = tmpDir('ev');
  try {
    assert.match(sh('start', d, 'render', '--who', 'user').stdout, /^ok start/);
    assert.match(sh('emit', d, 'render', 'progress', 'half way', '--pct', '50', '--eta', '12').stdout, /^ok emit/);
    assert.match(sh('end', d, 'render').stdout, /^ok end/);
    const lines = fs.readFileSync(path.join(d, 'events.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
    assert.deepEqual(lines.map((l) => l.kind), ['start', 'progress', 'done']);
    assert.equal(lines[1].pct, 50);
    assert.equal(lines[1].eta, 12);
    assert.ok(!Number.isNaN(Date.parse(lines[0].t)));
    const tl = JSON.parse(fs.readFileSync(path.join(d, 'timeline.json'), 'utf8'));
    assert.equal(tl[0].who, 'user');
    assert.ok(Date.parse(tl[0].end) >= Date.parse(tl[0].start));
    const bad = sh('emit', d, 'x', 'bogus', 'm');
    assert.match(bad.stdout, /^error:/);
    assert.equal(bad.status, 1);
  } finally { rm(d); }
});
