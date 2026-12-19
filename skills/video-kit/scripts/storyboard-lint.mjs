#!/usr/bin/env node
// storyboard-lint.mjs <project> [--script file] : is the script a real storyboard? Every shot says which real
// material of the brand it uses (a section of the site, a recording, an image, a cast object), its own composition
// (frame, layout, ground, moves) and how it joins its neighbours (in, out); the film as a whole uses the site's
// sections, does not repeat one composition or one object, and carries a world sentence. Footage-led scripts pass.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, readJson, cli } from './lib/json.mjs';
import { projectDir, isMain } from './lib/paths.mjs';
import { FOOTAGE_TYPES } from './lib/board.mjs';

const HELP = `usage: storyboard-lint.mjs <project> [--script <file>]
  checks P/script.json (or --script) as a storyboard against P/brand.json: every shot has picture { uses, frame,
  layout, moves, in, out } with real refs; the film uses real material and several sections, varies its frames and
  objects, names a site motion, and has a top-level "world". Prints "ok storyboard-lint: N shots, M with real
  material, K sections used, F frames" (plus "warn:" lines), or one line per problem and "fail storyboard-lint: N
  problems" (exit 1). A footage-led script (talking-head, testimonial) is skipped.`;

const REAL = new Set(['section', 'recording', 'image', 'object']);
const str = (x) => String(x ?? '').trim();
const idOf = (x) => (x && typeof x === 'object' ? str(x.id ?? x.slug ?? x.name) : str(x));
const listOf = (x) => (Array.isArray(x) ? x : Array.isArray(x?.sections) ? x.sections : Array.isArray(x?.clips) ? x.clips : []);

/** lint(script, ctx) -> { problems: [], warnings: [], stats }. ctx: { sections: [ids], recordings: [{id,file,section?}],
 *  files: [names under public/ and the brand folder], objects: [ids], motion: [{id, impact}], brief } */
export function lint(script = {}, ctx = {}) {
  const problems = [], warnings = [];
  const shots = script.shots ?? [];
  const type = str(script.template ?? script.type ?? ctx.brief?.type).toLowerCase();
  if (FOOTAGE_TYPES.includes(type)) return { skipped: true, problems, warnings, stats: {} };
  if (!shots.length) return { problems: ['the script has no shots'], warnings, stats: {} };
  const sections = new Set(ctx.sections ?? []), objects = new Set(ctx.objects ?? []);
  const recs = new Map((ctx.recordings ?? []).map((r) => [r.id, r]));
  const files = new Set(ctx.files ?? []);
  const recFile = (ref) => [...recs.values()].find((r) => r.file && (r.file === ref || path.basename(r.file) === path.basename(ref)));
  const name = (s, i) => `shot ${s.id ?? i + 1}`;
  const real = [], usedSections = new Set(), frames = [], refCount = new Map();
  if (!str(script.world)) problems.push('the script has no top-level "world": one paragraph saying what the brand itself is as the film\'s world');
  shots.forEach((s, i) => {
    const w = name(s, i), p = s.picture;
    if (!p || typeof p !== 'object') { problems.push(`${w}: no picture (what real material it uses, its frame, layout, moves)`); frames.push(''); real.push(false); return; }
    const uses = Array.isArray(p.uses) ? p.uses : [];
    if (!uses.length) problems.push(`${w}: picture.uses is empty (name the section, recording, image, object, logo or type it shows)`);
    for (const k of ['frame', 'layout', 'moves']) if (!str(p[k])) problems.push(`${w}: picture.${k} is missing`);
    if (i > 0 && !str(p.in)) problems.push(`${w}: picture.in is missing (how it arrives from shot ${shots[i - 1].id ?? i})`);
    if (i < shots.length - 1 && !str(p.out)) problems.push(`${w}: picture.out is missing (how it leaves into shot ${shots[i + 1].id ?? i + 2})`);
    let isReal = false;
    const seen = new Set();
    for (const u of uses) {
      const kind = str(u?.kind), ref = str(u?.ref);
      if (!['section', 'recording', 'image', 'object', 'logo', 'type'].includes(kind)) { problems.push(`${w}: uses has an unknown kind "${kind}"`); continue; }
      if (REAL.has(kind)) isReal = true;
      if (kind === 'logo' || kind === 'type') continue;
      if (!ref) { problems.push(`${w}: a ${kind} use has no ref`); continue; }
      let ok = true;
      if (kind === 'section') { ok = sections.has(ref); if (ok) usedSections.add(ref); }
      else if (kind === 'recording') {
        const r = recs.get(ref) ?? recFile(ref);
        ok = !!r || files.has(ref) || files.has(path.basename(ref)) || files.has(`recordings/${ref}`);
        const sec = str(u.section ?? r?.section);
        if (sec && sections.has(sec)) usedSections.add(sec);
      } else if (kind === 'image') ok = files.has(ref) || files.has(path.basename(ref));
      else if (kind === 'object') ok = objects.has(ref);
      if (!ok) problems.push(`${w}: ${kind} "${ref}" does not exist in the brand (not in ${kind === 'section' ? 'sections' : kind === 'object' ? 'cast_candidates' : kind === 'recording' ? 'public/recordings' : 'public/ or the brand folder'})`);
      seen.add(`${kind}:${ref}`);
    }
    for (const k of seen) refCount.set(k, (refCount.get(k) ?? 0) + 1);
    real.push(isReal);
    frames.push(str(p.frame).toLowerCase());
  });
  const n = shots.length;
  for (let i = 1; i < n; i++) if (frames[i] && frames[i] === frames[i - 1]) problems.push(`${name(shots[i], i)}: same frame "${frames[i]}" as the shot before it (change the composition)`);
  const tally = new Map();
  for (const f of frames) if (f) tally.set(f, (tally.get(f) ?? 0) + 1);
  for (const [f, c] of tally) if (c > Math.max(2, Math.floor(n * 0.4))) problems.push(`the frame "${f}" is on ${c} of ${n} shots (at most 40%): vary the compositions`);
  for (const [k, c] of refCount) if (c / n > 0.6) problems.push(`the film leans on ${k.split(':')[1]} in ${c} of ${n} shots`);
  const realN = real.filter(Boolean).length;
  if (sections.size >= 3) {
    if (realN < Math.ceil(n / 2)) problems.push(`only ${realN} of ${n} shots use real material (a section, recording, image or object of the brand); at least half should`);
    const need = Math.min(3, sections.size - 2);
    if (usedSections.size < need) problems.push(`the film uses ${usedSections.size} different section${usedSections.size === 1 ? '' : 's'} of the site; at least ${need} needed`);
  }
  const motion = ctx.motion ?? [];
  if (motion.some((m) => m.impact === 'high')) {
    const ids = new Set(motion.map((m) => m.id));
    if (!shots.some((s) => ids.has(str(s.picture?.from_site)))) warnings.push('no shot takes its motion from a high-impact site motion (picture.from_site)');
  }
  for (const [i, s] of shots.entries()) { const f = str(s.picture?.from_site); if (f && motion.length && !motion.some((m) => m.id === f)) warnings.push(`${name(s, i)}: from_site "${f}" is not a site_motion id`); }
  return { problems, warnings, stats: { shots: n, real: realN, sections: usedSections.size, frames: tally.size } };
}

