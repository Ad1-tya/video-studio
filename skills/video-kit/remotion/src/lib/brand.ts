// Brand access for every piece: colours by role or name, fonts, motion tokens with defaults, shapes, devices.
// Nothing here knows any particular brand. Everything comes from video.json -> brand (brand.json + motion_tokens).
import React, { createContext, useContext } from "react";

export type MotionTokens = {
  personality: string[];
  ease: Record<string, number[]>;
  spring: { damping: number; stiffness: number; mass?: number };
  dur_ms: Record<string, number>;
  distance_px: number;
  stagger_ms: number;
  overshoot: number;
  cut_pace_s: number[];
  transition: string;
  transitions_ok: string[];
  type_reveal: string;
  texture: string;
  grain?: number;
  shapes: string[];
  shape_colors?: string[];
  tilt_deg?: number;
  dont: string[];
};

export const DEFAULT_TOKENS: MotionTokens = {
  personality: ["calm"],
  ease: {
    enter: [0.16, 1, 0.3, 1],
    exit: [0.7, 0, 0.84, 0],
    move: [0.65, 0, 0.35, 1],
    drop: [0.3, 0, 0.2, 1],
  },
  spring: { damping: 18, stiffness: 140 },
  dur_ms: { micro: 150, base: 450, slow: 750, hero: 1100 },
  distance_px: 40,
  stagger_ms: 60,
  overshoot: 0,
  cut_pace_s: [1.5, 3],
  transition: "wipe-linear",
  transitions_ok: ["push", "cut"],
  type_reveal: "mask-up",
  texture: "none",
  grain: 0.06,
  shapes: [],
  tilt_deg: 0,
  dont: [],
};

export type BrandColor = { name: string; hex: string; role?: string };
export type BrandFont = { family: string; role?: string; weights?: number[]; file?: string; google?: boolean; tracking?: string };
export type DeviceFrame = { shape: string; screen: [number, number, number, number]; radius?: number };
export type LogoPart = { src: string; w: number; keep?: boolean };

export type BrandJson = {
  name?: string;
  colors?: BrandColor[];
  roles?: Record<string, string>;
  fonts?: BrandFont[];
  type_scale?: { name: string; size: number; weight?: number; tracking?: number }[];
  logos?: { file: string; label?: string; on?: string }[];
  logo_build?: { parts: LogoPart[]; h: number };
  devices?: Record<string, DeviceFrame>;
  url?: string;
  radius?: number | string;
  motion_tokens?: Partial<MotionTokens>;
  [k: string]: unknown;
};

const slug = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-");

