#!/usr/bin/env node
// check-cast.mjs <project> <Name> [--give-up] : does the cast component P/custom/cast/<Name>.tsx compile, type no words,
// take the brand's colours from the tokens and describe itself? On a pass its entry goes into P/cast.json (under a lock:
// several cast-builders finish at once, and none of them writes cast.json). --give-up moves a component that will not
// pass to P/logs/cast-<Name>.broken.tsx and takes it out of cast.json, so no scene can import it (scenes then draw
// that object themselves). esbuild only, about a second; never bundles or renders.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { parseArgs, readJson, writeJson, cli } from './lib/json.mjs';
import { isMain, projectDir } from './lib/paths.mjs';
import { withLock, emit } from './lib/events.mjs';
import { checkScene, literalWords } from './check-scene.mjs';

const HELP = `usage: check-cast.mjs <project> <Name> [--give-up]
  compiles <project>/custom/cast/<Name>.tsx (default export: the component), fails on words typed into it (text comes in
  through props), on a brand colour typed as hex (use useTokens()), on a network URL, and on a missing or malformed
  export const cast = { name, what, source, size: [w, h], site_motion: [ids], props: { <prop>: { type, meaning,
  default?, role?, site_value? } } } (a prop of type "text" carries words: it needs a role). On a pass writes the entry
  into <project>/cast.json { members: [{ name, file, import, what, source, size, site_motion, props, text_props }] }.
  --give-up: move the file to logs/cast-<Name>.broken.tsx and drop it from cast.json.
  Prints "ok check-cast: <Name> ..." or "error: check-cast: <what>".`;
const EXT = ['.tsx', '.ts', '.jsx', '.js'];
export const TEXT_ROLES = ['headline', 'sub', 'label', 'ui', 'number', 'url', 'caption'];

