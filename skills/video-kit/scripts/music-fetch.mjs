#!/usr/bin/env node
// music-fetch.mjs <track id> --project dir : download once to ~/.video-studio/music/<id>.mp3, copy into the project.
// music-fetch.mjs --options --project dir : the same for the pick and every alternative in music/track.json (`preview`).
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, readJson, writeJson, cli } from './lib/json.mjs';
import { studioHome, ensureDir } from './lib/paths.mjs';
import { loadLibrary } from './lib/library.mjs';

const HELP = `usage: music-fetch.mjs <track id> --project dir [--library file]
       music-fetch.mjs --options --project dir     fetch the pick and every alternative in music/track.json and write
                                                   "preview": "music/<id>.mp3" on each, so all of them can be played
  uses the library entry's download_url when it has one, otherwise reads the track page for the audio link.
  If the site refuses, drop the MP3 at ~/.video-studio/music/<id>.mp3 yourself and run again.`;
const UA = 'Mozilla/5.0 (compatible; video-studio)';

async function getBuf(url, opts = {}) {
  const res = await fetch(url, { headers: { 'user-agent': UA, ...(opts.headers || {}) }, redirect: 'follow' });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/** Download one track to the cache (once) and copy it into <proj>/music/<id>.mp3. Returns { how, dest }. */
async function fetchTrack(id, proj, library) {
  const cacheDir = ensureDir(path.join(studioHome(), 'music'));
  const cached = path.join(cacheDir, `${id}.mp3`);
  let how = 'cached';
  if (!fs.existsSync(cached)) {
    const t = loadLibrary(library).find((x) => String(x.id) === String(id));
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
    const tmp = `${cached}.${process.pid}.part`;
    fs.writeFileSync(tmp, buf);
    fs.renameSync(tmp, cached);
    how = 'downloaded';
  }
  const dest = path.join(proj, 'music', `${id}.mp3`);
  ensureDir(path.dirname(dest));
  fs.copyFileSync(cached, dest);
  return { how, dest };
}

cli(async (argv) => {
  const a = parseArgs(argv, { bool: ['options'] });
  const proj = path.resolve(a.project || '.');
  // --options: every track offered on the brand page can be played. Fetches the pick and each alternative in
  // <proj>/music/track.json (in parallel) and writes `preview` (a path in the project, e.g. "music/123.mp3") on each.
  if (a.options) {
    const file = path.join(proj, 'music', 'track.json');
    const track = readJson(file);
    const all = [track, ...(track.alternatives ?? [])];
    const res = await Promise.all(all.map(async (t) => {
      try { await fetchTrack(t.id, proj, a.library); t.preview = `music/${t.id}.mp3`; delete t.preview_error; return true; }
      catch (e) { t.preview = null; t.preview_error = String(e.message || e).split('\n')[0]; return false; }
    }));
    writeJson(file, track);
    if (!res[0]) throw new Error(`music-fetch: ${track.preview_error}`);
    console.log(`ok music-fetch: ${res.filter(Boolean).length} of ${all.length} tracks playable (preview) -> ${file}`);
    return;
  }
  const id = a._[0];
  if (!id) throw new Error('missing track id');
  const { how, dest } = await fetchTrack(id, proj, a.library);
  // keep track.json's preview in step when this track is the pick or one of its alternatives
  const file = path.join(proj, 'music', 'track.json');
  const track = readJson(file, null);
  if (track) { for (const t of [track, ...(track.alternatives ?? [])]) if (String(t.id) === String(id)) t.preview = `music/${id}.mp3`; writeJson(file, track); }
  console.log(`ok music-fetch: ${id} ${how}, ${(fs.statSync(dest).size / 1e6).toFixed(1)} MB -> ${path.relative(process.cwd(), dest) || dest}`);
}, HELP);
