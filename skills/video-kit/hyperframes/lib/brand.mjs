// Brand access for the HyperFrames engine: a literal port of remotion/src/lib/brand.ts, so both engines resolve the
// same colours, fonts and motion tokens from the same brand.json. Runs in Node at build time; the HTML gets plain values.

export const DEFAULT_TOKENS = {
  personality: ['calm'],
  ease: { enter: [0.16, 1, 0.3, 1], exit: [0.7, 0, 0.84, 0], move: [0.65, 0, 0.35, 1], drop: [0.3, 0, 0.2, 1] },
  spring: { damping: 18, stiffness: 140 },
  dur_ms: { micro: 150, base: 450, slow: 750, hero: 1100 },
  distance_px: 40,
  stagger_ms: 60,
  overshoot: 0,
  cut_pace_s: [1.5, 3],
  transition: 'wipe-linear',
  transitions_ok: ['push', 'cut'],
  type_reveal: 'mask-up',
  texture: 'none',
  grain: 0.06,
  shapes: [],
  tilt_deg: 0,
  dont: [],
};

const slug = (s) => String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-');

export function hexToRgb(hex) {
  let h = String(hex).replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function luminance(hex) {
  const c = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
export function withAlpha(hex, a) {
  if (!String(hex).startsWith('#')) return hex;
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${+a.toFixed(4)})`;
}
function sat_(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  return mx === 0 ? 0 : (mx - mn) / mx;
}

export function makeBrand(b = {}) {
  const colors = b.colors ?? [];
  const mt = b.motion_tokens ?? {};
  const tokens = {
    ...DEFAULT_TOKENS,
    ...mt,
    ease: { ...DEFAULT_TOKENS.ease, ...(mt.ease ?? {}) },
    dur_ms: { ...DEFAULT_TOKENS.dur_ms, ...(mt.dur_ms ?? {}) },
    spring: { ...DEFAULT_TOKENS.spring, ...(mt.spring ?? {}) },
  };
  const byName = new Map();
  for (const c of colors) byName.set(slug(c.name), c.hex);

  const roleGuess = (role) => {
    const r = role.toLowerCase();
    const hit = colors.find((c) => (c.role ?? '').toLowerCase().split(/[,/]/).map((s) => s.trim()).includes(r));
    if (hit) return hit.hex;
    if (!colors.length) return undefined;
    const sorted = [...colors].sort((p, q) => luminance(q.hex) - luminance(p.hex));
    if (r === 'bg') return sorted[0].hex;
    if (r === 'fg') return sorted[sorted.length - 1].hex;
    if (r === 'accent') return [...colors].sort((p, q) => sat_(q.hex) - sat_(p.hex))[0].hex;
    return undefined;
  };
  const roles = {};
  const color = (x, fallback = '#111111') => {
    if (!x) return fallback;
    x = String(x);
    if (x.startsWith('#') || x.startsWith('rgb') || x === 'transparent') return x;
    const k = x.toLowerCase();
    if (roles[k]) return roles[k];
    const mapped = b.roles?.[k];
    if (mapped) return (roles[k] = color(mapped, fallback));
    const named = byName.get(slug(x));
    if (named) return named;
    const guess = roleGuess(k);
    if (guess) return (roles[k] = guess);
    return fallback;
  };
  const bg = () => color('bg', '#f5f3ee');
  const fg = () => color('fg', '#111111');
  const on = (background) => {
    const back = color(background ?? 'bg');
    const cands = [b.roles?.on_light, b.roles?.on_dark, 'fg', 'bg'].filter(Boolean).map((c) => color(c));
    return cands.sort((p, q) => contrast(q, back) - contrast(p, back))[0] ?? fg();
  };
  const isDark = (c) => luminance(color(c)) < 0.2;

  const fonts = b.fonts ?? [];
  const fontFor = (role = 'display') => {
    const r = role.toLowerCase();
    return fonts.find((f) => (f.role ?? '').toLowerCase().includes(r)) ?? fonts[0] ?? { family: 'Inter, Helvetica, Arial, sans-serif' };
  };
  const family = (role = 'display') => {
    const f = fontFor(role);
    if (f.family.includes(',')) return f.family;
    return `'${f.family}', ${f.family.includes('Serif') ? 'Georgia, serif' : 'Helvetica, Arial, sans-serif'}`;
  };
  const scale = (name) => (b.type_scale ?? []).find((t) => t.name.toLowerCase() === String(name).toLowerCase());

  const shapeList = (tokens.shapes ?? []).map((src) => ({ name: src.split('/').pop().replace(/\.svg$/i, ''), src }));
  const shape = (name) => shapeList.find((s) => s.name === name)?.src ?? (name && name.includes('/') ? name : undefined);
  const shapeColors = () => {
    if (tokens.shape_colors?.length) return tokens.shape_colors.map((c) => color(c));
    const back = bg();
    return colors.map((c) => c.hex).filter((h) => contrast(h, back) > 2.2);
  };
  const logo = (onDark) => {
    const ls = b.logos ?? [];
    return (ls.find((l) => (l.on ?? 'light') === (onDark ? 'dark' : 'light')) ?? ls[0])?.file;
  };
  const radius = typeof b.radius === 'number' ? b.radius : parseInt(String(b.radius ?? '12'), 10) || 12;

  return {
    raw: b, name: b.name ?? '', tokens, color, bg, fg, on, isDark, accent: () => color('accent', fg()),
    fontFor, family, scale, shapes: shapeList, shape, shapeColors, paper: tokens.texture === 'paper',
    devices: b.devices ?? {}, logo, logoBuild: b.logo_build, radius, fonts,
  };
}
