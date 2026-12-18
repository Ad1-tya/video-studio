#!/usr/bin/env node
// music-fetch.mjs <track id> --project dir : download once to ~/.video-studio/music/<id>.mp3, copy into the project.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, cli } from './lib/json.mjs';
import { studioHome, ensureDir } from './lib/paths.mjs';
import { loadLibrary } from './lib/library.mjs';

const HELP = `usage: music-fetch.mjs <track id> --project dir [--library file]
  uses the library entry's download_url when it has one, otherwise reads the track page for the audio link.
  If the site refuses, drop the MP3 at ~/.video-studio/music/<id>.mp3 yourself and run again.`;
const UA = 'Mozilla/5.0 (compatible; video-studio)';

async function getBuf(url, opts = {}) {
  const res = await fetch(url, { headers: { 'user-agent': UA, ...(opts.headers || {}) }, redirect: 'follow' });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

cli(async (argv) => {
  const a = parseArgs(argv);
  const id = a._[0];
  if (!id) throw new Error('missing track id');
  const proj = path.resolve(a.project || '.');
  const cacheDir = ensureDir(path.join(studioHome(), 'music'));
  const cached = path.join(cacheDir, `${id}.mp3`);
  let how = 'cached';
  if (!fs.existsSync(cached)) {
    const t = loadLibrary(a.library).find((x) => String(x.id) === String(id));
    if (!t) throw new Error(`track ${id} is not in the library`);
    let url = t.download_url || t.file_url;
    if (!url) {
      if (!t.url) throw new Error(`track ${id} has no link`);
      let html;
      try { html = (await getBuf(t.url)).toString('utf8'); } catch (e) { throw new Error(`could not open ${t.url} (${e.message}). Download it in a browser and save it as ${cached}`); }
      const m = html.match(/https:\/\/cdn\.pixabay\.com\/[^"'\\\s]+\.mp3[^"'\\\s]*/);
      if (!m) throw new Error(`no audio link on ${t.url}. Download it in a browser and save it as ${cached}`);
      url = m[0].replace(/&amp;/g, '&');
    }
    const buf = await getBuf(url);
    if (buf.length < 20000) throw new Error(`download too small (${buf.length} bytes), not an audio file`);
    const tmp = cached + '.part';
    fs.writeFileSync(tmp, buf);
    fs.renameSync(tmp, cached);
    how = 'downloaded';
  }
  const dest = path.join(proj, 'music', `${id}.mp3`);
  ensureDir(path.dirname(dest));
  fs.copyFileSync(cached, dest);
  console.log(`ok music-fetch: ${id} ${how}, ${(fs.statSync(dest).size / 1e6).toFixed(1)} MB -> ${path.relative(process.cwd(), dest) || dest}`);
}, HELP);
