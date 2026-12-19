#!/usr/bin/env node
// board-lint.mjs <project> [--board file] [--script [file]] [--kit-spec] : the storyboard's checks, no model, no render.
// Default: board.json (schema, places, same-place vs between-place cuts, layers and keyframes through the camera,
// safe area for the ratio, motion, nothing empty, custom shots with a reason) plus the content-density bar, and
// kit-spec.json when it is there. --script: only the density bar on script.json (or the draft named), so a drafted
// script is accepted only when it passes. --kit-spec: only kit-spec.json.
import path from 'node:path';
import { parseArgs, readJson, writeJson, cli } from './lib/json.mjs';
import { isMain, projectDir } from './lib/paths.mjs';
import { loadKit, corpus, density, lintBoard, lintKitSpec } from './lib/board.mjs';

const HELP = `usage: board-lint.mjs <project> [--board file] [--script [file]] [--kit-spec] [--no-density]
  prints "ok board-lint: ..." or "error: board-lint: N problems: ..." (exit 1); details in <project>/board-lint.json`;

export function runLint(dir, { board: boardFile, script, kitSpec, noDensity } = {}) {
  const brand = readJson(path.join(dir, 'brand.json'), {});
  const cp = noDensity ? null : corpus(dir);
  const out = { problems: [], notes: [], stats: {} };
  if (script) {
    const f = typeof script === 'string' ? path.resolve(script) : path.join(dir, 'script.json');
    const doc = readJson(f);
    const d = density(doc, cp ?? corpus(dir));
    out.problems.push(...d.problems); out.stats.density = d.stats; out.what = 'script';
    return out;
  }
  const spec = readJson(path.join(dir, 'kit-spec.json'), null);
  if (spec) out.problems.push(...lintKitSpec(spec, brand));
  if (kitSpec) { if (!spec) out.problems.push('no kit-spec.json'); out.what = 'kit-spec'; out.stats.parts = spec?.parts?.length ?? 0; return out; }
  const bf = boardFile ? path.resolve(boardFile) : path.join(dir, 'board.json');
  const board = readJson(bf);
  const r = lintBoard(board, { kit: loadKit(dir), tokens: brand.motion_tokens ?? {}, corpus: cp, directions: readJson(path.join(dir, 'directions.json'), []), type: board.template });
  out.problems.push(...r.problems); out.notes.push(...r.notes); out.stats = r.stats; out.what = 'board';
  return out;
}

if (isMain(import.meta.url)) cli(async (argv) => {
  const a = parseArgs(argv, { bool: ['kit-spec', 'no-density'] });
  const dir = projectDir(a._[0]);
  let script = a.script;
  if (argv.includes('--script') && (script === undefined || String(script).startsWith('--'))) script = true;
  const r = runLint(dir, { board: a.board, script, kitSpec: a['kit-spec'], noDensity: a['no-density'] });
  writeJson(path.join(dir, r.what === 'script' ? 'script-lint.json' : 'board-lint.json'), { pass: !r.problems.length, ...r });
  const st = r.stats.density ? `, ${r.stats.density.grounded}/${r.stats.density.need} facts` : '';
  if (r.problems.length) throw new Error(`board-lint: ${r.problems.length} problem${r.problems.length > 1 ? 's' : ''}: ${r.problems.slice(0, 6).join(' | ')}`);
  console.log(`ok board-lint: ${r.what}${r.stats.shots != null ? `, ${r.stats.shots} shots (${r.stats.data} data, ${r.stats.custom} custom), ${r.stats.places} place${r.stats.places === 1 ? '' : 's'}` : ''}${st}${r.notes.length ? `; note: ${r.notes.join('; ')}` : ''}`);
}, HELP);
