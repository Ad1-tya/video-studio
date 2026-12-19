#!/usr/bin/env node
// site-source.mjs <url> --brand-dir DIR [--project P] : the real source of the site's 3 to 6 most important visual objects
// (the hero device or illustration, key UI cards, the logo lockup, the elements its site_motion moves), saved so a
// a kit-builder can rebuild each one faithfully as a React component. One scripted pass in a headless browser (the
// engine's headless shell, else Google Chrome) over the DevTools protocol; no model reads raw page CSS.
// Per object, under <brand-dir>/refs/source/<id>/:
//   element.html   the element's outerHTML, every node tagged data-cs="cN", asset URLs pointing at assets/
//   styles.css     the author CSS rules that match the element and its children (hover, transitions, @media),
//                  the :root variables they use and the @keyframes they run: the site's intent
//   computed.css   the computed style of every node, scoped by [data-cs], diffed against the browser defaults:
//                  what the element looks like on the page, self-contained
//   notes.md       what it is, its size, the site motion it carries, its words, fonts, assets, what to watch out for
//   shot.png       a screenshot of the element as the page shows it
//   assets/        the images and SVG files it references
// Canvas, WebGL and video objects get only notes.md and shot.png. Without a browser, a static pass (fetch + CSS parse)
// saves element.html and styles.css for simple class or id selectors.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { parseArgs, readJson, writeJson, cli } from './lib/json.mjs';
import { isMain, studioHome } from './lib/paths.mjs';
import { withLock } from './lib/events.mjs';
import { get, blocks, strip } from './site-motion.mjs';

const HELP = `usage: site-source.mjs <url> --brand-dir DIR [--project P] [--pick id=selector ...] [--max 6] [--budget 60]
                      [--motion site-motion.json] [--chrome path] [--scheme light|dark] [--static] [--no-merge]
  saves the real source (element.html, styles.css, computed.css, notes.md, shot.png, assets/) of the site's 3 to 6
  most important visual objects under <brand-dir>/refs/source/<id>/ and lists them as cast_candidates:
  [{ id, name, what, kind: html|svg|image|canvas, source_dir, size: [w, h], motion: [site_motion ids], texts, selector }].
  Objects come from --pick first (repeatable, or comma-separated), then the selectors of brand.json / site-motion.json
  site_motion entries, the hero visual, the logo lockup and repeated cards.
  Writes <brand-dir>/refs/source/index.json and, with --project, <P>/site-source.json; merges cast_candidates into
  <brand-dir>/brand.json and <P>/brand.json when they exist (under a lock; --no-merge to skip).
  Budget: --budget seconds in all (default 60). Prints "ok site-source: N objects (ids) ..."`;
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36';
const VIEW = { width: 1440, height: 900 };

// ---------------------------------------------------------------- pure helpers (tested)

export const slug = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'object';
/** "device-tilt" -> "DeviceTilt": the cast component's name. */
export const castName = (id) => { const n = String(id).split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(''); return /^[A-Z]/.test(n) ? n : `Cast${n}`; };
const NOISE = /^(is|has|js|w|h|flex|grid|block|inline|relative|absolute|container|wrapper|wrap|inner|outer|col|row|d|p|m|mx|my|px|py|mt|mb|text|bg|items|justify|gap|max|min|overflow|hidden|z|sm|md|lg|xl|framer|css|sc|style|svelte|astro|ng|v)(-|$)|^[a-z]{1,2}\d|[0-9a-f]{5,}|__/i;
/** A readable id from what the element is called on the page. */
export function idFor(d) {
  if (d.pickId) return slug(d.pickId);
  if (d.role === 'logo') return 'logo';
  const words = [d.idAttr, ...String(d.cls ?? '').split(/\s+/), d.aria].filter((w) => w && !NOISE.test(w) && /[a-z]{3,}/i.test(w));
  if (words.length) return slug(words[0]);
  return d.role === 'hero' ? 'hero' : d.role === 'card' ? 'card' : slug(d.tag);
}
/** What the object is, in plain words (brand-scout corrects it). */
export function whatFor(d) {
  const name = String(d.cls || d.idAttr || d.tag).split(/\s+/)[0];
  const kind = d.kind === 'canvas' ? 'a canvas or video' : d.kind === 'svg' ? 'an SVG' : d.kind === 'image' ? 'an image' : 'an element';
  const role = { logo: 'the logo lockup', hero: 'the hero visual', card: 'a repeated card', motion: 'an element the site animates', pick: 'the picked element' }[d.role] ?? 'an element';
  return `${role}: ${kind} ".${name}", ${Math.round(d.rect[2])}x${Math.round(d.rect[3])} px${d.texts?.length ? `, with the words "${d.texts.slice(0, 3).join('", "')}"` : ''}`;
}

const IMPACT = { high: 60, medium: 35, low: 10 };
const ROLE = { pick: 100, hero: 50, logo: 32, card: 24 };
/**
 * Choose the objects to save from what the page offers. `found`: [{ idx, role: pick|motion|hero|logo|card, tag, cls,
 * idAttr, rect: [x, y, w, h], kind, contains: [idx], motion?, pickId?, texts? }] (one per element and reason; the same
 * idx can come several times). `motion`: the site_motion list. Elements inside a kept element are merged into it (its
 * motion ids join), unless picked; near-identical boxes count once. -> [{ ...d, id, roles, motion: [ids], score }]
 */
