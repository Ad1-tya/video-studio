// state.json and review.json for the studio page: the stage, the build's named steps and Claude's review notes.
// The director writes these through events.mjs (stage | build | state | review); the page only reads them.
import fs from 'node:fs';
import path from 'node:path';
import { projectDir } from './paths.mjs';
import { readJson, writeJson } from './json.mjs';

export const STAGES = ['brief', 'brand', 'build', 'feedback', 'final'];
export const STATUSES = ['pending', 'active', 'done'];
export const KINDS = ['first', 'revision'];
/** The build's steps in order: id, label for the page, weight in the overall percent. */
export const STEPS = [
  { id: 'script', label: 'Script', w: 5 },
  { id: 'shots', label: 'Shot list', w: 10 },
  { id: 'scenes', label: 'Scenes', w: 40 },
  { id: 'cut', label: 'First cut', w: 15 },
  { id: 'review', label: "Claude's review", w: 10 },
  { id: 'fixes', label: 'Fixes', w: 15 },
  { id: 'preview', label: 'Preview', w: 5 },
];
const REVISION = { ids: ['shots', 'scenes', 'cut', 'preview'], labels: { shots: 'Your notes', cut: 'New cut' } };
const weight = (id) => STEPS.find((s) => s.id === id)?.w ?? 0;
const file = (project) => path.join(projectDir(project), 'state.json');

export const readState = (project) => readJson(file(project), {});
function save(project, state) {
  state.updated = new Date().toISOString();
  writeJson(file(project), state);
  return state;
}

/** Overall percent from the steps: done steps count whole, an active step by n/of. */
export function percent(steps) {
  const total = steps.reduce((a, s) => a + weight(s.id), 0);
  if (!total) return 0;
  let got = 0;
  for (const s of steps) {
    if (s.status === 'done') got += weight(s.id);
    else if (s.status === 'active' && s.of > 0) got += weight(s.id) * Math.min(1, (s.n ?? 0) / s.of);
  }
  return Math.round((got / total) * 100);
}

/** Start a build: every step pending. kind "first" has all seven steps; "revision" (after the user's notes) has
 *  shots, scenes, cut, preview unless `steps` names others. */
export function buildStart(project, kind = 'first', steps) {
  if (!KINDS.includes(kind)) throw new Error(`bad kind "${kind}" (use ${KINDS.join(', ')})`);
  const ids = steps?.length ? steps : kind === 'revision' ? REVISION.ids : STEPS.map((s) => s.id);
  for (const id of ids) if (!STEPS.some((s) => s.id === id)) throw new Error(`bad step "${id}" (use ${STEPS.map((s) => s.id).join(', ')})`);
  const state = readState(project);
  state.build = {
    kind,
    percent: 0,
    steps: STEPS.filter((s) => ids.includes(s.id)).map((s) => ({ id: s.id, label: (kind === 'revision' && REVISION.labels[s.id]) || s.label, status: 'pending' })),
  };
  return save(project, state);
}

/** Set one step's status (and n/of). Steps before an active or done step become done, so the bar never runs backwards. */
export function buildStep(project, id, status, { n, of } = {}) {
  if (!STATUSES.includes(status)) throw new Error(`bad status "${status}" (use ${STATUSES.join(', ')})`);
  let state = readState(project);
  if (!state.build?.steps?.length) state = buildStart(project, 'first');
  const steps = state.build.steps;
  const i = steps.findIndex((s) => s.id === id);
  if (i < 0) throw new Error(`step "${id}" is not in this ${state.build.kind} build (${steps.map((s) => s.id).join(', ')})`);
  const num = (v) => (v === undefined || v === null || v === '' ? undefined : Number(v));
  if (num(of) !== undefined) steps[i].of = num(of);
  if (num(n) !== undefined) steps[i].n = num(n);
  if (status === 'done' && steps[i].of != null) steps[i].n = steps[i].of;
  steps[i].status = status;
  if (status !== 'pending') for (let k = 0; k < i; k++) { steps[k].status = 'done'; if (steps[k].of != null) steps[k].n = steps[k].of; }
  state.build.percent = percent(steps);
  return save(project, state);
}

/** Set the stage. "feedback" is refused while a first build has a step that is not done or the review has not run:
 *  the user never sees an unreviewed cut. */
