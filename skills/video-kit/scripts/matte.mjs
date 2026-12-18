#!/usr/bin/env node
// Cut a person out of a video onto alpha (VP9 WebM), with Apple Vision person segmentation. macOS only.
// The Swift helper (native/segment.swift) is compiled once into ~/.video-studio/bin, keyed by its source hash.
// The matte is smoothed over time (3-frame weighted mix, not across cuts), eroded a pixel and softened, as in the
// AsterConsult episodes.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { cli, parseArgs } from './lib/json.mjs';
import { studioHome, ensureDir } from './lib/paths.mjs';
import { ffmpegPath } from './lib/ffmpeg.mjs';

const HELP = `usage: node matte.mjs <video> --out public/presenter.webm [options]
  --mode instance|person   Vision request (default instance on macOS 14+, else person)
  --start <s> --dur <s>    cut-out only this part
  --audio                  keep the input's audio (Opus); default is silent
  --voice <file>           put this audio in instead (e.g. the cleaned voice), trimmed like the picture
  --despill                pull a green cast out of the edges
  --crf <n>                VP9 quality, lower is better (default 30)
  --cuts <s,s,...>         where takes were joined (seconds in the input); found automatically too
Prints: ok matte: <file> <w>x<h> <s>s <frames> frames, low-coverage <n>`;

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, 'native', 'segment.swift');

/** Compile the Swift helper once; returns the binary path. */
export function segmentBin() {
  const src = fs.readFileSync(SRC);
  const hash = crypto.createHash('sha1').update(src).digest('hex').slice(0, 10);
  const dir = ensureDir(path.join(studioHome(), 'bin'));
  const bin = path.join(dir, `segment-${hash}`);
  if (fs.existsSync(bin)) return bin;
  const base = ['-O', SRC, '-o', bin];
  let r = spawnSync('swiftc', base, { encoding: 'utf8' });
  if (r.error) throw new Error('swiftc not found. Install the Xcode command line tools: xcode-select --install');
  if (r.status !== 0) {
    // Some Command Line Tools ship two SwiftBridging module maps; hide the duplicate with a VFS overlay.
    const m = /(\/\S+\/include\/swift)\/module\.modulemap:\d+:\d+: error: redefinition of module/.exec(r.stderr || '');
    if (!m) throw new Error(`swiftc failed: ${String(r.stderr).split('\n').find((l) => /error:/.test(l)) || 'unknown'}`);
    const empty = path.join(dir, 'empty.modulemap');
    const ovl = path.join(dir, 'swift-overlay.yaml');
    fs.writeFileSync(empty, '');
    fs.writeFileSync(ovl, JSON.stringify({ version: 0, 'case-sensitive': 'false', roots: [{ name: m[1], type: 'directory', contents: [{ name: 'module.modulemap', type: 'file', 'external-contents': empty }] }] }));
    r = spawnSync('swiftc', ['-vfsoverlay', ovl, ...base], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`swiftc failed: ${String(r.stderr).split('\n').find((l) => /error:/.test(l)) || 'unknown'}`);
  }
  for (const f of fs.readdirSync(dir)) if (/^segment-[0-9a-f]{10}$/.test(f) && f !== path.basename(bin)) fs.rmSync(path.join(dir, f), { force: true });
  return bin;
}

const shown = (p) => (path.relative(process.cwd(), p).startsWith('..') ? p : path.relative(process.cwd(), p));

function macMajor() {
  const r = spawnSync('sw_vers', ['-productVersion'], { encoding: 'utf8' });
  return parseInt(r.stdout || '0', 10);
}

function waitExit(p, name, errBuf) {
  return new Promise((res, rej) => {
    p.on('error', rej);
    p.on('close', (code) => (code === 0 ? res() : rej(new Error(`${name} failed: ${errBuf.join('').trim().split('\n').slice(-2).join(' | ')}`))));
  });
}

