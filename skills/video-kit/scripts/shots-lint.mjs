#!/usr/bin/env node
// shots-lint.mjs <project | shots.json> [--out file] : a deterministic creativity check of the shot list, run before building.
// Fails a slideshow: one reveal or one camera move everywhere, near-uniform shot lengths, too few carries in a launch,
// no signature move, the same layout three times in a row, an end card that just sits there.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, readJson, writeJson, cli } from './lib/json.mjs';
import { isMain, studioHome } from './lib/paths.mjs';

const HELP = `usage: shots-lint.mjs <project | shots.json> [--out shots-lint.json] [--brand slug] [--history file]
  prints "ok shots-lint: ..." or "error: shots-lint: N problems: ..." (exit 1); details in <project>/shots-lint.json
  rules: >50% of shots without motion (camera, carry or choreographed move) or sharing one camera move; one reveal everywhere only as a note; shot lengths near-uniform (stddev < 25% of mean);
  a launch of 15 s or more with fewer than 2 carries or object-led transitions; no shot with "signature": true;
  the same layout more than twice in a row; the end card holding more than 2.5 s after its last element lands;
  no shot with "hero": true (the treatment's one bespoke hero moment).
  originality, against ~/.video-studio/history.jsonl (or --history): fails when the ordered scene/move sequence
  overlaps more than 60% with a video of a different brand, or reuses another brand's hero or signature shot;
  a note when it overlaps more than 60% with this brand's earlier video, unless shots.json says "series": true.
  The brand is --brand, else shots.json "brand", else <project>/brand.json slug.`;

export const CARRY_TYPES = ['match-cut', 'object', 'zoom-through', 'morph', 'screen-fill', 'pile-sweep', 'drop-flip', 'team-pop', 'tagline-closeup'];
const TIME_PROPS = ['at', 'textAt', 'titleAt', 'urlAt', 'logoAt', 'closeAt', 'text2At'];

export const lenOf = (s, bpm) => {
  if (s.end_s != null && s.start_s != null) return s.end_s - s.start_s;
  if (s.dur_s != null) return s.dur_s;
  if (s.beats && bpm) return (s.beats * 60) / bpm;
  return s.beats ?? null; // beats as the unit when nothing else is known (fine for comparing shots)
};
const isCarry = (s) => !!(s.carry || s.in?.carry || CARRY_TYPES.includes(s.in?.type));
const layoutOf = (s) => s.layout ?? [s.scene, s.props?.textPos ?? s.props?.layout ?? '', s.props?.device ?? ''].join(':');
const isEnd = (s) => /end|logo/.test(String(s.scene));

/** lint(shots) -> { problems: [string], stats } */
export function lint(doc) {
  const shots = doc.shots ?? [];
  const problems = [];
  const n = shots.length;
  if (!n) return { problems: ['no shots'], stats: {} };
  const share = (key) => {
    const m = new Map();
    for (const s of shots) m.set(key(s), (m.get(key(s)) ?? 0) + 1);
    const [top, c] = [...m.entries()].sort((a, b) => b[1] - a[1])[0];
    return { top, c };
  };
  const warnings = [];
  // A shot moves if it has a camera move, carries an element, or is a choreographed move (pile-sweep, screen-fill...).
  const moves = (s) => !!((s.camera && Object.keys(s.camera).length) || isCarry(s) || CARRY_TYPES.includes(s.scene));
  if (n >= 3) {
    const still = shots.filter((s) => !moves(s)).length;
    if (still / n > 0.5) problems.push(`${still} of ${n} shots have no camera move, carry or choreographed move: give them motion (camera-and-motion.md)`);
    const c = share((s) => (s.camera && Object.keys(s.camera).length ? JSON.stringify(Object.keys(s.camera).sort().map((k) => [k, s.camera[k]])) : moves(s) ? `move:${s.scene}:${s.id}` : 'none'));
    if (c.top !== 'none' && c.c / n > 0.5) problems.push(`${c.c} of ${n} shots use the same camera move (${c.top}): vary the moves`);
    // One type behaviour throughout can be the brand's signature (a stamp, say), so it only fails together with the slideshow signs.
    const r = share((s) => s.type?.reveal ?? 'default');
    if (r.c / n > 0.5) warnings.push(`${r.c} of ${n} shots use the same reveal "${r.top}": fine if it's the brand's signature type, otherwise vary it (type.md)`);
  }
  const lens = shots.map((s) => lenOf(s, doc.bpm)).filter((x) => x != null && x > 0);
  const total = doc.length_s ?? (shots.at(-1)?.end_s ?? null);
  const stats = { shots: n, length_s: total };
  if (lens.length >= 3) {
    const mean = lens.reduce((a, b) => a + b, 0) / lens.length;
    const sd = Math.sqrt(lens.reduce((a, b) => a + (b - mean) ** 2, 0) / lens.length);
    stats.len_cv = +(sd / mean).toFixed(2);
    if (sd < 0.25 * mean) problems.push(`shot lengths are near-uniform (spread ${Math.round((sd / mean) * 100)}% of the mean, needs 25%): it will feel like a slideshow; vary quick hits and holds`);
  }
  const carries = shots.filter(isCarry).length;
  stats.carries = carries;
  const isLaunch = (doc.template ?? doc.type ?? 'launch') === 'launch';
  if (isLaunch && (total ?? 0) >= 15 && carries < 2) problems.push(`only ${carries} carry or object-led transition${carries === 1 ? '' : 's'} in a ${total} s launch (needs 2): carry an element across a cut (screen-fill, match-cut, pile-sweep...)`);
  if (!shots.some((s) => s.hero === true)) problems.push('no shot is marked "hero": true: the treatment\'s one bespoke hero moment for this brand must be in the film');
  if (!shots.some((s) => s.signature === true)) problems.push('no shot is marked "signature": true: the treatment\'s signature move must be in the film');
  let run = 1;
  for (let i = 1; i < n; i++) {
    run = layoutOf(shots[i]) === layoutOf(shots[i - 1]) ? run + 1 : 1;
    if (run === 3) problems.push(`shots ${shots[i - 2].id}, ${shots[i - 1].id} and ${shots[i].id} repeat the same layout (${layoutOf(shots[i])}): change the composition`);
  }
  const end = [...shots].reverse().find(isEnd);
  if (end) {
    const d = lenOf(end, doc.bpm);
    const last = Math.max(0, ...TIME_PROPS.map((k) => end.props?.[k]).filter((x) => typeof x === 'number'));
    const hold = end.hold_s ?? (d != null && end.end_s != null ? d - last : null);
    stats.end_hold_s = hold == null ? null : +hold.toFixed(2);
    if (hold != null && hold > 2.5) problems.push(`the end card holds ${hold.toFixed(1)} s after its last element lands (max 2.5 s): end on the music hit`);
  }
  if (warnings.length && problems.length) problems.push(...warnings.map((w) => 'and ' + w));
  return { problems, warnings, stats };
}

