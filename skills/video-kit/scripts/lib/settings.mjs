// Per-machine choices: ~/.video-studio/settings.json (override the folder with $VIDEO_STUDIO_HOME).
//   { engine: "remotion"|"hyperframes", company4plus: bool, asked: { install: iso, licence: iso } }
// The file missing means this is the first run: the director asks the two step-0 questions and writes it.
import fs from 'node:fs';
import path from 'node:path';
import { studioHome } from './paths.mjs';
import { readJson, writeJson } from './json.mjs';

export const settingsFile = () => path.join(studioHome(), 'settings.json');
export const firstRun = () => !fs.existsSync(settingsFile());
export const readSettings = () => readJson(settingsFile(), {});

/** "true" -> true, "4" -> 4, "null" -> null, anything else stays a string. */
export function parseValue(v) {
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (v === 'null') return null;
  if (v !== '' && /^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  return v;
}

/** Merge key=value pairs (dotted keys nest: asked.install=2026-12-18) into settings.json. Returns the new settings. */
export function setSettings(pairs) {
  const s = readSettings();
  for (const p of pairs) {
    const eq = p.indexOf('=');
    if (eq < 1) throw new Error(`expected key=value, got "${p}"`);
    const keys = p.slice(0, eq).split('.');
    const val = parseValue(p.slice(eq + 1));
    if (keys.join('.') === 'engine' && !['remotion', 'hyperframes'].includes(val)) throw new Error('engine must be remotion or hyperframes');
    let o = s;
    for (const k of keys.slice(0, -1)) o = o[k] && typeof o[k] === 'object' ? o[k] : (o[k] = {});
    o[keys[keys.length - 1]] = val;
  }
  writeJson(settingsFile(), s);
  return s;
}

export function getSetting(key) {
  let o = readSettings();
  for (const k of key.split('.')) o = o == null ? undefined : o[k];
  return o;
}
