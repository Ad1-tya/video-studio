import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { tmpDir, rm } from './helpers.mjs';
import { KINDS, boardOf, kitOf, writeProject } from './fixtures-board.mjs';
import { corpus, density, grounded, lintBoard, lintKitSpec, loadKit, resolveBoard, boardToShots, applyEdits, DENSITY } from '../lib/board.mjs';
import { runLint } from '../board-lint.mjs';
import * as K from '../../remotion/src/lib/keyframes.mjs';

const S = path.resolve(import.meta.dirname, '..');
const run = (s, ...a) => spawnSync(process.execPath, [path.join(S, s), ...a], { encoding: 'utf8' });
const withProject = (kind, fn, opts) => { const d = tmpDir(`board-${kind}`); try { writeProject(d, kind, opts); return fn(d); } finally { rm(d); } };
const lintOf = (d, board) => lintBoard(board, { kit: loadKit(d), corpus: corpus(d), directions: JSON.parse(fs.readFileSync(path.join(d, 'directions.json'), 'utf8')) });

test('keyframes: sparse keys fill forward, ease, hold a state, and sample deterministically', () => {
  const keys = [{ t: 0, x: 0, y: 10, state: 'a' }, { t: 1, x: 100, ease: 'linear' }, { t: 2, state: 'b' }];
  assert.equal(K.sampleKeys(keys, 0.5).x, 50);
  assert.equal(K.sampleKeys(keys, 0.5).y, 10);
  assert.equal(K.sampleKeys(keys, 1.5).state, 'a');
  assert.equal(K.sampleKeys(keys, 2.5).state, 'b');
  assert.ok(Math.abs(K.sampleKeys(keys, 2.5).stateT - 0.5) < 1e-9);
  const e = K.easeFn('enter');
  assert.ok(e(0.5) > 0.5 && e(0) === 0 && e(1) === 1);
  assert.equal(K.easeFn('hold')(0.99), 0);
  assert.ok(Math.abs(K.easeFn('spring')(1) - 1) < 1e-9);
  const L = { id: 'n', behaviours: [{ kind: 'count-up', prop: 'value', t: 0, dur: 1 }, { kind: 'type-on', prop: 'title', t: 0, dur: 1 }], bind: { value: 'v', title: 'h' } };
  const a = K.behave(L, 1, { texts: { v: '4,200', h: 'Hello' } });
  assert.equal(a.props.value, '4,200');
  assert.equal(a.props.title, 'Hello');
  assert.equal(K.behave(L, 0.5, { texts: { v: '4,200', h: 'Hello' } }).props.title, 'He');
  assert.deepEqual(K.toPlace(K.toFrame([10, 20], { x: 50, y: 60, zoom: 2 }, [100, 100]), { x: 50, y: 60, zoom: 2 }, [100, 100]), [10, 20]);
});

test('the four kinds of brand pass the board lint (one place, two places with a carry, a zoom through, a light ground)', () => {
  for (const kind of Object.keys(KINDS)) withProject(kind, (d) => {
    const r = runLint(d, {});
    assert.deepEqual(r.problems, [], `${kind}: ${r.problems.join(' | ')}`);
    const cli = run('board-lint.mjs', d);
    assert.match(cli.stdout, /^ok board-lint: board, \d+ shots/, cli.stdout + cli.stderr);
    assert.ok(fs.existsSync(path.join(d, 'board-lint.json')));
  });
});

