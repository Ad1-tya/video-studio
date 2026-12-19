import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpDir, rm } from './helpers.mjs';
import { kitNeeds, KIT_VERSION } from '../brand-kit.mjs';

const events = path.resolve(import.meta.dirname, '..', 'events.mjs');
const kit = path.resolve(import.meta.dirname, '..', 'brand-kit.mjs');
const run = (s, ...a) => spawnSync(process.execPath, [s, ...a], { encoding: 'utf8' });

test('script requests: state.json script_requests, upserted by id, timing marks while working', () => {
  const d = tmpDir('sreq');
  try {
    fs.writeFileSync(path.join(d, 'brief.json'), '{}');
    assert.match(run(events, 'script-request', d, 'q1', 'sent', '--text', 'make the ending warmer').stdout, /^ok script-request: q1 sent, 1 open/);
    run(events, 'script-request', d, 'q1', 'working');
    run(events, 'script-request', d, 'q2', 'sent', '--text', 'shorter opening');
    assert.match(run(events, 'script-request', d, 'q1', 'done', '--note', 'Shots 9 and 10: the last line now thanks the reader', '--shots', '9,10').stdout, /^ok script-request: q1 done, 1 open/);
    const st = JSON.parse(fs.readFileSync(path.join(d, 'state.json'), 'utf8')).script_requests;
    assert.deepEqual(st.map((x) => [x.id, x.text, x.status, x.note ?? null, x.shots ?? null]), [['q1', 'make the ending warmer', 'done', 'Shots 9 and 10: the last line now thanks the reader', ['9', '10']], ['q2', 'shorter opening', 'sent', null, null]]);
    assert.ok(st[0].ts);
    assert.match(run(events, 'script-request', d, 'q2', 'lost').stdout, /^error: bad script request status/);
    const t = fs.readFileSync(path.join(d, 'logs', 'timing.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((x) => x.what === 'script-request');
    assert.deepEqual(t.map((x) => `${x.id} ${x.phase}`), ['q1 start', 'q1 end']);
  } finally { rm(d); }
});

test('brand-kit: an approved kit from before site motion and the cast needs a top-up; stamp marks it current', () => {
  assert.deepEqual(kitNeeds({ url: 'aabhusan.com', colors: [] }), { needs: ['site_motion', 'cast_candidates'], url: 'https://aabhusan.com', current: false });
  assert.deepEqual(kitNeeds({ url: 'https://x.test', site_motion: [], cast_candidates: [] }).needs, ['site_motion', 'cast_candidates'], 'empty lists in an old kit were never scanned');
  assert.deepEqual(kitNeeds({ site_motion: [], cast_candidates: [], kit_version: KIT_VERSION }), { needs: [], url: null, current: true }, 'a current kit may have none');
  assert.deepEqual(kitNeeds({ site_motion: [{ id: 'a' }], cast_candidates: [{ id: 'b' }] }).needs, []);
  const d = tmpDir('kit');
  try {
    const f = path.join(d, 'brand.json');
    fs.writeFileSync(f, JSON.stringify({ name: 'A', colors: [{ hex: '#111111' }] }));
    assert.equal(run(kit, 'check', f).stdout.trim(), 'ok brand-kit: needs site_motion,cast_candidates (no url: skip)');
    fs.writeFileSync(f, JSON.stringify({ name: 'A', url: 'a.test', site_motion: [], cast_candidates: [] }));
    assert.match(run(kit, 'check', f).stdout, /needs site_motion,cast_candidates \(url https:\/\/a\.test\)/);
    run(kit, 'stamp', f);
    const b = JSON.parse(fs.readFileSync(f, 'utf8'));
    assert.deepEqual([b.name, b.kit_version], ['A', KIT_VERSION]);
    assert.equal(run(kit, 'check', f).stdout.trim(), 'ok brand-kit: current');
  } finally { rm(d); }
});

test('brief prefill: only the fields the user stated, merged, checked', () => {
  const brief = path.resolve(import.meta.dirname, '..', 'brief.mjs');
  const d = tmpDir('prefill');
  try {
    assert.match(run(brief, 'prefill', d, '--idea', 'a launch for my portfolio', '--url', 'aabhusan.com', '--type', 'launch', '--length', '30s', '--reference', 'https://a.test/v1', '--reference', 'https://a.test/v2').stdout, /^ok brief: prefill idea, url, type, length_s, references/);
    const f = path.join(d, 'answers', 'brief-prefill.json');
    assert.deepEqual(JSON.parse(fs.readFileSync(f, 'utf8')), { idea: 'a launch for my portfolio', url: 'https://aabhusan.com', type: 'launch', length_s: 30, references: ['https://a.test/v1', 'https://a.test/v2'] });
    run(brief, 'prefill', d, '--format', '9x16', '--type', '');
    assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(f, 'utf8'))), ['idea', 'url', 'length_s', 'references', 'format']);
    assert.match(run(brief, 'prefill', d, '--length', 'long').stdout, /^error: --length must be seconds/);
    assert.match(run(brief, 'prefill', d, '--format', 'vertical').stdout, /^error: --format is a ratio/);
  } finally { rm(d); }
});
