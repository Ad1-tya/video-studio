// Layers and keyframes as data: the one implementation of the maths, shared by the engine (the timeline player,
// remotion/src/templates/timeline.tsx) and the node scripts (board lint, continuity, board-edit). Plain JS, no
// imports, deterministic: the same board gives the same frames everywhere. Times are seconds from the shot's start;
// positions are in the place's own coordinates (ARCHITECTURE.md → board.json).

/** Easing names a keyframe may use. enter/exit/move/drop come from brand.json motion_tokens.ease (cubic beziers). */
export const EASES = ['linear', 'enter', 'exit', 'move', 'drop', 'spring', 'hold'];
export const DEFAULT_EASE = { enter: [0.16, 1, 0.3, 1], exit: [0.7, 0, 0.84, 0], move: [0.65, 0, 0.35, 1], drop: [0.3, 0, 0.2, 1] };
/** Numeric pose fields of a layer keyframe, with their resting value. `w` (width in place px) has no default:
 *  without it the part draws at its natural size. */
export const POSE = { x: 0, y: 0, w: null, scale: 1, rotate: 0, opacity: 1 };
export const CAMERA = { x: 0, y: 0, zoom: 1 };
/** The named behaviours a layer may carry (fixed set; parameters in ARCHITECTURE.md). */
export const BEHAVIOURS = ['type-on', 'count-up', 'draw-on', 'stagger', 'drift', 'pulse'];

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** cubic-bezier(x1, y1, x2, y2) as a function of 0..1 (Newton, then bisection: exact enough for frames). */
export function bezier(x1, y1, x2, y2) {
  const A = (a, b) => 1 - 3 * b + 3 * a, B = (a, b) => 3 * b - 6 * a, C = (a) => 3 * a;
  const at = (t, a, b) => ((A(a, b) * t + B(a, b)) * t + C(a)) * t;
  const slope = (t, a, b) => 3 * A(a, b) * t * t + 2 * B(a, b) * t + C(a);
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) { const s = slope(t, x1, x2); if (Math.abs(s) < 1e-6) break; const d = at(t, x1, x2) - x; if (Math.abs(d) < 1e-6) return at(t, y1, y2); t -= d / s; }
    let lo = 0, hi = 1; t = x;
    for (let i = 0; i < 30; i++) { const v = at(t, x1, x2); if (Math.abs(v - x) < 1e-6) break; if (v < x) lo = t; else hi = t; t = (lo + hi) / 2; }
    return at(t, y1, y2);
  };
}

/** An easing function for a name (or a bezier array). `tokens` is brand.json motion_tokens (may be empty). */
export function easeFn(name = 'move', tokens = {}) {
  if (Array.isArray(name) && name.length === 4) return bezier(...name);
  if (name === 'linear') return (p) => clamp01(p);
  if (name === 'hold') return (p) => (p >= 1 ? 1 : 0);
  if (name === 'spring') {
    // a critically damped spring from the brand's stiffness, normalised to land at p = 1 (no overshoot: deterministic and calm)
    const k = Math.max(6, Math.sqrt(tokens?.spring?.stiffness ?? 140) / 1.6);
    const n = 1 - (1 + k) * Math.exp(-k);
    return (p) => (p <= 0 ? 0 : p >= 1 ? 1 : (1 - (1 + k * p) * Math.exp(-k * p)) / n);
  }
  const c = tokens?.ease?.[name] ?? DEFAULT_EASE[name] ?? DEFAULT_EASE.move;
  return bezier(c[0], c[1], c[2], c[3]);
}

/** Sparse keyframes to dense ones, sorted by t: every key carries every field it or an earlier key set (the first key
 *  takes the defaults for the rest). `defaults` = POSE for a layer, CAMERA for the camera. */
export function fillKeys(keys = [], defaults = POSE) {
  const sorted = [...keys].map((k, i) => ({ ...k, _i: i })).sort((a, b) => (a.t ?? 0) - (b.t ?? 0) || a._i - b._i);
  const out = [];
  let cur = { ...defaults };
  for (const k of sorted) {
    const { _i, ...rest } = k;
    cur = { ...cur, ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)) };
    cur.t = Number(k.t ?? 0);
    out.push({ ...cur });
  }
  if (!out.length) out.push({ ...defaults, t: 0 });
  return out;
}

const NUMERIC = (v) => typeof v === 'number' && Number.isFinite(v);

/** The pose at time t (seconds) from keyframes (sparse or dense). Numbers interpolate with the later key's `ease`
 *  (default move); anything else (state, a string prop) switches at its key's time. Adds `stateT`: seconds since the
 *  current `state` began, so a part can animate a change of state itself. */
