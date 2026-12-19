#!/usr/bin/env node
// look.mjs <project> <style|mid|full|shots> [--scenes ids] [--plan] [--no-prerender] : the film's author looks at its
// own frames. One command per look: it refreshes the scene registry (shots-to-video.mjs), renders the stills in ONE
// render.mjs call (at most one bundle, reused while the code is unchanged), tiles them into one sheet and prints its path.
//   style   three stills (start, middle, end) of the given scenes (the first two scenes): the style check
//   mid     three stills of every finished scene; then the finished scenes' segments are pre-rendered in the background
//           (render.mjs --segments, under the render lock), so the preview later finds them cached
//   full    one still a second over the whole film, shot numbers burned in: the contact sheet (marks the check step)
//   shots   three stills of the scenes a feedback note touched
// Stills of scenes go to out/stills/ (the page shows them as they come); the sheet is out/look-<kind>.jpg and
// out/look.jpg (the latest look).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { parseArgs, readJson, cli } from './lib/json.mjs';
import { isMain, projectDir, kitDir, studioHome } from './lib/paths.mjs';
import { run as ffrun } from './lib/ffmpeg.mjs';
import { emit } from './lib/events.mjs';
import { buildStep, readState } from './lib/state.mjs';
import { bundleKey, bundleReady } from './lib/bundle.mjs';
import { dailiesGrid, dailiesOrder } from './dailies.mjs';

const KINDS = ['style', 'mid', 'full', 'shots'];
const HELP = `usage: look.mjs <project> <${KINDS.join('|')}> [--scenes 1,2] [--plan] [--no-prerender]
  style: three stills of --scenes (default: the first two finished scenes); mid: of every finished scene, then the finished
  scenes are pre-rendered in the background; full: one still a second over the film (marks the check step); shots:
  three stills of --scenes. --plan prints what it would do (scenes, the render call, whether the bundle is reused).
  Prints "ok look: <kind>, N scenes, M stills, bundle reused|new -> out/look-<kind>.jpg".`;
const SAY = { style: 'Claude is looking at the first frames of the film', mid: 'Claude is looking at the finished scenes', full: 'Claude is looking at the whole film, one frame a second', shots: 'Claude is looking at the shots your notes touched' };

/** The scenes a look covers: --scenes, else the finished ones (compiled or rendered on the page), else every shot
 *  whose scene file exists; style takes only the first two of them. */
export function lookScenes(dir, kind, given) {
  const shots = readJson(path.join(dir, 'shots.json'), {}).shots ?? [];
  if (given) return String(given).split(',').map((x) => x.trim()).filter(Boolean);
  const done = new Set((readState(dir).build?.scenes ?? []).filter((x) => ['compiled', 'rendered'].includes(x.status)).map((x) => String(x.id)));
  let ids = shots.filter((s) => done.has(String(s.id))).map((s) => String(s.id));
  if (!ids.length) ids = shots.filter((s) => ['.tsx', '.ts', '.jsx', '.js'].some((e) => fs.existsSync(path.join(dir, 'custom', 'scenes', `${s.scene}${e}`)))).map((s) => String(s.id));
  return kind === 'style' ? ids.slice(0, 2) : ids;
}

/** What a look does: { kind, scenes, render: [args for render.mjs], sheet, bundle: 'reused' | 'new', key }. */
export function lookPlan(dir, kind, { scenes } = {}) {
  if (!KINDS.includes(kind)) throw new Error(`look: kind must be ${KINDS.join(', ')}`);
  const ids = kind === 'full' ? [] : lookScenes(dir, kind, scenes);
  if (kind !== 'full' && !ids.length) throw new Error('look: no finished scene to look at yet (check-scene.mjs marks a scene finished)');
  const render = kind === 'full'
    ? [dir, '--stills', '--every', '1', '--dir', path.join('look', 'full'), '--labels', '--reason', 'look: full']
    : [dir, '--stills', '--at', 'start,mid,end', '--scenes', ids.join(','), '--labels', '--reason', `look: ${kind}`];
  const key = bundleKey(path.join(kitDir(), 'remotion'), path.join(dir, 'custom'));
  return { kind, scenes: ids, render, sheet: path.join(dir, 'out', `look-${kind}.jpg`), bundle: bundleReady(studioHome(), key) ? 'reused' : 'new', key };
}

