// Pieces for the HyperFrames engine: the same parts as remotion/src/pieces, written as HTML plus GSAP tweens.
// Every piece takes the scene context `c` ({ b brand, L layout, m motion, tl timeline, id(), sc, beat, src(), svg(), warn() })
// and returns an HTML string; its motion goes into c.tl. Times are local frames, as in the Remotion scenes.
import { el, mix, prog } from './core.mjs';
import { shapeUri } from './svg.mjs';
import { withAlpha } from './brand.mjs';

/* ---------------- type ---------------- */
export const REVEALS = ['stamp', 'mask-up', 'line-stagger', 'word-stagger', 'fade-up', 'blur-in', 'typewriter', 'scramble', 'scale-pop', 'draw-on', 'none'];
const REVEAL_MAP = { scramble: 'word-stagger', 'draw-on': 'line-stagger' };

function checkReveal(c, r) {
  if (!REVEALS.includes(r)) {
    c.warn(`reveal "${r}" unknown, using fade-up`);
    return 'fade-up';
  }
  if (REVEAL_MAP[r]) {
    c.warn(`reveal "${r}" is drawn as ${REVEAL_MAP[r]} in HyperFrames`);
    return REVEAL_MAP[r];
  }
  return r;
}

/** Words: lines of words with a reveal (stamp | mask-up | line-stagger | word-stagger | fade-up | blur-in | typewriter | scale-pop | none). */
export function words(c, p) {
  const { b, L, m, tl } = c;
  if (!p.text && !p.lines) return '';
  const start = p.at ?? c.sc.enter;
  const mode = checkReveal(c, p.reveal ?? b.tokens.type_reveal);
  const size = p.size ?? 'headline';
  const sname = typeof size === 'string' ? size : 'headline';
  const px = L.type(size);
  const ls = (p.lines ?? String(p.text ?? '').split('\n')).map((l) => (c.clean ? c.clean(l) : l));
  const step = m.ms(p.stagger_ms ?? (mode === 'stamp' ? Math.max(b.tokens.stagger_ms, 70) : b.tokens.stagger_ms));
  const tilt = b.tokens.tilt_deg || 5;
  const sec = m.fps;
  const exit = p.exit ?? 'rise';
  const box = c.id('t');
  const base = {
    position: 'absolute', fontFamily: p.font ?? b.family('display'), fontWeight: p.weight ?? L.weight(sname), fontSize: px,
    lineHeight: p.lineHeight ?? 1.12, letterSpacing: L.tracking(sname), color: b.color(p.color ?? 'fg'), textAlign: p.align ?? 'left', whiteSpace: 'nowrap', ...p.style,
  };
  if (p.exitAt != null && exit === 'rise') tl.ft('#' + box, { y: 0, opacity: 1 }, { y: -L.unit * 50, opacity: 0 }, p.exitAt, m.dur('micro') * 1.2, 'exit');
  let n = 0;
  let before = 0;
  const lines = ls.map((line, li) => {
    const lineStart = start + li * step * 2.2;
    if (mode === 'mask-up' || (exit === 'mask-down' && p.exitAt != null)) {
      const a = c.id('l'), o = c.id('lo');
      if (mode === 'mask-up') tl.ft('#' + a, { yPercent: 110 }, { yPercent: 0 }, lineStart, m.dur('base'), 'enter');
      if (exit === 'mask-down' && p.exitAt != null) tl.ft('#' + o, { yPercent: 0 }, { yPercent: 110 }, p.exitAt + li * step, m.dur('micro') * 2, 'exit');
      return el('div', { style: { overflow: 'hidden', paddingBottom: '0.08em', marginBottom: '-0.08em' } }, el('div', { id: o }, el('div', { id: a }, esc(line) || '&nbsp;')));
    }
    if (mode === 'line-stagger') {
      const a = c.id('l');
      tl.ft('#' + a, { opacity: 0 }, { opacity: 1 }, lineStart, m.dur('micro') * 2, 'none');
      tl.ft('#' + a, { y: m.distance * L.unit * 0.7 }, { y: 0 }, lineStart, m.dur('base'), 'enter');
      return el('div', { id: a }, esc(line) || '&nbsp;');
    }
    if (mode === 'typewriter') {
      const perChar = m.ms(Math.max(28, (p.stagger_ms ?? b.tokens.stagger_ms) * 0.6));
      const chars = [...line].map((ch, j) => {
        const a = c.id('ch');
        tl.set('#' + a, { opacity: 0 }, 0).set('#' + a, { opacity: 1 }, start + (before + j + 1) * perChar);
        return el('span', { id: a }, ch === ' ' ? ' ' : esc(ch));
      });
      before += line.length;
      return el('div', {}, chars);
    }
    const ws = line.split(' ');
    return el('div', {}, ws.map((w, wi) => {
      const i = n++;
      const s = p.times?.[i] ?? start + i * step;
      const a = c.id('w');
      if (mode === 'stamp') {
        tl.ft('#' + a, { opacity: 0 }, { opacity: 1 }, s - 0.1 * sec, 0.08 * sec, 'none');
        tl.ft('#' + a, { y: -0.3 * px, scale: 1.14, rotation: i % 2 ? tilt : -tilt }, { y: 0, scale: 1, rotation: 0 }, s - 0.1 * sec, 0.26 * sec, 'drop');
      } else if (mode === 'word-stagger') {
        tl.ft('#' + a, { opacity: 0 }, { opacity: 1 }, s, m.dur('micro') * 1.5, 'none');
        tl.ft('#' + a, { y: m.distance * L.unit * 0.6 }, { y: 0 }, s, m.dur('base'), 'enter');
      } else if (mode === 'scale-pop') {
        tl.ft('#' + a, { opacity: 0 }, { opacity: 1 }, s, 3, 'none');
        tl.ft('#' + a, { scale: 0.6 }, { scale: 1 }, s, m.dur('base'), 'enter');
      } else if (mode === 'blur-in') {
        tl.ft('#' + a, { opacity: 0, filter: `blur(${14 * L.unit}px)` }, { opacity: 1, filter: 'blur(0px)' }, s, m.dur('slow'), 'enter');
      } else if (mode === 'fade-up') {
        tl.ft('#' + a, { opacity: 0, y: m.distance * L.unit }, { opacity: 1, y: 0 }, start, m.dur('slow'), 'enter');
      }
      return el('span', { id: a, style: { display: 'inline-block' } }, esc(w)) + (wi < ws.length - 1 ? ' ' : '');
    }));
  });
  return el('div', { style: base }, el('div', { id: box }, lines));
}
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** One short line sized to fill the frame width inside the safe area. */
export function bigStatement(c, p) {
  const { L } = c;
  const lines = p.lines ?? String(p.text ?? '').split('\n');
  const fill = p.fill ?? 0.84;
  const longest = Math.max(...lines.map((l) => l.length), 1);
  const maxPx = L.type('display') * 1.25;
  const fit = Math.min(maxPx, ((L.w - 2 * L.safe.x) * fill) / (longest * 0.5));
  const h = fit * 1.08 * lines.length;
  return words(c, { ...p, size: fit / L.unit, align: 'center', style: { left: 0, width: L.w, top: p.y ?? (L.h - h) / 2, ...p.style } });
}