export function sampleKeys(keys, t, tokens = {}, defaults = POSE) {
  const k = keys?.length && keys[0]?._dense ? keys : fillKeys(keys, defaults);
  if (t <= k[0].t) return withStateT(k, 0, t);
  const last = k[k.length - 1];
  if (t >= last.t) return withStateT(k, k.length - 1, t);
  let i = 0;
  while (i < k.length - 1 && k[i + 1].t <= t) i++;
  const a = k[i], b = k[i + 1];
  const span = b.t - a.t;
  const p = span > 0 ? easeFn(b.ease ?? 'move', tokens)((t - a.t) / span) : 1;
  const out = {};
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (key === 't' || key === 'ease' || key === '_dense') continue;
    const va = a[key], vb = b[key];
    if (NUMERIC(va) && NUMERIC(vb)) out[key] = va + (vb - va) * p;
    else if (va && vb && typeof va === 'object' && typeof vb === 'object' && !Array.isArray(va)) {
      // props: { progress: 0 } -> { progress: 1 } interpolate field by field
      out[key] = {};
      for (const pk of new Set([...Object.keys(va), ...Object.keys(vb)])) out[key][pk] = NUMERIC(va[pk]) && NUMERIC(vb[pk]) ? va[pk] + (vb[pk] - va[pk]) * p : (vb[pk] !== undefined && p >= 1 ? vb[pk] : va[pk] ?? vb[pk]);
    } else out[key] = va !== undefined ? va : vb;
  }
  out.t = t;
  return addStateT(out, k, i, t);
}
function withStateT(k, i, t) {
  const { _dense, ease, ...o } = k[i];
  o.t = t;
  return addStateT(o, k, i, t);
}
function addStateT(o, k, i, t) {
  if (o.state === undefined) return o;
  let j = i;
  while (j > 0 && k[j - 1].state === k[i].state) j--;
  o.stateT = Math.max(0, t - k[j].t);
  if (j === 0) o._run0 = true; // still in the state the shot started with (a continued layer adds its earlier time)
  return o;
}

/** The frame size for a ratio. */
export const FRAMES = { '16x9': [1920, 1080], '9x16': [1080, 1920], '4x5': [1080, 1350], '1x1': [1080, 1080] };
/** Safe areas per ratio, as shares of the frame (the same numbers as lib/layout.ts). */
export const SAFE = { '16x9': { x: 0.0625, y: 0.07 }, '1x1': { x: 0.07, y: 0.07 }, '4x5': { x: 0.07, y: 0.06 }, '9x16': { x: 0.08, y: 0.11 } };
export const frameOf = (ratio) => FRAMES[ratio] ?? FRAMES['16x9'];
export function safeRect(ratio) {
  const [W, H] = frameOf(ratio), s = SAFE[ratio] ?? SAFE['16x9'];
  return { x: W * s.x, y: H * s.y, w: W * (1 - 2 * s.x), h: H * (1 - 2 * s.y) };
}

/** The camera a place gets when the shot gives none: the whole place fitted in the frame. */
export function defaultCamera(placeSize, frame) {
  const [pw, ph] = placeSize ?? frame;
  return { x: pw / 2, y: ph / 2, zoom: Math.min(frame[0] / pw, frame[1] / ph) };
}

/** Place point -> frame point for a camera { x, y, zoom } (x, y: the place point at the frame's centre). */
export const toFrame = (pt, cam, frame) => [(pt[0] - cam.x) * cam.zoom + frame[0] / 2, (pt[1] - cam.y) * cam.zoom + frame[1] / 2];
/** Frame point -> place point. */
export const toPlace = (pt, cam, frame) => [(pt[0] - frame[0] / 2) / cam.zoom + cam.x, (pt[1] - frame[1] / 2) / cam.zoom + cam.y];

/** The rect a layer covers in place px for a pose and the part's natural size [w, h]; x, y is the layer's centre. */
export function layerRect(pose, natural = [100, 100]) {
  const [nw, nh] = natural;
  const base = NUMERIC(pose.w) ? pose.w : nw;
  const s = base / nw * (pose.scale ?? 1);
  const w = nw * s, h = nh * s;
  return { x: pose.x - w / 2, y: pose.y - h / 2, w, h, s };
}
/** A place rect seen through a camera, in frame px. */
export function frameRect(r, cam, frame) {
  const [x, y] = toFrame([r.x, r.y], cam, frame);
  return { x, y, w: r.w * cam.zoom, h: r.h * cam.zoom };
}
/** The part of the place the frame shows. */
export function viewRect(cam, frame) {
  return { x: cam.x - frame[0] / 2 / cam.zoom, y: cam.y - frame[1] / 2 / cam.zoom, w: frame[0] / cam.zoom, h: frame[1] / cam.zoom };
}
export const inside = (a, b, tol = 0.5) => a.x >= b.x - tol && a.y >= b.y - tol && a.x + a.w <= b.x + b.w + tol && a.y + a.h <= b.y + b.h + tol;
export const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Small stable hash of a string to 0..1 (drift phases). */
export function seed01(s) {
  let h = 2166136261;
  for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10000) / 10000;
}

