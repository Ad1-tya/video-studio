// Progress events for the studio page: Projects/<slug>/events.jsonl and timeline.json.
// One line per event: {ts, step, kind, msg, pct?, eta?, who?}. Older lines used `t`; readEvents() accepts both.
import fs from 'node:fs';
import path from 'node:path';
import { projectDir } from './paths.mjs';
import { readJson, writeJson } from './json.mjs';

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

/** Open a timeline entry {step, who, start, end:null}. Also emits a start event carrying `who`
 *  (who "user" marks a user stop, so the page shows it as the user's turn, not as work in progress). */
export function start(project, step, who = 'claude') {
  const dir = projectDir(project);
  const f = path.join(dir, 'timeline.json');
  const tl = readJson(f, []);
  tl.push({ step, who, start: new Date().toISOString(), end: null });
  writeJson(f, tl);
  emit(project, step, 'start', '', { who });
}

/** Close the latest open timeline entry for step. Also emits a done event. */
export function end(project, step) {
  const dir = projectDir(project);
  const f = path.join(dir, 'timeline.json');
  const tl = readJson(f, []);
  let who;
  for (let i = tl.length - 1; i >= 0; i--) {
    if (tl[i].step === step && !tl[i].end) {
      tl[i].end = new Date().toISOString();
      who = tl[i].who;
      break;
    }
  }
  writeJson(f, tl);
  emit(project, step, 'done', '', { who });
}