export function rankCandidates(found, { motion = [], max = 6 } = {}) {
  const impact = new Map(motion.map((m) => [m.id, m.impact]));
  const by = new Map();
  for (const f of found) {
    const e = by.get(f.idx) ?? { ...f, roles: new Set(), motion: [], score: 0 };
    e.roles.add(f.role);
    if (f.motion && !e.motion.includes(f.motion)) e.motion.push(f.motion);
    if (f.pickId) e.pickId = f.pickId;
    e.contains = [...new Set([...(e.contains ?? []), ...(f.contains ?? [])])];
    by.set(f.idx, e);
  }
  const area = (e) => e.rect[2] * e.rect[3];
  for (const e of by.values()) {
    e.score = Math.max(...[...e.roles].map((r) => ROLE[r] ?? 0), ...e.motion.map((id) => IMPACT[impact.get(id)] ?? 20)) + Math.min(10, area(e) / 60000) + (e.roles.size - 1) * 5;
    e.role = e.roles.has('pick') ? 'pick' : e.roles.has('logo') ? 'logo' : e.roles.has('hero') ? 'hero' : e.motion.length ? 'motion' : [...e.roles][0];
  }
  const list = [...by.values()].sort((a, b) => b.score - a.score);
  const kept = [];
  for (const e of list) {
    // the same object as one already kept: one contains the other and they are nearly the same size
    const twin = kept.find((k) => (k.contains.includes(e.idx) || e.contains.includes(k.idx)) && Math.min(area(k), area(e)) / Math.max(area(k), area(e)) > 0.6);
    if (twin) { for (const m of e.motion) if (!twin.motion.includes(m)) twin.motion.push(m); continue; }
    // a part of a kept object (the screen of the device): drawn by that object's component, its motion goes with it
    const parent = !e.roles.has('pick') && kept.find((k) => k.contains.includes(e.idx));
    if (parent) { for (const m of e.motion) if (!parent.motion.includes(m)) parent.motion.push(m); continue; }
    // a kept object inside this one (a logo inside the header) stays; this one is kept too only if it is not just a box around it
    kept.push(e);
  }
  // an element that contains a kept one gets that one's motion only when merged above; now cap, cards last
  const out = kept.slice(0, max);
  const ids = new Set();
  for (const e of out) {
    let id = idFor(e), n = 2;
    while (ids.has(id)) id = `${idFor(e)}-${n++}`;
    ids.add(id);
    e.id = id;
    e.roles = [...e.roles];
  }
  return out;
}

/** Replace every absolute URL in `text` by its local file. `map`: Map(url -> "assets/x.png"). */
export function rewriteUrls(text, map) {
  let out = String(text);
  for (const [u, local] of [...map.entries()].sort((a, b) => b[0].length - a[0].length)) out = out.split(u).join(local);
  return out;
}

/** The notes.md of one object. */
export function notesFor(c, { url, motion = [], assets = [], failed = [], fonts = [], context = [], mode = 'browser' }) {
  const ms = motion.filter((m) => c.motion.includes(m.id));
  const lines = [
    `# ${c.id}: ${c.what}`, '',
    `- **Page:** ${url}`, `- **Selector:** \`${c.selector ?? '-'}\``,
    `- **Kind:** ${c.kind}${c.kind === 'canvas' ? ' (drawn in a canvas, WebGL or video: there is no markup to copy; rebuild it from shot.png with layered SVG and transforms)' : ''}`,
    `- **Natural size on the page:** ${Math.round(c.rect[2])} x ${Math.round(c.rect[3])} px at a ${VIEW.width} px wide window`,
    `- **Component name:** \`${castName(c.id)}\``,
    mode === 'static' ? '- **Static pass** (no browser was available): element.html and styles.css come from the page source and its stylesheets; there is no computed.css and no shot.png.' : '',
    '',
    '## The site motion it carries', '',
    ms.length ? ms.map((m) => `- \`${m.id}\` (${m.impact ?? '-'}): ${m.what}. ${m.trigger ?? ''}, ${m.duration_ms ?? '?'} ms, ${m.easing ?? '-'}, animates ${(m.properties ?? []).join(', ') || '-'}. Rebuild: ${m.recreate ?? '-'}`).join('\n') : '- none recorded: give it the props its states need (and the brand\'s easing)',
    '',
    '## Words inside it (each becomes a text prop, never typed into the component)', '',
    c.texts?.length ? c.texts.map((t) => `- "${t}"`).join('\n') : '- none',
    '',
    fonts.length ? `## Fonts\n\n${fonts.map((f) => `- ${f}`).join('\n')}\n` : '',
    context.length ? `## Around it on the page (perspective and transforms of its parents)\n\n${context.map((x) => `- \`${x}\``).join('\n')}\n` : '',
    '## Assets', '',
    assets.length ? assets.map((a) => `- \`${a}\``).join('\n') : '- none',
    failed.length ? `\nNot downloaded (draw these yourself or leave them out; never load them from the network): ${failed.map((u) => `\`${u}\``).join(', ')}` : '',
    '',
    '## Files', '',
    c.kind === 'canvas' ? '- `shot.png` only' : `- \`element.html\` (every node tagged \`data-cs\`)\n- \`styles.css\` (the author rules: intent, hover states, transitions, keyframes, variables)${mode === 'static' ? '' : '\n- `computed.css` (what each `data-cs` node looks like on the page)\n- `shot.png`'}`,
    '',
  ];
  return lines.filter((x) => x !== '').join('\n').replace(/\n(## )/g, '\n\n$1') + '\n';
}

// ---------------------------------------------------------------- browser

export function findChrome(explicit) {
  const c = [explicit, process.env.CHROME_PATH].filter(Boolean);
  const root = path.join(studioHome(), 'engine', 'remotion', 'node_modules', '.remotion', 'chrome-headless-shell');
  try {
    for (const plat of fs.readdirSync(root)) {
      const pd = path.join(root, plat);
      if (!fs.statSync(pd).isDirectory()) continue;
      for (const d of fs.readdirSync(pd)) c.push(path.join(pd, d, process.platform === 'win32' ? 'chrome-headless-shell.exe' : 'chrome-headless-shell'));
    }
  } catch {}
  c.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser');
  return c.find((f) => { try { return fs.statSync(f).isFile(); } catch { return false; } }) ?? null;
}

/** The visible words of the page, saved beside the source (refs/text/<host>.md): the facts' ground truth. */
export function savePageText(outDir, url, text) {
  const t = String(text ?? '').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim().slice(0, 200000);
  if (!t) return null;
  const dir = path.join(path.dirname(outDir), 'text');
  fs.mkdirSync(dir, { recursive: true });
  let name = 'page';
  try { const u = new URL(url); name = (u.hostname + u.pathname).replace(/[^\w.-]+/g, '-').replace(/-+$/, ''); } catch {}
  const f = path.join(dir, `${name}.md`);
  fs.writeFileSync(f, `<!-- ${url} -->\n${t}\n`);
  return f;
}

export async function openBrowser(exe, deadline, view = VIEW) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'vs-site-source-'));
  const proc = spawn(exe, ['--headless', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio', `--window-size=${view.width},${view.height}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const close = () => { try { proc.kill('SIGKILL'); } catch {} setTimeout(() => fs.rmSync(profile, { recursive: true, force: true }), 300); };
  try {
    const wsUrl = await new Promise((res, rej) => {
      let buf = '';
      const t = setTimeout(() => rej(new Error('the browser did not start')), Math.max(1000, Math.min(15000, deadline - Date.now())));
      proc.stderr.on('data', (d) => { buf += d; const m = /DevTools listening on (ws:\/\/\S+)/.exec(buf); if (m) { clearTimeout(t); res(m[1]); } });
      proc.on('exit', () => { clearTimeout(t); rej(new Error('the browser exited')); });
      proc.on('error', (e) => { clearTimeout(t); rej(e); });
    });
    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('cannot reach the browser')); });
    let n = 0;
    const pending = new Map(), waiters = [];
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(`${p.method}: ${m.error.message}`)) : p.res(m.result); return; }
      for (const w of [...waiters]) if (w.method === m.method) { waiters.splice(waiters.indexOf(w), 1); w.res(m.params); }
    };
    const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
      const id = ++n;
      pending.set(id, { res, rej, method });
      ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
      setTimeout(() => { if (pending.has(id)) { pending.delete(id); rej(new Error(`${method}: timed out`)); } }, Math.max(500, Math.min(20000, deadline - Date.now()))).unref();
    });
    const once = (method, ms) => new Promise((res) => { const w = { method, res }; waiters.push(w); setTimeout(() => { const i = waiters.indexOf(w); if (i >= 0) waiters.splice(i, 1); res(null); }, ms).unref(); });
    return { send, once, close: () => { try { ws.close(); } catch {} close(); } };
  } catch (e) { close(); throw e; }
}