export function setStage(project, stage, { force = false } = {}) {
  if (!STAGES.includes(stage)) throw new Error(`bad stage "${stage}" (use ${STAGES.join(', ')})`);
  const state = readState(project);
  if (stage === 'feedback' && !force) {
    const open = (state.build?.steps ?? []).filter((s) => s.status !== 'done').map((s) => s.id);
    if (!state.build?.steps?.length) throw new Error('feedback needs a finished build: no build steps in state.json');
    if (open.length) throw new Error(`feedback needs a finished build: ${open.join(', ')} not done`);
    if (state.build.kind === 'first' && !(readReview(project).round >= 1)) throw new Error('feedback needs the review round: review.json has no round');
  }
  state.stage = stage;
  state.step = stage; // the old key, kept for older pages and for carrying on after a context reset
  if (stage === 'build' && !state.build) state.build = { kind: 'first', percent: 0, steps: STEPS.map((x) => ({ id: x.id, label: x.label, status: 'pending' })) };
  return save(project, state);
}

/** Merge plain keys into state.json (dotted keys nest; true/false/numbers are typed). */
export function setKeys(project, pairs) {
  const state = readState(project);
  for (const pair of pairs) {
    const eq = pair.indexOf('=');
    if (eq < 1) throw new Error(`bad pair "${pair}" (use key=value)`);
    const key = pair.slice(0, eq), raw = pair.slice(eq + 1);
    if (/^(stage|step|build)(\.|$)/.test(key)) throw new Error(`set ${key.split('.')[0]} with the stage and build commands`);
    const val = raw === 'true' ? true : raw === 'false' ? false : raw !== '' && !Number.isNaN(Number(raw)) && !/^0\d/.test(raw) ? Number(raw) : raw;
    const parts = key.split('.');
    let o = state;
    for (const p of parts.slice(0, -1)) o = o[p] && typeof o[p] === 'object' ? o[p] : (o[p] = {});
    o[parts.at(-1)] = val;
  }
  return save(project, state);
}

const reviewFile = (project) => path.join(projectDir(project), 'review.json');
export const readReview = (project) => readJson(reviewFile(project), {});

/** Bring a review.json to the contract: round, and for every note id, t0, t1, shot, text, status (open unless fixed).
 *  Older keys (t, t2) are read. */
export function normalizeReview(r = {}) {
  const notes = (r.notes ?? []).map((x, i) => {
    const t0 = Number(x.t0 ?? x.t ?? 0);
    const t1 = Number(x.t1 ?? x.t2 ?? t0);
    const { t, t2, ...rest } = x;
    return { ...rest, id: String(x.id ?? `n${i + 1}`), t0, t1: Math.max(t0, t1), shot: x.shot ?? null, text: String(x.text ?? ''), status: x.status === 'fixed' ? 'fixed' : 'open' };
  });
  return { ...r, round: Number(r.round) > 0 ? Number(r.round) : 1, notes };
}

/** Rewrite review.json in the contract shape. */
export function reviewNormalize(project) {
  if (!fs.existsSync(reviewFile(project))) throw new Error('no review.json yet');
  const r = normalizeReview(readReview(project));
  writeJson(reviewFile(project), r);
  return r;
}

/** Mark notes fixed (ids, or "must" for every must-fix) or open again; writes review.json in the contract shape. */
export function reviewMark(project, status, ids) {
  if (!['fixed', 'open'].includes(status)) throw new Error(`bad status "${status}" (use fixed, open)`);
  if (!fs.existsSync(reviewFile(project))) throw new Error('no review.json yet');
  const r = normalizeReview(readReview(project));
  const want = new Set(ids);
  const known = new Set(r.notes.map((x) => x.id));
  for (const id of want) if (id !== 'must' && id !== 'all' && !known.has(id)) throw new Error(`no note "${id}" in review.json`);
  let c = 0;
  for (const x of r.notes) if (want.has('all') || want.has(x.id) || (want.has('must') && x.must_fix)) { x.status = status; c++; }
  r.pass = r.notes.every((x) => x.status === 'fixed' || !x.must_fix);
  writeJson(reviewFile(project), r);
  return { review: r, changed: c };
}
