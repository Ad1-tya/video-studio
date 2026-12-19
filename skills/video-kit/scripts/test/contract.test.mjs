// The contract dry run: no model, no render. A consumer-app fixture goes through every scripted step of a build in
// order and the files and state the page and the director expect are checked, so the page, the director and the
// engine cannot drift apart unnoticed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { tmpDir, rm } from './helpers.mjs';
import { writeProject, boardOf } from './fixtures-board.mjs';
import { writeKitParts, PARTS } from './fixtures-kit.mjs';
import { resumePlan } from '../resume.mjs';

const S = path.resolve(import.meta.dirname, '..');
const KIT = path.resolve(S, '..');
const run = (s, ...a) => { const r = spawnSync(process.execPath, [s.includes('/') ? s : path.join(S, s), ...a], { encoding: 'utf8' }); return r; };
const ok = (r, re) => { assert.equal(r.status, 0, r.stdout + r.stderr); if (re) assert.match(r.stdout, re); return r.stdout; };
const J = (d, f) => JSON.parse(fs.readFileSync(path.join(d, f), 'utf8'));

test('contract: brief to dailies-ready, every scripted step in order, with resume at three points', () => {
  const d = tmpDir('contract');
  try {
    writeProject(d, 'phone', { kit: false });
    fs.rmSync(path.join(d, 'board.json'));
    fs.writeFileSync(path.join(d, 'directions.json'), JSON.stringify([{ id: 'd1', name: 'Snap', world: 'a window sill, then the app', recommended: true }, { id: 'd2' }, { id: 'd3' }]));
    fs.mkdirSync(path.join(d, 'answers'));
    fs.writeFileSync(path.join(d, 'answers', 'brand.json'), JSON.stringify({ approved: true, direction: 'd1' }));
    ok(run('events.mjs', 'stage', d, 'build'));
    ok(run('events.mjs', 'build', d, 'script', 'active', '--model', 'opus'));
    // the script: a drafted script is used only when it passes the density bar
    const b = boardOf('phone');
    fs.writeFileSync(path.join(d, 'script.json'), JSON.stringify({ length_s: b.length_s, facts: b.facts, shots: b.shots.map((s) => ({ id: s.id, start: s.start_s, end: s.end_s, facts: s.facts })) }));
    ok(run('board-lint.mjs', d, '--script'), /^ok board-lint: script, 3\/3 facts/);
    ok(run('events.mjs', 'build', d, 'script', 'done'));
    // resume point 1: script done, no storyboard yet
    assert.equal(resumePlan(d).next, 'board');
    ok(run('board-lint.mjs', d, '--kit-spec'), /^ok board-lint: kit-spec/);
    fs.writeFileSync(path.join(d, 'board.json'), JSON.stringify(b));
    ok(run('events.mjs', 'build', d, 'board', 'active', '--model', 'opus'));
    // kit-builders finish one by one; resume point 2: one part still missing
    writeKitParts(d);
    fs.rmSync(path.join(d, 'custom', 'kit', 'PlantCard.tsx'));
    for (const p of ['Sill', 'Phone']) ok(run('check-kit.mjs', d, p), /^ok check-kit/);
    ok(run('board-lint.mjs', d), /^ok board-lint: board, 2 shots \(2 data, 0 custom\), 2 places, 3\/3 facts/);
    ok(run('events.mjs', 'build', d, 'board', 'done'));
    let r = resumePlan(d);
    assert.equal(r.next, 'kit');
    assert.deepEqual(r.todo, ['build PlantCard']);
    assert.ok(r.skip.includes('kit parts Phone,Sill') && r.skip.includes('kit-spec') && r.skip.includes('directions'));
    writeKitParts(d);
    ok(run('check-kit.mjs', d, 'PlantCard'));
    ok(run('kit-sheet.mjs', d, '--plan'), /3 parts, 5 cells/);
    ok(run('events.mjs', 'build', d, 'kit', 'done'));
    // assembly
    ok(run('board-to-shots.mjs', d), /^ok board-to-shots: 2 shots/);
    ok(run('shots-lint.mjs', d), /^ok shots-lint/);
    ok(run('scene-pack.mjs', d), /^ok scene-pack: 2 shots/);
    assert.ok(fs.readFileSync(path.join(d, 'pack', 'shot-2.md'), 'utf8').includes('Carried on'), 'the shot file names what carries on');
    assert.ok(fs.readFileSync(path.join(d, 'scene-pack.md'), 'utf8').includes('### `PlantCard` (ui)'));
    ok(run('events.mjs', 'build', d, 'scenes', 'active', '--model', 'sonnet'));
    for (const s of b.shots) {
      ok(run('events.mjs', 'build', d, 'scene', String(s.id), 'reading', '--model', 'sonnet'));
      const mine = JSON.parse(JSON.stringify(s));
      for (const L of mine.layers) L.behaviours = [...(L.behaviours ?? []), { kind: 'drift', amp: 4 }];
      fs.writeFileSync(path.join(d, 'drafts', 'anim', `shot-${s.id}.json`), JSON.stringify(mine));
      ok(run('board-shot.mjs', d, String(s.id), path.join(d, 'drafts', 'anim', `shot-${s.id}.json`)), /^ok board-shot/);
    }
    // an animator that moves the words out of the safe area is refused; the board is unchanged
    const bad = JSON.parse(JSON.stringify(b.shots[0])); bad.layers[1].keyframes[0].y = 60;
    fs.writeFileSync(path.join(d, 'bad.json'), JSON.stringify(bad));
    assert.equal(run('board-shot.mjs', d, '1', path.join(d, 'bad.json'), '--no-mark').status, 1);
    assert.ok(J(d, 'board.json').shots[0].layers[0].behaviours.some((x) => x.kind === 'drift'));
    ok(run('board-to-shots.mjs', d));
    ok(run('events.mjs', 'build', d, 'scenes', 'done'));
    ok(run(path.join(KIT, 'remotion', 'shots-to-video.mjs'), d), /^ok video.json: 2 scenes/);
    // resume point 3: every shot compiled, no look yet
    r = resumePlan(d);
    assert.equal(r.next, 'dailies');
    assert.deepEqual(r.done, ['script', 'board', 'kit', 'scenes']);
    assert.deepEqual(r.todo, ['render the dailies']);
    ok(run('events.mjs', 'build', d, 'dailies', 'active', '--model', 'opus'));
    fs.writeFileSync(path.join(d, 'review.json'), JSON.stringify({ round: 1, version: 'dailies', pass: true, notes: [] }));
    ok(run('events.mjs', 'review', d, 'normalize'));
    ok(run('events.mjs', 'build', d, 'fixes', 'done'));
    assert.match(run('events.mjs', 'stage', d, 'feedback').stdout, /^error: feedback needs a finished build: preview not done/);
    ok(run('events.mjs', 'build', d, 'preview', 'done'));
    ok(run('events.mjs', 'stage', d, 'feedback'));
    // what the page reads
    const st = J(d, 'state.json');
    assert.equal(st.stage, 'feedback');
    assert.deepEqual(st.build.steps.map((s) => [s.id, s.label, s.status]), [['script', 'Script', 'done'], ['board', 'Storyboard', 'done'], ['kit', 'Kit', 'done'], ['scenes', 'Shots', 'done'], ['dailies', "Claude's look", 'done'], ['fixes', 'Fixes', 'done'], ['preview', 'Preview', 'done']]);
    assert.equal(st.build.percent, 100);
    assert.deepEqual(st.build.scenes.map((x) => [x.id, x.status]), [['1', 'compiled'], ['2', 'compiled']]);
    // the timing log: every step with its model, every script run
    const t = fs.readFileSync(path.join(d, 'logs', 'timing.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    for (const [id, model] of [['script', 'opus'], ['board', 'opus'], ['scenes', 'sonnet'], ['dailies', 'opus']]) assert.equal(t.find((x) => x.what === 'build' && x.id === id && x.phase === 'start')?.model, model, id);
    for (const sc of ['board-lint', 'board-to-shots', 'check-kit', 'board-shot', 'scene-pack', 'kit-sheet']) assert.ok(t.some((x) => x.what === 'script' && x.id === sc), sc);
    ok(run('timing.mjs', d, '--no-save'));
    assert.equal(resumePlan(d).next, 'feedback');
  } finally { rm(d); }
});

test('resume: before the build it never restarts a finished stop; a dead worker shows as stale', () => {
  const d = tmpDir('resume');
  try {
    assert.equal(resumePlan(d).next, 'brief');
    fs.writeFileSync(path.join(d, 'brief.json'), '{}');
    assert.equal(resumePlan(d).next, 'brand');
    writeProject(d, 'type', { kit: false });
    fs.mkdirSync(path.join(d, 'answers'), { recursive: true });
    fs.writeFileSync(path.join(d, 'answers', 'brand.json'), '{}');
    assert.equal(resumePlan(d).next, 'script', 'no script yet');
    ok(run('events.mjs', 'build', d, 'scene', '2', 'reading'));
    assert.deepEqual(resumePlan(d).stale, ['scene 2']);
    const cli = ok(run('resume.mjs', d), /^ok resume: next script; skip brand-scout, kit-spec; stale scene 2/);
    assert.ok(cli);
  } finally { rm(d); }
});

test('resume: a footage-led video (talking head) never goes to the storyboard or the kit', () => {
  const d = tmpDir('resume-th');
  try {
    fs.writeFileSync(path.join(d, 'brief.json'), JSON.stringify({ type: 'talking-head', footage: ['clip.mp4'] }));
    fs.mkdirSync(path.join(d, 'answers'));
    fs.writeFileSync(path.join(d, 'answers', 'brand.json'), '{}');
    ok(run('events.mjs', 'stage', d, 'build'));
    ok(run('events.mjs', 'build', d, 'start', '--steps', 'script,scenes,dailies,fixes,preview'));
    assert.equal(resumePlan(d).next, 'script');
    fs.writeFileSync(path.join(d, 'script.json'), JSON.stringify({ shots: [{ id: 1 }] }));
    fs.writeFileSync(path.join(d, 'shots.json'), JSON.stringify({ shots: [{ id: 1, scene: 'th-open' }] }));
    let r = resumePlan(d);
    assert.equal(r.next, 'scenes');
    assert.deepEqual(r.todo, ['shots 1']);
    ok(run('events.mjs', 'build', d, 'scene', '1', 'compiled'));
    assert.equal(resumePlan(d).next, 'dailies');
    // the look could not run: the round closes with an open note and the build can finish
    ok(run('events.mjs', 'review', d, 'skip', '--why', 'the stills failed to render'), /^ok review: round 1 closed without a look, 1 open/);
    ok(run('events.mjs', 'build', d, 'preview', 'done'));
    ok(run('events.mjs', 'stage', d, 'feedback'));
    assert.deepEqual(J(d, 'state.json').build.steps.map((s) => s.id), ['script', 'scenes', 'dailies', 'fixes', 'preview']);
    assert.equal(J(d, 'review.json').notes[0].id, 'look-skipped');
  } finally { rm(d); }
});
