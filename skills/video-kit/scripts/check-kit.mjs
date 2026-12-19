#!/usr/bin/env node
// check-kit.mjs <project> <Part> [--give-up] : does the kit part P/custom/kit/<Part>.tsx compile, type no words, take
// the brand's colours from the tokens, describe itself (export const kit) and, for a place, draw through the
// toolkit's PlaceView? On a pass its entry goes into P/kit.json under a lock (kit-builders finish at once). The kit is
// the film's cast under its new name: custom/cast/<Name>.tsx files are checked the same way.
// --give-up: the part is set aside (logs/kit-<Part>.broken.tsx), dropped from kit.json, the engine draws a stand-in
// block in its place, and review.json gets an open note so the user sees it. esbuild only; never bundles or renders.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, readJson, writeJson, cli } from './lib/json.mjs';
import { isMain, projectDir } from './lib/paths.mjs';
import { withLock, emit } from './lib/events.mjs';
import { addNote } from './lib/state.mjs';
import { checkScene, literalWords } from './check-scene.mjs';
import { exportedLiteral, hexColours, TEXT_ROLES } from './check-cast.mjs';
import { KIT_KINDS } from './lib/board.mjs';

const HELP = `usage: check-kit.mjs <project> <Part> [--give-up]
  compiles <project>/custom/kit/<Part>.tsx (default export: the component). Fails on words typed into it (words come
  in through text props), a brand colour typed as hex (use useTokens()), a network URL, a place that does not draw
  through PlaceView with its children, and a missing or malformed description:
  export const kit = { name, kind, what, size: [w, h], states: { <state>: { <prop>: value } }, props: { <prop>: { type,
  meaning, default?, role?, site_value?, max_chars?, hard_max_chars?, max_lines? } }, site_motion?: [ids], source? }
  (a text prop needs role and max_chars). On a pass writes the entry into <project>/kit.json.
  Prints "ok check-kit: <Part> ..." or "error: check-kit: <what>".`;
const EXT = ['.tsx', '.ts', '.jsx', '.js'];

/** Check a part's description. -> { problems, entry } */
export function kitEntry(meta, { name, file }) {
  const problems = [];
  if (!meta || typeof meta !== 'object') return { problems: ['no export const kit = { name, kind, what, size, states, props }: describe the part so the board and the scenes know how to use it'], entry: null };
  if (meta.name && meta.name !== name) problems.push(`kit.name "${meta.name}" is not the file's name "${name}"`);
  const kind = meta.kind ?? (meta.place ? 'place' : 'other');
  if (!KIT_KINDS.includes(kind)) problems.push(`kit.kind must be one of ${KIT_KINDS.join(', ')}`);
  const size = meta.size;
  if (!Array.isArray(size) || size.length !== 2 || !size.every((x) => typeof x === 'number' && x > 0)) problems.push('kit.size must be [w, h], the natural size in px it draws at scale 1');
  if (!meta.what || typeof meta.what !== 'string') problems.push('kit.what: one plain sentence on what it is');
  const states = meta.states && typeof meta.states === 'object' && !Array.isArray(meta.states) ? meta.states : Array.isArray(meta.states) ? Object.fromEntries(meta.states.map((s) => [s, {}])) : null;
  if (!states || !Object.keys(states).length) problems.push('kit.states: { <state>: { <prop>: value } }, at least one (the board names them, the kit sheet draws each)');
  const props = meta.props && typeof meta.props === 'object' ? meta.props : null;
  if (!props) problems.push('kit.props: { <prop>: { type, meaning } } for every prop it takes');
  const text_props = [];
  for (const [p, d] of Object.entries(props ?? {})) {
    if (!d || typeof d !== 'object' || !d.type || !d.meaning) { problems.push(`kit.props.${p} needs type and meaning`); continue; }
    if (/^text/.test(String(d.type))) {
      if (!TEXT_ROLES.includes(d.role)) problems.push(`kit.props.${p} carries words: give it a role (${TEXT_ROLES.join(', ')})`);
      else if (!(Number.isInteger(d.max_chars) && d.max_chars > 0)) problems.push(`kit.props.${p} carries words: give it max_chars (the longest that fits as designed)`);
      else text_props.push({ prop: p, role: d.role, max_chars: d.max_chars, hard_max_chars: d.hard_max_chars ?? Math.ceil(d.max_chars * 1.4), max_lines: d.max_lines ?? 1, ...(d.site_value != null ? { site_value: d.site_value } : {}) });
    }
  }
  const entry = { name, kind, file, import: `import ${name} from "../kit/${name}";`, what: meta.what ?? '', source: meta.source ?? null, size: size ?? null, place: kind === 'place',
    states: states ?? {}, props: props ?? {}, text_props, site_motion: [meta.site_motion ?? []].flat().filter(Boolean) };
  return { problems, entry };
}

