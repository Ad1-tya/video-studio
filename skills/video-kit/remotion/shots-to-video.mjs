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
// Unknown shot fields are copied into props with a warning. Unknown scenes warn (the engine draws them as a statement).
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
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
const list = [...(shots.shots ?? [])].sort((a, b) => a.start_s - b.start_s);
if (!list.length) fail('shots.json has no shots');
const lastEnd = list[list.length - 1].end_s;
const lengthS = Number(opt('length') ?? shots.length_s ?? lastEnd ?? 30);
const total = Math.round(lengthS * fps);

const KIT_SCENES = new Set(['pile', 'statement', 'device', 'flip', 'cards', 'number', 'team', 'logo-build', 'end-card', 'quote', 'step', 'ui-screens', 'cards-pick', 'typed-prompt', 'wordmark', 'presenter', 'face-window', 'full-page']);
let customSrc = '';
for (const f of ['custom/index.tsx', 'custom/index.ts']) if (exists(f)) customSrc += fs.readFileSync(path.join(dir, f), 'utf8');
const KNOWN = new Set(['id', 'scene', 'start_s', 'end_s', 'beats', 'text', 'media', 'props', 'in', 'type', 'camera', 'sound', 'note', 'story', 'title', 'subtitle', 'logo', 'sfx']);

const scenes = list.map((s, i) => {
  const from = Math.round(s.start_s * fps);
  const next = list[i + 1];
  const to = next ? Math.round(next.start_s * fps) : total;
  if (!KIT_SCENES.has(s.scene) && !customSrc.includes(s.scene)) warn(`shot ${s.id}: scene "${s.scene}" is not in the kit or P/custom (drawn as a statement)`);
  const props = conv(s.props ?? {});
  for (const k of ['text', 'media', 'title', 'subtitle', 'logo']) if (s[k] != null && props[k] == null) props[k] = s[k];
  for (const k of Object.keys(s)) {
    if (KNOWN.has(k)) continue;
    warn(`shot ${s.id}: unknown field "${k}" copied into props`);
    Object.assign(props, conv({ [k]: s[k] }));
  }
  const sc = { id: s.id, scene: s.scene, from, dur: to - from, props };
  if (s.type) {
    const t = conv(s.type);
    if (t.cps != null && t.speed_cps == null) t.speed_cps = t.cps;
    delete t.cps;
    sc.type = t;
    if (t.reveal && props.reveal == null) props.reveal = t.reveal; // the HyperFrames fallback reads props.reveal
  }
  if (s.in) {
    const ms = s.in.ms ?? s.in.dur_ms ?? (s.in.dur_s != null ? s.in.dur_s * 1000 : 0);
    sc.in = { type: s.in.type, dur: Math.round((ms / 1000) * fps) };
    if (s.in.ease) sc.in.ease = s.in.ease;
    if (s.in.props) sc.in.props = conv(s.in.props);
    for (const k of Object.keys(s.in)) {
      if (['type', 'ms', 'dur_ms', 'dur_s', 'ease', 'props', 'on'].includes(k)) continue;
      warn(`shot ${s.id}: in.${k} copied into in.props`);
      (sc.in.props ??= {})[k] = s.in[k];
    }
  }
  if (s.camera && Object.keys(s.camera).length) sc.camera = conv(s.camera);
  return sc;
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
    const raw = read('sfx.json');
    sfx = (Array.isArray(raw) ? raw : raw.sfx ?? []).map(({ t_s, ...e }) => ({ ...e, t: F(t_s ?? e.t ?? 0) }));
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
  ...(beats ? { beats } : {}), ...(Object.keys(text).length ? { text } : {}), audio, ...(sfx ? { sfx } : {}), quality: 'preview',
};
fs.writeFileSync(path.join(dir, 'video.json'), JSON.stringify(video, null, 1));
for (const w of warnings) console.log(`warning: ${w}`);
console.log(`ok video.json: ${scenes.length} scenes, ${total} frames (${lengthS} s)${beats ? `, ${beats.beats.length} beats` : ''}${audio ? `, audio ${audio.src}` : ', no audio'}${text.noPeriods ? ', no periods' : ''}${sfx ? `, ${sfx.length} sfx` : ''}`);
