// Talking-head pieces for the HyperFrames engine: presenter cut-out, drifting rings, face <-> window clip, karaoke
// captions, the signature shape wipe and the small UI cards. Ports of remotion/src/pieces/people/*,
// pieces/type/KaraokeCaptions.tsx, pieces/shape-wipe/ShapeWipe.tsx and templates/talking-head.tsx.
import { el, mix, prog, stripWordPeriod } from './core.mjs';
import { withAlpha } from './brand.mjs';
import { shapeUri } from './svg.mjs';
import { words } from './pieces.mjs';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const lab = (c, s) => esc(c.clean ? c.clean(s) : s);
const sec = (c, f) => (f / c.m.fps).toFixed(3);

/** Scale of the slow per-take push-in at global time t (seconds). */
export function pushAt(t, takes, amount = 0.035) {
  if (!takes?.length || !amount) return 1;
  const tk = takes.find(([a, b]) => t >= a && t < b) ?? (t < takes[0][0] ? takes[0] : takes[takes.length - 1]);
  return 1 + amount * prog(t, tk[0], tk[1]);
}

/** The cut-out <video>, synced to the whole video's clock (data-media-start = the scene's start). */
export function presenterVideo(c, src, id) {
  const { L } = c;
  return el('video', {
    id: id ?? c.id('pv'), class: 'clip', src: c.src(src ?? 'presenter.webm'), 'data-start': '0', 'data-duration': sec(c, c.sc.span),
    'data-media-start': sec(c, c.sc.from), 'data-track-index': '2', 'data-layout-allow-occlusion': true, muted: true, playsinline: true,
    style: { position: 'absolute', left: 0, top: 0, width: L.w, height: L.h },
  });
}

/** Per-take slow push-in as tweens on `sel` (scale, origin bottom centre). */
function takePush(c, sel, takes, push = 0.035) {
  const { m, tl } = c;
  if (!takes?.length || !push) return;
  const g = c.sc.from;
  tl.set(sel, { scale: pushAt(g / m.fps, takes, push) }, 0);
  for (const [a, b] of takes) {
    const A = a * m.fps - g, B = b * m.fps - g;
    if (B <= 0 || A >= c.sc.span) continue;
    tl.ft(sel, { scale: 1 }, { scale: 1 + push }, A, B - A, 'none');
  }
}

export function presenter(c, p = {}) {
  const { L } = c;
  const id = c.id('pr');
  takePush(c, '#' + id, p.takes, p.push ?? 0.035);
  return el('div', { style: { position: 'absolute', left: 0, top: 0, width: L.w, height: L.h, transform: `translateY(${(p.dy ?? 0) * L.unit}px)` } },
    el('div', { id, style: { position: 'absolute', inset: 0, transformOrigin: '50% 100%' } }, presenterVideo(c, p.src)));
}

/** Thin rings drifting outwards behind the presenter (only when the brand's background_motion says rings). */
export function backdrop(c, kind, color) {
  const { b, L, m, tl } = c;
  if (!/ring/i.test(kind ?? '')) return '';
  const col = b.color(color ?? 'accent');
  const u = L.unit;
  const base = 260 * u, gap = 150 * u, span = 750 * u;
  const strength = b.isDark(b.color('bg')) ? 0.1 : 0.07;
  const id = c.id('rg');
  const [r, g, bb] = [1, 3, 5].map((i) => parseInt(col.slice(i, i + 2), 16));
  const cx = 0.5 * L.w, cy = 0.51 * L.h;
  tl.raw(`(function(){var s=document.getElementById(${JSON.stringify(id)});if(!s)return;var cs=s.querySelectorAll("circle");var o={t:${sec(c, c.sc.from)}};function u(){for(var i=0;i<cs.length;i++){var rr=${base}+i*${gap}+((o.t*${22 * u})%${gap});var a=Math.max(0,${strength}*(1-(rr-${base})/${span}));cs[i].setAttribute("r",rr.toFixed(2));cs[i].setAttribute("stroke","rgba(${r},${g},${bb},"+a.toFixed(4)+")");}}tl.fromTo(o,{t:${sec(c, c.sc.from)}},{t:${sec(c, c.sc.from + c.sc.span)},duration:${sec(c, c.sc.span)},ease:"none",onUpdate:u},0);u();})();`);
  return el('svg', { id, width: L.w, height: L.h, style: { position: 'absolute', left: 0, top: 0 } },
    [0, 1, 2, 3, 4].map(() => el('circle', { cx, cy, r: base, fill: 'none', stroke: 'transparent', 'stroke-width': 2 * u })));
}

