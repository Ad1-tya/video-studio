// Core helpers for the HyperFrames engine: layout (port of remotion/src/lib/layout.ts), motion timing from the brand's
// motion_tokens, a tiny HTML builder and a GSAP timeline code builder. Times given to the builder are frames local to
// the scene (as in the Remotion scenes); the builder writes seconds.

/* ---------------- easing (same curves as Remotion's Easing.bezier) ---------------- */
export function bezier(x1, y1, x2, y2) {
  const A = (a, b) => 1 - 3 * b + 3 * a, B = (a, b) => 3 * b - 6 * a, C = (a) => 3 * a;
  const calc = (t, a, b) => ((A(a, b) * t + B(a, b)) * t + C(a)) * t;
  const slope = (t, a, b) => 3 * A(a, b) * t * t + 2 * B(a, b) * t + C(a);
  const tFor = (x) => {
    let t = x;
    for (let i = 0; i < 8; i++) {
      const s = slope(t, x1, x2);
      if (Math.abs(s) < 1e-6) break;
      const cx = calc(t, x1, x2) - x;
      t -= cx / s;
    }
    if (t < 0 || t > 1 || Math.abs(calc(t, x1, x2) - x) > 1e-5) {
      let lo = 0, hi = 1;
      t = x;
      for (let i = 0; i < 40; i++) {
        const cx = calc(t, x1, x2);
        if (Math.abs(cx - x) < 1e-7) break;
        if (x > cx) lo = t; else hi = t;
        t = (lo + hi) / 2;
      }
    }
    return t;
  };
  return (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x1 === y1 && x2 === y2 ? x : calc(tFor(x), y1, y2));
}
export const clamp01 = (v) => Math.max(0, Math.min(1, v));
export const mix = (a, b, k) => a + (b - a) * k;
export const prog = (t, a, b, e = (x) => x) => (b <= a ? (t >= a ? 1 : 0) : e(clamp01((t - a) / (b - a))));
export const seeded = (seed) => {
  let s = Math.floor(seed * 9973) % 2147483647 || 7;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

/* ---------------- layout ---------------- */
export function ratioOf(w, h) {
  const r = w / h;
  if (r > 1.3) return '16x9';
  if (r > 0.95) return '1x1';
  if (r > 0.7) return '4x5';
  return '9x16';
}
const SAFE = { '16x9': { x: 0.0625, y: 0.07 }, '1x1': { x: 0.07, y: 0.07 }, '4x5': { x: 0.07, y: 0.06 }, '9x16': { x: 0.08, y: 0.11 } };
const TYPE = { display: 150, headline: 104, title: 80, body: 44, caption: 34, small: 26, name: 56 };

export function makeLayout(w, h, brand) {
  const ratio = ratioOf(w, h);
  const unit = Math.min(w, h) / 1080;
  const vertical = ratio === '9x16' || ratio === '4x5';
  const safe = { x: SAFE[ratio].x * w, y: SAFE[ratio].y * h };
  const type = (name) => {
    if (typeof name === 'number') return name * unit;
    const s = brand.scale(name)?.size ?? TYPE[String(name).toLowerCase()] ?? TYPE.headline;
    return s * unit * (vertical && String(name).toLowerCase() === 'display' ? 0.8 : 1);
  };
  const weight = (name) => brand.scale(name)?.weight ?? 500;
  const tracking = (name) => {
    const t = brand.scale(name)?.tracking;
    return t == null ? '-0.02em' : `${t}em`;
  };
  return { w, h, ratio, unit, vertical, safe, type, weight, tracking, sx: (v) => (v / 1920) * w, sy: (v) => (v / 1080) * h, cx: w / 2, cy: h / 2 };
}

/* ---------------- motion ---------------- */
export function makeMotion(brand, fps) {
  const tk = brand.tokens;
  const curve = (name) => (Array.isArray(name) ? name : name === 'linear' ? null : tk.ease[name] ?? tk.ease.enter);
  const ease = (name = 'enter') => {
    const c = curve(name);
    return c ? bezier(c[0], c[1], c[2], c[3]) : (x) => x;
  };
  const ms = (v) => (v / 1000) * fps;
  const dur = (name) => (typeof name === 'number' ? ms(name) : ms(tk.dur_ms[name] ?? tk.dur_ms.base));
  const stagger = (i, msEach) => ms((msEach ?? tk.stagger_ms) * i);
  return { fps, tk, curve, ease, ms, dur, stagger, distance: tk.distance_px, playful: tk.overshoot > 0 || (tk.personality ?? []).includes('playful') };
}

/* ---------------- html ---------------- */
const UNITLESS = new Set(['opacity', 'zIndex', 'lineHeight', 'fontWeight', 'flex', 'flexGrow', 'flexShrink', 'order', 'scale']);
const kebab = (k) => (k.startsWith('--') ? k : k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()).replace(/^webkit-/, '-webkit-'));
const num = (v) => +(+v).toFixed(2);
export function css(o = {}) {
  return Object.entries(o)
    .filter(([, v]) => v !== undefined && v !== null && v !== false && v !== '')
    .map(([k, v]) => `${kebab(k)}:${typeof v === 'number' && !UNITLESS.has(k) ? num(v) + 'px' : typeof v === 'number' ? num(v) : v}`)
    .join(';');
}
export const escHtml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** el('div', {id, style, class, ...attrs}, ...children) -> string */
export function el(tag, attrs = {}, ...kids) {
  const a = Object.entries(attrs)
    .filter(([, v]) => v !== undefined && v !== null && v !== false)
    .map(([k, v]) => (k === 'style' ? ` style="${escHtml(typeof v === 'string' ? v : css(v))}"` : v === true ? ` ${k}` : ` ${k}="${escHtml(v)}"`))
    .join('');
  if (['img', 'source', 'br'].includes(tag)) return `<${tag}${a}>`;
  return `<${tag}${a}>${kids.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false).join('')}</${tag}>`;
}