async function main(argv) {
  const a = parseArgs(argv, { bool: ['audio', 'despill'] });
  if (process.platform !== 'darwin') throw new Error('cut-out needs macOS');
  const input = a._[0];
  if (!input || !a.out) throw new Error('usage: node matte.mjs <video> --out public/presenter.webm');
  if (!fs.existsSync(input)) throw new Error(`no such file: ${input}`);
  if (a.voice && !fs.existsSync(a.voice)) throw new Error(`no such file: ${a.voice}`);
  const mode = a.mode || (macMajor() >= 14 ? 'instance' : 'person');
  if (!['instance', 'person'].includes(mode)) throw new Error('--mode is instance or person');

  const ff = ffmpegPath();
  const enc = spawnSync(ff, ['-hide_banner', '-encoders'], { encoding: 'utf8' }).stdout || '';
  if (!/\slibvpx-vp9\s/.test(enc)) throw new Error(`${ff} cannot write VP9 with alpha. Run: node scripts/tools.mjs install`);
  const seg = segmentBin();

  const info = spawnSync(seg, ['info', input], { encoding: 'utf8' });
  if (info.status !== 0) throw new Error((info.stderr || 'cannot read video').replace(/^error:\s*/, '').trim());
  const [W, H, fpsRaw, total] = info.stdout.trim().split(/\s+/).map(Number);
  const fps = Math.round(fpsRaw * 1000) / 1000 || 30;
  const start = a.start ? Number(a.start) : 0;
  const dur = a.dur ? Number(a.dur) : total - start;

  const out = path.resolve(a.out);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const tmp = `${out}.${process.pid}.tmp.webm`;

  // One pass: Vision mattes stream in as raw gray frames and are merged as alpha onto the picture.
  const pts = `setpts=N/(${fps}*TB)`;
  const fc = [
    `[1:v]${pts},erosion,gblur=sigma=${(1.2 * H / 1920).toFixed(2)},format=gray[m]`,
    `[0:v]${pts},${a.despill ? 'despill=type=green:mix=0.5:expand=0.1,' : ''}format=yuva420p[f]`,
    `[f][m]alphamerge,format=yuva420p[o]`,
  ].join(';');
  const ffArgs = ['-hide_banner', '-loglevel', 'error', '-y',
    ...(start ? ['-ss', String(start)] : []), ...(a.dur ? ['-t', String(dur)] : []), '-i', input,
    '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${W}x${H}`, '-r', String(fps), '-i', 'pipe:0',
    ...(a.voice ? [...(start ? ['-ss', String(start)] : []), ...(a.dur ? ['-t', String(dur)] : []), '-i', a.voice] : []),
    '-filter_complex', fc, '-map', '[o]',
    ...(a.voice ? ['-map', '2:a', '-c:a', 'libopus', '-b:a', '128k'] : a.audio ? ['-map', '0:a?', '-c:a', 'libopus', '-b:a', '128k'] : ['-an']),
    '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-crf', String(a.crf || 30), '-b:v', '0',
    '-deadline', 'good', '-cpu-used', '4', '-row-mt', '1', '-auto-alt-ref', '0', '-r', String(fps), tmp];

  const segArgs = [input, mode, ...(start || a.dur ? [String(start), String(dur)] : [])];
  const cutFrames = a.cuts ? String(a.cuts).split(',').map((t) => Math.round((Number(t) - start) * fps)).filter((n) => n > 0) : [];
  const s = spawn(seg, segArgs, { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, SEGMENT_CUTS: cutFrames.join(',') } });
  const f = spawn(ff, ffArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
  const sErr = [], fErr = [];
  s.stderr.on('data', (d) => sErr.push(String(d)));
  f.stderr.on('data', (d) => fErr.push(String(d)));
  f.stdin.on('error', () => {}); // ffmpeg may close early; its own exit code reports why
  s.stdout.pipe(f.stdin);
  try {
    await Promise.all([waitExit(s, 'segment', sErr), waitExit(f, 'ffmpeg', fErr)]);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
  const empty = Number((/empty (\d+)/.exec(sErr.join('')) || [])[1] || 0);
  const cuts = Number((/cuts (\d+)/.exec(sErr.join('')) || [])[1] || 0);

  // Check every frame still has a person in it (a missing presenter is a major blunder).
  const st = spawnSync(ff, ['-hide_banner', '-loglevel', 'error', '-c:v', 'libvpx-vp9', '-i', tmp, '-vf',
    'alphaextract,scale=108:-2,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const cov = [...(st.stdout || '').matchAll(/YAVG=([\d.]+)/g)].map((m) => Number(m[1]) / 255);
  const low = cov.filter((c) => c < 0.02).length;
  fs.renameSync(tmp, out);
  const mean = cov.length ? cov.reduce((x, y) => x + y, 0) / cov.length : 0;
  console.log(`ok matte: ${shown(out)} ${W}x${H} ${dur.toFixed(2)}s ${cov.length} frames, ${mode}, coverage ${(mean * 100).toFixed(0)}%, low-coverage ${low}, vision-empty ${empty}, cuts ${cuts}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) cli(main, HELP);
