#!/usr/bin/env node
// Scene-builder helper: shots.json + brand.json (+ beats.json) -> video.json for the Remotion engine.
//   node shots-to-video.mjs <project> --length 30 [--audio mix.wav] [--grid offset_s,period_s]
// shots.json conventions: each shot has start_s; `in.ms` is the transition length; inside `props`, the time keys below are
// seconds from the start of the shot and become frames. Beats come from beats.json (seconds) or --grid.
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
const dir = path.resolve(argv[0] ?? '.');
const fail = (m) => { console.log(`error: ${m}`); process.exit(1); };
const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
if (!fs.existsSync(path.join(dir, 'shots.json'))) fail(`no shots.json in ${dir}`);
const shots = read('shots.json');
const brand = read('brand.json');
const fps = shots.fps ?? 30;
const F = (s) => Math.round(s * fps * 100) / 100;
export const TIME_KEYS = ['at', 'textAt', 'wordTimes', 'times', 'flipAt', 'openAt', 'text2At', 'closeAt', 'closeDur', 'urlAt', 'exitAt', 'deviceAt', 'sheetDur', 'start', 'until', 'dur'];
const TIME = new Set(TIME_KEYS);
const conv = (o, k) => (Array.isArray(o) ? (TIME.has(k) ? o.map(F) : o.map((x) => conv(x))) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([kk, v]) => [kk, conv(v, kk)])) : TIME.has(k) && typeof o === 'number' ? F(o) : o);
const SIZES = { '16x9': [1920, 1080], '9x16': [1080, 1920], '4x5': [1080, 1350], '1x1': [1080, 1080] };
const [W, H] = SIZES[shots.ratio ?? '16x9'] ?? SIZES['16x9'];
const lengthS = Number(opt('length') ?? shots.length_s ?? 30);
const total = Math.round(lengthS * fps);
const list = [...shots.shots].sort((a, b) => a.start_s - b.start_s);
const scenes = list.map((s, i) => {
  const from = Math.round(s.start_s * fps);
  const next = list[i + 1];
  const to = next ? Math.round(next.start_s * fps) : total;
  const props = { ...conv(s.props ?? {}), ...(s.text ? { text: s.text } : {}), ...(s.type?.reveal ? { reveal: s.type.reveal } : {}), ...(s.media ? { media: s.media } : {}) };
  const sc = { id: s.id, scene: s.scene, from, dur: to - from, props };
  if (s.in) sc.in = { type: s.in.type, dur: Math.round(((s.in.ms ?? 0) / 1000) * fps), props: s.in.props ?? {} };
  if (s.camera?.push) sc.camera = { push: s.camera.push };
  return sc;
});
let beats;
if (fs.existsSync(path.join(dir, 'beats.json'))) {
  const b = read('beats.json');
  beats = { beats: (b.beats ?? []).map(F), bars: (b.bars ?? []).map(F), hits: (b.hits ?? []).map(F) };
} else if (opt('grid')) {
  const [off, per] = opt('grid').split(',').map(Number);
  const b = [];
  for (let t = off; t < lengthS; t += per) b.push(F(t));
  beats = { beats: b, bars: b.filter((_, i) => i % 4 === 0), hits: [] };
}
const audio = opt('audio') ?? (fs.existsSync(path.join(dir, 'public', 'mix.wav')) ? 'mix.wav' : null);
const video = { fps, width: W, height: H, duration: total, brand, template: shots.template ?? 'launch', scenes, ...(beats ? { beats } : {}), audio: audio && audio !== '-' ? { src: audio } : null, quality: 'preview' };
fs.writeFileSync(path.join(dir, 'video.json'), JSON.stringify(video, null, 1));
console.log(`ok video.json: ${scenes.length} scenes, ${total} frames${beats ? `, ${beats.beats.length} beats` : ''}${video.audio ? `, audio ${video.audio.src}` : ', no audio'}`);
