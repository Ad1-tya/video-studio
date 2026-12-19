#!/usr/bin/env node
// update.mjs: keep the installed studio skills on the latest `main`. An install is a snapshot; this refreshes it.
// check = compare VERSION with GitHub, apply = replace the installed skill folders, auto (default) = both.
// Never stops a video: every problem ends as an "ok update: ..." line and exit 0. Never touches a git working copy.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import https from 'node:https';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseArgs, cli } from './lib/json.mjs';
import { isMain } from './lib/paths.mjs';
import { readSettings } from './lib/settings.mjs';

const HELP = `usage: update.mjs [check|apply|auto] [--repo designbyhalf/video-studio] [--branch main] [--timeout 4]
  check  compare skills/video-kit/VERSION here with the one on GitHub; prints one line:
         "ok update: current <v>" | "update: <local> -> <remote>" | "ok update: skipped (<why>)"
  apply  when behind: download the branch, swap every skill folder in (node_modules, .nosync folders and extra
         video-kit/music files are kept), then refresh other installed copies of the start skill with another VERSION
  auto   check, then apply if needed (default); prints "reread: <SKILL.md>" before the status line after an update
  Skips offline, on a dev checkout (.git next to the skills folder), and when ~/.video-studio/settings.json has auto_update: false.
  Always exits 0.`;

const here = fileURLToPath(import.meta.url);
/** The folder that holds the installed skills (real path: symlinks resolved). */
export function skillsRoot(file = here) {
  return fs.realpathSync(path.resolve(path.dirname(file), '..', '..'));
}

const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const exists = (p) => { try { fs.lstatSync(p); return true; } catch { return false; } };
const real = (p) => { try { return fs.realpathSync(p); } catch { return null; } };

export function readVersion(skills) {
  try { return fs.readFileSync(path.join(skills, 'video-kit', 'VERSION'), 'utf8').split('\n')[0].trim() || '0'; } catch { return '0'; }
}
/** Plain inequality: main is the truth, so a different VERSION means update. */
export const differs = (a, b) => String(a).trim() !== String(b).trim();

/** True when `skills` sits in a git working copy: .git at skills/.. or up to 3 levels above. A project's own repo
 *  around .claude/skills or .agents/skills (and the home folder) does not count: that is an install, not a checkout. */
export function isDevCheckout(skills, home = os.homedir()) {
  let d = path.resolve(skills, '..');
  const installed = ['.claude', '.agents'].includes(path.basename(d));
  if (exists(path.join(d, '.git'))) return true;
  if (installed) return false;
  for (let i = 0; i < 2; i++) {
    const up = path.dirname(d);
    if (up === d || up === path.resolve(home)) break;
    d = up;
    if (exists(path.join(d, '.git'))) return true;
  }
  return false;
}

const isKept = (name) => name === 'node_modules' || name.endsWith('.nosync');
/** Relative paths of node_modules / .nosync entries anywhere inside dir (not descending into them). */
function keptEntries(dir, rel = '') {
  const out = [];
  let list = [];
  try { list = fs.readdirSync(path.join(dir, rel), { withFileTypes: true }); } catch { return out; }
  for (const e of list) {
    const r = path.join(rel, e.name);
    if (isKept(e.name)) out.push(r);
    else if (e.isDirectory()) out.push(...keptEntries(dir, r));
  }
  return out;
}
/** Files under dir/sub (relative to dir) */
function filesUnder(dir, sub) {
  const out = [];
  const walk = (r) => {
    let list = [];
    try { list = fs.readdirSync(path.join(dir, r), { withFileTypes: true }); } catch { return; }
    for (const e of list) { const p = path.join(r, e.name); if (e.isDirectory()) walk(p); else out.push(p); }
  };
  walk(sub);
  return out;
}
const rmrf = (p) => fs.rmSync(p, { recursive: true, force: true });

/** Replace the skill folder oldDir with the contents of newDir, crash-safe: copy to <old>.new-<pid>, move the
 *  machine data across (node_modules, *.nosync, and files of `keepMissing` folders that the new one lacks), then
 *  rename old aside and new into place. A symlinked oldDir is updated through the link. On failure the old folder
 *  is restored. opts: { keepMissing: ['music'], beforeCommit() (test hook) }. */