test('density: a thin script fails, a dense one passes, an invented fact does not count', () => {
  withProject('saas', (d) => {
    const cp = corpus(d);
    assert.ok(grounded('Invoices match bank lines', cp).ok);
    assert.ok(!grounded('Revolutionize your workflow forever', cp).ok, 'generic lines are not the brand');
    assert.ok(!grounded('5,000 finance teams', cp).ok, 'a number the brand never said');
    const thin = { length_s: 30, facts: [{ id: 'f1', text: '4,200 finance teams' }, { id: 'f2', text: 'Close your books in 3 days' }, { id: 'f3', text: 'Built for the future of finance' }],
      shots: [{ id: 1, start: 0, end: 10, facts: ['f1'] }, { id: 2, start: 10, end: 20, facts: ['f3'] }, { id: 3, start: 20, end: 30, facts: ['f2'] }] };
    const r = density(thin, cp);
    assert.equal(r.ok, false);
    assert.equal(r.stats.need, Math.ceil(30 / DENSITY.seconds_per_fact));
    assert.ok(r.problems.some((p) => /thin: 2 grounded facts/.test(p)), r.problems.join('|'));
    assert.ok(r.problems.some((p) => /fact f3 .* not in the brand's own words/.test(p)));
    assert.deepEqual(r.stats.empty_shots, [2]);
    const words = ['4,200 finance teams', 'Close your books in 3 days', 'Invoices match bank lines automatically', 'Export to QuickBooks and Xero', 'SOC 2 Type II', 'monthly recurring revenue', 'Revenue dashboard', 'ledgerly.io', 'QuickBooks', 'Xero'];
    const dense = { length_s: 30, facts: words.map((t, i) => ({ id: `f${i}`, text: t })), shots: [0, 1, 2, 3, 4].map((i) => ({ id: i + 1, facts: [`f${2 * i}`, `f${2 * i + 1}`] })) };
    assert.deepEqual(density(dense, cp).problems, []);
    // the CLI on a script
    fs.writeFileSync(path.join(d, 'script.json'), JSON.stringify(thin));
    const cli = run('board-lint.mjs', d, '--script');
    assert.equal(cli.status, 1);
    assert.match(cli.stdout, /error: board-lint: .*thin/);
  });
});

test('a brand without a website: the kit and uploads are the sources', () => {
  withProject('type', (d) => {
    fs.rmSync(path.join(d, 'sources'), { recursive: true });
    const cp = corpus(d);
    assert.ok(grounded('Halde', cp).ok, 'brand.json alone grounds the name');
    assert.ok(!grounded('Roasted on Tuesdays', cp).ok);
    fs.mkdirSync(path.join(d, 'sources'));
    fs.writeFileSync(path.join(d, 'sources', 'brand-guide.md'), 'Roasted on Tuesdays in Oslo'); // text pulled from a PDF
    assert.ok(grounded('Roasted on Tuesdays', corpus(d)).ok);
  });
});

test('transitions: same place moves the camera or the parts; a swap between places only when the direction asks', () => {
  withProject('saas', (d) => {
    const b = boardOf('saas');
    b.shots[0].exit = { move: 'push' };
    assert.ok(lintOf(d, b).problems.some((p) => /exit "push" inside one place/.test(p)));
  });
  withProject('phone', (d) => {
    const b = boardOf('phone');
    b.shots[0].exit = { move: 'slide' };
    assert.ok(lintOf(d, b).problems.some((p) => /swaps one whole picture/.test(p)));
    fs.writeFileSync(path.join(d, 'directions.json'), JSON.stringify([{ id: 'd1', hard_change_of_place: true }]));
    assert.ok(!lintOf(d, b).problems.some((p) => /swaps one whole picture/.test(p)));
    const c = boardOf('phone');
    c.shots[0].exit = { move: 'carry', layer: 'nope' };
    assert.ok(lintOf(d, c).problems.some((p) => /needs exit.layer/.test(p)));
    c.shots[0].exit = { move: 'cut' };
    assert.ok(lintOf(d, c).problems.some((p) => /plain cut to another place needs exit.why/.test(p)));
  });
});

test('picture rules: still layers, a camera past the edge, words outside the 9:16 safe area, an empty frame, a missing part', () => {
  withProject('type', (d) => {
    const b = boardOf('type');
    b.shots[0].camera = [{ t: 0, x: 960, y: 540, zoom: 1 }]; // no camera move
    b.shots[0].layers[0].keyframes = [{ t: 0, x: 1400, y: 540 }]; // nothing moves the photo
    let p = lintOf(d, b).problems;
    assert.ok(p.some((x) => /layer photo: still for 2.5 s/.test(x)), p.join('|'));
    b.shots[0].layers[0].hold = true;
    assert.ok(!lintOf(d, b).problems.some((x) => /layer photo: still/.test(x)));
    b.shots[0].camera = [{ t: 0, x: 960, y: 540, zoom: 0.8 }];
    assert.ok(lintOf(d, b).problems.some((x) => /camera shows past the edge/.test(x)));
    const c = boardOf('type');
    c.shots[0].layers = c.shots[0].layers.map((l) => ({ ...l, keyframes: [{ ...l.keyframes[0], opacity: 0 }, { t: 1, opacity: 1 }] }));
    assert.ok(lintOf(d, c).problems.some((x) => /shot 1: nothing on screen at 0/.test(x)));
    c.shots[1].layers[0].part = 'Banner';
    assert.ok(lintOf(d, c).problems.some((x) => /part Banner is not in the kit/.test(x)));
    const e = boardOf('type');
    e.shots[0].text.extra = { value: 'Oslo', role: 'label' };
    assert.ok(lintOf(d, e).problems.some((x) => /text field "extra" is drawn by no layer/.test(x)));
  });
  withProject('phone', (d) => {
    const b = boardOf('phone');
    b.shots[0].layers[1].keyframes[0].y = 120; // the headline at the very top of a 9:16 frame
    assert.ok(lintOf(d, b).problems.some((x) => /words leave the 9x16 safe area/.test(x)));
  });
});

test('custom shots need a reason; data shots are the default', () => {
  withProject('portfolio', (d) => {
    const b = boardOf('portfolio');
    b.shots[1].custom = { scene: 'mira-glaze' };
    assert.ok(lintOf(d, b).problems.some((x) => /custom shot without a reason/.test(x)));
    b.shots[1].custom.why = 'the glaze runs down the vessel as a fluid simulation';
    assert.ok(!lintOf(d, b).problems.some((x) => /custom/.test(x)));
  });
});

test('kit-spec lint', () => {
  const ok = lintKitSpec({ places: KINDS.saas.spec.places, parts: KINDS.saas.spec.parts }, KINDS.saas.brand);
  assert.deepEqual(ok, []);
  const bad = lintKitSpec({ places: [{ id: 'x', part: 'Card' }], parts: [{ name: 'card', kind: 'thing', size: [1], states: [], colours: ['Neon'], slots: [{ prop: 'a' }] }, { name: 'Card', kind: 'ui', what: 'c', size: [1, 1], states: ['rest'] }] }, KINDS.saas.brand);
  for (const re of [/PascalCase/, /kind must be/, /size \[w, h\]/, /states/, /colour "Neon"/, /slot a needs prop and role/, /must have kind "place"/]) assert.ok(bad.some((x) => re.test(x)), `${re}: ${bad.join('|')}`);
});

test('continuity: a layer that carries on starts where it was; a carry keeps its place on the frame', () => {
  withProject('saas', (d) => {
    const kit = loadKit(d);
    const r = resolveBoard(boardOf('saas'), kit);
    const chart = r.shots[1].layers.find((l) => l.id === 'chart');
    assert.equal(chart.keyframes[0].t, 0);
    assert.equal(chart.keyframes[0].x, 1100);
    assert.equal(chart.keyframes[0].state, 'filled');
    assert.deepEqual([r.shots[1].camera[0].x, r.shots[1].camera[0].y, r.shots[1].camera[0].zoom], [1100, 600, 1.1], 'the camera carries on');
    const b = boardOf('saas');
    b.shots[1].layers[0].keyframes = [{ t: 0, x: 400, y: 600 }];
    assert.ok(lintOf(d, b).problems.some((x) => /jumps at the cut/.test(x)));
  });
  withProject('phone', (d) => {
    const kit = loadKit(d);
    const b = boardOf('phone');
    const r = resolveBoard(b, kit);
    const end = K.layerAt(b.shots[0].layers[0], 2.5, { natural: [520, 1060] });
    const camA = K.cameraAt(b.shots[0].camera, 2.5, {});
    const camB = K.cameraAt(r.shots[1].camera, 0, {});
    const p0 = r.shots[1].layers[0].keyframes[0];
    const fa = K.toFrame([end.pose.x, end.pose.y], camA, [1080, 1920]), fb = K.toFrame([p0.x, p0.y], camB, [1080, 1920]);
    assert.ok(Math.abs(fa[0] - fb[0]) < 0.5 && Math.abs(fa[1] - fb[1]) < 0.5, 'the carried phone is on the same frame point');
  });
});

test('board -> shots: data shots on the timeline scene, cuts by place, limits from the layer, the user\'s words kept', () => {
  withProject('phone', (d) => {
    const old = { shots: [{ id: 2, text: { name: { value: 'Swiss cheese plant', role: 'ui', edited: true, original: 'Monstera deliciosa' } } }] };
    fs.writeFileSync(path.join(d, 'shots.json'), JSON.stringify(old));
    const cli = run('board-to-shots.mjs', d);
    assert.match(cli.stdout, /^ok board-to-shots: 2 shots \(2 data, 0 custom\), 1 edited text field kept/, cli.stdout);
    const s = JSON.parse(fs.readFileSync(path.join(d, 'shots.json'), 'utf8'));
    assert.equal(s.ratio, '9x16');
    assert.equal(s.shots[0].scene, 'timeline');
    assert.deepEqual(s.shots[0].camera, { push: 1, drift: [0, 0] }, 'the engine adds no camera of its own');
    assert.equal(s.shots[1].in.move, 'object-carry');
    assert.equal(s.shots[1].handoff.id, 'phone');
    assert.equal(s.shots[1].text.name.value, 'Swiss cheese plant');
    assert.equal(s.shots[1].text.name.edited, true);
    assert.equal(s.shots[1].text.name.max_chars, 22);
    assert.ok(s.shots[0].text.snap.max_chars > 0 && s.shots[0].text.snap.hard_max_chars >= s.shots[0].text.snap.max_chars);
    assert.deepEqual(s.shots[1].kit.sort(), ['Phone', 'PlantCard']);
    assert.equal(s.shots[1].props.board.layers[0].keyframes[0].t, 0, 'continuity resolved before the engine');
  });
  withProject('saas', (d) => {
    const s = boardToShots(boardOf('saas'), { kit: loadKit(d) });
    assert.equal(s.shots[1].in.move, 'stage');
    assert.equal(s.shots[1].in.type, 'cut');
    assert.deepEqual(s.shots[0].kit.sort(), ['RevenueChart', 'Workspace']);
  });
});

test('board-edit: a keyframe change is checked, applied, and re-renders the shots that carry on from it', () => {
  withProject('saas', (d) => {
    run('board-to-shots.mjs', d);
    let r = run('board-edit.mjs', d, '--edits', JSON.stringify([{ shot: 1, layer: 'chart', keyframe: 0, field: 'x', value: 1050 }]));
    assert.match(r.stdout, /^ok board-edit: 1 edit, re-render 1,2,3/, r.stdout);
    const b = JSON.parse(fs.readFileSync(path.join(d, 'board.json'), 'utf8'));
    assert.equal(b.shots[0].layers[0].keyframes[0].x, 1050);
    assert.ok(fs.readFileSync(path.join(d, 'logs', 'board-edits.jsonl'), 'utf8').includes('"value":1050'));
    r = run('board-edit.mjs', d, '--edits', JSON.stringify([{ shot: 3, layer: 'url', keyframe: 0, field: 'x', value: 99 }, { shot: 2, layer: 'ghost', keyframe: 0, field: 'x', value: 1 }]));
    assert.equal(r.status, 1);
    assert.match(r.stdout, /no layer "ghost"/);
    assert.equal(JSON.parse(fs.readFileSync(path.join(d, 'board.json'), 'utf8')).shots[2].layers[2].keyframes[0].x, 1200, 'nothing applied when one edit fails');
    r = run('board-edit.mjs', d, '--edits', JSON.stringify({ shot: 3, layer: 'head', keyframe: 0, field: 'x', value: 300 }));
    assert.equal(r.status, 1, 'an edit that pushes words out of the safe area is refused');
    const k = applyEdits(boardOf('saas'), [{ shot: 2, layer: 'row', field: 'start', value: 0.2 }], { kit: loadKit(d) });
    assert.deepEqual(k.errors, []);
    assert.deepEqual(k.rerender, [2, 3]);
    assert.equal(k.board.shots[1].layers[1].keyframes[0].t, 0.2);
  });
});

test('the site\'s words saved by site-source ground the facts (refs/text in the brand folder)', async () => {
  const { savePageText } = await import('../site-source.mjs');
  withProject('saas', (d) => {
    fs.rmSync(path.join(d, 'sources'), { recursive: true });
    const brandDir = path.join(d, 'brandkit');
    savePageText(path.join(brandDir, 'refs', 'source'), 'https://ledgerly.io/pricing', 'Plans from 49 dollars a month\n\nUnlimited invoices');
    fs.writeFileSync(path.join(d, 'assets.json'), JSON.stringify({ brand: { dir: brandDir } }));
    assert.ok(fs.existsSync(path.join(brandDir, 'refs', 'text', 'ledgerly.io-pricing.md')));
    assert.ok(grounded('Plans from 49 dollars a month', corpus(d)).ok);
  });
});
