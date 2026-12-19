#!/usr/bin/env node
// dailies.mjs <project> [--tile-only] : the dailies contact sheet. Three stills per shot (start just after its entry,
// middle, end a few frames before the cut) from ONE bundle (render.mjs --stills --at start,mid,end --labels, shot
// numbers burned in by the engine), tiled in film order into out/dailies.jpg: one shot per row (two per row for
// vertical films). --tile-only re-tiles the stills already in out/dailies/.
// A failed render prints error: and the build carries on without the look (the director notes it).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs, readJson, cli } from './lib/json.mjs';
import { isMain, projectDir } from './lib/paths.mjs';
import { run } from './lib/ffmpeg.mjs';
import { emit } from './lib/events.mjs';

const HELP = `usage: dailies.mjs <project> [--tile-only]
  needs video.json (shots-to-video.mjs). Writes out/dailies/*.png and out/dailies.jpg.
  Prints "ok dailies: N shots, 3N stills -> out/dailies.jpg".`;

/** The tiling for n shots in a w x h film: { perRow, cols, rows, cellH, cellW }. */
export function dailiesGrid(n, w, h) {
  const perRow = h > w ? 2 : 1;
  const rows = Math.max(1, Math.ceil(n / perRow));
  const cellH = Math.max(180, Math.min(360, Math.floor(2600 / rows)));
  const cellW = Math.round((cellH * w) / h / 2) * 2;
  return { perRow, cols: 3 * perRow, rows, cellH, cellW };
}
/** Still files in film order: shot by shot, start, middle, end. */
export function dailiesOrder(files, video) {
  const ids = [...video.scenes].sort((a, b) => a.from - b.from).map((s) => String(s.id));
  const key = (f) => { const m = /^scene-(.+)-([abc])-(start|mid|end)\.png$/.exec(path.basename(f)); return m ? [ids.indexOf(m[1]), m[2]] : [1e9, 'z']; };
  return [...files].filter((f) => /-(a-start|b-mid|c-end)\.png$/.test(f)).sort((x, y) => { const a = key(x), b = key(y); return a[0] - b[0] || a[1].localeCompare(b[1]); });
}

if (isMain(import.meta.url)) cli(async (argv) => {
  const a = parseArgs(argv, { bool: ['tile-only'] });
  const dir = projectDir(a._[0]);
  const video = readJson(path.join(dir, 'video.json'), null);
  if (!video?.scenes?.length) throw new Error('dailies: no video.json (run shots-to-video.mjs first)');
  const out = path.join(dir, 'out', 'dailies');
  if (!a['tile-only']) {
    try { emit(dir, 'dailies', 'progress', 'Taking three stills of every shot'); } catch {}
    const render = path.join(path.dirname(fileURLToPath(import.meta.url)), 'render.mjs');
    const r = spawnSync(process.execPath, [render, dir, '--stills', '--at', 'start,mid,end', '--dir', 'dailies', '--labels', '--reason', 'dailies: three stills a shot'], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`dailies: the stills failed (${(r.stdout + r.stderr).split('\n').find((l) => /error/i.test(l)) ?? 'no output'}); carry on without the look and note it`);
  }
  const files = dailiesOrder(fs.existsSync(out) ? fs.readdirSync(out).map((f) => path.join(out, f)) : [], video);
  if (!files.length) throw new Error('dailies: no stills in out/dailies');
  const shots = files.length / 3;
  const g = dailiesGrid(Math.ceil(shots), video.width, video.height);
  // ffmpeg's tile filter reads a numbered sequence: link the stills in order into a temp folder
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vk-dailies-'));
  try {
    files.forEach((f, i) => fs.copyFileSync(f, path.join(tmp, `d-${String(i + 1).padStart(4, '0')}.png`)));
    const jpg = path.join(dir, 'out', 'dailies.jpg');
    run(['-y', '-start_number', '1', '-i', path.join(tmp, 'd-%04d.png'), '-vf', `scale=${g.cellW}:${g.cellH},tile=${g.cols}x${g.rows}:padding=6:margin=6:color=white`, '-frames:v', '1', '-q:v', '3', jpg]);
    console.log(`ok dailies: ${Math.ceil(shots)} shots, ${files.length} stills -> ${jpg}`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}, HELP);
