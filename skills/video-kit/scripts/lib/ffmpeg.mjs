// Resolve ffmpeg/ffprobe and run them.
// ffmpeg: $FFMPEG_PATH, a system ffmpeg with the needed filters (PATH, then the usual Homebrew and /usr/local folders,
// which are often not on an app's PATH), ffmpeg-static in ~/.video-studio/ffmpeg, then Remotion's bundled ffmpeg
// (decode/encode only).
// ffprobe: $FFPROBE_PATH, the one beside ffmpeg, PATH, the same system folders, Remotion's bundled ffprobe, and
// only last ffprobe-static (a 335 MB download that is installed only when the Remotion engine is absent).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { studioHome } from './paths.mjs';

const NEED = ['acrossfade', 'afade', 'ebur128', 'blackdetect', 'tile'];
const exe = process.platform === 'win32' ? '.exe' : '';
let cache = {};

function filtersOk(bin) {
  try {
    const out = execFileSync(bin, ['-hide_banner', '-filters'], { encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'ignore'] });
    return NEED.every((f) => new RegExp(`\\s${f}\\s`).test(out));
  } catch {
    return false;
  }
}
function works(bin) {
  try { execFileSync(bin, ['-version'], { stdio: 'ignore', timeout: 10000 }); return true; } catch { return false; }
}
function onPath(name) {
  const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', [name], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.split('\n')[0].trim() : null;
}
/** Folders where a full ffmpeg often lives without being on PATH. $VIDEO_KIT_FFMPEG_DIRS (path-list) replaces them. */
export function systemDirs() {
  if (process.env.VIDEO_KIT_FFMPEG_DIRS != null) return process.env.VIDEO_KIT_FFMPEG_DIRS.split(path.delimiter).filter(Boolean);
  return process.platform === 'win32' ? [] : ['/opt/homebrew/opt/ffmpeg-full/bin', '/opt/homebrew/bin', '/usr/local/bin'];
}
const inDirs = (name) => systemDirs().map((d) => path.join(d, name + exe)).filter((p) => fs.existsSync(p));
function staticBin(pkg) {
  const dir = path.join(studioHome(), 'ffmpeg', 'node_modules', pkg);
  try {
    const p = path.join(dir, pkg === 'ffmpeg-static' ? `ffmpeg${exe}` : '');
    if (pkg === 'ffmpeg-static') return fs.existsSync(p) ? p : null;
    // ffprobe-static keeps bin/<platform>/<arch>/ffprobe
    const q = path.join(dir, 'bin', process.platform, process.arch, `ffprobe${exe}`);
    return fs.existsSync(q) ? q : null;
  } catch {
    return null;
  }
}
function remotionBin(name) {
  const base = path.join(studioHome(), 'engine', 'remotion', 'node_modules', '@remotion');
  try {
    for (const d of fs.readdirSync(base)) {
      if (!d.startsWith('compositor-')) continue;
      const p = path.join(base, d, name + exe);
      if (fs.existsSync(p)) return p;
    }
  } catch {}
  return null;
}

/** Where ffmpeg came from, for tools.json: {path, source, full}. Throws if none. */
export function ffmpegInfo() {
  if (cache.ff) return cache.ff;
  let r = null;
  if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) r = { path: process.env.FFMPEG_PATH, source: 'env', full: filtersOk(process.env.FFMPEG_PATH) };
  if (!r) {
    // the first system ffmpeg that passes the filter test: PATH, then the usual folders
    for (const sys of [...new Set([onPath('ffmpeg'), ...inDirs('ffmpeg')].filter(Boolean))]) {
      if (filtersOk(sys)) { r = { path: sys, source: 'system', full: true }; break; }
    }
  }
  if (!r) {
    const s = staticBin('ffmpeg-static');
    if (s && filtersOk(s)) r = { path: s, source: 'ffmpeg-static', full: true };
  }
  if (!r) {
    const rb = remotionBin('ffmpeg');
    if (rb) r = { path: rb, source: 'remotion', full: false };
  }
  if (!r) throw new Error('ffmpeg not found. Run: node skills/video-kit/scripts/tools.mjs install');
  return (cache.ff = r);
}
export function ffmpegPath() {
  return ffmpegInfo().path;
}
export function ffprobePath() {
  if (cache.fp) return cache.fp;
  let p = null;
  if (process.env.FFPROBE_PATH && fs.existsSync(process.env.FFPROBE_PATH)) p = process.env.FFPROBE_PATH;
  if (!p) {
    const ff = ffmpegPath();
    const sib = path.join(path.dirname(ff), 'ffprobe' + exe);
    if (path.basename(ff).startsWith('ffmpeg') && fs.existsSync(sib)) p = sib;
  }
  if (p && !works(p)) p = null;
  if (!p) { const q = onPath('ffprobe'); if (q && works(q)) p = q; }
  if (!p) p = inDirs('ffprobe').find(works) ?? null;
  if (!p) p = remotionBin('ffprobe');
  if (!p) p = staticBin('ffprobe-static');
  if (!p) throw new Error('ffprobe not found. Run: node skills/video-kit/scripts/tools.mjs install');
  return (cache.fp = p);
}
/** Remotion's own ffprobe, when the engine is installed (then ffprobe-static is not needed). */
export const remotionFfprobe = () => remotionBin('ffprobe');
export function resetCache() {
  cache = {};
}

