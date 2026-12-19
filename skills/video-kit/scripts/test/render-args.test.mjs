import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpDir, rm } from './helpers.mjs';
import { checkRenderArgs, stillFrames } from '../lib/render-args.mjs';

const render = path.resolve(import.meta.dirname, '..', 'render.mjs');
const renderHf = path.resolve(import.meta.dirname, '..', 'render-hf.mjs');
const U = { usage: 'usage', bool: ['no-bench'], value: ['frames'] };

test('render flags: known flags parse, unknown or incomplete ones are errors', () => {
  assert.deepEqual(checkRenderArgs(['P', '--quality', 'final', '--scenes', '3,4'], U).args.scenes, '3,4');
  assert.equal(checkRenderArgs(['P', '--stills', '--at', 'mid'], U).args.stills, true);
  assert.equal(checkRenderArgs(['P', '--stills', '--at', 'mid'], U).args.at, 'mid');
  assert.equal(checkRenderArgs(['--warm'], U).args.warm, true, '--warm needs no project');
  assert.match(checkRenderArgs(['P', '--bogus'], U).error, /unknown flag --bogus/);
  assert.match(checkRenderArgs(['P', '--quality'], U).error, /--quality needs a value/);
  assert.match(checkRenderArgs(['P', '--quality', 'max'], U).error, /preview or final/);
  assert.match(checkRenderArgs(['P', '--at', 'mid'], U).error, /only goes with --stills/);
  assert.match(checkRenderArgs(['P', '--stills', '--at', 'last'], U).error, /start, mid, end and\/or transitions/);
  assert.equal(checkRenderArgs(['P', '--stills', '--at', 'start,mid,end', '--dir', 'dailies', '--labels', '--video', 'x.json'], U).args.video, 'x.json');
  assert.match(checkRenderArgs(['P', '--labels'], U).error, /--labels only goes with --stills/);
  assert.match(checkRenderArgs(['P', '--warm', '--stills'], U).error, /not both/);
  assert.equal(checkRenderArgs([], U).error, 'usage');
});

test('render.mjs and render-hf.mjs reject an unknown flag with an error line before doing any work', () => {
  const home = tmpDir('rhome'), proj = tmpDir('rproj');
  try {
    const env = { ...process.env, VIDEO_STUDIO_HOME: home };
    for (const s of [render, renderHf]) {
      const r = spawnSync(process.execPath, [s, proj, '--warmup'], { encoding: 'utf8', env });
      assert.equal(r.status, 1, s);
      assert.match(r.stdout, /^error: unknown flag --warmup/, s);
    }
    assert.ok(!fs.existsSync(path.join(proj, 'out')), 'nothing written');
    assert.ok(!fs.existsSync(path.join(proj, 'events.jsonl')), 'no events');
  } finally { rm(home); rm(proj); }
});

test('render.mjs hands off to render-hf.mjs when settings.json says hyperframes', () => {
  const home = tmpDir('rhome2'), proj = tmpDir('rproj2');
  try {
    fs.writeFileSync(path.join(home, 'settings.json'), JSON.stringify({ engine: 'hyperframes' }));
    // --frames is Remotion only, so render-hf answers with its own error: proof that the arguments went through
    const r = spawnSync(process.execPath, [render, proj, '--frames', '0-10'], { encoding: 'utf8', env: { ...process.env, VIDEO_STUDIO_HOME: home } });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /--frames is Remotion only/);
  } finally { rm(home); rm(proj); }
});

test('stillFrames: each scene middle and each transition midpoint', () => {
  const video = { fps: 30, duration: 200, scenes: [
    { id: 1, from: 0, dur: 60, in: { type: 'wipe-linear', dur: 18 } },
    { id: 2, from: 60, dur: 80, in: { type: 'push', dur: 20 } },
    { id: 3, from: 140, dur: 60, in: { type: 'cut' } },
    { id: 4, from: 170, dur: 30, in: { type: 'over', ms: 600 } },
  ] };
  const all = stillFrames(video);
  assert.deepEqual(all.map((f) => f.frame), [30, 70, 100, 170, 179, 185]);
  assert.equal(all[1].name, 'scene-2-in-push');
  assert.deepEqual(stillFrames(video, { at: ['mid'] }).map((f) => f.frame), [30, 100, 170, 185]);
  assert.deepEqual(stillFrames(video, { scenes: new Set(['2']) }).map((f) => f.frame), [70, 100]);
});

test('scripts run when started through a symlinked skills folder', () => {
  const d = tmpDir('link');
  try {
    const link = path.join(d, 'video-kit');
    fs.symlinkSync(path.resolve(import.meta.dirname, '..', '..'), link);
    const r = spawnSync(process.execPath, [path.join(link, 'scripts', 'render.mjs'), d, '--bogus'], { encoding: 'utf8' });
    assert.match(r.stdout, /^error: unknown flag --bogus/, 'render.mjs ran');
    const p = path.join(d, 'proj');
    for (const s of ['events.mjs']) {
      const e = spawnSync(process.execPath, [path.join(link, 'scripts', s), 'emit', p, 'build', 'progress', 'hi'], { encoding: 'utf8' });
      assert.match(e.stdout, /^ok emit/, `${s} ran`);
    }
    for (const s of ['checks.mjs', 'mix.mjs']) {
      const e = spawnSync(process.execPath, [path.join(link, 'scripts', s), '--help'], { encoding: 'utf8' });
      assert.match(e.stdout, /usage/, `${s} ran`);
    }
  } finally { rm(d); }
});

test('clearStills: a --scenes run replaces only those scenes\' stills', async () => {
  const { clearStills } = await import('../lib/render-args.mjs');
  const d = tmpDir('stills');
  try {
    for (const f of ['scene-1-mid.png', 'scene-2-mid.png', 'scene-2-in-push.png', 'scene-12-mid.png']) fs.writeFileSync(path.join(d, f), 'x');
    clearStills(d, new Set(['2']));
    assert.deepEqual(fs.readdirSync(d).sort(), ['scene-1-mid.png', 'scene-12-mid.png']);
    clearStills(d, null);
    assert.deepEqual(fs.readdirSync(d), []);
  } finally { rm(d); }
});
