import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { tmpDir, rm } from './helpers.mjs';
import { writeProject, boardOf } from './fixtures-board.mjs';
import { writeKitParts, PARTS } from './fixtures-kit.mjs';
import { kitProblems } from '../check-scene.mjs';
import { lint, originality } from '../shots-lint.mjs';
import { boardToShots, loadKit } from '../lib/board.mjs';

const S = path.resolve(import.meta.dirname, '..');
const run = (s, ...a) => spawnSync(process.execPath, [path.join(S, s), ...a], { encoding: 'utf8' });
const SHOT = { kit: ['Sill', 'Phone'], props: { board: { place: { part: 'Sill' } } } };

test('check-scene: a custom shot uses the kit parts its board shot names and its place, and never redraws them', () => {
  const ok = 'import Phone from "../kit/Phone"; import Sill from "../kit/Sill";\nexport default () => <Sill camera={c}><Phone /></Sill>;';
  assert.deepEqual(kitProblems(ok, SHOT, ['Sill', 'Phone']), []);
  const own = 'import Phone from "../kit/Phone";\nconst Sill = () => null;\nexport default () => <AbsoluteFill style={{ background: t.bg }}><Phone /></AbsoluteFill>;';
  const p = kitProblems(own, SHOT, ['Sill', 'Phone']);
  for (const re of [/does not use it: import Sill/, /draws its own world/, /full-frame background/, /re-implements kit part Sill/]) assert.ok(p.some((x) => re.test(x)), `${re}: ${p.join('|')}`);
  assert.deepEqual(kitProblems('export default () => null;', { text: {} }, ['Sill']), [], 'older shots without a board are not judged by the kit');
});

test('check-scene CLI fails a board shot\'s custom scene that draws its own world', () => {
  const d = tmpDir('skit');
  try {
    writeProject(d, 'phone', { kit: false });
    writeKitParts(d);
    for (const p of Object.keys(PARTS)) run('check-kit.mjs', d, p);
    const b = boardOf('phone');
    b.shots[0].custom = { scene: 'sprout-snap', why: 'the shutter bursts into a field of leaves, procedural' };
    fs.writeFileSync(path.join(d, 'board.json'), JSON.stringify(b));
    assert.equal(run('board-to-shots.mjs', d).status, 0);
    fs.mkdirSync(path.join(d, 'custom', 'scenes'), { recursive: true });
    const f = path.join(d, 'custom', 'scenes', 'sprout-snap.tsx');
    fs.writeFileSync(f, 'import React from "react";\nimport { AbsoluteFill, useTokens } from "@kit/toolkit";\nexport default function S() { const t = useTokens(); return <div style={{ position: "absolute", inset: 0, background: t.bg }} />; }\n');
    let r = run('check-scene.mjs', d, 'sprout-snap', '--no-mark');
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /does not use them|draws its own world/);
    fs.writeFileSync(f, 'import React from "react";\nimport Sill from "../kit/Sill";\nimport Phone from "../kit/Phone";\nimport { useBoardShot, useCamera, useLayer, Placed } from "@kit/toolkit";\nexport default function S() { const bs = useBoardShot(); const cam = useCamera(); const ph = useLayer("phone"); return <Sill camera={cam} size={bs?.place?.size}>{ph ? <Placed x={ph.pose.x} y={ph.pose.y} natural={[520, 1060]}><Phone state={ph.state} /></Placed> : null}</Sill>; }\n');
    r = run('check-scene.mjs', d, 'sprout-snap', '--no-mark');
    assert.equal(r.status, 0, r.stdout);
  } finally { rm(d); }
});

test('shots-lint on board shots: the board owns structure; originality compares what the shots show, not "timeline"', () => {
  const d = tmpDir('sl');
  try {
    writeProject(d, 'saas');
    const a = boardToShots(boardOf('saas'), { kit: loadKit(d) });
    assert.deepEqual(lint(a).problems, []);
    writeProject(d, 'portfolio');
    const b = boardToShots(boardOf('portfolio'), { kit: loadKit(d) });
    const o = originality(a, 'saas', [{ brand: 'portfolio', shots: b.shots }]);
    assert.deepEqual(o.problems, [], 'two brands\' data films are not the same film');
    assert.ok(o.max_other < 0.6);
  } finally { rm(d); }
});
