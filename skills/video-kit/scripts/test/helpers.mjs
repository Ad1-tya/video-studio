import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { run, writeWav } from '../lib/ffmpeg.mjs';

export function tmpDir(name) {
  return fs.mkdtempSync(path.join(os.tmpdir(), `vk-${name}-`));
}
export function rm(d) {
  fs.rmSync(d, { recursive: true, force: true });
}
/** Click track WAV: a short decaying noise burst + low thump every beat, accent on beat 1 of each bar. */
export function clickTrack(file, bpm, secs, { sr = 44100, ch = 2, endHit = false, bed = false } = {}) {
  const n = Math.floor(secs * sr);
  const x = new Float32Array(n * ch);
  const per = (60 / bpm) * sr;
  let seed = 1;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1;
  for (let k = 0; k * per < n - 100; k++) {
    const s0 = Math.round(k * per);
    const acc = k % 4 === 0;
    for (let i = 0; i < 2400 && s0 + i < n; i++) {
      const t = i / sr;
      const v = (rnd() * 0.5 * Math.exp(-t * 120) + Math.sin(2 * Math.PI * (acc ? 70 : 140) * t) * Math.exp(-t * 40) * (acc ? 0.9 : 0.4)) * 0.7;
      for (let c = 0; c < ch; c++) x[(s0 + i) * ch + c] += v;
    }
  }
  if (bed) for (let i = 0; i < n; i++) { const v = 0.12 * (Math.sin(2 * Math.PI * 220 * i / sr) + Math.sin(2 * Math.PI * 277 * i / sr) + Math.sin(2 * Math.PI * 330 * i / sr)); for (let c = 0; c < ch; c++) x[i * ch + c] += v; }
  if (endHit) { // one loud crash a second from the end
    const s0 = Math.round((secs - 1.2) * sr);
    for (let i = 0; i < sr * 0.9; i++) { const v = (rnd() * 0.9 + Math.sin(2 * Math.PI * 55 * i / sr)) * Math.exp(-i / sr * 6) * 0.9; for (let c = 0; c < ch; c++) x[(s0 + i) * ch + c] += v; }
  }
  writeWav(file, x, { sr, ch });
}
export { run };
