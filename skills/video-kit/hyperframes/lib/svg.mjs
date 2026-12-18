// SVG shapes for the HyperFrames engine, read from the project's public/ at build time and drawn as data URIs in one
// brand colour (with the paper edge and grain when motion_tokens.texture is "paper"). Port of remotion/src/lib/assets.ts.
import fs from 'node:fs';
import path from 'node:path';

const cache = new Map();

export function parseSvg(text) {
  const vb = /viewBox="([^"]+)"/.exec(text)?.[1]?.trim().split(/[\s,]+/).map(Number) ?? [0, 0, 100, 100];
  const inner = text.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  return { viewBox: vb, inner };
}

/** Read public/<p> as a parsed SVG, or null. */
export function readSvg(publicDir, p) {
  if (!p) return null;
  const file = path.join(publicDir, String(p).replace(/^public\//, ''));
  if (cache.has(file)) return cache.get(file);
  let s = null;
  try {
    s = parseSvg(fs.readFileSync(file, 'utf8'));
  } catch {}
  cache.set(file, s);
  return s;
}

export function paperFilter(id, unit, grain = true) {
  const f = 0.04 / unit, g = 0.9 / unit, sc = 4 * unit;
  return (
    `<filter id="${id}" x="-10%" y="-10%" width="120%" height="120%">` +
    `<feTurbulence type="fractalNoise" baseFrequency="${f}" numOctaves="2" seed="4" result="edge"/>` +
    `<feDisplacementMap in="SourceGraphic" in2="edge" scale="${sc}" result="shape"/>` +
    (grain
      ? `<feTurbulence type="fractalNoise" baseFrequency="${g}" numOctaves="1" seed="9" result="grain"/>` +
        `<feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.1 1.5" result="mask"/>` +
        `<feComposite in="shape" in2="mask" operator="in"/>`
      : '') +
    `</filter>`
  );
}

const uriCache = new Map();
/** Data URI for a shape in one colour, padded so rough edges are not clipped. */
export function shapeUri(svg, color, opts = {}) {
  const key = `${svg.inner.length}:${svg.viewBox.join(',')}:${color}:${opts.paper}:${opts.grain}:${opts.pad}:${svg.inner.slice(0, 80)}`;
  if (uriCache.has(key)) return uriCache.get(key);
  const [x, y, w, h] = svg.viewBox;
  const pad = (opts.pad ?? (opts.paper ? 0.0273 : 0)) * w;
  const unit = w / 220;
  const recol = svg.inner.replace(/fill="(?!none)[^"]*"/g, `fill="${color}"`).replace(/fill:\s*(?!none)[^;"]+/g, `fill:${color}`);
  const body = opts.paper ? `<defs>${paperFilter('p', unit, opts.grain !== false)}</defs><g filter="url(#p)" fill="${color}">${recol}</g>` : `<g fill="${color}">${recol}</g>`;
  const out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x - pad} ${y - pad} ${w + 2 * pad} ${h + 2 * pad}" preserveAspectRatio="xMidYMid meet">${body}</svg>`;
  const uri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(out)}`;
  uriCache.set(key, uri);
  return uri;
}

export function grainUri(size = 256) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 1.6 -0.3"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
