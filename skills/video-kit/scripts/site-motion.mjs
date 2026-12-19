#!/usr/bin/env node
// site-motion.mjs <url> [--out file] [--project P] : how the site itself moves, as data, in one scripted pass.
// Fetches the page, its stylesheets and its scripts (in parallel, capped), and extracts @keyframes and where they are
// used, transitions, hover states, marquees, scroll reveals, cursor effects, animated media (video, Lottie, canvas,
// animated SVG) and the motion libraries behind them. No model reads raw CSS: brand-scout reads this file's output.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, writeJson, cli } from './lib/json.mjs';
import { isMain } from './lib/paths.mjs';

const HELP = `usage: site-motion.mjs <url> [--out site-motion.json] [--project P] [--budget 45]
  writes { url, libraries, keyframes, animations, transitions, hovers, media, scroll, cursor, eases, site_motion }.
  site_motion is a ready list of candidates in brand.json's shape: [{ id, what, where, trigger, duration_ms, easing,
  properties, impact: high|medium|low, recreate }], strongest first. --project writes <P>/site-motion.json.
  Budget: every request times out at 8 s and the whole pass at --budget seconds (default 45).
  Prints "ok site-motion: N candidates (H high), libraries: ..."`;
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36';

const LIBS = [
  ['GSAP', /gsap|greensock|TweenMax|TweenLite/i], ['GSAP ScrollTrigger', /ScrollTrigger/], ['Framer Motion', /framer-motion|motion\/react|data-framer|framerusercontent/i],
  ['Lenis', /lenis/i], ['Locomotive Scroll', /locomotive-scroll|data-scroll-container/i], ['Lottie', /lottie|bodymovin|dotlottie/i], ['Rive', /rive-app|@rive|\.riv\b/i],
  ['three.js', /three(\.module)?(\.min)?\.js|THREE\.WebGLRenderer|@react-three/i], ['Swiper', /swiper/i], ['AOS', /data-aos|aos\.js/i], ['anime.js', /animejs|anime\.min\.js/i],
  ['Barba', /barba/i], ['SplitType', /split-?type|SplitText|splitting\.js/i], ['Webflow interactions', /data-wf-|webflow\.js/i], ['Motion One', /motion\.dev|@motionone/i],
];

export async function get(url, deadline, max = 1_500_000) {
  const left = deadline - Date.now();
  if (left < 300) return '';
  try {
    const res = await fetch(url, { headers: { 'user-agent': UA, accept: '*/*' }, redirect: 'follow', signal: AbortSignal.timeout(Math.min(8000, left)) });
    if (!res.ok) return '';
    return (await res.text()).slice(0, max);
  } catch { return ''; }
}

const ms = (v) => { const m = /^(-?[\d.]+)(ms|s)$/.exec(String(v).trim()); return m ? Math.round(parseFloat(m[1]) * (m[2] === 's' ? 1000 : 1)) : null; };
const EASE = /cubic-bezier\([^)]*\)|steps\([^)]*\)|linear\([^)]*\)|ease-in-out|ease-in|ease-out|ease|linear|step-start|step-end/;
export const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const propsOf = (body) => [...new Set([...body.matchAll(/(?:^|[;{\s])([a-z-]+)\s*:/g)].map((m) => m[1]).filter((p) => !p.startsWith('animation') && !p.startsWith('-')))];

/** Balanced-brace blocks: [{ head, body }] at one nesting level. */
export function blocks(css) {
  const out = [];
  let depth = 0, start = 0, headStart = 0;
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === '{') { if (depth === 0) start = i; depth++; }
    else if (c === '}') { depth--; if (depth === 0) { out.push({ head: css.slice(headStart, start).trim(), body: css.slice(start + 1, i) }); headStart = i + 1; } if (depth < 0) depth = 0; }
    else if (c === ';' && depth === 0) headStart = i + 1;
  }
  return out;
}

