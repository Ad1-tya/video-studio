#!/usr/bin/env node
// The one command from shots.json to video.json. Never patch video.json by hand: change shots.json and run this again.
//   node shots-to-video.mjs <project> [--length 30] [--audio mix.wav|-] [--grid offset_s,period_s] [--no-periods]
//
// Reads P/shots.json, P/brand.json, P/beats.json, P/sfx.json and P/public/mix.wav (when present) and writes P/video.json.
// Times: shots use seconds, the engine uses frames. Converted, at any depth inside props, in.props, type and camera:
//   - a key ending in `_s`            -> the key without `_s`, in frames      ("textAt_s": 1.2 -> "textAt": 36)
//   - a key ending in `_ms`           -> the key without `_ms`, in frames     ("pickAt_ms": 900 -> "pickAt": 27)
//     except stagger_ms and within_ms, which pieces read in milliseconds
//   - a key named at, delay, dur, start, until, times or wordTimes, or ending in At, Dur (not riseDur) or Times
//                                      -> seconds to frames, same key
// Shot fields: text, media, title, subtitle, logo -> props; type {reveal, stagger_ms, size, speed_cps|cps, within_ms,
// weight} -> scene.type; in {type, ms, ease, props} -> scene.in {type, dur (frames), ease, props}; camera {push, origin}.
// Custom scenes: every P/custom/scenes/<scene>.tsx is checked and registered here (custom-scenes.mjs, TOOLKIT.md); a file
// that does not compile is left out with a warning and its shot is drawn as its `fallback`. Run this again after any
// scene file changes. `handoff` on a shot = the element it shares with the shot before it; `in.move` names the cut.
// Text: a shot's `text` is a string (old form, -> props.text) or fields { <field>: { value, role, max_chars,
// hard_max_chars, max_lines, box_px?, size_px? } } -> scene.text for the toolkit, and each value into props.
// Unknown shot fields are copied into props with a warning. Unknown scenes warn (the engine draws them as a statement).
import fs from 'node:fs';
import path from 'node:path';
import { syncCustom, partsHash } from './custom-scenes.mjs';

const argv = process.argv.slice(2);
import { scriptTimer } from '../scripts/lib/timing.mjs';
const __timer = argv[0] && !argv[0].startsWith('-') ? scriptTimer('shots-to-video', [], path.resolve(argv[0])) : null;
process.on('exit', (code) => { try { __timer?.done({ exit: code }); } catch {} });
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
const has = (k) => argv.includes(`--${k}`);
if (has('help') || !argv[0]) {
  console.log('usage: shots-to-video.mjs <project> [--length s] [--audio mix.wav|-] [--grid offset_s,period_s] [--no-periods]');
  process.exit(argv[0] ? 0 : 1);
}
const dir = path.resolve(argv[0]);
const fail = (m) => { console.log(`error: ${m}`); process.exit(1); };
const warnings = [];
const warn = (m) => { if (!warnings.includes(m)) warnings.push(m); };
const exists = (f) => fs.existsSync(path.join(dir, f));
const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
if (!exists('shots.json')) fail(`no shots.json in ${dir}`);
if (!exists('brand.json')) fail(`no brand.json in ${dir}`);
const shots = read('shots.json');
const brand = read('brand.json');
const prev = exists('video.json') ? (() => { try { return read('video.json'); } catch { return {}; } })() : {};
const fps = shots.fps ?? 30;
const F = (s) => Math.round(s * fps * 100) / 100;

const KEEP_MS = new Set(['stagger_ms', 'within_ms']);
const TIME_NAMES = new Set(['at', 'delay', 'dur', 'start', 'until', 'times', 'wordTimes']);
const NOT_TIME = new Set(['riseDur']);
const isTimeKey = (k) => !NOT_TIME.has(k) && (TIME_NAMES.has(k) || /At$/.test(k) || /Dur$/.test(k) || /Times$/.test(k));
const isNum = (v) => typeof v === 'number' || (Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'number'));
const toFrames = (v) => (Array.isArray(v) ? v.map(F) : F(v));
function conv(o) {
  if (Array.isArray(o)) return o.map(conv);
  if (!o || typeof o !== 'object') return o;
  const out = {};
  for (const [k, v] of Object.entries(o)) {
    if (k.endsWith('_s') && isNum(v)) out[k.slice(0, -2)] = toFrames(v);
    else if (k.endsWith('_ms') && !KEEP_MS.has(k) && isNum(v)) out[k.slice(0, -3)] = toFrames(Array.isArray(v) ? v.map((x) => x / 1000) : v / 1000);
    else if (isTimeKey(k) && isNum(v)) out[k] = toFrames(v);
    else out[k] = conv(v);
  }
  return out;
}

