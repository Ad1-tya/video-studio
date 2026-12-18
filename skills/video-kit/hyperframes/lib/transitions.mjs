// Transitions for the HyperFrames engine. Same ids and timing as remotion/src/pieces/transitions.tsx: the incoming
// scene starts at its `from` and the transition runs over its first `in.dur` frames while the outgoing scene keeps
// playing underneath (its slot is extended by overlapOf(next.in)). Each scene animates its own wrappers: `#<s>-in`
// for its entry look and `#<s>-out` for the exit look the next scene's transition asks for.
import { el, seeded } from './core.mjs';
import { shapeUri } from './svg.mjs';

// Drawn here; everything else maps to the nearest of these with a warning.
export const SUPPORTED = ['cut', 'match-cut', 'over', 'wipe-linear', 'wipe-torn', 'wipe-radial', 'iris', 'wipe-shape', 'push', 'soft-push', 'mask-reveal', 'morph'];
const NEAREST = {
  object: 'match-cut', 'wipe-iris': 'iris', 'zoom-through': 'soft-push', whip: 'push', flip: 'push', 'light-streak': 'wipe-linear',
  'color-flip': 'cut', glitch: 'cut', crossfade: 'soft-push', fade: 'soft-push', dissolve: 'soft-push', slide: 'push',
};

export function norm(t, props = {}, warn = () => {}) {
  if (t === 'wipe') return `wipe-${props.edge ?? 'linear'}`;
  if (t === 'torn') return 'wipe-torn';
  if (SUPPORTED.includes(t)) return t;
  const n = NEAREST[t] ?? 'cut';
  warn(`transition "${t}" is drawn as ${n} in HyperFrames`);
  return n;
}
export function overlapOf(t, warn) {
  if (!t || !t.dur) return 0;
  const k = norm(t.type, t.props, warn);
  return k === 'cut' || k === 'match-cut' ? 0 : t.dur;
}

const tornCache = new Map();
export function tornPolygon(w, h, dir, seed = 7, jag = 8, step = 22) {
  const key = `${w}x${h}:${dir}:${seed}`;
  if (tornCache.has(key)) return tornCache.get(key);
  const r = seeded(seed);
  const pts = [];
  const j = () => (r() * 2 - 1) * jag;
  if (dir === 'down' || dir === 'up') {
    const edge = dir === 'down' ? h + jag + 2 : -jag - 2;
    const back = dir === 'down' ? -h : 2 * h;
    pts.push(`0px ${back}px`, `${w}px ${back}px`);
    for (let x = w; x >= -step; x -= step) pts.push(`${Math.max(0, x)}px ${(edge + j()).toFixed(1)}px`);
  } else {
    const edge = dir === 'left' ? -jag - 2 : w + jag + 2;
    const back = dir === 'left' ? 2 * w : -w;
    pts.push(`${back}px 0px`, `${back}px ${h}px`);
    for (let y = h; y >= -step; y -= step) pts.push(`${(edge + j()).toFixed(1)}px ${Math.max(0, y)}px`);
  }
  const poly = `polygon(${pts.join(',')})`;
  tornCache.set(key, poly);
  return poly;
}

const insetOf = (dir, e) => (dir === 'left' ? `inset(0px 0px 0px ${e}px)` : dir === 'right' ? `inset(0px ${e}px 0px 0px)` : dir === 'up' ? `inset(${e}px 0px 0px 0px)` : `inset(0px 0px ${e}px 0px)`);

/**
 * Entry look for `sel` over local frames [0, dur]. Returns { style (static css for sel), overlay (html) }.
 * Every tween uses the brand's move ease, as the Remotion engine does.
 */