// Runs in the page. Finds every element worth considering and tags it data-vs-cand.
function collectInPage(motionSel, picks) {
  const vis = (el) => {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    return r.width >= 12 && r.height >= 12 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.02 ? r : null;
  };
  const els = [], out = [];
  const add = (el, role, extra = {}) => {
    const r = el && vis(el);
    if (!r) return;
    if (el.dataset.vsCand == null) { el.dataset.vsCand = String(els.length); els.push(el); }
    const tag = el.tagName.toLowerCase();
    const media = [...el.querySelectorAll('canvas,video')].concat(el.matches('canvas,video') ? [el] : []);
    const big = media.some((m) => { const q = m.getBoundingClientRect(); return q.width * q.height >= 0.5 * r.width * r.height; });
    const kind = big ? 'canvas' : tag === 'svg' ? 'svg' : (tag === 'img' || tag === 'picture') ? 'image' : 'html';
    out.push({ idx: +el.dataset.vsCand, role, tag, cls: typeof el.className === 'string' ? el.className.slice(0, 160) : (el.getAttribute('class') || '').slice(0, 160), idAttr: el.id || '', aria: el.getAttribute('aria-label') || '',
      rect: [r.left + scrollX, r.top + scrollY, r.width, r.height], kind, nodes: el.getElementsByTagName('*').length, ...extra });
  };
  for (const [id, sel] of picks) { try { add(document.querySelector(sel), 'pick', { pickId: id, selector: sel }); } catch {} }
  for (const [id, sel0] of motionSel) {
    const sel = String(sel0 || '').replace(/::?(before|after|hover|focus|focus-visible|active|first-line|first-letter|placeholder|marker)\b/g, '').trim();
    if (!sel) continue;
    try { add(document.querySelector(sel), 'motion', { motion: id, selector: sel }); } catch {}
  }
  // the logo lockup
  let logo = null;
  try { logo = document.querySelector('header a:has(svg), header a:has(img), nav a:has(svg), nav a:has(img), [class*="logo" i] , [id*="logo" i]'); } catch {}
  if (logo) add(logo, 'logo', { selector: 'header logo' });
  // the hero visual: the largest picture-like element in the first screen and a half
  const vh = innerHeight, vw = innerWidth;
  const heroSel = 'img, picture, svg, canvas, video, [class*="device" i], [class*="hero" i] [class*="visual" i], [class*="mock" i], [class*="phone" i], [class*="laptop" i], [class*="illustration" i], [class*="screen" i], [class*="console" i]';
  let best = null, bestA = 0;
  for (const el of document.querySelectorAll(heroSel)) {
    const r = el.getBoundingClientRect();
    if (r.top + scrollY > vh * 1.5 || r.width < 120 || r.height < 100 || r.width > vw * 0.98) continue;
    if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
    const a = r.width * r.height;
    if (a > bestA) { best = el; bestA = a; }
  }
  if (best) add(best, 'hero', { selector: 'hero' });
  // repeated cards: siblings sharing a class, each a sizeable box with an edge (radius, shadow, border or its own fill)
  const groups = new Map();
  for (const el of document.querySelectorAll('body *')) {
    const cls = typeof el.className === 'string' ? el.className.trim() : '';
    if (!cls || !el.parentElement) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 200 || r.height < 120 || r.width > vw * 0.9) continue;
    const cs = getComputedStyle(el);
    const edge = parseFloat(cs.borderTopLeftRadius) > 0 || cs.boxShadow !== 'none' || parseFloat(cs.borderTopWidth) > 0 || (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== getComputedStyle(el.parentElement).backgroundColor);
    if (!edge) continue;
    const key = cls + '|' + (el.parentElement.dataset.vsGroup ??= String(Math.random()).slice(2, 8));
    const g = groups.get(key) ?? [];
    g.push(el);
    groups.set(key, g);
  }
  const cardGroups = [...groups.values()].filter((g) => g.length >= 2).sort((a, b) => b.length * b[0].offsetWidth * b[0].offsetHeight - a.length * a[0].offsetWidth * a[0].offsetHeight).slice(0, 2);
  for (const g of cardGroups) add(g[0], 'card', { selector: 'card', siblings: g.length });
  // containment, for merging parts into wholes
  for (const o of out) { const el = els[o.idx]; o.contains = els.map((x, i) => (x !== el && el.contains(x) ? i : -1)).filter((i) => i >= 0); }
  return { found: out, title: document.title };
}

