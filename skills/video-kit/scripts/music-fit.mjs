#!/usr/bin/env node
// music-fit.mjs <track.json> --length 30 --out public/music.wav [--beats beats.json]
// Cuts whole bars out of the middle (or repeats a stretch) so the track's own ending lands at the end,
// joins on a bar line with a 12 ms crossfade, then stretches tempo by at most 8 % to hit the length exactly.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, readJson, writeJson, cli } from './lib/json.mjs';
import { decodePcm, writeWav, run, ffmpegInfo } from './lib/ffmpeg.mjs';
import { analyzeSamples, bandProfile, cosine, SR } from './lib/beatgrid.mjs';

const HELP = `usage: music-fit.mjs <track.json> --length 30 --out public/music.wav [--beats beats.json] [--max-stretch 0.08]
  writes the fitted WAV (48 kHz stereo) and the beats map in the new timeline (beats.json next to --out's project, or --beats)`;
const OUT_SR = 48000;
const CF = 0.012;

function resolveFile(trackJson, f) {
  const d = path.dirname(path.resolve(trackJson));
  for (const c of [path.resolve(d, f), path.resolve(d, '..', f), path.resolve(f), path.resolve(d, '..', 'public', path.basename(f))]) if (fs.existsSync(c)) return c;
  throw new Error(`track file not found: ${f}`);
}

export function planCut({ bars, duration, endHit, length, bar, profile, maxStretch = 0.08 }) {
  // tail: keep from the bar line before the one holding the end hit
  let jt = bars.length - 1;
  while (jt > 0 && bars[jt] > endHit - 0.05) jt--;
  const tailBar = Math.max(0, jt - 1);
  const minA = Math.min(4, tailBar);
  let best = null;
  const lo = 1 - maxStretch, hi = 1 + maxStretch;
  for (let i = minA; i <= tailBar; i++) {
    for (let m = -(i); i + m <= tailBar; m++) {
      if (m === 0 && i !== minA) continue;
      const a = bars[i], b = bars[i + m];
      const K = a + (duration - b);
      const f = K / length;
      if (f < lo || f > hi) continue;
      const tier = m % 4 === 0 ? 0 : m % 2 === 0 ? 1 : 2;
      const sim = m === 0 ? 1 : cosine(profile(i), profile(i + m));
      const phraseI = (i - 0) % 4 === 0 ? 0 : 0.01;
      const cost = tier * 1 + Math.abs(Math.log(f)) + (1 - sim) * 0.08 + phraseI;
      if (!best || cost < best.cost) best = { cost, i, m, a, b, K, f };
    }
  }
  return best;
}

/** Move a bar-line estimate onto the real downbeat transient (search +-40 ms) and sit 3 ms ahead of it. */
export function snapToOnset(pcm, t) {
  const sr = OUT_SR, w = Math.round(sr / 1000); // 1 ms blocks
  const lo = Math.max(2, Math.floor((t - 0.04) * 1000)), hi = Math.floor((t + 0.04) * 1000);
  const env = (k) => {
    let s = 0;
    for (let i = k * w; i < (k + 1) * w; i++) s += Math.abs(pcm[2 * i]) + Math.abs(pcm[2 * i + 1]);
    return s / (2 * w);
  };
  let best = -1, bk = -1, base = 0;
  for (let k = lo - 6; k < lo; k++) base += env(k) / 6;
  for (let k = lo; k <= hi; k++) {
    const rise = env(k) - env(k - 2);
    if (rise > best) { best = rise; bk = k; }
  }
  if (best < Math.max(0.02, base * 2)) return t; // no clear transient: keep the grid position
  return (bk - 3) / 1000;
}

function equalPowerJoin(parts) {
  // parts: [{x: Float32 interleaved stereo, from, to}] sample frames; consecutive parts joined with a crossfade
  // that ends exactly on each part's `from` boundary (fade runs over the CF samples before it).
  const ch = 2, cf = Math.round(CF * OUT_SR);
  let total = 0;
  for (const p of parts) total += p.to - p.from;
  const out = new Float32Array(total * ch);
  let w = 0;
  parts.forEach((p, k) => {
    const src = p.x;
    let from = p.from;
    if (k > 0) {
      // overwrite the last cf frames written (they are the previous part's tail) with a blend
      const base = w - cf;
      for (let j = 0; j < cf; j++) {
        const t = (j + 1) / cf;
        const gIn = Math.sin((t * Math.PI) / 2), gOut = Math.cos((t * Math.PI) / 2);
        for (let c = 0; c < ch; c++) {
          const idx = (base + j) * ch + c;
          out[idx] = out[idx] * gOut + src[(from - cf + j) * ch + c] * gIn;
        }
      }
    }
    out.set(src.subarray(from * ch, p.to * ch), w * ch);
    w += p.to - from;
  });
  return out;
}