/** A figure that counts to its value with tabular figures; the final value reserves its width (roll and count look the same). */
export function numberRoll(c, p) {
  const { b, L, m, tl } = c;
  const { value = 0, from = 0, decimals = 0, size = 'display', align = 'left' } = p;
  const clean = c.clean ?? ((x) => x);
  const prefix = clean(p.prefix ?? ''), suffix = clean(p.suffix ?? '');
  const s = p.at ?? c.sc.enter;
  const d = p.dur ?? m.dur('hero');
  const fmt = (v) => v.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const base = {
    position: 'absolute', fontFamily: b.family('display'), fontWeight: p.weight ?? L.weight('display'), fontSize: L.type(size), lineHeight: 1,
    letterSpacing: L.tracking('display'), color: b.color(p.color ?? 'fg'), fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', textAlign: align, ...p.style,
  };
  const a = c.id('n');
  tl.ft('#' + a, { opacity: 0 }, { opacity: 1 }, s - 2, 6, 'none');
  tl.raw(`(function(){var o={v:${from}};var e=document.getElementById(${JSON.stringify(a)});if(!e)return;function u(){e.textContent=${JSON.stringify(prefix)}+o.v.toLocaleString("en-US",{minimumFractionDigits:${decimals},maximumFractionDigits:${decimals}})+${JSON.stringify(suffix)}}tl.fromTo(o,{v:${from}},{v:${value},duration:${(d / m.fps).toFixed(3)},ease:E(0.3,0.2,0.3,1),onUpdate:u},${(s / m.fps).toFixed(3)});u();})();`);
  const center = align === 'center';
  return el('div', { style: base }, el('span', { style: { position: 'relative', display: 'inline-block' } },
    el('span', { style: { visibility: 'hidden' } }, esc(prefix + fmt(value) + suffix)),
    el('span', { id: a, style: { position: 'absolute', top: 0, ...(center ? { left: '50%', transform: 'translateX(-50%)' } : { right: 0 }), whiteSpace: 'nowrap' } }, esc(prefix + fmt(from) + suffix))));
}

