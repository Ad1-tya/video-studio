import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { tmpDir, rm } from './helpers.mjs';
import { writeProject, boardOf } from './fixtures-board.mjs';
import { writeKitParts, PARTS } from './fixtures-kit.mjs';
import { kitEntry } from '../check-kit.mjs';
import { sheetLayout } from '../kit-sheet.mjs';
import { dailiesGrid, dailiesOrder } from '../dailies.mjs';
import { stillFrames } from '../lib/render-args.mjs';
import { syncCustom, partsHash } from '../../remotion/custom-scenes.mjs';
import { loadKit, resolveBoard } from '../lib/board.mjs';
import * as K from '../../remotion/src/lib/keyframes.mjs';

const S = path.resolve(import.meta.dirname, '..');
const KIT = path.resolve(S, '..');
const run = (s, ...a) => spawnSync(process.execPath, [s.startsWith('/') ? s : path.join(S, s), ...a], { encoding: 'utf8' });
const nm = path.join(process.env.VIDEO_STUDIO_HOME || path.join(os.homedir(), '.video-studio'), 'engine', 'remotion', 'node_modules');
const hasEsbuild = (() => { try { createRequire(path.join(nm, '..', 'package.json'))('esbuild'); return true; } catch { return false; } })();
const phone = (fn) => { const d = tmpDir('kit'); try { writeProject(d, 'phone', { kit: false }); writeKitParts(d); return fn(d); } finally { rm(d); } };

test('check-kit: real parts pass into kit.json; a place must draw through PlaceView; words and text props without limits fail', () => {
  phone((d) => {
    for (const p of Object.keys(PARTS)) { const r = run('check-kit.mjs', d, p); assert.equal(r.status, 0, r.stdout); assert.match(r.stdout, new RegExp(`^ok check-kit: ${p}`)); }
    const kit = JSON.parse(fs.readFileSync(path.join(d, 'kit.json'), 'utf8'));
    assert.deepEqual(kit.parts.map((p) => p.name), ['Phone', 'PlantCard', 'Sill']);
    const card = kit.parts.find((p) => p.name === 'PlantCard');
    assert.deepEqual(Object.keys(card.states), ['rest', 'due']);
    assert.equal(card.text_props[0].max_chars, 22);
    assert.equal(kit.parts.find((p) => p.name === 'Sill').place, true);
    // a place drawn without PlaceView
    fs.writeFileSync(path.join(d, 'custom', 'kit', 'Sill.tsx'), PARTS.Sill.replace(/PlaceView/g, 'div'));
    let r = run('check-kit.mjs', d, 'Sill');
    assert.equal(r.status, 1);
    assert.match(r.stdout, /a place draws its world inside <PlaceView/);
    fs.writeFileSync(path.join(d, 'custom', 'kit', 'Phone.tsx'), PARTS.Phone.replace('<div style={{ position: "absolute", inset: 0, background: "#ffffff", opacity: flash }} />', '<span>Take a photo</span>'));
    r = run('check-kit.mjs', d, 'Phone');
    if (hasEsbuild) assert.match(r.stdout, /words typed into the part/);
    // give up: set aside, out of kit.json, an open note for the user
    r = run('check-kit.mjs', d, 'Phone', '--give-up');
    assert.match(r.stdout, /set aside/);
    assert.ok(!JSON.parse(fs.readFileSync(path.join(d, 'kit.json'), 'utf8')).parts.some((p) => p.name === 'Phone'));
    const rev = JSON.parse(fs.readFileSync(path.join(d, 'review.json'), 'utf8'));
    assert.equal(rev.notes[0].id, 'kit-Phone');
    assert.equal(rev.round, undefined, 'no review round started');
  });
  const bad = kitEntry({ name: 'X', kind: 'ui', what: 'x', size: [10, 10], states: {}, props: { label: { type: 'text', role: 'ui', meaning: 'l' } } }, { name: 'X', file: 'f' });
  assert.ok(bad.problems.some((p) => /kit.states/.test(p)));
  assert.ok(bad.problems.some((p) => /give it max_chars/.test(p)));
});

