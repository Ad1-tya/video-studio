#!/usr/bin/env node
// Word timings for captions and cuts, with whisper.cpp (whisper-cli). Writes words.json: [{ w, start, end }] in seconds.
// The audio is split at pauses and each part is transcribed on its own, because whole-file timings drift around
// pauses and take joins (learnt on AsterConsult Ep1). --no-split turns that off.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { cli, parseArgs, writeJson } from './lib/json.mjs';
import { studioHome } from './lib/paths.mjs';
import { ffmpegWith } from './native/ff.mjs';

const HELP = `usage: node transcribe.mjs <audio or video> --out words.json [--lang en] [--model file.bin] [--cuts 6.07,10.99] [--script script.json] [--no-split]
  --cuts: where takes were joined (seconds); parts are split there too
  --script: write the script's own words (its spelling, all of them) with the heard timings; words whisper missed
            are placed between their neighbours and marked heard:false. Each word also gets its beat id as line.
Model: --model, else $WHISPER_MODEL (or $WHISPER_MODEL_MULTI for other languages), else ~/.video-studio/models/*.bin
Prints: ok transcribe: <file> <n> words, <s>s, model <name>`;

function whisperBin() {
  for (const c of [process.env.WHISPER_CLI, 'whisper-cli', 'whisper-cpp']) {
    if (!c) continue;
    const r = spawnSync(c, ['--help'], { encoding: 'utf8' });
    if (!r.error) return c;
  }
  throw new Error('whisper.cpp not found. Install it with: brew install whisper-cpp (then node scripts/tools.mjs install --need captions)');
}

function pickModel(lang, given) {
  if (given) {
    if (!fs.existsSync(given)) throw new Error(`no such model: ${given}`);
    return given;
  }
  const env = lang === 'en' ? [process.env.WHISPER_MODEL, process.env.WHISPER_MODEL_MULTI] : [process.env.WHISPER_MODEL_MULTI, process.env.WHISPER_MODEL];
  for (const m of env) if (m && fs.existsSync(m) && (lang === 'en' || !/\.en[.-]/.test(path.basename(m)))) return m;
  const dir = path.join(studioHome(), 'models');
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => /^ggml-.*\.bin$/.test(f)); } catch {}
  if (lang !== 'en') files = files.filter((f) => !/\.en[.-]/.test(f));
  // prefer the bigger, more accurate models
  const rank = (f) => ['large', 'medium', 'small', 'base', 'tiny'].findIndex((k) => f.includes(k));
  files.sort((x, y) => (rank(x) < 0 ? 9 : rank(x)) - (rank(y) < 0 ? 9 : rank(y)));
  if (files.length) return path.join(dir, files[0]);
  throw new Error(`no whisper model. Download one into ${dir}, e.g. curl -L -o ${path.join(dir, 'ggml-base.en.bin')} https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin`);
}

/** Part boundaries: always at known take joins, then any part over 8 s is split at its longest pause
 *  (both sides at least 2.5 s). Short parts lose context and long ones drift, so this keeps them about 3-8 s. */
function parts(ff, wav, total, joins = []) {
  const r = spawnSync(ff, ['-hide_banner', '-nostats', '-i', wav, '-af', 'silencedetect=noise=-35dB:d=0.15', '-f', 'null', '-'], { encoding: 'utf8' });
  const st = [...r.stderr.matchAll(/silence_start: ([\d.]+)/g)].map((m) => Number(m[1]));
  const en = [...r.stderr.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  const pauses = st.map((s, i) => (en[i] !== undefined ? { mid: (s + en[i]) / 2, len: en[i] - s } : null)).filter(Boolean);
  let out = [];
  let prev = 0;
  for (const j of [...joins].sort((x, y) => x - y)) {
    if (j - prev >= 1 && total - j >= 1) { out.push([prev, j]); prev = j; }
  }
  out.push([prev, total]);
  const split = ([a, b]) => {
    if (b - a <= 8) return [[a, b]];
    const ok = pauses.filter((p) => p.mid - a >= 2.5 && b - p.mid >= 2.5).sort((x, y) => y.len - x.len);
    if (ok.length) return [...split([a, ok[0].mid]), ...split([ok[0].mid, b])];
    if (b - a <= 28) return [[a, b]];
    const m = (a + b) / 2;
    return [...split([a, m]), ...split([m, b])];
  };
  out = out.flatMap(split);
  out.silenceEnds = en;
  return out;
}

const norm = (w) => w.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}']/gu, '');
function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
const same = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && lev(a, b) / Math.max(a.length, b.length) <= 0.25);