/* ---------------- objects ---------------- */
/** One brand shape in a brand colour, as an <img>. Returns '' when the shape file is missing. */
export function shape(c, { name, color, size, style = {}, grain, paper, id }) {
  const { b } = c;
  const svg = c.svg(b.shape(name));
  if (!svg) {
    c.warn(`shape "${name}" not found`);
    return '';
  }
  const [, , w, h] = svg.viewBox;
  return el('img', { id, src: shapeUri(svg, b.color(color ?? 'fg'), { paper: paper ?? b.paper, grain }), style: { position: 'absolute', width: size, height: (size * h) / w, ...style } });
}

/** [width, height] a shape takes at `size` width. */
export function shapeBox(c, name, size) {
  const svg = c.svg(c.b.shape(name));
  if (!svg) return [size, size];
  const [, , w, h] = svg.viewBox;
  return [size, (size * h) / w];
}

/** Beat bob: a lean that flips side on each beat, as tweens on `sel` from local frame `from`. */
export function beatBob(c, sel, amp, from = 0) {
  const { beat, m, tl } = c;
  if (!beat.has || !amp) return;
  tl.set(sel, { rotation: -amp }, Math.max(0, from));
  beat.all.forEach((bt, k) => {
    if (bt < from - 0.2 * m.fps || bt > c.sc.span) return;
    const a = k % 2 ? amp : -amp;
    tl.ft(sel, { rotation: -a }, { rotation: a }, bt - 0.05 * m.fps, 0.2 * m.fps, 'drop');
  });
}

/** An object falls in, lands and rests at a lean; optional rock, beat bob and a move to exitTo. */
export function dropSettle(c, p, child) {
  const { L, m, tl } = c;
  const d = p.dur ?? m.dur('micro') * 1.75;
  const H = p.height ?? 300 * L.unit;
  const rest = p.rest ?? 0;
  const t0 = p.tilt ?? (rest >= 0 ? 12 : -12);
  const from = p.from ?? 'top';
  const [o, ex, rk, bb, dr] = ['o', 'x', 'r', 'b', 'd'].map((k) => c.id('ds' + k));
  tl.window('#' + o, p.at - d * 0.5);
  const a = p.at - d * 0.45, len = d;
  if (from === 'top') tl.ft('#' + dr, { y: -H, scale: 1.14, rotation: t0 }, { y: 0, scale: 1, rotation: rest }, a, len, 'drop');
  else if (from === 'below') tl.ft('#' + dr, { y: H, rotation: t0 }, { y: 0, rotation: rest }, a, len, 'drop');
  else tl.ft('#' + dr, { scale: 0.6, rotation: t0 }, { scale: 1, rotation: rest }, a, len, 'drop');
  if (p.rock) {
    const step = 2, vals = [];
    for (let f = step; f <= 2.2 * m.fps; f += step) {
      const t = f / m.fps;
      vals.push(Math.exp(-3 * t) * Math.sin(t * 11) * 12);
    }
    tl.keys('#' + rk, 'rotation', 0, vals, step, p.at);
  }
  if (p.bob) beatBob(c, '#' + bb, p.bob, p.at);
  if (p.exitAt != null && p.exitTo) {
    const e = p.exitTo;
    tl.ft('#' + ex, { x: 0, y: 0, scale: 1, rotation: 0 }, { x: e.x - p.x, y: e.y - p.y, scale: e.scale ?? 1, rotation: (e.rotate ?? 0) - rest }, p.exitAt, e.dur ?? m.dur('slow'), 'move');
  }
  return el('div', { id: o, style: { position: 'absolute', left: p.x, top: p.y, zIndex: p.z } },
    el('div', { id: ex }, el('div', { id: rk }, el('div', { id: bb }, el('div', { id: dr }, child)))));
}

