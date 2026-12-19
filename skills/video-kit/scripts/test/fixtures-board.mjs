// Four kinds of brand for the storyboard tests (never one film's solution):
//   saas      a product with dashboard UI (one place, the camera moves over it)
//   phone     a consumer app shown on a phone, 9:16 (two places, a carry between them)
//   portfolio a personal site with a strong visual metaphor (a sketchbook; two places, a zoom through)
//   type      a brand with almost no UI: type, colour, photography (one light place: the brand ground)
import fs from 'node:fs';
import path from 'node:path';

const cam = (d, from, to) => [{ t: 0, ...from }, { t: d, ...to, ease: 'linear' }];

export const KINDS = {
  saas: {
    brand: { name: 'Ledgerly', url: 'ledgerly.io', colors: [{ name: 'Paper', hex: '#f6f4ef', role: 'bg' }, { name: 'Ink', hex: '#14161a', role: 'fg' }, { name: 'Signal', hex: '#3a5cff', role: 'accent' }] },
    site: 'Ledgerly closes your books in 3 days. Invoices match bank lines automatically. 4,200 finance teams. Revenue dashboard with monthly recurring revenue. Export to QuickBooks and Xero. SOC 2 Type II.',
    spec: { places: [{ id: 'app', part: 'Workspace', what: 'the Ledgerly workspace on paper ground', size: [2400, 1350] }],
      parts: [
        { name: 'Workspace', kind: 'place', what: 'sidebar, top bar and paper ground of the app', size: [2400, 1350], states: ['rest'], colours: ['Paper', 'Ink'], source: 'refs/source/app' },
        { name: 'RevenueChart', kind: 'chart', what: 'the MRR card with its bars', size: [720, 420], states: ['empty', 'filled'], slots: [{ prop: 'value', role: 'number', max_chars: 8 }, { prop: 'label', role: 'ui', max_chars: 24 }] },
        { name: 'InvoiceRow', kind: 'ui', what: 'one invoice matched to a bank line', size: [900, 96], states: ['open', 'matched'], slots: [{ prop: 'name', role: 'ui', max_chars: 28 }] },
      ] },
    shots: (s) => [
      { id: 1, place: 'app', facts: ['f1'], text: { mrr: { value: 'Monthly recurring revenue', role: 'ui' }, v: { value: '4,200', role: 'number' } },
        camera: cam(2.5, { x: 1200, y: 675, zoom: 0.9 }, { x: 1100, y: 600, zoom: 1.1 }),
        layers: [{ id: 'chart', part: 'RevenueChart', state: 'empty', bind: { label: 'mrr', value: 'v' }, keyframes: [{ t: 0, x: 1100, y: 600, opacity: 0.3 }, { t: 0.4, opacity: 1, ease: 'enter' }, { t: 1.2, state: 'filled' }], behaviours: [{ kind: 'count-up', prop: 'value', t: 0.6, dur: 1.2 }] }],
        exit: { move: 'camera' } },
      { id: 2, place: 'app', facts: ['f2'], text: { inv: { value: 'Invoices match bank lines', role: 'ui' } },
        camera: [{ t: 2.5, x: 1300, y: 760, zoom: 1.2, ease: 'move' }],
        layers: [{ id: 'chart', part: 'RevenueChart', state: 'filled' }, { id: 'row', part: 'InvoiceRow', state: 'open', bind: { name: 'inv' }, keyframes: [{ t: 0, x: 1300, y: 900, opacity: 0 }, { t: 0.5, opacity: 1 }, { t: 1.6, state: 'matched' }] }],
        exit: { move: 'parts' } },
      { id: 3, place: 'app', facts: ['f3', 'f4'], text: { head: { value: 'Close your books in 3 days', role: 'headline' }, url: { value: 'ledgerly.io', role: 'url' } },
        camera: [{ t: 3, x: 1200, y: 675, zoom: 0.95, ease: 'move' }],
        layers: [{ id: 'row', part: 'InvoiceRow', state: 'matched', keyframes: [{ t: 1, opacity: 0.2, ease: 'exit' }] },
          { id: 'head', text: 'head', box: [1000, 240], size: 100, keyframes: [{ t: 0.3, x: 1200, y: 600, opacity: 0 }, { t: 0.9, opacity: 1, ease: 'enter' }] },
          { id: 'url', text: 'url', box: [700, 80], size: 48, keyframes: [{ t: 0.8, x: 1200, y: 820, opacity: 0 }, { t: 1.3, opacity: 1 }], behaviours: [{ kind: 'drift', amp: 4 }] }] },
    ],
    facts: [{ id: 'f1', text: '4,200 finance teams', source: 'site home' }, { id: 'f2', text: 'Invoices match bank lines automatically', source: 'site features' }, { id: 'f3', text: 'Close your books in 3 days', source: 'site hero' }, { id: 'f4', text: 'ledgerly.io', source: 'brand' }],
    lengths: [2.5, 2.5, 3], ratio: '16x9',
  },
  phone: {
    brand: { name: 'Sprout', url: 'sprout.app', colors: [{ name: 'Leaf', hex: '#2f7d4f', role: 'accent' }, { name: 'Cream', hex: '#fbf7ee', role: 'bg' }, { name: 'Soil', hex: '#2b2118', role: 'fg' }] },
    site: 'Sprout reminds you when to water. Snap a photo and Sprout names the plant. 12,000 species. Monstera deliciosa needs water every 7 days. Free on iPhone and Android.',
    spec: { places: [{ id: 'hand', part: 'Sill', what: 'a sunny window sill where the phone rests' }, { id: 'screen', part: null, what: 'the app full frame on cream' }],
      parts: [
        { name: 'Sill', kind: 'place', what: 'window sill with soft light', size: [1080, 1920], states: ['day'], colours: ['Cream'] },
        { name: 'Phone', kind: 'device', what: 'the phone with the Sprout app on screen', size: [520, 1060], states: ['camera', 'result'] },
        { name: 'PlantCard', kind: 'ui', what: 'the plant result card', size: [760, 460], states: ['rest', 'due'], slots: [{ prop: 'name', role: 'ui', max_chars: 22 }, { prop: 'every', role: 'label', max_chars: 22 }] },
      ] },
    shots: () => [
      { id: 1, place: 'hand', facts: ['f1'], text: { snap: { value: 'Snap a photo', role: 'headline' } },
        camera: cam(2.5, { x: 540, y: 960, zoom: 1 }, { x: 540, y: 980, zoom: 1.1 }),
        layers: [{ id: 'phone', part: 'Phone', state: 'camera', keyframes: [{ t: 0, x: 540, y: 1100, rotate: -4 }, { t: 1.2, rotate: 0, ease: 'drop' }, { t: 2.0, state: 'result' }] },
          { id: 'snap', text: 'snap', box: [800, 160], size: 96, keyframes: [{ t: 0.2, x: 540, y: 420, opacity: 0 }, { t: 0.7, opacity: 1 }] }],
        exit: { move: 'carry', layer: 'phone' } },
      { id: 2, place: 'screen', facts: ['f2', 'f3'], text: { name: { value: 'Monstera deliciosa', role: 'ui' }, every: { value: 'Water every 7 days', role: 'label' } },
        camera: cam(3, { x: 540, y: 960, zoom: 1 }, { x: 540, y: 960, zoom: 1.08 }),
        layers: [{ id: 'phone', part: 'Phone', state: 'result', keyframes: [{ t: 1.0, x: 540, y: 960, scale: 1.4, ease: 'move' }] },
          { id: 'card', part: 'PlantCard', state: 'rest', bind: { name: 'name', every: 'every' }, keyframes: [{ t: 0.8, x: 540, y: 1380, opacity: 0 }, { t: 1.3, opacity: 1, ease: 'enter' }, { t: 2.2, state: 'due' }] }] },
    ],
    facts: [{ id: 'f1', text: 'Snap a photo and Sprout names the plant', source: 'site' }, { id: 'f2', text: 'Monstera deliciosa', source: 'site' }, { id: 'f3', text: 'Water every 7 days', source: 'site' }],
    lengths: [2.5, 3], ratio: '9x16',
  },
  portfolio: {
    brand: { name: 'Mira Okafor', url: 'miraokafor.com', colors: [{ name: 'Bone', hex: '#efe9dd', role: 'bg' }, { name: 'Graphite', hex: '#2a2a2a', role: 'fg' }, { name: 'Kiln', hex: '#c4552d', role: 'accent' }] },
    site: 'Mira Okafor, ceramicist in Lagos. Sketchbook of 214 vessels. Commissions for Aesop and The Line. Glaze studies. Kiln diary since 2016.',
    spec: { places: [{ id: 'book', part: 'Sketchbook', what: 'an open sketchbook, the site as pages' }, { id: 'kiln', part: 'KilnShelf', what: 'the kiln shelf with finished vessels' }],
      parts: [
        { name: 'Sketchbook', kind: 'place', what: 'open sketchbook spread', size: [1920, 1080], states: ['open'] },
        { name: 'KilnShelf', kind: 'place', what: 'shelf of fired vessels', size: [1920, 1080], states: ['warm'] },
        { name: 'Vessel', kind: 'illustration', what: 'a line drawing of a vessel that becomes the fired piece', size: [360, 480], states: ['sketch', 'fired'] },
        { name: 'Note', kind: 'type', what: 'a handwritten margin note', size: [600, 120], states: ['rest'], slots: [{ prop: 'text', role: 'caption', max_chars: 30 }] },
      ] },
    shots: () => [
      { id: 1, place: 'book', facts: ['f1'], text: { count: { value: '214 vessels', role: 'caption' } },
        camera: cam(3, { x: 960, y: 540, zoom: 1 }, { x: 900, y: 520, zoom: 1.15 }),
        layers: [{ id: 'vessel', part: 'Vessel', state: 'sketch', keyframes: [{ t: 0, x: 860, y: 520 }], behaviours: [{ kind: 'draw-on', t: 0, dur: 1.5 }, { kind: 'drift', amp: 3 }] },
          { id: 'note', part: 'Note', bind: { text: 'count' }, keyframes: [{ t: 0.6, x: 1250, y: 400, opacity: 0, rotate: -3 }, { t: 1.1, opacity: 1 }], behaviours: [{ kind: 'type-on', prop: 'text', t: 1.1, dur: 0.8 }] }],
        exit: { move: 'zoom-through', layer: 'vessel' } },
      { id: 2, place: 'kiln', facts: ['f2', 'f3'], text: { who: { value: 'Commissions for Aesop', role: 'sub' } },
        camera: cam(3, { x: 960, y: 540, zoom: 1.2 }, { x: 960, y: 540, zoom: 1 }),
        layers: [{ id: 'fired', part: 'Vessel', state: 'fired', keyframes: [{ t: 0, x: 960, y: 560 }, { t: 3, scale: 1.05 }] },
          { id: 'who', text: 'who', box: [900, 90], size: 56, keyframes: [{ t: 0.8, x: 960, y: 900, opacity: 0 }, { t: 1.3, opacity: 1 }] }] },
    ],
    facts: [{ id: 'f1', text: 'Sketchbook of 214 vessels', source: 'site' }, { id: 'f2', text: 'Commissions for Aesop', source: 'site' }, { id: 'f3', text: 'ceramicist in Lagos', source: 'site' }],
    lengths: [3, 3], ratio: '16x9',
  },
  type: {
    brand: { name: 'Halde', url: 'halde.coffee', colors: [{ name: 'Rust', hex: '#a7432a', role: 'accent' }, { name: 'Oat', hex: '#f1e8d8', role: 'bg' }, { name: 'Roast', hex: '#231a14', role: 'fg' }], images: [{ file: 'img/beans.jpg', label: 'beans' }] },
    site: 'Halde coffee roasters, Oslo. Roasted on Tuesdays. Single origin from Huila, Colombia. 250 g bags.',
    spec: { places: [{ id: 'ground', part: 'Ground', what: 'the oat brand ground with grain, type and photographs on it' }],
      parts: [
        { name: 'Ground', kind: 'place', what: 'oat field with grain', size: [1920, 1080], states: ['oat'], colours: ['Oat'] },
        { name: 'Photo', kind: 'photo', what: 'a brand photograph in a rust frame', size: [800, 1000], states: ['rest'] },
        { name: 'Wordmark', kind: 'logo', what: 'the Halde wordmark', size: [700, 200], states: ['rest'] },
      ] },
    shots: () => [
      { id: 1, place: 'ground', facts: ['f1'], text: { day: { value: 'Roasted on Tuesdays', role: 'headline' } },
        camera: cam(2.5, { x: 960, y: 540, zoom: 1 }, { x: 960, y: 540, zoom: 1.05 }),
        layers: [{ id: 'photo', part: 'Photo', props: { src: 'img/beans.jpg' }, keyframes: [{ t: 0, x: 1400, y: 540, rotate: 2 }, { t: 2.5, x: 1380, rotate: 0 }] },
          { id: 'day', text: 'day', box: [800, 300], size: 100, keyframes: [{ t: 0.2, x: 600, y: 540, opacity: 0 }, { t: 0.8, opacity: 1, ease: 'enter' }] }],
        exit: { move: 'parts' } },
      { id: 2, place: 'ground', facts: ['f2', 'f3'], text: { from: { value: 'Huila, Colombia', role: 'sub' } },
        camera: [{ t: 2.5, x: 960, y: 540, zoom: 1, ease: 'move' }],
        layers: [{ id: 'photo', part: 'Photo', props: { src: 'img/beans.jpg' }, keyframes: [{ t: 1.2, x: 960, scale: 0.8, ease: 'move' }] },
          { id: 'mark', part: 'Wordmark', keyframes: [{ t: 1.0, x: 960, y: 900, opacity: 0 }, { t: 1.5, opacity: 1 }] },
          { id: 'from', text: 'from', box: [900, 100], size: 60, keyframes: [{ t: 0.3, x: 960, y: 180, opacity: 0 }, { t: 0.8, opacity: 1 }] }] },
    ],
    facts: [{ id: 'f1', text: 'Roasted on Tuesdays', source: 'site' }, { id: 'f2', text: 'Single origin from Huila, Colombia', source: 'site' }, { id: 'f3', text: 'Halde', source: 'brand' }],
    lengths: [2.5, 2.5], ratio: '16x9',
  },
};

