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

// Regression: end hit must land at --end-at with the track's own tail, no click at the join (uses cached tracks, skipped when absent).
import os from 'node:os';
const cacheDir = path.join(process.env.VIDEO_STUDIO_HOME || path.join(os.homedir(), '.video-studio'), 'music');
// Where the output's end hit really sits: slide the output's 1 ms envelope against the source's (squeezed by the tempo change) around the hit.
function measuredEndHit(out, src, aim, e, f) {
  const sr = 48000, x = decodePcm(out, { sr, ch: 1 }), y = decodePcm(src, { sr, ch: 1 });
  const env = (a, t) => { const k = Math.round(t * sr); let s = 0; for (let i = k; i < k + 48; i++) s += Math.abs(a[i] || 0); return s / 48; };
  let best = -Infinity, bd = 0;
  for (let d = -0.08; d <= 0.08; d += 0.001) {
    let sum = 0, nx = 0, ny = 0;
    for (let tau = -0.12; tau < 0.2; tau += 0.002) { const u = Math.log(env(x, aim + d + tau) + 0.01), v = Math.log(env(y, e + f * tau) + 0.01); sum += u * v; nx += u * u; ny += v * v; }
    const c = sum / Math.sqrt(nx * ny);
    if (c > best) { best = c; bd = d; }
  }
  return aim + bd;
}
for (const [id, length, endAt] of [['440717', 30, undefined], ['599186', 37.3, 36.9]]) {
  test(`music-fit ${id} to ${length}s lands the end hit on end-at`, { skip: !fs.existsSync(path.join(cacheDir, `${id}.mp3`)) }, () => {
    const d = tmpDir('fitreal');
    try {
      const tj = path.join(d, 'track.json');
      fs.writeFileSync(tj, JSON.stringify({ file: path.join(cacheDir, `${id}.mp3`) }));
      const out = path.join(d, 'm.wav'), bj = path.join(d, 'b.json');
      const r = spawnSync('node', [script, tj, '--length', String(length), '--out', out, '--beats', bj, ...(endAt ? ['--end-at', String(endAt)] : [])], { encoding: 'utf8' });
      assert.match(r.stdout, /^ok music-fit/, r.stdout + r.stderr);
      const j = JSON.parse(fs.readFileSync(bj, 'utf8'));
      assert.ok(Math.abs(probe(out).duration - length) <= 1 / 30);
      assert.ok(Math.abs(j.stretch - 1) <= 0.08);
      const aim = j.end_hit_s;
      if (endAt) assert.equal(aim, endAt);
      const got = measuredEndHit(out, path.join(cacheDir, `${id}.mp3`), aim, j.src_end_hit_s, j.stretch);
      assert.ok(Math.abs(got - aim) <= 1 / 30, `end hit ${got} vs ${aim}`);
      // no click at the join
      const x = decodePcm(out, { sr: 48000, ch: 1 });
      const jmp = (c, w) => { let m = 0; for (let i = Math.round((c - w) * 48000); i < Math.round((c + w) * 48000); i++) m = Math.max(m, Math.abs(x[i + 1] - x[i])); return m; };
      for (const jt of j.joins_s) {
        const near = jmp(jt - 0.008, 0.008);
        const around = Math.max(jmp(jt - 0.5, 0.45), jmp(jt + 0.5, 0.45));
        assert.ok(near <= around * 1.5 + 0.01, `join at ${jt}: jump ${near} vs surroundings ${around}`);
      }
      console.log(`      ${id}: end hit measured ${got.toFixed(3)} s, aimed ${aim} s, tempo ${((j.stretch - 1) * 100).toFixed(1)}%, joins ${j.joins_s}`);
    } finally { rm(d); }
  });
}
