// Shared paths. Per-machine state lives in ~/.video-studio (override: $VIDEO_STUDIO_HOME).
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export function studioHome() {
  return process.env.VIDEO_STUDIO_HOME || path.join(os.homedir(), '.video-studio');
}
export function kitDir() {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
}
export function ensureDir(d) {
  fs.mkdirSync(d, { recursive: true });
  return d;
}
/** Resolve a project argument: an existing dir, or Projects/<slug> under cwd. */
export function projectDir(p) {
  if (!p) throw new Error('missing project');
  const abs = path.resolve(p);
  if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) return abs;
  const alt = path.resolve('Projects', p);
  if (fs.existsSync(alt)) return alt;
  return abs; // callers may create it
}
export const toolsFile = () => path.join(studioHome(), 'tools.json');
/** True when the file at `url` is the script node was started with. Follows symlinks: skills are often linked in. */
export function isMain(url) {
  try {
    return !!process.argv[1] && fs.realpathSync(fileURLToPath(url)) === fs.realpathSync(path.resolve(process.argv[1]));
  } catch {
    return false;
  }
}