/** Tile stills into one sheet with ffmpeg (white gutters). */
function tile(files, out, { cols, rows, cellW, cellH }) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vk-look-'));
  try {
    files.forEach((f, i) => fs.copyFileSync(f, path.join(tmp, `l-${String(i + 1).padStart(4, '0')}.png`)));
    ffrun(['-start_number', '1', '-i', path.join(tmp, 'l-%04d.png'), '-vf', `scale=${cellW}:${cellH},tile=${cols}x${rows}:padding=6:margin=6:color=white`, '-frames:v', '1', '-q:v', '3', out]);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
/** The contact sheet's grid for n stills of a w x h film. */
export function contactGrid(n, w, h) {
  const cols = h > w ? (n > 24 ? 10 : 8) : n > 48 ? 8 : n > 20 ? 6 : 4;
  const rows = Math.max(1, Math.ceil(n / cols));
  const cellW = h > w ? 216 : 384;
  return { cols, rows, cellW, cellH: Math.round((cellW * h) / w / 2) * 2 };
}

if (isMain(import.meta.url)) cli(async (argv) => {
  const a = parseArgs(argv, { bool: ['plan', 'no-prerender'] });
  const [p, kind] = a._;
  if (!p || !kind) throw new Error(HELP.split('\n')[0]);
  const dir = projectDir(p);
  const KIT = kitDir();
  // the registry and video.json from the current code (cheap; the render needs them)
  const s2v = spawnSync(process.execPath, [path.join(KIT, 'remotion', 'shots-to-video.mjs'), dir], { encoding: 'utf8' });
  if (s2v.status !== 0) throw new Error(`look: shots-to-video failed: ${(s2v.stdout + s2v.stderr).split('\n').find((l) => /error/i.test(l)) ?? 'no output'}`);
  const warnings = (s2v.stdout + s2v.stderr).split('\n').filter((l) => /^warning: custom scene/.test(l));
  const plan = lookPlan(dir, kind, { scenes: a.scenes });
  if (a.plan) { console.log(JSON.stringify(plan)); return; }
  // notes the director left for the author since its last look (script changes asked for in words)
  const mt = (f) => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } };
  const notesFile = path.join(dir, 'notes-for-author.md');
  const newNotes = mt(notesFile) > mt(path.join(dir, 'out', 'look.jpg'));
  if (kind === 'full') { try { buildStep(dir, 'check', 'active', { model: 'opus' }); } catch {} }
  try { emit(dir, 'build', 'progress', SAY[kind]); } catch {}
  const r = spawnSync(process.execPath, [path.join(KIT, 'scripts', 'render.mjs'), ...plan.render], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`look: the stills failed (${(r.stdout + r.stderr).split('\n').find((l) => /error/i.test(l)) ?? 'no output'})`);
  const video = readJson(path.join(dir, 'video.json'));
  let files, grid;
  if (kind === 'full') {
    const d = path.join(dir, 'out', 'look', 'full');
    files = fs.readdirSync(d).filter((f) => /^t-.*\.png$/.test(f)).sort().map((f) => path.join(d, f));
    grid = contactGrid(files.length, video.width, video.height);
  } else {
    const d = path.join(dir, 'out', 'stills');
    const want = new Set(plan.scenes);
    files = dailiesOrder(fs.readdirSync(d).filter((f) => want.has(/^scene-(.+)-[abc]-(start|mid|end)\.png$/.exec(f)?.[1])).map((f) => path.join(d, f)), video);
    const g = dailiesGrid(plan.scenes.length, video.width, video.height);
    grid = { cols: g.cols, rows: g.rows, cellW: g.cellW, cellH: g.cellH };
  }
  if (!files.length) throw new Error('look: no stills came back');
  tile(files, plan.sheet, grid);
  fs.copyFileSync(plan.sheet, path.join(dir, 'out', 'look.jpg'));
  let pre = '';
  if (kind === 'mid' && !a['no-prerender'] && readJson(path.join(dir, 'shots.json'), {}).shots?.length) {
    // the finished scenes' segments, rendered in the background while the author writes the rest (same bundle while
    // nothing changed; the render lock keeps it to one render at a time; a scene edited later renders again at the preview)
    fs.mkdirSync(path.join(dir, 'logs'), { recursive: true });
    const log = fs.openSync(path.join(dir, 'logs', 'prerender.log'), 'a');
    const child = spawn(process.execPath, [path.join(KIT, 'scripts', 'render.mjs'), dir, '--segments', plan.scenes.join(','), '--reason', 'pre-render: scenes finished at the midpoint look'], { detached: true, stdio: ['ignore', log, log] });
    child.unref();
    pre = `; pre-rendering scenes ${plan.scenes.join(',')} in the background`;
  }
  console.log(`ok look: ${kind}, ${kind === 'full' ? `${files.length} s of film` : `${plan.scenes.length} scene${plan.scenes.length === 1 ? '' : 's'}`}, ${files.length} stills, bundle ${plan.bundle}${pre} -> ${plan.sheet}`);
  for (const w of warnings) console.log(w);
  if (newNotes) console.log(`notes from the director: ${notesFile}`);
  const hs = (readJson(path.join(dir, 'helpers.json'), {}).requests ?? []).length;
  if (hs) console.log(`helpers: run helpers.mjs ${dir} list`);
}, HELP);