// Runs in the page. The element's markup with every node tagged, its computed style diffed against defaults, words,
// assets, fonts and the transforms around it.
export function extractInPage(idx, maxNodes) {
  const root = document.querySelector(`[data-vs-cand="${idx}"]`);
  if (!root) return null;
  const PROPS = ['display', 'position', 'top', 'right', 'bottom', 'left', 'z-index', 'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height', 'box-sizing',
    'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
    'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width', 'border-top-style', 'border-right-style', 'border-bottom-style', 'border-left-style',
    'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius',
    'background-color', 'background-image', 'background-size', 'background-position', 'background-repeat', 'background-clip', 'color', 'opacity', 'box-shadow', 'filter', 'backdrop-filter',
    'transform', 'transform-origin', 'transform-style', 'perspective', 'perspective-origin', 'clip-path', 'mask-image', '-webkit-mask-image', 'overflow-x', 'overflow-y',
    'flex-direction', 'flex-wrap', 'justify-content', 'align-items', 'align-self', 'align-content', 'row-gap', 'column-gap', 'flex-grow', 'flex-shrink', 'flex-basis', 'order',
    'grid-template-columns', 'grid-template-rows', 'grid-column-start', 'grid-column-end', 'grid-row-start', 'grid-row-end',
    'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-align', 'text-transform', 'text-decoration-line', 'white-space', 'text-shadow',
    'fill', 'stroke', 'stroke-width', 'object-fit', 'object-position', 'image-rendering', 'mix-blend-mode', 'visibility', 'aspect-ratio',
    'animation-name', 'animation-duration', 'animation-timing-function', 'animation-iteration-count', 'animation-delay', 'transition-property', 'transition-duration', 'transition-timing-function'];
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:absolute;left:-9999px;top:0;width:50px;height:50px;visibility:hidden;border:0';
  document.documentElement.appendChild(frame);
  const fdoc = frame.contentDocument, defaults = new Map();
  const SVG = 'http://www.w3.org/2000/svg';
  const defOf = (tag, ns) => {
    const k = (ns || '') + '|' + tag;
    if (!defaults.has(k)) {
      let e;
      if (ns === SVG && tag !== 'svg') { const s = fdoc.body.appendChild(fdoc.createElementNS(SVG, 'svg')); e = s.appendChild(fdoc.createElementNS(SVG, tag)); }
      else e = fdoc.body.appendChild(ns === SVG ? fdoc.createElementNS(SVG, 'svg') : fdoc.createElement(tag));
      const cs = frame.contentWindow.getComputedStyle(e), d = {};
      for (const p of PROPS) d[p] = cs.getPropertyValue(p);
      defaults.set(k, d);
    }
    return defaults.get(k);
  };
  const nodes = [root, ...root.getElementsByTagName('*')].slice(0, maxNodes);
  const clone = root.cloneNode(true);
  const cnodes = [clone, ...clone.getElementsByTagName('*')].slice(0, maxNodes);
  const css = [], assets = new Set(), fonts = new Set(), texts = [], seen = new Map();
  // inherited properties are written only where they change from the parent
  const INHERITED = /^(color|font-|line-height|letter-spacing|text-align|text-transform|text-shadow|white-space|visibility|fill|stroke)/;
  const abs = (u) => { try { return new URL(u, location.href).href; } catch { return null; } };
  const urlsIn = (v) => [...String(v).matchAll(/url\(["']?([^"')]+)["']?\)/g)].map((m) => m[1]).filter((u) => !u.startsWith('data:') && !u.startsWith('#'));
  nodes.forEach((el, i) => {
    const c = cnodes[i];
    if (!c) return;
    c.setAttribute('data-cs', `c${i}`);
    const cs = getComputedStyle(el), def = defOf(el.localName, el.namespaceURI === SVG ? SVG : '');
    const decl = [], mine = {}, up = seen.get(el.parentElement);
    for (const p of PROPS) {
      const v = cs.getPropertyValue(p);
      mine[p] = v;
      if (!v) continue;
      if (i === 0 ? (v !== def[p] || INHERITED.test(p)) : up && INHERITED.test(p) ? v !== up[p] : v !== def[p]) decl.push(`${p}: ${v}`);
    }
    seen.set(el, mine);
    if (decl.length) css.push(`[data-cs="c${i}"] { ${decl.join('; ')}; }`);
    for (const ps of ['::before', '::after']) {
      const pc = getComputedStyle(el, ps);
      if (!pc.content || pc.content === 'none' || pc.content === 'normal') continue;
      const pd = [`content: ${pc.content}`];
      for (const p of PROPS) { const v = pc.getPropertyValue(p); if (v && v !== def[p]) pd.push(`${p}: ${v}`); }
      css.push(`[data-cs="c${i}"]${ps} { ${pd.join('; ')}; }`);
      for (const u of urlsIn(pc.backgroundImage)) assets.add(abs(u));
    }
    for (const u of urlsIn(cs.backgroundImage)) assets.add(abs(u));
    for (const u of urlsIn(cs.maskImage || cs.webkitMaskImage || '')) assets.add(abs(u));
    if (el.localName === 'img') { const s = el.currentSrc || el.src; if (s && !s.startsWith('data:')) { assets.add(s); c.setAttribute('src', s); } c.removeAttribute('srcset'); c.removeAttribute('sizes'); c.removeAttribute('loading'); }
    if (el.localName === 'video' && el.poster) { assets.add(abs(el.poster)); c.setAttribute('poster', abs(el.poster)); }
    if (el.localName === 'image' || el.localName === 'use') {
      const h = el.getAttribute('href') || el.getAttribute('xlink:href');
      if (h && !h.startsWith('#') && !h.startsWith('data:')) { const a = abs(h); assets.add(a.split('#')[0]); c.setAttribute('href', a); c.removeAttribute('xlink:href'); }
      else if (h && h.startsWith('#') && !root.querySelector(h)) { try { const t = document.querySelector(h); if (t) { const defs = clone.querySelector('defs[data-vs-sprite]') || clone.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'defs')); defs.setAttribute('data-vs-sprite', ''); defs.appendChild(t.cloneNode(true)); } } catch {} }
    }
    if ([...el.childNodes].some((n) => n.nodeType === 3 && /\p{L}{2,}/u.test(n.textContent))) {
      fonts.add(`${cs.fontFamily.split(',')[0].replace(/["']/g, '').trim()} ${cs.fontWeight}${cs.fontStyle === 'italic' ? ' italic' : ''}`);
      for (const n of el.childNodes) if (n.nodeType === 3) { const t = n.textContent.replace(/\s+/g, ' ').trim(); if (/\p{L}{2,}/u.test(t) && texts.length < 40 && !texts.includes(t)) texts.push(t); }
    }
  });
  for (const x of clone.querySelectorAll('script, noscript, iframe, template, source')) x.remove();
  for (const x of [clone, ...clone.getElementsByTagName('*')]) for (const a of [...x.attributes]) if (/^on/i.test(a.name) || /^data-(vs-cand|vs-group|astro-|v-|svelte-|reactid|framer-name)/.test(a.name)) x.removeAttribute(a.name);
  const walker = document.createTreeWalker(clone, NodeFilter.SHOW_COMMENT);
  for (const dead = []; walker.nextNode() || (dead.forEach((n) => n.remove()), false);) dead.push(walker.currentNode);
  const context = [];
  for (let p = root.parentElement, k = 0; p && k < 5; p = p.parentElement, k++) {
    const s = getComputedStyle(p), bits = [];
    if (s.perspective !== 'none') bits.push(`perspective: ${s.perspective}`);
    if (s.transform !== 'none') bits.push(`transform: ${s.transform}`);
    if (s.transformStyle === 'preserve-3d') bits.push('transform-style: preserve-3d');
    if (bits.length) context.push(`${p.localName}.${String(p.className).split(/\s+/)[0]}: ${bits.join('; ')}`);
  }
  frame.remove();
  const r = root.getBoundingClientRect();
  return { html: clone.outerHTML, computed: css.join('\n'), assets: [...assets].filter(Boolean), fonts: [...fonts], texts, context, rect: [r.left + scrollX, r.top + scrollY, r.width, r.height], truncated: nodes.length >= maxNodes };
}