/* ---------------- GSAP timeline code builder ---------------- */
const r3 = (v) => (typeof v === 'number' ? +v.toFixed(3) : v);
const jsVal = (v) => (typeof v === 'number' ? String(r3(v)) : typeof v === 'string' && v.startsWith('@js:') ? v.slice(4) : JSON.stringify(v));
const jsObj = (o) => '{' + Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => `${/^[a-zA-Z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}:${jsVal(v)}`).join(',') + '}';

export class TL {
  constructor(fps, motion) {
    this.fps = fps;
    this.m = motion;
    this.lines = [];
    this.init = [];
    this.seen = new Set();
    this.off = 0; // added to every time given to ft/set (for pieces placed later in a scene)
  }
  easeCode(e) {
    if (!e || e === 'linear' || e === 'none') return '"none"';
    if (typeof e === 'string' && e.includes('.')) return JSON.stringify(e);
    const c = Array.isArray(e) ? e : this.m.curve(e);
    if (!c) return '"none"';
    return `E(${c.map(r3).join(',')})`;
  }
  easeFn(e) {
    if (!e || e === 'linear' || e === 'none' || (typeof e === 'string' && e.includes('.'))) return (x) => x;
    return this.m.ease(e);
  }
  /** fromTo with at/dur in local frames. Negative starts are clipped at 0 with the eased value at that point. */
  ft(sel, from, to, at, dur, ease = 'enter', extra = {}) {
    return this._ft(sel, from, to, at + this.off, dur, ease, extra);
  }
  _ft(sel, from, to, at, dur, ease = 'enter', extra = {}) {
    if (!(dur > 0)) return this._set(sel, to, Math.max(0, at), extra);
    if (at < 0) {
      if (at + dur <= 0) return this._set(sel, to, 0);
      const k = this.easeFn(ease)(-at / dur);
      const f2 = {};
      for (const [p, v] of Object.entries(from)) f2[p] = typeof v === 'number' && typeof to[p] === 'number' ? mix(v, to[p], k) : v;
      // keep the remaining curve shape roughly: linear for the rest is fine for short clipped tails
      return this._ft(sel, f2, to, 0, at + dur, ease === 'none' ? 'none' : ease, extra);
    }
    const props = Object.keys(to);
    const again = props.some((p) => this.seen.has(sel + '|' + p));
    props.forEach((p) => this.seen.add(sel + '|' + p));
    const vars = { ...to, ...extra, duration: dur / this.fps, ease: '@js:' + this.easeCode(ease) };
    if (again) vars.immediateRender = false;
    this.lines.push(`tl.fromTo(${JSON.stringify(sel)},${jsObj(from)},${jsObj(vars)},${r3(at / this.fps)});`);
    return this;
  }
  set(sel, vars, at, extra = {}) {
    return this._set(sel, vars, at + this.off, extra);
  }
  _set(sel, vars, at, extra = {}) {
    Object.keys(vars).forEach((p) => this.seen.add(sel + '|' + p));
    // a set at 0 is not rendered while the playhead sits at 0: apply it at load instead (before any tween records it)
    if (at <= 0) {
      this.init.push(`gsap.set(${JSON.stringify(sel)},${jsObj({ ...vars, ...extra })});`);
      return this;
    }
    this.lines.push(`tl.set(${JSON.stringify(sel)},${jsObj({ ...vars, ...extra })},${r3(Math.max(0, at) / this.fps)});`);
    return this;
  }
  /** Show an element only over [a, b) local frames (instant flips, as HyperFrames wants). */
  window(sel, a, b, end) {
    if (a > 0) this.set(sel, { opacity: 0 }, 0).set(sel, { opacity: 1 }, a);
    if (b != null && (end == null || b < end)) this.set(sel, { opacity: 0 }, b);
    return this;
  }
  raw(code) {
    this.lines.push(code);
    return this;
  }
  /** Keyframes on one property, as a single tween: values[i] reached at at + (i+1)*step frames. */
  keys(sel, prop, start, values, step, at) {
    const kf = values.map((v) => `{${prop}:${r3(v)},duration:${r3(step / this.fps)},ease:"none"}`).join(',');
    this.seen.add(sel + '|' + prop);
    this.lines.push(`tl.fromTo(${JSON.stringify(sel)},{${prop}:${r3(start)}},{keyframes:[${kf}]},${r3((at + this.off) / this.fps)});`);
    return this;
  }
  code() {
    return this.init.concat(this.lines).join('\n');
  }
}

