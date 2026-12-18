import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpDir, rm } from './helpers.mjs';
import { readEvents } from '../lib/events.mjs';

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
    assert.ok(!Number.isNaN(Date.parse(lines[0].ts)), 'events carry ts');
    assert.equal(lines[0].t, undefined, 'no old t key');
    assert.equal(lines[0].who, 'user', 'start event carries who');
    assert.equal(lines[1].who, undefined);
    const tl = JSON.parse(fs.readFileSync(path.join(d, 'timeline.json'), 'utf8'));
    assert.equal(tl[0].who, 'user');
    assert.ok(Date.parse(tl[0].end) >= Date.parse(tl[0].start));
    const bad = sh('emit', d, 'x', 'bogus', 'm');
    assert.match(bad.stdout, /^error:/);
    assert.equal(bad.status, 1);
    assert.match(sh('emit', d, 'brand', 'wait', 'asking in chat', '--who', 'chat').stdout, /^ok emit/);
    assert.match(sh('emit', d, 'brand', 'wait', 'x', '--who', 'nobody').stdout, /^error:/);
  } finally { rm(d); }
});

test('readEvents accepts the old t key and the new ts key', () => {
  const d = tmpDir('evr');
  try {
    fs.writeFileSync(path.join(d, 'events.jsonl'), [
      JSON.stringify({ t: '2026-12-18T00:00:00.000Z', step: 'brand', kind: 'progress', msg: 'old' }),
      'not json',
      JSON.stringify({ ts: '2026-12-18T00:00:01.000Z', step: 'brand', kind: 'done', msg: 'new' }),
    ].join('\n') + '\n');
    const ev = readEvents(d);
    assert.equal(ev.length, 2);
    assert.deepEqual(ev.map((e) => e.ts), ['2026-12-18T00:00:00.000Z', '2026-12-18T00:00:01.000Z']);
  } finally { rm(d); }
});
