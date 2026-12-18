import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpDir, rm } from './helpers.mjs';
import { npmSpawn } from '../tools.mjs';

test('npm and npx run through a shell on Windows only', () => {
  const w = npmSpawn('npm', ['install', 'x'], 'win32');
  assert.equal(w.file, 'npm.cmd');
  assert.equal(w.options.shell, true);
  assert.equal(npmSpawn('npx', ['remotion'], 'win32').file, 'npx.cmd');
  const m = npmSpawn('npm', ['install'], 'darwin');
  assert.equal(m.file, 'npm');
  assert.equal(m.options.shell, undefined);
});

test('events timeline keeps every entry when workers start in parallel', async () => {
  const d = tmpDir('evlock');
  try {
    const ev = path.resolve(import.meta.dirname, '..', 'events.mjs');
    const procs = Array.from({ length: 8 }, (_, i) => new Promise((res) => spawn('node', [ev, 'start', d, `s${i}`], { stdio: 'ignore' }).on('close', res)));
    await Promise.all(procs);
    const tl = JSON.parse(fs.readFileSync(path.join(d, 'timeline.json'), 'utf8'));
    assert.equal(tl.length, 8);
  } finally { rm(d); }
});

// ---- ffmpeg and ffprobe lookup order (fake binaries; nothing is installed or downloaded)
import { spawnSync } from 'node:child_process';
const fake = (file, { filters = true } = {}) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const list = filters ? ' T. acrossfade A->A\\n T. afade A->A\\n .. ebur128 A->N\\n .. blackdetect V->V\\n .. tile V->V\\n' : ' .. scale V->V\\n';
  fs.writeFileSync(file, `#!/bin/sh\ncase "$*" in *-filters*) printf '${list}';; esac\nexit 0\n`);
  fs.chmodSync(file, 0o755);
  return file;
};
const lookup = (home, dirs) => {
  const lib = path.resolve(import.meta.dirname, '..', 'lib', 'ffmpeg.mjs');
  const tools = path.resolve(import.meta.dirname, '..', 'tools.mjs');
  const code = `const f = await import(${JSON.stringify('file://' + lib)}); const t = await import(${JSON.stringify('file://' + tools)});
    let ff = null, fp = null; try { ff = f.ffmpegInfo(); } catch {} try { fp = f.ffprobePath(); } catch {}
    console.log(JSON.stringify({ ff, fp, need: t.ffprobeNeeded() }));`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', env: { PATH: '/usr/bin:/bin', HOME: home, VIDEO_STUDIO_HOME: home, VIDEO_KIT_FFMPEG_DIRS: dirs.join(path.delimiter) } });
  return JSON.parse(r.stdout.trim().split('\n').pop());
};

test('ffmpeg lookup: a full system ffmpeg in the usual folders wins, one without the filters is passed over', { skip: process.platform === 'win32' }, () => {
  const home = tmpDir('fflook'), a = tmpDir('ffa'), b = tmpDir('ffb');
  try {
    fake(path.join(a, 'ffmpeg'), { filters: false });
    fake(path.join(b, 'ffmpeg'));
    fake(path.join(b, 'ffprobe'));
    fake(path.join(home, 'ffmpeg', 'node_modules', 'ffmpeg-static', 'ffmpeg'));
    const r = lookup(home, [a, b]);
    assert.deepEqual(r.ff, { path: path.join(b, 'ffmpeg'), source: 'system', full: true });
    assert.equal(r.fp, path.join(b, 'ffprobe'), 'the ffprobe beside it');
    assert.equal(r.need, false, 'no ffprobe-static install');
    // without any system ffmpeg, ffmpeg-static is next
    assert.equal(lookup(home, [a]).ff.source, 'ffmpeg-static');
  } finally { rm(home); rm(a); rm(b); }
});

test('ffprobe lookup: Remotion\'s ffprobe comes before ffprobe-static, which is only needed without the engine', { skip: process.platform === 'win32' }, () => {
  const home = tmpDir('fplook');
  try {
    const stat = fake(path.join(home, 'ffmpeg', 'node_modules', 'ffprobe-static', 'bin', process.platform, process.arch, 'ffprobe'));
    fake(path.join(home, 'ffmpeg', 'node_modules', 'ffmpeg-static', 'ffmpeg'));
    let r = lookup(home, []);
    assert.equal(r.fp, stat);
    assert.equal(r.need, true, 'no engine, no system ffprobe: ffprobe-static is needed');
    const rem = fake(path.join(home, 'engine', 'remotion', 'node_modules', '@remotion', 'compositor-test', 'ffprobe'));
    r = lookup(home, []);
    assert.equal(r.fp, rem, 'the engine\'s ffprobe is used ahead of ffprobe-static');
    assert.equal(r.need, false);
    assert.equal(r.ff.source, 'ffmpeg-static');
  } finally { rm(home); }
});
