// A small project for the author's build: a phone app's brief, brand, a three-shot script and a 120 BPM grid.
import fs from 'node:fs';
import path from 'node:path';

export const SCRIPT = {
  title: 'Sprout launch', slug: 'sprout-launch', direction: 'd1', template: 'launch', ratio: '16x9', length_s: 8,
  story: 'A plant gets a photo. The app names it and says when to water. The name lands.',
  facts: [{ id: 'f1', text: 'Snap a photo of any plant', source: 'site home' }],
  shots: [
    { id: 1, start: 0, end: 2.1, story: 'A phone snaps the monstera on the sill', visual: 'The phone on the sill', titles: [{ text: 'Snap a photo', t_s: 0.4 }] },
    { id: 2, start: 2.1, end: 5.9, story: 'The result card fills in', visual: 'The result card', titles: [{ text: 'Monstera deliciosa', t_s: 2.6 }, { text: 'Water in 3 days', t_s: 3.4 }] },
    { id: 3, start: 5.9, end: 8, story: 'The name lands', titles: [{ text: 'sprout.app', t_s: 6.2 }] },
  ],
};
// 120 BPM: a beat every 0.5 s, a bar every 2 s
export const BEATS = { bpm: 120, offset_s: 0, beats: Array.from({ length: 16 }, (_, i) => i * 0.5), bars: [0, 2, 4, 6], hits: [6], end_hit_s: 7.5, duration_s: 8 };
export const BRAND = { name: 'Sprout', url: 'sprout.app', colors: [{ name: 'Cream', hex: '#f6f1e7', role: 'bg' }, { name: 'Soil', hex: '#2b2118', role: 'fg' }, { name: 'Leaf', hex: '#3e8e41', role: 'accent' }],
  fonts: [{ family: 'Inter', role: 'display' }], signature_motion: 'leaves unfold, 500 ms ease-out',
  site_motion: [{ id: 'leaf-unfold', what: 'the leaf icon unfolds on load', impact: 'high', duration_ms: 500, easing: 'ease-out', recreate: 'scale the leaf from its stem' }],
  cast_candidates: [{ id: 'result-card', name: 'ResultCard', what: 'the plant result card', kind: 'html', source_dir: 'refs/source/result-card', size: [760, 460], texts: ['Monstera deliciosa', 'Water in 3 days'] }] };

/** Write the project (and a brand folder with saved source, page text and a recording) into dir; returns the brand folder. */
export function writeAuthorProject(dir) {
  const w = (f, o) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), typeof o === 'string' ? o : JSON.stringify(o, null, 1)); };
  w('brief.json', { what: 'a launch film for Sprout', type: 'launch', ratios: ['16x9'], length_s: 8 });
  w('brand.json', BRAND);
  w('script.json', SCRIPT);
  w('beats.json', BEATS);
  const brandDir = path.join(dir, '_brand');
  fs.mkdirSync(path.join(brandDir, 'refs', 'source', 'result-card'), { recursive: true });
  fs.mkdirSync(path.join(brandDir, 'refs', 'text'), { recursive: true });
  fs.writeFileSync(path.join(brandDir, 'refs', 'text', 'sprout.app.md'), 'Snap a photo of any plant');
  w('assets.json', { brand: { dir: brandDir, copied: [], missing: [] } });
  w('public/screens/home.png', 'png');
  w('public/recordings/scroll.mp4', 'mp4');
  w('public/recordings/recordings.json', { url: 'https://sprout.app', clips: [{ id: 'scroll', file: 'scroll.mp4', what: 'a slow scroll down the home page', seconds: 4, size: [1440, 900] }] });
  return brandDir;
}