export function inTransition(c, sel, spec) {
  const { L, tl } = c;
  const w = L.w, h = L.h;
  if (!spec || !spec.type) return { overlay: '' };
  const pr = spec.props ?? {};
  const k = norm(spec.type, pr, c.warn);
  const d = spec.dur ?? 0;
  if (!d && k !== 'cut') return { overlay: '' };
  const dir = pr.dir ?? (k === 'wipe-torn' ? 'down' : k === 'mask-reveal' ? 'up' : 'left');
  const sgn = dir === 'left' || dir === 'up' ? 1 : -1;
  const E = 'move';
  let overlay = '';
  switch (k) {
    case 'match-cut':
      tl.ft(sel, { scale: 1.03 }, { scale: 1 }, 0, d, E);
      break;
    case 'wipe-linear': {
      const full = dir === 'up' || dir === 'down' ? h : w;
      tl.ft(sel, { clipPath: insetOf(dir, full) }, { clipPath: insetOf(dir, 0) }, 0, d, E);
      if (pr.carrier) overlay = carrier(c, pr.carrier, dir, d);
      break;
    }
    case 'wipe-torn': {
      const off = dir === 'down' || dir === 'up' ? h + 30 : w + 30;
      const from = dir === 'down' ? { y: -off } : dir === 'up' ? { y: off } : dir === 'left' ? { x: off } : { x: -off };
      const to = Object.fromEntries(Object.keys(from).map((q) => [q, 0]));
      tl.ft(sel, from, to, 0, d, E);
      return { overlay, style: { clipPath: tornPolygon(w, h, dir, pr.seed ?? 7) } };
    }
    case 'wipe-radial':
    case 'iris': {
      const [ax, ay] = k === 'iris' ? [0.5, 0.5] : pr.at ?? [0.5, 0.5];
      const R = Math.hypot(Math.max(ax, 1 - ax) * w, Math.max(ay, 1 - ay) * h);
      tl.ft(sel, { clipPath: `circle(0px at ${ax * w}px ${ay * h}px)` }, { clipPath: `circle(${R}px at ${ax * w}px ${ay * h}px)` }, 0, d, E);
      break;
    }
    case 'wipe-shape': {
      const shp = c.b.shape(pr.shape) ?? c.b.shapes[0]?.src;
      if (!shp) {
        c.warn('wipe-shape without a brand shape is drawn as iris');
        return inTransition(c, sel, { ...spec, type: 'iris' });
      }
      tl.ft(sel, { webkitMaskSize: '0.1% auto' }, { webkitMaskSize: '520% auto' }, 0, d, E);
      tl.set(sel, { webkitMaskImage: 'none' }, d);
      return { overlay, style: { WebkitMaskImage: `url(${c.src(shp)})`, WebkitMaskPosition: 'center', WebkitMaskRepeat: 'no-repeat', WebkitMaskSize: '0.1% auto' } };
    }
    case 'push': {
      const horiz = dir === 'left' || dir === 'right';
      tl.ft(sel, horiz ? { x: sgn * w } : { y: sgn * h }, horiz ? { x: 0 } : { y: 0 }, 0, d, E);
      break;
    }
    case 'soft-push':
      tl.ft(sel, { x: sgn * 0.22 * w, filter: 'blur(14px)' }, { x: 0, filter: 'blur(0px)' }, 0, d, E);
      tl.ft(sel, { opacity: 0 }, { opacity: 1 }, 0, d * 0.45, 'none');
      break;
    case 'mask-reveal': {
      const ins = (e) => (dir === 'up' ? `inset(${e}% 0% 0% 0%)` : dir === 'down' ? `inset(0% 0% ${e}% 0%)` : dir === 'left' ? `inset(0% 0% 0% ${e}%)` : `inset(0% ${e}% 0% 0%)`);
      tl.ft(sel, { clipPath: ins(100) }, { clipPath: ins(0) }, 0, d, E);
      break;
    }
    case 'morph': {
      const [fx, fy, fw, fh] = pr.from ?? [0.3, 0.3, 0.4, 0.4];
      const f0 = `inset(${fy * 100}% ${(1 - fx - fw) * 100}% ${(1 - fy - fh) * 100}% ${fx * 100}% round 32px)`;
      tl.ft(sel, { clipPath: f0 }, { clipPath: 'inset(0% 0% 0% 0% round 0px)' }, 0, d, E);
      break;
    }
    default:
      break; // cut, over
  }
  return { overlay };
}

/** Exit look for this scene while the next one comes in: local frames [dur, dur + next.in.dur]. */
export function outTransition(c, sel, next, at) {
  const { L, tl } = c;
  if (!next || !next.type || !next.dur) return;
  const pr = next.props ?? {};
  const k = norm(next.type, pr);
  const d = next.dur;
  const dir = pr.dir ?? 'left';
  const sgn = dir === 'left' || dir === 'up' ? -1 : 1;
  if (k === 'push') {
    const horiz = dir === 'left' || dir === 'right';
    tl.ft(sel, horiz ? { x: 0 } : { y: 0 }, horiz ? { x: sgn * L.w } : { y: sgn * L.h }, at, d, 'move');
  } else if (k === 'soft-push') {
    tl.ft(sel, { x: 0, filter: 'blur(0px)' }, { x: sgn * 0.12 * L.w, filter: 'blur(10px)' }, at, d, 'move');
  } else if (k === 'wipe-torn') {
    tl.ft(sel, { y: 0 }, { y: 0.04 * L.h }, at, d, 'move');
  }
}

/** A brand shape that rides a linear wipe's edge (for example a hand that sweeps the frame clean). */
function carrier(c, cr, dir, d) {
  const { b, L, tl } = c;
  const svg = c.svg(b.shape(cr.shape));
  if (!svg) return '';
  const S = (cr.size ?? 1.1) * L.h;
  const lead = dir === 'left' ? S * 0.28 : -S * 0.28;
  const [r0, r1] = cr.rotate ?? [-34, -8];
  const id = c.id('car');
  const x0 = dir === 'left' ? L.w : dir === 'right' ? 0 : L.w / 2;
  const x1 = dir === 'left' ? 0 : dir === 'right' ? L.w : L.w / 2;
  tl.window('#' + id, 0.001, d);
  tl.ft('#' + id, { x: x0 - S / 2 + lead, rotation: r0 }, { x: x1 - S / 2 + lead, rotation: r1 }, 0, d, 'move');
  return el('img', { id, src: shapeUri(svg, b.color(cr.color ?? 'accent'), { paper: b.paper }), style: { position: 'absolute', left: 0, top: L.h / 2 - S / 2 - 0.04 * L.h, width: S, height: S, zIndex: 50 } });
}
