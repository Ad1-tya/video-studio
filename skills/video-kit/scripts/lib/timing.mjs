// Development log: where the time goes. One line per start or end in <project>/logs/timing.jsonl:
// { ts, what, id, phase: start|end, ms? (on end: since the matching start), who?: "user", ...facts }.
// what: stage | build (a build step) | stop (the user's turn, who "user") | step (an event step) | worker | scene | fix |
// script (every kit script logs itself through cli() in json.mjs) | bundle | render | stills.
// Read it with timing.mjs. Writing never throws: a log must not break a build.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { studioHome } from './paths.mjs';

const MARKERS = ['state.json', 'brief.json', 'shots.json', 'video.json', 'events.jsonl'];
const isProject = (d) => { try { return fs.statSync(d).isDirectory() && MARKERS.some((m) => fs.existsSync(path.join(d, m))); } catch { return false; } };
const dirOf = (project) => { const abs = path.resolve(String(project)); if (fs.existsSync(abs)) return abs; const alt = path.resolve('Projects', String(project)); return fs.existsSync(alt) ? alt : abs; };
export const timingFile = (project) => path.join(dirOf(project), 'logs', 'timing.jsonl');

/** The project a script was called for, from its arguments: --project, a project folder, or a file inside one. */
export function projectFromArgs(argv) {
  const cands = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--project' && argv[i + 1]) cands.unshift(argv[i + 1]);
    else if (a.startsWith('--project=')) cands.unshift(a.slice(10));
    else if (!a.startsWith('--') && /[\\/.]/.test(a)) cands.push(a);
  }
  for (const c of cands) {
    let d = path.resolve(c);
    for (let k = 0; k < 4; k++) {
      if (isProject(d)) return d;
      const up = path.dirname(d);
      if (up === d) break;
      d = up;
    }
  }
  return null;
}

export function readTiming(project) {
  const f = timingFile(project);
  if (!fs.existsSync(f)) return [];
  const out = [];
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch {}
  }
  return out;
}

/** Append a start or end. An end carries `ms` since the latest unmatched start of the same what and id (unless given). */
export function mark(project, what, id, phase, extra = {}) {
  try {
    if (!['start', 'end'].includes(phase)) return null;
    const f = timingFile(project);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    const now = new Date();
    const line = { ts: now.toISOString(), what: String(what), id: String(id ?? ''), phase, ...extra };
    if (phase === 'end' && line.ms == null) {
      let open = null;
      for (const e of readTiming(project)) {
        if (e.what !== line.what || e.id !== line.id) continue;
        if (e.phase === 'start') open = e; else if (e.phase === 'end') open = null;
      }
      if (open) { line.ms = now - Date.parse(open.ts); if (open.who && !line.who) line.who = open.who; }
    }
    fs.appendFileSync(f, JSON.stringify(line) + '\n');
    return line;
  } catch { return null; }
}

/** A script's own run: start now, end with ms and facts on done(). No project, no log. */
export function scriptTimer(name, argv, project = projectFromArgs(argv)) {
  const t0 = Date.now();
  if (project) mark(project, 'script', name, 'start');
  return { project, done: (facts = {}) => { if (project) mark(project, 'script', name, 'end', { ms: Date.now() - t0, ...facts }); } };
}

const STAGES = ['brief', 'brand', 'build', 'feedback', 'final'];
/** Every bundle that was built and every render or stills run without a reason (render.mjs --reason), so each one
 *  can be explained: [{ what, id, ts, mode? }]. The warm-up and cached bundles need none. */
export function unexplainedRuns(lines) {
  const out = [];
  for (const e of lines) {
    if (e.phase !== 'end' || e.reason) continue;
    if (e.what === 'bundle' && e.cached !== true) out.push({ what: 'bundle', id: e.id, ts: e.ts });
    else if (e.what === 'script' && /^render(-stills|-segments)?$/.test(e.id)) out.push({ what: 'render', id: e.id, ts: e.ts, mode: e.mode });
  }
  return out;
}

