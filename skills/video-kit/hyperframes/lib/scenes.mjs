// Scenes for the HyperFrames engine: the six templates' scene ids, built from the pieces. Same props as
// remotion/src/templates/scenes.tsx and talking-head.tsx. Unknown ids map to the nearest scene with a warning.
import { el, mix } from './core.mjs';
import { words, bigStatement, numberRoll, shape, dropSettle, shapeMotif, device, teamGrid, logoBuild, endCard } from './pieces.mjs';
import { inTransition } from './transitions.mjs';
import { presenter, backdrop, faceWindow, shapeWipe, statementLine, chips, stack, gather, infoCard, listCard } from './people.mjs';

const fill = (bg, ...kids) => el('div', { style: { position: 'absolute', inset: 0, background: bg } }, ...kids);

function textBox(L, pos, tb = {}) {
  const align = tb.align ?? (pos === 'left' ? 'left' : 'center');
  if (tb.x != null || tb.y != null) {
    const st = { top: L.sy(tb.y ?? 120) };
    if (align === 'center') Object.assign(st, { left: 0, width: L.w });
    else st.left = L.sx(tb.x ?? 140);
    return st;
  }
  if (pos === 'left' && !L.vertical) return { left: L.safe.x + L.sx(20), top: L.h * 0.33 };
  if (pos === 'bottom') return { left: 0, width: L.w, top: L.h - L.safe.y - L.type('headline') * 2.4 };
  return { left: 0, width: L.w, top: L.vertical ? L.safe.y + L.h * 0.04 : L.sy(72) };
}

/** Slow push-in wrapper over local frames [start, end]. */
function pushIn(c, to, child, start = 0, end) {
  const id = c.id('pi');
  if (to && to !== 1) c.tl.ft('#' + id, { scale: 1 }, { scale: to }, start, (end ?? c.sc.dur) - start, 'none');
  return el('div', { id, style: { position: 'absolute', inset: 0 } }, child);
}

/* ---------------- launch / feature / explainer / testimonial / reel ---------------- */
function pile({ c, p }) {
  const { b, L } = c;
  const bg = b.color(p.bg ?? 'bg');
  const lines = String(p.text ?? '').split('\n').length;
  const size = p.size ?? 'display';
  return fill(bg, pushIn(c, p.push ?? 1.02,
    words(c, { text: p.text, times: p.wordTimes, at: p.textAt ?? c.sc.enter, reveal: p.reveal ?? b.tokens.type_reveal, size, color: p.color ?? b.on(bg), align: 'center', style: { left: 0, width: L.w, top: p.y != null ? L.sy(p.y) : L.cy - (L.type(size) * 1.12 * lines) / 2 } }) +
    shapeMotif(c, { mode: 'pile', start: p.start ?? c.sc.enter, until: p.until ?? c.sc.dur, seed: p.seed ?? 3, exclude: p.exclude, pool: p.pool, avoid: p.avoid, items: p.items, times: p.times })));
}