cli(async (argv) => {
  const a = parseArgs(argv);
  const trackJson = a._[0];
  if (!trackJson || !a.length) throw new Error('usage: music-fit.mjs <track.json> --length 30 --out public/music.wav');
  if (!ffmpegInfo().full) throw new Error('this needs a full ffmpeg. Run: node skills/video-kit/scripts/tools.mjs install');
  const track = readJson(trackJson);
  const file = resolveFile(trackJson, track.file);
  const length = Number(a.length);
  const out = a.out || 'public/music.wav';
  const maxStretch = Number(a['max-stretch'] || 0.08);

  const mono = decodePcm(file, { sr: SR, ch: 1 });
  let g = a.beats && fs.existsSync(a.beats) ? readJson(a.beats) : null;
  if (!g || g.fitted || !g.bars?.length || g.duration_s === undefined) g = analyzeSamples(mono); // a fitted map belongs to an earlier output, so analyse the source again
  const duration = g.duration_s ?? mono.length / SR;
  const bar = 240 / g.bpm;
  const endHit = track.end_hit_s ?? g.end_hit_s;
  const prof = new Map();
  const profile = (i) => {
    if (!prof.has(i)) prof.set(i, bandProfile(mono, g.bars[i] - bar, g.bars[i]));
    return prof.get(i);
  };
  let plan = planCut({ bars: g.bars, duration, endHit, length, bar, profile, maxStretch });
  if (!plan) {
    // fall back to a pure stretch if within 8 %, else report
    const f = duration / length;
    if (Math.abs(f - 1) > maxStretch) throw new Error(`cannot fit ${duration.toFixed(1)} s track to ${length} s within ${maxStretch * 100}% stretch (no bar-aligned cut found)`);
    plan = { m: 0, a: duration, b: duration, K: duration, f, i: 0 };
  }

  const pcm = decodePcm(file, { sr: OUT_SR, ch: 2 });
  const frames = pcm.length / 2;
  if (plan.m !== 0) {
    plan.a = snapToOnset(pcm, plan.a);
    plan.b = snapToOnset(pcm, plan.b);
    plan.K = plan.a + (duration - plan.b);
    plan.f = plan.K / length;
    if (Math.abs(plan.f - 1) > maxStretch + 0.005) throw new Error('snapped cut moved the stretch outside the limit');
  }
  if (process.env.VK_DEBUG) console.error("plan", plan.a, plan.b, plan.m, plan.f);
  const fa = Math.round(plan.a * OUT_SR), fb = Math.round(plan.b * OUT_SR);
  let parts;
  if (plan.m === 0) parts = [{ x: pcm, from: 0, to: frames }];
  else parts = [{ x: pcm, from: 0, to: Math.min(fa, frames) }, { x: pcm, from: fb, to: frames }];
  const joined = equalPowerJoin(parts);

  const tmp = path.resolve(out) + '.pre.wav';
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  writeWav(tmp, joined, { sr: OUT_SR, ch: 2 });
  const wantFrames = Math.round(length * OUT_SR);
  // atempo f speeds up by f; apad/atrim make the length exact
  run(['-i', tmp, '-af', `${Math.abs(plan.f - 1) < 0.0005 ? '' : `atempo=${plan.f.toFixed(6)},`}apad=whole_len=${wantFrames},atrim=end_sample=${wantFrames}`, '-ar', String(OUT_SR), '-ac', '2', '-c:a', 'pcm_s24le', out]);
  fs.rmSync(tmp, { force: true });

  // beats map in the new timeline
  const f = plan.f, cut = plan.b - plan.a;
  const map = (t) => (t < plan.a - 1e-6 || plan.m === 0 ? t : t >= plan.b - 1e-6 ? t - cut : null);
  const conv = (arr) => arr.map(map).filter((t) => t !== null).map((t) => Math.round((t / f) * 1000) / 1000).filter((t) => t >= 0 && t <= length);
  // after a repeat (m<0) t in [b,a) appears twice: rebuild beats from the grid instead
  const newBpm = Math.round(g.bpm * f * 100) / 100;
  const per = 60 / newBpm;
  const keptBeat0 = conv(g.beats)[0] ?? 0;
  const beats = [], bars = [];
  const barIdxOffset = Math.max(0, g.beats.findIndex((t) => Math.abs(t - g.bars[0]) < 0.02)) % 4;
  for (let t = keptBeat0 % per, k = 0; t < length - 0.01; t += per, k++) beats.push(Math.round(t * 1000) / 1000);
  const firstBarT = conv(g.bars)[0] ?? beats[0];
  const bi = beats.findIndex((t) => Math.abs(t - firstBarT) < per / 2);
  beats.forEach((t, k) => { if (((k - (bi < 0 ? 0 : bi)) % 4 + 4) % 4 === 0) bars.push(t); });
  const result = {
    bpm: newBpm,
    offset_s: beats[0] ?? 0,
    beats, bars,
    hits: conv(g.hits || []),
    end_hit_s: Math.round(((endHit - (plan.m === 0 ? 0 : cut)) / f) * 1000) / 1000,
    duration_s: length,
    fitted: true,
    join_s: plan.m === 0 ? null : Math.round((plan.a / f) * 1000) / 1000,
    stretch: Math.round(f * 10000) / 10000,
    removed_bars: plan.m,
  };
  const beatsOut = a.beats || path.join(path.dirname(path.resolve(out)), '..', 'beats.json');
  writeJson(beatsOut, result);
  console.log(`ok music-fit: ${length}s, bars ${plan.m > 0 ? 'cut' : plan.m < 0 ? 'repeated' : 'none'} ${Math.abs(plan.m)}, stretch ${((f - 1) * 100).toFixed(1)}%, end hit ${result.end_hit_s}s -> ${out}`);
}, HELP);
