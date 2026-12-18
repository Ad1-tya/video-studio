import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpDir, rm, clickTrack } from './helpers.mjs';
import { measure, duckCurve } from '../mix.mjs';
import { probe } from '../lib/ffmpeg.mjs';

const script = path.resolve(import.meta.dirname, '..', 'mix.mjs');

test('mix hits -14 LUFS within 0.5 LU, keeps peaks under -1 dBTP, writes credits', () => {
  const d = tmpDir('mix');
  try {
    fs.mkdirSync(path.join(d, 'music')); fs.mkdirSync(path.join(d, 'public'));
    clickTrack(path.join(d, 'public', 'music.wav'), 100, 10, { bed: true });
    fs.writeFileSync(path.join(d, 'music', 'track.json'), JSON.stringify({ title: 'Test Tune', artist: 'Nobody', url: 'https://example.com/t' }));
    fs.writeFileSync(path.join(d, 'sfx.json'), JSON.stringify([
      { t_s: 1, kind: 'tap' }, { t_s: 2, kind: 'tick', pan: -0.5 }, { t_s: 3, kind: 'pop' }, { t_s: 4, kind: 'whoosh' }, { t_s: 5, kind: 'hit', db: -6 }]));
    const r = spawnSync('node', [script, '--music', path.join(d, 'public', 'music.wav'), '--sfx', path.join(d, 'sfx.json'), '--out', path.join(d, 'public', 'mix.wav')], { encoding: 'utf8' });
    assert.match(r.stdout, /^ok mix/, r.stdout + r.stderr);
    const m = measure(path.join(d, 'public', 'mix.wav'));
    assert.ok(Math.abs(m.lufs + 14) <= 0.5, `lufs ${m.lufs}`);
    assert.ok(m.peak <= -1.0, `peak ${m.peak}`);
    assert.ok(Math.abs(probe(path.join(d, 'public', 'mix.wav')).duration - 10) < 0.05);
    assert.match(fs.readFileSync(path.join(d, 'credits.txt'), 'utf8'), /Test Tune/);
  } finally { rm(d); }
});

test('mix with voice ducks the music under it', () => {
  const d = tmpDir('mixv');
  try {
    clickTrack(path.join(d, 'music.wav'), 100, 6);
    clickTrack(path.join(d, 'voice.wav'), 400, 3); // stand-in "voice": dense bursts in the first 3 s
    const run1 = (extra) => spawnSync('node', [script, '--music', path.join(d, 'music.wav'), '--out', path.join(d, 'o.wav'), '--lufs', '-20', ...extra], { encoding: 'utf8' });
    assert.match(run1(['--voice', path.join(d, 'voice.wav')]).stdout, /^ok mix.*voice ducked/);
  } finally { rm(d); }
});

test('duck curve drops under speech and recovers after', () => {
  const sr = 48000, v = new Float32Array(sr * 4 * 2);
  for (let i = sr; i < 2 * sr; i++) { v[2 * i] = 0.3 * Math.sin(i / 20); v[2 * i + 1] = v[2 * i]; }
  const g = duckCurve(v, sr * 4, 10);
  assert.ok(g[Math.round(1.5 * sr)] < 0.35, `during ${g[Math.round(1.5 * sr)]}`);
  assert.ok(g[Math.round(0.5 * sr)] > 0.99);
  assert.ok(g[Math.round(3.8 * sr)] > 0.95, `after ${g[Math.round(3.8 * sr)]}`);
});

import { parseCues } from '../mix.mjs';
test('sfx cues accept t_s seconds, t frames with fps, the {sfx:[]} wrapper, and reject cues with no time', () => {
  assert.deepEqual(parseCues([{ t_s: 1.5, kind: 'tap' }], null)[0].t_s, 1.5);
  assert.equal(parseCues([{ t: 45, kind: 'tap' }], 30)[0].t_s, 1.5);
  assert.equal(parseCues({ sfx: [{ t: 60, kind: 'pop' }] }, 30)[0].t_s, 2);
  assert.throws(() => parseCues([{ t: 45, kind: 'tap' }], null), /frame rate/);
  assert.throws(() => parseCues([{ kind: 'tap' }], 30), /neither t_s/);
});

test('mix places frame-timed cues using the video.json next to sfx.json', () => {
  const d = tmpDir('mixf');
  try {
    clickTrack(path.join(d, 'm.wav'), 100, 4, { bed: true });
    fs.writeFileSync(path.join(d, 'video.json'), JSON.stringify({ fps: 30 }));
    fs.writeFileSync(path.join(d, 'sfx.json'), JSON.stringify({ sfx: [{ t: 30, kind: 'hit' }] }));
    const r = spawnSync('node', [script, '--music', path.join(d, 'm.wav'), '--sfx', path.join(d, 'sfx.json'), '--out', path.join(d, 'o.wav')], { encoding: 'utf8' });
    assert.match(r.stdout, /^ok mix.*1 sfx/, r.stdout + r.stderr);
    fs.writeFileSync(path.join(d, 'bad.json'), JSON.stringify([{ kind: 'tap' }]));
    const b = spawnSync('node', [script, '--music', path.join(d, 'm.wav'), '--sfx', path.join(d, 'bad.json'), '--out', path.join(d, 'o2.wav')], { encoding: 'utf8' });
    assert.match(b.stdout, /^error: sfx cue 0 has neither/);
    assert.equal(b.status, 1);
  } finally { rm(d); }
});