export function swapSkill(oldDir, newDir, opts = {}) {
  const target = exists(oldDir) ? (real(oldDir) || oldDir) : oldDir;
  const parent = path.dirname(target);
  const name = path.basename(target);
  const staging = path.join(parent, `${name}.new-${process.pid}`);
  const aside = path.join(parent, `.old-${name}-${process.pid}`);
  const hadOld = isDir(target);
  const moved = []; // [from, to] renames of kept entries, undone on failure
  let swapped = false;
  try {
    rmrf(staging);
    fs.cpSync(newDir, staging, { recursive: true });
    if (hadOld) {
      for (const sub of opts.keepMissing ?? []) {
        for (const f of filesUnder(target, sub)) {
          if (exists(path.join(staging, f))) continue;
          fs.mkdirSync(path.dirname(path.join(staging, f)), { recursive: true });
          fs.copyFileSync(path.join(target, f), path.join(staging, f));
        }
      }
      for (const r of keptEntries(target)) {
        const to = path.join(staging, r);
        if (exists(to)) continue;
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.renameSync(path.join(target, r), to);
        moved.push([path.join(target, r), to]);
      }
    }
    opts.beforeCommit?.();
    if (hadOld) fs.renameSync(target, aside);
    swapped = hadOld;
    fs.renameSync(staging, target);
    swapped = false;
    if (hadOld) { try { rmrf(aside); } catch { /* leftover hidden folder is harmless */ } }
    return target;
  } catch (e) {
    try {
      if (swapped && !exists(target) && exists(aside)) fs.renameSync(aside, target);
      for (const [from, to] of moved.reverse()) {
        if (exists(to) && !exists(from)) fs.renameSync(to, from);
      }
      rmrf(staging);
    } catch { /* best effort */ }
    throw e;
  }
}

/** Which other installed copies need the new version: [{ root, version }] (real paths, deduplicated). */
export function planCopies({ newVersion, skills, dirs, isDev = isDevCheckout, version = readVersion }) {
  const seen = new Set([skills]);
  const out = [];
  for (const d of dirs) {
    const kit = real(path.join(d, 'video-kit'));
    if (!kit || !exists(path.join(d, 'start'))) continue;
    const root = path.dirname(kit);
    if (seen.has(root)) continue;
    seen.add(root);
    if (isDev(root)) continue;
    const v = version(root);
    if (differs(v, newVersion)) out.push({ root, version: v });
  }
  return out;
}

