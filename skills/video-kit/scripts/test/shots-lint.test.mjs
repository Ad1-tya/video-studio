import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpDir, rm } from './helpers.mjs';
import { textProblems, floorPx, sizeRule, editedFields, DESIGN_FLOORS } from '../lib/text-rules.mjs';
import { lint, originality, overlap, tokens, bespokeProblems, siteMotion, TRANSITIONS } from '../shots-lint.mjs';

const script = path.resolve(import.meta.dirname, '..', 'shots-lint.mjs');
const shot = (id, start, end, extra = {}) => ({ id, scene: 'statement', start_s: start, end_s: end, ...extra });

// a slideshow: same reveal, same push, even lengths, no carries, no signature, a long end card
const SLIDESHOW = { template: 'launch', length_s: 20, shots: [
  shot(1, 0, 3.3, { type: { reveal: 'mask-up' }, camera: { push: 1.04 } }),
  shot(2, 3.3, 6.6, { type: { reveal: 'mask-up' }, camera: { push: 1.04 }, in: { type: 'cut' } }),
  shot(3, 6.6, 9.9, { type: { reveal: 'mask-up' }, camera: { push: 1.04 }, in: { type: 'wipe-torn' } }),
  shot(4, 9.9, 13.2, { scene: 'device', type: { reveal: 'mask-up' }, camera: { push: 1.04 }, in: { type: 'push' } }),
  shot(5, 13.2, 16.5, { scene: 'end-card', type: { reveal: 'mask-up' }, camera: { push: 1.04 }, props: { urlAt: 0.5 }, in: { type: 'over' } }),
] };

// every shot its own scene, every cut a named transition with its hand-off element
const bespoke = (doc) => ({ ...doc, shots: doc.shots.map((s, i) => ({ ...s, scene: `acme-${s.scene}-${s.id}`, fallback: s.scene,
  ...(i ? { in: { ...s.in, move: TRANSITIONS[i % TRANSITIONS.length] }, handoff: { id: 'ring', rect: [760, 340, 400, 400] } } : {}) })) });

const GOOD = bespoke({ template: 'launch', length_s: 20, carry: [{ id: 'laptop', kind: 'device' }], shots: [
  shot(1, 0, 1.2, { type: { reveal: 'stamp' } }),
  shot(2, 1.2, 5.5, { type: { reveal: 'mask-up' }, camera: { push: 1.04 }, signature: true, hero: true, in: { type: 'match-cut' } }),
  shot(3, 5.5, 7, { scene: 'device', type: { reveal: 'line' }, in: { type: 'push' }, carry: { id: 'laptop', to: 'screen-fill' } }),
  shot(4, 7, 13, { scene: 'pile', type: { reveal: 'stamp' }, camera: { drift: [10, 0] }, in: { type: 'wipe-torn' } }),
  shot(5, 13, 15, { scene: 'statement', type: { reveal: 'word-stagger' }, camera: { push: 1.08 }, in: { type: 'object' } }),
  shot(6, 15, 20, { scene: 'end-card', type: { reveal: 'mask-up' }, props: { urlAt: 3 }, in: { type: 'over' } }),
] });

test('shots-lint fails a slideshow on every rule', () => {
  const text = lint(SLIDESHOW).problems.join('\n');
  for (const re of [/shots 1, 2, 3, 4, 5 are not custom/, /shot 2: the cut into it has no named transition/, /hero/, /same reveal/, /same camera move/, /near-uniform/, /carry/, /signature/, /same layout/, /end card holds 2\.8 s/]) assert.match(text, re);
});

test('shots-lint passes a varied shot list', () => {
  assert.deepEqual(lint(GOOD).problems, []);
});

