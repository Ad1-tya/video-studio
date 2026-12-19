import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpDir, rm } from './helpers.mjs';
import { check, checkLine, apply, swapSkill, isDevCheckout, planCopies, readVersion } from '../update.mjs';

const w = (f, s = 'x') => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
const rd = (f) => fs.readFileSync(f, 'utf8');
const ok = (v) => async () => ({ status: 200, body: v + '\n' });

/** An install: root/{start/SKILL.md, video-kit/VERSION} */
function install(root, version, extra = {}) {
  w(path.join(root, 'start', 'SKILL.md'), 'old start');
  w(path.join(root, 'video-kit', 'VERSION'), version + '\n');
  for (const [f, s] of Object.entries(extra)) w(path.join(root, f), s);
}
/** What the download holds */
function fakeDownload(files, version) {
  return {
    download: async (url, dest) => { assert.match(url, /^https:\/\/codeload\.github\.com\/.+\/tar\.gz\/refs\/heads\/main$/); w(dest, 'tgz'); },
    extract: (file, dir) => {
      const top = path.join(dir, 'video-studio-main');
      w(path.join(top, 'skills', 'video-kit', 'VERSION'), version + '\n');
      w(path.join(top, 'skills', 'start', 'SKILL.md'), 'new start');
      for (const [f, s] of Object.entries(files)) w(path.join(top, 'skills', f), s);
    },
  };
}

test('check: current, behind, offline, timeout, http error, bad body', async () => {
  const d = tmpDir('upd');
  try {
    const skills = path.join(d, 'skills');
    install(skills, '2026.12.19-3');
    const c = (fetch, extra = {}) => check({ skills, fetch, isDev: () => false, settings: {}, ...extra });
    assert.equal(checkLine(await c(ok('2026.12.19-3'))), 'ok update: current 2026.12.19-3');
    assert.equal(checkLine(await c(ok('2026.12.20-1'))), 'update: 2026.12.19-3 -> 2026.12.20-1');
    assert.equal(checkLine(await c(async () => { throw new Error('getaddrinfo ENOTFOUND'); })), 'ok update: skipped (offline)');
    assert.equal(checkLine(await c(async () => { throw new Error('timeout'); })), 'ok update: skipped (timeout)');
    assert.equal(checkLine(await c(async () => ({ status: 404, body: 'nope' }))), 'ok update: skipped (HTTP 404)');
    assert.match(checkLine(await c(ok('<html>error page</html>'))), /skipped/);
    let url;
    await c(async (u) => { url = u; return { status: 200, body: 'x' }; }, { repo: 'a/b', branch: 'dev' });
    assert.match(url, /^https:\/\/raw\.githubusercontent\.com\/a\/b\/dev\/skills\/video-kit\/VERSION\?t=\d+$/);
    assert.equal(readVersion(path.join(d, 'nothing')), '0');
  } finally { rm(d); }
});

test('check: dev checkout and auto_update false never fetch', async () => {
  const d = tmpDir('upd');
  try {
    const repo = path.join(d, 'repo');
    fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
    install(path.join(repo, 'skills'), '1');
    const boom = async () => { throw new Error('must not fetch'); };
    assert.equal(checkLine(await check({ skills: path.join(repo, 'skills'), fetch: boom, settings: {} })), 'ok update: skipped (dev checkout)');
    const inst = path.join(d, 'plain', 'skills');
    install(inst, '1');
    assert.equal(checkLine(await check({ skills: inst, fetch: boom, settings: { auto_update: false }, isDev: () => false })), 'ok update: skipped (auto_update is off)');
    // .git three levels up counts, one inside a project's .claude/skills does not
    fs.mkdirSync(path.join(d, 'a', '.git'), { recursive: true });
    assert.equal(isDevCheckout(path.join(d, 'a', 'b', 'skills'), '/nonexistent-home'), true);
    fs.mkdirSync(path.join(d, 'proj', '.git'), { recursive: true });
    assert.equal(isDevCheckout(path.join(d, 'proj', '.claude', 'skills'), '/nonexistent-home'), false);
    assert.equal(isDevCheckout(path.join(d, 'plain', 'skills'), '/nonexistent-home'), false);
  } finally { rm(d); }
});

