#!/usr/bin/env node
// site-sections.mjs <url> [--project P] [--brand-dir DIR] : the WHOLE home page, section by section, saved so the film
// can show what the site really says and looks like (the problem, the process, the case studies, the testimonials...),
// not only its few animated objects. One scripted pass in a headless browser over the DevTools protocol.
// Per section, under <base>/sections/<id>/ (<base> = <brand-dir>/refs, or <project>/site):
//   shot.png       the section as the page shows it, after its reveal animations have run (at most 1800 px tall)
//   text.md        its visible words in reading order, headings as # / ##
//   element.html + computed.css + styles.css   the same source extraction site-source.mjs does
//   assets/        its images, background images and video posters
//   notes.md       what it is, its size, ground, counts, fonts
// and <base>/sections/index.json (the list), merged into brand.json -> sections.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, readJson, writeJson, cli, timingFact } from './lib/json.mjs';
import { isMain } from './lib/paths.mjs';
import { withLock } from './lib/events.mjs';
import { findChrome, openBrowser, extractInPage, matchedCss, download, rewriteUrls } from './site-source.mjs';

const HELP = `usage: site-sections.mjs <url> [--project P] [--brand-dir DIR] [--max 12] [--budget 60] [--chrome path]
                         [--scheme light|dark] [--force] [--append]
  captures the page section by section: sections/<id>/{shot.png, text.md, element.html, computed.css, styles.css,
  assets/, notes.md} and an index of { id, n, kind, heading, words, text_file, shot, source_dir, ground, size, images,
  cards, motion, clip, page }. kind: hero|problem|solution|process|features|proof|testimonials|logos|pricing|faq|cta|footer|other.
  With --brand-dir the folders go to DIR/refs/sections (+ index.json, merged into DIR/brand.json "sections");
  with --project also P/site-sections.json (absolute paths) and P/brand.json. With only --project: P/site/sections/.
  Adopts an earlier capture of the same page (P/site/sections or DIR/refs/sections) without opening a browser;
  --force captures again. --append captures a second page (e.g. /work, /pricing) into the same index: the sections
  already there stay, the new ones are numbered after them, get the page's path as "page" and the page slug in their id
  (s9-work-case-studies); the first section of an appended page is never the hero.
  Budget: --budget seconds in all (default 60); what is done is kept. Prints "ok site-sections: N sections (kinds) -> dir"
  or "ok site-sections: skipped (why)".`;
const VIEW = { width: 1440, height: 900 };
export const KINDS = ['hero', 'problem', 'solution', 'process', 'features', 'proof', 'testimonials', 'logos', 'pricing', 'faq', 'cta', 'footer', 'other'];

// ---------------------------------------------------------------- pure helpers (tested)

const slugOf = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32).replace(/-+$/, '');
const NOISE_ID = /^(section|sec|block|framer|radix|react|__|:r|\d)|[0-9a-f]{6,}|^[a-z]{1,2}\d/i;
/** The folder name of a section: s<n>-<slug>, the slug from the id attribute, else the heading, else the kind.
 *  Appended pages put their page slug first: s9-work-case-studies. */
