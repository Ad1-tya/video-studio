#!/usr/bin/env node
// music-pick.mjs --type launch --length 30 --mood funky,groovy --brand preamb [--exclude id,id] [--project dir]
// Picks a track from music/library.json by mood, length and brand history. No AI needed.
import path from 'node:path';
import { parseArgs, writeJson, cli } from './lib/json.mjs';
import { loadLibrary, loadUsed, markUsed } from './lib/library.mjs';

const HELP = `usage: music-pick.mjs --type launch --length 30 --mood funky,groovy [--genre funk] --brand preamb [--exclude id,id] [--project dir] [--library file] [--reuse]
  writes <project>/music/track.json with the pick and 3 alternatives; records the use per brand in ~/.video-studio/music/used.json
  a track a brand has used is skipped unless --reuse
  --genre a,b: a hard filter (from the taste file's HARD music rules): only tracks whose genres or tags match one of them;
  none left is an error (then run the music-search worker for that genre)
  fit: 0-1 score of the pick; fits: false when no track in the library matches even one requested mood
  (then run the music-search worker). Tracks that match a mood always rank above tracks that match none.`;

const norm = (s) => String(s).toLowerCase().trim();

export function scoreTrack(t, { moods, type, length }) {
  const have = new Set([...(t.moods || []), ...(t.genres || []), ...(t.tags || [])].map(norm));
  let mood = 0;
  const hits = [];
  for (const m of moods) if (have.has(m) || [...have].some((h) => h.includes(m) || m.includes(h))) { mood++; hits.push(m); }
  const moodScore = moods.length ? mood / moods.length : 0.5;
  let typeScore = 0.5;
  if (type && Array.isArray(t.types) && t.types.length) typeScore = t.types.map(norm).includes(type) ? 1 : 0.2;
  // length: the track should be at least length/1.08 long (cut or stretch), best when 1x to 2.5x longer
  let lenScore = 0;
  const d = t.duration_s;
  if (!d) lenScore = 0.4;
  else if (d >= length * 0.93) lenScore = d <= length * 2.5 ? 1 : Math.max(0.4, 1 - (d - length * 2.5) / (length * 6));
  else lenScore = Math.max(0, 0.5 - (length * 0.93 - d) / length);
  const analysed = t.bpm && t.end_hit_s ? 0.1 : 0;
  const score = moodScore * 0.5 + typeScore * 0.15 + lenScore * 0.3 + analysed;
  return { score, fit: Math.round(Math.min(1, score) * 100) / 100, hits, lenScore };
}

cli(async (argv) => {
  const a = parseArgs(argv, { bool: ['reuse'] });
  const length = Number(a.length || 30);
  const moods = String(a.mood || '').split(',').map(norm).filter(Boolean);
  const exclude = new Set(String(a.exclude || '').split(',').filter(Boolean).map(String));
  const brand = a.brand ? norm(a.brand) : null;
  const genres = String(a.genre || '').split(',').map(norm).filter(Boolean);
  const inGenre = (t) => !genres.length || [...(t.genres || []), ...(t.tags || [])].map(norm).some((g) => genres.some((w) => g.includes(w) || w.includes(g)));
  const lib = loadLibrary(a.library);
  const used = new Set([...(brand ? loadUsed()[brand] || [] : [])]);
  const ok = [];
  let skippedUsed = 0, skippedCid = 0, skippedGenre = 0;
  for (const t of lib) {
    if (exclude.has(String(t.id))) continue;
    if (!inGenre(t)) { skippedGenre++; continue; }
    if (t.content_id === true) { skippedCid++; continue; }
    const usedHere = used.has(String(t.id)) || (brand && (t.used_by || []).map(norm).includes(brand));
    if (usedHere && !a.reuse) { skippedUsed++; continue; }
    ok.push({ t, ...scoreTrack(t, { moods, type: a.type ? norm(a.type) : null, length }) });
  }
  if (!ok.length && genres.length && skippedGenre === lib.length) throw new Error(`no library track in genre ${genres.join(', ')}: run the music-search worker for that genre`);
  if (!ok.length) throw new Error(`no track left in the library (${skippedUsed} already used by ${brand}, ${skippedCid} Content ID registered). Add tracks with the music-search worker or pass --reuse`);
  // a track that matches at least one requested mood beats any track that matches none
  const matches = (x) => (moods.length === 0 || x.hits.length > 0 ? 1 : 0);
  ok.sort((x, y) => matches(y) - matches(x) || y.score - x.score || String(x.t.id).localeCompare(String(y.t.id)));
  const best = ok[0];
  const t = best.t;
  const fits = matches(best) === 1;
  const reason = [
    best.hits.length ? `matches ${best.hits.join(', ')}` : 'closest mood in the library',
    t.duration_s ? `${t.duration_s} s long for a ${length} s video` : null,
    t.bpm ? `${t.bpm} BPM` : null,
    `Content ID checked ${t.content_id_checked || 'not recorded'}`,
  ].filter(Boolean).join('; ');
  const track = {
    id: String(t.id), title: t.title, artist: t.artist, url: t.url,
    file: `music/${t.id}.mp3`,
    preview: null, // music-fetch --options fills `preview` (a playable file in the project) for the pick and each alternative
    content_id_checked: t.content_id_checked || null,
    bpm: t.bpm ?? null, end_hit_s: t.end_hit_s ?? null, duration_s: t.duration_s ?? null,
    reason,
    genre: genres.length ? genres : null,
    fit: best.fit,
    fits,
    moods_matched: best.hits,
    alternatives: ok.slice(1, 4).map((x) => ({ id: String(x.t.id), title: x.t.title, artist: x.t.artist, url: x.t.url, preview: null, bpm: x.t.bpm ?? null, duration_s: x.t.duration_s ?? null, fit: x.fit, moods_matched: x.hits })),
  };
  const proj = path.resolve(a.project || '.');
  const out = path.join(proj, 'music', 'track.json');
  writeJson(out, track);
  markUsed(brand, t.id);
  console.log(`ok music-pick: "${t.title}" by ${t.artist} (${t.id}), fit ${best.fit}, fits ${fits ? 'yes' : 'no'}, ${track.alternatives.length} alternatives -> ${out}`);
}, HELP);