/** Face <-> window: the full-frame speaker clips into a window (clipIn) and grows back out (clipOut). */
export function faceWindow(c, p) {
  const { b, L, m, tl } = c;
  const u = L.unit;
  const tk = b.raw.motion_tokens ?? {};
  const clip = m.ms(p.clipMs ?? tk.face_window?.ms ?? 800);
  const win = p.window;
  const W = { x: win.x * u, y: win.y * u, w: win.w * u, h: win.h * u, r: (win.r ?? 48) * u, k: win.k ?? win.h / 800 };
  const F = { x: (p.face?.x ?? 540) * u, y: (p.face?.y ?? 960) * u };
  const dy = p.dy ?? 0;
  const g = c.sc.from;
  const fullAt = (f) => {
    const k = pushAt((g + f) / m.fps, p.takes, p.push ?? 0.035);
    return { x: (L.w - L.w * k) / 2, y: L.h - L.h * k + dy * u, scale: k };
  };
  const inWin = { x: W.x + W.w / 2 - F.x * W.k, y: W.y + W.h / 2 - F.y * W.k, scale: W.k };
  const rect = (q) => `inset(${mix(0, W.y, q)}px ${mix(0, L.w - W.x - W.w, q)}px ${mix(0, L.h - W.y - W.h, q)}px ${mix(0, W.x, q)}px round ${mix(0, W.r, q)}px)`;
  const [box, vid, fill] = ['fw', 'fv', 'ff'].map((k) => c.id(k));
  const fillCol = b.color(p.bg ?? 'accent');
  // q: 0 full frame, 1 in the window
  if (p.clipIn) {
    tl.ft('#' + box, { clipPath: rect(0) }, { clipPath: rect(1) }, 0, clip, 'move');
    tl.ft('#' + vid, fullAt(0), inWin, 0, clip, 'move');
    tl.ft('#' + fill, { opacity: 0 }, { opacity: 1 }, clip * 0.3, clip * 0.5, 'move');
  } else {
    tl.set('#' + box, { clipPath: rect(1) }, 0).set('#' + vid, inWin, 0).set('#' + fill, { opacity: 1 }, 0);
  }
  if (p.clipOut != null) {
    tl.ft('#' + box, { clipPath: rect(1) }, { clipPath: rect(0) }, p.clipOut, clip, 'move');
    tl.ft('#' + vid, inWin, fullAt(p.clipOut + clip), p.clipOut, clip, 'move');
    tl.ft('#' + fill, { opacity: 1 }, { opacity: 0 }, p.clipOut, clip * 0.55, 'none');
  }
  return el('div', { id: box, style: { position: 'absolute', inset: 0, overflow: 'hidden' } },
    el('div', { id: fill, style: { position: 'absolute', inset: 0, background: fillCol, opacity: p.clipIn ? 0 : 1 } }),
    el('div', { id: vid, style: { position: 'absolute', left: 0, top: 0, width: L.w, height: L.h, transformOrigin: '0 0' } }, presenterVideo(c, p.src)));
}

