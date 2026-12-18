import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpDir, rm } from './helpers.mjs';
import { percent, normalizeReview } from '../lib/state.mjs';

const script = path.resolve(import.meta.dirname, '..', 'events.mjs');
const sh = (...a) => spawnSync(process.execPath, [script, ...a], { encoding: 'utf8' });
const state = (d) => JSON.parse(fs.readFileSync(path.join(d, 'state.json'), 'utf8'));
const review = (d) => JSON.parse(fs.readFileSync(path.join(d, 'review.json'), 'utf8'));

test('build steps: first build has the seven steps, statuses and percent move forward, other keys survive', () => {
  const d = tmpDir('state');
  try {
    assert.match(sh('state', d, 'engine=remotion', 'files.brief=brief.json', 'choices.music=true').stdout, /^ok state: engine, files\.brief, choices\.music/);
    assert.match(sh('stage', d, 'build').stdout, /^ok stage: build/);
    let s = state(d);
    assert.equal(s.stage, 'build');
    assert.equal(s.step, 'build');
    assert.equal(s.engine, 'remotion');
    assert.equal(s.choices.music, true);
    assert.deepEqual(s.build.steps.map((x) => x.id), ['script', 'shots', 'scenes', 'cut', 'review', 'fixes', 'preview']);
    assert.deepEqual(s.build.steps[4], { id: 'review', label: "Claude's review", status: 'pending' });
    assert.equal(s.build.kind, 'first');
    assert.equal(s.build.percent, 0);
    assert.match(sh('build', d, 'scenes', 'active', '--n', '3', '--of', '6').stdout, /^ok build: scenes active, first, 35%/);
    s = state(d);
    assert.deepEqual(s.build.steps.slice(0, 3).map((x) => x.status), ['done', 'done', 'active']);
    assert.deepEqual([s.build.steps[2].n, s.build.steps[2].of], [3, 6]);
    assert.equal(s.files.brief, 'brief.json');
    assert.ok(!Number.isNaN(Date.parse(s.updated)));
    sh('build', d, 'scenes', 'done');
    assert.equal(state(d).build.steps[2].n, 6);
    assert.match(sh('build', d, 'nope', 'done').stdout, /^error: step "nope"/);
    assert.match(sh('build', d, 'cut', 'half').stdout, /^error: bad status/);
    assert.match(sh('state', d, 'stage=feedback').stdout, /^error: set stage with the stage and build commands/);
    assert.match(sh('stage', d, 'party').stdout, /^error: bad stage/);
  } finally { rm(d); }
});

test('feedback opens only after every build step and the review round are done', () => {
  const d = tmpDir('stategate');
  try {
    assert.match(sh('stage', d, 'feedback').stdout, /^error: feedback needs a finished build/);
    sh('build', d, 'start');
    sh('build', d, 'cut', 'done');
    let r = sh('stage', d, 'feedback');
    assert.equal(r.status, 1);
    assert.match(r.stdout, /^error: feedback needs a finished build: review, fixes, preview not done/);
    sh('build', d, 'preview', 'done');
    assert.equal(state(d).build.percent, 100);
    assert.match(sh('stage', d, 'feedback').stdout, /^error: feedback needs the review round/);
    assert.notEqual(state(d).stage, 'feedback');
    fs.writeFileSync(path.join(d, 'review.json'), JSON.stringify({ round: 1, notes: [] }));
    assert.match(sh('stage', d, 'feedback').stdout, /^ok stage: feedback/);
    assert.equal(state(d).stage, 'feedback');
  } finally { rm(d); }
});

test('a revision has its own steps and kind, and returns to feedback without a new review round', () => {
  const d = tmpDir('staterev');
  try {
    assert.match(sh('build', d, 'start', '--kind', 'revision').stdout, /^ok build: start, revision, 0%/);
    let s = state(d);
    assert.equal(s.build.kind, 'revision');
    assert.deepEqual(s.build.steps.map((x) => x.id), ['shots', 'scenes', 'cut', 'preview']);
    assert.equal(s.build.steps[0].label, 'Your notes');
    assert.match(sh('build', d, 'review', 'active').stdout, /^error: step "review" is not in this revision build/);
    sh('build', d, 'preview', 'done');
    assert.match(sh('stage', d, 'feedback').stdout, /^ok stage: feedback/);
    assert.deepEqual(state(d).build.steps.map((x) => x.status), ['done', 'done', 'done', 'done']);
    sh('build', d, 'start', '--kind', 'revision', '--steps', 'scenes,cut,review,preview');
    assert.deepEqual(state(d).build.steps.map((x) => x.id), ['scenes', 'cut', 'review', 'preview']);
    assert.match(sh('build', d, 'start', '--kind', 'third').stdout, /^error: bad kind/);
  } finally { rm(d); }
});

test('percent counts done steps whole and an active step by n/of', () => {
  assert.equal(percent([{ id: 'script', status: 'done' }, { id: 'scenes', status: 'active', n: 1, of: 4 }, { id: 'cut', status: 'pending' }]), 25);
  assert.equal(percent([]), 0);
});

test('review.json: old keys are read, notes get ids and a status, and notes are marked fixed', () => {
  const d = tmpDir('review');
  try {
    assert.match(sh('review', d, 'fixed', 'must').stdout, /^error: no review\.json yet/);
    fs.writeFileSync(path.join(d, 'review.json'), JSON.stringify({ version: 'preview-v1', notes: [
      { t: 3.9, t2: 5.2, shot: 2, must_fix: true, kind: 'creative', text: 'Reads as a slide' },
      { id: 'n7', t0: 8, shot: 4, must_fix: false, text: 'Motif missing' },
      { id: 'n9', t0: 12, t1: 13, shot: 5, must_fix: true, text: 'Cut does not join' },
    ] }));
    assert.match(sh('review', d, 'normalize').stdout, /^ok review: round 1, 3 notes, 3 open/);
    let r = review(d);
    assert.deepEqual(r.notes[0], { shot: 2, must_fix: true, kind: 'creative', text: 'Reads as a slide', id: 'n1', t0: 3.9, t1: 5.2, status: 'open' });
    assert.deepEqual([r.notes[1].t0, r.notes[1].t1], [8, 8]);
    assert.match(sh('review', d, 'fixed', 'n1').stdout, /^ok review: 1 fixed, 2 open/);
    assert.equal(review(d).pass, false, 'a must-fix is still open');
    assert.match(sh('review', d, 'fixed', 'must').stdout, /^ok review: 2 fixed, 1 open/);
    r = review(d);
    assert.deepEqual(r.notes.map((x) => x.status), ['fixed', 'open', 'fixed']);
    assert.equal(r.pass, true);
    assert.equal(r.round, 1);
    assert.match(sh('review', d, 'fixed', 'zz').stdout, /^error: no note "zz"/);
  } finally { rm(d); }
  assert.equal(normalizeReview({ round: 2, notes: [{ text: 'x', status: 'fixed' }] }).notes[0].status, 'fixed');
});