const SIZES = { '16x9': [1920, 1080], '9x16': [1080, 1920], '4x5': [1080, 1350], '1x1': [1080, 1080] };
const ratio = shots.ratio ?? '16x9';
const [W, H] = SIZES[ratio] ?? SIZES['16x9'];
const raw = shots.shots ?? [];
if (!raw.length) fail('shots.json has no shots');
// the music grid (seconds), for shots timed in beats
const beatsS = exists('beats.json') ? (read('beats.json').beats ?? []) : opt('grid') ? (() => { const [o, p] = opt('grid').split(',').map(Number); const b = []; for (let t = o; t < 600; t += p) b.push(t); return b; })() : [];
const snap = (t) => (beatsS.length ? beatsS.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a), beatsS[0]) : t);

// ---------- timing: each shot needs a start (start_s, s, or right after the previous shot) and a length
// (end_s, dur_s, dur_ms, dur, or beats = a count of beats on beats.json); the last shot may run to the video's length.
const allTimed = raw.every((s) => s.start_s != null || s.s != null);
const ordered = allTimed ? [...raw].sort((a, b) => (a.start_s ?? a.s) - (b.start_s ?? b.s)) : raw;
const lengthArg = opt('length') ?? shots.length_s;
let cursor = 0;
const timed = ordered.map((s, i) => {
  let start = s.start_s ?? s.s ?? cursor;
  let len = null;
  if (s.end_s != null) len = s.end_s - start;
  else if (s.dur_s != null) len = s.dur_s;
  else if (s.dur_ms != null) len = s.dur_ms / 1000;
  else if (typeof s.dur === 'number') len = s.dur;
  else if (ordered[i + 1] && (ordered[i + 1].start_s != null || ordered[i + 1].s != null)) len = (ordered[i + 1].start_s ?? ordered[i + 1].s) - start;
  else if (s.beats != null) {
    if (!beatsS.length) fail(`shot ${s.id ?? i + 1} is timed in beats but there is no beats.json (or --grid)`);
    if (s.start_s == null && s.s == null && i > 0) start = snap(start);
    let k = beatsS.findIndex((b) => b >= start - 0.02);
    if (k < 0) k = beatsS.length - 1;
    const endIdx = k + Math.round(s.beats);
    const period = beatsS.length > 1 ? (beatsS[beatsS.length - 1] - beatsS[0]) / (beatsS.length - 1) : 0.5;
    const end = endIdx < beatsS.length ? beatsS[endIdx] : beatsS[beatsS.length - 1] + (endIdx - beatsS.length + 1) * period;
    len = end - start;
  }
  const next = ordered[i + 1];
  if (len == null && next && (next.start_s != null || next.s != null)) len = (next.start_s ?? next.s) - start;
  if (len == null && i === ordered.length - 1 && lengthArg != null) len = Number(lengthArg) - start;
  if (len == null || !Number.isFinite(len) || len <= 0 || !Number.isFinite(start))
    fail(`shot ${s.id ?? i + 1} has no usable timing: give start_s and end_s, or dur_s / dur_ms, or beats (counted on beats.json)`);
  cursor = start + len;
  return { ...s, start_s: start, end_s: start + len };
});
const list = timed;
const lengthS = Number(lengthArg ?? list[list.length - 1].end_s);
const total = Math.round(lengthS * fps);