/** Named behaviours at time t. Returns { props, dx, dy, scale, rotate, active } to add to the sampled pose.
 *  `texts`: { field: value } of the shot (type-on and count-up read the bound field); `beats`: beat times in seconds
 *  from the shot's start (pulse). Parameters:
 *   type-on   { prop, field?, t, dur? | cps? }    the prop gets the first n characters of its words
 *   count-up  { prop, from?, to?, t, dur, decimals?, ease? }   the prop gets the number as text (to: the bound value)
 *   draw-on   { prop?: "draw", t, dur, ease? }    0..1 for a part that draws its strokes
 *   stagger   { prop?: "reveal", t, dur, ease? }  0..1; the part brings its children in one after another
 *   drift     { amp?: 8, period?: 4, rotate?: 0 } a slow float in place px (deg for rotate), never stops
 *   pulse     { amp?: 0.03, decay?: 0.35 }        a small scale kick on every beat */
export function behave(layer, t, { tokens = {}, texts = {}, beats = [] } = {}) {
  const out = { props: {}, dx: 0, dy: 0, scale: 1, rotate: 0, active: false };
  for (const b of layer.behaviours ?? []) {
    const t0 = Number(b.t ?? 0), dur = Math.max(0.001, Number(b.dur ?? 1));
    const p = clamp01((t - t0) / dur);
    const live = t >= t0 && t <= t0 + dur;
    if (b.kind === 'type-on') {
      const field = b.field ?? layer.bind?.[b.prop] ?? layer.text;
      const words = String(texts[field] ?? '');
      const d = b.cps ? words.length / b.cps : dur;
      const n = t < t0 ? 0 : Math.min(words.length, Math.floor(((t - t0) / Math.max(0.001, d)) * words.length + 1e-9));
      out.props[b.prop ?? 'text'] = words.slice(0, n);
      if (t >= t0 && t <= t0 + d) out.active = true;
    } else if (b.kind === 'count-up') {
      const field = b.field ?? layer.bind?.[b.prop];
      const raw = b.to ?? Number(String(texts[field] ?? '0').replace(/[^\d.-]/g, ''));
      const to = Number(raw) || 0, from = Number(b.from ?? 0);
      const v = from + (to - from) * easeFn(b.ease ?? 'move', tokens)(p);
      const dec = b.decimals ?? (String(texts[field] ?? '').match(/\.(\d+)/)?.[1].length ?? 0);
      out.props[b.prop ?? 'value'] = v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
      if (live) out.active = true;
    } else if (b.kind === 'draw-on' || b.kind === 'stagger') {
      out.props[b.prop ?? (b.kind === 'draw-on' ? 'draw' : 'reveal')] = easeFn(b.ease ?? (b.kind === 'draw-on' ? 'move' : 'enter'), tokens)(p);
      if (live) out.active = true;
    } else if (b.kind === 'drift') {
      const ph = seed01(layer.id) * Math.PI * 2, per = Number(b.period ?? 4), amp = Number(b.amp ?? 8);
      out.dx += Math.sin((t / per) * Math.PI * 2 + ph) * amp;
      out.dy += Math.cos((t / per) * Math.PI * 2 * 0.8 + ph) * amp * 0.6;
      out.rotate += Math.sin((t / per) * Math.PI * 2 + ph) * Number(b.rotate ?? 0);
      out.active = true;
    } else if (b.kind === 'pulse') {
      const last = [...beats].filter((x) => x <= t).pop();
      if (last != null) out.scale *= 1 + Number(b.amp ?? 0.03) * Math.exp(-(t - last) / Number(b.decay ?? 0.35) * 3);
      if (beats.length) out.active = true;
    }
  }
  return out;
}

/** Everything about one layer at time t: pose (sampled keys + behaviours), its rect in place px, state, props. */
export function layerAt(layer, t, ctx = {}) {
  const pose = sampleKeys(layer.keyframes ?? [], t, ctx.tokens, POSE);
  const b = behave(layer, t, ctx);
  const natural = ctx.natural ?? [100, 100];
  const p = { ...pose, x: pose.x + b.dx, y: pose.y + b.dy, rotate: (pose.rotate ?? 0) + b.rotate, scale: (pose.scale ?? 1) * b.scale };
  const stateT = (pose.stateT ?? t) + (pose._run0 || pose.state === undefined ? Number(layer.stateT0 ?? 0) : 0);
  delete p._run0;
  return { pose: p, rect: layerRect(p, natural), state: pose.state ?? layer.state, stateT, props: { ...(layer.props ?? {}), ...(pose.props ?? {}), ...b.props }, behaving: b.active };
}

/** The camera at time t. */
export const cameraAt = (keys, t, tokens, fallback) => (keys?.length ? sampleKeys(keys, t, tokens, { ...CAMERA, ...(fallback ?? {}) }) : { ...CAMERA, ...(fallback ?? {}), t });
