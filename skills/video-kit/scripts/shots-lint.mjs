#!/usr/bin/env node
// shots-lint.mjs <project | shots.json> [--out file] : a deterministic creativity check of the shot list, run before building.
// Fails a slideshow: one reveal or one camera move everywhere, near-uniform shot lengths, too few carries in a launch,
// no signature move, the same layout three times in a row, an end card that just sits there, a shot that is a stock piece
// instead of a scene written for this film, a cut without a named transition and its shared hand-off element.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, readJson, writeJson, cli } from './lib/json.mjs';
import { isMain, studioHome } from './lib/paths.mjs';
import { textProblems, floorPx, isVoiceLed } from './lib/text-rules.mjs';

/** The designed transitions a cut can be named as (in.move; keep in step with IN_MOVES in remotion/shots-to-video.mjs). */
export const TRANSITIONS = ['object-carry', 'match-cut', 'push-shared', 'colour-wipe', 'mask-reveal', 'camera-through'];
// moves only board-to-shots.mjs writes (a plain cut inside one place; a swap the direction asked for)
export const BOARD_MOVES = ['stage', 'swap', 'cut'];
const HELP = `usage: shots-lint.mjs <project | shots.json> [--out shots-lint.json] [--brand slug] [--history file] [--built] [--type launch]
  prints "ok shots-lint: ..." or "error: shots-lint: N problems: ..." (exit 1); details in <project>/shots-lint.json
  rules (also: carries without a kind, hero/device under 45% of the frame, and text under the smallest size that reads
  on a phone for its role and the kind of video: --type, else shots.json "template", else brief.json "type"; a launch
  film sizes text by the design, down to the smallest that reads (headline 65 px, sub 40, caption 37, label 28, ui 24
  at a 1080-high frame; nothing forces supporting text large), a talking head or other voice-led video needs it big
  (headline 70, caption 54, sub 49, a statement 86)):
  text is data: on-screen words live in "text": { field: { value, role } } and nowhere else (not a string, not title,
  subtitle or props); with --built (the scenes are written) every field also has max_chars, hard_max_chars and max_lines;
  every shot is a custom scene: "scene" is its own id (not a stock piece) and "fallback" names the stock piece drawn only if it fails to compile;
  every cut is designed: from the second shot on, "in.move" names it (${TRANSITIONS.join(', ')}) and the shot's
  "handoff": { id, rect: [x, y, w, h] | "full" } is the element it shares with the shot before, where it sits on the cut
  (frame px, top-left corner); a plain cut has no in.move and needs in.props.why (the treatment asks for it);
  >50% of shots without motion (camera, carry or choreographed move) or sharing one camera move; one reveal everywhere only as a note; shot lengths near-uniform (stddev < 25% of mean);
  a launch of 15 s or more with fewer than 2 carries or object-led transitions; no shot with "signature": true;
  the same layout more than twice in a row; the end card holding more than 2.5 s after its last element lands;
  no shot with "hero": true (the treatment's one bespoke hero moment).
  originality, against ~/.video-studio/history.jsonl (or --history): fails when the ordered scene/move sequence
  overlaps more than 60% with a video of a different brand, or reuses another brand's hero or signature shot;
  a note when it overlaps more than 60% with this brand's earlier video, unless shots.json says "series": true.
  site motion: a note when brand.json has high-impact "site_motion" and no shot has "site_motion": "<id>"; fails on an id that is not there.
  the cast: fails on a shot's "cast" name that is neither in cast.json nor in brand.json cast_candidates; a note for a
  planned member not built yet, and with --built for a listed member its scene file does not import.
  The brand is --brand, else shots.json "brand", else <project>/brand.json slug.`;

export const CARRY_TYPES = ['match-cut', 'object', 'zoom-through', 'morph', 'screen-fill', 'pile-sweep', 'drop-flip', 'team-pop', 'tagline-closeup'];
const TIME_PROPS = ['at', 'textAt', 'titleAt', 'urlAt', 'subtitleAt', 'logoAt', 'closeAt', 'text2At', 'wordmarkAt'];

