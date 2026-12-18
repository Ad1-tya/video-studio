import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpDir, rm, clickTrack } from './helpers.mjs';
import { decodePcm, probe } from '../lib/ffmpeg.mjs';

const script = path.resolve(import.meta.dirname, '..', 'music-fit.mjs');

test('music-fit cuts bars, joins cleanly, hits the length', () => {
  const d = tmpDir('fit');
  try {
    fs.mkdirSync(path.join(d, 'music')); fs.mkdirSync(path.join(d, 'public'));
    clickTrack(path.join(d, 'music', 'src.wav'), 120, 44, { endHit: true });
    fs.writeFileSync(path.join(d, 'music', 'track.json'), JSON.stringify({ id: 't', file: 'music/src.wav', end_hit_s: 42.8 }));
    const beats = path.join(d, 'beats.json');
    const r = spawnSync('node', [script, path.join(d, 'music', 'track.json'), '--length', '28', '--out', path.join(d, 'public', 'music.wav'), '--beats', beats], { encoding: 'utf8' });
    assert.match(r.stdout, /^ok music-fit/, r.stdout + r.stderr);
    const info = probe(path.join(d, 'public', 'music.wav'));
    assert.ok(Math.abs(info.duration - 28) <= 1 / 30, `duration ${info.duration}`);
    const j = JSON.parse(fs.readFileSync(beats, 'utf8'));
    assert.equal(j.duration_s, 28);
    assert.ok(Math.abs(j.stretch - 1) <= 0.08, `stretch ${j.stretch}`);
    assert.ok(j.join_s > 0);
    // no click at the join: the silent gap just before the join must stay silent (small jumps only)
    const sr = 48000;
    const x = decodePcm(path.join(d, 'public', 'music.wav'), { sr, ch: 1 });
    const a = Math.floor((j.join_s - 0.04) * sr), b = Math.floor(j.join_s * sr) - 1;
    let maxJump = 0;
    for (let i = a; i < b; i++) maxJump = Math.max(maxJump, Math.abs(x[i + 1] - x[i]));
    assert.ok(maxJump < 0.005, `jump at join ${maxJump}`);
    // the end hit sits near the end of the file
    assert.ok(j.end_hit_s > 26 && j.end_hit_s < 28, `end hit ${j.end_hit_s}`);
  } finally { rm(d); }
});
