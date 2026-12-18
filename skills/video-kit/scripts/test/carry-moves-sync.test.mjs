// The lint and the build must agree on which bare carry names are real moves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CARRY_MOVES } from '../shots-lint.mjs';
const src = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../remotion/shots-to-video.mjs'), 'utf8');
test('shots-lint CARRY_MOVES matches shots-to-video MOVES', () => {
  const m = src.match(/const MOVES = new Set\(\[([^\]]*)\]\)/);
  assert.ok(m, 'MOVES found in shots-to-video.mjs');
  const build = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]).sort();
  assert.deepEqual([...CARRY_MOVES].sort(), build);
});