test('swapSkill keeps node_modules and .nosync, replaces changed, drops deleted, keeps extra music', () => {
  const d = tmpDir('upd');
  try {
    const old = path.join(d, 'skills', 'video-kit');
    const nu = path.join(d, 'new');
    w(path.join(old, 'a.txt'), 'old'); w(path.join(old, 'gone.txt'), 'bye');
    w(path.join(old, 'engine', 'node_modules', 'pkg', 'i.js'), 'dep');
    w(path.join(old, 'engine', 'cache.nosync', 'blob'), 'blob');
    w(path.join(old, 'music', 'mine.mp3'), 'mine'); w(path.join(old, 'music', 'shared.mp3'), 'oldshared');
    w(path.join(nu, 'a.txt'), 'new'); w(path.join(nu, 'engine', 'package.json'), '{}');
    w(path.join(nu, 'music', 'shared.mp3'), 'newshared');
    swapSkill(old, nu, { keepMissing: ['music'] });
    assert.equal(rd(path.join(old, 'a.txt')), 'new');
    assert.ok(!fs.existsSync(path.join(old, 'gone.txt')));
    assert.equal(rd(path.join(old, 'engine', 'node_modules', 'pkg', 'i.js')), 'dep');
    assert.equal(rd(path.join(old, 'engine', 'cache.nosync', 'blob')), 'blob');
    assert.ok(fs.existsSync(path.join(old, 'engine', 'package.json')));
    assert.equal(rd(path.join(old, 'music', 'mine.mp3')), 'mine');
    assert.equal(rd(path.join(old, 'music', 'shared.mp3')), 'newshared');
    assert.deepEqual(fs.readdirSync(path.join(d, 'skills')), ['video-kit']); // no staging or .old leftovers
  } finally { rm(d); }
});

test('swapSkill failure restores the old folder, kept folders included', () => {
  const d = tmpDir('upd');
  try {
    const old = path.join(d, 'skills', 'video-kit');
    w(path.join(old, 'a.txt'), 'old'); w(path.join(old, 'node_modules', 'p', 'i.js'), 'dep');
    const nu = path.join(d, 'new'); w(path.join(nu, 'a.txt'), 'new');
    assert.throws(() => swapSkill(old, nu, { beforeCommit() { throw new Error('disk full'); } }), /disk full/);
    assert.equal(rd(path.join(old, 'a.txt')), 'old');
    assert.equal(rd(path.join(old, 'node_modules', 'p', 'i.js')), 'dep');
    assert.deepEqual(fs.readdirSync(path.join(d, 'skills')), ['video-kit']);
  } finally { rm(d); }
});

test('swapSkill updates a symlinked skill folder through the link', { skip: process.platform === 'win32' }, () => {
  const d = tmpDir('upd');
  try {
    const target = path.join(d, 'agents', 'start');
    w(path.join(target, 'SKILL.md'), 'old');
    const links = path.join(d, 'claude'); fs.mkdirSync(links);
    fs.symlinkSync(target, path.join(links, 'start'));
    const nu = path.join(d, 'new'); w(path.join(nu, 'SKILL.md'), 'new');
    swapSkill(path.join(links, 'start'), nu);
    assert.ok(fs.lstatSync(path.join(links, 'start')).isSymbolicLink());
    assert.equal(rd(path.join(target, 'SKILL.md')), 'new');
  } finally { rm(d); }
});