/* ---------------- captions ---------------- */
export function captionLines(ws, maxWords = 6, maxChars = 30) {
  const out = [];
  let cur = [];
  const flush = () => {
    if (cur.length) out.push({ start: cur[0].start, end: cur[cur.length - 1].end, words: cur });
    cur = [];
  };
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i];
    const chars = cur.reduce((n, x) => n + x.w.length + 1, 0) + w.w.length;
    const gap = cur.length ? w.start - cur[cur.length - 1].end : 0;
    if (cur.length && (cur.length >= maxWords || chars > maxChars || gap > 0.6)) flush();
    cur.push(w);
    const next = ws[i + 1];
    if (/[.,!?;:]$/.test(w.w) && cur.length >= 2) flush();
    else if (/[.!?]$/.test(w.w)) flush();
    if (next && next.start - w.end > 0.6) flush();
  }
  flush();
  for (let i = 0; i < out.length; i++) {
    const nx = out[i + 1];
    out[i].start = Math.max(0, out[i].start - 0.08);
    out[i].end = nx ? Math.min(nx.start - 0.08, out[i].end + 0.6) : out[i].end + 0.6;
  }
  return out;
}

/** Karaoke captions over the whole video (times are global seconds; c.sc.from must be 0). */
export function karaoke(c, p) {
  const { b, L, m, tl } = c;
  const ws = (p.words ?? []).map((w) => ({ w: w.w ?? w.text ?? w.word ?? '', start: w.start, end: w.end }));
  const lines = captionLines(ws, p.maxWords ?? 6, p.maxChars ?? (L.vertical ? 30 : 44));
  const raw = b.raw.roles ?? {};
  const hi = b.color(p.active ?? (raw.highlight ? 'highlight' : 'accent'));
  const fill = p.box ? b.color(p.box) : withAlpha(b.fg(), 0.92);
  const text = p.color ? b.color(p.color) : '#ffffff';
  const cy = (p.y ?? (L.vertical ? ((1470 / 1920) * L.h) / L.unit : (0.85 * L.h) / L.unit)) * L.unit;
  const px = (p.size ?? 44) * L.unit;
  const F = m.fps;
  return lines.filter((ln) => p.until_s == null || ln.start < p.until_s).map((ln) => {
    const id = c.id('cl');
    const end = p.until_s != null ? Math.min(ln.end, p.until_s) : ln.end;
    tl.window('#' + id, ln.start * F, end * F);
    tl.ft('#' + id, { opacity: 0, y: 10 * L.unit }, { opacity: 1, y: 0 }, ln.start * F, m.dur('micro'), 'enter');
    return el('div', { style: { position: 'absolute', left: 0, width: L.w, top: cy, transform: 'translateY(-50%)', display: 'flex', justifyContent: 'center' } },
      el('div', { id, style: { background: fill, color: text, fontFamily: b.family('captions'), fontWeight: b.scale('caption')?.weight ?? 600, fontSize: px, lineHeight: 1.25, padding: `${18 * L.unit}px ${34 * L.unit}px`, borderRadius: Math.min(b.radius, 10) * L.unit, maxWidth: L.w - 2 * L.safe.x * 0.75, textAlign: 'center' } },
        ln.words.map((w, j) => {
          const wid = c.id('cw');
          tl.set('#' + wid, { color: text }, 0).set('#' + wid, { color: hi }, w.start * F);
          return el('span', { id: wid }, esc(c.rules?.noPeriods ? stripWordPeriod(w.w) : w.w)) + (j < ln.words.length - 1 ? ' ' : '');
        })));
  }).join('');
}

/* ---------------- signature shape wipe ---------------- */
function spiralPath(R, turns) {
  const P = R / turns;
  const pts = [];
  for (let th = 0.5 * Math.PI; th <= turns * 2 * Math.PI; th += 0.04) {
    const r = (P * th) / (2 * Math.PI);
    pts.push(`${(r * Math.cos(th)).toFixed(1)},${(r * Math.sin(th)).toFixed(1)}`);
  }
  return 'M' + pts.join(' L');
}

