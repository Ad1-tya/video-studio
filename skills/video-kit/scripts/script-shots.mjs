#!/usr/bin/env node
// script-shots.mjs <project> [--seed] : the engine's shot list from the script, by script, for the author's build.
//   First run (or --seed): P/shots.json with one custom scene per script shot: id, scene "s01".., fallback, start_s/end_s
//   (the script's cuts moved onto the music: the nearest bar within 0.35 s, else the nearest beat within 0.3 s),
//   text fields t1, t2.. from the shot's titles (value and a role), the story and visual as the note, media.
//   Later runs: sync the script's words into the same fields (never a field the user edited, "edited": true), keep
//   everything the author changed (scene names, times, extra fields, limits, props, cuts), and say which shots changed
//   and which no longer match the script's shot list (those go to the author).
//   The script's `world` (top level) and each shot's `picture` (the storyboard) are carried into shots.json.
// Also lists the scenes in state.json (build.scenes) so the page shows one bar per scene.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, readJson, writeJson, cli } from './lib/json.mjs';
import { isMain, projectDir } from './lib/paths.mjs';
import { buildScenes, readState } from './lib/state.mjs';

const HELP = `usage: script-shots.mjs <project> [--seed]
  seeds P/shots.json from P/script.json (and beats.json) when it is missing or with --seed; otherwise syncs the
  script's words into the shots' text fields t1, t2.. (fields the user edited are kept).
  Prints "ok script-shots: seeded N shots, M cuts on the beat" or "ok script-shots: synced, words changed in 2,3;
  structure differs: 5" (structure: shots added or removed in the script, for the author).`;

/** A title's role from its words: a URL, a number, a short first line (headline), else a supporting line. */
export function roleOf(text, i) {
  const t = String(text ?? '').trim();
  if (/^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(t)) return 'url';
  if (/^[\d.,%+$€£¥×x\s-]+$/.test(t) && /\d/.test(t)) return 'number';
  if (i === 0 && t.split(/\s+/).length <= 8) return 'headline';
  return 'sub';
}

/** Move a time onto the music: the nearest bar within barTol, else the nearest beat within beatTol, else unchanged. */
export function snapTime(t, beats = {}, { barTol = 0.35, beatTol = 0.3 } = {}) {
  const near = (list, tol) => { let best = null; for (const x of list ?? []) if (Math.abs(x - t) <= tol && (best == null || Math.abs(x - t) < Math.abs(best - t))) best = x; return best; };
  const bar = near(beats.bars, barTol);
  if (bar != null) return { t: +bar.toFixed(3), on: 'bar' };
  const beat = near(beats.beats, beatTol);
  if (beat != null) return { t: +beat.toFixed(3), on: 'beat' };
  return { t, on: null };
}

const shotsOf = (script) => script.shots ?? (script.beats ?? []).map((b, i) => ({ id: b.id ?? i + 1, start: b.start, end: b.end, story: b.story ?? b.scene, titles: b.onScreen ? [{ text: b.onScreen }] : [] }));
const fieldsOf = (shot) => Object.fromEntries((shot.titles ?? []).filter((x) => String(x?.text ?? '').trim()).map((x, i) => [`t${i + 1}`, { value: String(x.text), role: roleOf(x.text, i) }]));
const pad = (id) => (/^\d+$/.test(String(id)) ? String(id).padStart(2, '0') : String(id).replace(/[^\w-]+/g, '-'));

