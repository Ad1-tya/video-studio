#!/usr/bin/env node
// check-scene.mjs <project> <scene> [--no-mark] : does P/custom/scenes/<scene>.tsx compile? esbuild only, about a second.
// No bundle, no browser, no render: this is the only check a scene-builder runs. On a pass the scene is marked
// "compiled" on the page's build bar (state.json build.scenes), unless --no-mark.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { parseArgs, readJson, cli } from './lib/json.mjs';
import { isMain, projectDir, studioHome, kitDir } from './lib/paths.mjs';
import { buildScene } from './lib/state.mjs';
import { withLock } from './lib/events.mjs';
import { writeJson } from './lib/json.mjs';
import { floorPx, ROLES } from './lib/text-rules.mjs';

const HELP = `usage: check-scene.mjs <project> <scene> [--no-mark]
  compiles <project>/custom/scenes/<scene>.tsx with esbuild (the same settings shots-to-video.mjs uses) and checks it
  has a default export. Text is data: words typed into the scene's JSX fail the check (they come from the shot's "text"
  fields through useText / FitText), and the scene's own limits (export const text = { field: { max_chars,
  hard_max_chars, max_lines } }, from its real layout) are written into that shot's text fields in shots.json. Prints "ok check-scene: <scene> compiles (<ms> ms)" or "error: check-scene: <what> (<file>:<line>)".
  Also warns about hard-coded colours, and about a cast member the shot lists ("cast": [names] in shots.json, built in
  cast.json) that the scene does not import. Never bundles or renders.`;
const EXT = ['.tsx', '.ts', '.jsx', '.js'];

