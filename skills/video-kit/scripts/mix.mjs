#!/usr/bin/env node
// mix.mjs --music public/music.wav --sfx sfx.json [--voice voice.wav] --out public/mix.wav
// Synthesised SFX placed from sfx.json, optional voice with music ducking, two-pass loudness to -14 LUFS / -1 dBTP.
import fs from 'node:fs';
import path from 'node:path';
import { isMain } from './lib/paths.mjs';
import { parseArgs, readJson, cli } from './lib/json.mjs';
import { decodePcm, writeWav, run, ffmpegInfo } from './lib/ffmpeg.mjs';
import { KINDS, defaultDb, SR } from './lib/sfx.mjs';

const HELP = `usage: mix.mjs [--music m.wav] [--sfx sfx.json] [--video video.json] [--fps 30] [--voice v.wav] --out public/mix.wav [--length s] [--lufs -14] [--tp -1] [--duck 10] [--track music/track.json] [--credits credits.txt]
  sfx.json: [{ "t_s": 1.2, "kind": "tap|tick|pop|whoosh|hit", "db": -13, "pan": 0 }]  (or {"sfx":[...]}; "t" in frames also works,
            with the frame rate from --fps or the video.json next to sfx.json / given with --video)
  writes the mix (48 kHz stereo 24-bit) and credits.txt when a track.json is known`;