/** Drop times that start one per beat and get denser, like a pile building up. */
export function buildTimes(start, until, period, beats) {
  const first = beats.find((x) => x >= start - 0.01) ?? start;
  const out = [];
  const span = Math.max(1, until - first);
  let t = first;
  while (t < until && out.length < 60) {
    out.push(t);
    const fr = (t - first) / span;
    t += fr < 0.15 ? period : fr < 0.45 ? period / 2 : fr < 0.76 ? period / 4 : period / 8;
  }
  return out;
}
/** The brand's own shapes pile up (mode pile) or swap one per beat (mode swap). */
export function shapeMotif(c, p) {
  const { b, L, m, tl, beat } = c;
  const fps = m.fps;
  const s0 = p.start ?? c.sc.enter;
  if (!b.shapes.length && !p.items) {
    c.warn('shape motif skipped: the brand has no shapes');
    return '';
  }
  if (p.mode === 'swap') {
    const cols = b.shapeColors();
    const list = p.items ?? b.shapes.map((s, i) => ({ shape: s.name, color: cols[i % Math.max(1, cols.length)] }));
    const ts = p.times ?? (beat.has ? beat.between(s0, p.until ?? c.sc.dur).slice(0, list.length) : list.map((_, i) => s0 + i * m.dur('slow')));
    const S = p.size ?? 300 * L.unit;
    const ex = c.id('sw');
    return list.map((it, i) => {
      const a = ts[i], z = ts[i + 1] ?? 1e9;
      if (a == null) return '';
      const id = c.id('sh'), w = c.id('sx');
      tl.window('#' + w, a - 0.08 * fps, z, c.sc.span);
      const turn = i % 2 ? 1 : -1;
      tl.ft('#' + id, { y: -90 * L.unit, scale: 1.14, rotation: turn * 10 }, { y: 0, scale: 1, rotation: turn * 2 }, a - 0.08 * fps, 0.22 * fps, 'drop');
      if (p.exitAt != null) tl.ft('#' + w, { y: 0, rotation: 0 }, { y: -560 * L.unit, rotation: 20 }, p.exitAt, 0.28 * fps, 'exit');
      const [bw, bh] = shapeBox(c, it.shape, S);
      return el('div', { id: w, class: ex, style: { position: 'absolute', left: (p.x ?? L.cx) - S / 2, top: p.y ?? L.h * 0.15, width: bw, height: bh } },
        shape(c, { id, name: it.shape, color: it.color, size: S, style: { left: 0, top: 0 } }));
    }).join('');
  }
  const end = p.until ?? c.sc.dur;
  const ts = p.times ?? (beat.has ? buildTimes(s0, end, beat.period, beat.beats) : Array.from({ length: 24 }, (_, i) => s0 + i * m.dur('micro')));
  if (p.items) {
    return p.items.map((it, i) => {
      const at = ts[i];
      if (at == null) return '';
      const id = c.id('pl');
      tl.window('#' + id, at - 0.12 * fps);
      tl.ft('#' + id, { y: -0.3 * it.size, rotation: i % 2 ? 12 : -12, scale: 1.14 }, { y: 0, rotation: it.r, scale: 1 }, at - 0.12 * fps, 0.26 * fps, 'drop');
      return shape(c, { id, name: it.shape, color: it.color, size: it.size, style: { left: it.x - it.size / 2, top: it.y - it.size / 2 } });
    }).join('');
  }
  // The automatic layout shuffles with Array.sort and a seeded random, and how many times sort calls the comparator
  // differs between Node and Chrome. So the layout is worked out in the page (Chrome, as in the Remotion engine);
  // Node only writes the shape images and the drop times.
  const names = p.pool?.length ? p.pool : b.shapes.map((q) => q.name).filter((q) => !(p.exclude ?? []).includes(q));
  const cols = b.shapeColors();
  if (!names.length || !cols.length) return '';
  const uris = {}, aspect = {};
  for (const nm of new Set(names)) {
    const svg = c.svg(b.shape(nm));
    if (!svg) { c.warn(`shape "${nm}" not found`); continue; }
    aspect[nm] = svg.viewBox[3] / svg.viewBox[2];
    for (const col of cols) uris[nm + '|' + col] = shapeUri(svg, col, { paper: b.paper });
  }
  const ids = ts.map(() => c.id('pl'));
  const cfg = { n: ts.length, w: L.w, h: L.h, avoid: p.avoid ?? [0.15, 0.3, 0.7, 0.4], seed: p.seed ?? 3, names, cols, ids, ts: ts.map((t) => +((t - 0.12 * fps) / fps).toFixed(4)), d: +((0.26 * fps) / fps).toFixed(4), drop: m.curve('drop'), uris, aspect };
  tl.raw(`(function(){var C=${JSON.stringify(cfg)};var s=Math.floor(C.seed*9973)%2147483647||7;function r(){return (s=(s*16807)%2147483647)/2147483647}
var cells=[];for(var j=0;j<4;j++)for(var i=0;i<7;i++){var x=((i+0.5)/7)*C.w+(r()-0.5)*(C.w/7)*0.5;var y=((j+0.5)/4)*C.h+(r()-0.5)*(C.h/4)*0.5;var a=C.avoid;cells.push({x:x,y:y,inside:x>a[0]*C.w&&x<(a[0]+a[2])*C.w&&y>a[1]*C.h&&y<(a[1]+a[3])*C.h});}
var order=cells.filter(function(q){return !q.inside}).sort(function(){return r()-0.5}).concat(cells.filter(function(q){return q.inside}).sort(function(){return r()-0.5}));
for(var k=0;k<C.n;k++){var q=order[k%order.length];var extra=k>=order.length?(r()-0.5)*120:0;var nm=C.names[(k*3+Math.floor(r()*C.names.length))%C.names.length];var col=C.cols[(k+Math.floor(r()*C.cols.length))%C.cols.length];var X=q.x+extra,Y=q.y+extra,S=C.h*(0.24+r()*0.14),R=(r()<0.5?-1:1)*(2+r()*4);
var e=document.getElementById(C.ids[k]);if(!e||!C.uris[nm+"|"+col])continue;e.src=C.uris[nm+"|"+col];e.style.width=S+"px";e.style.height=(S*(C.aspect[nm]||1))+"px";e.style.left=(X-S/2)+"px";e.style.top=(Y-S/2)+"px";
gsap.set(e,{opacity:0});tl.set(e,{opacity:1},Math.max(0.0001,C.ts[k]));tl.fromTo(e,{y:-0.3*S,rotation:k%2?12:-12,scale:1.14},{y:0,rotation:R,scale:1,duration:C.d,ease:E(C.drop[0],C.drop[1],C.drop[2],C.drop[3])},Math.max(0,C.ts[k]));}})();`);
  const blank = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  return ids.map((id) => el('img', { id, src: blank, alt: '', style: { position: 'absolute', left: 0, top: 0, width: 1, height: 1, opacity: 0 } })).join('');
}