/** The shape wipe over local frames [0, d): a spiral band (shape "spiral") or a brand shape that grows to cover the frame. */
export function shapeWipe(c, { d, shape = 'spiral', color = 'bg', turns = 4.6, spin }) {
  const { b, L, tl } = c;
  const col = b.color(color);
  const id = c.id('wp');
  tl.window('#' + id, 0, d);
  const E = '0.45,0,0.7,1';
  if (shape === 'spiral') {
    const R = (Math.hypot(L.w, L.h) / 2) * 1.12;
    const P = R / turns;
    const sp = spin ?? 90;
    tl.raw(`(function(){var g=document.getElementById(${JSON.stringify(id + 'g')}),pa=document.getElementById(${JSON.stringify(id + 'p')}),ci=document.getElementById(${JSON.stringify(id + 'c')});if(!g)return;var o={p:0.001};function u(){var p=o.p;g.setAttribute("transform","translate(${L.w / 2} ${L.h / 2}) rotate("+(-${sp}*(1-p)-20)+")");pa.setAttribute("stroke-width",(${P.toFixed(3)}*(0.2+0.32*p+0.62*Math.pow(p,8))).toFixed(2));pa.setAttribute("stroke-dasharray",p+" 2");pa.setAttribute("stroke-dashoffset",-(1-p));ci.setAttribute("opacity",p>0.9?1:0);}tl.fromTo(o,{p:0.001},{p:1,duration:${sec(c, d)},ease:E(${E}),onUpdate:u},0);u();})();`);
    return el('svg', { id, width: L.w, height: L.h, style: { position: 'absolute', left: 0, top: 0, zIndex: 40 } },
      el('g', { id: id + 'g', transform: `translate(${L.w / 2} ${L.h / 2})` },
        el('path', { id: id + 'p', d: spiralPath(R, turns), pathLength: 1, fill: 'none', stroke: col, 'stroke-width': 1, 'stroke-linecap': 'round', 'stroke-dasharray': '0 2' }),
        el('circle', { id: id + 'c', cx: 0, cy: 0, r: (P * 0.9).toFixed(1), fill: col, opacity: 0 })));
  }
  const svg = c.svg(b.shape(shape) ?? shape);
  if (!svg) {
    c.warn(`wipe shape "${shape}" not found, using the spiral`);
    return shapeWipe(c, { d, color, turns, spin });
  }
  const cover = Math.hypot(L.w, L.h) * 1.6;
  const img = id + 'i', solid = id + 's';
  tl.raw(`(function(){var e=document.getElementById(${JSON.stringify(img)}),s=document.getElementById(${JSON.stringify(solid)});if(!e)return;var o={p:0.001};function u(){var p=o.p,S=(0.02+0.98*Math.pow(p,1.6))*${cover.toFixed(1)};e.style.width=S+"px";e.style.height=S+"px";e.style.left=(${L.w / 2}-S/2)+"px";e.style.top=(${L.h / 2}-S/2)+"px";e.style.transform="rotate("+(${spin ?? -60}*(1-p))+"deg)";s.style.opacity=Math.max(0,Math.min(1,(p-0.92)/0.08));}tl.fromTo(o,{p:0.001},{p:1,duration:${sec(c, d)},ease:E(${E}),onUpdate:u},0);u();})();`);
  return el('div', { id, style: { position: 'absolute', inset: 0, overflow: 'hidden', zIndex: 40 } },
    el('img', { id: img, src: shapeUri(svg, col, { paper: b.paper }), style: { position: 'absolute' } }),
    el('div', { id: solid, style: { position: 'absolute', inset: 0, background: col, opacity: 0 } }));
}

/* ---------------- UI cards (all from brand roles) ---------------- */
export function ui(c) {
  const { b, L } = c;
  const u = L.unit;
  const fg = b.fg();
  return {
    u, card: b.color('card', '#ffffff'), border: b.color('border', withAlpha(fg, 0.1)), muted: b.color('muted', withAlpha(fg, 0.06)), subtle: withAlpha(b.accent(), 0.08),
    shadow: `0 ${1 * u}px ${2 * u}px ${withAlpha(fg, 0.04)}, 0 ${4 * u}px ${12 * u}px ${withAlpha(fg, 0.05)}, 0 ${24 * u}px ${60 * u}px ${withAlpha(fg, 0.08)}`,
    radius: Math.max(b.radius * 4, 24) * u, body: b.family('body'), display: b.family('display'),
  };
}
const cardStyle = (c, U, extra = {}) => ({ background: U.card, borderRadius: U.radius, border: `${1.5 * U.u}px solid ${U.border}`, boxShadow: U.shadow, padding: 44 * U.u, fontFamily: U.body, color: c.b.fg(), ...extra });