export function measure(file) {
  const { stderr } = run(['-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { stderr: true, quiet: false });
  const sum = stderr.split('Summary:')[1] || '';
  const I = /I:\s+(-?[\d.]+)\s+LUFS/.exec(sum), P = /Peak:\s+(-?[\d.]+)\s+dBFS/.exec(sum);
  if (!I) throw new Error('could not measure loudness (silent input?)');
  return { lufs: parseFloat(I[1]), peak: P ? parseFloat(P[1]) : null };
}
const lin = (db) => Math.pow(10, db / 20);

/** Duck gain per sample frame from the voice: -duckDb while speaking, 25 ms attack, 350 ms release. */
export function duckCurve(voice, frames, duckDb) {
  const g = new Float32Array(frames).fill(1);
  const win = Math.round(0.02 * SR);
  let env = 0;
  const att = Math.exp(-1 / (0.025 * SR)), rel = Math.exp(-1 / (0.35 * SR));
  let cur = 0;
  for (let i = 0; i < frames; i++) {
    let target = 0;
    if (i < voice.length / 2) {
      const l = voice[2 * i], r = voice[2 * i + 1];
      env = env * 0.999 + Math.max(Math.abs(l), Math.abs(r)) * 0.001; // slow level follower
      target = Math.max(Math.abs(l), Math.abs(r)) > 0.01 || env > 0.004 ? 1 : 0;
    }
    cur = target > cur ? target + (cur - target) * att : target + (cur - target) * rel;
    g[i] = 1 - cur * (1 - lin(-duckDb));
  }
  void win;
  return g;
}

/** Cues from sfx.json: an array or {sfx:[...]}. Each needs t_s (seconds) or t (frames, needs fps). Returns [{t_s, kind, db, pan}]. */
export function parseCues(raw, fps) {
  const list = Array.isArray(raw) ? raw : Array.isArray(raw?.sfx) ? raw.sfx : null;
  if (!list) throw new Error('sfx.json must be a list of cues, or {"sfx": [...]}');
  return list.map((c, n) => {
    let t = null;
    if (Number.isFinite(c?.t_s)) t = c.t_s;
    else if (Number.isFinite(c?.t)) {
      if (!(fps > 0)) throw new Error(`sfx cue ${n} uses "t" (frames) but no frame rate is known: pass --fps or --video video.json`);
      t = c.t / fps;
    } else throw new Error(`sfx cue ${n} has neither t_s (seconds) nor t (frames)`);
    return { ...c, t_s: t };
  });
}

async function main(argv) {
  const a = parseArgs(argv);
  if (!a.out) throw new Error('missing --out');
  if (!ffmpegInfo().full) throw new Error('this needs a full ffmpeg. Run: node skills/video-kit/scripts/tools.mjs install');
  const target = Number(a.lufs ?? -14), tp = Number(a.tp ?? -1), duckDb = Number(a.duck ?? 10);
  const music = a.music ? decodePcm(a.music, { sr: SR, ch: 2 }) : null;
  const voice = a.voice ? decodePcm(a.voice, { sr: SR, ch: 2 }) : null;
  let fps = Number(a.fps) || null;
  if (!fps) {
    const vj = a.video || (a.sfx && fs.existsSync(path.join(path.dirname(path.resolve(a.sfx)), 'video.json')) ? path.join(path.dirname(path.resolve(a.sfx)), 'video.json') : null);
    if (vj && fs.existsSync(vj)) fps = Number(readJson(vj).fps) || null;
  }
  const sfx = a.sfx ? parseCues(readJson(a.sfx), fps) : [];
  let secs = Number(a.length || 0);
  if (!secs) secs = Math.max(music ? music.length / 2 / SR : 0, voice ? voice.length / 2 / SR : 0, ...sfx.map((s) => s.t_s + 1));
  if (!secs) throw new Error('nothing to mix (give --music, --voice or --sfx)');
  const frames = Math.round(secs * SR);
  const x = new Float32Array(frames * 2);
  if (music) {
    const duck = voice ? duckCurve(voice, frames, duckDb) : null;
    const base = lin(-1);
    for (let i = 0; i < Math.min(frames, music.length / 2); i++) {
      const g = base * (duck ? duck[i] : 1);
      x[2 * i] += music[2 * i] * g; x[2 * i + 1] += music[2 * i + 1] * g;
    }
  }
  if (voice) for (let i = 0; i < Math.min(frames * 2, voice.length); i++) x[i] += voice[i];
  const cache = new Map();
  sfx.forEach((s, n) => {
    const mk = KINDS[s.kind];
    if (!mk) throw new Error(`unknown sfx kind "${s.kind}" (tap, tick, pop, whoosh, hit)`);
    const key = `${s.kind}:${n % 5}`;
    if (!cache.has(key)) cache.set(key, mk(n % 5 + 1));
    const { data, lead } = cache.get(key);
    const g = lin(s.db ?? defaultDb(s.kind)), pan = s.pan ?? 0;
    const gl = g * (1 - Math.max(0, pan)), gr = g * (1 + Math.min(0, pan));
    const start = Math.round((s.t_s - lead) * SR);
    for (let i = 0; i < data.length; i++) {
      const j = start + i;
      if (j < 0 || j >= frames) continue;
      x[2 * j] += data[i] * gl; x[2 * j + 1] += data[i] * gr;
    }
  });
  const out = path.resolve(a.out);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const raw = out + '.raw.wav';
  writeWav(raw, x, { sr: SR, ch: 2 });
  let g = target - measure(raw).lufs;
  let I = 0, P = 0;
  const limit = lin(tp - 1.5); // headroom for AAC encoding, which overshoots the WAV peak by ~1 dB
  for (let pass = 0; pass < 6; pass++) {
    run(['-i', raw, '-af', `volume=${g.toFixed(3)}dB,aresample=192000,alimiter=limit=${limit.toFixed(4)}:attack=3:release=60:level=false,aresample=${SR}`, '-c:a', 'pcm_s24le', out]);
    ({ lufs: I, peak: P } = measure(out));
    if (Math.abs(I - target) < 0.1) break;
    g += target - I;
  }
  fs.rmSync(raw, { force: true });
  // credits
  const trackFile = a.track || (a.music ? path.join(path.dirname(path.resolve(a.music)), '..', 'music', 'track.json') : null);
  let credits = '';
  if (trackFile && fs.existsSync(trackFile)) {
    const t = readJson(trackFile);
    credits = `Music: "${t.title}" by ${t.artist}${t.url ? `\n${t.url}` : ''}\n`;
    const cf = a.credits || path.join(path.dirname(path.resolve(trackFile)), '..', 'credits.txt');
    fs.writeFileSync(cf, credits);
  }
  console.log(`ok mix: ${secs.toFixed(1)}s, ${I.toFixed(1)} LUFS, ${P === null ? '?' : P.toFixed(1)} dBFS peak, ${sfx.length} sfx${voice ? ', voice ducked' : ''} -> ${a.out}`);
}
if (isMain(import.meta.url)) cli(main, HELP);