const IN_TYPES = new Set(['cut', 'color-flip', 'wipe-linear', 'wipe-radial', 'wipe-iris', 'iris', 'wipe-shape', 'wipe-torn', 'push', 'soft-push', 'match-cut', 'object', 'zoom-through', 'morph', 'mask-reveal', 'light-streak', 'whip', 'flip', 'glitch', 'over', 'wipe', 'torn']);
const KIT_SCENES = new Set(['timeline', 'pile', 'statement', 'device', 'flip', 'cards', 'number', 'team', 'logo-build', 'end-card', 'quote', 'step', 'ui-screens', 'cards-pick', 'typed-prompt', 'wordmark', 'pile-sweep', 'screen-fill', 'tagline-closeup', 'color-bridge', 'drop-flip', 'team-pop', 'presenter', 'face-window', 'full-page']);
const custom = syncCustom(dir);
for (const [name, c] of Object.entries(custom.scenes)) if (!c.ok) warn(`custom scene "${name}" does not compile: ${c.error} (its shot is drawn as its fallback until the file is fixed)`);
if (custom.handWritten && Object.keys(custom.scenes).length) warn('custom/index is hand-written, so custom/scenes/*.tsx are not registered for you: delete custom/index.ts(x) or add them to it');
let customSrc = '';
for (const f of ['custom/index.tsx', 'custom/index.ts']) if (exists(f)) customSrc += fs.readFileSync(path.join(dir, f), 'utf8');
// in.move: the designed transition between two hand-written scenes, and the engine type it runs on when none is given
const IN_MOVES = { stage: 'cut', swap: 'push', cut: 'cut', 'object-carry': 'object', 'match-cut': 'match-cut', 'push-shared': 'over', 'colour-wipe': 'over', 'color-wipe': 'over', 'mask-reveal': 'over', 'camera-through': 'over' };
// a shot's text fields, or null when `text` is a plain string (the old form) or missing
const TEXT_KEYS = ['value', 'role', 'max_chars', 'hard_max_chars', 'max_lines', 'box_px', 'size_px'];
const textFields = (s) => {
  if (!s.text || typeof s.text !== 'object' || Array.isArray(s.text)) return null;
  const out = {};
  for (const [name, f] of Object.entries(s.text)) {
    const e = typeof f === 'string' ? { value: f } : f;
    if (!e || typeof e !== 'object' || e.value == null) { warn(`shot ${s.id}: text field "${name}" has no value; skipped`); continue; }
    out[name] = { role: 'headline' };
    for (const k of TEXT_KEYS) if (e[k] != null) out[name][k] = k === 'value' ? String(e[k]) : e[k];
    const v = out[name].value;
    if (out[name].hard_max_chars != null && v.length > out[name].hard_max_chars) warn(`shot ${s.id}: text "${name}" is ${v.length} characters, over its hard_max_chars ${out[name].hard_max_chars}`);
  }
  return out;
};
const handoffList = (s) => (s.handoff == null ? [] : Array.isArray(s.handoff) ? s.handoff : [s.handoff]).map((e, k) => {
  const { rect, ...rest } = e ?? {};
  const r = rect === 'full' ? [0, 0, W, H] : rect;
  const box = Array.isArray(r) ? { x: r[0], y: r[1], w: r[2], h: r[3] } : r ?? {};
  const el = { id: `handoff-${k + 1}`, ...rest, ...box };
  if (![el.x, el.y, el.w, el.h].every(Number.isFinite)) { warn(`shot ${s.id}: handoff "${el.id}" needs rect: [x, y, w, h] (frame px) or "full"; skipped`); return null; }
  return el;
}).filter(Boolean);
const KNOWN = new Set(['id', 'scene', 'start_s', 'end_s', 's', 'dur', 'dur_s', 'dur_ms', 'beats', 'text', 'media', 'props', 'in', 'type', 'camera', 'sound', 'note', 'story', 'title', 'subtitle', 'logo', 'sfx', 'carry', 'fallback', 'draw', 'hero', 'signature', 'layout', 'handoff', 'site_motion', 'cast', 'kit', 'place', 'data', 'custom_why', 'picture']);