/** The author rules (origin "regular") matching the element and its children, the variables they use, the keyframes they run. */
export async function matchedCss(send, sid, idx, maxNodes = 80) {
  const { root } = await send('DOM.getDocument', { depth: 0 }, sid);
  const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: `[data-vs-cand="${idx}"]` }, sid);
  if (!nodeId) return '';
  const { nodeIds } = await send('DOM.querySelectorAll', { nodeId, selector: '*' }, sid);
  const seen = new Set(), rules = [], vars = new Map(), kfs = new Map();
  const ruleText = (r) => {
    const body = (r.style?.cssText ?? '').trim();
    if (!body) return null;
    const sel = r.selectorList?.text ?? '';
    const media = (r.media ?? []).map((m) => m.text).filter(Boolean);
    return media.length ? `@media ${media[0]} { ${sel} { ${body} } }` : `${sel} { ${body} }`;
  };
  for (const id of [nodeId, ...nodeIds.slice(0, maxNodes)]) {
    let m;
    try { m = await send('CSS.getMatchedStylesForNode', { nodeId: id }, sid); } catch { continue; }
    const all = [...(m.matchedCSSRules ?? []), ...(m.pseudoElements ?? []).flatMap((p) => p.matches ?? [])];
    for (const x of all) {
      if (x.rule.origin !== 'regular') continue;
      const t = ruleText(x.rule);
      if (t && !seen.has(t)) { seen.add(t); rules.push(t); }
    }
    for (const inh of m.inherited ?? []) for (const x of inh.matchedCSSRules ?? []) {
      if (x.rule.origin !== 'regular') continue;
      for (const p of x.rule.style?.cssProperties ?? []) if (p.name.startsWith('--') && p.value != null) vars.set(p.name, p.value);
    }
    for (const k of m.cssKeyframesRules ?? []) {
      const name = k.animationName?.text;
      if (name && !kfs.has(name)) kfs.set(name, `@keyframes ${name} { ${(k.keyframes ?? []).map((f) => `${f.keyText?.text} { ${(f.style?.cssText ?? '').trim()} }`).join(' ')} }`);
    }
  }
  const text = rules.join('\n');
  const used = [...vars.entries()].filter(([n]) => text.includes(`var(${n}`) || [...vars.values()].some((v) => String(v).includes(`var(${n}`)));
  return [
    used.length ? `/* the page's variables these rules use */\n:root { ${used.map(([n, v]) => `${n}: ${v}`).join('; ')}; }` : '',
    `/* author rules matching the element and its children (${rules.length}) */\n${text}`,
    kfs.size ? `/* keyframes they run */\n${[...kfs.values()].join('\n')}` : '',
  ].filter(Boolean).join('\n\n') + '\n';
}

