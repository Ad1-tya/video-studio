#!/usr/bin/env node
// brief.mjs prefill <P> [--idea ..] [--url ..] [--brand ..] [--type ..] [--format ..] [--length 30] [--sound ..]
//                       [--reference url ...] [--footage path]
// What the user already said with /start or in chat, written for the Brief page before it opens, so they never type it
// twice. Only the fields given; a later call merges (and an empty value removes a field).
import path from 'node:path';
import { parseArgs, readJson, writeJson, cli } from './lib/json.mjs';
import { isMain, projectDir } from './lib/paths.mjs';

const HELP = `usage: brief.mjs prefill <project> [--idea "..."] [--url https://...] [--brand slug] [--type launch] [--format 16x9]
                     [--length 30] [--sound music|voice|none] [--reference url]... [--footage path]
  writes <project>/answers/brief-prefill.json { idea?, url?, brand?, type?, format?, length_s?, sound?, references?, footage? }
  with only the fields the user stated (merged with an earlier prefill; --x "" removes x). Prints the fields written.`;
const KEYS = { idea: 'idea', url: 'url', brand: 'brand', type: 'type', format: 'format', length: 'length_s', sound: 'sound', footage: 'footage' };

/** The prefill from parsed args and argv (for repeatable --reference). Validates what can be checked. */
export function prefillFrom(a, argv = []) {
  const out = {}, drop = [];
  for (const [flag, key] of Object.entries(KEYS)) {
    if (a[flag] === undefined) continue;
    const v = String(a[flag]).trim();
    if (!v) { drop.push(key); continue; }
    if (key === 'length_s') { const n = Number(v.replace(/s$/, '')); if (!(n > 0 && n <= 600)) throw new Error(`--length must be seconds (1 to 600), not "${v}"`); out.length_s = n; }
    else if (key === 'url') out.url = /^https?:\/\//.test(v) ? v : `https://${v}`;
    else if (key === 'format') { if (!/^\d+x\d+$/.test(v)) throw new Error(`--format is a ratio like 16x9, 9x16, 4x5 or 1x1, not "${v}"`); out.format = v; }
    else out[key] = v;
  }
  const refs = argv.flatMap((x, i) => (x === '--reference' ? [argv[i + 1]] : x.startsWith('--reference=') ? [x.slice(12)] : [])).filter((x) => x != null);
  if (refs.length) { const r = refs.map((x) => String(x).trim()).filter(Boolean); if (r.length) out.references = r; else drop.push('references'); }
  return { out, drop };
}

export function writePrefill(dir, { out, drop }) {
  const f = path.join(dir, 'answers', 'brief-prefill.json');
  const doc = { ...readJson(f, {}), ...out };
  for (const k of drop) delete doc[k];
  writeJson(f, doc);
  return doc;
}

if (isMain(import.meta.url)) cli(async (argv) => {
  const a = parseArgs(argv);
  const [cmd, project] = a._;
  if (cmd !== 'prefill' || !project) throw new Error('usage: brief.mjs prefill <project> [--idea ...] ...');
  const p = prefillFrom(a, argv);
  const doc = writePrefill(projectDir(project), p);
  console.log(`ok brief: prefill ${Object.keys(doc).join(', ') || 'empty'}`);
}, HELP);