export function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = parseInt(h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function luminance(hex: string) {
  const c = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
export function withAlpha(hex: string, a: number) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

export type BrandApi = ReturnType<typeof makeBrand>;

export function makeBrand(b: BrandJson = {}) {
  const colors = b.colors ?? [];
  const tokens: MotionTokens = {
    ...DEFAULT_TOKENS,
    ...(b.motion_tokens ?? {}),
    ease: { ...DEFAULT_TOKENS.ease, ...(b.motion_tokens?.ease ?? {}) },
    dur_ms: { ...DEFAULT_TOKENS.dur_ms, ...(b.motion_tokens?.dur_ms ?? {}) },
    spring: { ...DEFAULT_TOKENS.spring, ...(b.motion_tokens?.spring ?? {}) },
  };
  const byName = new Map<string, string>();
  for (const c of colors) byName.set(slug(c.name), c.hex);

  // Loose role lookup: explicit roles map, then colors[].role text, then a guess from luminance.
  const roleGuess = (role: string): string | undefined => {
    const r = role.toLowerCase();
    const hit = colors.find((c) => (c.role ?? "").toLowerCase().split(/[,/]/).map((s) => s.trim()).includes(r));
    if (hit) return hit.hex;
    if (!colors.length) return undefined;
    const sorted = [...colors].sort((p, q) => luminance(q.hex) - luminance(p.hex));
    if (r === "bg") return sorted[0].hex;
    if (r === "fg") return sorted[sorted.length - 1].hex;
    if (r === "accent") {
      const sat = [...colors].sort((p, q) => sat_(q.hex) - sat_(p.hex));
      return sat[0].hex;
    }
    return undefined;
  };
  const roles: Record<string, string> = {};
  const color = (x?: string, fallback = "#111111"): string => {
    if (!x) return fallback;
    if (x.startsWith("#") || x.startsWith("rgb") || x === "transparent") return x;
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
  const bg = () => color("bg", "#f5f3ee");
  const fg = () => color("fg", "#111111");
  // Text colour for a background: the brand's fg or bg (or on_dark / on_light), whichever reads best.
  const on = (background?: string) => {
    const back = color(background ?? "bg");
    const cands = [b.roles?.on_light, b.roles?.on_dark, "fg", "bg"].filter(Boolean).map((c) => color(c as string));
    return cands.sort((p, q) => contrast(q, back) - contrast(p, back))[0] ?? fg();
  };
  const isDark = (c: string) => luminance(color(c)) < 0.2;

  const fonts = b.fonts ?? [];
  const fontFor = (role = "display"): BrandFont => {
    const r = role.toLowerCase();
    return fonts.find((f) => (f.role ?? "").toLowerCase().includes(r)) ?? fonts[0] ?? { family: "Inter, Helvetica, Arial, sans-serif" };
  };
  const family = (role = "display") => {
    const f = fontFor(role);
    return `"${f.family}", ${f.family.includes("Serif") ? "Georgia, serif" : "Helvetica, Arial, sans-serif"}`;
  };
  const scale = (name: string) => (b.type_scale ?? []).find((t) => t.name.toLowerCase() === name.toLowerCase());

  // Shapes: tokens.shapes are paths in public/. Referenced by file name without extension.
  const shapeList = tokens.shapes.map((src) => ({ name: src.split("/").pop()!.replace(/\.svg$/i, ""), src }));
  const shape = (name: string) => shapeList.find((s) => s.name === name)?.src ?? (name.includes("/") ? name : undefined);
  // Colours shapes may take: tokens.shape_colors, else every brand colour that stands out against bg.
  const shapeColors = (): string[] => {
    if (tokens.shape_colors?.length) return tokens.shape_colors.map((c) => color(c));
    const back = bg();
    return colors.map((c) => c.hex).filter((h) => contrast(h, back) > 2.2);
  };
  const logo = (onDark: boolean) => {
    const ls = b.logos ?? [];
    return (ls.find((l) => (l.on ?? "light") === (onDark ? "dark" : "light")) ?? ls[0])?.file;
  };
  const radius = typeof b.radius === "number" ? b.radius : parseInt(String(b.radius ?? "12"), 10) || 12;

  return {
    raw: b,
    name: b.name ?? "",
    tokens,
    color,
    bg,
    fg,
    on,
    isDark,
    accent: () => color("accent", fg()),
    fontFor,
    family,
    scale,
    shapes: shapeList,
    shape,
    shapeColors,
    paper: tokens.texture === "paper",
    devices: b.devices ?? {},
    logo,
    logoBuild: b.logo_build,
    radius,
  };
}

function sat_(hex: string) {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  return mx === 0 ? 0 : (mx - mn) / mx;
}

/** On-screen text rules from video.json `text` (for example { noPeriods: true }, Half's taste). */
export type TextRules = { noPeriods?: boolean };
export const TextRulesCtx = createContext<TextRules>({});
/** Drop sentence periods (a dot at the end of a word) but keep decimals, URLs and other dots inside a word. */
export const cleanText = (s: string | undefined, rules: TextRules) =>
  !s || !rules.noPeriods ? s ?? "" : s.replace(/(?<=\S)\.+(?=["'\u201d\u2019)]*(\s|$))/g, "");
export const useText = () => {
  const r = useContext(TextRulesCtx);
  return (s?: string) => cleanText(s, r);
};

const Ctx = createContext<BrandApi | null>(null);
export const BrandProvider: React.FC<{ brand: BrandJson; children: React.ReactNode }> = ({ brand, children }) =>
  React.createElement(Ctx.Provider, { value: React.useMemo(() => makeBrand(brand), [brand]) }, children);
export const useBrand = (): BrandApi => useContext(Ctx) ?? makeBrand({});