/** The board for a kind, back to back from 0. */
export function boardOf(kind) {
  const k = KINDS[kind];
  let t = 0;
  const shots = k.shots().map((s, i) => { const d = k.lengths[i]; const out = { ...s, start_s: +t.toFixed(3), end_s: +(t + d).toFixed(3), story: `shot ${s.id}` }; t += d; return out; });
  const places = k.spec.places.map((p) => ({ ...p }));
  return { version: 1, brand: kind, direction: 'd1', template: 'launch', ratio: k.ratio, fps: 30, length_s: +t.toFixed(3), facts: k.facts, places, shots };
}
/** kit.json as check-kit.mjs would write it from the spec (no compile). */
export function kitOf(kind) {
  const k = KINDS[kind];
  return { parts: k.spec.parts.map((p) => ({ name: p.name, kind: p.kind, file: `custom/kit/${p.name}.tsx`, import: `import ${p.name} from "../kit/${p.name}";`, what: p.what, size: p.size, place: p.kind === 'place',
    states: Object.fromEntries(p.states.map((s) => [s, {}])),
    props: Object.fromEntries([...(p.slots ?? []).map((s) => [s.prop, { type: 'text', role: s.role, meaning: s.prop }]), ['src', { type: 'string', meaning: 'image' }], ['draw', { type: 'number 0..1', meaning: 'draw-on' }], ['reveal', { type: 'number 0..1', meaning: 'stagger' }], ['value', { type: 'text', role: 'number', meaning: 'value' }], ['camera', { type: 'camera', meaning: 'camera' }]]),
    text_props: (p.slots ?? []).map((s) => ({ prop: s.prop, role: s.role, max_chars: s.max_chars, hard_max_chars: Math.ceil(s.max_chars * 1.4), max_lines: 1 })) })) };
}
/** A project folder with brand.json, sources/site.md, kit-spec.json, kit.json, board.json (and public/ media). */
export function writeProject(dir, kind, { kit = true } = {}) {
  const k = KINDS[kind];
  fs.mkdirSync(path.join(dir, 'sources'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'brand.json'), JSON.stringify(k.brand));
  fs.writeFileSync(path.join(dir, 'brief.json'), JSON.stringify({ what: `${k.brand.name} launch`, type: 'launch', ratios: [k.ratio] }));
  fs.writeFileSync(path.join(dir, 'sources', 'site.md'), k.site);
  fs.writeFileSync(path.join(dir, 'kit-spec.json'), JSON.stringify({ film: kind, direction: 'd1', ...k.spec }));
  if (kit) fs.writeFileSync(path.join(dir, 'kit.json'), JSON.stringify(kitOf(kind)));
  fs.writeFileSync(path.join(dir, 'board.json'), JSON.stringify(boardOf(kind)));
  fs.writeFileSync(path.join(dir, 'directions.json'), JSON.stringify([{ id: 'd1', name: 'One', world: k.spec.places.map((p) => p.what).join('; '), recommended: true }]));
  for (const img of k.brand.images ?? []) { fs.mkdirSync(path.join(dir, 'public', path.dirname(img.file)), { recursive: true }); fs.writeFileSync(path.join(dir, 'public', img.file), 'x'); }
  return dir;
}