// ---------- object-led transitions named on a shot: carry: "match-cut" | "screen-fill" | "pile-sweep" | "drop-flip" |
// "team-pop" | "tagline-closeup" (ARCHITECTURE.md). Each becomes concrete settings here, so lint and build agree.
const MOVES = new Set(['match-cut', 'screen-fill', 'pile-sweep', 'drop-flip', 'team-pop', 'tagline-closeup']);
const DEVICE_SCENES = new Set(['device', 'ui-screens', 'screen-fill', 'step']);
const autoCarry = [];
const shapeNames = (brand.motion_tokens?.shapes ?? []).map((x) => String(x).split('/').pop().replace(/\.svg$/i, ''));
list.forEach((s, i) => {
  const mv = typeof s.carry === 'string' ? s.carry : s.carry && !Array.isArray(s.carry) && s.carry.move ? s.carry.move : null;
  if (!mv || !MOVES.has(mv)) return;
  const prev = list[i - 1];
  s.props = { ...(s.props ?? {}) };
  if (mv === 'match-cut') {
    s.in ??= { type: 'match-cut', ms: 300 };
    if (DEVICE_SCENES.has(s.scene) && prev && DEVICE_SCENES.has(prev.scene)) {
      s.props.enter ??= 'match';
      for (const k of ['device', 'x', 'y', 'top', 'size']) if (s.props[k] == null && prev.props?.[k] != null) s.props[k] = prev.props[k];
    }
  } else if (mv === 'screen-fill') {
    const pp = prev?.props ?? {};
    const media = prev?.media ?? pp.media;
    if (prev && DEVICE_SCENES.has(prev.scene) && media) {
      const kind = pp.device ?? (prev.scene === 'ui-screens' ? 'browser' : 'laptop');
      const size = pp.size ?? (kind === 'phone' ? 420 : 1280);
      const x = pp.x ?? 960, y = pp.top != null ? pp.top + size * 0.32 : pp.y ?? 648;
      const id = `screen-fill-${s.id}`;
      autoCarry.push({ id, kind: 'device', device: kind, size, color: pp.frame, fill: pp.fill, media, mediaWidth: pp.mediaWidth,
        keys: [{ t: F(Math.max(prev.start_s, prev.end_s - 0.6)), x, y, scale: 1 }, { t: F(prev.end_s), fill: true, ease: 'move' }, { t: F(s.start_s + 0.15), fill: true }] });
      s.in ??= { type: 'cut' };
    } else {
      warn(`shot ${s.id}: carry "screen-fill" needs a device shot with media before it; using zoom-through`);
      s.in ??= { type: 'zoom-through', ms: 600 };
    }
  } else if (mv === 'pile-sweep') {
    const hand = shapeNames.find((n) => /hand/i.test(n)) ?? shapeNames[0];
    s.in ??= { type: 'wipe-linear', ms: 900, props: { dir: 'left', ...(hand ? { carrier: { shape: hand, color: 'accent', size: 1.09 } } : {}) } };
  } else if (mv === 'drop-flip') {
    s.in ??= { type: 'cut' };
    if (s.props.landAt == null) s.props.landAt = 0.3;
  } else if (mv === 'team-pop') {
    s.in ??= { type: 'over', ms: 333 };
  } else if (mv === 'tagline-closeup') {
    s.in ??= { type: brand.motion_tokens?.transition ?? 'cut', ms: 333 };
  }
  delete s.carry;
});