export async function download(urls, dir, deadline) {
  const map = new Map(), failed = [], names = new Set();
  await Promise.all(urls.slice(0, 12).map(async (u) => {
    try {
      const left = deadline - Date.now();
      if (left < 500) throw new Error('budget');
      const res = await fetch(u, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(Math.min(8000, left)) });
      if (!res.ok) throw new Error(String(res.status));
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > 4_000_000) throw new Error('too big');
      let base = slug(path.basename(new URL(u).pathname).replace(/\.[a-z0-9]+$/i, '')) || 'asset';
      const ext = (/\.([a-z0-9]{2,5})$/i.exec(new URL(u).pathname)?.[1] ?? (res.headers.get('content-type') ?? '').split('/')[1]?.split(/[;+]/)[0] ?? 'bin').toLowerCase();
      let name = `${base}.${ext}`, k = 2;
      while (names.has(name)) name = `${base}-${k++}.${ext}`;
      names.add(name);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, name), buf);
      map.set(u, `assets/${name}`);
    } catch { failed.push(u); }
  }));
  return { map, failed: [...failed, ...urls.slice(12)] };
}

async function scanBrowser(url, { exe, motion, picks, max, deadline, outDir, scheme = 'light' }) {
  const b = await openBrowser(exe, deadline);
  try {
    const { targetId } = await b.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId: sid } = await b.send('Target.attachToTarget', { targetId, flatten: true });
    await b.send('Page.enable', {}, sid);
    await b.send('Emulation.setDeviceMetricsOverride', { ...VIEW, deviceScaleFactor: 1, mobile: false }, sid);
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }, { name: 'prefers-reduced-motion', value: 'no-preference' }] }, sid).catch(() => {});
    const loaded = b.once('Page.loadEventFired', Math.max(1000, Math.min(20000, deadline - Date.now() - 20000)));
    const t0 = Date.now();
    await b.send('Page.navigate', { url }, sid);
    await loaded;
    const dbg = (w) => { if (process.env.VS_DEBUG) console.error(`${w} at ${Date.now() - t0} ms`); };
    dbg('loaded');
    const ev = async (expr, awaitPromise = false) => {
      const r = await b.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise }, sid);
      if (r.exceptionDetails) throw new Error(`in the page: ${r.exceptionDetails.exception?.description?.split('\n')[0] ?? r.exceptionDetails.text}`);
      return r.result.value;
    };
    // wake lazy images and scroll reveals, then back to the top; wait for fonts
    await ev(`(async () => { const h = Math.min(document.documentElement.scrollHeight, 9000); for (let y = 0; y < h; y += 700) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 90)); } scrollTo(0, 0); await document.fonts?.ready; await new Promise((r) => setTimeout(r, 500)); })()`, true).catch(() => {});
    // the page's words, for the film's facts (board-lint grounds every fact in the brand's own sources)
    try { savePageText(outDir, url, await ev('document.body ? document.body.innerText : ""')); } catch {}
    const motionSel = motion.filter((m) => m.where?.selector).map((m) => [m.id, m.where.selector]);
    const { found } = await ev(`(${collectInPage})(${JSON.stringify(motionSel)}, ${JSON.stringify(picks)})`);
    const chosen = rankCandidates(found, { motion, max });
    dbg('collected');
    await b.send('DOM.enable', {}, sid);
    await b.send('CSS.enable', {}, sid);
    const out = [];
    for (const c of chosen) {
      if (Date.now() > deadline - 2000) break;
      const dir = path.join(outDir, c.id);
      fs.rmSync(dir, { recursive: true, force: true });
      fs.mkdirSync(dir, { recursive: true });
      const x = await ev(`(${extractInPage})(${c.idx}, 400)`);
      if (!x) continue;
      c.rect = x.rect;
      c.texts = x.texts;
      c.what = whatFor(c);
      let assets = [], failed = [];
      if (c.kind !== 'canvas') {
        const dl = await download(x.assets, path.join(dir, 'assets'), deadline);
        failed = dl.failed;
        assets = [...dl.map.values()];
        fs.writeFileSync(path.join(dir, 'element.html'), rewriteUrls(x.html, dl.map) + '\n');
        fs.writeFileSync(path.join(dir, 'computed.css'), `/* computed style of each [data-cs] node in element.html, as the page shows it${x.truncated ? ' (first 400 nodes)' : ''} */\n${rewriteUrls(x.computed, dl.map)}\n`);
        dbg(`extracted ${c.id}`);
        let authored = '';
        try { authored = await matchedCss(b.send, sid, c.idx); } catch (e) { authored = `/* author rules not readable: ${e.message} */\n`; }
        fs.writeFileSync(path.join(dir, 'styles.css'), rewriteUrls(authored, dl.map));
      }
      dbg(`css ${c.id}`);
      try {
        const [rx, ry, rw, rh] = x.rect;
        const shot = await b.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: Math.max(0, rx), y: Math.max(0, ry), width: Math.max(1, Math.min(rw, 3000)), height: Math.max(1, Math.min(rh, 3000)), scale: 1 } }, sid);
        fs.writeFileSync(path.join(dir, 'shot.png'), Buffer.from(shot.data, 'base64'));
      } catch {}
      fs.writeFileSync(path.join(dir, 'notes.md'), notesFor(c, { url, motion, assets, failed, fonts: x.fonts, context: x.context }));
      dbg(`saved ${c.id}`);
      out.push(c);
    }
    return out;
  } finally { b.close(); }
}