/** summary(lines) -> { total_ms, user_ms, machine_ms, stages: {id: ms}, tasks: [{ what, id, runs, ms, who, first, open, cached }], repeats: [string] } */
export function summary(lines) {
  const rows = new Map();
  for (const e of lines) {
    const k = `${e.what}\u0000${e.id}`;
    const r = rows.get(k) ?? { what: e.what, id: e.id, runs: 0, ms: 0, first: e.ts, open: false, cached: 0, ends: 0 };
    if (e.who === 'user') r.who = 'user';
    if (e.phase === 'start') { r.runs++; r.open = true; if (e.model) r.models = [...new Set([...(r.models ?? []), e.model])]; }
    else { r.open = false; r.ends++; if (typeof e.ms === 'number') r.ms += e.ms; if (e.cached === true) r.cached++; }
    rows.set(k, r);
  }
  const tasks = [...rows.values()].map((r) => ({ ...r, runs: Math.max(r.runs, r.ends) })).sort((a, b) => b.ms - a.ms);
  const repeats = [];
  const once = new Set(['build', 'worker', 'scene']);
  for (const r of tasks) {
    if (r.what === 'bundle') {
      // a bundle is keyed by the code: building the same key twice is waste (the cache was missed or cleared)
      const keys = new Map();
      for (const e of lines) if (e.what === 'bundle' && e.phase === 'end' && e.cached !== true && e.key) keys.set(e.key, (keys.get(e.key) ?? 0) + 1);
      for (const [k, n] of keys) if (n > 1) repeats.push(`the engine was bundled ${n} times for the same code (${k})`);
    }
    else if (r.what === 'script' && r.id === 'render' && r.runs > 3) repeats.push(`render ran ${r.runs} times (${Math.round(r.ms / 1000)} s in all): the first cut and the one after fixes are 2`);
    else if (once.has(r.what) && r.runs > 1) repeats.push(`${r.what} ${r.id} started ${r.runs} times (${Math.round(r.ms / 1000)} s in all)`);
    else if (r.what === 'script' && ['assets', 'music-fit', 'mix', 'transcribe', 'matte'].includes(r.id) && r.runs > 2) repeats.push(`script ${r.id} ran ${r.runs} times (${Math.round(r.ms / 1000)} s in all)`);
  }
  const unexplained = unexplainedRuns(lines);
  const ts = lines.map((e) => Date.parse(e.ts)).filter((x) => !Number.isNaN(x));
  const total = ts.length ? Math.max(...ts) - Math.min(...ts) : 0;
  const user = tasks.filter((r) => r.who === 'user').reduce((n, r) => n + r.ms, 0);
  const stages = {};
  for (const s of STAGES) { const r = rows.get(`stage\u0000${s}`); if (r) stages[s] = r.ms; }
  return { total_ms: total, user_ms: user, machine_ms: Math.max(0, total - user), stages, tasks, repeats, unexplained, first: ts.length ? new Date(Math.min(...ts)).toISOString() : null };
}

/** One brand-free line per run in ~/.video-studio/timings.jsonl, so runs can be compared; a run is rewritten, not repeated. */
export function saveRun(project, sum, facts = {}) {
  try {
    const dir = dirOf(project);
    const run = crypto.createHash('sha1').update(path.basename(dir)).update(String(sum.first)).digest('hex').slice(0, 12);
    const by = (what) => Object.fromEntries(sum.tasks.filter((r) => r.what === what).map((r) => [r.id, r.ms]));
    const line = { run, date: sum.first, project: crypto.createHash('sha1').update(path.basename(dir)).digest('hex').slice(0, 8), ...facts,
      total_ms: sum.total_ms, machine_ms: sum.machine_ms, user_ms: sum.user_ms, stages: sum.stages, build: by('build'), scripts: by('script'), workers: by('worker'),
      scenes_ms: sum.tasks.filter((r) => r.what === 'scene').map((r) => r.ms), bundle_ms: by('bundle').engine ?? 0, repeats: sum.repeats.length, unexplained: sum.unexplained?.length ?? 0 };
    const f = path.join(studioHome(), 'timings.jsonl');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    const old = fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter((l) => l.trim() && !l.includes(`"run":"${run}"`)) : [];
    fs.writeFileSync(f, [...old, JSON.stringify(line)].join('\n') + '\n');
    return line;
  } catch { return null; }
}
