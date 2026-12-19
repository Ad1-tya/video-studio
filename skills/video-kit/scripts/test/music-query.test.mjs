import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpDir, rm } from './helpers.mjs';
import { queryWords, queryScore, queryPicks } from '../music-pick.mjs';

const pick = path.resolve(import.meta.dirname, '..', 'music-pick.mjs');
const events = path.resolve(import.meta.dirname, '..', 'events.mjs');
const LIB = [
  { id: 'a', title: 'Funky One', artist: 'X', duration_s: 60, moods: ['Energetic', 'Groovy'], genres: ['Funk'], content_id: false },
  { id: 'b', title: 'Rainy Piano', artist: 'Y', duration_s: 90, moods: ['Dreamy', 'Calm'], genres: ['Lo-fi'], content_id: false },
  { id: 'c', title: 'Soft Keys', artist: 'Z', duration_s: 80, moods: ['Calm'], genres: ['Piano'], content_id: true },
  { id: 'd', title: 'Night Drive', artist: 'W', duration_s: 20, moods: ['Dreamy'], genres: ['Synthwave'], content_id: false },
  { id: 'e', title: 'Mellow Lofi Beat', artist: 'V', duration_s: 120, moods: ['Relaxed'], genres: ['Lo-fi', 'Hip-hop'], content_id: false },
];

test('queryWords and queryScore: the user\'s words against moods, genres, tags and title', () => {
  assert.deepEqual(queryWords('I want something dreamy lo-fi with soft pianos'), ['dreamy', 'lofi', 'soft', 'piano']);
  const s = queryScore(LIB[1], 'dreamy lo-fi piano');
  assert.deepEqual(s.hits, ['dreamy', 'lofi', 'piano']);
  assert.ok(s.score > queryScore(LIB[4], 'dreamy lo-fi piano').score);
  assert.deepEqual(queryScore(LIB[0], 'the music please'), { score: 0, hits: [] });
  // best first, Content ID and already offered tracks left out, only tracks with a matching word
  assert.deepEqual(queryPicks(LIB, 'dreamy lofi piano', { exclude: new Set(['e']) }).map((x) => x.t.id), ['b', 'd']);
  assert.deepEqual(queryPicks(LIB, 'dreamy lofi', { max: 1 }).map((x) => x.t.id), ['b']);
});

test('music-pick --query appends up to 3 new library tracks to the offered ones and keeps the pick', () => {
  const proj = tmpDir('mq'), home = tmpDir('mqhome');
  try {
    const lib = path.join(home, 'lib.json');
    fs.writeFileSync(lib, JSON.stringify(LIB));
    fs.mkdirSync(path.join(proj, 'music'), { recursive: true });
    fs.writeFileSync(path.join(proj, 'music', 'track.json'), JSON.stringify({ id: 'a', title: 'Funky One', alternatives: [{ id: 'b', title: 'Rainy Piano' }] }));
    const r = spawnSync(process.execPath, [pick, '--query', 'dreamy lo-fi', '--project', proj, '--library', lib], { encoding: 'utf8', env: { ...process.env, VIDEO_STUDIO_HOME: home } });
    assert.match(r.stdout, /^ok music-pick: added 2 \(e,d\)|^ok music-pick: added 2 \(d,e\)/, r.stdout);
    const t = JSON.parse(fs.readFileSync(path.join(proj, 'music', 'track.json'), 'utf8'));
    assert.equal(t.id, 'a');
    assert.deepEqual(t.alternatives.filter((x) => x.source === 'query').map((x) => [x.query, x.preview]), [['dreamy lo-fi', null], ['dreamy lo-fi', null]]);
    const again = spawnSync(process.execPath, [pick, '--query', 'dreamy lo-fi', '--project', proj, '--library', lib], { encoding: 'utf8' });
    assert.match(again.stdout, /^ok music-pick: added 0/);
  } finally { rm(proj); rm(home); }
});

test('events.mjs music-search writes state.json music_search at each stage, with timing marks', () => {
  const d = tmpDir('msearch');
  try {
    fs.writeFileSync(path.join(d, 'brief.json'), '{}');
    const sh = (...a) => spawnSync(process.execPath, [events, 'music-search', d, ...a], { encoding: 'utf8' });
    assert.match(sh('m1', 'searching', '--query', 'dreamy lo-fi', '--added', 'b,e').stdout, /^ok music-search: m1 searching, 2 added/);
    sh('m1', 'done', '--added', 'px1,px2');
    let st = JSON.parse(fs.readFileSync(path.join(d, 'state.json'), 'utf8')).music_search;
    assert.deepEqual([st.id, st.query, st.status, st.added], ['m1', 'dreamy lo-fi', 'done', ['b', 'e', 'px1', 'px2']]);
    sh('m2', 'none', '--query', 'tuvan throat singing', '--note', 'nothing without Content ID');
    st = JSON.parse(fs.readFileSync(path.join(d, 'state.json'), 'utf8')).music_search;
    assert.deepEqual([st.id, st.status, st.added, st.note], ['m2', 'none', [], 'nothing without Content ID']);
    assert.match(sh('m2', 'lost').stdout, /^error: bad music search status/);
    const t = fs.readFileSync(path.join(d, 'logs', 'timing.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((x) => x.what === 'music');
    assert.deepEqual(t.map((x) => `${x.id} ${x.phase}`), ['search-m1 start', 'search-m1 end', 'search-m2 start', 'search-m2 end']);
  } finally { rm(d); }
});
