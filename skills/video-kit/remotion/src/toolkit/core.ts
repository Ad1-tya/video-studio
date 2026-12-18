// Scene toolkit, core: the shot's clock, brand tokens and motion presets. See remotion/TOOLKIT.md.
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { useBrand } from "../lib/brand";
import { prog, useMotion, useScene, type EaseName } from "../lib/motion";
import { src } from "../lib/assets";

/** The shot's clock. Frames are local to the shot: 0 is its first frame, `dur` the cut to the next shot. */
export function useShot() {
  const frame = useCurrentFrame();
  const { fps, width: w, height: h } = useVideoConfig();
  const sc = useScene();
  const tail = sc.tail ?? 0;
  return {
    id: sc.id, frame, fps, w, h, dur: sc.dur,
    /** seconds since the shot started */
    t: frame / fps,
    /** frames the entry transition takes (the previous shot is still drawn underneath for these) */
    enter: sc.enter,
    /** frames this shot keeps playing under the next shot's entry */
    tail,
    /** 0..1 over the entry transition (1 when there is none) */
    enterP: sc.enter > 0 ? prog(frame, 0, sc.enter) : 1,
    /** 0..1 over the tail (0 until the next shot starts) */
    exitP: tail > 0 ? prog(frame, sc.dur, sc.dur + tail) : 0,
    sec: (s: number) => s * fps,
  };
}

/** Brand tokens for a scene: colours by role, the palette, fonts, logo, radius. Never hard-code any of these. */
export function useTokens() {
  const b = useBrand();
  const pal = b.shapeColors();
  return {
    brand: b, name: b.name, bg: b.bg(), fg: b.fg(), accent: b.accent(),
    /** colour by role or name: color("accent"), color("surface", "#fff") */
    color: b.color,
    /** readable text colour on a background */
    on: b.on,
    /** every brand colour that stands out against bg (accent and fg when the brand has no others) */
    palette: pal.length ? pal : [b.accent(), b.fg()],
    /** css font-family for a role: font("display"), font("body") */
    font: b.family,
    radius: b.radius,
    /** logo url for a light or dark background, undefined when the brand has none */
    logo: (onDark = false) => { const f = b.logo(onDark); return f ? src(f) : undefined; },
    motion: b.tokens,
  };
}

export type SpringPreset = "brand" | "snappy" | "smooth" | "bouncy" | "heavy";

/** Motion presets from the brand's motion_tokens. Every call reads the current frame, so calls stay short. */
export function useMo() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const m = useMotion();
  const tk = m.tokens;
  const config = (p: SpringPreset = "brand") => {
    const s = tk.spring, mass = s.mass ?? 1;
    const calm = Math.max(s.damping, 26);
    if (p === "snappy") return { damping: s.damping * 1.15, stiffness: s.stiffness * 1.6, mass };
    if (p === "smooth") return { damping: Math.max(calm, s.damping * 1.5), stiffness: s.stiffness, mass };
    if (p === "bouncy") return m.playful ? { damping: s.damping * 0.6, stiffness: s.stiffness, mass } : { damping: s.damping, stiffness: s.stiffness, mass };
    if (p === "heavy") return { damping: s.damping * 1.2, stiffness: s.stiffness * 0.7, mass: mass * 1.8 };
    return { damping: tk.overshoot > 0 ? s.damping : calm, stiffness: s.stiffness, mass };
  };
  return {
    frame, fps,
    /** spring 0..1 starting at frame `at` (may pass 1 when the brand allows overshoot) */
    spring: (at = 0, preset: SpringPreset = "brand") => spring({ frame: frame - at, fps, config: config(preset) }),
    /** eased 0..1 from frame `at` over a token duration ("micro" | "base" | "slow" | "hero") or a number of ms */
    ease: (at = 0, d: string | number = "base", e: EaseName = "enter") => prog(frame, at, at + m.dur(d), m.ease(e)),
    /** eased 0..1 between two frames */
    span: (a: number, b: number, e: EaseName = "move") => prog(frame, a, b, m.ease(e)),
    /** the easing function itself: curve("drop")(x) */
    curve: m.ease,
    /** frames for a token duration or ms */
    dur: m.dur,
    /** frames of delay for item i (brand stagger, or ms each) */
    stagger: m.stagger,
    sec: (s: number) => s * fps,
    ms: m.ms,
    /** the brand's travel distance in px */
    distance: m.distance,
    playful: m.playful,
    tilt: tk.tilt_deg ?? 0,
  };
}
