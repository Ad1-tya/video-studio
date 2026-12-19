#!/usr/bin/env node
// kit-sheet.mjs <project> [--plan] : every kit part in every state on ONE still, labelled (out/kit-sheet.png), for
// one look before any shot is assembled. A one-frame video of the engine's "__kit-sheet" scene, rendered through
// render.mjs --stills (the same bundle cache; the bundle is the one the shots will use while the kit is unchanged).
// --plan writes the sheet's video file and prints the layout without rendering (tests, dry runs).
// A failed render prints error: and the build carries on without the look (the director notes it).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs, readJson, writeJson, cli } from './lib/json.mjs';
import { isMain, projectDir } from './lib/paths.mjs';
import { emit } from './lib/events.mjs';

const HELP = `usage: kit-sheet.mjs <project> [--plan]
  needs kit.json (check-kit.mjs writes it). Writes out/kit-sheet.video.json and out/kit-sheet.png.
  Prints "ok kit-sheet: N parts, M cells -> out/kit-sheet.png".`;

/** The sheet's cells and size: one cell per part and state, the state's props and the words the site shows. */
export function sheetLayout(kit, { cell = [480, 400], maxCols = 4 } = {}) {
  const cells = [];
  for (const p of kit.parts ?? []) {
    const states = p.states && typeof p.states === 'object' && !Array.isArray(p.states) ? Object.entries(p.states) : (p.states ?? ['rest']).map((s) => [s, {}]);
    const words = Object.fromEntries((p.text_props ?? []).map((t) => [t.prop, t.site_value ?? t.prop]));
    for (const [state, props] of (states.length ? states : [['rest', {}]])) cells.push({ part: p.name, state, props: { ...words, ...(props ?? {}) }, size: p.size ?? [400, 300], place: !!p.place || p.kind === 'place' });
  }
  const cols = Math.max(1, Math.min(maxCols, Math.ceil(Math.sqrt(cells.length * 1.4))));
  const rows = Math.max(1, Math.ceil(cells.length / cols));
  const even = (n) => Math.ceil(n / 2) * 2;
  return { cells, cols, cell, width: even(cols * cell[0]), height: even(rows * cell[1]) };
}

if (isMain(import.meta.url)) cli(async (argv) => {
  const a = parseArgs(argv, { bool: ['plan'] });
  const dir = projectDir(a._[0]);
  const kit = readJson(path.join(dir, 'kit.json'), null);
  if (!kit?.parts?.length) throw new Error('kit-sheet: no kit.json with parts (check-kit.mjs writes it as each part passes)');
  const L = sheetLayout(kit);
  const prev = readJson(path.join(dir, 'video.json'), {});
  const video = { fps: 30, width: L.width, height: L.height, duration: 1, brand: prev.brand ?? readJson(path.join(dir, 'brand.json'), {}), template: 'launch',
    scenes: [{ id: 'kit', scene: '__kit-sheet', from: 0, dur: 1, props: { cells: L.cells, cols: L.cols, cell: L.cell } }], audio: null, quality: 'final' };
  const vf = path.join(dir, 'out', 'kit-sheet.video.json');
  writeJson(vf, video);
  if (a.plan) { console.log(`ok kit-sheet: ${kit.parts.length} parts, ${L.cells.length} cells, ${L.width}x${L.height} (plan only)`); return; }
  try { emit(dir, 'kit', 'progress', 'Laying out every piece of the kit on one sheet'); } catch {}
  const render = path.join(path.dirname(fileURLToPath(import.meta.url)), 'render.mjs');
  const r = spawnSync(process.execPath, [render, dir, '--stills', '--video', path.relative(dir, vf), '--dir', 'kit-sheet', '--at', 'mid', '--quality', 'final', '--reason', 'kit sheet'], { encoding: 'utf8' });
  const still = path.join(dir, 'out', 'kit-sheet', 'scene-kit-mid.png');
  if (r.status !== 0 || !fs.existsSync(still)) throw new Error(`kit-sheet: the render failed (${(r.stdout + r.stderr).split('\n').find((l) => /error/i.test(l)) ?? 'no still'}); carry on without the kit look and note it`);
  fs.copyFileSync(still, path.join(dir, 'out', 'kit-sheet.png'));
  console.log(`ok kit-sheet: ${kit.parts.length} parts, ${L.cells.length} cells -> ${path.join(dir, 'out', 'kit-sheet.png')}`);
}, HELP);
