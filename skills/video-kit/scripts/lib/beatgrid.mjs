// Beat analysis in pure JS: spectral-flux onsets, tempo by phase-aligned comb (70-180 BPM), bar downbeats by
// low-frequency energy, end hit. Port of the Preamb beats.py / grid.py method.
import { decodePcm } from './ffmpeg.mjs';

export const SR = 22050;
const N = 1024;
const HOP = 256;

export function fftInPlace(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

/** Onset envelope (all bands) and low-band flux, one value per hop. */
export function onsetEnvelope(x) {
  const win = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
  const frames = Math.max(0, Math.floor((x.length - N) / HOP));
  const re = new Float64Array(N), im = new Float64Array(N);
  let prev = null;
  const on = new Float64Array(Math.max(0, frames - 1));
  const low = new Float64Array(Math.max(0, frames - 1));
  for (let f = 0; f < frames; f++) {
    for (let i = 0; i < N; i++) { re[i] = x[f * HOP + i] * win[i]; im[i] = 0; }
    fftInPlace(re, im);
    const L = new Float64Array(N / 2 + 1);
    for (let k = 0; k <= N / 2; k++) L[k] = Math.log1p(50 * Math.hypot(re[k], im[k]));
    if (prev) {
      let s = 0, sl = 0;
      for (let k = 0; k <= N / 2; k++) { const d = L[k] - prev[k]; if (d > 0) { s += d; if (k < 8) sl += d; } }
      on[f - 1] = s; low[f - 1] = sl;
    }
    prev = L;
  }
  // subtract moving average (43 frames), clamp at 0
  const ma = movAvg(on, 43);
  for (let i = 0; i < on.length; i++) on[i] = Math.max(on[i] - ma[i], 0);
  return { on, low };
}
function movAvg(a, w) {
  const out = new Float64Array(a.length), h = w >> 1;
  const cs = new Float64Array(a.length + 1);
  for (let i = 0; i < a.length; i++) cs[i + 1] = cs[i] + a[i];
  for (let i = 0; i < a.length; i++) { const lo = Math.max(0, i - h), hi = Math.min(a.length, i + h + 1); out[i] = (cs[hi] - cs[lo]) / w; }
  return out;
}
const frameTime = (i) => ((i + 1) * HOP + N / 2) / SR; // diff i sits between frame i and i+1

function combScore(s, fps, bpm, phases) {
  const p = (60 / bpm) * fps;
  let best = 0, bph = 0;
  for (let q = 0; q < phases; q++) {
    const ph = (q * p) / phases;
    let sum = 0, cnt = 0;
    for (let t = ph; t < s.length - 1; t += p) {
      const i = Math.floor(t), fr = t - i;
      sum += s[i] * (1 - fr) + s[i + 1] * fr; cnt++;
    }
    const v = cnt ? sum / cnt : 0;
    if (v > best) { best = v; bph = ph / fps; }
  }
  return { score: best, phase: bph };
}

export function analyzeSamples(x, { minBpm = 70, maxBpm = 180 } = {}) {
  const duration = x.length / SR;
  const { on, low } = onsetEnvelope(x);
  const fps = SR / HOP;
  const sm = movAvg(on, 3);
  let best = { score: -1, bpm: 0, phase: 0 };
  for (let bpm = minBpm; bpm <= maxBpm; bpm += 0.1) {
    const r = combScore(sm, fps, bpm, 16);
    if (r.score > best.score) best = { ...r, bpm };
  }
  // refine
  const c = best.bpm;
  for (let bpm = c - 0.15; bpm <= c + 0.15; bpm += 0.01) {
    const r = combScore(sm, fps, bpm, 64);
    if (r.score > best.score) best = { ...r, bpm };
  }
  // octave check: a clearly supported double tempo wins when the slow one is under 90
  if (best.bpm < 90 && best.bpm * 2 <= maxBpm) {
    let d = { score: -1 };
    for (let bpm = best.bpm * 2 - 0.3; bpm <= best.bpm * 2 + 0.3; bpm += 0.05) {
      const r = combScore(sm, fps, bpm, 32);
      if (r.score > d.score) d = { ...r, bpm };
    }
    if (d.score > 0.9 * best.score) best = d;
  }
  const period = 60 / best.bpm;
  // phase is in envelope time; convert to seconds of the track
  const offset = ((best.phase + frameTime(0)) % period + period) % period;
  const beats = [];
  for (let t = offset; t < duration - 0.01; t += period) beats.push(round(t));
  // downbeat: which of 4 beat positions has the most low-frequency flux
  const acc = [0, 0, 0, 0];
  beats.forEach((t, k) => {
    const i = Math.round(((t - frameTime(0)) * fps));
    let v = 0;
    for (let j = Math.max(0, i - 2); j <= Math.min(low.length - 1, i + 2); j++) v = Math.max(v, low[j]);
    acc[k % 4] += v;
  });
  const down = acc.indexOf(Math.max(...acc));
  const bars = beats.filter((_, k) => k % 4 === down);
  // hits: strong onsets
  const mx = Math.max(...on, 1e-9);
  const hits = [];
  for (let i = 3; i < on.length - 3; i++) {
    if (on[i] > 0.55 * mx && on[i] === Math.max(...on.subarray(i - 3, i + 4))) {
      const t = frameTime(i);
      if (!hits.length || t - hits[hits.length - 1] > 0.25) hits.push(round(t));
    }
  }
  // end hit: largest onset in the last 15 %
  let end = duration, bv = -1;
  for (let i = Math.floor(on.length * 0.85); i < on.length; i++) if (on[i] > bv) { bv = on[i]; end = frameTime(i); }
  return { bpm: Math.round(best.bpm * 100) / 100, offset_s: round(offset), beats, bars, hits, end_hit_s: round(end), duration_s: round(duration), _env: { on, low, fps } };
}
const round = (v) => Math.round(v * 1000) / 1000;

export function analyzeFile(file, opts) {
  const x = decodePcm(file, { sr: SR, ch: 1 });
  const r = analyzeSamples(x, opts);
  delete r._env;
  return r;
}

/** Coarse log-band spectrum (24 bands) averaged over x[t0..t1] seconds; used to judge splice continuity. */
export function bandProfile(x, t0, t1, sr = SR) {
  const a = Math.max(0, Math.floor(t0 * sr)), b = Math.min(x.length, Math.floor(t1 * sr));
  const size = 2048, bands = 24, out = new Float64Array(bands);
  const re = new Float64Array(size), im = new Float64Array(size);
  let n = 0;
  for (let s = a; s + size <= b; s += size) {
    for (let i = 0; i < size; i++) { re[i] = x[s + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size)); im[i] = 0; }
    fftInPlace(re, im);
    for (let k = 1; k < size / 2; k++) {
      const band = Math.min(bands - 1, Math.floor(Math.log2(k) * (bands / 10)));
      out[band] += Math.hypot(re[k], im[k]);
    }
    n++;
  }
  let norm = 0;
  for (let i = 0; i < bands; i++) { out[i] = Math.log1p(out[i] / Math.max(n, 1)); norm += out[i] * out[i]; }
  norm = Math.sqrt(norm) || 1;
  return out.map((v) => v / norm);
}
export const cosine = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