export function writeKitJson(dir, entry, { remove = false } = {}) {
  const f = path.join(dir, 'kit.json');
  return withLock(f, () => {
    const doc = readJson(f, { parts: [] });
    doc.parts = (doc.parts ?? []).filter((m) => m.name !== entry.name);
    if (!remove) doc.parts.push(entry);
    doc.parts.sort((a, b) => a.name.localeCompare(b.name));
    writeJson(f, doc);
    return doc;
  });
}

if (isMain(import.meta.url)) cli(async (argv) => {
  const a = parseArgs(argv, { bool: ['give-up'] });
  const [project, raw] = a._;
  if (!project || !raw) throw new Error('usage: check-kit.mjs <project> <Part> [--give-up]');
  const dir = projectDir(project);
  const name = path.basename(raw).replace(/\.(tsx|ts|jsx|js)$/, '');
  const file = ['kit', 'cast'].flatMap((d) => EXT.map((e) => path.join(dir, 'custom', d, name + e))).find((f) => fs.existsSync(f));
  if (a['give-up']) {
    if (file) { fs.mkdirSync(path.join(dir, 'logs'), { recursive: true }); fs.renameSync(file, path.join(dir, 'logs', `kit-${name}.broken${path.extname(file)}`)); }
    writeKitJson(dir, { name }, { remove: true });
    try { addNote(dir, { id: `kit-${name}`, text: `${name} could not be built, so a plain stand-in shape is drawn where it appears. Ask for it to be rebuilt in a note.` }); } catch {}
    try { emit(dir, 'kit', 'progress', `${name} could not be built: a stand-in is drawn in its place`); } catch {}
    console.log(`ok check-kit: ${name} set aside (logs/kit-${name}.broken.tsx); the engine draws a stand-in, noted in review.json`);
    return;
  }
  if (!file) throw new Error(`check-kit: no custom/kit/${name}.tsx in ${dir}`);
  const src = fs.readFileSync(file, 'utf8');
  const r = checkScene(file);
  if (!r.ok) throw new Error(`check-kit: ${name}: ${r.error}`);
  const words = await literalWords(src);
  if (words.length) throw new Error(`check-kit: ${name}: words typed into the part (${words.slice(0, 4).map((w) => `line ${w.line} "${w.text.slice(0, 30)}"`).join(', ')}): take them as text props (type "text", with role and max_chars) and render the prop`);
  const code = src.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '');
  if (/https?:\/\//.test(code)) throw new Error(`check-kit: ${name}: a network URL: copy what it needs into public/kit/<id>/ and use src("kit/<id>/<file>")`);
  const hex = hexColours(src, readJson(path.join(dir, 'brand.json'), {}));
  if (hex.brand.length) throw new Error(`check-kit: ${name}: the brand's colours typed as hex (${hex.brand.slice(0, 4).join(', ')}): use useTokens() so a brand edit reaches the part`);
  let meta;
  try { meta = exportedLiteral(src, 'kit') ?? exportedLiteral(src, 'cast'); } catch (e) { throw new Error(`check-kit: ${name}: ${e.message}`); }
  const { problems, entry } = kitEntry(meta, { name, file: path.relative(dir, file) });
  if (entry?.place && !(/\bPlaceView\b/.test(code) && /\bchildren\b/.test(code))) problems.push('a place draws its world inside <PlaceView camera={camera} size={size}> from @kit/toolkit and puts {children} (the shot\'s layers) in it, so every place moves the same way');
  if (problems.length) throw new Error(`check-kit: ${name}: ${problems.join('; ')}`);
  writeKitJson(dir, entry);
  try { emit(dir, 'kit', 'progress', `${entry.what.replace(/\.$/, '')} is ready`); } catch {}
  const warn = [...r.warnings.filter((w) => !/hard-coded colours/.test(w)), ...(hex.other.length ? [`colours not in the brand (${hex.other.slice(0, 4).join(', ')}): fine for the site's own shading, otherwise use useTokens()`] : []), ...(/useCurrentFrame/.test(code) ? ['useCurrentFrame inside a part: time comes from its props (t, stateT, progress), so the board can drive it'] : [])];
  console.log(`ok check-kit: ${name} ${r.checked ? 'compiles' : 'has a default export (compile not checked: the engine is not installed yet)'} (${r.ms} ms), ${entry.kind}, ${Object.keys(entry.states).length} states, ${Object.keys(entry.props).length} props (${entry.text_props.length} text), in kit.json${warn.length ? `; warning: ${warn.join('; ')}` : ''}`);
}, HELP);