/** Words typed into a scene. Uses the engine's detector (remotion/custom-scenes.mjs findLiteralText) when it is there. */
export async function literalWords(src) {
  try {
    const m = await import(new URL('../remotion/custom-scenes.mjs', import.meta.url).href);
    if (typeof m.findLiteralText === 'function') return m.findLiteralText(src).literals ?? [];
  } catch {}
  const clean = src.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).replace(/\/\/.*$/gm, '');
  const out = [];
  const lineOf = (i) => clean.slice(0, i).split('\n').length;
  for (const m of clean.matchAll(/>\s*([^<>{}=;()]*\p{L}{2,}[^<>{}=;()]*)<\//gu)) out.push({ line: lineOf(m.index), text: m[1].trim(), where: 'jsx' });
  for (const m of clean.matchAll(/\b(text|title|subtitle|label|caption|lines|words)=(["'])([^"']*\p{L}{2,}[^"']*)\2/gu)) out.push({ line: lineOf(m.index), text: m[3], where: `prop:${m[1]}` });
  return out;
}

/** Cast members the shot lists (shots.json "cast") that are built (in cast.json) and that the scene does not import. */
export async function castMissing(src, shot, dir) {
  const want = [shot?.cast ?? []].flat().filter(Boolean);
  if (!want.length) return [];
  const built = new Set((readJson(path.join(dir, 'cast.json'), {}).members ?? []).map((m) => m.name));
  let imported = [];
  try { imported = (await import(new URL('../remotion/custom-scenes.mjs', import.meta.url).href)).castImports(src); } catch { imported = [...src.matchAll(/cast\/([\w-]+)['"]/g)].map((m) => m[1]); }
  return want.filter((n) => built.has(n) && !imported.includes(n));
}

/** The kit rules for a scene whose shot comes from the board (shots.json "kit": [parts], props.board.place): it uses
 *  every kit part its shot names, draws its world with the place part, and never re-implements a kit part.
 *  -> [problem]. `kitNames`: every built part (kit.json, cast.json). */
export function kitProblems(src, shot = {}, kitNames = []) {
  const problems = [];
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const built = new Set(kitNames);
  const imported = new Set([...code.matchAll(/from\s*['"][^'"]*(?:kit|cast)\/([\w-]+)['"]/g)].map((m) => m[1]));
  const want = [shot?.kit ?? []].flat().filter((n) => built.has(n));
  const missing = want.filter((n) => !imported.has(n));
  if (missing.length) problems.push(`the board puts ${missing.join(', ')} in this shot and the scene does not use ${missing.length > 1 ? 'them' : 'it'}: ${missing.map((n) => `import ${n} from "../kit/${n}"`).join('; ')} and place ${missing.length > 1 ? 'them' : 'it'} with useLayer`);
  const place = shot?.props?.board?.place?.part;
  if (place && built.has(place)) {
    if (!new RegExp(`<${place}\\b`).test(code)) problems.push(`the scene draws its own world: render the shot's place <${place} camera={useCamera()} size={...}> and put the shot's layers inside it`);
    if (/<AbsoluteFill[^>]*\bbackground\s*:/.test(code) || /\binset\s*:\s*0[^}]*\bbackground\s*:/.test(code) && !new RegExp(`<${place}\\b`).test(code)) problems.push(`a full-frame background: the place ${place} draws the ground; the scene adds only its own moment on top`);
  }
  const local = [...code.matchAll(/(?:function|const|let|class)\s+([A-Z][A-Za-z0-9]*)\b/g)].map((m) => m[1]);
  const again = [...new Set(local.filter((n) => built.has(n) && !imported.has(n)))];
  if (again.length) problems.push(`re-implements kit part${again.length > 1 ? 's' : ''} ${again.join(', ')}: import ${again.length > 1 ? 'them' : 'it'} from "../kit/" instead of drawing ${again.length > 1 ? 'them' : 'it'} again`);
  return problems;
}

/** What the director reads instead of the scene's code (the advise step): which cast members, text fields, hand-offs
 *  and beats the scene really uses, and the static problems a reviewer would send back. -> { line, problems: [string] } */
export function sceneSummary(src, shot = {}, next = null, castNames = []) {
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const cast = [...new Set([...code.matchAll(/from\s*['"][^'"]*cast\/([\w-]+)['"]/g)].map((m) => m[1]))];
  const fields = Object.keys(shot?.text && typeof shot.text === 'object' ? shot.text : {});
  const read = fields.filter((f) => new RegExp(`(useText\\(\\s*|field=\\{?\\s*)["'\`]${f}["'\`]`).test(code));
  const handIn = !!shot?.in?.move, handOut = !!next?.in?.move;
  // hand-offs and beats can be hit by hand (a rect, a time): only the toolkit's calls are certain, so they are noted, not failed
  const usesIn = /useHandoff|useCarryIn|<Shared\b|handoff\??\.in|\bPinned\b|useFrameRect/.test(code);
  const usesOut = /useHandoff|useCarryOut|<Shared\b|handoff\??\.out|\bPinned\b|useFrameRect/.test(code);
  const beats = (code.match(/useBeats\(|\.at\(\s*\d|\bbeat/gi) ?? []).length;
  const problems = [];
  const unread = fields.filter((f) => !read.includes(f));
  if (unread.length) problems.push(`text field${unread.length > 1 ? 's' : ''} ${unread.join(', ')} never drawn (useText("${unread[0]}") or <FitText field="${unread[0]}">)`);
  // a hand-off hit by hand must at least have the rect's numbers in the file (the review's commonest send-back)
  const nums = (h) => { const x = Array.isArray(h) ? h[0] : h; return Array.isArray(x?.rect) ? x.rect : null; };
  const has = (r) => r && r.every((n) => new RegExp(`(^|[^\\d.])${n}(?![\\d])`).test(code));
  if (handIn && !usesIn && nums(shot.handoff) && !has(nums(shot.handoff))) problems.push(`the cut into it does not start on its hand-off rect [${nums(shot.handoff).join(', ')}]: on frame 0 the shared element is there (useCarryIn / useHandoff)`);
  if (handOut && !usesOut && nums(next.handoff) && !has(nums(next.handoff))) problems.push(`the cut out of it does not end on the next hand-off rect [${nums(next.handoff).join(', ')}] (useCarryOut / useHandoff)`);
  const missingCast = [shot?.cast ?? []].flat().filter((n) => castNames.includes(n) && !cast.includes(n));
  if (missingCast.length) problems.push(`cast ${missingCast.join(', ')} listed for the shot and not imported`);
  const line = `cast ${cast.join(',') || '-'}; text ${read.length}/${fields.length}; hand-off in ${handIn ? (usesIn ? 'yes' : 'by hand?') : '-'}, out ${handOut ? (usesOut ? 'yes' : 'by hand?') : '-'}; beats ${beats || 'by hand?'}${shot?.site_motion ? `; site motion ${[shot.site_motion].flat().join(',')}` : ''}`;
  return { line, problems };
}

/** The limits a scene declares for its text fields: `export const text = { headline: { max_chars: 22, hard_max_chars: 30, max_lines: 2 } }`.
 *  Returns the object, null when there is no such export, or throws when it is not a plain literal. */
export function declaredLimits(src) {
  const m = /export\s+const\s+text\s*(?::[^=]+)?=\s*\{/.exec(src);
  if (!m) return null;
  let i = m.index + m[0].length - 1, depth = 0, end = -1;
  for (; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}' && --depth === 0) { end = i; break; } }
  if (end < 0) throw new Error('export const text is not closed');
  const lit = src.slice(m.index + m[0].length - 1, end + 1).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    .replace(/'([^'\\]*)'/g, '"$1"').replace(/([{,]\s*)([A-Za-z_][\w-]*)\s*:/g, '$1"$2":').replace(/,(\s*[}\]])/g, '$1');
  try { return JSON.parse(lit); } catch { throw new Error('export const text must be a plain object of numbers: { field: { max_chars, hard_max_chars, max_lines } }'); }
}

const LIMITS = ['max_chars', 'hard_max_chars', 'max_lines'];
/** Check a scene's text against its shot and return the shot's text fields with the limits filled in.
 *  -> { problems: [string], text } */
export function mergeLimits(shot, limits) {
  const fields = shot?.text && typeof shot.text === 'object' ? shot.text : {};
  const names = Object.keys(fields);
  const problems = [];
  if (!names.length) return { problems, text: null };
  if (!limits) return { problems: [`the shot has text fields (${names.join(', ')}) and the scene declares no limits: add export const text = { ${names[0]}: { max_chars, hard_max_chars, max_lines } } from your real layout`], text: null };
  const text = {};
  for (const n of names) {
    const l = limits[n];
    if (!l) { problems.push(`no limits for text field "${n}" in export const text`); continue; }
    const miss = LIMITS.filter((k) => !(Number.isInteger(l[k]) && l[k] > 0));
    if (miss.length) { problems.push(`text field "${n}" lacks ${miss.join(', ')}`); continue; }
    if (l.hard_max_chars < l.max_chars) { problems.push(`text field "${n}": hard_max_chars ${l.hard_max_chars} is under max_chars ${l.max_chars}`); continue; }
    const len = [...String(fields[n].value ?? '')].length;
    if (len > l.hard_max_chars) { problems.push(`text field "${n}": the words are ${len} characters and your hard limit is ${l.hard_max_chars}: the layout must hold the words it was given`); continue; }
    text[n] = { ...fields[n], max_chars: l.max_chars, hard_max_chars: l.hard_max_chars, max_lines: l.max_lines, ...(l.box_px ? { box_px: l.box_px } : {}), ...(typeof l.size_px === 'number' ? { size_px: l.size_px } : {}) };
  }
  for (const n of Object.keys(limits)) if (!fields[n]) problems.push(`export const text names "${n}", which is not a text field of this shot (${names.join(', ')})`);
  return { problems, text: problems.length ? null : text };
}

/** { ok, error?, warnings: [string], ms, checked } for one scene file. `checked` is false when esbuild is not installed yet. */
export function checkScene(file) {
  const t0 = Date.now();
  const src = fs.readFileSync(file, 'utf8');
  const warnings = [];
  if (!/export\s+default\b|export\s*\{[^}]*\bas\s+default\b/.test(src)) return { ok: false, error: 'no default export: the scene component must be the default export', warnings, ms: Date.now() - t0, checked: true };
  const hex = [...new Set(src.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '').match(/["'`]#[0-9a-fA-F]{3,8}["'`]/g) ?? [])];
  if (hex.length) warnings.push(`hard-coded colours ${hex.slice(0, 4).join(', ')}: use the brand tokens`);
  const nm = path.join(studioHome(), 'engine', 'remotion', 'node_modules');
  let esbuild;
  try { esbuild = createRequire(path.join(nm, '..', 'package.json'))('esbuild'); } catch { return { ok: true, warnings, ms: Date.now() - t0, checked: false }; }
  const kitSrc = path.join(kitDir(), 'remotion', 'src');
  try {
    esbuild.buildSync({
      entryPoints: [file], bundle: true, write: false, logLevel: 'silent', platform: 'browser', format: 'esm', jsx: 'transform',
      external: ['react', 'react-dom', 'react/*', 'remotion', 'remotion/*', '@remotion/*'],
      alias: { '@kit': kitSrc, '@project': path.join(kitSrc, 'custom') }, nodePaths: [nm], tsconfigRaw: '{}',
      loader: { '.png': 'empty', '.jpg': 'empty', '.svg': 'empty', '.css': 'empty', '.woff2': 'empty' },
    });
  } catch (e) {
    const m = e.errors?.[0];
    return { ok: false, error: m ? `${m.text}${m.location ? ` (${path.basename(m.location.file)}:${m.location.line})` : ''}` : String(e.message || e).split('\n')[0], warnings, ms: Date.now() - t0, checked: true };
  }
  return { ok: true, warnings, ms: Date.now() - t0, checked: true };
}

if (isMain(import.meta.url)) cli(async (argv) => {
  const a = parseArgs(argv, { bool: ['no-mark'] });
  const [project, scene] = a._;
  if (!project || !scene) throw new Error('usage: check-scene.mjs <project> <scene>');
  const dir = projectDir(project);
  const name = path.basename(scene).replace(/\.(tsx|ts|jsx|js)$/, '');
  const file = EXT.map((e) => path.join(dir, 'custom', 'scenes', name + e)).find((f) => fs.existsSync(f));
  if (!file) throw new Error(`check-scene: no custom/scenes/${name}.tsx in ${dir}`);
  const r = checkScene(file);
  if (!r.ok) throw new Error(`check-scene: ${name}: ${r.error}`);
  // text is data: no words typed into the scene, and the scene's limits go into the shot's text fields
  const src = fs.readFileSync(file, 'utf8');
  const words = await literalWords(src);
  if (words.length) throw new Error(`check-scene: ${name}: words typed into the scene (${words.slice(0, 4).map((w) => `line ${w.line} "${w.text.slice(0, 30)}"`).join(', ')}): read them from the shot's text fields with useText / FitText`);
  const shotsFile = path.join(dir, 'shots.json');
  const shot = (readJson(shotsFile, {}).shots ?? []).find((s) => s.scene === name);
  let limited = 0;
  if (shot) {
    let limits;
    try { limits = declaredLimits(src); } catch (e) { throw new Error(`check-scene: ${name}: ${e.message}`); }
    // a custom shot from the board already has limits from its layers: the scene may keep them
    const fromBoard = !!shot.kit && !limits && Object.values(shot.text ?? {}).every((t) => Number.isInteger(t?.max_chars));
    const m = fromBoard ? { problems: [], text: null } : mergeLimits(shot, limits);
    // the smallest size that reads, per role and kind of video: caught here, not after the cut (shots-lint --built)
    const type = readJson(shotsFile, {}).template ?? readJson(path.join(dir, 'brief.json'), {}).type ?? 'launch';
    if (m.text) for (const [n, t] of Object.entries(m.text)) if (typeof t.size_px === 'number' && ROLES.includes(t.role) && t.size_px < floorPx(type, t.role)) m.problems.push(`text field "${n}" is ${t.size_px} px, under the smallest ${t.role} that reads for a ${type} video (${floorPx(type, t.role)} px at a 1080-high frame): draw it at least that big (size_px is the size you actually draw)`);
    if (m.problems.length) throw new Error(`check-scene: ${name}: ${m.problems.join('; ')}`);
    if (m.text) {
      // every worker checks its own scene at the same time: change only this shot's limits, under a lock
      withLock(shotsFile, () => {
        const doc = readJson(shotsFile);
        const s = doc.shots.find((x) => x.scene === name);
        for (const [n, t] of Object.entries(m.text)) if (s.text?.[n]) Object.assign(s.text[n], { max_chars: t.max_chars, hard_max_chars: t.hard_max_chars, max_lines: t.max_lines, ...(t.box_px ? { box_px: t.box_px } : {}), ...(t.size_px != null ? { size_px: t.size_px } : {}) });
        writeJson(shotsFile, doc);
      });
      limited = Object.keys(m.text).length;
    }
  }
  // the kit: a shot from the board uses the parts it names and its place, and never draws its own versions
  const kitNames = [...(readJson(path.join(dir, 'kit.json'), {}).parts ?? []).map((m) => m.name), ...(readJson(path.join(dir, 'cast.json'), {}).members ?? []).map((m) => m.name)];
  if (shot && (shot.kit || shot.props?.board)) {
    const kp = kitProblems(src, shot, kitNames);
    if (kp.length) throw new Error(`check-scene: ${name}: ${kp.join('; ')}`);
  }
  const lines = src.split('\n').length;
  if (shot?.kit && lines > 180) r.warnings.push(`${lines} lines: a custom shot is its one moment on top of kit parts; move anything reusable into the kit`);
  // the cast: a shot that lists cast members uses their components instead of redrawing those objects
  const castWarn = shot ? await castMissing(src, shot, dir) : [];
  if (castWarn.length) r.warnings.push(`the shot lists cast member${castWarn.length > 1 ? 's' : ''} ${castWarn.join(', ')} and the scene does not import ${castWarn.length > 1 ? 'them' : 'it'}: use ${castWarn.map((n) => `import ${n} from "../cast/${n}"`).join('; ')} instead of drawing ${castWarn.length > 1 ? 'them' : 'it'} again`);
  let summary = null;
  if (shot) {
    const all = readJson(shotsFile, {}).shots ?? [];
    const next = all[all.findIndex((x) => x.scene === name) + 1] ?? null;
    summary = sceneSummary(src, shot, next, (readJson(path.join(dir, 'cast.json'), {}).members ?? []).map((m) => m.name));
    if (summary.problems.length) r.warnings.push(...summary.problems.filter((p) => !(castWarn.length && p.startsWith('cast '))));
  }
  if (!a['no-mark'] && shot) try { buildScene(dir, shot.id, 'compiled'); } catch {}
  console.log(`ok check-scene: ${name} ${r.checked ? 'compiles' : 'has a default export (compile not checked: the engine is not installed yet)'} (${r.ms} ms)${limited ? `, limits for ${limited} text field${limited > 1 ? 's' : ''} written` : ''}${r.warnings.length ? `; warning: ${r.warnings.join('; ')}` : ''}${summary ? ` | summary: ${summary.line}` : ''}`);
}, HELP);
