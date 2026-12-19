#!/usr/bin/env node
// board-to-shots.mjs <project> [--board file] [--out file] : board.json -> shots.json, by script, never by a model.
// Continuity is resolved here (a layer or camera that carries on starts where it was), every cut gets its engine move
// (same place: a plain cut on a continuous picture; between places: the board's designed move with its hand-off),
// text fields get their limits from the layer that draws them, and words the user edited on the page are kept.
// The engine reads shots.json as before (shots-to-video.mjs); data shots render with the built-in "timeline" scene.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, readJson, writeJson, cli } from './lib/json.mjs';
import { isMain, projectDir } from './lib/paths.mjs';
import { loadKit, boardToShots } from './lib/board.mjs';

const HELP = `usage: board-to-shots.mjs <project> [--board file] [--out file]
  writes <project>/shots.json from board.json. Prints "ok board-to-shots: N shots (D data, C custom)".`;

if (isMain(import.meta.url)) cli(async (argv) => {
  const a = parseArgs(argv);
  const dir = projectDir(a._[0]);
  const board = readJson(a.board ? path.resolve(a.board) : path.join(dir, 'board.json'));
  const out = a.out ? path.resolve(a.out) : path.join(dir, 'shots.json');
  const brand = readJson(path.join(dir, 'brand.json'), {});
  const old = fs.existsSync(out) ? readJson(out, null) : null;
  const shots = boardToShots(board, { kit: loadKit(dir), tokens: brand.motion_tokens ?? {}, type: board.template ?? readJson(path.join(dir, 'brief.json'), {}).type ?? 'launch', old });
  if (brand.name && !shots.brand) shots.brand = readJson(path.join(dir, 'state.json'), {}).brand ?? undefined;
  writeJson(out, shots);
  const data = shots.shots.filter((s) => s.data).length;
  const kept = shots.shots.reduce((n, s) => n + Object.values(s.text).filter((t) => t.edited).length, 0);
  console.log(`ok board-to-shots: ${shots.shots.length} shots (${data} data, ${shots.shots.length - data} custom)${kept ? `, ${kept} edited text field${kept > 1 ? 's' : ''} kept` : ''}`);
}, HELP);