/** Align script words to heard words (LCS, also joining two heard words: "Aster Consult" = "AsterConsult"). */
export function alignScript(script, heard) {
  const S = [];
  for (const b of script.beats || []) for (const w of String(b.voice || '').split(/\s+/).filter(Boolean)) S.push({ w, n: norm(w), line: b.id, from: Number.isFinite(b.start) ? b.start : null });
  const H = heard.map((h) => ({ ...h, n: norm(h.w) }));
  const n = S.length, m = H.length;
  const L = Array.from({ length: n + 1 }, () => new Int32Array(m + 2));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
    let best = Math.max(L[i + 1][j], L[i][j + 1]);
    if (same(S[i].n, H[j].n)) best = Math.max(best, 1 + L[i + 1][j + 1]);
    if (j + 1 < m && same(S[i].n, H[j].n + H[j + 1].n)) best = Math.max(best, 1 + L[i + 1][j + 2]);
    L[i][j] = best;
  }
  const out = S.map((s) => ({ w: s.w, start: null, end: null, heard: false, line: s.line }));
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (same(S[i].n, H[j].n) && L[i][j] === 1 + L[i + 1][j + 1]) { Object.assign(out[i], { start: H[j].start, end: H[j].end, heard: true }); i++; j++; }
    else if (j + 1 < m && same(S[i].n, H[j].n + H[j + 1].n) && L[i][j] === 1 + L[i + 1][j + 2]) { Object.assign(out[i], { start: H[j].start, end: H[j + 1].end, heard: true }); i++; j += 2; }
    else if (L[i + 1][j] >= L[i][j + 1]) i++;
    else j++;
  }
  // place missed words evenly between their heard neighbours
  for (let k = 0; k < n; k++) {
    if (out[k].heard) continue;
    let a = k - 1; while (a >= 0 && !out[a].heard) a--;
    let b = k + 1; while (b < n && !out[b].heard) b++;
    let t0 = a >= 0 ? out[a].end : 0;
    const lineStart = S[k].from !== null && (a < 0 || S[a].line !== S[k].line) && S[k].from > t0;
    if (lineStart) t0 = S[k].from; // first word of a beat starts no earlier than the beat
    const t1 = b < n ? Math.max(out[b].start, t0 + 0.05 * (b - a)) : t0 + 0.3 * (b - a);
    if (!lineStart && t1 - t0 < 0.2 * (b - a - 1) && a >= 0) {
      // no room: take it from the end of the heard word before
      t0 = Math.max(out[a].start + 0.1, t1 - 0.2 * (b - a - 1));
      out[a].end = +t0.toFixed(3);
    }
    const step = (t1 - t0) / (b - a);
    out[k].start = +(t0 + step * (k - a - 1) + step * 0.1).toFixed(3);
    out[k].end = +(out[k].start + Math.max(0.05, step * 0.8)).toFixed(3);
  }
  return out;
}

const PAD = 0.12;

async function main(argv) {
  const a = parseArgs(argv, { bool: ['no-split'] });
  const input = a._[0];
  if (!input || !a.out) throw new Error('usage: node transcribe.mjs <audio> --out words.json');
  if (!fs.existsSync(input)) throw new Error(`no such file: ${input}`);
  const lang = a.lang || 'en';
  const bin = whisperBin();
  const model = pickModel(lang, a.model);
  const ff = ffmpegWith({ filters: ['silencedetect'] });

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vs-transcribe-'));
  try {
    const wav = path.join(tmp, 'all.wav');
    let r = spawnSync(ff, ['-hide_banner', '-loglevel', 'error', '-y', '-i', input, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`cannot read audio: ${String(r.stderr).trim().split('\n').pop()}`);
    const total = (fs.statSync(wav).size - 44) / 32000;
    const joins = a.cuts ? String(a.cuts).split(',').map(Number).filter((x) => x > 0) : [];
    const ranges = parts(ff, wav, total, joins);
    if (a['no-split']) ranges.splice(0, ranges.length, [0, total]);
    const silenceEnds = ranges.silenceEnds || [];

    const words = [];
    ranges.forEach(([s, e], i) => {
      const part = path.join(tmp, `p${i}`);
      // pad each part so a word starting right at the cut is heard whole; keep words that reach into it
      const ps = Math.max(0, s - PAD), pe = Math.min(total, e + PAD);
      spawnSync(ff, ['-hide_banner', '-loglevel', 'error', '-y', '-ss', ps.toFixed(3), '-t', (pe - ps).toFixed(3), '-i', wav, '-c:a', 'pcm_s16le', part + '.wav']);
      r = spawnSync(bin, ['-m', model, '-f', part + '.wav', '-l', lang, '-ml', '1', '-sow', '-oj', '-of', part, '-np'], { encoding: 'utf8', maxBuffer: 1 << 26 });
      if (r.status !== 0 || !fs.existsSync(part + '.json')) throw new Error(`whisper-cli failed: ${String(r.stderr).trim().split('\n').pop()}`);
      const j = JSON.parse(fs.readFileSync(part + '.json', 'utf8'));
      let first = true;
      for (const seg of j.transcription || []) {
        const w = String(seg.text || '').trim();
        if (!w || /^\[.*\]$|^\(.*\)$/.test(w) || !/[\p{L}\p{N}]/u.test(w)) continue;
        let t0 = ps + seg.offsets.from / 1000;
        const t1 = ps + seg.offsets.to / 1000;
        if (t1 <= s + 0.05 || t0 >= e - 0.05) continue; // belongs to the neighbouring part
        if (first && t0 - ps < 0.02) {
          // whisper pins a part's first word to the part's start: move it to where the speech starts
          const se = silenceEnds.find((x) => x >= s - PAD && x <= s + 0.4);
          t0 = Math.min(se !== undefined ? se : s, t1 - 0.05);
        }
        first = false;
        words.push({ w, start: +t0.toFixed(3), end: +Math.max(t1, t0 + 0.05).toFixed(3) });
      }
    });
    // keep times in order across part joins
    for (let i = 1; i < words.length; i++) {
      const p = words[i - 1], w = words[i];
      if (w.start <= p.start) w.start = +Math.min(p.end, w.end - 0.03).toFixed(3); // two words on one start: the second waits
      if (w.start < p.end) p.end = +Math.max(p.start + 0.05, w.start).toFixed(3);
    }
    let result = words, note = '';
    if (a.script) {
      result = alignScript(JSON.parse(fs.readFileSync(a.script, 'utf8')), words);
      note = `, script-aligned (${result.filter((x) => !x.heard).length} placed)`;
    }
    writeJson(a.out, result);
    console.log(`ok transcribe: ${a.out} ${result.length} words, ${total.toFixed(1)}s, ${ranges.length} parts, model ${path.basename(model)}${note}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) cli(main, HELP);
