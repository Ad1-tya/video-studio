#!/usr/bin/env node
// tools.mjs: check / install what the studio needs. Never runs brew or sudo.
import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { studioHome, kitDir, ensureDir, toolsFile } from './lib/paths.mjs';
import { readJson, writeJson, parseArgs, cli } from './lib/json.mjs';
import { ffmpegInfo, ffprobePath, resetCache, remotionFfprobe } from './lib/ffmpeg.mjs';
import { isMain } from './lib/paths.mjs';
import { settingsFile, firstRun, readSettings, setSettings, getSetting } from './lib/settings.mjs';

const HELP = `usage: tools.mjs check | install [--need captions,footage,refs] [--yes] | which <ffmpeg|ffprobe|whisper|yt-dlp>
       tools.mjs settings get [key] | settings set key=value [key=value ...]
  check    print what is installed (and write ~/.video-studio/tools.json); says "first run" when settings.json is missing
  install  engine (npm ci with the kit's lockfile, else npm install), ffmpeg (ffmpeg-static only if no full ffmpeg on PATH or in
           the usual Homebrew folders; ffprobe-static only without the Remotion engine), Chrome for Remotion; extras via --need
           whisper model download only with --yes; brew/winget commands are printed, never run
  settings ~/.video-studio/settings.json: { engine: "remotion"|"hyperframes", company4plus: bool, asked: { install: iso, licence: iso } }
           set merges; dotted keys nest (asked.install=2026-12-18); true/false/numbers are typed`;
const say = (m) => console.log(m);
const isWin = process.platform === 'win32';

/** How to start npm or npx. Windows needs a shell (Node refuses to spawn .cmd files directly since 18.20.2 / 20.12.2). */
export function npmSpawn(bin, args, platform = process.platform) {
  return platform === 'win32' ? { file: `${bin}.cmd`, args, options: { shell: true } } : { file: bin, args, options: {} };
}

function which(name) {
  const r = spawnSync(isWin ? 'where' : 'which', [name], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.split('\n')[0].trim() : null;
}
function safe(f) { try { return f(); } catch { return null; } }

export function gather() {
  const home = studioHome();
  const prev = readJson(toolsFile(), {});
  resetCache();
  const ff = safe(ffmpegInfo);
  const fp = safe(ffprobePath);
  const engineDir = path.join(home, 'engine', 'remotion');
  const whisper = which('whisper-cli') || which('whisper-cpp') || which('main-whisper');
  const models = ensureDirSafe(path.join(home, 'models'));
  const t = {
    ...prev,
    updated: new Date().toISOString(),
    node: process.version,
    ffmpeg: ff ? { path: ff.path, source: ff.source, full: ff.full } : null,
    ffprobe: fp,
    engine: { remotion: fs.existsSync(path.join(engineDir, 'node_modules', 'remotion')) ? engineDir : null },
    whisper: whisper ? { path: whisper, models } : null,
    ytdlp: which('yt-dlp'),
  };
  return t;
}
function ensureDirSafe(d) {
  try { return fs.readdirSync(d).filter((f) => f.startsWith('ggml-')); } catch { return []; }
}
function save(t) { ensureDir(studioHome()); writeJson(toolsFile(), t); }

function download(url, dest) {
  return new Promise((resolve, reject) => {
    const go = (u, hops) => {
      https.get(u, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && hops < 6) return go(new URL(res.headers.location, u).href, hops + 1);
        if (res.statusCode !== 200) return reject(new Error(`download ${res.statusCode}`));
        const tmp = dest + '.part';
        const out = fs.createWriteStream(tmp);
        res.pipe(out);
        out.on('finish', () => out.close(() => { fs.renameSync(tmp, dest); resolve(); }));
        out.on('error', reject);
      }).on('error', reject);
    };
    go(url, 0);
  });
}
function npmRun(args, cwd) {
  const c = npmSpawn('npm', args);
  const r = spawnSync(c.file, c.args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...c.options });
  if (r.status !== 0) throw new Error(`npm ${args[0]} failed: ${(String(r.stderr).trim() || String(r.stdout).trim() || r.error?.message || 'no output').split('\n').slice(-2).join(' ')}`);
}