/* ---------------- screens ---------------- */
function screenFill(c, { media, w, scroll, mediaWidth, mediaOffset }) {
  if (!media) return '';
  const { m, tl } = c;
  const id = c.id('scr');
  const from = scroll?.from ?? 0, to = scroll?.to ?? 0;
  if (from !== to) {
    const a = scroll?.at ?? c.sc.enter;
    const d = scroll?.dur ?? c.sc.dur - a;
    tl.ft('#' + id, { y: -from }, { y: -to }, a, d, 'move');
  }
  const off = mediaOffset ?? [0, 0];
  return el('img', { id, src: c.src(media), style: { position: 'absolute', left: off[0], top: off[1], width: mediaWidth ?? w, ...(from === to && from ? { transform: `translateY(${-from}px)` } : {}) } });
}

/** A screenshot inside a laptop, phone or browser frame (the brand's own drawing when brand.devices has one). Centred on 0,0. */
export function device(c, p) {
  const { b } = c;
  const kind = p.kind ?? 'laptop';
  const size = p.size;
  const frame = b.devices[kind];
  const has = !!p.media;
  if (frame) {
    const svg = c.svg(frame.shape);
    if (svg) {
      const [x, y, w, h] = svg.viewBox;
      const pad = b.paper ? 0.0273 * w : 0;
      const k = size / (w + 2 * pad);
      const H = (h + 2 * pad) * k;
      const [rx, ry, rw, rh] = frame.screen;
      const g = 0.012 * size;
      const sw = rw * k + 2 * g;
      const box = { left: (rx - (x - pad)) * k - g, top: (ry - (y - pad)) * k - g, width: sw, height: rh * k + 2 * g };
      const col = b.color(p.color ?? 'fg');
      return el('div', { style: { position: 'absolute', width: size, height: H, left: -size / 2, top: -H / 2, ...p.style } },
        el('div', { style: { position: 'absolute', overflow: 'hidden', background: p.fill ? b.color(p.fill) : undefined, borderRadius: (frame.radius ?? 0.02) * size, ...box } },
          screenFill(c, { media: p.media, w: sw, scroll: p.scroll, mediaWidth: p.mediaWidth, mediaOffset: p.mediaOffset })),
        has ? el('img', { src: shapeUri(svg, b.color(p.solid ?? p.color ?? 'fg'), { paper: b.paper, grain: false }), style: { position: 'absolute', width: size, height: H, left: 0, top: 0 } }) : '',
        el('img', { src: shapeUri(svg, col, { paper: b.paper }), style: { position: 'absolute', width: size, height: H, left: 0, top: 0 } }));
    }
  }
  const col = b.color(p.color ?? 'fg');
  const r = b.radius;
  const fill = (w) => screenFill(c, { media: p.media, w, scroll: p.scroll, mediaWidth: p.mediaWidth, mediaOffset: p.mediaOffset });
  if (kind === 'phone') {
    const W = size, H = size * 2.05, bez = size * 0.035;
    return el('div', { style: { position: 'absolute', width: W, height: H, left: -W / 2, top: -H / 2, borderRadius: W * 0.16, background: col, padding: bez, boxSizing: 'border-box', ...p.style } },
      el('div', { style: { position: 'relative', width: '100%', height: '100%', overflow: 'hidden', borderRadius: W * 0.13, background: p.fill ? b.color(p.fill) : '#fff' } },
        fill(W - 2 * bez),
        el('div', { style: { position: 'absolute', top: W * 0.03, left: '50%', width: W * 0.3, height: W * 0.085, marginLeft: -W * 0.15, borderRadius: 99, background: col } })));
  }
  if (kind === 'browser') {
    const W = size, bar = Math.max(28, size * 0.035), H = W * 0.625 + bar;
    const surface = b.color(p.fill ?? 'bg');
    return el('div', { style: { position: 'absolute', width: W, height: H, left: -W / 2, top: -H / 2, borderRadius: r, overflow: 'hidden', background: surface, boxShadow: `0 0 0 ${Math.max(1, size / 900)}px ${withAlpha(col, 0.14)}, 0 ${size * 0.03}px ${size * 0.08}px ${withAlpha(col, 0.12)}`, ...p.style } },
      el('div', { style: { height: bar, display: 'flex', alignItems: 'center', gap: bar * 0.25, padding: `0 ${bar * 0.5}px`, borderBottom: `1px solid ${withAlpha(col, 0.1)}` } },
        [0, 1, 2].map(() => el('div', { style: { width: bar * 0.3, height: bar * 0.3, borderRadius: 99, background: withAlpha(col, 0.18) } })),
        p.url ? el('div', { style: { marginLeft: bar * 0.6, height: bar * 0.56, flex: '0 1 40%', borderRadius: 99, background: withAlpha(col, 0.06), fontFamily: b.family('body'), fontSize: bar * 0.32, color: withAlpha(col, 0.55), display: 'flex', alignItems: 'center', paddingLeft: bar * 0.4 } }, esc(p.url)) : ''),
      el('div', { style: { position: 'relative', width: W, height: H - bar, overflow: 'hidden' } }, fill(W)));
  }
  const sw = size * 0.8, sh = sw * 0.625, bez = size * 0.016, baseH = size * 0.028;
  const H = sh + 2 * bez + baseH;
  return el('div', { style: { position: 'absolute', width: size, height: H, left: -size / 2, top: -H / 2, ...p.style } },
    el('div', { style: { position: 'absolute', left: (size - sw) / 2 - bez, top: 0, width: sw + 2 * bez, height: sh + 2 * bez, borderRadius: size * 0.018, background: col, padding: bez, boxSizing: 'border-box' } },
      el('div', { style: { position: 'relative', width: '100%', height: '100%', overflow: 'hidden', borderRadius: size * 0.006, background: p.fill ? b.color(p.fill) : '#fff' } }, fill(sw))),
    el('div', { style: { position: 'absolute', left: 0, top: sh + 2 * bez, width: size, height: baseH, background: col, borderRadius: `0 0 ${size * 0.03}px ${size * 0.03}px`, opacity: 0.92 } }));
}