// ---- network ----
function getOnce(url, timeoutMs, hops = 0) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => req.destroy(new Error('timeout')), timeoutMs);
    const req = https.get(url, { headers: { 'cache-control': 'no-cache', 'user-agent': 'video-studio-update' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && hops < 6) {
        clearTimeout(timer); res.resume();
        return resolve(getOnce(new URL(res.headers.location, url).href, timeoutMs, hops + 1));
      }
      resolve({ res, timer });
    });
    req.on('error', (e) => { clearTimeout(timer); reject(e); });
  });
}
/** default fetch: -> { status, body } for small text */
export async function fetchText(url, timeoutMs) {
  const { res, timer } = await getOnce(url, timeoutMs);
  const chunks = [];
  try {
    await new Promise((ok, no) => { res.on('data', (c) => chunks.push(c)); res.on('end', ok); res.on('error', no); });
  } finally { clearTimeout(timer); }
  return { status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') };
}
/** default download: url -> file */
export async function downloadFile(url, dest, timeoutMs) {
  const { res, timer } = await getOnce(url, timeoutMs);
  try {
    if (res.statusCode !== 200) { res.resume(); throw new Error(`HTTP ${res.statusCode}`); }
    await new Promise((ok, no) => { const out = fs.createWriteStream(dest); res.pipe(out); out.on('finish', ok); out.on('error', no); res.on('error', no); });
  } finally { clearTimeout(timer); }
}
function extractTar(file, dir) {
  const r = spawnSync('tar', ['-xzf', file, '-C', dir], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`tar failed: ${(r.stderr || r.error?.message || '').split('\n')[0]}`);
}

const VERSION_RE = /^[\w.+-]{1,40}$/;
/** check -> { state: 'current'|'behind'|'skipped', local, remote?, why? } */
export async function check(o = {}) {
  const skills = o.skills ?? skillsRoot();
  const settings = o.settings ?? readSettings();
  const local = readVersion(skills);
  if (settings.auto_update === false) return { state: 'skipped', why: 'auto_update is off', local };
  if ((o.isDev ?? isDevCheckout)(skills)) return { state: 'skipped', why: 'dev checkout', local };
  const repo = o.repo ?? 'designbyhalf/video-studio';
  const branch = o.branch ?? 'main';
  // a changing query string keeps raw.githubusercontent.com's ~5 min edge cache from hiding a fresh push
  const url = `https://raw.githubusercontent.com/${repo}/${branch}/skills/video-kit/VERSION?t=${Date.now()}`;
  try {
    const r = await (o.fetch ?? fetchText)(url, (o.timeout ?? 4) * 1000);
    if (r.status !== 200) return { state: 'skipped', why: `HTTP ${r.status}`, local };
    const remote = String(r.body).split('\n')[0].trim();
    if (!VERSION_RE.test(remote)) return { state: 'skipped', why: 'unreadable remote VERSION', local };
    return differs(local, remote) ? { state: 'behind', local, remote } : { state: 'current', local, remote };
  } catch (e) {
    return { state: 'skipped', why: /timeout/i.test(e.message) ? 'timeout' : 'offline', local };
  }
}
export const checkLine = (c) => c.state === 'current' ? `ok update: current ${c.local}` : c.state === 'behind' ? `update: ${c.local} -> ${c.remote}` : `ok update: skipped (${c.why})`;

/** apply -> { line, reread? }. Never throws. */
export async function apply(o = {}) {
  const skills = o.skills ?? skillsRoot();
  const c = o.checked ?? await check({ ...o, skills });
  if (c.state !== 'behind') return { line: checkLine(c) };
  const repo = o.repo ?? 'designbyhalf/video-studio';
  const branch = o.branch ?? 'main';
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'video-studio-update-'));
  try {
    const tgz = path.join(tmp, 'src.tgz');
    const ex = path.join(tmp, 'x');
    fs.mkdirSync(ex);
    await (o.download ?? downloadFile)(`https://codeload.github.com/${repo}/tar.gz/refs/heads/${branch}`, tgz, Math.max(30, (o.timeout ?? 4) * 10) * 1000);
    (o.extract ?? extractTar)(tgz, ex);
    const top = fs.readdirSync(ex).map((n) => path.join(ex, n)).find((p) => isDir(path.join(p, 'skills')));
    if (!top) throw new Error('no skills folder in the download');
    const src = path.join(top, 'skills');
    const names = fs.readdirSync(src).filter((n) => !n.startsWith('.') && isDir(path.join(src, n)));
    if (!names.includes('video-kit')) throw new Error('download has no video-kit');
    const newVersion = readVersion(src) !== '0' ? readVersion(src) : c.remote;
    const roots = [{ root: skills, version: c.local }, ...planCopies({
      newVersion, skills, isDev: o.isDev ?? isDevCheckout,
      dirs: o.otherDirs ?? [path.join(os.homedir(), '.claude', 'skills'), path.join(os.homedir(), '.agents', 'skills'), path.join(process.cwd(), '.claude', 'skills'), path.join(process.cwd(), '.agents', 'skills')],
    })];
    const done = [];
    for (const { root } of roots) {
      try {
        for (const n of names) swapSkill(path.join(root, n), path.join(src, n), { keepMissing: n === 'video-kit' ? ['music'] : [], beforeCommit: o.beforeCommit });
        done.push(root);
      } catch (e) {
        // swapSkill restored the folder that failed; an earlier skill of this root may already be new, which is harmless
        if (root === skills) throw e;
      }
    }
    const also = done.filter((r) => r !== skills);
    const line = `ok update: ${c.local} -> ${newVersion} (${names.length} skills${also.map((p) => `, also ${p}`).join('')})`;
    return { line, reread: path.join(skills, 'start', 'SKILL.md') };
  } catch (e) {
    return { line: `ok update: failed (${String(e.message || e).split('\n')[0]}), still on ${c.local}` };
  } finally {
    try { rmrf(tmp); } catch { /* temp folder */ }
  }
}

export async function main(argv) {
  const a = parseArgs(argv);
  const cmd = a._[0] ?? 'auto';
  if (!['check', 'apply', 'auto'].includes(cmd)) throw new Error(`unknown command ${cmd}`);
  const o = { repo: a.repo, branch: a.branch, timeout: a.timeout != null ? Number(a.timeout) : undefined };
  try {
    if (cmd === 'check') console.log(checkLine(await check(o)));
    else {
      const r = await apply(o);
      if (r.reread) console.log(`reread: ${r.reread}`);
      console.log(r.line);
    }
  } catch (e) {
    console.log(`ok update: skipped (${String(e.message || e).split('\n')[0]})`);
  }
}

if (isMain(import.meta.url)) cli(main, HELP);