test('the cache: a kit part re-renders only the shots that use it; data shots keep their seconds', () => {
  phone((d) => {
    for (const p of Object.keys(PARTS)) run('check-kit.mjs', d, p);
    let r = run('board-to-shots.mjs', d);
    assert.equal(r.status, 0, r.stdout);
    r = run(path.join(KIT, 'remotion', 'shots-to-video.mjs'), d);
    assert.equal(r.status, 0, r.stdout);
    const v1 = JSON.parse(fs.readFileSync(path.join(d, 'video.json'), 'utf8'));
    assert.ok(v1.scenes.every((s) => s.scene === 'timeline' && s.src));
    assert.equal(v1.scenes[0].props.board.layers[1].keyframes[0].t, 0.2, 'keyframe times stay in seconds');
    const idx = fs.readFileSync(path.join(d, 'custom', 'index.ts'), 'utf8');
    assert.match(idx, /export const kit/);
    assert.doesNotMatch(idx, /"?PlantCard"?\s*:/, 'no name: Component pairs (render.mjs keys segments by src)');
    // PlantCard is only in shot 2: changing it changes shot 2's key only
    fs.appendFileSync(path.join(d, 'custom', 'kit', 'PlantCard.tsx'), '\n// a change\n');
    run(path.join(KIT, 'remotion', 'shots-to-video.mjs'), d);
    const v2 = JSON.parse(fs.readFileSync(path.join(d, 'video.json'), 'utf8'));
    assert.equal(v2.scenes[0].src, v1.scenes[0].src, 'shot 1 does not use PlantCard');
    assert.notEqual(v2.scenes[1].src, v1.scenes[1].src);
    const k = syncCustom(d).kit;
    assert.deepEqual(Object.keys(k).sort(), ['Phone', 'PlantCard', 'Sill']);
    assert.equal(partsHash(k, ['Phone', 'Sill']), partsHash(k, ['Sill', 'Phone']));
  });
});

test('the engine compiles with a project kit (timeline player, kit sheet, places)', { skip: !hasEsbuild && 'engine not installed' }, () => {
  phone((d) => {
    syncCustom(d);
    const esbuild = createRequire(path.join(nm, '..', 'package.json'))('esbuild');
    const r = esbuild.buildSync({ entryPoints: [path.join(KIT, 'remotion', 'src', 'index.ts')], bundle: true, write: false, logLevel: 'silent', platform: 'browser', format: 'esm', jsx: 'transform',
      external: ['react', 'react-dom', 'react/*', 'remotion', 'remotion/*', '@remotion/*'], alias: { '@kit': path.join(KIT, 'remotion', 'src'), '@project': path.join(d, 'custom') }, nodePaths: [nm], tsconfigRaw: '{}', loader: { '.png': 'empty', '.svg': 'empty' } });
    assert.ok(r.outputFiles[0].text.includes('PlaceView') || r.outputFiles[0].text.length > 1000);
  });
});

test('picture passes: the kit sheet lays out every part in every state; dailies take start, middle and end of every shot in film order', () => {
  phone((d) => {
    for (const p of Object.keys(PARTS)) run('check-kit.mjs', d, p);
    const L = sheetLayout(JSON.parse(fs.readFileSync(path.join(d, 'kit.json'), 'utf8')));
    assert.equal(L.cells.length, 5);
    assert.equal(L.cells.find((c) => c.part === 'PlantCard').props.name, 'Monstera deliciosa', 'the words the site shows');
    const r = run('kit-sheet.mjs', d, '--plan');
    assert.match(r.stdout, /^ok kit-sheet: 3 parts, 5 cells/);
    const v = JSON.parse(fs.readFileSync(path.join(d, 'out', 'kit-sheet.video.json'), 'utf8'));
    assert.equal(v.scenes[0].scene, '__kit-sheet');
  });
  const video = { fps: 30, duration: 120, scenes: [{ id: 2, from: 60, dur: 60, in: { type: 'over', dur: 10 } }, { id: 1, from: 0, dur: 60 }] };
  const f = stillFrames(video, { at: ['start', 'mid', 'end'] });
  assert.deepEqual(f.map((x) => x.name), ['scene-1-a-start', 'scene-1-b-mid', 'scene-1-c-end', 'scene-2-a-start', 'scene-2-b-mid', 'scene-2-c-end']);
  assert.equal(f[3].frame, 71, 'start is just after the entry transition');
  assert.equal(f[2].frame, 56, 'end is a few frames before the cut');
  const files = f.map((x) => `/o/${x.name}.png`).reverse();
  assert.deepEqual(dailiesOrder(files, video).map((x) => path.basename(x)), f.map((x) => `${x.name}.png`));
  assert.deepEqual(dailiesGrid(11, 1920, 1080), { perRow: 1, cols: 3, rows: 11, cellH: 236, cellW: 420 });
  assert.equal(dailiesGrid(6, 1080, 1920).perRow, 2, 'vertical films: two shots a row');
});

test('continuity keeps a state\'s clock across the cut, so a change of state does not replay', () => {
  const d = tmpDir('kitc');
  try {
    writeProject(d, 'phone');
    const b = resolveBoard(boardOf('phone'), loadKit(d));
    const L = b.shots[1].layers[0];
    assert.equal(L.keyframes[0].state, 'result');
    assert.ok(Math.abs(L.stateT0 - 0.5) < 1e-6, `the phone has been in "result" for 0.5 s at the cut (${L.stateT0})`);
    assert.ok(Math.abs(K.layerAt(L, 0, { natural: [520, 1060] }).stateT - 0.5) < 1e-6);
  } finally { rm(d); }
});