export function sectionId(n, { idAttr, heading, kind, pageSlug } = {}) {
  const fromId = idAttr && !NOISE_ID.test(idAttr) ? slugOf(idAttr) : '';
  let slug = fromId || slugOf(heading) || slugOf(kind) || 'section';
  if (pageSlug) slug = `${pageSlug}-${slug}`;
  return `s${n}-${slug}`;
}
/** The slug of a page path: "/work/" -> "work", "/" -> "". */
export const pageSlug = (p) => slugOf(String(p ?? '/').replace(/^\/+|\/+$/g, '').replace(/\//g, '-'));
/** Numbering for an appended page: the next number after the sections already in the index. */
export const nextNumber = (existing = []) => existing.reduce((m, e) => Math.max(m, Number(e.n) || 0), 0) + 1;

const RE = {
  faq: /\bfaqs?\b|frequently asked|common questions|questions\b/i,
  pricing: /\bpricing\b|\bplans?\b|per month|\/mo\b|per seat|free trial/i,
  testimonials: /testimonial|what (our |the )?(clients?|customers?|people|users|founders|teams?) (are )?(say|saying|think)|loved by|customer stor|in their words|\breviews?\b/i,
  logos: /trusted by|used by|our (clients|partners|customers)|as seen|featured in|backed by|works with/i,
  process: /how (it|we) works?|our process|the process|\bsteps?\b|our approach|how we (work|help|do)|getting started in|from .* to /i,
  problem: /\bproblem|struggl|tired of|pain\b|painful|without|the cost of|why .*(fail|break|stall)|broken|frustrat|stuck|too (slow|many|much)|\bchallenge|the old way|sound familiar|drowning|wasting/i,
  solution: /\bsolution|introducing|meet |what we do|the answer|here'?s how|that'?s why|we (built|make|help)|one place|all in one|\bplatform\b/i,
  proof: /results|case stud|outcomes|impact|portfolio|selected work|our work|\bproof\b|by the numbers|stories/i,
  features: /features|capabilities|what you get|benefits|everything you need|built for|what'?s included|services|what we offer/i,
  cta: /get started|stop (planning|waiting)|start building|book a|contact|ready to|let'?s (talk|work|build)|start (now|free|today|your)|join (us|the)|schedule|request a|talk to/i,
};
/**
 * A guess at what a section is. `counts`: { images, cards, logos (small images), quotes, steps, prices, buttons, last }.
 * `allowHero: false` for the pages appended after the home page (their first section is not a hero).
 */
export function kindFor({ n, heading = '', text = '', tag = '', counts = {}, allowHero = true } = {}) {
  const c = counts, words = String(text).split(/\s+/).filter(Boolean).length, h = String(heading), head = `${h}\n${String(text).slice(0, 400)}`;
  if (String(tag).toLowerCase() === 'footer') return 'footer';
  if (n === 1 && allowHero) return 'hero';
  if ((c.quotes ?? 0) >= 1 && ((c.quotes ?? 0) >= 2 || RE.testimonials.test(head))) return 'testimonials';
  if (RE.testimonials.test(h)) return 'testimonials';
  if ((c.prices ?? 0) >= 2 || RE.pricing.test(h)) return 'pricing';
  if (RE.faq.test(h)) return 'faq';
  if ((c.logos ?? 0) >= 4 && words < 80) return 'logos';
  if (RE.logos.test(h) && (c.logos ?? 0) >= 2) return 'logos';
  if ((c.steps ?? 0) >= 3 || RE.process.test(h)) return 'process';
  if (RE.problem.test(h)) return 'problem';
  if (RE.solution.test(h)) return 'solution';
  if (RE.proof.test(h)) return 'proof';
  if (RE.features.test(h) || (c.cards ?? 0) >= 3) return 'features';
  if (RE.cta.test(h) || (c.last && words < 60 && (c.buttons ?? 0) >= 1)) return 'cta';
  if (RE.problem.test(head)) return 'problem';
  if (RE.testimonials.test(head)) return 'testimonials';
  if (RE.process.test(head) && (c.cards ?? 0) >= 2) return 'process';
  return 'other';
}

/** Words in a text.md (headings count, the # marks do not). */
export const wordCount = (md) => String(md).replace(/^[#\-\s]+/gm, '').split(/\s+/).filter(Boolean).length;

/** One short paragraph for notes.md. */
export function notesFor(e, { fonts = [], skipped = [], truncated = false, url = '' } = {}) {
  return [
    `# ${e.id}: ${e.kind}${e.heading ? `, "${e.heading}"` : ''}`,
    `A ${e.kind} section of ${url || 'the page'}${e.page && e.page !== '/' ? ` (${e.page})` : ''}, ${e.size[0]} x ${e.size[1]} px at a ${VIEW.width} px window, on ${e.ground ?? 'an unknown ground'}. ${e.words} words, ${e.images.length} saved image${e.images.length === 1 ? '' : 's'}, ${e.cards} repeated card${e.cards === 1 ? '' : 's'}${e.motion.length ? `, the site motion ${e.motion.map((m) => `\`${m}\``).join(', ')}` : ''}.${fonts.length ? ` Fonts: ${fonts.join(', ')}.` : ''}`,
    e.pinned ? 'The section pins one scene while the page scrolls: shot.png is that scene, not the whole scroll track.' : '',
    'Files: `shot.png` (the section as shown), `text.md`, `element.html` (nodes tagged `data-cs`), `computed.css`, `styles.css`, `assets/`.',
    truncated ? 'element.html is long: computed.css covers only its first 400 nodes.' : '',
    ...skipped.map((s) => `Skipped: ${s}.`), '',
  ].filter((x) => x !== '').join('\n\n') + '\n';
}

/** Index paths (relative to the folder holding sections/) made absolute against `base`. */
export const absolutize = (list, base) => list.map((e) => ({ ...e, text_file: e.text_file && path.join(base, e.text_file), shot: e.shot && path.join(base, e.shot), source_dir: e.source_dir && path.join(base, e.source_dir), images: (e.images ?? []).map((i) => path.join(base, i)) }));
/** The same list with a prefix on every path ("refs/": relative to the brand folder, as brand.json keeps them). */
export const prefixed = (list, prefix) => list.map((e) => ({ ...e, text_file: e.text_file && prefix + e.text_file, shot: e.shot && prefix + e.shot, source_dir: e.source_dir && prefix + e.source_dir, images: (e.images ?? []).map((i) => prefix + i) }));
/** A sections file's list, whether it is a bare array or { sections }. */
export const listOf = (j) => (Array.isArray(j) ? j : Array.isArray(j?.sections) ? j.sections : []);
const samePage = (a, b) => { try { const x = new URL(a), y = new URL(b); return x.host === y.host && x.pathname.replace(/\/$/, '') === y.pathname.replace(/\/$/, ''); } catch { return true; } };

/** Put `sections` into a brand.json (under the same lock site-source uses). */
export function mergeSections(file, list) {
  if (!fs.existsSync(file)) return false;
  withLock(file, () => { const b = readJson(file, {}); b.sections = list; writeJson(file, b); });
  return true;
}

// ---------------------------------------------------------------- in the page

// Finds the sections in page order, tags each data-vs-cand="<i>", and describes them.
function discoverInPage(motionSel, maxN) {
  const W = innerWidth, round = (x) => Math.round(x);
  const hidden = /^(SCRIPT|STYLE|LINK|NOSCRIPT|TEMPLATE|META)$/;
  const geo = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; };
  const live = (el) => { if (hidden.test(el.tagName)) return false; const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && cs.position !== 'fixed'; };
  const kids = (el) => [...el.children].filter(live);
  const navLike = (el) => el.tagName === 'NAV' || (el.tagName === 'HEADER' && geo(el).h < 300) || el.tagName === 'ASIDE';
  const root = document.querySelector('main, [role="main"]') || document.body;
  let level = kids(root);
  for (let g = 0; g < 4; g++) {
    const real = level.filter((c) => !navLike(c) && c.tagName !== 'FOOTER' && geo(c).h >= 40);
    if (real.length === 1 && real[0].tagName !== 'SECTION' && kids(real[0]).length >= 2) {
      const i = level.indexOf(real[0]);
      level = [...level.slice(0, i), ...kids(real[0]), ...level.slice(i + 1)];
    } else break;
  }
  // a plain div that groups two or more sections
  level = level.flatMap((c) => (c.tagName !== 'SECTION' && kids(c).filter((k) => k.tagName === 'SECTION').length >= 2 ? kids(c) : [c]));
  const pool = [...level];
  if (root !== document.body) for (const c of kids(document.body)) if (!c.contains(root) && !root.contains(c) && (c.tagName === 'FOOTER' || c.tagName === 'SECTION' || (c.tagName === 'HEADER' && geo(c).h >= 300))) pool.push(c);
  for (const f of document.querySelectorAll('footer')) if (live(f) && !pool.some((p) => p.contains(f) || f.contains(p)) && !f.closest('section, article')) pool.push(f);
  let list = [...new Set(pool)].filter((el) => !navLike(el)).map((el) => ({ el, g: geo(el) })).filter(({ el, g }) => g.w >= W * 0.5 && g.h >= 1);
  list.sort((a, b) => a.g.y - b.g.y);
  list = list.filter(({ el }, i) => !list.some((o, j) => j !== i && o.el !== el && o.el.contains(el)));
  // slivers (dividers, spacers) are dropped; the rest must be tall enough
  list = list.filter(({ el, g }) => g.h >= (el.tagName === 'FOOTER' ? 80 : 200));
  if (list.length > maxN) { const foot = list[list.length - 1].el.tagName === 'FOOTER'; list = foot ? [...list.slice(0, maxN - 1), list[list.length - 1]] : list.slice(0, maxN); }
  const motionIds = (el) => motionSel.filter(([, sel]) => { try { return el.matches(sel) || !!el.querySelector(sel); } catch { return false; } }).map(([id]) => id);
  const hex = (s) => { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(s); return m && (m[4] === undefined || +m[4] > 0.5) ? '#' + [m[1], m[2], m[3]].map((x) => (+x).toString(16).padStart(2, '0')).join('') : null; };
  const ground = (el) => { for (let p = el; p; p = p.parentElement) { const h = hex(getComputedStyle(p).backgroundColor); if (h) return h; } return '#ffffff'; };
  const clean = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();
  const INL = new Set(['a', 'span', 'strong', 'em', 'b', 'i', 'br', 'small', 'mark', 'code', 'sup', 'sub', 'u', 'abbr', 'time', 'cite', 's', 'wbr', 'label']);
  const pathOf = (el) => { const bits = []; for (let p = el; p && p !== document.body; p = p.parentElement) bits.unshift(`${p.localName}:nth-child(${[...p.parentElement.children].indexOf(p) + 1})`); return 'body > ' + bits.join(' > '); };
  return list.map(({ el, g }, i) => {
    el.dataset.vsCand = String(i);
    const lines = [], seen = new Set();
    const emit = (t, li) => { if (!t || !/\p{L}|\d/u.test(t)) return; const l = li ? `- ${t}` : t; if (seen.has(l)) return; seen.add(l); lines.push(l); };
    const walk = (e) => {
      if (!live(e) && e !== el) return;
      if (/^(script|style|noscript|svg|template|iframe|canvas|video)$/i.test(e.localName)) return;
      const h = /^h([1-6])$/.exec(e.localName);
      if (h) { const t = clean(e.innerText); if (t && !seen.has(`#${t}`)) { seen.add(`#${t}`); lines.push(`${h[1] === '1' ? '#' : '##'} ${t}`); } return; }
      const ch = [...e.children];
      if (ch.length && !ch.every((k) => INL.has(k.localName)) || !ch.length && !e.childNodes.length) { for (const n of e.childNodes) { if (n.nodeType === 3) emit(clean(n.textContent)); else if (n.nodeType === 1) walk(n); } return; }
      emit(clean(e.innerText ?? e.textContent), e.localName === 'li');
    };
    walk(el);
    const text = lines.join('\n');
    const headEl = el.querySelector('h1, h2, h3');
    const heading = clean(headEl?.innerText) || clean(lines.find((l) => !l.startsWith('#') && l.length < 90)?.replace(/^- /, '')) || '';
    // counts
    const vis = (e, w, h) => { const r = e.getBoundingClientRect(); return r.width >= w && r.height >= h && live(e); };
    const imgs = [...el.querySelectorAll('img, picture img')].filter((e) => vis(e, 24, 12));
    const svgs = [...el.querySelectorAll('svg')].filter((e) => !e.closest('button, a') || true).filter((e) => vis(e, 24, 12));
    let bg = 0;
    for (const e of el.querySelectorAll('*')) { if (/url\(/.test(getComputedStyle(e).backgroundImage) && vis(e, 60, 60)) bg++; }
    const posters = [...el.querySelectorAll('video')].filter((e) => e.poster).length;
    const logos = [...imgs, ...svgs].filter((e) => { const r = e.getBoundingClientRect(); return r.width <= 220 && r.height <= 80 && r.width >= 24; }).length;
    const quotes = el.querySelectorAll('blockquote, [class*="testimonial" i], [class*="quote" i]').length || lines.filter((l) => /^["“”‘].{30,}["”’]$/.test(l)).length;
    const steps = [...el.querySelectorAll('*')].filter((e) => !e.children.length && /^(0?[1-9]\.?|step\s*0?[1-9]\b.*)$/i.test(clean(e.textContent))).length;
    const prices = (text.match(/[$€£₹]\s?\d/g) || []).length;
    const buttons = el.querySelectorAll('button, a[class*="btn" i], a[class*="button" i]').length;
    let cards = 0;
    for (const p of [el, ...el.querySelectorAll('*')]) {
      const by = new Map();
      for (const c of p.children) { const r = c.getBoundingClientRect(); if (r.width < 120 || r.height < 70 || !live(c) || !clean(c.innerText) && !c.querySelector('img, svg')) continue; const k = c.localName + '|' + (typeof c.className === 'string' ? c.className : ''); by.set(k, (by.get(k) ?? 0) + 1); }
      for (const n of by.values()) if (n >= 2) cards = Math.max(cards, n);
    }
    let pin = 0;
    if (g.h > innerHeight * 1.4) for (const e of el.querySelectorAll('*')) { if (getComputedStyle(e).position !== 'sticky') continue; const r = e.getBoundingClientRect(); if (r.width >= W * 0.8 && r.height >= innerHeight * 0.6) { pin = Math.round(Math.min(r.height, innerHeight)); break; } }
    const fonts = new Set();
    for (const e of [el.querySelector('h1, h2, h3'), el.querySelector('p, li')]) if (e) { const cs = getComputedStyle(e); fonts.add(`${cs.fontFamily.split(',')[0].replace(/["']/g, '').trim()} ${cs.fontWeight}`); }
    return { idx: i, tag: el.localName, idAttr: el.id || '', rect: [g.x, g.y, g.w, g.h], text, heading, ground: ground(el), motion: motionIds(el), selector: pathOf(el), pin, fonts: [...fonts],
      counts: { images: imgs.length + svgs.length + bg + posters, cards, logos, quotes, steps, prices, buttons } };
  });
}

// ---------------------------------------------------------------- capture

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function capture(url, { exe, motion, max, deadline, secDir, scheme, pageUrl, start, appendMode, page, existingIds }) {
  const b = await openBrowser(exe, deadline);
  const out = [];
  let note = null;
  try {
    const { targetId } = await b.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId: sid } = await b.send('Target.attachToTarget', { targetId, flatten: true });
    await b.send('Page.enable', {}, sid);
    await b.send('Emulation.setDeviceMetricsOverride', { ...VIEW, deviceScaleFactor: 2, mobile: false }, sid);
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }, { name: 'prefers-reduced-motion', value: 'no-preference' }] }, sid).catch(() => {});
    const loaded = b.once('Page.loadEventFired', Math.max(1000, Math.min(20000, deadline - Date.now() - 20000)));
    await b.send('Page.navigate', { url }, sid);
    await loaded;
    const ev = async (expr, awaitPromise = false) => {
      const r = await b.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise }, sid);
      if (r.exceptionDetails) throw new Error(`in the page: ${r.exceptionDetails.exception?.description?.split('\n')[0] ?? r.exceptionDetails.text}`);
      return r.result.value;
    };
    // scroll slowly to the bottom once (lazy content, scroll reveals), then back to the top and let it settle
    await ev(`(async () => { for (let y = 0, k = 0; k < 40; k++) { const h = Math.min(document.documentElement.scrollHeight, 24000); if (y >= h) break; y += 500; scrollTo(0, y); await new Promise((r) => setTimeout(r, 140)); } await new Promise((r) => setTimeout(r, 400)); scrollTo(0, 0); await document.fonts?.ready; await new Promise((r) => setTimeout(r, 700)); })()`, true).catch(() => {});
    const motionSel = motion.filter((m) => m.where?.selector).map((m) => [m.id, String(m.where.selector).replace(/::?(before|after|hover|focus|focus-visible|active|first-line|first-letter|placeholder|marker)\b/g, '').trim()]).filter(([, s]) => s);
    const found = await ev(`(${discoverInPage})(${JSON.stringify(motionSel)}, ${Math.max(1, max)})`);
    if (!found?.length) throw new Error('no sections found on the page');
    // fixed and sticky bars (the nav) outside the sections would sit on every screenshot
    await ev(`(() => { for (const e of document.querySelectorAll('body *')) { if (e.closest('[data-vs-cand]')) continue; const p = getComputedStyle(e).position; if ((p === 'fixed' || p === 'sticky') && !e.querySelector('[data-vs-cand]')) e.style.visibility = 'hidden'; } })()`).catch(() => {});
    await b.send('DOM.enable', {}, sid);
    await b.send('CSS.enable', {}, sid);
    const first = start;
    const t1 = Date.now() + (deadline - Date.now()) * 0.7;
    const work = [];
    let n = first;
    for (const f of found) {
      if (Date.now() > t1 && out.length) { note = `the time ran out after ${out.length} of ${found.length} sections`; break; }
      const [rx, ry, rw, rh] = f.rect;
      const kind = kindFor({ n, heading: f.heading, text: f.text, tag: f.tag, counts: { ...f.counts, last: f === found[found.length - 1] }, allowHero: !appendMode });
      let id = sectionId(n, { idAttr: f.idAttr, heading: f.heading, kind, pageSlug: appendMode ? pageSlug(page) : '' });
      while (existingIds.has(id)) id += '-b';
      existingIds.add(id);
      const dir = path.join(secDir, id);
      fs.rmSync(dir, { recursive: true, force: true });
      fs.mkdirSync(dir, { recursive: true });
      // as the page shows it: scrolled to, its reveal given a moment
      // a section that pins one scene while the page scrolls is shown as that scene (the pane), not its empty scroll track
      await ev(`scrollTo(0, ${Math.max(0, Math.round(f.pin ? ry : ry - 80))})`).catch(() => {});
      await sleep(650);
      try {
        const shot = await b.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: Math.max(0, rx), y: Math.max(0, ry), width: Math.max(1, Math.min(rw, 1440)), height: Math.max(1, Math.min(f.pin || rh, 1800)), scale: 1 } }, sid);
        fs.writeFileSync(path.join(dir, 'shot.png'), Buffer.from(shot.data, 'base64'));
      } catch (e) { note = `a screenshot failed (${e.message})`; }
      fs.writeFileSync(path.join(dir, 'text.md'), f.text + '\n');
      const skipped = [];
      let x = null, assets = [];
      try { x = await ev(`(${extractInPage})(${f.idx}, 400)`); } catch (e) { skipped.push(`element.html, computed.css (${e.message})`); }
      if (x) {
        const dl = await download(x.assets, path.join(dir, 'assets'), deadline);
        assets = [...dl.map.values()];
        fs.writeFileSync(path.join(dir, 'element.html'), rewriteUrls(x.html, dl.map) + '\n');
        fs.writeFileSync(path.join(dir, 'computed.css'), `/* computed style of each [data-cs] node in element.html, as the page shows it${x.truncated ? ' (first 400 nodes)' : ''} */\n${rewriteUrls(x.computed, dl.map)}\n`);
        work.push({ f, dl });
      }
      const rel = `sections/${id}`;
      const heading = f.heading.slice(0, 120);
      const entry = { id, n, kind, heading, words: wordCount(f.text), text_file: `${rel}/text.md`, shot: `${rel}/shot.png`, source_dir: rel, ground: f.ground,
        size: [Math.round(rw), Math.round(rh)], images: assets.map((a) => `${rel}/${a}`), cards: f.counts.cards, motion: f.motion, clip: null, ...(f.pin ? { pinned: true } : {}), page, url: pageUrl, top: Math.round(ry), selector: f.selector };
      out.push({ entry, f, dir, skipped, truncated: !!x?.truncated, idx: f.idx, dl: x ? true : false });
      n++;
    }
    // the author rules: the slow part, as far as the time goes
    for (const o of out) {
      if (!o.dl) continue;
      if (Date.now() > deadline - 2500) { o.skipped.push('styles.css (the time ran out)'); continue; }
      try {
        const css = await matchedCss(b.send, sid, o.idx, 60);
        const dlMap = new Map(); // urls in rules stay absolute: the assets are the ones element.html uses
        fs.writeFileSync(path.join(o.dir, 'styles.css'), rewriteUrls(css, dlMap));
      } catch (e) { o.skipped.push(`styles.css (${e.message})`); }
    }
    for (const o of out) fs.writeFileSync(path.join(o.dir, 'notes.md'), notesFor(o.entry, { fonts: o.f.fonts, skipped: o.skipped, truncated: o.truncated, url: pageUrl }));
    return { entries: out.map((o) => o.entry), note };
  } finally { b.close(); }
}