/** Everything the CSS says about motion. */
export function parseCss(cssText) {
  const css = strip(cssText);
  const keyframes = new Map(), rules = [];
  const walk = (text) => {
    for (const b of blocks(text)) {
      const kf = /^@(?:-webkit-)?keyframes\s+([\w-]+)/.exec(b.head);
      if (kf) { if (!keyframes.has(kf[1])) keyframes.set(kf[1], { name: kf[1], stops: blocks(b.body).length, properties: propsOf(b.body), body: b.body.replace(/\s+/g, ' ').slice(0, 300) }); continue; }
      if (/^@(media|supports|layer|container)/.test(b.head)) { walk(b.body); continue; }
      if (b.head.startsWith('@')) continue;
      rules.push({ selector: b.head.replace(/\s+/g, ' ').slice(0, 140), body: b.body });
    }
  };
  walk(css);
  const animations = [], transitions = [], hovers = [];
  let cursorNone = false, scrollTimeline = false;
  for (const r of rules) {
    const decl = Object.fromEntries([...r.body.matchAll(/([\w-]+)\s*:\s*([^;]+)/g)].map((m) => [m[1].toLowerCase(), m[2].trim()]));
    const an = decl.animation ?? decl['-webkit-animation'];
    const name = decl['animation-name'] ?? (an ? an.split(/[\s,]+/).find((t) => keyframes.has(t)) : null);
    if (name && keyframes.has(name)) {
      const all = `${an ?? ''} ${decl['animation-duration'] ?? ''} ${decl['animation-timing-function'] ?? ''} ${decl['animation-iteration-count'] ?? ''}`;
      const times = (all.match(/-?[\d.]+m?s\b/g) ?? []).map(ms).filter((x) => x != null);
      animations.push({ selector: r.selector, name, duration_ms: times[0] ?? null, delay_ms: times[1] ?? null, easing: (all.match(EASE) ?? [null])[0], infinite: /infinite/.test(all) });
    }
    if (decl['animation-timeline'] || /animation-timeline/.test(r.body)) scrollTimeline = true;
    const tr = decl.transition ?? decl['-webkit-transition'];
    if (tr && !/^none|^all 0s/.test(tr)) {
      const t = (tr.match(/[\d.]+m?s\b/g) ?? []).map(ms).filter((x) => x != null);
      const d = t[0] ?? ms(decl['transition-duration'] ?? '') ?? null;
      if (d) transitions.push({ selector: r.selector, properties: [...new Set(tr.replace(/\([^)]*\)/g, '').split(',').map((x) => x.trim().split(/\s+/)[0]).filter(Boolean))].slice(0, 5), duration_ms: d, easing: (tr.match(EASE) ?? [decl['transition-timing-function'] ?? null])[0] });
    }
    if (/:hover/.test(r.selector)) { const p = propsOf(r.body).filter((x) => /transform|scale|translate|rotate|opacity|background|color|box-shadow|clip-path|filter|width|height|letter-spacing/.test(x)); if (p.length) hovers.push({ selector: r.selector, properties: p.slice(0, 6), transform: decl.transform ?? null }); }
    if (/cursor\s*:\s*none/.test(r.body)) cursorNone = true;
  }
  return { keyframes: [...keyframes.values()], animations, transitions, hovers, cursorNone, scrollTimeline };
}

const top = (list, key, n) => { const m = new Map(); for (const x of list) { const k = key(x); if (k == null) continue; m.set(k, (m.get(k) ?? 0) + 1); } return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([value, count]) => ({ value, count })); };
const recreateFor = (props, body = '') => {
  const p = props.join(' ');
  if (/clip-path|mask/.test(p)) return 'a mask that opens: animate a clip-path or wrap the element in the toolkit\'s MaskIn';
  if (/stroke-dash/.test(p)) return 'a line that draws itself: animate strokeDashoffset on the real SVG path (evolvePath from @remotion/paths)';
  if (/transform/.test(p) && /rotate/.test(body)) return 'rotate the real element with the brand spring; keep the same angle and pivot';
  if (/transform/.test(p) && /scale/.test(body)) return 'scale the real element from the site\'s start size to rest with the same easing';
  if (/transform/.test(p)) return 'move the real element along the same path with the same easing (useMo().ease with the site\'s duration)';
  if (/opacity/.test(p)) return 'fade with a small move; never opacity alone';
  if (/background|color/.test(p)) return 'animate the colour between the same brand colours over the same time';
  return 'rebuild it with the same properties, duration and easing';
};

