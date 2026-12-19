#!/usr/bin/env node
// board-shot.mjs <project> <shot id> <file> | --give-up : an animator's refined shot goes into board.json.
// The animator (one per shot, in parallel) writes its shot as JSON to its own file; this script takes only what an
// animator may change (camera, layers: keyframes, behaviours, hold, z, props) and keeps the rest from the board
// (id, times, place, exit, words, facts, custom), lints the board with the new shot under a lock, and on a pass writes
// board.json and marks the shot compiled on the page (its round can end). A data shot cannot fail to compile, so
// this lint is its check. --give-up keeps the board's own key poses for the shot (already linted) and marks it
// compiled: the director escalates that shot to Opus.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, readJson, writeJson, cli } from './lib/json.mjs';
import { isMain, projectDir } from './lib/paths.mjs';
import { withLock } from './lib/events.mjs';
import { buildScene } from './lib/state.mjs';
import { loadKit, lintBoard } from './lib/board.mjs';

const HELP = `usage: board-shot.mjs <project> <shot id> <shot.json> [--no-mark] | <project> <shot id> --give-up
  Prints "ok board-shot: shot 3 (4 layers, 9 keys)" or "error: board-shot: shot 3: <problems>".`;
export const ANIMATOR_FIELDS = ['camera', 'layers'];

/** The board with one shot's animator fields replaced, and the problems that belong to that shot (or that it causes
 *  in the next shot through continuity). -> { board, problems } */
export function mergeShot(board, id, shot, { kit, tokens, directions } = {}) {
  const b = JSON.parse(JSON.stringify(board));
  const i = (b.shots ?? []).findIndex((s) => String(s.id) === String(id));
  if (i < 0) return { board, problems: [`no shot ${id} in board.json`] };
  const problems = [];
  for (const k of ANIMATOR_FIELDS) if (shot[k] !== undefined) b.shots[i][k] = shot[k];
  // words stay the board's: a layer may only bind fields the shot has, and text values are never the animator's
  const changed = ['start_s', 'end_s', 'place', 'text', 'facts', 'custom'].filter((k) => shot[k] !== undefined && JSON.stringify(shot[k]) !== JSON.stringify(board.shots[i][k]));
  if (changed.length) problems.push(`shot ${id}: ${changed.join(', ')} ${changed.length > 1 ? 'are' : 'is'} the storyboard's, not the animator's (kept as on the board)`);
  const r = lintBoard(b, { kit, tokens, directions });
  const next = b.shots[i + 1]?.id;
  problems.push(...r.problems.filter((p) => p.startsWith(`shot ${id}:`) || p.startsWith(`shot ${id} `) || (next != null && p.startsWith(`shot ${next} `) && /jumps at the cut/.test(p))));
  return { board: b, problems: problems.filter((p) => !/kept as on the board/.test(p)), notes: problems.filter((p) => /kept as on the board/.test(p)) };
}

if (isMain(import.meta.url)) cli(async (argv) => {
  const a = parseArgs(argv, { bool: ['give-up', 'no-mark'] });
  const [project, id, file] = a._;
  if (!project || id == null) throw new Error('usage: board-shot.mjs <project> <shot id> <shot.json> | --give-up');
  const dir = projectDir(project);
  const bf = path.join(dir, 'board.json');
  if (a['give-up']) {
    if (!a['no-mark']) try { buildScene(dir, id, 'compiled'); } catch {}
    console.log(`ok board-shot: shot ${id} keeps the storyboard's key poses (escalate it to Opus if it needs more)`);
    return;
  }
  if (!file || !fs.existsSync(path.resolve(file))) throw new Error(`board-shot: no shot file ${file ?? ''}`);
  let shot;
  try { shot = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')); } catch (e) { throw new Error(`board-shot: shot ${id}: not JSON (${e.message})`); }
  if (shot.shots) shot = shot.shots.find((s) => String(s.id) === String(id)) ?? {};
  const brand = readJson(path.join(dir, 'brand.json'), {});
  const kit = loadKit(dir);
  const out = withLock(bf, () => {
    const board = readJson(bf);
    const r = mergeShot(board, id, shot, { kit, tokens: brand.motion_tokens ?? {}, directions: readJson(path.join(dir, 'directions.json'), []) });
    if (!r.problems.length) writeJson(bf, r.board);
    return r;
  });
  if (out.problems.length) throw new Error(`board-shot: ${out.problems.join(' | ')}`);
  if (!a['no-mark']) try { buildScene(dir, id, 'compiled'); } catch {}
  const s = out.board.shots.find((x) => String(x.id) === String(id));
  const keys = (s.layers ?? []).reduce((n, l) => n + (l.keyframes ?? []).length, 0) + (s.camera ?? []).length;
  console.log(`ok board-shot: shot ${id} (${(s.layers ?? []).length} layers, ${keys} keys)${out.notes.length ? `; note: ${out.notes.join('; ')}` : ''}`);
}, HELP);