/** Run ffmpeg with args (`-hide_banner -y` added). Returns stdout (Buffer if opts.buffer, else string). Throws with stderr tail on failure. */
export function run(args, { quiet = true, buffer = false, stderr = false } = {}) {
  const full = ['-hide_banner', ...(quiet ? ['-loglevel', 'error'] : []), '-y', ...args];
  const r = spawnSync(ffmpegPath(), full, { maxBuffer: 1 << 30, encoding: buffer ? 'buffer' : 'utf8' });
  if (r.error) throw r.error;
  if (r.status !== 0) {
    const tail = String(r.stderr || '').trim().split('\n').slice(-4).join(' | ');
    throw new Error(`ffmpeg failed: ${tail}`);
  }
  return stderr ? { stdout: r.stdout, stderr: String(r.stderr) } : r.stdout;
}

/** probe(file) -> {duration, width, height, fps, audio, sampleRate, channels, format}. */
export function probe(file) {
  const r = spawnSync(ffprobePath(), ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file], { encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error(`ffprobe failed on ${file}: ${String(r.stderr).trim().split('\n')[0]}`);
  const j = JSON.parse(r.stdout);
  const v = (j.streams || []).find((s) => s.codec_type === 'video' && s.disposition?.attached_pic !== 1);
  const a = (j.streams || []).find((s) => s.codec_type === 'audio');
  let fps = null;
  if (v?.avg_frame_rate && v.avg_frame_rate !== '0/0') {
    const [n, d] = v.avg_frame_rate.split('/').map(Number);
    fps = d ? n / d : n;
  }
  let duration = parseFloat(j.format?.duration);
  if (!Number.isFinite(duration)) duration = parseFloat(v?.duration ?? a?.duration);
  return {
    duration: Number.isFinite(duration) ? duration : 0,
    width: v?.width ?? 0,
    height: v?.height ?? 0,
    fps,
    video: !!v,
    audio: !!a,
    sampleRate: a ? Number(a.sample_rate) : 0,
    channels: a ? a.channels : 0,
    format: j.format?.format_name,
  };
}

/** Decode any audio to mono (or given channels) f32le PCM at `sr`. Returns Float32Array (interleaved if ch>1). */
export function decodePcm(file, { sr = 22050, ch = 1, start, dur } = {}) {
  const args = [];
  if (start !== undefined) args.push('-ss', String(start));
  args.push('-i', file);
  if (dur !== undefined) args.push('-t', String(dur));
  args.push('-vn', '-ac', String(ch), '-ar', String(sr), '-f', 'f32le', '-');
  const buf = run(args, { buffer: true });
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length - (buf.length % 4));
  return new Float32Array(ab);
}

/** Write interleaved float samples (Float32Array) as a 16/24/32-bit float WAV file. */
export function writeWav(file, samples, { sr = 48000, ch = 2 } = {}) {
  const n = samples.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(3, 20); buf.writeUInt16LE(ch, 22); buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * ch * 4, 28); buf.writeUInt16LE(ch * 4, 32); buf.writeUInt16LE(32, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  Buffer.from(samples.buffer, samples.byteOffset, n * 4).copy(buf, 44);
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  fs.writeFileSync(file, buf);
}

// AAC with the least overshoot. The native AAC encoder in ffmpeg 6–7 can push true peak up to ~3.5 dB
// (measured: a -4.1 dBTP mix came out at -0.6). Remotion's own ffmpeg ships libfdk_aac, which keeps the
// peak (-4.0). `args` must contain the literal '__AAC__' where the audio codec options go.
let fdkCache;
function fdkFfmpeg() {
  if (fdkCache !== undefined) return fdkCache;
  fdkCache = null;
  const bin = remotionBin('ffmpeg');
  if (!bin) return null;
  const dir = path.dirname(bin);
  const env = { ...process.env, DYLD_LIBRARY_PATH: dir, LD_LIBRARY_PATH: dir };
  const r = spawnSync(bin, ['-hide_banner', '-encoders'], { cwd: dir, env, encoding: 'utf8' });
  if (r.status === 0 && /libfdk_aac/.test(r.stdout)) fdkCache = { bin, dir, env };
  return fdkCache;
}
export function runAac(args, bitrate = '256k') {
  const fdk = fdkFfmpeg();
  if (fdk) {
    const a = args.flatMap((x) => (x === '__AAC__' ? ['-c:a', 'libfdk_aac', '-b:a', bitrate] : [x]));
    const r = spawnSync(fdk.bin, ['-hide_banner', '-v', 'error', '-y', ...a], { cwd: fdk.dir, env: fdk.env, encoding: 'utf8', maxBuffer: 1 << 26 });
    if (r.status === 0) return 'libfdk_aac';
  }
  run(args.flatMap((x) => (x === '__AAC__' ? ['-c:a', 'aac', '-b:a', bitrate] : [x])));
  return 'aac';
}
