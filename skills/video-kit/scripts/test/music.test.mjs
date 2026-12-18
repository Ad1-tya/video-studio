import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
import { spawnSync, spawn } from 'node:child_process';
import { tmpDir, rm } from './helpers.mjs';

const pick = path.resolve(import.meta.dirname, '..', 'music-pick.mjs');
const fetchJs = path.resolve(import.meta.dirname, '..', 'music-fetch.mjs');
const LIB = [
  { id: 'a', title: 'Funky One', artist: 'X', url: 'http://x/a', duration_s: 60, moods: ['Energetic', 'Groovy'], genres: ['Funk'], content_id: false, content_id_checked: '2026-12-18', used_by: [], bpm: 114, end_hit_s: 58 },
  { id: 'b', title: 'Calm Two', artist: 'Y', url: 'http://x/b', duration_s: 90, moods: ['Calm'], genres: ['Ambient'], content_id: false, used_by: [] },
  { id: 'c', title: 'Funky Claimed', artist: 'Z', url: 'http://x/c', duration_s: 60, moods: ['Groovy'], genres: ['Funk'], content_id: true, used_by: [] },
  { id: 'd', title: 'Groove Four', artist: 'W', url: 'http://x/d', duration_s: 75, moods: ['Groovy'], genres: ['Funk'], content_id: false, used_by: ['aster'] },
];

test('music-pick scores by mood, skips Content ID and used tracks, records use', () => {
  const home = tmpDir('home'), proj = tmpDir('proj');
  try {
    const lib = path.join(home, 'lib.json');
    fs.writeFileSync(lib, JSON.stringify(LIB));
    const env = { ...process.env, VIDEO_STUDIO_HOME: home };
    const go = (...x) => spawnSync('node', [pick, '--length', '30', '--mood', 'funky,groovy', '--library', lib, '--project', proj, ...x], { encoding: 'utf8', env });
    const r = go('--brand', 'preamb');
    assert.match(r.stdout, /^ok music-pick: "Funky One"/, r.stdout);
    const t = JSON.parse(fs.readFileSync(path.join(proj, 'music', 'track.json'), 'utf8'));
    assert.equal(t.id, 'a');
    assert.ok(!t.alternatives.some((x) => x.id === 'c'), 'Content ID track must not appear');
    assert.ok(t.alternatives.length >= 1 && t.alternatives.length <= 3);
    const used = JSON.parse(fs.readFileSync(path.join(home, 'music', 'used.json'), 'utf8'));
    assert.deepEqual(used.preamb, ['a']);
    // second pick for the same brand skips a
    assert.equal(JSON.parse((go('--brand', 'preamb'), fs.readFileSync(path.join(proj, 'music', 'track.json'), 'utf8'))).id, 'd');
    // a brand that already used d in the library gets a different one
    const r3 = go('--brand', 'aster', '--exclude', 'a');
    assert.equal(JSON.parse(fs.readFileSync(path.join(proj, 'music', 'track.json'), 'utf8')).id, 'b');
    assert.match(r3.stdout, /^ok/);
  } finally { rm(home); rm(proj); }
});

test('music-fetch downloads once, then uses the cache', async () => {
  const home = tmpDir('homef'), proj = tmpDir('projf');
  const body = Buffer.alloc(40000, 7);
  let hits = 0;
  const srv = http.createServer((q, s) => { hits++; s.writeHead(200, { 'content-type': 'audio/mpeg' }); s.end(body); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const lib = path.join(home, 'lib.json');
    fs.writeFileSync(lib, JSON.stringify([{ id: 'q1', title: 'T', artist: 'A', url: 'http://x', download_url: `http://127.0.0.1:${srv.address().port}/t.mp3` }]));
    const env = { ...process.env, VIDEO_STUDIO_HOME: home };
    const go = () => new Promise((res) => { let o = ''; const p = spawn('node', [fetchJs, 'q1', '--project', proj, '--library', lib], { env }); p.stdout.on('data', (d) => (o += d)); p.on('close', () => res(o)); });
    assert.match(await go(), /^ok music-fetch: q1 downloaded/);
    assert.match(await go(), /^ok music-fetch: q1 cached/);
    assert.equal(hits, 1);
    assert.equal(fs.statSync(path.join(proj, 'music', 'q1.mp3')).size, 40000);
  } finally { srv.close(); rm(home); rm(proj); }
});

test('music-fetch --options makes the pick and every alternative playable (preview)', async () => {
  const home = tmpDir('homeo'), proj = tmpDir('projo');
  const body = Buffer.alloc(40000, 7);
  const srv = http.createServer((q, s) => { if (q.url.includes('bad')) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'content-type': 'audio/mpeg' }); s.end(body); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const u = (n) => `http://127.0.0.1:${srv.address().port}/${n}.mp3`;
    const lib = path.join(home, 'lib.json');
    fs.writeFileSync(lib, JSON.stringify(['p', 'a1', 'bad'].map((id) => ({ id, title: id, artist: 'A', url: 'http://x', download_url: u(id) }))));
    fs.mkdirSync(path.join(proj, 'music'), { recursive: true });
    fs.writeFileSync(path.join(proj, 'music', 'track.json'), JSON.stringify({ id: 'p', title: 'p', preview: null, alternatives: [{ id: 'a1', preview: null }, { id: 'bad', preview: null }] }));
    const out = await new Promise((res) => { let o = ''; const c = spawn('node', [fetchJs, '--options', '--project', proj, '--library', lib], { env: { ...process.env, VIDEO_STUDIO_HOME: home } }); c.stdout.on('data', (d) => (o += d)); c.on('close', () => res(o)); });
    assert.match(out, /^ok music-fetch: 2 of 3 tracks playable/);
    const t = JSON.parse(fs.readFileSync(path.join(proj, 'music', 'track.json'), 'utf8'));
    assert.equal(t.preview, 'music/p.mp3');
    assert.equal(t.alternatives[0].preview, 'music/a1.mp3');
    assert.ok(fs.existsSync(path.join(proj, t.alternatives[0].preview)));
    assert.equal(t.alternatives[1].preview, null);
    assert.ok(t.alternatives[1].preview_error);
  } finally { srv.close(); rm(home); rm(proj); }
});