function check(c, U, size, at, color) {
  const { b, tl, m } = c;
  const col = b.color(color ?? 'accent');
  const [box, mark] = [c.id('ck'), c.id('cm')];
  if (at != null) {
    tl.set('#' + box, { backgroundColor: U.muted }, 0).set('#' + box, { backgroundColor: col }, at + m.dur('slow') * 0.15);
    tl.ft('#' + box, { scale: 0.85 }, { scale: 1 }, at, m.dur('slow'), 'enter');
    tl.ft('#' + mark, { opacity: 0 }, { opacity: 1 }, at, m.dur('slow'), 'enter');
  }
  return el('div', { id: box, style: { width: size, height: size, borderRadius: size, background: at == null ? col : U.muted, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 } },
    `<svg id="${mark}" width="${size * 0.5}" height="${size * 0.5}" viewBox="0 0 24 24" fill="none" stroke="${b.on(col)}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`);
}

function pop(c, at, dy, child) {
  const { L, m, tl } = c;
  const id = c.id('pop');
  tl.window('#' + id, at);
  tl.ft('#' + id, { opacity: 0 }, { opacity: 1 }, at, m.dur('slow') / 2.2, 'enter');
  tl.ft('#' + id, { y: dy * L.unit, scale: 0.94 }, { y: 0, scale: 1 }, at, m.dur('slow'), 'enter');
  return el('div', { id }, child);
}

/** Gentle bob: sine swings of +-amp on `sel` from local frame `from` to the end of the scene. */
function bob(c, sel, amp, periodS, phase, from) {
  const { m, tl } = c;
  const half = (periodS * m.fps) / 2;
  const lead = half / 2 + (phase % 1) * half * 0.5;
  tl.ft(sel, { y: 0 }, { y: amp }, from, lead, 'sine.out');
  let t = from + lead, s = 1;
  while (t < c.sc.span) {
    tl.ft(sel, { y: s * amp }, { y: -s * amp }, t, half, 'sine.inOut');
    s = -s;
    t += half;
  }
}

export function statementLine(c, s, bg) {
  const { b, L } = c;
  const list = (Array.isArray(s) ? s : s ? [s] : []).filter((x) => x.text);
  return list.map((x) => words(c, { text: x.text, at: x.at ?? c.sc.enter, size: x.size ?? 'display', color: x.color ? b.color(x.color) : b.on(bg), align: 'center', exitAt: x.exitAt, style: { left: 0, width: L.w, top: (x.y ?? 300) * L.unit } })).join('');
}

export function chips(c, list, out) {
  if (!list?.length) return '';
  const { b, m, tl } = c;
  const U = ui(c);
  const wrap = c.id('cps');
  if (out != null) tl.ft('#' + wrap, { opacity: 1 }, { opacity: 0 }, out, m.dur('base'), 'exit');
  return el('div', { id: wrap, style: { position: 'absolute', inset: 0 } }, list.map((ch, i) => {
    const [o, bb, a] = [c.id('cp'), c.id('cb'), c.id('ca')];
    tl.window('#' + o, ch.at);
    tl.ft('#' + a, { opacity: 0, y: m.distance * U.u, scale: 0.85 }, { opacity: 1, y: 0, scale: 1 }, ch.at, m.dur('slow'), 'enter');
    bob(c, '#' + bb, 8 * U.u, (2 * Math.PI) / 1.6, i * 0.31, ch.at);
    return el('div', { id: o, style: { position: 'absolute', left: ch.x * U.u, top: ch.y * U.u } }, el('div', { id: bb }, el('div', { id: a, style: { transform: `rotate(${ch.rot ?? 0}deg)` } },
      el('div', { style: { display: 'flex', alignItems: 'center', gap: 20 * U.u, background: U.card, borderRadius: U.radius * 0.8, padding: `${26 * U.u}px ${36 * U.u}px`, boxShadow: U.shadow, border: `${1.5 * U.u}px solid ${U.border}`, fontFamily: U.body, fontSize: 44 * U.u, fontWeight: 600, color: b.fg(), whiteSpace: 'nowrap' } },
        el('div', { style: { width: 18 * U.u, height: 18 * U.u, borderRadius: 4 * U.u, background: b.accent() } }), lab(c, ch.label)))));
  }));
}