export const lenOf = (s, bpm) => {
  if (s.end_s != null && s.start_s != null) return s.end_s - s.start_s;
  if (s.dur_s != null) return s.dur_s;
  if (s.beats && bpm) return (s.beats * 60) / bpm;
  return s.beats ?? null; // beats as the unit when nothing else is known (fine for comparing shots)
};
// A carry only counts when the build can draw it: an object carry needs a definition with a `kind` (top-level `carry`
// list or inline); a transition carry is an object-led `in.type`. A bare string like "match-cut" is not a carry.
let carryKinds = new Map();
// Named moves shots-to-video expands from a bare string (keep in step with MOVES in remotion/shots-to-video.mjs; a test checks).
export const CARRY_MOVES = ['match-cut', 'screen-fill', 'pile-sweep', 'drop-flip', 'team-pop', 'tagline-closeup'];
const carryOk = (e) => {
  if (e == null) return false;
  if (typeof e === 'string') return !!carryKinds.get(e) || CARRY_MOVES.includes(e);
  if (Array.isArray(e)) return e.some(carryOk);
  return !!(e.kind || carryKinds.get(e.id));
};
const handoffs = (s) => (s.handoff == null ? [] : Array.isArray(s.handoff) ? s.handoff : [s.handoff]);
const hasHandoff = (s) => handoffs(s).some((h) => h && typeof h === 'object' && h.id);
const isCarry = (s) => carryOk(s.carry) || carryOk(s.in?.carry) || CARRY_TYPES.includes(s.in?.type) || hasHandoff(s);
const badCarry = (s) => s.carry != null && !carryOk(s.carry);
const layoutOf = (s) => s.layout ?? [s.scene, s.props?.textPos ?? s.props?.layout ?? '', s.props?.device ?? ''].join(':');
const isEnd = (s) => /end|logo/.test(String(s.scene)) || /end|logo/.test(String(s.fallback ?? ''));
// stock scenes are shared vocabulary; a custom scene has its own id and names one of these (or a template scene) as its fallback
const STOCK = new Set(['pile', 'statement', 'device', 'flip', 'cards', 'number', 'team', 'logo-build', 'end-card', 'end-card-build', 'quote', 'step', 'ui-screens', ...CARRY_MOVES]);
/** What a shot's props are judged as: its own scene when stock, else its fallback. */
const kindOf = (s) => (STOCK.has(s.scene) ? s.scene : s.fallback ?? s.scene);

/** Every shot is a custom scene and every cut a named transition with its shared hand-off element. */
export function bespokeProblems(shots) {
  const out = [];
  const stock = shots.filter((s) => !s.scene || STOCK.has(s.scene) || !s.fallback || s.fallback === s.scene);
  if (stock.length) out.push(`${stock.length === 1 ? 'shot' : 'shots'} ${stock.map((s) => s.id).join(', ')} ${stock.length === 1 ? 'is' : 'are'} not custom: every shot is a scene written for this film ("scene": its own id, "fallback": the stock piece used only if it fails to compile)`);
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  const missing = (h) => {
    if (!h || typeof h !== 'object') return ['handoff'];
    const r = h.rect === 'full' ? [0, 0, 1, 1] : Array.isArray(h.rect) ? h.rect : [h.x, h.y, h.w, h.h];
    const ok = r.length === 4 && r.every(num) && r[2] > 0 && r[3] > 0;
    return [...(typeof h.id === 'string' && h.id ? [] : ['id']), ...(ok ? [] : ['rect'])];
  };
  shots.slice(1).forEach((s) => {
    const t = s.in ?? {};
    if (t.move == null) {
      if (!t.props?.why) out.push(`shot ${s.id}: the cut into it has no named transition: set in.move to one of ${TRANSITIONS.join(', ')} (a plain cut only with in.props.why, where the treatment asks for it)`);
      return;
    }
    if (!TRANSITIONS.includes(t.move)) { out.push(`shot ${s.id}: in.move "${t.move}" is not a named transition: use one of ${TRANSITIONS.join(', ')}`); return; }
    const list = handoffs(s);
    const miss = list.length ? [...new Set(list.flatMap(missing))] : ['handoff'];
    if (miss.length) out.push(`shot ${s.id}: the ${t.move} into it has no complete hand-off (${miss.join(', ')}): the shot's "handoff" needs the shared element's id and rect: [x, y, w, h] in frame px (or "full"), where it sits on the cut`);
  });
  return out;
}