test('music-pick reports fit and fits, and fits is false when no track matches a requested mood', () => {
  const home = tmpDir('homefit'), proj = tmpDir('projfit');
  try {
    const lib = path.join(home, 'lib.json');
    fs.writeFileSync(lib, JSON.stringify(LIB.filter((t) => t.genres.includes('Funk'))));
    const env = { ...process.env, VIDEO_STUDIO_HOME: home };
    const go = (mood) => spawnSync('node', [pick, '--length', '30', '--mood', mood, '--library', lib, '--project', proj, '--reuse'], { encoding: 'utf8', env });
    const read = () => JSON.parse(fs.readFileSync(path.join(proj, 'music', 'track.json'), 'utf8'));
    const r1 = go('funky,groovy');
    assert.match(r1.stdout, /fit [\d.]+, fits yes/, r1.stdout);
    const t1 = read();
    assert.equal(t1.fits, true);
    assert.ok(t1.fit > 0.5 && t1.fit <= 1, `fit ${t1.fit}`);
    for (const a of t1.alternatives) assert.ok(typeof a.fit === 'number' && a.fit >= 0 && a.fit <= 1);
    const r2 = go('calm,warm,minimal');
    assert.match(r2.stdout, /fits no/, r2.stdout);
    const t2 = read();
    assert.equal(t2.fits, false);
    assert.ok(t2.fit < t1.fit);
    assert.deepEqual(t2.moods_matched, []);
  } finally { rm(home); rm(proj); }
});

test('music-pick ranks a track that matches a mood above one that matches none', () => {
  const home = tmpDir('homerank'), proj = tmpDir('projrank');
  try {
    const lib = path.join(home, 'lib.json');
    // x: no mood match but perfect length and analysed; y: matches "calm" but a poor length
    fs.writeFileSync(lib, JSON.stringify([
      { id: 'x', title: 'X', artist: 'A', url: 'u', duration_s: 40, moods: ['Energetic'], genres: ['Funk'], bpm: 110, end_hit_s: 39 },
      { id: 'y', title: 'Y', artist: 'B', url: 'u', duration_s: 300, moods: ['Calm'], genres: ['Ambient'] },
    ]));
    const r = spawnSync('node', [pick, '--length', '30', '--mood', 'calm,warm', '--library', lib, '--project', proj], { encoding: 'utf8', env: { ...process.env, VIDEO_STUDIO_HOME: home } });
    assert.match(r.stdout, /\(y\).*fits yes/, r.stdout);
  } finally { rm(home); rm(proj); }
});

test('music-pick --genre is a hard filter, and errors when nothing in the library fits it', () => {
  const home = tmpDir('homegenre'), proj = tmpDir('projgenre');
  try {
    const lib = path.join(home, 'lib.json');
    fs.writeFileSync(lib, JSON.stringify(LIB));
    const env = { ...process.env, VIDEO_STUDIO_HOME: home };
    const go = (...x) => spawnSync('node', [pick, '--length', '30', '--library', lib, '--project', proj, '--reuse', ...x], { encoding: 'utf8', env });
    // calm moods would pick the ambient track, but the taste file says funk
    const r = go('--mood', 'calm', '--genre', 'funk');
    assert.match(r.stdout, /^ok music-pick/, r.stdout);
    const t = JSON.parse(fs.readFileSync(path.join(proj, 'music', 'track.json'), 'utf8'));
    assert.notEqual(t.id, 'b');
    assert.ok(t.alternatives.every((x) => x.id !== 'b'), 'no off-genre alternatives');
    assert.deepEqual(t.genre, ['funk']);
    const none = go('--mood', 'calm', '--genre', 'opera');
    assert.equal(none.status, 1);
    assert.match(none.stdout, /^error: no library track in genre opera/);
  } finally { rm(home); rm(proj); }
});