/** ffprobe-static is only worth its download when no other ffprobe works (no Remotion engine, none on the system). */
export function ffprobeNeeded() {
  if (remotionFfprobe()) return false;
  resetCache();
  const p = safe(ffprobePath);
  return !p || p.includes('ffprobe-static');
}

async function install(a) {
  const home = ensureDir(studioHome());
  const need = String(a.need || '').split(',').filter(Boolean);
  // engine
  const engineDir = ensureDir(path.join(home, 'engine', 'remotion'));
  const kitPkg = path.join(kitDir(), 'remotion', 'package.json');
  const pkgHash = fs.existsSync(kitPkg) ? crypto.createHash('sha1').update(fs.readFileSync(kitPkg)).digest('hex') : null;
  const stamp = path.join(engineDir, '.kit-package-hash');
  const installed = fs.existsSync(path.join(engineDir, 'node_modules', 'remotion'));
  const upToDate = installed && (!pkgHash || (fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8').trim() === pkgHash));
  if (upToDate) say('engine: already installed');
  else if (fs.existsSync(kitPkg)) {
    if (installed) say('engine: the kit changed its packages, updating');
    fs.copyFileSync(kitPkg, path.join(engineDir, 'package.json'));
    // with a lockfile in the kit: `npm ci` (no version resolving, the same packages for everyone)
    const kitLock = path.join(kitDir(), 'remotion', 'package-lock.json');
    const ci = fs.existsSync(kitLock);
    if (ci) fs.copyFileSync(kitLock, path.join(engineDir, 'package-lock.json'));
    say(`engine: npm ${ci ? 'ci' : 'install'} (a few minutes the first time)...`);
    try { npmRun(ci ? ['ci', '--no-audit', '--no-fund'] : ['install', '--no-audit', '--no-fund'], engineDir); }
    catch (e) { if (!ci) throw e; say('engine: npm ci failed, trying npm install'); fs.rmSync(path.join(engineDir, 'package-lock.json'), { force: true }); npmRun(['install', '--no-audit', '--no-fund'], engineDir); }
    fs.writeFileSync(stamp, pkgHash);
    say('engine: installed');
  } else say('engine: skipped (skills/video-kit/remotion/package.json not there yet)');
  // ffmpeg
  resetCache();
  let ff = safe(ffmpegInfo);
  if (!ff || !ff.full) {
    say('ffmpeg: installing ffmpeg-static into ~/.video-studio/ffmpeg ...');
    const d = ensureDir(path.join(home, 'ffmpeg'));
    if (!fs.existsSync(path.join(d, 'package.json'))) writeJson(path.join(d, 'package.json'), { name: 'ffmpeg-tools', private: true });
    // ffprobe: Remotion's own is used when the engine is there; ffprobe-static (335 MB of download) only without it
    const pkgs = ffprobeNeeded() ? ['ffmpeg-static', 'ffprobe-static'] : ['ffmpeg-static'];
    npmRun(['install', '--no-audit', '--no-fund', ...pkgs], d);
    // ffprobe-static ships every platform (~335 MB); keep only this machine's binary (~60-75 MB).
    const pb = path.join(d, 'node_modules', 'ffprobe-static', 'bin');
    try {
      for (const plat of fs.readdirSync(pb)) {
        if (plat !== process.platform) { fs.rmSync(path.join(pb, plat), { recursive: true, force: true }); continue; }
        for (const arch of fs.readdirSync(path.join(pb, plat))) if (arch !== process.arch) fs.rmSync(path.join(pb, plat, arch), { recursive: true, force: true });
      }
    } catch {}
    resetCache();
    ff = ffmpegInfo();
  }
  say(`ffmpeg: ${ff.path} (${ff.source})`);
  // Chrome for Remotion
  if (fs.existsSync(path.join(engineDir, 'node_modules', '.bin'))) {
    say('browser: npx remotion browser ensure');
    const c = npmSpawn('npx', ['remotion', 'browser', 'ensure']);
    const r = spawnSync(c.file, c.args, { cwd: engineDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...c.options });
    say(r.status === 0 ? 'browser: ready' : 'browser: could not ensure, Remotion will try again at render time');
    // The studio only ever uses the copy in node_modules/.remotion. A second copy beside it (about 460 MB, left by an
    // earlier download from another folder) is dead weight: remove it.
    const stray = path.join(engineDir, '.remotion');
    if (fs.existsSync(path.join(engineDir, 'node_modules', '.remotion', 'chrome-headless-shell')) && fs.existsSync(stray)) {
      try { fs.rmSync(stray, { recursive: true, force: true }); say('browser: removed a duplicate copy'); } catch {}
    }
  }
  // extras
  if (need.includes('captions') || need.includes('footage')) {
    if (!which('whisper-cli') && !which('whisper-cpp')) {
      say('whisper.cpp is not installed. Install it yourself with:');
      say(process.platform === 'darwin' ? '  brew install whisper-cpp' : isWin ? '  winget install whisper.cpp' : '  see https://github.com/ggml-org/whisper.cpp (build or package manager)');
    }
    const model = path.join(home, 'models', 'ggml-base.en.bin');
    if (fs.existsSync(model)) say('whisper model: present');
    else if (a.yes) {
      ensureDir(path.dirname(model));
      say('whisper model: downloading ggml-base.en.bin (about 142 MB) ...');
      await download('https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin', model);
      say('whisper model: done');
    } else say('whisper model: not downloaded (142 MB). Run again with --yes to download ggml-base.en.bin');
  }
  if (need.includes('refs') && !which('yt-dlp')) {
    say('yt-dlp is not installed. Install it yourself with:');
    say(process.platform === 'darwin' ? '  brew install yt-dlp' : isWin ? '  winget install yt-dlp' : '  pipx install yt-dlp');
  }
  save(gather());
  console.log(`ok install: ffmpeg ${ff.source}, tools.json written`);
}

if (isMain(import.meta.url)) cli(async (argv) => {
  const a = parseArgs(argv, { bool: ['yes'] });
  const cmd = a._[0];
  if (cmd === 'check') {
    const t = gather();
    save(t);
    say(`ffmpeg:  ${t.ffmpeg ? `${t.ffmpeg.path} (${t.ffmpeg.source}${t.ffmpeg.full ? '' : ', limited: missing filters'})` : 'missing'}`);
    say(`engine:  ${t.engine.remotion || 'not installed'}`);
    say(`whisper: ${t.whisper ? `${t.whisper.path} models: ${t.whisper.models.join(', ') || 'none'}` : 'not installed'}`);
    say(`yt-dlp:  ${t.ytdlp || 'not installed'}`);
    const major = Number(process.versions.node.split('.')[0]);
    say(`node:    ${process.version}${major < 22 ? ' (HyperFrames needs Node 22 or newer; Remotion is fine. Upgrade at https://nodejs.org if you need HyperFrames)' : ''}`);
    const first = firstRun();
    say(`settings: ${first ? 'missing (first run)' : `engine ${readSettings().engine || 'remotion'}`}`);
    console.log(`ok check: ffmpeg ${t.ffmpeg ? 'yes' : 'no'}, engine ${t.engine.remotion ? 'yes' : 'no'}, first run ${first ? 'yes' : 'no'}`);
  } else if (cmd === 'install') await install(a);
  else if (cmd === 'settings') {
    const sub = a._[1];
    if (sub === 'get') {
      if (a._[2]) {
        const v = getSetting(a._[2]);
        if (v === undefined) throw new Error(`${a._[2]} is not set${firstRun() ? ' (no settings.json yet: first run)' : ''}`);
        console.log(typeof v === 'object' ? JSON.stringify(v) : String(v));
      } else console.log(firstRun() ? '{}' : JSON.stringify(readSettings()));
    } else if (sub === 'set') {
      const pairs = a._.slice(2);
      if (!pairs.length) throw new Error('usage: tools.mjs settings set key=value [key=value ...]');
      setSettings(pairs);
      console.log(`ok settings: ${pairs.join(' ')} -> ${settingsFile()}`);
    } else throw new Error('usage: tools.mjs settings get [key] | settings set key=value ...');
  }
  else if (cmd === 'which') {
    const t = gather();
    const m = { ffmpeg: t.ffmpeg?.path, ffprobe: t.ffprobe, whisper: t.whisper?.path, 'yt-dlp': t.ytdlp }[a._[1]];
    if (!m) throw new Error(`${a._[1]} not found`);
    console.log(m);
  } else throw new Error('usage: tools.mjs check|install|which|settings (see --help)');
}, HELP);
