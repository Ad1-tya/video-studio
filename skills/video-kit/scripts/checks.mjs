#!/usr/bin/env node
// checks.mjs <video> [--expect-duration 30] [--expect-size 1920x1080] --out checks.json
// Black frames, frozen stretches, single-frame glitches, audio present and not silent, loudness, specs, contact sheet.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, writeJson, cli } from './lib/json.mjs';
import { run, probe, ffmpegInfo } from './lib/ffmpeg.mjs';

const HELP = `usage: checks.mjs <video> [--expect-duration 30] [--expect-size 1920x1080] [--lufs -14] [--allow-freeze] [--allow-black] [--out checks.json]
  writes checks.json {pass, issues:[{kind, severity, t, msg}], metrics} and contact.jpg (1 frame per second, tiled) next to it`;
const GW = 64, GH = 36;
const r2 = (v) => Math.round(v * 100) / 100;

export function findGlitches(frames, fps, { threshold = 12, ratio = 0.35 } = {}) {
  // frames: array of Uint8Array(GW*GH). A glitch frame differs a lot from both neighbours while the neighbours match each other.
  const d = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
  const out = [];
  for (let i = 1; i < frames.length - 1; i++) {
    const p = d(frames[i - 1], frames[i]), n = d(frames[i], frames[i + 1]);
    if (p > threshold && n > threshold) {
      const pn = d(frames[i - 1], frames[i + 1]);
      if (pn < ratio * Math.min(p, n)) out.push({ frame: i, t: r2(i / fps) });
    }
  }
  return out;
}

async function main(argv) {
  const a = parseArgs(argv, { bool: ['allow-freeze', 'allow-black'] });
  const video = a._[0];
  if (!video || !fs.existsSync(video)) throw new Error(`missing video file${video ? ` (${video})` : ''}`);
  if (!ffmpegInfo().full) throw new Error('this needs a full ffmpeg. Run: node skills/video-kit/scripts/tools.mjs install');
  const outFile = a.out || 'checks.json';
  const outDir = path.dirname(path.resolve(outFile));
  fs.mkdirSync(outDir, { recursive: true });
  const issues = [];
  const add = (kind, severity, msg, t) => issues.push({ kind, severity, ...(t !== undefined ? { t: r2(t) } : {}), msg });
  const info = probe(video);
  const metrics = { duration: r2(info.duration), width: info.width, height: info.height, fps: info.fps ? r2(info.fps) : null, audio: info.audio };

  // specs
  if (a['expect-duration'] !== undefined && Math.abs(info.duration - Number(a['expect-duration'])) > 0.2) add('specs', 'error', `duration ${r2(info.duration)} s, expected ${a['expect-duration']} s`);
  if (a['expect-size']) {
    const [w, h] = String(a['expect-size']).split('x').map(Number);
    if (info.width !== w || info.height !== h) add('specs', 'error', `size ${info.width}x${info.height}, expected ${a['expect-size']}`);
  }
  if (!info.video) add('specs', 'error', 'no video stream');

  // one pass: black + freeze on the video, loudness + silence on the audio
  const vf = `scale=320:-2,blackdetect=d=0.02:pix_th=0.12,freezedetect=n=-55dB:d=0.7`;
  const args = ['-i', video, '-vf', vf];
  if (info.audio) args.push('-af', 'ebur128=peak=true,silencedetect=n=-50dB:d=1');
  args.push('-f', 'null', '-');
  const { stderr } = run(args, { quiet: false, stderr: true });
  for (const m of stderr.matchAll(/black_start:([\d.]+)\s+black_end:([\d.]+)/g)) {
    const s = parseFloat(m[1]), e = parseFloat(m[2]);
    const edge = s < 0.05 || e >= info.duration - 0.05;
    if (!a['allow-black']) add('black', edge ? 'warning' : 'error', `black frames ${r2(s)}s to ${r2(e)}s${edge ? ' (at the edge of the video)' : ''}`, s);
  }
  for (const m of stderr.matchAll(/freeze_start: ([\d.]+)[\s\S]*?freeze_duration: ([\d.]+)/g)) {
    add('freeze', a['allow-freeze'] ? 'info' : 'warning', `still image for ${r2(parseFloat(m[2]))} s from ${r2(parseFloat(m[1]))} s`, parseFloat(m[1]));
  }
  // freezedetect leaves an open freeze at the very end without duration; ignore
  if (info.audio) {
    const sum = stderr.split('Summary:')[1] || '';
    const I = /I:\s+(-?[\d.]+)\s+LUFS/.exec(sum), P = /Peak:\s+(-?[\d.]+)\s+dBFS/.exec(sum);
    metrics.lufs = I ? parseFloat(I[1]) : null;
    metrics.true_peak = P ? parseFloat(P[1]) : null;
    if (metrics.lufs === null || metrics.lufs < -50) add('audio', 'error', 'audio is silent');
    else {
      const want = Number(a.lufs ?? -14);
      if (Math.abs(metrics.lufs - want) > 1.5) add('loudness', 'warning', `loudness ${metrics.lufs} LUFS, target ${want}`);
      if (metrics.true_peak !== null && metrics.true_peak > -0.9) add('loudness', 'warning', `true peak ${metrics.true_peak} dBTP, above -1`);
    }
    for (const m of stderr.matchAll(/silence_start: ([\d.]+)[\s\S]*?silence_duration: ([\d.]+)/g)) {
      const s = parseFloat(m[1]), d = parseFloat(m[2]);
      if (!(metrics.lufs !== null && metrics.lufs < -50)) add('silence', 'warning', `silent for ${r2(d)} s from ${r2(s)} s`, s);
    }
  } else add('audio', 'error', 'no audio stream');

  // single-frame glitches on 64x36 gray
  if (info.video) {
    const buf = run(['-i', video, '-an', '-vf', `scale=${GW}:${GH},format=gray`, '-f', 'rawvideo', '-'], { buffer: true });
    const fs_ = GW * GH, n = Math.floor(buf.length / fs_), frames = [];
    for (let i = 0; i < n; i++) frames.push(buf.subarray(i * fs_, (i + 1) * fs_));
    const fps = info.fps || 30;
    const g = findGlitches(frames, fps);
    metrics.frames = n;
    for (const x of g) add('glitch', 'error', `one-frame glitch at frame ${x.frame} (${x.t} s)`, x.t);
  }

  // contact sheet: 1 frame per second (at most 60 tiles)
  if (info.video) {
    const secs = Math.max(1, Math.ceil(info.duration));
    const tiles = Math.min(secs, 60), cols = tiles <= 12 ? 4 : 6, rows = Math.ceil(tiles / cols);
    const rate = tiles < secs ? `${tiles}/${info.duration.toFixed(3)}` : '1';
    const contact = path.join(outDir, 'contact.jpg');
    run(['-i', video, '-vf', `fps=${rate},scale=320:-2,tile=${cols}x${rows}:padding=4:margin=4:color=black`, '-frames:v', '1', '-q:v', '4', contact]);
    metrics.contact = contact;
  }
  const pass = !issues.some((i) => i.severity === 'error');
  writeJson(outFile, { pass, video: path.resolve(video), issues, metrics });
  const errs = issues.filter((i) => i.severity === 'error').length, warns = issues.filter((i) => i.severity === 'warning').length;
  console.log(`${pass ? 'ok' : 'FAIL'} checks: ${errs} errors, ${warns} warnings, ${r2(info.duration)}s ${info.width}x${info.height}${metrics.lufs != null ? `, ${metrics.lufs} LUFS` : ''} -> ${outFile}`);
  if (!pass) process.exitCode = 1;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) cli(main, HELP);