const RATIO_W = { '16x9': 1920, '9x16': 607.5, '4x5': 864, '1x1': 1080 }; // frame width in px at 1080 frame height
/** Scale checks from the props the scenes accept (sizes are px at a 1080-high frame; only numbers are checked). */
export function sizeProblems(shots, ratio = '16x9', type = 'launch') {
  const out = [];
  const W = RATIO_W[ratio] ?? 1920;
  const short = Math.min(W, 1080);
  const num = (v) => (typeof v === 'number' ? v : null);
  for (const s of shots) {
    const p = s.props ?? {};
    const kind = kindOf(s);
    const sz = num(p.size), dev = kind === 'device' || kind === 'ui-screens' || p.device;
    // a device's `size` is its frame WIDTH; a phone is about 2.05x as tall as wide, so it is judged by its height
    const phone = dev && (p.device === 'phone' || p.kind === 'phone');
    if (phone && sz != null && sz * 2.05 < 0.45 * 1080) out.push(`shot ${s.id}: the phone is ${Math.round(sz * 2.05)} px tall, under 45% of the frame height (486 px): make it bigger`);
    else if (!phone && ((s.hero && kind !== 'statement') || dev) && sz != null && sz < 0.45 * (dev ? W : short)) out.push(`shot ${s.id}: the ${s.hero ? 'hero subject' : 'device'} is ${sz} px, under 45% of the frame (${Math.round(0.45 * (dev ? W : short))} px): make it bigger`);
    const head = num(p.textSize) ?? num(p.titleSize) ?? num(s.type?.size);
    const hf = floorPx(type, 'headline');
    if (head != null && head < hf) out.push(`shot ${s.id}: headline type ${head} px is under the smallest headline for a ${type} video (${hf} px)`);
    if (kind === 'statement') {
      // a statement is the whole shot in a voice-led video (8% of the height); in a launch film the design decides, down to the headline floor
      const sf = isVoiceLed(type) ? Math.round(0.08 * 1080) : hf;
      if (sz != null && sz < sf) out.push(`shot ${s.id}: statement text ${sz} px is under the smallest for a ${type} video (${sf} px)`);
      if (isVoiceLed(type) && num(p.fill) != null && p.fill < 0.5) out.push(`shot ${s.id}: statement fill ${p.fill} leaves the line small; use 0.6 or more, or a size of 86 px or more`);
    }
  }
  return out;
}

/** lint(shots) -> { problems: [string], stats } */
export function lint(doc, { endHit = doc.end_hit_s ?? null, built = false, type = doc.template ?? doc.type ?? 'launch' } = {}) {
  if (doc.from_board) return boardShotsLint(doc, { built, type });
  const shots = doc.shots ?? [];
  const problems = [];
  carryKinds = new Map((doc.carry ?? []).map((d) => [d.id, d.kind]));
  for (const s of shots) for (const e of [s.carry].flat()) if (e && typeof e === 'object' && e.id && e.kind) carryKinds.set(e.id, e.kind);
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
  for (const s of shots.filter(badCarry)) problems.push(`shot ${s.id}: carry ${JSON.stringify(s.carry)} has no kind, so the build skips it: define it in the top-level "carry" list with a kind (shape, device, word, image), or use an object-led "in" transition`);
  stats.custom = shots.filter((s) => s.fallback && !STOCK.has(s.scene)).length;
  stats.handoffs = shots.filter(hasHandoff).length;
  problems.push(...bespokeProblems(shots));
  problems.push(...sizeProblems(shots, doc.ratio, type));
  problems.push(...textProblems(shots, { built, type }));
  const end = [...shots].reverse().find(isEnd);
  if (end) {
    const d = lenOf(end, doc.bpm);
    const last = Math.max(0, ...TIME_PROPS.map((k) => end.props?.[k]).filter((x) => typeof x === 'number'));
    // The lockup lands on the music's end hit and then holds: measure the hold from the later of the last element
    // landing and the end hit, so a music tail never forces the address to arrive late.
    let from = end.start_s != null ? end.start_s + last : null;
    if (from != null && endHit != null && endHit > from && endHit <= end.end_s) from = endHit;
    const hold = end.hold_s ?? (end.end_s != null && from != null ? end.end_s - from : d != null ? d - last : null);
    stats.end_hold_s = hold == null ? null : +hold.toFixed(2);
    if (hold != null && hold > 2.5) problems.push(`the end card holds ${hold.toFixed(1)} s after its last element lands${endHit != null ? ' and the music end hit' : ''} (max 2.5 s): land the lockup on the end hit`);
  }
  if (warnings.length && problems.length) problems.push(...warnings.map((w) => 'and ' + w));
  return { problems, warnings, stats };
}

