#!/usr/bin/env node
// brand-kit.mjs: is a saved brand kit up to date with what this kit's films use? A kit approved before site motion or
// the cast existed is topped up in the background (scripted passes only), never re-approved by the user.
import path from 'node:path';
import { parseArgs, readJson, writeJson, cli } from './lib/json.mjs';
import { isMain } from './lib/paths.mjs';

/** 1: colours, fonts, logo, motion_tokens. 2: + site_motion (how the site moves) and cast_candidates (its key objects as source). */
export const KIT_VERSION = 2;
const HELP = `usage: brand-kit.mjs check <brand.json>    prints "ok brand-kit: current" or "ok brand-kit: needs site_motion,cast_candidates (url https://...)" or "... (no url: skip)"
       brand-kit.mjs stamp <brand.json> [...]    sets kit_version to ${KIT_VERSION} (after the top-up, or when brand-scout writes a new kit)`;

/** -> { needs: [fields], url, current } */
export function kitNeeds(brand = {}) {
  const needs = [];
  if (!Array.isArray(brand.site_motion)) needs.push('site_motion');
  if (!Array.isArray(brand.cast_candidates)) needs.push('cast_candidates');
  if ((brand.kit_version ?? 1) < KIT_VERSION) for (const f of ['site_motion', 'cast_candidates']) if (!needs.includes(f) && !(Array.isArray(brand[f]) && brand[f].length)) needs.push(f);
  const url = brand.url ? (/^https?:\/\//.test(brand.url) ? brand.url : `https://${brand.url}`) : null;
  return { needs, url, current: !needs.length && (brand.kit_version ?? 1) >= KIT_VERSION };
}

if (isMain(import.meta.url)) cli(async (argv) => {
  const a = parseArgs(argv);
  const [cmd, ...files] = a._;
  if (cmd === 'check') {
    const f = path.resolve(files[0] ?? '');
    const r = kitNeeds(readJson(f));
    console.log(r.needs.length ? `ok brand-kit: needs ${r.needs.join(',')} (${r.url ? `url ${r.url}` : 'no url: skip'})` : 'ok brand-kit: current');
  } else if (cmd === 'stamp') {
    if (!files.length) throw new Error('usage: brand-kit.mjs stamp <brand.json> [...]');
    for (const f of files) { const b = readJson(path.resolve(f)); b.kit_version = KIT_VERSION; writeJson(path.resolve(f), b); }
    console.log(`ok brand-kit: kit_version ${KIT_VERSION} on ${files.length} file${files.length > 1 ? 's' : ''}`);
  } else throw new Error('usage: brand-kit.mjs check|stamp <brand.json>');
}, HELP);
