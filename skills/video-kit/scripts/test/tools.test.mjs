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
