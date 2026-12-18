// Text as data: shots.json text fields reach every scene, and words typed into a scene file are found.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpDir, rm } from './helpers.mjs';
import { findLiteralText } from '../../remotion/custom-scenes.mjs';

const s2v = path.resolve(import.meta.dirname, '..', '..', 'remotion', 'shots-to-video.mjs');

test('shots-to-video: text fields go to scene.text and props; a plain string stays as it was', () => {
  const d = tmpDir('textfields');
  try {
    fs.writeFileSync(path.join(d, 'brand.json'), JSON.stringify({ name: 'Acme' }));
    fs.writeFileSync(path.join(d, 'shots.json'), JSON.stringify({ fps: 30, shots: [
      { id: 1, scene: 'statement', start_s: 0, end_s: 2, text: 'Old form' },
      { id: 2, scene: 'acme-two', fallback: 'statement', start_s: 2, end_s: 4, text: {
        kicker: { value: 'New', role: 'label', max_chars: 8, hard_max_chars: 12, max_lines: 1 },
        headline: { value: 'Say it once', role: 'headline', max_chars: 14, hard_max_chars: 22, max_lines: 2, box_px: [900, 300], size_px: 120, original: 'Say it', edited: true },
      } },
      { id: 3, scene: 'end-card', start_s: 4, end_s: 6, text: { title: { value: 'Acme', role: 'headline', max_chars: 4, hard_max_chars: 5, max_lines: 1 }, url: 'acme.test' } },
    ] }));
    const r = spawnSync(process.execPath, [s2v, d], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const v = JSON.parse(fs.readFileSync(path.join(d, 'video.json'), 'utf8'));
    const [a, b, c] = v.scenes;
    assert.equal(a.props.text, 'Old form');
    assert.equal(a.text, undefined);
    assert.deepEqual(b.text.headline, { role: 'headline', value: 'Say it once', max_chars: 14, hard_max_chars: 22, max_lines: 2, box_px: [900, 300], size_px: 120 });
    assert.equal(b.text.kicker.role, 'label');
    assert.equal(b.props.text, 'Say it once', 'the fallback stock scene draws the headline');
    assert.equal(b.props.kicker, 'New');
    assert.equal(c.props.title, 'Acme');
    assert.equal(c.props.url, 'acme.test');
    assert.deepEqual(c.text.url, { role: 'headline', value: 'acme.test' });
    assert.doesNotMatch(r.stdout, /unknown field/);
  } finally { rm(d); }
});

const SCENE = `import React from "react";
import { FitText, useText } from "@kit/toolkit";
// a comment with Words in it
export default function S({ props }) {
  const stat = useText("stat");
  console.log("debug words here");
  return (
    <div aria-label="decorative shape" className="big card" style={{ fontFamily: "Helvetica Neue" }}>
      <FitText field="headline" kind="stamp" />
      <span>{stat.value}%</span>
      <span>→ 24 / 7 · A</span>
      <p>Hello there</p>
      {props.on ? "Switched on" : "—"}
      <Reveal text="Typed line" />
      <Ticker to={3} suffix=" users" prefix="$" />
    </div>
  );
}`;
for (const parser of ['ts', 'regex']) {
  test(`findLiteralText (${parser}): flags typed words, leaves punctuation, numbers, aria and debug strings`, () => {
    const r = findLiteralText(SCENE, { parser });
    if (parser === 'regex') assert.equal(r.parser, 'regex');
    const texts = r.literals.map((l) => l.text);
    assert.ok(texts.includes('Hello there'));
    assert.ok(texts.includes('Typed line'));
    assert.equal(r.literals.find((l) => l.text === 'Hello there').line, 12);
    assert.equal(r.literals.find((l) => l.text === 'Typed line').where, 'prop:text');
    if (r.parser === 'ts') {
      assert.deepEqual(texts, ['Hello there', 'Switched on', 'Typed line', 'users']);
      assert.equal(r.literals[1].where, 'expr');
    }
    for (const t of texts) assert.doesNotMatch(t, /decorative|debug|Helvetica|card|comment/);
    assert.deepEqual(findLiteralText('export default () => <i>{n} × 3 %</i>;', { parser }).literals, []);
  });
}

test('the example scenes type no words', () => {
  const dir = path.resolve(import.meta.dirname, '..', '..', 'remotion', 'examples', 'launch', 'custom', 'scenes');
  for (const f of fs.readdirSync(dir)) assert.deepEqual(findLiteralText(fs.readFileSync(path.join(dir, f), 'utf8')).literals, [], f);
});
