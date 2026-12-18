// Progress events for the studio page: Projects/<slug>/events.jsonl and timeline.json.
// One line per event: {ts, step, kind, msg, pct?, eta?, who?}. Older lines used `t`; readEvents() accepts both.
import fs from 'node:fs';
import path from 'node:path';
import { projectDir } from './paths.mjs';
import { readJson, writeJson } from './json.mjs';
import { mark } from './timing.mjs';

export const KINDS = ['start', 'progress', 'done', 'error', 'wait', 'ask'];
export const WHO = ['claude', 'user', 'chat'];

/** Append one event line: {ts, step, kind, msg, pct?, eta?, who?}. */
export function emit(project, step, kind, msg = '', { pct, eta, who } = {}) {
  if (!KINDS.includes(kind)) throw new Error(`bad kind "${kind}" (use ${KINDS.join(', ')})`);
  if (who && !WHO.includes(who)) throw new Error(`bad who "${who}" (use ${WHO.join(', ')})`);
  const dir = projectDir(project);
  fs.mkdirSync(dir, { recursive: true });
  const ev = { ts: new Date().toISOString(), step, kind, msg };
  if (pct !== undefined && pct !== null && pct !== '') ev.pct = Number(pct);
  if (eta !== undefined && eta !== null && eta !== '') ev.eta = Number(eta);
  if (who) ev.who = who;
  fs.appendFileSync(path.join(dir, 'events.jsonl'), JSON.stringify(ev) + '\n');
  // the development log (logs/timing.jsonl): every step's start and end; a user stop is the user's time, not the machine's
  const what = who === 'user' ? 'stop' : 'step';
  if (kind === 'start') mark(dir, what, step, 'start', who === 'user' ? { who } : {});
  else if (kind === 'done' || kind === 'error') mark(dir, what, step, 'end', kind === 'error' ? { error: true } : {});
  return ev;
}

/** Read events.jsonl; every event gets `ts` (copied from the old `t` key when needed). Bad lines are skipped. */
export function readEvents(project) {
  const f = path.join(projectDir(project), 'events.jsonl');
  if (!fs.existsSync(f)) return [];
  const out = [];
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      const e = JSON.parse(line);
      if (e.ts == null && e.t != null) e.ts = e.t;
      out.push(e);
    } catch {}
  }
  return out;
}

/** Run fn while holding <file>.lock (created exclusively, stale after 10 s), so parallel workers don't drop timeline entries. */
export function withLock(file, fn) {
  const lock = file + '.lock';
  const until = Date.now() + 5000;
  for (;;) {
    try { fs.closeSync(fs.openSync(lock, 'wx')); break; } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      try { if (Date.now() - fs.statSync(lock).mtimeMs > 10000) fs.rmSync(lock, { force: true }); } catch {}
      if (Date.now() > until) { fs.rmSync(lock, { force: true }); continue; }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 15);
    }
  }
  try { return fn(); } finally { fs.rmSync(lock, { force: true }); }
}

/** Open a timeline entry {step, who, start, end:null}. Also emits a start event carrying `who`
 *  (who "user" marks a user stop, so the page shows it as the user's turn, not as work in progress). */
export function start(project, step, who = 'claude') {
  const dir = projectDir(project);
  const f = path.join(dir, 'timeline.json');
  withLock(f, () => {
    const tl = readJson(f, []);
    tl.push({ step, who, start: new Date().toISOString(), end: null });
    writeJson(f, tl);
  });
  emit(project, step, 'start', '', { who });
}

/** Close the latest open timeline entry for step. Also emits a done event. */
export function end(project, step) {
  const dir = projectDir(project);
  const f = path.join(dir, 'timeline.json');
  let who;
  withLock(f, () => {
    const tl = readJson(f, []);
    for (let i = tl.length - 1; i >= 0; i--) {
      if (tl[i].step === step && !tl[i].end) {
        tl[i].end = new Date().toISOString();
        who = tl[i].who;
        break;
      }
    }
    writeJson(f, tl);
  });
  emit(project, step, 'done', '', { who });
}
