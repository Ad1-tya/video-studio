// Synthesised UI sounds so a video never needs sound files. Each returns {data: Float32Array mono, lead: seconds before the cue where sample 0 sits}.
export const SR = 48000;
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1; }
function box(z, n) { const o = new Float32Array(z.length); let acc = 0; for (let i = 0; i < z.length; i++) { acc += z[i]; if (i >= n) acc -= z[i - n]; o[i] = acc / n; } return o; }
function norm(y) { let m = 1e-9; for (const v of y) m = Math.max(m, Math.abs(v)); for (let i = 0; i < y.length; i++) y[i] /= m; return y; }

export const KINDS = {
  tap(seed = 1) {
    const r = rng(seed), n = Math.round(0.12 * SR), z = box(Float32Array.from({ length: n }, r), 9), y = new Float32Array(n), f = 120 + 60 * ((seed % 7) / 7);
    for (let i = 0; i < n; i++) { const t = i / SR; y[i] = (z[i] * Math.exp(-t * 70) * 1.1 + Math.sin(2 * Math.PI * f * t * (1 - 0.8 * t)) * Math.exp(-t * 45) * 0.6) * Math.min(1, t / 0.001); }
    return { data: norm(y), lead: 0 };
  },
  tick(seed = 1) {
    const n = Math.round(0.05 * SR), y = new Float32Array(n);
    for (let i = 0; i < n; i++) { const t = i / SR; y[i] = Math.sin(2 * Math.PI * 2600 * t) * Math.exp(-t * 140) * Math.min(1, t / 0.0004); }
    return { data: norm(y), lead: 0 };
  },
  pop(seed = 1) {
    const n = Math.round(0.14 * SR), y = new Float32Array(n);
    for (let i = 0; i < n; i++) { const t = i / SR; const f = 260 + 520 * (1 - Math.exp(-t * 55)); y[i] = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 32) * Math.min(1, t / 0.0006); }
    return { data: norm(y), lead: 0 };
  },
  whoosh(seed = 1) {
    const r = rng(seed + 11), dur = 0.7, n = Math.round(dur * SR), y = new Float32Array(n), peak = 0.4;
    let lp = 0, lp2 = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR, env = t < peak ? Math.pow(t / peak, 2.2) : Math.exp(-(t - peak) * 9);
      const a = 0.02 + 0.55 * Math.min(1, Math.pow(t / peak, 1.5)) * (t < peak ? 1 : Math.exp(-(t - peak) * 5));
      lp += a * (r() - lp); lp2 += a * (lp - lp2);
      y[i] = (lp - lp2) * env * 6;
    }
    return { data: norm(y), lead: peak };
  },
  hit(seed = 1) {
    const r = rng(seed + 5), n = Math.round(0.9 * SR), y = new Float32Array(n);
    let lp = 0;
    for (let i = 0; i < n; i++) { const t = i / SR; lp += 0.25 * (r() - lp); y[i] = (Math.sin(2 * Math.PI * 52 * t * (1 - 0.35 * Math.min(t, 0.3))) * Math.exp(-t * 7) * 1.0 + lp * Math.exp(-t * 11) * 0.6) * Math.min(1, t / 0.0008); }
    return { data: norm(y), lead: 0 };
  },
};
const DEFAULT_DB = { tap: -13, tick: -20, pop: -16, whoosh: -20, hit: -9 };
export function defaultDb(kind) { return DEFAULT_DB[kind] ?? -14; }