/** Turn what was found into site_motion candidates, strongest first. */
export function candidates({ css, html, scripts, libraries, url }) {
  const out = [];
  const add = (c) => out.push({ where: { url, selector: c.selector ?? null }, duration_ms: null, easing: null, properties: [], ...c, selector: undefined });
  const kfBy = new Map(css.keyframes.map((k) => [k.name, k]));
  // animated media on the page
  const videos = [...html.matchAll(/<video\b[^>]*>/gi)].map((m) => m[0]).filter((t) => /autoplay|loop|muted/i.test(t));
  if (videos.length) add({ id: 'hero-video', what: `${videos.length} looping or autoplaying video${videos.length > 1 ? 's' : ''} on the page`, selector: 'video', trigger: 'load', properties: ['video'], impact: 'high', recreate: 'do not screen-record it: rebuild what the video shows with the brand\'s real elements in code, or use the brand\'s own footage if the user supplies it' });
  if (/<lottie-player|<dotlottie|lottie\.loadAnimation|data-animation-path|\.lottie\b/i.test(html + scripts)) add({ id: 'lottie', what: 'a Lottie animation', selector: 'lottie-player', trigger: 'load', properties: ['vector animation'], impact: 'high', recreate: 'rebuild its shapes as SVG and animate them with springs on the beat; keep its order of events' });
  if (/<canvas\b/i.test(html) && /three\.js|WebGL|Rive/i.test(libraries.join(' ') + scripts.slice(0, 200000))) add({ id: 'canvas-scene', what: 'a canvas or WebGL scene', selector: 'canvas', trigger: 'load', properties: ['canvas'], impact: 'high', recreate: 'take its idea (the object, how it turns, the light) and rebuild a simpler version with layered SVG and transforms' });
  if (/<animate(Transform|Motion)?\b/i.test(html)) add({ id: 'svg-smil', what: 'an SVG that animates itself', selector: 'svg', trigger: 'load', properties: ['svg'], impact: 'medium', recreate: 'copy the SVG paths and animate the same attributes per frame' });
  // CSS animations in use, the longest and most-used first
  const used = new Map();
  for (const a of css.animations) { const u = used.get(a.name) ?? { ...a, count: 0, selectors: [] }; u.count++; if (u.selectors.length < 3) u.selectors.push(a.selector); u.duration_ms ??= a.duration_ms; u.infinite ||= a.infinite; used.set(a.name, u); }
  for (const u of [...used.values()].sort((a, b) => (b.duration_ms ?? 0) * (b.infinite ? 2 : 1) - (a.duration_ms ?? 0) * (a.infinite ? 2 : 1)).slice(0, 8)) {
    const k = kfBy.get(u.name);
    const marquee = /marquee|ticker|scroll-x|slide-?(left|right)|loop/i.test(u.name + u.selectors.join(' ')) || (u.infinite && /linear/.test(u.easing ?? '') && /translate(X|3d)?\(\s*-?(50|100)%/.test(k.body));
    const loader = /load|spin|splash|intro|preload/i.test(u.name + u.selectors.join(' '));
    const big = /transform|clip-path|stroke-dash|mask|width|height/.test(k.properties.join(' '));
    add({ id: `kf-${u.name}`.toLowerCase().slice(0, 40), what: marquee ? `a marquee: "${u.name}" runs sideways without end` : `"${u.name}" animates ${k.properties.slice(0, 4).join(', ') || 'the element'}${u.infinite ? ' in a loop' : ''}`,
      selector: u.selectors[0], trigger: marquee || u.infinite ? 'loop' : loader ? 'load' : 'load or reveal', duration_ms: u.duration_ms, easing: u.easing, properties: k.properties.slice(0, 6),
      impact: marquee || loader ? 'high' : big && (u.duration_ms ?? 0) >= 500 ? 'medium' : 'low',
      recreate: marquee ? 'a row of the real words or logos moving sideways at a constant speed, two copies end to end so it never empties' : recreateFor(k.properties, k.body), keyframes: k.body });
  }
  // scroll reveals
  const scrollSigns = [/data-aos/i.test(html) && 'AOS attributes', /data-scroll/i.test(html) && 'data-scroll attributes', /ScrollTrigger/.test(scripts) && 'GSAP ScrollTrigger', /whileInView|useInView|useScroll/.test(scripts) && 'Framer Motion in-view', css.scrollTimeline && 'CSS scroll timelines', /IntersectionObserver/.test(scripts) && /reveal|fade-?in|in-?view|is-visible/i.test(html + scripts.slice(0, 400000)) && 'reveal on scroll classes'].filter(Boolean);
  if (scrollSigns.length) add({ id: 'scroll-reveal', what: `sections reveal as they scroll into view (${scrollSigns.join(', ')})`, selector: null, trigger: 'scroll', properties: ['opacity', 'transform'], impact: /ScrollTrigger|scroll timelines/.test(scrollSigns.join(' ')) ? 'high' : 'medium', recreate: 'turn the scroll into time: the camera travels down the real layout and each block arrives with the site\'s reveal (rise and fade, staggered) as it enters' });
  if (css.cursorNone || /cursor-(dot|follower|ring)|custom-cursor|class="[^"]*\bcursor\b/i.test(html)) add({ id: 'cursor', what: 'a custom cursor that follows the pointer', selector: '.cursor', trigger: 'pointer', properties: ['transform'], impact: 'medium', recreate: 'draw the cursor as its own layer, moving on eased paths between targets, with the site\'s lag and its grow on hover' });
  // hovers and the house transition
  const hov = css.hovers.filter((h) => /transform|clip-path|scale/.test(h.properties.join(' '))).slice(0, 2);
  hov.forEach((h, i) => add({ id: `hover-${i + 1}`, what: `on hover, ${h.selector.replace(/:hover.*/, '')} changes ${h.properties.slice(0, 3).join(', ')}`, selector: h.selector, trigger: 'hover', properties: h.properties, impact: 'low', recreate: 'play the hover as a state change when the cursor layer arrives on the element' }));
  const order = { high: 0, medium: 1, low: 2 };
  const seen = new Set();
  return out.filter((c) => !seen.has(c.id) && seen.add(c.id)).sort((a, b) => order[a.impact] - order[b.impact]).slice(0, 10).map(({ selector, ...c }) => c);
}