export function stack(c, s, bg) {
  if (!s?.items?.length) return '';
  const { b, L, m, tl } = c;
  const U = ui(c);
  const ink = b.on(bg);
  const wrap = c.id('stk');
  if (s.exitAt != null) tl.ft('#' + wrap, { opacity: 1, y: 0 }, { opacity: 0, y: -30 * U.u }, s.exitAt, m.dur('micro'), 'exit');
  return el('div', { id: wrap, style: { position: 'absolute', inset: 0 } }, s.items.map((it, i) => {
    const id = c.id('si');
    const next = s.items[i + 1];
    tl.window('#' + id, it.at);
    tl.ft('#' + id, { opacity: 0, y: m.distance * U.u, filter: `blur(${8 * U.u}px)` }, { opacity: 1, y: 0, filter: 'blur(0px)' }, it.at, m.dur('slow'), 'enter');
    if (next && !it.success) tl.ft('#' + id, { color: ink }, { color: withAlpha(ink, 0.45) }, next.at, m.dur('slow'), 'enter');
    const size = (it.success ? 150 : 96) * U.u;
    return el('div', { id, style: { position: 'absolute', left: 0, width: L.w, top: ((s.y ?? 170) + i * 122) * U.u + (it.success ? -6 * U.u : 0), display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 22 * U.u, fontFamily: U.display, fontSize: size, lineHeight: 1, letterSpacing: '-0.035em', color: it.success ? b.accent() : ink, whiteSpace: 'nowrap' } },
      it.success ? check(c, U, 96 * U.u, null) : '', lab(c, it.label));
  }));
}

export function gather(c, g) {
  if (!g?.items?.length) return '';
  const { b, L, m, tl } = c;
  const U = ui(c);
  const gy = (g.y ?? 300) * U.u;
  const mark = b.shapes[0]?.src;
  const items = g.items.map((it, i) => {
    const [o, mv, bb] = [c.id('go'), c.id('gm'), c.id('gb')];
    tl.window('#' + o, it.at, g.at + m.dur('slow'), c.sc.span);
    tl.ft('#' + o, { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1 }, it.at, m.dur('slow'), 'enter');
    tl.ft('#' + mv, { x: 0, y: 0, opacity: 1, scale: 1 }, { x: L.cx - 200 * U.u - it.x * U.u, y: gy - it.y * U.u, opacity: 0, scale: 0.7 }, g.at, m.dur('slow'), 'move');
    bob(c, '#' + bb, 8 * U.u, (2 * Math.PI) / 1.4, i * 0.27, it.at);
    return el('div', { id: o, style: { position: 'absolute', left: it.x * U.u, top: it.y * U.u } }, el('div', { id: mv }, el('div', { id: bb },
      el('div', { style: { background: U.card, border: `${1.5 * U.u}px solid ${U.border}`, boxShadow: U.shadow, borderRadius: U.radius * 0.6, padding: `${24 * U.u}px ${36 * U.u}px`, fontFamily: U.body, fontSize: 44 * U.u, fontWeight: 600, color: b.fg(), whiteSpace: 'nowrap' } }, lab(c, it.label)))));
  }).join('');
  let label = '';
  if (g.label) {
    const id = c.id('gl');
    tl.ft('#' + id, { opacity: 0, scale: 0.85 }, { opacity: 1, scale: 1 }, g.at, m.dur('slow'), 'move');
    label = el('div', { style: { position: 'absolute', top: gy, left: 0, width: L.w, display: 'flex', justifyContent: 'center' } },
      el('div', { id, style: { display: 'flex', alignItems: 'center', gap: 28 * U.u, background: U.card, borderRadius: U.radius, padding: `${30 * U.u}px ${52 * U.u}px ${30 * U.u}px ${40 * U.u}px`, boxShadow: U.shadow } },
        mark ? el('img', { src: c.src(mark), style: { width: 84 * U.u, height: 84 * U.u } }) : '',
        el('div', { style: { fontFamily: U.display, fontSize: 86 * U.u, letterSpacing: '-0.025em', color: b.fg(), whiteSpace: 'nowrap' } }, lab(c, g.label))));
  }
  return items + label;
}

