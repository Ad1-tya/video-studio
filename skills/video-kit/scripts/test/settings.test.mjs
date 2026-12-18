import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpDir, rm } from './helpers.mjs';

const tools = path.resolve(import.meta.dirname, '..', 'tools.mjs');

test('tools.mjs settings get/set: merges, nests dotted keys, types values, checks the engine', () => {
  const home = tmpDir('shome');
  try {
    const go = (...a) => spawnSync(process.execPath, [tools, 'settings', ...a], { encoding: 'utf8', env: { ...process.env, VIDEO_STUDIO_HOME: home } });
    assert.equal(go('get').stdout.trim(), '{}', 'first run: no file');
    assert.match(go('get', 'engine').stdout, /^error: engine is not set \(no settings.json yet: first run\)/);
    assert.match(go('set', 'engine=remotion', 'company4plus=false', 'asked.install=2026-12-18').stdout, /^ok settings/);
    assert.match(go('set', 'asked.licence=2026-12-18').stdout, /^ok settings/);
    const s = JSON.parse(fs.readFileSync(path.join(home, 'settings.json'), 'utf8'));
    assert.deepEqual(s, { engine: 'remotion', company4plus: false, asked: { install: '2026-12-18', licence: '2026-12-18' } });
    assert.equal(go('get', 'asked.licence').stdout.trim(), '2026-12-18');
    assert.equal(go('get', 'company4plus').stdout.trim(), 'false');
    const bad = go('set', 'engine=blender');
    assert.equal(bad.status, 1);
    assert.match(bad.stdout, /^error: engine must be remotion or hyperframes/);
    assert.match(go('set', 'novalue').stdout, /^error: expected key=value/);
  } finally { rm(home); }
});