/* ---------------- people ---------------- */
export function teamGrid(c, p) {
  const { b, L, m, tl, beat } = c;
  const fps = m.fps;
  const people = p.people ?? [];
  const n = Math.max(1, people.length);
  const ts = p.times ?? (beat.has ? beat.between(c.sc.enter, c.sc.dur).slice(0, n) : people.map((_, i) => c.sc.enter + m.stagger(i, 250)));
  const colW = L.w / n;
  const openTop = p.openTop ?? 0.37;
  const g = (p.gap ?? 16) * L.unit;
  const cols = b.shapeColors();
  const push = p.push ?? 0.05;
  return people.map((pe, i) => {
    const at = ts[i] ?? ts[ts.length - 1] ?? 0;
    const [pan, img, hop, ps] = ['pa', 'pi', 'ph', 'pp'].map((k) => c.id(k));
    tl.ft('#' + pan, { y: -L.h * 1.02 }, { y: 0 }, at - 0.3 * fps, 0.35 * fps, 'move');
    if (p.openAt != null) {
      const inL = i === 0 ? g * 1.5 : g / 2, inR = i === n - 1 ? g * 1.5 : g / 2;
      tl.ft('#' + pan, { clipPath: 'inset(0px 0px 0px 0px round 0px)' }, { clipPath: `inset(${openTop * L.h}px ${inR}px 0px ${inL}px round ${b.radius / 3}px)` }, p.openAt, 0.6 * fps, 'move');
    }
    tl.ft('#' + img, { y: 0, rotation: i % 2 ? 6 : -6 }, { y: 0, rotation: 0 }, at - 0.08 * fps, 0.48 * fps, 'enter');
    const portrait = Math.min(colW * 1.33, L.h * 0.6);
    tl.ft('#' + img, { yPercent: 106 }, { yPercent: 0 }, at - 0.08 * fps, 0.48 * fps, 'enter');
    tl.ft('#' + ps, { scale: 1 }, { scale: 1 + push }, ts[0] ?? 0, c.sc.dur - (ts[0] ?? 0), 'none');
    if (p.hopAt != null) tl.ft('#' + hop, { scale: 1 }, { scale: 1.05 }, p.hopAt + i * 0.128 * fps, 0.5 * fps, 'enter');
    const bg = b.color(pe.color ?? cols[i % Math.max(1, cols.length)]);
    return el('div', { id: pan, style: { position: 'absolute', left: i * colW, width: colW, top: 0, height: L.h, overflow: 'hidden', background: bg } },
      pe.pattern ? el('div', { style: { position: 'absolute', inset: 0, backgroundImage: `url(${c.src(pe.pattern)})`, backgroundSize: `${400 * L.unit}px`, backgroundPosition: '0 100%' } }) : '',
      el('div', { style: { position: 'absolute', width: portrait, height: portrait, left: '50%', marginLeft: -portrait / 2, bottom: -6 * L.unit } },
        el('div', { id: img, style: { width: '100%', height: '100%', transformOrigin: '50% 100%' } },
          el('div', { id: ps, style: { width: '100%', height: '100%', transformOrigin: '50% 100%' } },
            el('div', { id: hop, style: { width: '100%', height: '100%', transformOrigin: '50% 100%' } },
              el('img', { src: c.src(pe.img), style: { width: '100%', height: '100%', objectFit: 'contain' } }))))));
  }).join('');
}