/** shots.json written by board-to-shots.mjs: board-lint.mjs owns the structure (places, cuts, layers, motion, density),
 *  so only what lives in shots.json is checked here: words as data with their limits, custom shots with a fallback. */
export function boardShotsLint(doc, { built = false, type = 'launch' } = {}) {
  const shots = doc.shots ?? [];
  const problems = [], warnings = [];
  if (!shots.length) problems.push('no shots');
  for (const s of shots) {
    if (!s.data && (!s.scene || STOCK.has(s.scene) || s.scene === 'timeline' || !s.fallback)) problems.push(`shot ${s.id}: a custom shot needs its own scene id and a fallback`);
    if (s.data && s.scene !== 'timeline') problems.push(`shot ${s.id}: a data shot plays on the "timeline" scene`);
  }
  problems.push(...textProblems(shots, { built, type }));
  if (!shots.some((s) => s.hero === true)) warnings.push('no shot is marked "hero"');
  return { problems, warnings, stats: { shots: shots.length, data: shots.filter((s) => s.data).length, custom: shots.filter((s) => !s.data).length, carries: shots.filter((s) => s.in && s.in.move !== 'stage').length, length_s: doc.length_s ?? shots.at(-1)?.end_s } };
}

/** The site's own motion (brand.json site_motion): a note when high-impact entries exist and no shot uses one;
 *  a problem when a shot names an entry that is not there. */
export function siteMotion(doc, brand) {
  const list = Array.isArray(brand?.site_motion) ? brand.site_motion : [];
  const problems = [], warnings = [];
  const ids = new Set(list.map((m) => m.id));
  const used = (doc.shots ?? []).map((s) => [s.id, s.site_motion ?? s.props?.site_motion]).filter(([, m]) => m != null);
  if (list.length) for (const [id, m] of used) for (const one of [m].flat()) if (!ids.has(one)) problems.push(`shot ${id}: site_motion "${one}" is not in brand.json (${[...ids].join(', ')})`);
  const high = list.filter((m) => m.impact === 'high');
  if (high.length && !used.length) warnings.push(`the site moves (${high.map((m) => m.id).join(', ')}) and no shot uses it: cast at least one where it fits the story ("site_motion": "<id>" on the shot), rebuilt in code, not as a screenshot`);
  return { problems, warnings, used: used.length };
}

/** The cast (shots.json "cast": [names] per shot): a problem for a name that is neither built (cast.json) nor planned
 *  (brand.json cast_candidates); a note for a planned one that is not built (yet: its scene then draws the object), and
 *  with `scenes` (name -> source, the built scene files) a note for a listed member a scene does not import. */
export function castLint(doc, { cast = null, candidates = [], scenes = null } = {}) {
  const problems = [], warnings = [];
  const built = new Set((cast?.members ?? []).map((m) => m.name));
  const planned = new Set((candidates ?? []).map((c) => c.name).filter(Boolean));
  const unbuilt = new Set();
  for (const s of doc.shots ?? []) {
    for (const n of [s.cast ?? []].flat().filter(Boolean)) {
      if (built.has(n)) {
        const src = scenes?.[s.scene];
        if (src != null && !new RegExp(`cast/${n}(?:\\.(?:tsx|ts|jsx|js))?['"]`).test(src)) warnings.push(`shot ${s.id}: lists cast member ${n} and its scene does not import it (import ${n} from "../cast/${n}")`);
      } else if (planned.has(n)) unbuilt.add(n);
      else problems.push(`shot ${s.id}: cast member "${n}" is not in cast.json${planned.size ? ' or brand.json cast_candidates' : ''} (${[...new Set([...built, ...planned])].join(', ') || 'none'})`);
    }
  }
  if (unbuilt.size) warnings.push(`cast member${unbuilt.size > 1 ? 's' : ''} ${[...unbuilt].join(', ')} ${unbuilt.size > 1 ? 'are' : 'is'} not built (yet): if ${unbuilt.size > 1 ? 'they are' : 'it is'} still missing when the scenes start, those scenes draw the object themselves`);
  return { problems, warnings, used: (doc.shots ?? []).filter((s) => [s.cast ?? []].flat().length).length };
}

