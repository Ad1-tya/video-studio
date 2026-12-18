// Every SKILL.md must parse as strict YAML front matter, or `npx skills add` silently skips it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../');
for (const dir of fs.readdirSync(root)) {
  const f = path.join(root, dir, 'SKILL.md');
  if (!fs.existsSync(f)) continue;
  test(`${dir}/SKILL.md front matter is strict YAML`, () => {
    const m = fs.readFileSync(f, 'utf8').match(/^---\n([\s\S]*?)\n---\n/);
    assert.ok(m, 'front matter block');
    for (const line of m[1].split('\n')) {
      const kv = line.match(/^([A-Za-z_-]+):\s(.*)$/);
      if (!kv) continue;
      const v = kv[2];
      if (/^["'[{|>]/.test(v) || v === '') continue;
      assert.ok(!/:\s/.test(v), `${kv[1]} has an unquoted ": " (quote the value)`);
    }
    assert.match(m[1], /^name: /m);
    assert.match(m[1], /^description: /m);
  });
}