const scenes = list.map((s, i) => {
  const from = Math.round(s.start_s * fps);
  const next = list[i + 1];
  const to = next ? Math.round(next.start_s * fps) : total;
  if (!KIT_SCENES.has(s.scene) && !custom.scenes[s.scene] && !customSrc.includes(s.scene)) warn(`shot ${s.id}: scene "${s.scene}" is not in the kit or P/custom yet (drawn as ${s.fallback ?? 'a statement'} until it lands)`);
  // board data (data shots) keeps its seconds: the timeline player samples keyframes and behaviours in seconds
  const { board: boardData, ...plainProps } = s.props ?? {};
  const props = { ...conv(plainProps), ...(boardData ? { board: boardData } : {}) };
  // text as data: text: { <field>: { value, role, max_chars, hard_max_chars, max_lines } } goes to the scene whole
  // (toolkit useText / FitText) and each value into props, so stock scenes and fallbacks draw the same words
  const fields = textFields(s);
  if (fields) {
    const names = Object.keys(fields);
    const main = fields.text ? 'text' : fields.headline ? 'headline' : names.find((k) => fields[k].role === 'headline') ?? names[0];
    if (main && props.text == null) props.text = fields[main].value;
    for (const k of names) if (props[k] == null) props[k] = fields[k].value;
  }
  for (const k of ['text', 'media', 'title', 'subtitle', 'logo']) if (s[k] != null && props[k] == null && !(k === 'text' && fields)) props[k] = s[k];
  for (const k of Object.keys(s)) {
    if (KNOWN.has(k)) continue;
    warn(`shot ${s.id}: unknown field "${k}" copied into props`);
    Object.assign(props, conv({ [k]: s[k] }));
  }
  const sc = { id: s.id, scene: s.scene, ...(s.fallback ? { fallback: s.fallback } : {}), from, dur: to - from, props };
  if (fields && Object.keys(fields).length) sc.text = fields;
  if (custom.scenes[s.scene]?.ok && !custom.handWritten) sc.src = custom.scenes[s.scene].hash;
  // a data shot (board.json) is redone when a kit part it uses changes, and only then (its data is in its props)
  else if (s.scene === 'timeline') sc.src = partsHash(custom.kit ?? {}, s.kit ?? []);
  if (s.scene !== 'timeline' && Array.isArray(s.kit) && s.kit.length && custom.scenes[s.scene]?.ok) sc.src = custom.scenes[s.scene].hash;
  const hin = handoffList(s), hout = next ? handoffList(next) : [];
  if (i === 0 && hin.length) warn(`shot ${s.id}: handoff on the first shot has no shot before it`);
  if (hin.length || hout.length) sc.handoff = { ...(hin.length ? { in: hin } : {}), ...(hout.length ? { out: hout } : {}) };
  if (s.in?.move) {
    if (!IN_MOVES[s.in.move]) warn(`shot ${s.id}: unknown in.move "${s.in.move}" (${Object.keys(IN_MOVES).filter((k) => k !== 'color-wipe').join(', ')})`);
    s.in = { ...s.in, type: s.in.type ?? IN_MOVES[s.in.move] ?? 'cut' };
    if (s.in.type === 'over' && s.in.ms == null && s.in.dur_ms == null && s.in.dur_s == null) s.in.ms = 500;
  }
  if (s.type) {
    const t = conv(s.type);
    if (t.cps != null && t.speed_cps == null) t.speed_cps = t.cps;
    delete t.cps;
    sc.type = t;
    if (t.reveal && props.reveal == null) props.reveal = t.reveal; // the HyperFrames fallback reads props.reveal
  }
  if (s.in) {
    if (!IN_TYPES.has(s.in.type)) warn(`shot ${s.id}: unknown transition "${s.in.type}" (drawn as a cut)`);
    const ms = s.in.ms ?? s.in.dur_ms ?? (s.in.dur_s != null ? s.in.dur_s * 1000 : 0);
    sc.in = { type: s.in.type, dur: Math.round((ms / 1000) * fps) };
    if (s.in.ease) sc.in.ease = s.in.ease;
    if (s.in.move) sc.in.move = s.in.move;
    if (s.in.props) sc.in.props = conv(s.in.props);
    for (const k of Object.keys(s.in)) {
      if (['type', 'ms', 'dur_ms', 'dur_s', 'ease', 'props', 'on', 'move'].includes(k)) continue;
      warn(`shot ${s.id}: in.${k} copied into in.props`);
      (sc.in.props ??= {})[k] = s.in[k];
    }
  }
  if (s.camera && Object.keys(s.camera).length) sc.camera = conv(s.camera);
  if (s.draw) sc.draw = conv(Array.isArray(s.draw) ? s.draw : [s.draw]);
  return sc;
});