test('shots-lint CLI: error line and exit 1 on problems, ok line on a pass, report file written', () => {
  const d = tmpDir('lint');
  try {
    fs.writeFileSync(path.join(d, 'shots.json'), JSON.stringify(SLIDESHOW));
    const bad = spawnSync(process.execPath, [script, d, '--history', path.join(d, 'none.jsonl')], { encoding: 'utf8' });
    assert.equal(bad.status, 1);
    assert.match(bad.stdout, /^error: shots-lint: 13 problems/);
    assert.equal(JSON.parse(fs.readFileSync(path.join(d, 'shots-lint.json'), 'utf8')).pass, false);
    fs.writeFileSync(path.join(d, 'shots.json'), JSON.stringify(GOOD));
    const ok = spawnSync(process.execPath, [script, path.join(d, 'shots.json'), '--history', path.join(d, 'none.jsonl')], { encoding: 'utf8' });
    assert.match(ok.stdout, /^ok shots-lint: 6 shots, 5 carries, 6 custom/, ok.stdout);
  } finally { rm(d); }
});

test('originality: fails on another brand\'s sequence or hero, notes the same brand, allows a series', () => {
  const other = GOOD.shots.map((s) => ({ ...s }));
  let r = originality(GOOD, 'acme', [{ brand: 'preamb', type: 'launch', date: '2026-12-18', shots: other }]);
  assert.match(r.problems.join('\n'), /overlaps 100% with preamb/);
  assert.match(r.problems.join('\n'), /hero or signature shot reuses preamb/);
  const fresh = [
    { id: 1, scene: 'quote', in: { type: 'cut' } }, { id: 2, scene: 'number', in: { type: 'push' } },
    { id: 3, scene: 'team', carry: 'team-pop', hero: true }, { id: 4, scene: 'logo-build', in: { type: 'over' } },
  ];
  r = originality(GOOD, 'acme', [{ brand: 'preamb', shots: fresh }]);
  assert.deepEqual(r.problems, []);
  assert.equal(overlap(tokens(GOOD.shots), tokens(fresh)), 0);
  // a bespoke hero scene of another brand can't be reused even with a different carry
  r = originality({ shots: [{ id: 1, scene: 'paper-drop', hero: true }] }, 'acme', [{ brand: 'preamb', shots: [{ id: 9, scene: 'paper-drop', hero: true, carry: 'drop-flip' }] }]);
  assert.match(r.problems.join(), /reuses preamb's \(paper-drop\)/);
  r = originality(GOOD, 'acme', [{ brand: 'Acme', shots: other }]);
  assert.deepEqual(r.problems, []);
  assert.match(r.warnings[0], /earlier video of this brand/);
  assert.deepEqual(originality({ ...GOOD, series: true }, 'acme', [{ brand: 'acme', shots: other }]).warnings, []);
});

test('originality via the CLI reads history.jsonl, with shots given as a path', () => {
  const d = tmpDir('lintorig');
  try {
    fs.writeFileSync(path.join(d, 'shots.json'), JSON.stringify({ ...GOOD, brand: 'acme' }));
    fs.writeFileSync(path.join(d, 'old-shots.json'), JSON.stringify(GOOD));
    fs.writeFileSync(path.join(d, 'history.jsonl'), JSON.stringify({ brand: 'preamb', type: 'launch', shots: path.join(d, 'old-shots.json') }) + '\n');
    const r = spawnSync(process.execPath, [script, d, '--history', path.join(d, 'history.jsonl')], { encoding: 'utf8' });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /overlaps 100% with preamb/);
  } finally { rm(d); }
});

