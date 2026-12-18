#!/usr/bin/env node
// music-fit.mjs <track.json> --length 30 --out public/music.wav [--beats beats.json]
// Cuts whole bars out of the middle (or repeats a stretch) so the track's own end hit lands at --end-at and its own tail rings out after it,
// joins on a bar line with a 12 ms crossfade, then stretches tempo by at most 8 % to hit the length exactly.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, readJson, writeJson, cli } from './lib/json.mjs';
import { decodePcm, writeWav, run, ffmpegInfo } from './lib/ffmpeg.mjs';
import { analyzeSamples, bandProfile, cosine, SR } from './lib/beatgrid.mjs';

const HELP = `usage: music-fit.mjs <track.json> --length 30 --out public/music.wav [--end-at s] [--beats beats.json] [--max-stretch 0.08]
  writes the fitted WAV (48 kHz stereo) and the beats map in the new timeline (beats.json next to --out's project, or --beats)`;
const OUT_SR = 48000;
const CF = 0.012;

function resolveFile(trackJson, f) {
  const d = path.dirname(path.resolve(trackJson));
  for (const c of [path.resolve(d, f), path.resolve(d, '..', f), path.resolve(f), path.resolve(d, '..', 'public', path.basename(f))]) if (fs.existsSync(c)) return c;
  throw new Error(`track file not found: ${f}`);
}

/**
 * End-anchored plan. The track's own end hit `e` must land at `endAt` in the result.
 * Removes whole bars (one cut, or two when no single cut fits; a negative m repeats a stretch) so that
 * (e - removed) / f = endAt with f inside the stretch limit. Returns {cuts:[{i,m,a,b}], f, cost} or null.
 */
