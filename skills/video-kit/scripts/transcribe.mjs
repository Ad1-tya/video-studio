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

const HELP = `usage: node transcribe.mjs <audio or video> --out words.json [--lang en] [--model file.bin] [--cuts 6.07,10.99] [--no-split]
  --cuts: where takes were joined (seconds); parts are split there too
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
    const ranges = a['no-split'] ? [[0, total]] : parts(ff, wav, total, joins);

    const words = [];
    ranges.forEach(([s, e], i) => {
      const part = path.join(tmp, `p${i}`);
      // pad each part so a word starting right at the cut is heard whole; keep words that reach into it
      const ps = Math.max(0, s - PAD), pe = Math.min(total, e + PAD);
      spawnSync(ff, ['-hide_banner', '-loglevel', 'error', '-y', '-ss', ps.toFixed(3), '-t', (pe - ps).toFixed(3), '-i', wav, '-c:a', 'pcm_s16le', part + '.wav']);
      r = spawnSync(bin, ['-m', model, '-f', part + '.wav', '-l', lang, '-ml', '1', '-sow', '-oj', '-of', part, '-np'], { encoding: 'utf8', maxBuffer: 1 << 26 });
      if (r.status !== 0 || !fs.existsSync(part + '.json')) throw new Error(`whisper-cli failed: ${String(r.stderr).trim().split('\n').pop()}`);
      const j = JSON.parse(fs.readFileSync(part + '.json', 'utf8'));
      for (const seg of j.transcription || []) {
        const w = String(seg.text || '').trim();
        if (!w || /^\[.*\]$|^\(.*\)$/.test(w) || !/[\p{L}\p{N}]/u.test(w)) continue;
        const t0 = ps + seg.offsets.from / 1000, t1 = ps + seg.offsets.to / 1000;
        if (t1 <= s + 0.05 || t0 >= e - 0.05) continue; // belongs to the neighbouring part
        words.push({ w, start: +t0.toFixed(3), end: +Math.max(t1, t0 + 0.05).toFixed(3) });
      }
    });
    // keep times in order across part joins
    for (let i = 1; i < words.length; i++) {
      if (words[i].start < words[i - 1].end) words[i - 1].end = Math.max(words[i - 1].start + 0.05, words[i].start);
    }
    writeJson(a.out, words);
    console.log(`ok transcribe: ${a.out} ${words.length} words, ${total.toFixed(1)}s, ${ranges.length} parts, model ${path.basename(model)}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) cli(main, HELP);