/** One token per shot: what it is and how it arrives. */
export const tokens = (shots) => (shots ?? []).map((s) => `${s.scene}|${s.carry ?? s.in?.carry ?? s.in?.type ?? 'cut'}`);
const heroOf = (shots) => (shots ?? []).filter((s) => s.hero === true || s.signature === true);
// stock scenes are shared vocabulary: another brand's hero only counts as reused when the scene is bespoke, or scene and carry both match
const STOCK = new Set(['pile', 'statement', 'device', 'flip', 'cards', 'number', 'team', 'logo-build', 'end-card', 'end-card-build', 'quote', 'step']);
/** Longest common subsequence length of two token lists. */
export function lcs(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  return dp[a.length][b.length];
}
/** Ordered overlap of two shot lists: LCS over the longer list. */
export const overlap = (a, b) => (a.length && b.length ? lcs(a, b) / Math.max(a.length, b.length) : 0);

/** originality(doc, brand, history) -> { problems, warnings, max_other } */
export function originality(doc, brand, history) {
  const problems = [], warnings = [];
  const mine = tokens(doc.shots);
  const myHero = heroOf(doc.shots);
  const norm = (x) => String(x ?? '').toLowerCase();
  let maxOther = 0, sameMax = 0;
  for (const h of history) {
    const shots = Array.isArray(h.shots) ? h.shots : h.shots?.shots;
    if (!shots?.length) continue;
    const ov = overlap(mine, tokens(shots));
    if (brand && norm(h.brand) === norm(brand)) { sameMax = Math.max(sameMax, ov); continue; }
    maxOther = Math.max(maxOther, ov);
    const when = h.date ? ` (${String(h.date).slice(0, 10)})` : '';
    if (ov > 0.6) problems.push(`the scene and move sequence overlaps ${Math.round(ov * 100)}% with ${h.brand}'s ${h.type ?? 'video'}${when}: find this brand's own concept`);
    const reused = heroOf(shots).filter((o) => myHero.some((m) => m.scene === o.scene && (!STOCK.has(m.scene) || (m.carry ?? m.in?.type) === (o.carry ?? o.in?.type))));
    if (reused.length) problems.push(`the hero or signature shot reuses ${h.brand}'s (${[...new Set(reused.map((o) => o.scene))].join(', ')}): design a hero moment from this brand's own world`);
  }
  if (sameMax > 0.6 && !doc.series) warnings.push(`overlaps ${Math.round(sameMax * 100)}% with an earlier video of this brand: fine for a series ("series": true), otherwise change the concept`);
  return { problems, warnings, max_other: +maxOther.toFixed(2) };
}

/** history.jsonl lines; a `shots` given as a path is read. */
export function readHistory(file) {
  if (!file || !fs.existsSync(file)) return [];
  const out = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      const h = JSON.parse(line);
      if (typeof h.shots === 'string') h.shots = readJson(h.shots, null);
      out.push(h);
    } catch {}
  }
  return out;
}

if (isMain(import.meta.url)) cli(async (argv) => {
  const a = parseArgs(argv);
  if (!a._[0]) throw new Error('usage: shots-lint.mjs <project | shots.json>');
  const p = path.resolve(a._[0]);
  const file = fs.existsSync(p) && fs.statSync(p).isDirectory() ? path.join(p, 'shots.json') : p;
  if (!fs.existsSync(file)) throw new Error(`no shots.json at ${file}`);
  const doc = readJson(file);
  const { problems, warnings, stats } = lint(doc);
  const brand = a.brand ?? doc.brand ?? readJson(path.join(path.dirname(file), 'brand.json'), {}).slug ?? null;
  const orig = originality(doc, brand, readHistory(a.history ? path.resolve(a.history) : path.join(studioHome(), 'history.jsonl')));
  problems.push(...orig.problems);
  warnings.push(...orig.warnings);
  stats.max_overlap_other_brand = orig.max_other;
  writeJson(a.out ? path.resolve(a.out) : path.join(path.dirname(file), 'shots-lint.json'), { pass: !problems.length, problems, warnings, stats });
  if (problems.length) throw new Error(`shots-lint: ${problems.length} problem${problems.length > 1 ? 's' : ''}: ${problems.join('; ')}`);
  console.log(`ok shots-lint: ${stats.shots} shots, ${stats.carries} carries, length spread ${stats.len_cv ?? '-'}, pass${warnings.length ? ` (${warnings.length} note${warnings.length > 1 ? 's' : ''}: ${warnings.join('; ')})` : ''}`);
}, HELP);