export function planCut({ bars, endHit, endAt, profile, maxStretch = 0.08 }) {
  let jt = bars.length - 1;
  while (jt > 0 && bars[jt] > endHit - 0.05) jt--;
  const tailBar = Math.max(0, jt - 1); // last bar line we may jump to
  const minA = Math.min(4, tailBar);
  const lo = 1 - maxStretch, hi = 1 + maxStretch;
  const tierOf = (m) => (m % 4 === 0 ? 0 : m % 2 === 0 ? 1 : 2);
  const single = [];
  for (let i = minA; i <= tailBar; i++) {
    for (let m = -i; i + m <= tailBar; m++) {
      const removed = m === 0 ? 0 : bars[i + m] - bars[i];
      if (m === 0 && i !== minA) continue;
      const f = (endHit - removed) / endAt;
      if (f < lo || f > hi) continue;
      const sim = m === 0 ? 1 : cosine(profile(i), profile(i + m));
      single.push({ cost: tierOf(m) + Math.abs(Math.log(f)) + (1 - sim) * 0.08 + (i % 4 === 0 ? 0 : 0.01), cuts: m === 0 ? [] : [{ i, m, a: bars[i], b: bars[i + m] }], f });
    }
  }
  if (single.length) return single.sort((x, y) => x.cost - y.cost)[0];
  let best = null;
  for (let i1 = minA; i1 <= tailBar; i1++) for (let m1 = 1; i1 + m1 <= tailBar; m1++)
    for (let i2 = i1 + m1; i2 <= tailBar; i2++) for (let m2 = 1; i2 + m2 <= tailBar; m2++) {
      const removed = bars[i1 + m1] - bars[i1] + bars[i2 + m2] - bars[i2];
      const f = (endHit - removed) / endAt;
      if (f < lo || f > hi) continue;
      const cost = tierOf(m1) + tierOf(m2) + Math.abs(Math.log(f)) + (2 - cosine(profile(i1), profile(i1 + m1)) - cosine(profile(i2), profile(i2 + m2))) * 0.08;
      if (!best || cost < best.cost) best = { cost, f, cuts: [{ i: i1, m: m1, a: bars[i1], b: bars[i1 + m1] }, { i: i2, m: m2, a: bars[i2], b: bars[i2 + m2] }] };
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
  if (!trackJson || !a.length) throw new Error('usage: music-fit.mjs <track.json> --length 30 --out public/music.wav [--end-at s]');
  if (!ffmpegInfo().full) throw new Error('this needs a full ffmpeg. Run: node skills/video-kit/scripts/tools.mjs install');
  const track = readJson(trackJson);
  if (!track.file) throw new Error('track.json has no file: run music-fetch first');
  const file = resolveFile(trackJson, track.file);
  const length = Number(a.length);
  const out = a.out || 'public/music.wav';
  const maxStretch = Number(a['max-stretch'] || 0.08);

  const mono = decodePcm(file, { sr: SR, ch: 1 });
  let g = a.beats && fs.existsSync(a.beats) ? readJson(a.beats) : null;
  if (!g || g.fitted || !g.bars?.length || g.duration_s === undefined) g = analyzeSamples(mono); // a fitted map belongs to an earlier output, so analyse the source again
  const duration = g.duration_s ?? mono.length / SR;
  const bar = 240 / g.bpm;
  const pcm = decodePcm(file, { sr: OUT_SR, ch: 2 });
  const frames = pcm.length / 2;
  // the track's own end hit, snapped onto the real transient
  const rawEnd = track.end_hit_s ?? g.end_hit_s;
  const snapped = snapToOnset(pcm, rawEnd);
  const endHit = snapped === rawEnd ? rawEnd : snapped + 0.003;
  const tailNat = duration - endHit;
  const endAt = a['end-at'] !== undefined ? Number(a['end-at']) : length - Math.min(tailNat, 4);
  const tailKeep = length - endAt;
  if (!(endAt > 0 && tailKeep >= 0)) throw new Error(`--end-at ${endAt} does not fit a ${length} s video`);
  const prof = new Map();
  const profile = (i) => {
    if (!prof.has(i)) prof.set(i, bandProfile(mono, g.bars[i] - bar, g.bars[i]));
    return prof.get(i);
  };
  const plan = planCut({ bars: g.bars, endHit, endAt, profile, maxStretch });
  if (!plan) {
    const near = [-1, 1].map((d) => `${(endHit / (1 + d * maxStretch)).toFixed(1)}`).join(' to ');
    throw new Error(`no bar-aligned cut puts the end hit at ${endAt.toFixed(2)} s within ${maxStretch * 100}% tempo (the hit sits at ${endHit.toFixed(1)} s in the track; without cutting it would land between ${near} s). Try --end-at in that range`);
  }
  // snap the joins onto real transients, then recompute the stretch from the exact positions
  const cuts = plan.cuts.map((c) => ({ ...c, a: snapToOnset(pcm, c.a), b: snapToOnset(pcm, c.b) }));
  const removed = cuts.reduce((s, c) => s + (c.b - c.a), 0);
  const f = (endHit - removed) / endAt;
  if (Math.abs(f - 1) > maxStretch + 0.005) throw new Error(`snapped cut moved the tempo change to ${((f - 1) * 100).toFixed(1)}%, over the limit`);
  const srcEnd = Math.min(frames, Math.round((endHit + tailKeep * f + 0.05) * OUT_SR));
  const trimmed = endHit + tailKeep * f < duration - 0.05;
  const parts = [];
  let from = 0;
  for (const c of cuts) { parts.push({ x: pcm, from, to: Math.min(Math.round(c.a * OUT_SR), frames) }); from = Math.round(c.b * OUT_SR); }
  parts.push({ x: pcm, from, to: srcEnd });
  const joined = equalPowerJoin(parts);

  const tmp = path.resolve(out) + '.pre.wav';
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  writeWav(tmp, joined, { sr: OUT_SR, ch: 2 });
  const wantFrames = Math.round(length * OUT_SR);
  // does the cut-off tail still ring? then a short fade (0.3 s at most) on the very last samples, never a longer fade
  let ring = 0;
  for (let i = Math.max(0, srcEnd - 960); i < srcEnd; i++) ring = Math.max(ring, Math.abs(pcm[2 * i]));
  const fade = trimmed && ring > 0.003;
  const filt = [Math.abs(f - 1) < 0.0005 ? null : `atempo=${f.toFixed(6)}`, `apad=whole_len=${wantFrames}`, `atrim=end_sample=${wantFrames}`, fade ? `afade=t=out:st=${(length - 0.3).toFixed(3)}:d=0.3` : null].filter(Boolean).join(',');
  run(['-i', tmp, '-af', filt, '-ar', String(OUT_SR), '-ac', '2', '-c:a', 'pcm_s24le', out]);
  fs.rmSync(tmp, { force: true });

  // beats map in the new timeline: times before the first cut stay, later ones shift by the bars removed so far
  const map = (t) => {
    let off = 0;
    for (const c of cuts) {
      if (t < c.a - 1e-6) return t - off;
      if (t < c.b - 1e-6) { if (c.b > c.a) return null; return t - off; }
      off += c.b - c.a;
    }
    return t - off;
  };
  const conv = (arr) => arr.map(map).filter((t) => t !== null).map((t) => Math.round((t / f) * 1000) / 1000).filter((t) => t >= 0 && t <= length);
  const newBpm = Math.round(g.bpm * f * 100) / 100;
  const per = 60 / newBpm;
  const keptBeat0 = conv(g.beats)[0] ?? 0;
  const beats = [], bars = [];
  for (let t = keptBeat0 % per; t < length - 0.01; t += per) beats.push(Math.round(t * 1000) / 1000);
  const firstBarT = conv(g.bars)[0] ?? beats[0];
  const bi = beats.findIndex((t) => Math.abs(t - firstBarT) < per / 2);
  beats.forEach((t, k) => { if (((k - (bi < 0 ? 0 : bi)) % 4 + 4) % 4 === 0) bars.push(t); });
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const result = {
    bpm: newBpm, offset_s: beats[0] ?? 0, beats, bars,
    hits: conv(g.hits || []).filter((t) => t < endAt - 0.1),
    end_hit_s: r3(endAt),
    src_end_hit_s: r3(endHit),
    duration_s: length,
    fitted: true,
    join_s: cuts.length ? r3(cuts[0].a / f) : null,
    joins_s: cuts.map((c, k) => r3((c.a - cuts.slice(0, k).reduce((s, d) => s + d.b - d.a, 0)) / f)),
    stretch: r3(f),
    removed_bars: cuts.map((c) => c.m),
    tail_s: r3(tailKeep),
    tail_trimmed: trimmed,
    fade_s: fade ? 0.3 : 0,
  };
  const beatsOut = a.beats || path.join(path.dirname(path.resolve(out)), '..', 'beats.json');
  writeJson(beatsOut, result);
  console.log(`ok music-fit: ${length}s, ${cuts.length ? `cut ${cuts.map((c) => c.m).join('+')} bars` : 'no cut'}, tempo ${((f - 1) * 100).toFixed(1)}%, end hit at ${result.end_hit_s}s, tail ${result.tail_s}s${fade ? ' (0.3 s safety fade)' : ''} -> ${out}`);
}, HELP);