/** Everything the refs resolve against, read from the project folder. */
export function context(dir, brandDir) {
  const brand = readJson(path.join(dir, 'brand.json'), {});
  const secs = listOf(brand.sections).length ? listOf(brand.sections) : listOf(readJson(path.join(dir, 'sections.json'), [])).length ? listOf(readJson(path.join(dir, 'sections.json'), [])) : listOf(readJson(path.join(dir, 'site-sections.json'), []));
  const walk = (d, rel = '', depth = 0) => { let out = []; try { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name.startsWith('.') || e.name === 'node_modules') continue; if (e.isDirectory()) { if (depth < 3) out = out.concat(walk(path.join(d, e.name), `${rel}${e.name}/`, depth + 1)); } else out.push(`${rel}${e.name}`); } } catch {} return out; };
  const dirs = [path.join(dir, 'public'), brandDir, path.join(dir, 'brand')].filter(Boolean);
  const files = [...new Set(dirs.flatMap((d) => walk(d)))];
  const recordings = dirs.flatMap((d) => listOf(readJson(path.join(d, 'recordings', 'recordings.json'), {}))).filter((c) => c?.id);
  const recById = new Map(recordings.map((r) => [r.id, r]));
  return { sections: secs.map(idOf).filter(Boolean), recordings: [...recById.values()], files, objects: listOf(brand.cast_candidates).map(idOf).filter(Boolean),
    motion: (Array.isArray(brand.site_motion) ? brand.site_motion : []).map((m) => ({ id: str(m.id), impact: str(m.impact) })), brief: readJson(path.join(dir, 'brief.json'), {}) };
}

export function report(r) {
  const out = r.warnings.map((w) => `warn: ${w}`);
  if (r.skipped) return { text: 'ok storyboard-lint: skipped (footage-led)', fail: false };
  if (r.problems.length) return { text: [...out, ...r.problems, `fail storyboard-lint: ${r.problems.length} problem${r.problems.length === 1 ? '' : 's'}`].join('\n'), fail: true };
  const s = r.stats;
  return { text: [...out, `ok storyboard-lint: ${s.shots} shots, ${s.real} with real material, ${s.sections} sections used, ${s.frames} frames`].join('\n'), fail: false };
}

if (isMain(import.meta.url)) cli(async (argv) => {
  const a = parseArgs(argv);
  if (!a._[0]) throw new Error('usage: storyboard-lint.mjs <project> [--script <file>]');
  const dir = projectDir(a._[0]);
  const script = readJson(a.script ? path.resolve(a.script) : path.join(dir, 'script.json'), null);
  if (!script) throw new Error(`no script.json in ${dir}`);
  const r = report(lint(script, context(dir, a['brand-dir'])));
  console.log(r.text);
  if (r.fail) process.exitCode = 1;
}, HELP);