function statement({ c, p }) {
  const { b, L, m } = c;
  const bg = b.color(p.bg ?? 'bg');
  const color = p.color ?? b.on(bg);
  const o = p.object;
  const text = o
    ? words(c, { text: p.text, times: p.wordTimes, at: p.textAt ?? c.sc.enter, reveal: p.reveal, size: p.size ?? 'display', color, exitAt: p.exitAt, style: textBox(L, L.vertical ? 'top' : 'left', p.textBox), align: L.vertical ? 'center' : 'left' })
    : bigStatement(c, { text: p.text, times: p.wordTimes, at: p.textAt ?? c.sc.enter, reveal: p.reveal, color, exitAt: p.exitAt, fill: p.fill ?? 0.8 });
  let obj = '';
  if (o) {
    const S = L.unit * (o.size ?? 900);
    const inner = o.device
      ? device(c, { kind: o.device, size: S, color: o.color, fill: o.fill ?? p.bg ?? 'bg', media: o.media })
      : shape(c, { name: o.shape, color: o.color, size: S, style: { left: -S / 2, top: -S / 2 } });
    const x = o.x != null ? L.sx(o.x) : L.vertical ? L.cx : L.w * 0.72;
    const y = o.y != null ? L.sy(o.y) : L.vertical ? L.h * 0.62 : L.cy;
    const at = o.at ?? c.sc.enter;
    const exitTo = o.exitTo ? { x: L.sx(o.exitTo.x), y: L.sy(o.exitTo.y), scale: o.exitTo.scale ?? 1, rotate: o.exitTo.rotate ?? 0, dur: o.exitTo.dur } : undefined;
    const dr = c.id('drift');
    if (o.drift) c.tl.ft('#' + dr, { scale: 1 }, { scale: 1 + o.drift }, c.sc.enter, (o.exitAt ?? c.sc.dur) - c.sc.enter, 'none');
    obj = dropSettle(c, { at, x, y, rest: o.rest ?? 0, from: o.from ?? (m.playful ? 'top' : 'below'), height: o.height ?? 90 * L.unit, rock: o.rock, bob: o.bob, exitAt: o.exitAt, exitTo }, el('div', { id: dr }, inner));
  }
  return fill(bg, text, obj);
}

function deviceScene({ c, p }) {
  const { b, L, m, tl } = c;
  const fps = m.fps;
  const bg = b.color(p.bg ?? 'bg');
  const kind = p.device ?? 'laptop';
  const S = L.unit * (p.size ?? (kind === 'phone' ? 420 : L.vertical ? 980 : 1280));
  const x = p.x != null ? L.sx(p.x) : L.cx;
  const y = p.y != null ? L.sy(p.y) : L.vertical ? L.h * 0.58 : L.h * 0.6;
  const mode = p.enter ?? (p.match ? 'match' : 'rise');
  const enter = c.sc.enter;
  const at = enter + (p.deviceAt ?? 0);
  const textPos = p.textPos ?? 'top';
  const [fall, rise, push, kick, sc] = ['df', 'dr', 'dp', 'dk', 'ds'].map((k) => c.id(k));
  const O = { transformOrigin: '0px -300px' };
  tl.ft('#' + push, { scale: 1 }, { scale: 1 + (p.push ?? 0.045) }, 0, c.sc.dur, 'none');
  if (mode === 'match') tl.ft('#' + kick, { scale: 1.03 }, { scale: 1 }, 0, 0.45 * fps, 'enter');
  else if (mode === 'rise') tl.ft('#' + rise, { y: L.h * 0.5 }, { y: 0 }, at, m.dur('slow'), 'enter');
  else if (mode === 'scale') tl.ft('#' + sc, { scale: 0.85 }, { scale: 1 }, at, m.dur('slow'), 'enter');
  else if (mode === 'fade') tl.ft('#' + sc, { opacity: 0 }, { opacity: 1 }, at, m.dur('slow'), 'enter');
  if (p.exit === 'fall') {
    const fallAt = p.exitAt ?? c.sc.dur - 0.34 * fps;
    tl.ft('#' + fall, { y: 0, rotation: 0 }, { y: L.h, rotation: 7 }, fallAt, 0.44 * fps, 'exit');
  }
  const off = p.mediaOffset ? [p.mediaOffset[0] * L.unit, p.mediaOffset[1] * L.unit] : undefined;
  const scroll = p.scroll ? { from: (p.scroll.from ?? 0) * L.unit, to: p.scroll.to * L.unit, at: p.scroll.at, dur: p.scroll.dur } : undefined;
  const text = p.text ? words(c, { text: p.text, times: p.wordTimes, at: p.textAt ?? enter + (mode === 'match' ? 0.26 * fps : 0), reveal: p.reveal, size: p.textSize ?? 'headline', color: p.color ?? b.on(bg), align: textPos === 'left' ? 'left' : 'center', style: textBox(L, textPos, p.textBox) }) : '';
  const dev = device(c, { kind, size: S, color: p.frame ?? p.color2, solid: p.solid, fill: p.fill ?? '#ffffff', media: p.media, mediaWidth: p.mediaWidth ? p.mediaWidth * L.unit : undefined, mediaOffset: off, scroll, url: p.url });
  return fill(bg, text, el('div', { style: { position: 'absolute', left: x, top: y } },
    ['fall', 'rise', 'push', 'kick', 'sc'].reduceRight((inner, k) => el('div', { id: { fall, rise, push, kick, sc }[k], style: O }, inner), dev)));
}