/** The object literal after `export const <name> =`, read as data (no code runs but the literal). null when absent. */
export function exportedLiteral(src, name) {
  const m = new RegExp(`export\\s+const\\s+${name}\\s*(?::[^=]+)?=\\s*\\{`).exec(src);
  if (!m) return null;
  const start = m.index + m[0].length - 1;
  let depth = 0, q = null, end = -1;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === '`') q = c;
    else if (c === '/' && src[i + 1] === '/') { const nl = src.indexOf('\n', i); i = nl < 0 ? src.length : nl; }
    else if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? src.length : e + 1; }
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) { end = i; break; }
  }
  if (end < 0) throw new Error(`export const ${name} is not closed`);
  const lit = src.slice(start, end + 1);
  if (/\b(require|import|process|globalThis|Function|eval)\b|=>|\bfunction\b/.test(lit.replace(/(["'`])(?:\\.|(?!\1)[^\\])*\1/g, '""'))) throw new Error(`export const ${name} must be plain data (strings, numbers, arrays, objects)`);
  try { return JSON.parse(JSON.stringify(vm.runInNewContext(`(${lit})`, Object.create(null), { timeout: 100 }))); } catch (e) { throw new Error(`export const ${name} is not a plain object: ${e.message}`); }
}

/** Check a cast component's description. -> { problems: [string], entry } */
export function castEntry(meta, { name, file }) {
  const problems = [];
  if (!meta || typeof meta !== 'object') return { problems: ['no export const cast = { name, what, source, size, site_motion, props }: describe the component so scenes know how to use it'], entry: null };
  if (meta.name && meta.name !== name) problems.push(`cast.name "${meta.name}" is not the file's name "${name}"`);
  const size = meta.size;
  if (!Array.isArray(size) || size.length !== 2 || !size.every((x) => typeof x === 'number' && x > 0)) problems.push('cast.size must be [w, h], the natural size in px the component draws at scale 1');
  if (!meta.what || typeof meta.what !== 'string') problems.push('cast.what: one plain sentence on what it is');
  const props = meta.props && typeof meta.props === 'object' ? meta.props : null;
  if (!props) problems.push('cast.props: { <prop>: { type, meaning } } for every prop the component takes');
  const text_props = [];
  for (const [p, d] of Object.entries(props ?? {})) {
    if (!d || typeof d !== 'object' || !d.type || !d.meaning) { problems.push(`cast.props.${p} needs type and meaning`); continue; }
    if (/^text/.test(String(d.type))) {
      if (!TEXT_ROLES.includes(d.role)) problems.push(`cast.props.${p} carries words: give it a role (${TEXT_ROLES.join(', ')})`);
      else text_props.push({ prop: p, role: d.role, ...(d.site_value != null ? { site_value: d.site_value } : {}), ...(/\[\]$/.test(d.type) ? { list: true } : {}) });
    }
  }
  const site_motion = [meta.site_motion ?? []].flat().filter(Boolean);
  const entry = { name, file, import: `import ${name} from "../cast/${name}";`, what: meta.what ?? '', source: meta.source ?? null, size: size ?? null, site_motion, props: props ?? {}, text_props };
  return { problems, entry };
}

const normHex = (h) => { const x = String(h).replace('#', '').toLowerCase(); return x.length === 3 ? x.split('').map((c) => c + c).join('') : x.slice(0, 6); };
/** Hex colours in the source, split into the brand's own (must come from useTokens) and others. */
export function hexColours(src, brand = {}) {
  const mine = new Set([...(brand.colors ?? []).map((c) => c.hex), ...Object.values(brand.roles ?? {})].filter((x) => typeof x === 'string' && /^#[0-9a-f]{3,8}$/i.test(x)).map(normHex));
  const code = src.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '');
  const all = [...new Set([...code.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) => m[0]).filter((h) => [4, 7, 9].includes(h.length)))];
  return { brand: all.filter((h) => mine.has(normHex(h))), other: all.filter((h) => !mine.has(normHex(h))) };
}

export function writeCastJson(dir, entry, { remove = false } = {}) {
  const f = path.join(dir, 'cast.json');
  return withLock(f, () => {
    const doc = readJson(f, { members: [] });
    doc.members = (doc.members ?? []).filter((m) => m.name !== entry.name);
    if (!remove) doc.members.push(entry);
    doc.members.sort((a, b) => a.name.localeCompare(b.name));
    writeJson(f, doc);
    return doc;
  });
}

if (isMain(import.meta.url)) cli(async (argv) => {
  const a = parseArgs(argv, { bool: ['give-up'] });
  const [project, raw] = a._;
  if (!project || !raw) throw new Error('usage: check-cast.mjs <project> <Name> [--give-up]');
  const dir = projectDir(project);
  const name = path.basename(raw).replace(/\.(tsx|ts|jsx|js)$/, '');
  const file = EXT.map((e) => path.join(dir, 'custom', 'cast', name + e)).find((f) => fs.existsSync(f));
  if (a['give-up']) {
    if (file) { fs.mkdirSync(path.join(dir, 'logs'), { recursive: true }); fs.renameSync(file, path.join(dir, 'logs', `cast-${name}.broken${path.extname(file)}`)); }
    writeCastJson(dir, { name }, { remove: true });
    try { emit(dir, 'cast', 'progress', `${name}: the scenes will draw it themselves`); } catch {}
    console.log(`ok check-cast: ${name} set aside (logs/cast-${name}.broken.tsx); scenes draw it themselves`);
    return;
  }
  if (!file) throw new Error(`check-cast: no custom/cast/${name}.tsx in ${dir}`);
  const src = fs.readFileSync(file, 'utf8');
  const r = checkScene(file);
  if (!r.ok) throw new Error(`check-cast: ${name}: ${r.error}`);
  const words = await literalWords(src);
  if (words.length) throw new Error(`check-cast: ${name}: words typed into the component (${words.slice(0, 4).map((w) => `line ${w.line} "${w.text.slice(0, 30)}"`).join(', ')}): take them as text props (type "text", with a role) and render the prop`);
  if (/https?:\/\//.test(src.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ''))) throw new Error(`check-cast: ${name}: a network URL: copy what it needs into public/cast/<id>/ and use src("cast/<id>/<file>")`);
  const hex = hexColours(src, readJson(path.join(dir, 'brand.json'), {}));
  if (hex.brand.length) throw new Error(`check-cast: ${name}: the brand's colours typed as hex (${hex.brand.slice(0, 4).join(', ')}): use useTokens() so a brand edit reaches the component`);
  let meta;
  try { meta = exportedLiteral(src, 'cast'); } catch (e) { throw new Error(`check-cast: ${name}: ${e.message}`); }
  const { problems, entry } = castEntry(meta, { name, file: path.relative(dir, file) });
  if (problems.length) throw new Error(`check-cast: ${name}: ${problems.join('; ')}`);
  writeCastJson(dir, entry);
  try { emit(dir, 'cast', 'progress', `${entry.what.replace(/\.$/, '')} is ready to use`); } catch {}
  const warn = [...r.warnings.filter((w) => !/hard-coded colours/.test(w)), ...(hex.other.length ? [`colours not in the brand (${hex.other.slice(0, 4).join(', ')}): fine for the site's own shading, otherwise use useTokens()`] : [])];
  console.log(`ok check-cast: ${name} ${r.checked ? 'compiles' : 'has a default export (compile not checked: the engine is not installed yet)'} (${r.ms} ms), ${Object.keys(entry.props).length} props (${entry.text_props.length} text), in cast.json${warn.length ? `; warning: ${warn.join('; ')}` : ''}`);
}, HELP);
