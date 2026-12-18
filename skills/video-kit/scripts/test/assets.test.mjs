import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpDir, rm, run } from './helpers.mjs';
import { probe, ffmpegPath } from '../lib/ffmpeg.mjs';

const script = path.resolve(import.meta.dirname, '..', 'assets.mjs');

test('assets shrinks big images, converts webp, lists sizes', (t) => {
  const d = tmpDir('assets');
  try {
    const pub = path.join(d, 'public');
    fs.mkdirSync(pub);
    run(['-f', 'lavfi', '-i', 'testsrc2=s=3200x1800:d=1', '-frames:v', '1', path.join(pub, 'big.jpg')]);
    run(['-f', 'lavfi', '-i', 'testsrc2=s=400x300:d=1', '-frames:v', '1', path.join(pub, 'small.png')]);
    let haveWebp = true;
    try { run(['-f', 'lavfi', '-i', 'testsrc2=s=400x300:d=1', '-frames:v', '1', path.join(pub, 'w.webp')]); } catch { haveWebp = false; }
    run(['-f', 'lavfi', '-i', 'sine=d=1', path.join(pub, 'a.wav')]);
    const r = spawnSync('node', [script, d], { encoding: 'utf8' });
    assert.match(r.stdout, /^ok assets: \d+ files/, r.stdout + r.stderr);
    const info = probe(path.join(pub, 'big.jpg'));
    assert.equal(Math.max(info.width, info.height), 2400);
    const list = JSON.parse(fs.readFileSync(path.join(d, 'assets.json'), 'utf8'));
    assert.equal(list.find((x) => x.file === 'big.jpg').resized_from, '3200x1800');
    assert.equal(list.find((x) => x.file === 'small.png').width, 400);
    assert.equal(list.find((x) => x.file === 'a.wav').kind, 'audio');
    if (haveWebp) assert.ok(fs.existsSync(path.join(pub, 'w.png')));
    else t.diagnostic('this ffmpeg has no webp encoder, conversion not tested');
  } finally { rm(d); }
});
