// Progress events for the studio page: Projects/<slug>/events.jsonl and timeline.json.
import fs from 'node:fs';
import path from 'node:path';
import { projectDir } from './paths.mjs';
import { readJson, writeJson } from './json.mjs';

export const KINDS = ['start', 'progress', 'done', 'error', 'wait', 'ask'];

/** Append one event line: {t, step, kind, msg, pct?, eta?}. */
export function emit(project, step, kind, msg = '', { pct, eta } = {}) {
  if (!KINDS.includes(kind)) throw new Error(`bad kind "${kind}" (use ${KINDS.join(', ')})`);
  const dir = projectDir(project);
  fs.mkdirSync(dir, { recursive: true });
  const ev = { t: new Date().toISOString(), step, kind, msg };
  if (pct !== undefined && pct !== null && pct !== '') ev.pct = Number(pct);
  if (eta !== undefined && eta !== null && eta !== '') ev.eta = Number(eta);
  fs.appendFileSync(path.join(dir, 'events.jsonl'), JSON.stringify(ev) + '\n');
  return ev;
}

/** Open a timeline entry {step, who, start, end:null}. Also emits a start event. */
export function start(project, step, who = 'claude') {
  const dir = projectDir(project);
  const f = path.join(dir, 'timeline.json');
  const tl = readJson(f, []);
  tl.push({ step, who, start: new Date().toISOString(), end: null });
  writeJson(f, tl);
  emit(project, step, 'start', '');
}

/** Close the latest open timeline entry for step. Also emits a done event. */
export function end(project, step) {
  const dir = projectDir(project);
  const f = path.join(dir, 'timeline.json');
  const tl = readJson(f, []);
  for (let i = tl.length - 1; i >= 0; i--) {
    if (tl[i].step === step && !tl[i].end) {
      tl[i].end = new Date().toISOString();
      break;
    }
  }
  writeJson(f, tl);
  emit(project, step, 'done', '');
}
