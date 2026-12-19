#!/usr/bin/env node
// assets.mjs <project> : copy the brand's files into <project>/public, probe everything there, shrink big images (max 2400 px),
// convert webp/heic to png, write assets.json.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseArgs, readJson, writeJson, cli } from './lib/json.mjs';
import { projectDir, isMain } from './lib/paths.mjs';
import { run, probe, ffmpegInfo } from './lib/ffmpeg.mjs';

const HELP = `usage: assets.mjs <project> [--max 2400] [--brand <brand folder>]
  creates <project>/public if needed and copies the brand's files into it with the same relative paths brand.json uses
  (every file brand.json names, anywhere in it, plus every sub-folder of the brand folder: logos, fonts, shapes, img,
  images, screenshots, ui, ...). The brand folder is --brand,
  else <root>/brands/<brand.json slug> next to <root>/Projects. Files already in public/ with the same size are left alone.
  Then it looks at public/ (files the engine reads), resizes images wider or taller than --max in place,
  writes a png beside each webp/heic (the original stays), and writes <project>/assets.json with sizes.
  When the brand folder has refs/sections/index.json (site-sections.mjs), each section's still goes to public/sections/<id>.png,
  its images to public/sections/<id>/, and <project>/sections.json lists them for the film.`;
const SKIP_DIRS = new Set(['refs', 'node_modules']); // reference material, not assets
const slugify = (x) => String(x || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const FILE_RE = /\.(svg|png|jpe?g|webp|gif|avif|heic|woff2?|ttf|otf|mp4|mov|webm|mp3|wav|m4a|json|pdf)$/i;
/** Every relative file path brand.json points at, anywhere in it (logos, fonts, shapes, images, screenshots, ui, devices...). */
export function brandFiles(b) {
  const out = new Set();
  const add = (f) => { if (typeof f === 'string' && f && FILE_RE.test(f) && !/^(https?:|data:|#|\/)/.test(f) && !f.includes('..') && !/\s/.test(f.trim())) out.add(f.replace(/^public\//, '')); };
  const walk = (v) => { if (typeof v === 'string') add(v); else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(b);
  return [...out];
}

/** Copy the brand folder's files into public/. Returns {dir, copied, missing}. */
export function copyBrand(proj, pub, brandArg) {
  const bj = path.join(proj, 'brand.json');
  if (!fs.existsSync(bj)) return { dir: null, copied: 0, missing: [] };
  const b = JSON.parse(fs.readFileSync(bj, 'utf8'));
  const root = path.resolve(proj, '..', '..');
  const cands = [brandArg && path.resolve(brandArg), path.join(root, 'brands', b.slug || ''), path.join(root, 'brands', slugify(b.name))].filter((d) => d && fs.existsSync(path.join(d, 'brand.json')));
  const dir = cands[0];
  if (!dir) return { dir: null, copied: 0, missing: brandFiles(b).filter((f) => !fs.existsSync(path.join(pub, f))) };
  let copied = 0;
  const copy = (rel) => {
    const src = path.join(dir, rel), dest = path.join(pub, rel);
    if (!fs.existsSync(src) || !fs.statSync(src).isFile()) return false;
    // leave a copy alone when it is newer than the source (a resized copy has a different size but must not be copied again)
    if (fs.existsSync(dest) && (fs.statSync(dest).size === fs.statSync(src).size || fs.statSync(dest).mtimeMs >= fs.statSync(src).mtimeMs)) return true;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
    copied++;
    return true;
  };
  // every sub-folder of the brand kit (img/, ui/, screenshots/ ... not just the ones brand.json happens to list)
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) if (e.isDirectory() && !e.name.startsWith('.') && !SKIP_DIRS.has(e.name)) for (const f of walk(path.join(dir, e.name))) copy(path.relative(dir, f));
  const missing = brandFiles(b).filter((rel) => !copy(rel) && !fs.existsSync(path.join(pub, rel)));
  return { dir, copied, missing };
}
/** The site's sections (<brand>/refs/sections/index.json) into public/: the still at sections/<id>.png, its images in
 *  sections/<id>/, and <project>/sections.json (shot, images relative to public; text_file, source_dir absolute; clip
 *  as recordings/<id>.mp4 when that file is in public). Returns the list. */
export function copySections(proj, pub, brandDir) {
  const base = brandDir && path.join(brandDir, 'refs');
  const raw = base ? readJson(path.join(base, 'sections', 'index.json'), null) : null;
  const src = Array.isArray(raw) ? raw : Array.isArray(raw?.sections) ? raw.sections : [];
  if (!src.length) return [];
  const put = (from, to) => {
    if (!fs.existsSync(from) || !fs.statSync(from).isFile()) return false;
    if (fs.existsSync(to) && (fs.statSync(to).size === fs.statSync(from).size || fs.statSync(to).mtimeMs >= fs.statSync(from).mtimeMs)) return true;
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
    return true;
  };
  const list = [];
  for (const e of src) {
    const shot = put(path.join(base, e.shot ?? ''), path.join(pub, 'sections', `${e.id}.png`)) ? `sections/${e.id}.png` : null;
    const assets = path.join(base, e.source_dir ?? `sections/${e.id}`, 'assets');
    if (fs.existsSync(assets)) for (const f of walk(assets)) put(f, path.join(pub, 'sections', e.id, path.relative(assets, f)));
    const images = (e.images ?? []).map((i) => `sections/${e.id}/${path.relative(assets, path.join(base, i))}`).filter((i) => fs.existsSync(path.join(pub, i)));
    list.push({ ...e, shot, images, text_file: e.text_file ? path.join(base, e.text_file) : null, source_dir: path.join(base, e.source_dir ?? `sections/${e.id}`),
      clip: fs.existsSync(path.join(pub, 'recordings', `${e.id}.mp4`)) ? `recordings/${e.id}.mp4` : null });
  }
  writeJson(path.join(proj, 'sections.json'), list);
  return list;
}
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

if (isMain(import.meta.url)) cli(async (argv) => {
  const a = parseArgs(argv);
  const proj = projectDir(a._[0]);
  const pub = path.join(proj, 'public');
  fs.mkdirSync(pub, { recursive: true });
  const brand = copyBrand(proj, pub, a.brand);
  const sections = copySections(proj, pub, brand.dir ?? (a.brand ? path.resolve(a.brand) : null));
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
  writeJson(path.join(proj, 'assets.json'), { brand: { dir: brand.dir, copied: brand.copied, missing: brand.missing }, files: list });
  const total = list.reduce((s, r) => s + r.bytes, 0);
  const bn = brand.dir ? `, ${brand.copied} brand files copied` : ', no brand folder found';
  const miss = brand.missing.length ? `, ${brand.missing.length} brand files missing: ${brand.missing.slice(0, 3).join(' ')}` : '';
  console.log(`ok assets: ${list.length} files, ${(total / 1e6).toFixed(1)} MB, ${resized} resized, ${converted} converted${bn}${miss}${sections.length ? `, ${sections.length} site sections` : ''}${failed ? `, ${failed} problems (see assets.json)` : ''}`);
}, HELP);
