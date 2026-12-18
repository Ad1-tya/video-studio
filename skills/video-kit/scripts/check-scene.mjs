#!/usr/bin/env node
// check-scene.mjs <project> <scene> [--no-mark] : does P/custom/scenes/<scene>.tsx compile? esbuild only, about a second.
// No bundle, no browser, no render: this is the only check a scene-builder runs. On a pass the scene is marked
// "compiled" on the page's build bar (state.json build.scenes), unless --no-mark.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { parseArgs, readJson, cli } from './lib/json.mjs';
import { isMain, projectDir, studioHome, kitDir } from './lib/paths.mjs';
import { buildScene } from './lib/state.mjs';

const HELP = `usage: check-scene.mjs <project> <scene> [--no-mark]
  compiles <project>/custom/scenes/<scene>.tsx with esbuild (the same settings shots-to-video.mjs uses) and checks it
  has a default export. Prints "ok check-scene: <scene> compiles (<ms> ms)" or "error: check-scene: <what> (<file>:<line>)".
  Also warns about hard-coded colours. Never bundles or renders.`;
const EXT = ['.tsx', '.ts', '.jsx', '.js'];

/** { ok, error?, warnings: [string], ms, checked } for one scene file. `checked` is false when esbuild is not installed yet. */
export function checkScene(file) {
  const t0 = Date.now();
  const src = fs.readFileSync(file, 'utf8');
  const warnings = [];
  if (!/export\s+default\b|export\s*\{[^}]*\bas\s+default\b/.test(src)) return { ok: false, error: 'no default export: the scene component must be the default export', warnings, ms: Date.now() - t0, checked: true };
  const hex = [...new Set(src.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '').match(/["'`]#[0-9a-fA-F]{3,8}["'`]/g) ?? [])];
  if (hex.length) warnings.push(`hard-coded colours ${hex.slice(0, 4).join(', ')}: use the brand tokens`);
  const nm = path.join(studioHome(), 'engine', 'remotion', 'node_modules');
  let esbuild;
  try { esbuild = createRequire(path.join(nm, '..', 'package.json'))('esbuild'); } catch { return { ok: true, warnings, ms: Date.now() - t0, checked: false }; }
  const kitSrc = path.join(kitDir(), 'remotion', 'src');
  try {
    esbuild.buildSync({
      entryPoints: [file], bundle: true, write: false, logLevel: 'silent', platform: 'browser', format: 'esm', jsx: 'transform',
      external: ['react', 'react-dom', 'react/*', 'remotion', 'remotion/*', '@remotion/*'],
      alias: { '@kit': kitSrc, '@project': path.join(kitSrc, 'custom') }, nodePaths: [nm], tsconfigRaw: '{}',
      loader: { '.png': 'empty', '.jpg': 'empty', '.svg': 'empty', '.css': 'empty', '.woff2': 'empty' },
    });
  } catch (e) {
    const m = e.errors?.[0];
    return { ok: false, error: m ? `${m.text}${m.location ? ` (${path.basename(m.location.file)}:${m.location.line})` : ''}` : String(e.message || e).split('\n')[0], warnings, ms: Date.now() - t0, checked: true };
  }
  return { ok: true, warnings, ms: Date.now() - t0, checked: true };
}

if (isMain(import.meta.url)) cli(async (argv) => {
  const a = parseArgs(argv, { bool: ['no-mark'] });
  const [project, scene] = a._;
  if (!project || !scene) throw new Error('usage: check-scene.mjs <project> <scene>');
  const dir = projectDir(project);
  const name = path.basename(scene).replace(/\.(tsx|ts|jsx|js)$/, '');
  const file = EXT.map((e) => path.join(dir, 'custom', 'scenes', name + e)).find((f) => fs.existsSync(f));
  if (!file) throw new Error(`check-scene: no custom/scenes/${name}.tsx in ${dir}`);
  const r = checkScene(file);
  if (!r.ok) throw new Error(`check-scene: ${name}: ${r.error}`);
  if (!a['no-mark']) {
    const shot = (readJson(path.join(dir, 'shots.json'), {}).shots ?? []).find((s) => s.scene === name);
    if (shot) try { buildScene(dir, shot.id, 'compiled'); } catch {}
  }
  console.log(`ok check-scene: ${name} ${r.checked ? 'compiles' : 'has a default export (compile not checked: the engine is not installed yet)'} (${r.ms} ms)${r.warnings.length ? `; warning: ${r.warnings.join('; ')}` : ''}`);
}, HELP);
