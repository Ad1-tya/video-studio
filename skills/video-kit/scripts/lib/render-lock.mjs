// One render at a time per project: render.mjs (a cut, stills, pre-rendered segments) takes P/out/.render.lock and
// a second one waits for it instead of rendering alongside (two renders at once halve each other's speed and can
// write the same segment). The lock names its process; a lock whose process is gone, or older than 2 hours, is stale
// and taken over.
import fs from 'node:fs';
import path from 'node:path';

const file = (dir) => path.join(dir, 'out', '.render.lock');
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

/** Who holds the lock: { pid, reason, since } or null (none, or stale). */
export function lockHolder(dir) {
  let h;
  try { h = JSON.parse(fs.readFileSync(file(dir), 'utf8')); } catch { return null; }
  if (!h?.pid || !alive(h.pid) || Date.now() - Date.parse(h.since) > 2 * 3600e3) return null;
  return h;
}

/** Take the lock, waiting up to timeoutMs for another render to finish. Returns release(). Throws on timeout. */
export async function acquireRenderLock(dir, { reason = '', timeoutMs = 20 * 60e3, pollMs = 1000, onWait } = {}) {
  const f = file(dir);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const until = Date.now() + timeoutMs;
  let told = false;
  for (;;) {
    try {
      fs.writeFileSync(f, JSON.stringify({ pid: process.pid, reason, since: new Date().toISOString() }), { flag: 'wx' });
      return () => { try { if (JSON.parse(fs.readFileSync(f, 'utf8')).pid === process.pid) fs.rmSync(f, { force: true }); } catch {} };
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      const h = lockHolder(dir);
      if (!h) { fs.rmSync(f, { force: true }); continue; } // stale: take it over
      if (h.pid === process.pid) throw new Error('this process already holds the render lock');
      if (Date.now() >= until) throw new Error(`another render is still running (${h.reason || `pid ${h.pid}`}, since ${String(h.since).slice(11, 19)})`);
      if (!told && onWait) { told = true; onWait(h); }
      await new Promise((r) => setTimeout(r, pollMs));
    }
  }
}
