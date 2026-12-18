// Find an ffmpeg that has the encoders and filters a script needs. Starts with the shared lib's choice
// (lib/ffmpeg.mjs), then $FFMPEG_PATH, the system ffmpeg and the usual Homebrew builds. The Remotion-bundled
// ffmpeg the lib may fall back to has no VP9 encoder and few filters, so the matte needs this check.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { ffmpegPath } from '../lib/ffmpeg.mjs';

const seen = new Map();

function caps(bin) {
  if (seen.has(bin)) return seen.get(bin);
  const q = (a) => spawnSync(bin, ['-hide_banner', a], { encoding: 'utf8', timeout: 15000 }).stdout || '';
  const c = { encoders: q('-encoders'), filters: q('-filters') };
  seen.set(bin, c);
  return c;
}

function has(bin, { encoders = [], filters = [] }) {
  const c = caps(bin);
  return encoders.every((e) => new RegExp(`\\s${e}\\s`).test(c.encoders)) && filters.every((f) => new RegExp(`\\s${f}\\s`).test(c.filters));
}

function which(name) {
  const r = spawnSync('which', [name], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
}

/** Path of an ffmpeg with the given encoders and filters, or throw with a fix. */
export function ffmpegWith(need = {}) {
  const list = [];
  try { list.push(ffmpegPath()); } catch {}
  list.push(process.env.FFMPEG_PATH, which('ffmpeg'), '/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg', '/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg');
  for (const bin of [...new Set(list.filter(Boolean))]) {
    if (fs.existsSync(bin) && has(bin, need)) return bin;
  }
  const what = [...(need.encoders || []), ...(need.filters || [])].join(', ');
  throw new Error(`no ffmpeg with ${what}. Install one with: brew install ffmpeg (or set FFMPEG_PATH)`);
}
