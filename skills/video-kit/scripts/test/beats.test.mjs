import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpDir, rm, clickTrack } from './helpers.mjs';

const script = path.resolve(import.meta.dirname, '..', 'beats.mjs');
for (const bpm of [114, 76]) {
  test(`beats finds ${bpm} BPM`, () => {
    const d = tmpDir('beats');
    try {
      clickTrack(path.join(d, 'c.wav'), bpm, 24);
      const r = spawnSync('node', [script, path.join(d, 'c.wav'), '--out', path.join(d, 'b.json')], { encoding: 'utf8' });
      assert.match(r.stdout, /^ok beats/, r.stdout + r.stderr);
      const j = JSON.parse(fs.readFileSync(path.join(d, 'b.json'), 'utf8'));
      assert.ok(Math.abs(j.bpm - bpm) <= 0.5, `bpm ${j.bpm}`);
      assert.ok(j.offset_s < 0.1 || Math.abs(j.offset_s - 60 / bpm) < 0.1, `offset ${j.offset_s}`);
      assert.ok(j.bars.length >= 4 && Math.abs(j.bars[1] - j.bars[0] - 240 / bpm) < 0.05);
      assert.ok(Math.abs(j.bars[0] % (240 / bpm)) < 0.06 || Math.abs((j.bars[0] % (240 / bpm)) - 240 / bpm) < 0.06, `downbeat ${j.bars[0]}`);
    } finally { rm(d); }
  });
}