// ---------------------------------------------------------------- static fallback (no browser)

/** The element matching a simple selector (".a", "#b", ".a.b", "tag.a") in raw HTML: its outerHTML, by balancing tags. */
export function staticElement(html, selector) {
  const m = /^([a-z][\w-]*)?((?:[.#][\w-]+)+)$/i.exec(String(selector).trim().split(/\s+/).pop() ?? '');
  if (!m) return null;
  const tagWant = m[1]?.toLowerCase();
  const classes = [...m[2].matchAll(/\.([\w-]+)/g)].map((x) => x[1]), idWant = /#([\w-]+)/.exec(m[2])?.[1];
  const open = /<([a-z][\w-]*)\b([^>]*)>/gi;
  for (let t; (t = open.exec(html));) {
    const [whole, tag, attrs] = t;
    if (tagWant && tag.toLowerCase() !== tagWant) continue;
    const cls = (/\bclass=["']([^"']*)["']/i.exec(attrs)?.[1] ?? '').split(/\s+/);
    const id = /\bid=["']([^"']*)["']/i.exec(attrs)?.[1];
    if (!classes.every((c) => cls.includes(c)) || (idWant && id !== idWant)) continue;
    if (/\/>$/.test(whole) || /^(img|input|br|hr|meta|link|source)$/i.test(tag)) return { tag, html: whole };
    const re = new RegExp(`<(/?)${tag}\\b[^>]*?(/?)>`, 'gi');
    re.lastIndex = t.index;
    let depth = 0;
    for (let x; (x = re.exec(html));) {
      if (x[2]) continue;
      depth += x[1] ? -1 : 1;
      if (depth === 0) return { tag, html: html.slice(t.index, re.lastIndex) };
    }
    return { tag, html: html.slice(t.index) };
  }
  return null;
}

/** The rules in `css` whose selectors mention a class or id used in `elementHtml`, plus the keyframes they run. */
export function staticRules(css, elementHtml) {
  const names = new Set();
  for (const m of elementHtml.matchAll(/\bclass=["']([^"']*)["']/gi)) for (const c of m[1].split(/\s+/)) if (c) names.add('.' + c);
  for (const m of elementHtml.matchAll(/\bid=["']([^"']*)["']/gi)) names.add('#' + m[1]);
  const hit = (sel) => [...names].some((n) => new RegExp(`${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`).test(sel));
  const rules = [], kf = new Map();
  const walk = (text, wrap) => {
    for (const b of blocks(text)) {
      const k = /^@(?:-webkit-)?keyframes\s+([\w-]+)/.exec(b.head);
      if (k) { kf.set(k[1], `@keyframes ${k[1]} {${b.body}}`); continue; }
      if (/^@(media|supports)/.test(b.head)) { walk(b.body, b.head); continue; }
      if (b.head.startsWith('@')) continue;
      if (hit(b.head)) rules.push(wrap ? `${wrap} { ${b.head} {${b.body}} }` : `${b.head} {${b.body}}`);
    }
  };
  walk(strip(css));
  const text = rules.join('\n');
  const used = [...kf.entries()].filter(([n]) => new RegExp(`\\b${n}\\b`).test(text)).map(([, v]) => v);
  return `/* author rules naming its classes (${rules.length}) */\n${text}\n${used.length ? `\n/* keyframes they run */\n${used.join('\n')}\n` : ''}`;
}

async function scanStatic(url, { motion, picks, max, deadline, outDir }) {
  const html = await get(url, deadline, 3_000_000);
  if (!html) throw new Error(`could not read ${url}`);
  try { savePageText(outDir, url, html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, '\n').replace(/&[a-z]+;/gi, ' ').replace(/\n\s*\n+/g, '\n')); } catch {}
  const abs = (h) => { try { return new URL(h.replace(/&amp;/g, '&'), url).href; } catch { return null; } };
  const cssUrls = [...new Set([...html.matchAll(/<link\b[^>]*rel=["']?[^"'>]*stylesheet[^>]*>/gi)].map((m) => /href=["']?([^"'\s>]+)/i.exec(m[0])?.[1]).filter(Boolean).map(abs).filter(Boolean))].slice(0, 12);
  const css = [[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n'), ...(await Promise.all(cssUrls.map((u) => get(u, deadline))))].join('\n');
  const tries = [...picks.map(([id, sel]) => ({ id, sel, role: 'pick' })), ...motion.filter((m) => m.where?.selector).map((m) => ({ id: m.id, sel: m.where.selector.replace(/::?[\w-]+/g, ''), role: 'motion', motion: m.id }))];
  const out = [];
  for (const t of tries) {
    if (out.length >= max) break;
    const el = staticElement(html, t.sel);
    if (!el) continue;
    const prev = out.find((o) => o.html.includes(el.html) || el.html.includes(o.html));
    if (prev) { if (t.motion && !prev.motion.includes(t.motion)) prev.motion.push(t.motion); if (el.html.length > prev.html.length) prev.html = el.html; continue; }
    const cls = /\bclass=["']([^"']*)["']/i.exec(el.html)?.[1] ?? '';
    out.push({ idx: out.length, role: t.role, tag: el.tag, cls, idAttr: '', rect: [0, 0, 0, 0], kind: el.tag === 'svg' ? 'svg' : /^(canvas|video)$/i.test(el.tag) ? 'canvas' : el.tag === 'img' ? 'image' : 'html', motion: t.motion ? [t.motion] : [], pickId: t.role === 'pick' ? t.id : null, html: el.html, selector: t.sel });
  }
  const ids = new Set();
  for (const c of out) {
    let id = c.pickId ? slug(c.pickId) : idFor(c), n = 2;
    while (ids.has(id)) id = `${idFor(c)}-${n++}`;
    ids.add(id);
    c.id = id;
    const ent = (t) => t.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
    c.texts = [...new Set([...c.html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').matchAll(/>([^<>]*\p{L}{2,}[^<>]*)</gu)].map((m) => ent(m[1]).replace(/\s+/g, ' ').trim()))].slice(0, 40);
    c.what = whatFor(c).replace(/, 0x0 px/, '');
    const dir = path.join(outDir, c.id);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const srcs = [...new Set([...c.html.matchAll(/\b(?:src|href|xlink:href|poster)=["']([^"'#][^"']*)["']/gi)].map((m) => abs(m[1])).filter((u) => u && !u.startsWith('data:')))];
    const dl = await download(srcs, path.join(dir, 'assets'), deadline);
    let h = c.html;
    for (const m of c.html.matchAll(/\b(?:src|href|xlink:href|poster)=["']([^"'#][^"']*)["']/gi)) { const a = abs(m[1]); if (a && dl.map.has(a)) h = h.split(m[1]).join(dl.map.get(a)); }
    fs.writeFileSync(path.join(dir, 'element.html'), h + '\n');
    fs.writeFileSync(path.join(dir, 'styles.css'), staticRules(css, c.html));
    fs.writeFileSync(path.join(dir, 'notes.md'), notesFor(c, { url, motion, assets: [...dl.map.values()], failed: dl.failed, mode: 'static' }));
  }
  return out;
}

// ---------------------------------------------------------------- run

/** cast_candidates entries, as brand.json keeps them (paths relative to the brand folder). */
export const candidateEntry = (c) => ({ id: c.id, name: castName(c.id), what: c.what, kind: c.kind, source_dir: `refs/source/${c.id}`, size: c.rect?.[2] ? [Math.round(c.rect[2]), Math.round(c.rect[3])] : null, motion: c.motion ?? [], texts: (c.texts ?? []).slice(0, 12), selector: c.selector ?? null });

export async function sourceScan(url, { brandDir, motion = [], picks = [], max = 6, budget = 60, chrome, staticOnly = false, scheme = 'light' } = {}) {
  const deadline = Date.now() + budget * 1000;
  const outDir = path.join(brandDir, 'refs', 'source');
  fs.mkdirSync(outDir, { recursive: true });
  const exe = staticOnly ? null : findChrome(chrome);
  let found, mode = 'browser', note = null;
  if (exe) {
    try { found = await scanBrowser(url, { exe, motion, picks, max, deadline, outDir, scheme }); }
    catch (e) { note = `browser pass failed (${e.message}), static pass instead`; }
  } else note = 'no browser found, static pass';
  if (!found) { mode = 'static'; found = await scanStatic(url, { motion, picks, max, deadline, outDir }); }
  const cast_candidates = found.map(candidateEntry);
  const index = { url, scanned: new Date().toISOString(), mode, ...(note ? { note } : {}), cast_candidates };
  writeJson(path.join(outDir, 'index.json'), index);
  return index;
}

/** Put cast_candidates into a brand.json, keeping everything else (brand-scout may be writing it too). */
export function mergeCandidates(file, list) {
  if (!fs.existsSync(file)) return false;
  withLock(file, () => { const b = readJson(file, {}); b.cast_candidates = list; writeJson(file, b); });
  return true;
}

if (isMain(import.meta.url)) cli(async (argv) => {
  const a = parseArgs(argv, { bool: ['static', 'no-merge'] });
  if (!a._[0] || !a['brand-dir']) throw new Error('usage: site-source.mjs <url> --brand-dir DIR [--project P]');
  const url = /^https?:\/\//.test(a._[0]) ? a._[0] : `https://${a._[0]}`;
  const brandDir = path.resolve(a['brand-dir']);
  const P = a.project ? path.resolve(a.project) : null;
  // picks: --pick id=selector, repeatable or comma-separated
  const rawPicks = argv.flatMap((x, i) => (x === '--pick' ? [argv[i + 1]] : x.startsWith('--pick=') ? [x.slice(7)] : [])).filter(Boolean).flatMap((x) => x.split(/,(?=[\w-]+=)/));
  const picks = rawPicks.map((x) => { const i = x.indexOf('='); return i > 0 ? [x.slice(0, i), x.slice(i + 1)] : [slug(x), x]; });
  const motion = [a.motion && readJson(path.resolve(a.motion), {}).site_motion, readJson(path.join(brandDir, 'brand.json'), {}).site_motion, P && readJson(path.join(P, 'brand.json'), {}).site_motion, P && readJson(path.join(P, 'site-motion.json'), {}).site_motion].find((x) => Array.isArray(x) && x.length) ?? [];
  const r = await sourceScan(url, { brandDir, motion, picks, max: Number(a.max) || 6, budget: Number(a.budget) || 60, chrome: a.chrome, staticOnly: a.static === true, scheme: a.scheme === 'dark' ? 'dark' : 'light' });
  if (P) writeJson(path.join(P, 'site-source.json'), { ...r, brand_dir: brandDir, cast_candidates: r.cast_candidates.map((c) => ({ ...c, source_abs: path.join(brandDir, c.source_dir) })) });
  const merged = a['no-merge'] ? [] : [path.join(brandDir, 'brand.json'), P && path.join(P, 'brand.json')].filter(Boolean).filter((f) => mergeCandidates(f, r.cast_candidates));
  console.log(`ok site-source: ${r.cast_candidates.length} object${r.cast_candidates.length === 1 ? '' : 's'} (${r.cast_candidates.map((c) => `${c.id}:${c.kind}`).join(', ') || 'none'}), ${r.mode}${r.note ? ` (${r.note})` : ''}${merged.length ? `, cast_candidates in ${merged.length} brand.json` : ''} -> ${path.join(brandDir, 'refs', 'source')}`);
}, HELP);
