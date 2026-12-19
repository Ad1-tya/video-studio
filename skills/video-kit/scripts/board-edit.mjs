#!/usr/bin/env node
// board-edit.mjs <project> --edits '<json>' | --file edits.json [--dry-run] : the page's keyframe and layer edits,
// without Claude, like the Text editor. Each edit: { shot, layer? ("camera" or omitted: the camera), keyframe?: index,
// t?: seconds, field: x|y|w|scale|rotate|opacity|t|ease|state|props.<name>|zoom (camera)|start (a layer's first key,
// shifting all its keys), value }. Validates the edits and lints the shots they touch; on a pass writes board.json,
// regenerates shots.json and appends each edit to logs/board-edits.jsonl. Prints the shots to re-render:
// "ok board-edit: 2 edits, re-render 3,4". Nothing is written when any edit fails.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, readJson, writeJson, cli } from './lib/json.mjs';
import { isMain, projectDir } from './lib/paths.mjs';
import { loadKit, applyEdits, boardToShots } from './lib/board.mjs';

const HELP = `usage: board-edit.mjs <project> --edits '[{"shot":2,"layer":"card","keyframe":1,"field":"x","value":640}]' [--dry-run]
  or --file edits.json. Prints "ok board-edit: N edits, re-render <ids>" or "error: board-edit: ...".`;

export function editBoard(dir, edits, { dryRun = false } = {}) {
  const board = readJson(path.join(dir, 'board.json'));
  const brand = readJson(path.join(dir, 'brand.json'), {});
  const kit = loadKit(dir);
  const r = applyEdits(board, edits, { kit, tokens: brand.motion_tokens ?? {}, ctx: { directions: readJson(path.join(dir, 'directions.json'), []) } });
  if (r.errors.length || dryRun) return r;
  writeJson(path.join(dir, 'board.json'), r.board);
  const sf = path.join(dir, 'shots.json');
  writeJson(sf, boardToShots(r.board, { kit, tokens: brand.motion_tokens ?? {}, type: r.board.template ?? 'launch', old: readJson(sf, null) }));
  fs.mkdirSync(path.join(dir, 'logs'), { recursive: true });
  const ts = new Date().toISOString();
  fs.appendFileSync(path.join(dir, 'logs', 'board-edits.jsonl'), edits.map((e) => JSON.stringify({ ts, ...e })).join('\n') + '\n');
  return r;
}

if (isMain(import.meta.url)) cli(async (argv) => {
  const a = parseArgs(argv, { bool: ['dry-run'] });
  const dir = projectDir(a._[0]);
  const raw = a.file ? fs.readFileSync(path.resolve(a.file), 'utf8') : a.edits;
  if (!raw) throw new Error('board-edit: give --edits <json> or --file <file>');
  let edits;
  try { edits = JSON.parse(raw); } catch (e) { throw new Error(`board-edit: edits are not JSON: ${e.message}`); }
  if (!Array.isArray(edits)) edits = [edits];
  const r = editBoard(dir, edits, { dryRun: a['dry-run'] });
  if (r.errors.length) throw new Error(`board-edit: ${r.errors.join(' | ')}`);
  console.log(`ok board-edit: ${edits.length} edit${edits.length > 1 ? 's' : ''}${a['dry-run'] ? ' (dry run)' : ''}, re-render ${r.rerender.join(',') || 'none'}`);
}, HELP);