// ---------- carry: objects that live above the scenes and survive cuts (pieces/carry.tsx)
// shots.json top level: carry: [{ id, kind, shape|device|text|src, color, size, ... }]  (definitions; also allowed inline)
// shot level:  carry: "id"                      hold where it is for the whole shot
//              carry: { id, to: "screen-fill" }  grow so its screen fills the frame by the end of the shot
//              carry: [{ id, at: 0.4 | "in" | "out", x, y, scale, rotate, opacity, ease, fill, media, rock }]  keyframes
//              (`at` is seconds from the shot's start; x, y on the 1920x1080 reference)
const carryDefs = new Map();
for (const d of shots.carry ?? []) carryDefs.set(d.id, { ...d, keys: [] });
for (const d of autoCarry) carryDefs.set(d.id, d);
const KEY_FIELDS = ['x', 'y', 'scale', 'rotate', 'opacity', 'ease', 'fill', 'media', 'rock', 'color'];
for (const s of list) {
  if (s.carry == null) continue;
  const entries = Array.isArray(s.carry) ? s.carry : [s.carry];
  const t0 = s.start_s, t1 = s.end_s;
  for (const e of entries) {
    const ent = typeof e === 'string' ? { id: e, hold: true } : e;
    if (!ent.id) { warn(`shot ${s.id}: carry entry without an id`); continue; }
    if (!carryDefs.has(ent.id)) carryDefs.set(ent.id, { id: ent.id, keys: [] });
    const def = carryDefs.get(ent.id);
    for (const [k, v] of Object.entries(ent)) if (!KEY_FIELDS.includes(k) && !['id', 'at', 'to', 'hold'].includes(k) && def[k] == null) def[k] = v;
    const at = (a) => (a === 'in' || a == null ? t0 : a === 'out' ? t1 : t0 + Number(a));
    const key = (t, extra) => def.keys.push({ t: F(t), ...extra });
    if (ent.hold) { key(t0, {}); key(t1, {}); continue; }
    if (ent.to === 'screen-fill') { if (!def.keys.length || def.keys[def.keys.length - 1].t < F(t0)) key(t0, {}); key(t1, { fill: true, ease: ent.ease ?? 'move', ...(ent.media ? { media: ent.media } : {}) }); continue; }
    const extra = {};
    for (const k of KEY_FIELDS) if (ent[k] != null) extra[k] = ent[k];
    key(at(ent.at), extra);
  }
}
const carry = [...carryDefs.values()].filter((d) => {
  if (!d.kind) { warn(`carry "${d.id}" has no kind (shape, device, word or image); skipped`); return false; }
  if (!d.keys.length) { warn(`carry "${d.id}" is never used by a shot; skipped`); return false; }
  d.keys.sort((a, b) => a.t - b.t);
  return true;
});

// beats
let beats;
if (exists('beats.json')) {
  const b = read('beats.json');
  beats = { beats: (b.beats ?? []).map(F), bars: (b.bars ?? []).map(F), hits: (b.hits ?? []).map(F) };
} else if (opt('grid')) {
  const [off, per] = opt('grid').split(',').map(Number);
  const b = [];
  for (let t = off; t < lengthS; t += per) b.push(F(t));
  beats = { beats: b, bars: b.filter((_, i) => i % 4 === 0), hits: [] };
}
// sound effects: the mix already has them; video.json carries them for the page and the HyperFrames fallback
let sfx;
if (exists('sfx.json')) {
  try {
    const rawSfx = read('sfx.json');
    const list_ = Array.isArray(rawSfx) ? rawSfx : rawSfx.sfx ?? [];
    // sfx.json uses t_s (seconds); a bare t is taken as frames, as in video.json
    sfx = list_.map(({ t_s, ...e }) => ({ ...e, t: t_s != null ? F(t_s) : Number(e.t ?? 0) }));
    if (list_.some((e) => e.t_s == null)) warn('sfx.json entries without t_s were read as frames (use t_s, seconds)');
  } catch {
    warn('sfx.json unreadable, skipped');
  }
}
// audio
const a = opt('audio') ?? (typeof shots.audio === 'string' ? shots.audio : shots.audio?.src) ?? (exists('public/mix.wav') ? 'mix.wav' : null);
const audio = a && a !== '-' ? { src: a.replace(/^public\//, '') } : null;
if (audio && !exists(path.join('public', audio.src))) warn(`audio ${audio.src} is not in public/ yet`);
// text rules: shots.json `text`, --no-periods, or what video.json already had
const text = { ...(prev.text ?? {}), ...(shots.text ?? {}), ...(has('no-periods') ? { noPeriods: true } : {}) };

const video = {
  fps, width: W, height: H, duration: total, brand, template: shots.template ?? 'launch', scenes,
  ...(beats ? { beats } : {}), ...(carry.length ? { carry } : {}), ...(Object.keys(text).length ? { text } : {}), audio, ...(sfx ? { sfx } : {}), quality: 'preview',
};
fs.writeFileSync(path.join(dir, 'video.json'), JSON.stringify(video, null, 1));
for (const w of warnings) console.log(`warning: ${w}`);
console.log(`ok video.json: ${scenes.length} scenes, ${total} frames (${lengthS} s)${beats ? `, ${beats.beats.length} beats` : ''}${audio ? `, audio ${audio.src}` : ', no audio'}${text.noPeriods ? ', no periods' : ''}${sfx ? `, ${sfx.length} sfx` : ''}`);