test('shots-lint: a carry without a kind, too many custom scenes and small sizes fail', () => {
  const doc = { ...GOOD, shots: GOOD.shots.map((s) => ({ ...s })) };
  doc.shots[2] = { ...doc.shots[2], carry: 'wobble' };
  let text = lint(doc).problems.join('\n');
  assert.match(text, /shot 3: carry "wobble" has no kind/);
  // a named move the build expands (match-cut, screen-fill...) is fine as a bare string
  const named = { ...GOOD, shots: GOOD.shots.map((s) => ({ ...s })) };
  named.shots[2] = { ...named.shots[2], carry: 'match-cut' };
  assert.doesNotMatch(lint(named).problems.join('\n'), /has no kind/);
  const small = { ...GOOD, shots: GOOD.shots.map((s) => ({ ...s })) };
  small.shots[2] = { ...small.shots[2], props: { device: 'laptop', size: 600, textSize: 40 } };
  small.shots[4] = { ...small.shots[4], props: { size: 60 } };
  small.shots[0] = { ...small.shots[0], props: { fill: 0.4 } };
  text = lint(small).problems.join('\n');
  assert.match(text, /shot 3: the device is 600 px/);
  assert.match(text, /shot 3: headline type 40 px/);
  // a launch film sizes text by the design: a small fill is fine and a statement only has to pass the headline floor
  assert.match(text, /shot 5: statement text 60 px is under the smallest for a launch video \(65 px\)/);
  assert.doesNotMatch(text, /statement fill/);
  small.shots[4] = { ...small.shots[4], props: { size: 70 } };
  assert.doesNotMatch(lint(small).problems.join('\n'), /shot 5/);
  // a talking head needs it big
  small.shots[2] = { ...small.shots[2], props: { textSize: 66 } };
  text = lint({ ...small, template: 'talking-head' }).problems.join('\n');
  assert.match(text, /shot 5: statement text 70 px is under the smallest for a talking-head video \(86 px\)/);
  assert.match(text, /shot 1: statement fill 0.4/);
  assert.match(text, /shot 3: headline type 66 px is under the smallest headline for a talking-head video \(70 px\)/);
  assert.doesNotMatch(lint({ ...small, template: 'launch' }).problems.join('\n'), /shot 3: headline type/);
  const big = { ...GOOD, shots: GOOD.shots.map((s) => ({ ...s })) };
  big.shots[2] = { ...big.shots[2], props: { device: 'laptop', size: 1500, textSize: 72 } };
  assert.deepEqual(lint(big).problems, []);
  // the end-card hold reads subtitleAt too
  const end = { ...GOOD, shots: GOOD.shots.map((s) => ({ ...s })) };
  end.shots[5] = { ...end.shots[5], props: { subtitleAt: 1 } };
  assert.match(lint(end).problems.join(), /end card holds 4\.0 s/);
});

test('shots-lint exits 1 on failure, so a chained build never runs', () => {
  const d = tmpDir('lintexit');
  try {
    fs.writeFileSync(path.join(d, 'shots.json'), JSON.stringify(SLIDESHOW));
    const r = spawnSync('/bin/sh', ['-c', `"${process.execPath}" "${script}" "${d}" --history "${d}/none" | cat; "${process.execPath}" "${script}" "${d}" --history "${d}/none" && echo BUILT`], { encoding: 'utf8' });
    assert.doesNotMatch(r.stdout, /BUILT/);
    assert.match(r.stdout, /^error: shots-lint/m);
  } finally { rm(d); }
});

test('shots-lint: the end-card hold counts from the music end hit when that is later; phones are judged by height', () => {
  const end = { ...GOOD, shots: GOOD.shots.map((s) => ({ ...s })) };
  end.shots[5] = { ...end.shots[5], props: { urlAt: 0.5 } }; // lands at 15.5, card ends at 20
  assert.match(lint(end).problems.join(), /holds 4\.5 s/);
  assert.deepEqual(lint(end, { endHit: 18 }).problems, [], 'lockup on the end hit at 18 s, 2 s hold');
  assert.match(lint(end, { endHit: 16 }).problems.join(), /holds 4\.0 s after its last element lands and the music end hit/);
  const ph = { ...GOOD, shots: GOOD.shots.map((s) => ({ ...s })) };
  ph.shots[2] = { ...ph.shots[2], props: { device: 'phone', size: 300 } };
  assert.deepEqual(lint(ph).problems, [], 'a 300 px wide phone is 615 px tall');
  ph.shots[2] = { ...ph.shots[2], props: { device: 'phone', size: 200 } };
  assert.match(lint(ph).problems.join(), /the phone is 410 px tall/);
});

