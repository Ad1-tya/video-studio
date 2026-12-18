// Music library helpers shared by music-pick and music-fetch.
import path from 'node:path';
import { kitDir, studioHome } from './paths.mjs';
import { readJson, writeJson } from './json.mjs';

export const libraryFile = (override) => override || path.join(kitDir(), 'music', 'library.json');
export function loadLibrary(override) {
  const j = readJson(libraryFile(override));
  return Array.isArray(j) ? j : j.tracks || [];
}
export const usedFile = () => path.join(studioHome(), 'music', 'used.json');
export const loadUsed = () => readJson(usedFile(), {});
export function markUsed(brand, id) {
  if (!brand) return;
  const u = loadUsed();
  u[brand] = [...new Set([...(u[brand] || []), String(id)])];
  writeJson(usedFile(), u);
}