function avatar(c, U, size) {
  return el('div', { style: { width: size, height: size, borderRadius: size, background: U.subtle, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 } },
    `<svg width="${size * 0.5}" height="${size * 0.5}" viewBox="0 0 24 24" fill="${c.b.accent()}"><circle cx="12" cy="8" r="4.2"/><path d="M3.5 21c.8-4.4 4.3-7 8.5-7s7.7 2.6 8.5 7z"/></svg>`);
}

/** File card (rows that tick on) or note card (typed text, saved). `vis` = id of a wrapper the caller animates. */
export function infoCard(c, cd, visId) {
  if (!cd) return '';
  const { b, L, m, tl } = c;
  const U = ui(c);
  let body;
  if (cd.kind === 'note') {
    const chars = [...(c.clean ? c.clean(cd.text ?? '') : cd.text ?? '')];
    const tf = cd.typeFrames ?? 54;
    const typed = chars.map((ch, j) => {
      const id = c.id('nc');
      tl.set('#' + id, { opacity: 0 }, 0).set('#' + id, { opacity: 1 }, cd.typeAt + ((j + 1) / chars.length) * tf);
      return el('span', { id }, esc(ch));
    });
    let saved = '';
    if (cd.savedLabel) {
      const id = c.id('sv');
      tl.ft('#' + id, { opacity: 0, y: 12 * U.u }, { opacity: 1, y: 0 }, cd.savedAt ?? 0, m.dur('base'), 'enter');
      saved = el('div', { id, style: { display: 'flex', alignItems: 'center', gap: 18 * U.u, marginTop: 28 * U.u } }, check(c, U, 54 * U.u, cd.savedAt ?? 0), el('div', { style: { fontSize: 40 * U.u, fontWeight: 600, color: b.accent() } }, lab(c, cd.savedLabel)));
    }
    body = el('div', { style: cardStyle(c, U) },
      cd.title ? el('div', { style: { display: 'flex', alignItems: 'center', gap: 24 * U.u, marginBottom: 26 * U.u } }, avatar(c, U, 80 * U.u), el('div', { style: { fontFamily: U.display, fontSize: 58 * U.u, letterSpacing: '-0.02em' } }, lab(c, cd.title))) : '',
      el('div', { style: { background: b.bg(), border: `${1.5 * U.u}px solid ${U.border}`, borderRadius: U.radius * 0.7, padding: `${30 * U.u}px ${34 * U.u}px`, fontSize: 46 * U.u, lineHeight: 1.35, minHeight: 200 * U.u } }, typed),
      saved);
  } else {
    body = el('div', { style: cardStyle(c, U) },
      cd.title ? el('div', { style: { display: 'flex', alignItems: 'center', gap: 30 * U.u, marginBottom: 30 * U.u } }, avatar(c, U, 110 * U.u),
        el('div', {}, el('div', { style: { fontFamily: U.display, fontSize: 64 * U.u, letterSpacing: '-0.02em' } }, lab(c, cd.title)),
          cd.subtitle ? el('div', { style: { fontSize: 34 * U.u, color: withAlpha(b.fg(), 0.55), marginTop: 6 * U.u } }, lab(c, cd.subtitle)) : '')) : '',
      (cd.items ?? []).map((it) => {
        const [row, lbl] = [c.id('fr'), c.id('fl')];
        tl.ft('#' + row, { scale: 0.97, backgroundColor: withAlpha(b.accent(), 0), borderColor: U.border }, { scale: 1, backgroundColor: withAlpha(b.accent(), 0.07), borderColor: withAlpha(b.accent(), 0.18) }, it.at, m.dur('base'), 'enter');
        tl.set('#' + lbl, { color: withAlpha(b.fg(), 0.5) }, 0).set('#' + lbl, { color: b.fg() }, it.at + m.dur('base') * 0.2);
        return el('div', { id: row, style: { display: 'flex', alignItems: 'center', gap: 26 * U.u, padding: `${26 * U.u}px ${30 * U.u}px`, marginTop: 14 * U.u, borderRadius: U.radius * 0.7, border: `${1.5 * U.u}px solid ${U.border}` } },
          check(c, U, 54 * U.u, it.at), el('div', { id: lbl, style: { fontSize: 44 * U.u, fontWeight: 600 } }, lab(c, it.label)));
      }));
  }
  return el('div', { id: visId, style: { position: 'absolute', left: 60 * U.u, width: L.w - 120 * U.u, top: (cd.y ?? 830) * U.u } }, pop(c, cd.at, 60, body));
}