export async function scan(url, { budget = 45 } = {}) {
  const deadline = Date.now() + budget * 1000;
  const html = await get(url, deadline, 3_000_000);
  if (!html) throw new Error(`site-motion: could not read ${url}`);
  const abs = (h) => { try { return new URL(h.replace(/&amp;/g, '&'), url).href; } catch { return null; } };
  const cssUrls = [...new Set([...html.matchAll(/<link\b[^>]*rel=["']?[^"'>]*stylesheet[^>]*>/gi)].map((m) => /href=["']?([^"'\s>]+)/i.exec(m[0])?.[1]).filter(Boolean).map(abs).filter(Boolean))].slice(0, 12);
  const jsUrls = [...new Set([...html.matchAll(/<script\b[^>]*src=["']?([^"'\s>]+)/gi)].map((m) => abs(m[1])).filter(Boolean))].slice(0, 10);
  const [sheets, js] = await Promise.all([Promise.all(cssUrls.map((u) => get(u, deadline))), Promise.all(jsUrls.map((u) => get(u, deadline, 2_000_000)))]);
  const inline = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n');
  const css = parseCss([inline, ...sheets].join('\n'));
  const scripts = js.join('\n') + [...html.matchAll(/<script\b(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join('\n').slice(0, 500000);
  const hay = html + '\n' + jsUrls.join('\n') + '\n' + scripts.slice(0, 3_000_000);
  const libraries = LIBS.filter(([, re]) => re.test(hay)).map(([n]) => n);
  const jsEases = top([...scripts.matchAll(/ease\s*:\s*["']([\w.()-]+(?:\([\d.,\s-]*\))?)["']/g)].map((m) => m[1]), (x) => x, 5);
  const jsDurations = top([...scripts.matchAll(/duration\s*:\s*(\d*\.?\d+)\s*[,}]/g)].map((m) => +m[1]).filter((x) => x > 0 && x < 20), (x) => x, 5);
  return {
    url, scanned: new Date().toISOString(), stylesheets: cssUrls.length, scripts: jsUrls.length, libraries,
    keyframes: css.keyframes.slice(0, 40).map(({ body, ...k }) => k),
    animations: css.animations.slice(0, 40),
    transitions: { count: css.transitions.length, durations_ms: top(css.transitions, (t) => t.duration_ms, 4), easings: top(css.transitions, (t) => t.easing, 4), properties: top(css.transitions.flatMap((t) => t.properties), (x) => x, 6) },
    hovers: css.hovers.slice(0, 12),
    eases: { css: top([...css.animations, ...css.transitions], (t) => t.easing, 5), js: jsEases, js_durations_s: jsDurations },
    media: { video: (html.match(/<video\b/gi) ?? []).length, canvas: (html.match(/<canvas\b/gi) ?? []).length, svg_animated: /<animate(Transform|Motion)?\b/i.test(html), lottie: /lottie/i.test(hay) },
    site_motion: candidates({ css, html, scripts, libraries, url }),
  };
}

if (isMain(import.meta.url)) cli(async (argv) => {
  const a = parseArgs(argv);
  if (!a._[0]) throw new Error('usage: site-motion.mjs <url> [--out file] [--project P]');
  const url = /^https?:\/\//.test(a._[0]) ? a._[0] : `https://${a._[0]}`;
  const r = await scan(url, { budget: Number(a.budget) || 45 });
  const out = a.out ? path.resolve(a.out) : a.project ? path.join(path.resolve(a.project), 'site-motion.json') : null;
  if (out) writeJson(out, r); else console.log(JSON.stringify(r, null, 1));
  const high = r.site_motion.filter((x) => x.impact === 'high').length;
  console.log(`ok site-motion: ${r.site_motion.length} candidates (${high} high), ${r.keyframes.length} keyframes, libraries: ${r.libraries.join(', ') || 'none found'}${out ? ` -> ${out}` : ''}`);
}, HELP);