/* ---------------- endings ---------------- */
export function logoMask(c, { file, color, width, aspect = 0.26, id, style = {} }) {
  return el('div', { id, style: { position: 'absolute', width, height: width * aspect, background: c.b.color(color ?? 'fg'), WebkitMaskImage: `url(${c.src(file)})`, WebkitMaskSize: '100% 100%', WebkitMaskRepeat: 'no-repeat', ...style } });
}

/** The logo forms from its parts (brand.logo_build), or rises from behind an edge. */
export function logoBuild(c, p) {
  const { b, L, m, tl } = c;
  const fps = m.fps;
  const a = p.at ?? c.sc.enter;
  const col = b.color(p.color ?? 'fg');
  const build = p.parts ?? b.logoBuild?.parts;
  const PH = p.partH ?? b.logoBuild?.h ?? 910;
  if (build && build.length) {
    const box = c.id('lb');
    const partIds = build.map(() => c.id('lp'));
    if (a - 0.12 * fps > -50) {
      tl.window('#' + box, a - 0.12 * fps);
      tl.ft('#' + box, { y: -50 * L.unit, scale: 1.08 }, { y: 0, scale: 1 }, a - 0.12 * fps, 0.32 * fps, 'drop');
    }
    const hOpen = (p.height ?? 207) * L.unit, hClosed = (p.heightClosed ?? 300) * L.unit;
    const y0 = p.y ?? L.h * 0.435, y1 = p.yClosed ?? L.h * 0.27;
    const layout = (k) => {
      const s = mix(hOpen, hClosed, k) / PH;
      const ws = build.map((q) => q.w * s * (q.keep === false ? 1 - k : 1));
      const total = ws.reduce((x, z) => x + z, 0);
      let x = L.cx - total / 2;
      return build.map((q, i) => {
        const left = x;
        x += ws[i];
        return { left, top: mix(y0, y1, k), w: ws[i] + (q.keep === false ? 0 : 4), iw: q.w * s, h: PH * s, o: q.keep === false ? 1 - prog(k, 0.45, 0.85) : 1 };
      });
    };
    const k0 = p.closeAt == null ? (p.hold ? 1 : 0) : 0;
    const st = layout(k0);
    const html = el('div', { id: box, style: { position: 'absolute', inset: 0 } }, build.map((q, i) => (q.src
      ? el('div', { id: partIds[i], style: { position: 'absolute', left: st[i].left, top: st[i].top, width: st[i].w, height: st[i].h, overflow: 'hidden', opacity: st[i].o } },
        el('div', { style: { width: st[i].iw, height: st[i].h, background: col, WebkitMaskImage: `url(${c.src(q.src)})`, WebkitMaskSize: '100% 100%' } }))
      : '')));
    if (p.closeAt != null) {
      const parts = JSON.stringify(build.map((q) => ({ w: q.w, keep: q.keep !== false, src: !!q.src })));
      const ids = JSON.stringify(partIds);
      tl.raw(`(function(){var P=${parts},I=${ids};var o={k:0};function u(){var k=o.k,s=(${hOpen.toFixed(3)}+(${hClosed.toFixed(3)}-${hOpen.toFixed(3)})*k)/${PH};var ws=P.map(function(q){return q.w*s*(q.keep?1:1-k)});var tot=ws.reduce(function(a,b){return a+b},0);var x=${L.cx}-tot/2;var top=${y0.toFixed(2)}+(${y1.toFixed(2)}-${y0.toFixed(2)})*k;P.forEach(function(q,i){var left=x;x+=ws[i];if(!q.src)return;var e=document.getElementById(I[i]);if(!e)return;var f=q.keep?1:1-Math.max(0,Math.min(1,(k-0.45)/0.4));e.style.left=left+"px";e.style.top=top+"px";e.style.width=(ws[i]+(q.keep?4:0))+"px";e.style.height=(${PH}*s)+"px";e.style.opacity=f;var inner=e.firstChild;inner.style.width=(q.w*s)+"px";inner.style.height=(${PH}*s)+"px";});}tl.fromTo(o,{k:0},{k:1,duration:${((p.closeDur ?? 1.5 * fps) / fps).toFixed(3)},ease:E(${m.curve('move')}),onUpdate:u},${(p.closeAt / fps).toFixed(3)});u();})();`);
    }
    return html;
  }
  const lf = p.file ?? b.logo(b.isDark(b.bg()));
  if (!lf) return '';
  const aspect = p.aspect ?? 0.26;
  const W = ((p.heightClosed ?? 300) * L.unit) / aspect;
  const id = c.id('lg');
  tl.ft('#' + id, { yPercent: 105 }, { yPercent: 0 }, a, m.dur('slow'), 'enter');
  return el('div', { style: { position: 'absolute', left: L.cx - W / 2, top: p.yClosed ?? L.cy - (W * aspect) / 2, width: W, height: W * aspect, overflow: 'hidden' } },
    logoMask(c, { id, file: lf, color: p.color, width: W, aspect }));
}