// ---------------------------------------------------------------- run

function finalize({ list, base, brandDir, P, prefix }) {
  const merged = [];
  if (brandDir) {
    writeJson(path.join(base, 'sections', 'index.json'), list);
    if (mergeSections(path.join(brandDir, 'brand.json'), prefixed(list, prefix))) merged.push('brand');
  } else if (P) writeJson(path.join(base, 'sections', 'index.json'), list);
  if (P) {
    writeJson(path.join(P, 'site-sections.json'), absolutize(list, base));
    if (mergeSections(path.join(P, 'brand.json'), prefixed(list, prefix))) merged.push('project');
  }
  return merged;
}

if (isMain(import.meta.url)) cli(async (argv) => {
  const a = parseArgs(argv, { bool: ['force', 'append'] });
  if (!a._[0]) throw new Error('usage: site-sections.mjs <url> [--project P] [--brand-dir DIR]');
  if (!a['brand-dir'] && !a.project) throw new Error('site-sections: say where to save (--brand-dir or --project)');
  const url = /^https?:\/\//.test(a._[0]) ? a._[0] : `https://${a._[0]}`;
  const brandDir = a['brand-dir'] ? path.resolve(a['brand-dir']) : null;
  const P = a.project ? path.resolve(a.project) : null;
  const base = brandDir ? path.join(brandDir, 'refs') : path.join(P, 'site');
  const secDir = path.join(base, 'sections'), indexFile = path.join(secDir, 'index.json');
  const prefix = brandDir ? 'refs/' : 'site/';
  const append = a.append === true;
  const page = (() => { try { return new URL(url).pathname || '/'; } catch { return '/'; } })();
  const done = (list, how, extra = '') => {
    const merged = finalize({ list, base, brandDir, P, prefix });
    timingFact({ sections: list.length });
    console.log(`ok site-sections: ${list.length} section${list.length === 1 ? '' : 's'} (${list.map((e) => e.kind).join(', ') || 'none'})${how}${extra}${merged.length ? `, in ${merged.length} brand.json` : ''} -> ${secDir}`);
  };
  const existing = listOf(readJson(indexFile, []));
  if (!append && !a.force) {
    if (brandDir && existing.length && (!existing[0].url || samePage(existing[0].url, url))) return done(existing, ' (already captured)');
    const mine = P && path.join(P, 'site', 'sections');
    if (brandDir && mine && fs.existsSync(path.join(mine, 'index.json')) && !fs.existsSync(indexFile)) {
      const list = listOf(readJson(path.join(mine, 'index.json'), []));
      if (list.length && (!list[0].url || samePage(list[0].url, url))) {
        fs.mkdirSync(path.dirname(secDir), { recursive: true });
        fs.cpSync(mine, secDir, { recursive: true });
        return done(list, ' (adopted from the project)');
      }
    }
    if (!brandDir && existing.length && (!existing[0].url || samePage(existing[0].url, url))) return done(existing, ' (already captured)');
  }
  const exe = findChrome(a.chrome);
  const skip = (why) => { if (!existing.length) writeJson(indexFile, []); if (P) writeJson(path.join(P, 'site-sections.json'), []); console.log(`ok site-sections: skipped (${String(why).split('\n')[0].slice(0, 160)})`); };
  if (!exe) return skip('no headless browser (install the engine first)');
  const motion = [brandDir && readJson(path.join(brandDir, 'brand.json'), {}).site_motion, P && readJson(path.join(P, 'brand.json'), {}).site_motion, P && readJson(path.join(P, 'site-motion.json'), {}).site_motion].find((x) => Array.isArray(x) && x.length) ?? [];
  fs.mkdirSync(secDir, { recursive: true });
  const kept = append ? existing : [];
  let r;
  try {
    r = await capture(url, { exe, motion, max: Number(a.max) || 12, deadline: Date.now() + (Number(a.budget) || 60) * 1000, secDir, scheme: a.scheme === 'dark' ? 'dark' : 'light', pageUrl: url, start: nextNumber(kept), appendMode: append, page, existingIds: new Set(kept.map((e) => e.id)) });
  } catch (e) { return skip(e.message || e); }
  done([...kept, ...r.entries], '', r.note ? `; ${r.note}` : '');
}, HELP);