/** seed(script, beats, { ratio, brand, fps, template }) -> { doc, onBeat } */
export function seed(script, beats = {}, { ratio, brand, fps = 30, template } = {}) {
  const list = shotsOf(script);
  if (!list.length) throw new Error('script.json has no shots');
  const length = Number(script.length_s) || Number(list.at(-1).end) || 0;
  const starts = [0];
  let onBeat = 0;
  for (let i = 1; i < list.length; i++) {
    const raw = Number(list[i].start ?? list[i - 1].end);
    const s = snapTime(raw, beats);
    // keep every shot at least 0.6 s long and in order
    const t = Math.max(starts.at(-1) + 0.6, Math.min(s.t, length - 0.6 * (list.length - i)));
    if (s.on && t === s.t) onBeat++;
    starts.push(+t.toFixed(3));
  }
  const shots = list.map((x, i) => {
    const note = [x.story, x.visual].filter(Boolean).join(' Visual: ');
    return { id: x.id, scene: `s${pad(x.id)}`, fallback: 'statement', start_s: starts[i], end_s: i < list.length - 1 ? starts[i + 1] : +length.toFixed(3),
      text: fieldsOf(x), ...(x.media ? { media: x.media } : {}), ...(x.picture ? { picture: x.picture } : {}), ...(note ? { note } : {}) };
  });
  return { doc: { fps, ratio: ratio ?? script.ratio ?? '16x9', template: template ?? script.template ?? 'launch', ...(brand ? { brand } : {}), length_s: length, from_script: true, ...(script.world ? { world: script.world } : {}), shots }, onBeat };
}

/** sync(doc, script) -> { doc, changed: [ids], structure: [ids] }: the script's words into the text fields. */
export function sync(doc, script) {
  const list = shotsOf(script);
  const byId = new Map(list.map((x) => [String(x.id), x]));
  const changed = new Set(), structure = new Set();
  if (script.world && doc.world !== script.world) doc.world = script.world;
  for (const s of doc.shots ?? []) {
    const x = byId.get(String(s.id));
    if (!x) { structure.add(String(s.id)); continue; }
    // the storyboard's picture (what real material, the frame, how it joins its neighbours) follows the script
    if (x.picture && JSON.stringify(s.picture) !== JSON.stringify(x.picture)) s.picture = x.picture;
    const want = fieldsOf(x);
    const text = s.text && typeof s.text === 'object' ? s.text : (s.text = {});
    for (const [k, f] of Object.entries(want)) {
      const cur = text[k];
      if (cur?.edited) continue;
      if (!cur) { text[k] = f; changed.add(String(s.id)); }
      else if (cur.value !== f.value) { cur.value = f.value; changed.add(String(s.id)); }
    }
    // a script field that went away (t3 when the script now has two titles), unless the user wrote it
    for (const k of Object.keys(text)) if (/^t\d+$/.test(k) && !want[k] && !text[k].edited) { delete text[k]; changed.add(String(s.id)); }
  }
  for (const x of list) if (!(doc.shots ?? []).some((s) => String(s.id) === String(x.id))) structure.add(String(x.id));
  return { doc, changed: [...changed], structure: [...structure] };
}

if (isMain(import.meta.url)) cli(async (argv) => {
  const a = parseArgs(argv, { bool: ['seed'] });
  if (!a._[0]) throw new Error('usage: script-shots.mjs <project> [--seed]');
  const dir = projectDir(a._[0]);
  const script = readJson(path.join(dir, 'script.json'), null);
  if (!script) throw new Error(`no script.json in ${dir}`);
  const file = path.join(dir, 'shots.json');
  const label = (x) => String(x.story ?? x.note ?? `Scene ${x.id}`).split(/[.:;,]/)[0].slice(0, 48);
  if (a.seed || !fs.existsSync(file)) {
    const brief = readJson(path.join(dir, 'brief.json'), {});
    const state = readState(dir);
    const { doc, onBeat } = seed(script, readJson(path.join(dir, 'beats.json'), {}), { ratio: script.ratio ?? (Array.isArray(brief.ratios) ? brief.ratios[0] : brief.format), brand: state.brand, template: script.template ?? brief.type });
    writeJson(file, doc);
    buildScenes(dir, shotsOf(script).map((x) => ({ id: x.id, label: label(x) })));
    console.log(`ok script-shots: seeded ${doc.shots.length} shots, ${onBeat} of ${doc.shots.length - 1} cuts on the music -> ${file}`);
    return;
  }
  const r = sync(readJson(file), script);
  writeJson(file, r.doc);
  console.log(`ok script-shots: synced, words changed in ${r.changed.join(',') || 'none'}${r.structure.length ? `; structure differs: ${r.structure.join(',')} (for the author)` : ''}`);
}, HELP);