export function listCard(c, l) {
  if (!l?.rows?.length) return '';
  const { b, L, m, tl } = c;
  const U = ui(c);
  const first = l.at ?? Math.min(...l.rows.map((r) => r.at)) - 2;
  const id = c.id('lc');
  tl.window('#' + id, first);
  tl.ft('#' + id, { opacity: 0, y: 80 * U.u, scale: 0.96 }, { opacity: 1, y: 0, scale: 1 }, first, m.dur('slow'), 'enter');
  let tag = '';
  if (l.tag) {
    const tid = c.id('lt');
    tl.ft('#' + tid, { opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1 }, l.tag.at, m.dur('base'), 'enter');
    tag = el('div', { id: tid, style: { background: b.accent(), color: b.on(b.accent()), fontSize: 38 * U.u, fontWeight: 600, padding: `${14 * U.u}px ${32 * U.u}px`, borderRadius: b.radius * 1.3 * U.u } }, lab(c, l.tag.label));
  }
  const rows = l.rows.map((r) => {
    const rid = c.id('lr');
    tl.window('#' + rid, r.at);
    tl.ft('#' + rid, { opacity: 0, x: 120 * U.u, filter: `blur(${6 * U.u}px)` }, { opacity: 1, x: 0, filter: 'blur(0px)' }, r.at, m.dur('base'), 'enter');
    return el('div', { id: rid }, el('div', { style: { display: 'flex', alignItems: 'center', gap: 26 * U.u, padding: `${22 * U.u}px 0px`, borderTop: `${1.5 * U.u}px solid ${U.border}` } },
      el('div', { style: { width: 72 * U.u, height: 72 * U.u, borderRadius: 72 * U.u, background: U.subtle, flexShrink: 0 } }),
      el('div', { style: { fontSize: 42 * U.u, fontWeight: 500, flex: 1 } }, lab(c, r.label)),
      r.pill ? el('div', { style: { background: U.subtle, color: b.accent(), fontSize: 32 * U.u, fontWeight: 600, padding: `${12 * U.u}px ${24 * U.u}px`, borderRadius: b.radius * 1.3 * U.u } }, lab(c, r.pill)) : ''));
  });
  return el('div', { id, style: { position: 'absolute', left: 60 * U.u, width: L.w - 120 * U.u, top: (l.y ?? 500) * U.u } },
    el('div', { style: cardStyle(c, U, { padding: `${40 * U.u}px ${44 * U.u}px`, border: 'none' }) },
      el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 * U.u } }, el('div', { style: { fontFamily: U.display, fontSize: 64 * U.u, letterSpacing: '-0.02em' } }, lab(c, l.title)), tag),
      rows));
}