/** Logo and web address land on the final hit; brand shapes rise or drop around them. */
export function endCard(c, p) {
  const { b, L, m, tl } = c;
  const fps = m.fps;
  const a = p.at ?? 0;
  const logoY = p.y ?? L.h * 0.27;
  const lh = (p.logoHeight ?? 300) * L.unit;
  const logo = p.logo ?? 'build';
  let html = logo === 'build'
    ? logoBuild(c, { at: -100, hold: true, color: p.color, yClosed: logoY, heightClosed: p.logoHeight ?? 300, aspect: p.aspect })
    : logoBuild(c, { at: a, file: logo, color: p.color, yClosed: logoY, heightClosed: p.logoHeight ?? 160, aspect: p.aspect });
  if (p.url) html += words(c, { text: p.url, at: p.urlAt ?? a + 0.4 * fps, size: p.urlSize ?? 72, reveal: b.tokens.type_reveal === 'stamp' ? 'stamp' : 'mask-up', color: p.color, align: 'center', style: { left: 0, width: L.w, top: logoY + lh * 1.04 } });
  for (const s of p.shapes ?? []) {
    const S = s.size * L.unit;
    const [o, dr] = [c.id('es'), c.id('ed')];
    if (s.enter === 'drop') tl.ft('#' + o, { y: -80 * L.unit, rotation: 12, scale: 1.14 }, { y: 0, rotation: 2, scale: 1 }, a - 0.02 * fps, 0.34 * fps, 'drop');
    else tl.ft('#' + o, { y: S * 0.75 }, { y: 0 }, a - 0.02 * fps, 0.72 * fps, 'enter');
    if (s.drift) tl.ft('#' + dr, { x: 0, y: 0 }, { x: -14 * L.unit, y: -10 * L.unit }, a, c.sc.dur - a, 'none');
    const [bw, bh] = shapeBox(c, s.shape, S);
    html += el('div', { id: dr, style: { position: 'absolute', left: L.sx(s.x), top: L.sy(s.y), width: bw, height: bh } }, el('div', { id: o, style: { position: 'absolute', inset: 0 } }, shape(c, { name: s.shape, color: s.color, size: S, style: { left: 0, top: 0 } })));
  }
  return html;
}