/** The runtime each composition gets: E(x1,y1,x2,y2) cubic-bezier eases for GSAP (memoised). */
export const RUNTIME = `var E=(function(){var c={};function B(x1,y1,x2,y2){function a(p,q){return 1-3*q+3*p}function b(p,q){return 3*q-6*p}function cc(p){return 3*p}function cal(t,p,q){return((a(p,q)*t+b(p,q))*t+cc(p))*t}function sl(t,p,q){return 3*a(p,q)*t*t+2*b(p,q)*t+cc(p)}function tf(x){var t=x,i;for(i=0;i<8;i++){var s=sl(t,x1,x2);if(Math.abs(s)<1e-6)break;t-=(cal(t,x1,x2)-x)/s}if(t<0||t>1||Math.abs(cal(t,x1,x2)-x)>1e-5){var lo=0,hi=1;t=x;for(i=0;i<40;i++){var cx=cal(t,x1,x2);if(Math.abs(cx-x)<1e-7)break;if(x>cx)lo=t;else hi=t;t=(lo+hi)/2}}return t}return function(x){return x<=0?0:x>=1?1:(x1===y1&&x2===y2)?x:cal(tf(x),y1,y2)}}return function(x1,y1,x2,y2){var k=x1+","+y1+","+x2+","+y2;return c[k]||(c[k]=B(x1,y1,x2,y2))}})();`;

/** A per-scene id generator. */
export function ids(prefix) {
  let n = 0;
  return (name = 'e') => `${prefix}-${name}${++n}`;
}

/* ---------------- text rules (video.json `text`, same as remotion/src/lib/text.ts) ---------------- */
export const stripWordPeriod = (w) => String(w).replace(/\.+(?=["'\u201d\u2019)]*$)/, '').replace(/\u2026$/, '');
export const stripPeriods = (s) => String(s).split(/(\s+)/).map((t) => (/\s/.test(t) ? t : stripWordPeriod(t))).join('');
export const textCleaner = (rules = {}) => (s) => (s == null ? s : rules.noPeriods ? stripPeriods(s) : s);