test('shots-lint: every shot is a custom scene and every cut a named transition with a hand-off', () => {
  assert.deepEqual(bespokeProblems(GOOD.shots), []);
  const copy = () => ({ ...GOOD, shots: GOOD.shots.map((s) => ({ ...s, in: s.in && { ...s.in }, handoff: s.handoff && { ...s.handoff } })) });
  let d = copy();
  d.shots[1].scene = 'statement';   // a stock piece
  delete d.shots[3].fallback;       // no fallback named
  assert.match(lint(d).problems.join('\n'), /shots 2, 4 are not custom/);
  d = copy();
  delete d.shots[2].in.move;
  d.shots[3].in.move = 'crossfade';
  let text = lint(d).problems.join('\n');
  assert.match(text, /shot 3: the cut into it has no named transition/);
  assert.match(text, /shot 4: in\.move "crossfade" is not a named transition/);
  d = copy();
  delete d.shots[1].handoff;
  d.shots[2].handoff = { rect: [0, 0, 0, 300] };
  d.shots[3].handoff = [{ id: 'ring', rect: 'full' }, { id: 'word', x: 10, y: 20, w: 300, h: 80 }];
  text = lint(d).problems.join('\n');
  assert.match(text, /shot 2: the .* into it has no complete hand-off \(handoff\)/);
  assert.match(text, /shot 3: the .* into it has no complete hand-off \(id, rect\)/);
  assert.doesNotMatch(text, /shot 4/);
  // a plain cut only with a reason
  d = copy();
  d.shots[4].in = { type: 'cut' };
  delete d.shots[4].handoff;
  assert.match(lint(d).problems.join('\n'), /shot 5: the cut into it has no named transition/);
  d.shots[4].in.props = { why: 'the treatment cuts hard on the drop' };
  assert.deepEqual(lint(d).problems, []);
  // the first shot needs no transition
  d = copy();
  delete d.shots[0].in;
  assert.deepEqual(lint(d).problems, []);
});

test('shots-lint: notes when the site has high-impact motion and no shot uses it; fails on an unknown id', () => {
  const brand = { site_motion: [{ id: 'kf-marquee', impact: 'high' }, { id: 'hover-1', impact: 'low' }] };
  let r = siteMotion(GOOD, brand);
  assert.deepEqual(r.problems, []);
  assert.match(r.warnings[0], /the site moves \(kf-marquee\) and no shot uses it/);
  const cast = { ...GOOD, shots: GOOD.shots.map((s, i) => (i === 2 ? { ...s, site_motion: 'kf-marquee' } : s)) };
  assert.deepEqual(siteMotion(cast, brand), { problems: [], warnings: [], used: 1 });
  r = siteMotion({ ...GOOD, shots: GOOD.shots.map((s, i) => (i === 2 ? { ...s, site_motion: 'nope' } : s)) }, brand);
  assert.match(r.problems[0], /shot 3: site_motion "nope" is not in brand\.json/);
  assert.deepEqual(siteMotion(GOOD, { site_motion: [{ id: 'hover-1', impact: 'low' }] }).warnings, []);
  assert.deepEqual(siteMotion(GOOD, {}).warnings, []);
  // through the CLI: a pass with the note
  const d = tmpDir('lintsm');
  try {
    fs.writeFileSync(path.join(d, 'shots.json'), JSON.stringify(GOOD));
    fs.writeFileSync(path.join(d, 'brand.json'), JSON.stringify(brand));
    const ok = spawnSync(process.execPath, [script, d, '--history', path.join(d, 'none.jsonl')], { encoding: 'utf8' });
    assert.match(ok.stdout, /^ok shots-lint: .*1 note: the site moves/, ok.stdout);
  } finally { rm(d); }
});