/** One token per shot: what it is and how it arrives. */
export const tokens = (shots) => (shots ?? []).map((s) => `${s.scene === 'timeline' ? `${s.place ?? ''}:${[...(s.kit ?? [])].sort().join('+')}` : s.scene}|${s.carry ?? s.in?.carry ?? s.in?.move ?? s.in?.type ?? 'cut'}`);
const heroOf = (shots) => (shots ?? []).filter((s) => s.hero === true || s.signature === true);
// another brand's hero only counts as reused when the scene is bespoke, or scene and carry both match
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
  const a = parseArgs(argv, { bool: ['built'] });
  if (!a._[0]) throw new Error('usage: shots-lint.mjs <project | shots.json>');
  const p = path.resolve(a._[0]);
  const file = fs.existsSync(p) && fs.statSync(p).isDirectory() ? path.join(p, 'shots.json') : p;
  if (!fs.existsSync(file)) throw new Error(`no shots.json at ${file}`);
  const doc = readJson(file);
  const beats = readJson(path.join(path.dirname(file), 'beats.json'), {});
  const type = a.type ?? doc.template ?? doc.type ?? readJson(path.join(path.dirname(file), 'brief.json'), {}).type ?? 'launch';
  const { problems, warnings, stats } = lint(doc, { endHit: doc.end_hit_s ?? beats.end_hit_s ?? null, built: a.built === true, type });
  const brand = a.brand ?? doc.brand ?? readJson(path.join(path.dirname(file), 'brand.json'), {}).slug ?? null;
  const orig = originality(doc, brand, readHistory(a.history ? path.resolve(a.history) : path.join(studioHome(), 'history.jsonl')));
  problems.push(...orig.problems);
  warnings.push(...orig.warnings);
  stats.max_overlap_other_brand = orig.max_other;
  const sm = siteMotion(doc, readJson(path.join(path.dirname(file), 'brand.json'), {}));
  problems.push(...sm.problems);
  warnings.push(...sm.warnings);
  stats.site_motion = sm.used;
  const dir = path.dirname(file);
  const castDoc = readJson(path.join(dir, 'cast.json'), null);
  let scenes = null;
  if (a.built === true) {
    scenes = {};
    for (const s of doc.shots ?? []) for (const e of ['.tsx', '.ts', '.jsx', '.js']) { const f = path.join(dir, 'custom', 'scenes', `${s.scene}${e}`); if (fs.existsSync(f)) { scenes[s.scene] = fs.readFileSync(f, 'utf8'); break; } }
  }
  const cl = castLint(doc, { cast: castDoc, candidates: readJson(path.join(dir, 'brand.json'), {}).cast_candidates ?? [], scenes });
  problems.push(...cl.problems);
  warnings.push(...cl.warnings);
  stats.cast = cl.used;
  writeJson(a.out ? path.resolve(a.out) : path.join(path.dirname(file), 'shots-lint.json'), { pass: !problems.length, problems, warnings, stats });
  if (problems.length) throw new Error(`shots-lint: ${problems.length} problem${problems.length > 1 ? 's' : ''}: ${problems.join('; ')}`);
  console.log(`ok shots-lint: ${stats.shots} shots, ${stats.carries} carries, ${stats.custom} custom, length spread ${stats.len_cv ?? '-'}, pass${warnings.length ? ` (${warnings.length} note${warnings.length > 1 ? 's' : ''}: ${warnings.join('; ')})` : ''}`);
}, HELP);