test('apply updates skills and other stale copies, then auto reports', async () => {
  const d = tmpDir('upd');
  try {
    const skills = path.join(d, 'agents', 'skills');
    install(skills, 'old1', { 'start/node_modules/x/i.js': 'dep', 'video-kit/music/mine.mp3': 'm', 'extra-skill/SKILL.md': 'keep me' });
    const other = path.join(d, 'proj', '.claude', 'skills');
    install(other, 'old0');
    const same = path.join(d, 'home', '.claude', 'skills'); // links into skills: must not be updated twice
    fs.mkdirSync(same, { recursive: true });
    if (process.platform !== 'win32') for (const n of ['start', 'video-kit']) fs.symlinkSync(path.join(skills, n), path.join(same, n));
    const fresh = path.join(d, 'fresh', '.agents', 'skills'); install(fresh, 'new1'); // already current
    const r = await apply({
      skills: fs.realpathSync(skills), isDev: () => false, settings: {}, fetch: ok('new1'),
      otherDirs: [same, other, fresh, path.join(d, 'missing')],
      ...fakeDownload({ 'video-kit/scripts/x.mjs': 'x' }, 'new1'),
    });
    assert.match(r.line, /^ok update: old1 -> new1 \(2 skills, also .*proj\/\.claude\/skills\)$/, r.line);
    assert.equal(r.reread, path.join(fs.realpathSync(skills), 'start', 'SKILL.md'));
    assert.equal(rd(path.join(skills, 'start', 'SKILL.md')), 'new start');
    assert.equal(rd(path.join(skills, 'start', 'node_modules', 'x', 'i.js')), 'dep');
    assert.equal(rd(path.join(skills, 'video-kit', 'music', 'mine.mp3')), 'm');
    assert.equal(rd(path.join(skills, 'extra-skill', 'SKILL.md')), 'keep me');
    assert.equal(readVersion(other), 'new1');
    assert.equal(rd(path.join(fresh, 'start', 'SKILL.md')), 'old start');
  } finally { rm(d); }
});

test('apply: nothing to do, failure and offline never throw', async () => {
  const d = tmpDir('upd');
  try {
    const skills = path.join(d, 's');
    install(skills, 'v1');
    const base = { skills, isDev: () => false, settings: {}, otherDirs: [] };
    assert.equal((await apply({ ...base, fetch: ok('v1') })).line, 'ok update: current v1');
    assert.equal((await apply({ ...base, fetch: async () => { throw new Error('ENOTFOUND'); } })).line, 'ok update: skipped (offline)');
    const bad = await apply({ ...base, fetch: ok('v2'), download: async () => { throw new Error('HTTP 500'); } });
    assert.equal(bad.line, 'ok update: failed (HTTP 500), still on v1');
    const hurt = await apply({ ...base, fetch: ok('v2'), ...fakeDownload({}, 'v2'), beforeCommit() { throw new Error('boom'); } });
    assert.equal(hurt.line, 'ok update: failed (boom), still on v1');
    assert.equal(rd(path.join(skills, 'start', 'SKILL.md')), 'old start');
    assert.equal(readVersion(skills), 'v1');
  } finally { rm(d); }
});

test('planCopies skips itself, dev checkouts and current copies', () => {
  const d = tmpDir('upd');
  try {
    const a = path.join(d, 'a'); install(a, 'old');
    const b = path.join(d, 'b'); install(b, 'new');
    const c = path.join(d, 'c'); install(c, 'old');
    const self = path.join(d, 'self'); install(self, 'old');
    const isDev = (r) => r === fs.realpathSync(c);
    const plan = planCopies({ newVersion: 'new', skills: fs.realpathSync(self), dirs: [a, a, b, c, self], isDev });
    assert.deepEqual(plan.map((p) => p.root), [fs.realpathSync(a)]);
  } finally { rm(d); }
});

test('cli: --help does nothing, check in a dev checkout says skipped', () => {
  const script = path.resolve(import.meta.dirname, '..', 'update.mjs');
  const h = spawnSync('node', [script, '--help'], { encoding: 'utf8' });
  assert.match(h.stdout, /usage: update\.mjs/);
  const home = tmpDir('upd');
  try {
    fs.mkdirSync(path.join(home, '.git'), { recursive: true });
    w(path.join(home, 'skills', 'video-kit', 'scripts', 'update.mjs'), fs.readFileSync(script, 'utf8'));
    fs.cpSync(path.join(path.dirname(script), 'lib'), path.join(home, 'skills', 'video-kit', 'scripts', 'lib'), { recursive: true });
    const r = spawnSync('node', [path.join(home, 'skills', 'video-kit', 'scripts', 'update.mjs'), 'check'], { encoding: 'utf8' });
    assert.equal(r.status, 0);
    assert.equal(r.stdout.trim(), 'ok update: skipped (dev checkout)');
  } finally { rm(home); }
});