test('text is data: words live in text fields with a role; limits are required once the scenes are built', () => {
  const withText = (text, extra = {}) => ({ ...GOOD, shots: GOOD.shots.map((s, i) => (i === 1 ? { ...s, text, ...extra } : s)) });
  assert.deepEqual(lint(withText({ headline: { value: 'Say what you need', role: 'headline' } })).problems, []);
  assert.deepEqual(lint(withText({})).problems, [], 'a shot without words');
  let t = lint(withText('Say what you need')).problems.join('\n');
  assert.match(t, /shot 2: on-screen words outside "text" \(text \(a plain string\)\)/);
  t = lint(withText({ headline: { value: 'Hi', role: 'headline' } }, { title: 'Old', props: { subtitle: 'Also old', size: 90 } })).problems.join('\n');
  assert.match(t, /shot 2: on-screen words outside "text" \(title, props\.subtitle\)/);
  t = lint(withText({ a: { value: 'Hi' }, b: 'Hi', c: { value: 'x', role: 'shout' } })).problems.join('\n');
  assert.match(t, /text\.a has no role/);
  assert.match(t, /text\.b needs \{ "value"/);
  assert.match(t, /text\.c has no role/);
  // before the scenes exist no limits are asked for; with --built they are
  const noLimits = withText({ headline: { value: 'Say what you need', role: 'headline' } });
  assert.match(lint(noLimits, { built: true }).problems.join('\n'), /shot 2: text\.headline lacks its limits \(max_chars, hard_max_chars, max_lines\)/);
  const ok = withText({ headline: { value: 'Say what you need', role: 'headline', max_chars: 22, hard_max_chars: 30, max_lines: 2, edited: true, original: 'Say it' } });
  assert.deepEqual(lint(ok, { built: true }).problems, []);
  assert.match(lint(withText({ h: { value: 'Say what you need', role: 'headline', max_chars: 22, hard_max_chars: 12, max_lines: 1 } })).problems.join('\n'), /hard_max_chars 12 is under max_chars 22[\s\S]*17 characters, over its hard limit of 12/);
  assert.deepEqual(editedFields(ok.shots), [{ shot: 2, field: 'headline', value: 'Say what you need' }]);
});

test('text size floors depend on the kind of video and the role', () => {
  assert.deepEqual([floorPx('launch', 'headline'), floorPx('launch', 'label'), floorPx('launch', 'caption')], [65, 28, 37]);
  assert.deepEqual([floorPx('talking-head', 'headline'), floorPx('talking-head', 'label'), floorPx('talking-head', 'caption')], [70, 32, 54]);
  const shots = [{ id: 1, text: { note: { value: 'Open source', role: 'label', size_px: 30 }, cap: { value: 'so we built it', role: 'caption', size_px: 40 } } }];
  assert.deepEqual(textProblems(shots, { type: 'launch' }), [], 'a launch film may keep labels and captions small');
  const t = textProblems(shots, { type: 'talking-head' }).join('\n');
  assert.match(t, /text\.note: 30 px is under the smallest label size for a talking-head video \(32 px/);
  assert.match(t, /text\.cap: 40 px is under the smallest caption size for a talking-head video \(54 px/);
  // the launch floors are the engine's own FitText minimums
  let fit = ''; try { fit = fs.readFileSync(path.resolve(import.meta.dirname, '..', '..', 'remotion', 'src', 'toolkit', 'fit.ts'), 'utf8'); } catch {}
  const m = /ROLE_MIN[^=]*=\s*(\{[^}]*\})/.exec(fit);
  if (m) assert.deepEqual(DESIGN_FLOORS, Function(`return (${m[1]})`)());
  assert.match(sizeRule('launch'), /size text by the design[\s\S]*Do not blow everything up/);
  assert.match(sizeRule('talking-head'), /captions and headlines are big/);
});
