// The engine bundle's cache key, shared by render.mjs (which builds and caches bundles) and look.mjs (which says
// whether its look will reuse one). A bundle is keyed by the kit's engine source plus the project's custom/ folder
// (every file's content; dot folders are left out), so the same code is bundled once and any change to it is a new
// bundle. ~/.video-studio/bundles/<key>/index.html exists once it is built.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const sha = (s) => crypto.createHash('sha1').update(s).digest('hex');

/** A hash of every file under dir (names and content, or size and mtime), dot files and folders left out, and the
 *  top-level files named in `skip`. */
export function hashDir(dir, withContent = true, skip = []) {
  const h = crypto.createHash('sha1');
  const walk = (d) => {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = path.join(d, e.name);
      if (e.name.startsWith('.')) continue; // dot folders in custom/ (backups, editor files) are not part of the film
      if (d === dir && skip.includes(e.name)) continue;
      if (e.isDirectory()) walk(p);
      else {
        h.update(path.relative(dir, p));
        if (withContent) h.update(fs.readFileSync(p));
        else { const st = fs.statSync(p); h.update(`${st.size}:${st.mtimeMs}`); }
      }
    }
  };
  walk(dir);
  return h.digest('hex');
}

/** The kit engine's own hash: its src/ and package.json. */
export const kitHashOf = (remotionDir) => sha(hashDir(path.join(remotionDir, 'src')) + fs.readFileSync(path.join(remotionDir, 'package.json')));

/** Does the project have custom code (a registry in custom/)? */
export const hasCustomCode = (customDir) => !!customDir && (fs.existsSync(path.join(customDir, 'index.ts')) || fs.existsSync(path.join(customDir, 'index.tsx')));

/** The bundle key: the kit's hash, plus the custom/ folder's when the project has custom code. */
export function bundleKey(remotionDir, customDir, kitHash = kitHashOf(remotionDir)) {
  return kitHash.slice(0, 12) + (hasCustomCode(customDir) ? '-' + hashDir(customDir).slice(0, 8) : '');
}

/** Is the bundle for this key built already (so a render or a look will not bundle again)? */
export const bundleReady = (home, key) => fs.existsSync(path.join(home, 'bundles', key, 'index.html'));
