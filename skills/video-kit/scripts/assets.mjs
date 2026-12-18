#!/usr/bin/env node
// assets.mjs <project> : probe everything in <project>/public, shrink big images (max 2400 px), convert webp/heic to png, write assets.json.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseArgs, writeJson, cli } from './lib/json.mjs';
import { projectDir } from './lib/paths.mjs';
import { run, probe, ffmpegInfo } from './lib/ffmpeg.mjs';

const HELP = `usage: assets.mjs <project> [--max 2400]
  looks at <project>/public (files the engine reads), resizes images wider or taller than --max in place,
  writes a png beside each webp/heic (the original stays), and writes <project>/assets.json with sizes.`;
const IMG = new Set(['.png', '.jpg', '.jpeg', '.webp', '.heic', '.heif', '.avif', '.bmp', '.tiff', '.tif']);
const VID = new Set(['.mp4', '.mov', '.webm', '.mkv', '.m4v']);
const AUD = new Set(['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.flac']);

function walk(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
function toPng(src, dest) {
  try { run(['-i', src, '-frames:v', '1', dest]); return true; } catch (e) {
    if (process.platform === 'darwin') {
      const r = spawnSync('sips', ['-s', 'format', 'png', src, '--out', dest], { encoding: 'utf8' });
      if (r.status === 0 && fs.existsSync(dest)) return true;
    }
    return false;
  }
}

cli(async (argv) => {
  const a = parseArgs(argv);
  const proj = projectDir(a._[0]);
  const pub = path.join(proj, 'public');
  if (!fs.existsSync(pub)) throw new Error(`no public/ folder in ${proj}`);
  if (!ffmpegInfo()) throw new Error('ffmpeg missing');
  const max = Number(a.max || 2400);
  const list = [];
  let resized = 0, converted = 0, failed = 0;
  for (const f of walk(pub).sort()) {
    const ext = path.extname(f).toLowerCase();
    const rel = path.relative(pub, f);
    const row = { file: rel, kind: IMG.has(ext) ? 'image' : VID.has(ext) ? 'video' : AUD.has(ext) ? 'audio' : 'other', bytes: fs.statSync(f).size };
    try {
      if (row.kind === 'image') {
        let file = f;
        if (['.webp', '.heic', '.heif', '.avif'].includes(ext)) {
          const png = f.slice(0, -ext.length) + '.png';
          if (fs.existsSync(png) || toPng(f, png)) { converted++; row.png = path.relative(pub, png); file = png; }
          else { row.note = 'could not convert to png'; failed++; }
        }
        let info = probe(file);
        if (info.width > max || info.height > max) {
          const tmp = file + '.tmp' + path.extname(file);
          run(['-i', file, '-vf', `scale=w=${max}:h=${max}:force_original_aspect_ratio=decrease`, '-frames:v', '1', ...(/jpe?g$/i.test(file) ? ['-q:v', '2'] : []), tmp]);
          fs.renameSync(tmp, file);
          resized++; row.resized_from = `${info.width}x${info.height}`;
          info = probe(file);
        }
        Object.assign(row, { width: info.width, height: info.height });
        if (row.png) row.png_bytes = fs.statSync(file).size;
      } else if (row.kind === 'video' || row.kind === 'audio') {
        const info = probe(f);
        Object.assign(row, { duration: Math.round(info.duration * 100) / 100 });
        if (row.kind === 'video') Object.assign(row, { width: info.width, height: info.height, fps: info.fps ? Math.round(info.fps * 100) / 100 : null, audio: info.audio });
      }
    } catch (e) { row.note = String(e.message).slice(0, 120); failed++; }
    list.push(row);
  }
  writeJson(path.join(proj, 'assets.json'), list);
  const total = list.reduce((s, r) => s + r.bytes, 0);
  console.log(`ok assets: ${list.length} files, ${(total / 1e6).toFixed(1)} MB, ${resized} resized, ${converted} converted${failed ? `, ${failed} problems (see assets.json)` : ''}`);
}, HELP);