function flipScene({ c, p }) {
  const { b, L, m, tl } = c;
  const fps = m.fps;
  const enter = c.sc.enter;
  const bg1 = b.color(p.bg ?? 'bg'), bg2 = b.color(p.bg2 ?? p.bg ?? 'bg');
  const flipAt = p.flipAt ?? Math.round(c.sc.dur / 2);
  const sheetDur = p.sheetDur ?? Math.round(0.42 * fps);
  const S = L.unit * (p.size ?? 1700);
  const x = p.x != null ? L.sx(p.x) : L.vertical ? L.cx : L.w * 0.755;
  const yBase = p.y != null ? L.sy(p.y) : L.vertical ? L.h * 0.62 : L.h * 0.79;
  const lean = p.rest ?? 4;
  const tb = L.vertical ? { left: 0, width: L.w, top: L.safe.y + L.h * 0.03 } : { left: L.sx(120), top: L.h * 0.3 };
  const kind = p.device ?? 'phone';
  const [sheet, rise, land, tilt, flip] = ['fs', 'fr', 'fl', 'ft', 'fp'].map((k) => c.id(k));
  // the background change: a sheet with the brand's transition, just before the flip
  tl.off = flipAt - sheetDur;
  const look = inTransition(c, '#' + sheet, { type: p.change ?? b.tokens.transition, dur: sheetDur, props: p.changeProps });
  tl.off = 0;
  tl.window('#' + sheet, flipAt - sheetDur);
  tl.ft('#' + rise, { y: 0 }, { y: -90 * L.unit }, enter, c.sc.dur - enter, 'none');
  tl.ft('#' + land, { y: -1500 * L.unit }, { y: 0 }, enter - 0.3 * fps, 0.36 * fps, 'drop');
  tl.ft('#' + tilt, { rotation: 14 }, { rotation: lean }, enter, 0.5 * fps, 'enter');
  tl.ft('#' + tilt, { rotation: lean }, { rotation: lean - 7 }, flipAt, 0.5 * fps, 'enter');
  tl.ft('#' + flip, { rotationY: 0 }, { rotationY: 180 }, flipAt - 0.32 * fps, 0.68 * fps, 'move');
  const dev = (side) => device(c, {
    kind, size: S, color: side === 1 ? p.frame : p.frame2 ?? p.frame, solid: side === 1 ? p.solid : p.solid2 ?? p.solid, fill: side === 1 ? p.fill ?? '#000' : p.fill2 ?? p.fill ?? '#fff',
    media: side === 1 ? p.media : p.media2, mediaWidth: p.mediaWidth ? p.mediaWidth * L.unit : undefined, mediaOffset: p.mediaOffset ? [p.mediaOffset[0] * L.unit, p.mediaOffset[1] * L.unit] : undefined,
  });
  const face = (side, child) => el('div', { style: { position: 'absolute', left: 0, top: 0, backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden', transform: side === 2 ? 'rotateY(180deg)' : undefined } }, child);
  return fill(bg1,
    words(c, { text: p.text, at: enter + 0.02 * fps, reveal: p.reveal, size: p.textSize ?? 'display', color: p.color ?? b.on(bg1), align: L.vertical ? 'center' : 'left', style: tb, lineHeight: 1.12 }),
    el('div', { id: sheet, style: { position: 'absolute', inset: 0, background: bg2, ...(look.style ?? {}) } },
      words(c, { text: p.text2, at: flipAt + 0.08 * fps, reveal: p.reveal, size: p.textSize ?? 'display', color: p.color2 ?? b.on(bg2), align: L.vertical ? 'center' : 'left', style: tb, lineHeight: 1.12 })),
    look.overlay,
    el('div', { id: rise, style: { position: 'absolute', left: x, top: yBase, perspective: 3200 } },
      el('div', { id: land }, el('div', { id: tilt }, el('div', { id: flip, style: { transformStyle: 'preserve-3d' } }, face(1, dev(1)), face(2, dev(2)))))));
}

function cardsScene({ c, p }) {
  const { b, L, m, tl } = c;
  const bg = b.color(p.bg ?? 'bg');
  const cards = p.cards ?? [];
  return fill(bg,
    p.text ? words(c, { text: p.text, at: p.textAt ?? c.sc.enter, reveal: p.reveal, size: p.textSize ?? 'headline', color: p.color ?? b.on(bg), align: 'center', style: textBox(L, p.textPos ?? 'top', p.textBox) }) : '',
    cards.map((cd, i) => {
      const at = cd.at ?? c.sc.enter + m.stagger(i, 160) + m.dur('micro');
      const id = c.id('cd');
      const w = cd.w * L.unit, h = cd.h * L.unit;
      tl.ft('#' + id, { opacity: 0 }, { opacity: 1 }, at, m.dur('micro'), 'none');
      tl.ft('#' + id, { y: m.distance * 2 * L.unit, scale: 0.96 }, { y: 0, scale: 1 }, at, m.dur('slow'), 'enter');
      return el('div', { id, style: { position: 'absolute', left: L.sx(cd.x) - w / 2, top: L.sy(cd.y) - h / 2 } },
        el('div', { style: { position: 'relative', width: w, height: h, borderRadius: b.radius * 1.4, overflow: 'hidden', background: b.color('surface', '#ffffff'), transform: `rotate(${cd.r ?? 0}deg)` } },
          cd.media ? el('img', { src: c.src(cd.media), style: { position: 'absolute', left: -(cd.crop?.[0] ?? 0) * L.unit, top: -(cd.crop?.[1] ?? 0) * L.unit, width: cd.crop ? cd.crop[2] * L.unit : w } }) : ''));
    }));
}

function numberScene({ c, p }) {
  const { b, L, m } = c;
  const bg = b.color(p.bg ?? 'bg');
  const color = p.color ?? b.on(bg);
  const size = L.type('display') * (p.scale ?? 1.6);
  return fill(bg,
    numberRoll(c, { value: p.value, from: p.from, decimals: p.decimals, prefix: p.prefix, suffix: p.suffix, at: c.sc.enter, mode: p.mode ?? 'roll', size: size / L.unit, color: p.accent ? b.color(p.accent) : color, align: 'center', style: { left: 0, width: L.w, top: L.cy - size * 0.75 } }),
    p.text ? words(c, { text: p.text, at: c.sc.enter + m.dur('base'), reveal: p.reveal ?? 'mask-up', size: p.textSize ?? 'headline', color, align: 'center', style: { left: 0, width: L.w, top: L.cy + size * 0.42 } }) : '');
}

function teamScene({ c, p }) {
  const { b, L, m, tl, beat } = c;
  const fps = m.fps;
  const people = p.people ?? [];
  const times = p.times ?? (beat.has ? beat.between(c.sc.enter, c.sc.dur).slice(0, people.length) : people.map((_, i) => c.sc.enter + m.stagger(i, 250)));
  const full = (times[times.length - 1] ?? c.sc.enter) + 0.1 * fps;
  const back = b.color(p.bg ?? 'fg');
  const tc = p.color ?? b.on(back);
  const bid = c.id('tb');
  tl.window('#' + bid, full - 1);
  return el('div', { style: { position: 'absolute', inset: 0 } },
    el('div', { id: bid, style: { position: 'absolute', inset: 0, background: back } }),
    words(c, { text: p.text, at: p.textAt ?? full + 0.5 * fps, reveal: p.reveal, size: p.textSize ?? 'display', color: tc, align: 'center', exitAt: p.text2At != null ? p.text2At - 0.2 * fps : undefined, style: { left: 0, width: L.w, top: L.sy(p.textY ?? 122) } }),
    p.text2 ? words(c, { text: p.text2, at: p.text2At, reveal: p.reveal, size: p.text2Size ?? 'headline', color: tc, align: 'center', style: { left: 0, width: L.w, top: L.sy(p.text2Y ?? 78) } }) : '',
    teamGrid(c, { people, times, openAt: p.openAt ?? full, openTop: p.openTop ?? 0.37, hopAt: p.text2At }));
}

function logoBuildScene({ c, p }) {
  const { b, L } = c;
  const bg = b.color(p.bg ?? 'bg');
  const sw = p.swap;
  return fill(bg,
    sw ? shapeMotif(c, { mode: 'swap', items: sw.items, times: sw.times, start: c.sc.enter, until: p.closeAt ?? c.sc.dur, x: sw.x != null ? L.sx(sw.x) : undefined, y: sw.y != null ? L.sy(sw.y) : undefined, size: (sw.size ?? 300) * L.unit, exitAt: sw.exitAt ?? p.closeAt }) : '',
    logoBuild(c, { at: c.sc.enter, closeAt: p.closeAt, closeDur: p.closeDur, color: p.color ?? b.on(bg), y: p.y != null ? L.sy(p.y) : undefined, yClosed: p.yClosed != null ? L.sy(p.yClosed) : undefined, height: p.height, heightClosed: p.heightClosed, file: p.logo }));
}

function endCardScene({ c, p }) {
  const { b, L } = c;
  const bg = b.color(p.bg ?? 'fg');
  return fill(bg, endCard(c, {
    at: p.at ?? c.sc.enter, url: p.url ?? b.raw.url, urlAt: p.urlAt, logo: p.logo ?? (b.logoBuild ? 'build' : b.logo(b.isDark(bg))), color: p.color ?? b.on(bg),
    y: p.y != null ? L.sy(p.y) : undefined, logoHeight: p.logoHeight, aspect: p.aspect, shapes: p.shapes, urlSize: p.urlSize,
  }));
}

function quoteScene({ c, p }) {
  const { b, L, m, tl } = c;
  const bg = b.color(p.bg ?? 'bg');
  const color = p.color ?? b.on(bg);
  const lines = String(p.text ?? '').split('\n').length;
  const size = L.type(p.textSize ?? 'headline');
  const top = L.cy - (size * 1.2 * lines) / 2 - 40 * L.unit;
  const nameAt = c.sc.enter + m.dur('slow') + lines * m.stagger(3);
  const id = c.id('qn');
  tl.ft('#' + id, { opacity: 0, y: m.distance * L.unit * 0.5 }, { opacity: 1, y: 0 }, nameAt, m.dur('base'), 'enter');
  return fill(bg,
    words(c, { text: p.text, at: c.sc.enter, reveal: p.reveal ?? 'mask-up', size: p.textSize ?? 'headline', color, align: 'center', lineHeight: 1.2, style: { left: 0, width: L.w, top } }),
    el('div', { id, style: { position: 'absolute', left: 0, width: L.w, top: top + size * 1.2 * lines + 50 * L.unit, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 20 * L.unit } },
      p.img ? el('img', { src: c.src(p.img), style: { width: 72 * L.unit, height: 72 * L.unit, borderRadius: 99, objectFit: 'cover' } }) : '',
      el('div', { style: { fontFamily: b.family('body'), fontSize: L.type('caption'), color, lineHeight: 1.25 } }, el('div', { style: { fontWeight: 600 } }, p.name ?? ''), p.role ? el('div', { style: { opacity: 0.7 } }, p.role) : '')));
}

function stepScene({ c, p }) {
  const { b, L, m, tl } = c;
  const bg = b.color(p.bg ?? 'bg');
  const color = p.color ?? b.on(bg);
  const hasMedia = !!p.media;
  const side = hasMedia && !L.vertical;
  const tx = side ? L.safe.x : 0;
  const tw = side ? L.w * 0.42 : L.w;
  const top = L.vertical ? L.safe.y : L.h * 0.3;
  const [nid, mid] = [c.id('sn'), c.id('sm')];
  tl.ft('#' + nid, { opacity: 0, y: 20 * L.unit }, { opacity: 1, y: 0 }, c.sc.enter, m.dur('base'), 'enter');
  let media = '';
  if (hasMedia) {
    tl.ft('#' + mid, { y: L.h * 0.4 }, { y: 0 }, c.sc.enter + m.dur('micro'), m.dur('slow'), 'enter');
    media = el('div', { style: { position: 'absolute', left: L.vertical ? L.cx : L.w * 0.7, top: L.vertical ? L.h * 0.64 : L.cy } }, el('div', { id: mid },
      device(c, { kind: p.device ?? 'browser', size: (p.size ?? (L.vertical ? 900 : 980)) * L.unit, media: p.media, mediaWidth: p.mediaWidth ? p.mediaWidth * L.unit : undefined, color: p.frame, fill: p.fill, url: p.url })));
  }
  return fill(bg,
    el('div', { id: nid, style: { position: 'absolute', left: tx, width: tw, top, textAlign: side ? 'left' : 'center', fontFamily: b.family('display'), fontSize: L.type('title'), color: b.accent(), fontVariantNumeric: 'tabular-nums' } }, String(p.n ?? 1).padStart(2, '0')),
    words(c, { text: p.text, at: c.sc.enter + m.dur('micro'), reveal: p.reveal, size: p.textSize ?? 'headline', color, align: side ? 'left' : 'center', style: { left: tx, width: side ? undefined : L.w, top: top + L.type('title') * 1.4 } }),
    media);
}

/* ---------------- talking head ---------------- */
const backdropKind = (b, pres) => pres?.backdrop ?? String(b.raw.motion_tokens?.background_motion ?? 'none');
const ringColor = (b, bg) => (b.isDark(bg) ? b.on(bg) : 'accent');

/** Wrap a talking-head scene: the signature wipe over its first frames, then the scene. `front` stays above the wipe. */
function withWipe(c, p, bg, below, front = '', above = '') {
  if (!p.wipe) return below + front + above;
  const d = p.wipe.dur ?? Math.round(c.m.ms(620));
  const ids = [c.id('wb'), c.id('wa')];
  ids.forEach((id) => c.tl.window('#' + id, d));
  return el('div', { id: ids[0], style: { position: 'absolute', inset: 0 } }, below) +
    shapeWipe(c, { d, shape: p.wipe.shape ?? 'spiral', color: p.wipe.color ?? bg }) +
    el('div', { style: { position: 'absolute', inset: 0, zIndex: 41 } }, front) +
    el('div', { id: ids[1], style: { position: 'absolute', inset: 0, zIndex: 42 } }, above);
}

function presenterScene({ c, p }) {
  const { b } = c;
  const bg = b.color(p.bg ?? 'bg');
  const below = fill(bg, backdrop(c, backdropKind(b, p.presenter), ringColor(b, bg)), statementLine(c, p.statement, bg), stack(c, p.stack, bg));
  const pres = presenter(c, p.presenter ?? {});
  const above = gather(c, p.gather) + chips(c, p.chips, p.chipsOut);
  if (p.wipe && p.wipe.behind === false) return withWipe(c, p, bg, below + pres + above);
  return withWipe(c, p, bg, below, pres, above);
}

function windowScene({ c, p }) {
  const { b, m, tl } = c;
  const bg = b.color(p.bg ?? 'bg');
  const tk = b.raw.motion_tokens ?? {};
  const clip = m.ms(tk.face_window?.ms ?? 800);
  const vis = c.id('vis');
  if (p.card) {
    if (p.clipIn) tl.ft('#' + vis, { opacity: 0, y: 120 * c.L.unit }, { opacity: 1, y: 0 }, 0, clip, 'move');
    if (p.clipOut != null) tl.ft('#' + vis, { opacity: 1, y: 0 }, { opacity: 0, y: 120 * c.L.unit }, p.clipOut, clip, 'move');
  }
  const pr = p.presenter ?? {};
  const body = fill(bg, backdrop(c, backdropKind(b, pr), ringColor(b, bg)), infoCard(c, p.card, vis),
    p.window ? faceWindow(c, { window: p.window, face: p.face, clipIn: p.clipIn, clipOut: p.clipOut, bg: p.winBg ?? 'accent', src: pr.src, dy: pr.dy, takes: pr.takes, push: pr.push }) : '');
  return withWipe(c, p, bg, body);
}

function fullPageScene({ c, p }) {
  const { b } = c;
  const bg = b.color(p.bg ?? 'accent');
  return withWipe(c, p, bg, fill(bg, backdrop(c, backdropKind(b), ringColor(b, bg)), statementLine(c, p.statement, bg), listCard(c, p.list), infoCard(c, p.card)));
}

function thEndScene(ctx) {
  const { c, p } = ctx;
  if (!p.wipe) return endCardScene(ctx);
  const d = p.wipe.dur ?? Math.round(c.m.ms(620));
  const bg = c.b.color(p.bg ?? 'fg');
  const inner = endCardScene({ c: { ...c, sc: { ...c.sc, enter: c.sc.enter + d } }, p: { ...p, at: (p.at ?? 0) + d } });
  return withWipe(c, p, bg, inner);
}

export const SCENES = {
  pile, statement, device: deviceScene, flip: flipScene, cards: cardsScene, number: numberScene, team: teamScene,
  'logo-build': logoBuildScene, 'end-card': endCardScene, quote: quoteScene, step: stepScene,
  presenter: presenterScene, 'face-window': windowScene, 'full-page': fullPageScene,
};
// Ids other templates or custom scenes might use, drawn as the nearest scene here.
const NEAREST = {
  hero: 'statement', title: 'statement', headline: 'statement', 'big-statement': 'statement', text: 'statement', problem: 'statement', claim: 'statement',
  screen: 'device', product: 'device', browser: 'device', phone: 'device', laptop: 'device', 'scroll-page': 'device', 'card-flip': 'flip',
  stat: 'number', 'number-roll': 'number', metric: 'number', people: 'team', 'team-grid': 'team', logo: 'logo-build', outro: 'end-card', cta: 'end-card', end: 'end-card',
  testimonial: 'quote', 'talking-head': 'presenter', speaker: 'presenter', window: 'face-window', page: 'full-page', shapes: 'pile', motif: 'pile', ui: 'cards',
};

/** Build a scene's content HTML. The template only matters for end-card (talking head draws the wipe version). */
export function buildScene(c, spec, template) {
  let id = spec.scene;
  if (!SCENES[id]) {
    const pr = spec.props ?? {};
    const near = NEAREST[id] ?? (pr.presenter ? 'presenter' : pr.window ? 'face-window' : pr.people ? 'team' : pr.cards ? 'cards' : pr.value != null ? 'number' : pr.media ? 'device' : pr.url || pr.logo ? 'end-card' : 'statement');
    c.warn(`scene "${id}" is not in the HyperFrames kit, drawn as ${near}`);
    id = near;
  }
  if (id === 'end-card' && (template === 'talking-head' || spec.props?.wipe)) return thEndScene({ c, p: spec.props ?? {} });
  return SCENES[id]({ c, p: spec.props ?? {} });
}

export { mix };
