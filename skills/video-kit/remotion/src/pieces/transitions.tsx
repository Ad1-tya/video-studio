/**
 * Transitions between scenes. Video.tsx applies them: the incoming scene starts at its `from` and the transition
 * runs over its first `in.dur` frames while the outgoing scene keeps playing underneath.
 *
 * Types (scene.in.type):
 *   cut           hard cut, no overlap
 *   match-cut     hard cut with a tiny settle; the matching object is placed by the scenes themselves
 *   wipe-linear   straight edge across the frame          props: dir (left|right|up|down), carrier
 *   wipe-torn     a sheet with a torn edge slides over     props: dir (down|up|left|right), carrier
 *   wipe-radial   a circle grows from a point              props: at [x,y] in 0..1
 *   iris          same as wipe-radial from the centre
 *   wipe-shape    the brand shape grows to fill the frame  props: shape
 *   push          the new scene pushes the old one out     props: dir
 *   soft-push     short blurred slide (talking head, explainer)
 *   zoom-through  dive into a point of the old scene, come out in the new one   props: at [x,y]
 *   mask-reveal   the new scene is uncovered from one edge (default bottom up)  props: dir
 *   morph         the new scene grows out of a card-sized rectangle              props: from [x,y,w,h] in 0..1
 *   color-flip    the frame flips to a flat brand colour for half the transition  props: color
 *   light-streak  a bright line sweeps across, the new scene is behind it        props: color
 *   whip          very fast slide with motion blur (both scenes move)            props: dir
 *   flip          the frame turns over in 3D to the new scene
 *   glitch        a couple of offset frames, then the new scene (only if the brand allows it)
 *   object        alias of match-cut (the scenes place the shared object)
 *   over          the new scene simply draws over the old one, which keeps playing for `dur` (its pieces do the entrance)
 *   wipe-iris     alias of iris.  Any other id: a cut, with a console warning.
 * `carrier` = { shape, color, size } rides the wipe edge (for example a hand that sweeps the frame clean).
 * Used by: all templates. The brand's motion_tokens.transition is the default; transitions_ok lists the others.
 */
import React from "react";
import { Easing, Img } from "remotion";
import { useBrand } from "../lib/brand";
import { mix, prog, seeded } from "../lib/motion";
import { shapeUri, src, useSvg } from "../lib/assets";

export type TransitionSpec = { type: string; dur?: number; ease?: string | number[]; props?: Record<string, any>; /** the designed transition's name (shots.json in.move), for the checks */ move?: string };

// Every id the handbook uses (brand-motion.md section 3), plus aliases. Unknown ids fall back to a cut with a warning.
export const TRANSITIONS = ["cut", "color-flip", "wipe-linear", "wipe-radial", "wipe-iris", "iris", "wipe-shape", "wipe-torn", "push", "soft-push", "match-cut", "object", "zoom-through", "morph", "mask-reveal", "light-streak", "whip", "flip", "glitch", "over"];
const warned = new Set<string>();
const norm = (t: string, props: Record<string, any> = {}) => {
  if (t === "wipe") return `wipe-${props.edge ?? "linear"}`;
  if (t === "torn") return "wipe-torn";
  if (t === "wipe-iris") return "iris";
  if (t === "object") return "match-cut"; // object-led cut: the scenes place the shared object; the cut itself is a match cut
  if (!TRANSITIONS.includes(t)) {
    if (!warned.has(t)) {
      warned.add(t);
      console.warn(`[video-kit] unknown transition "${t}", using cut`);
    }
    return "cut";
  }
  return t;
};
/** Frames the outgoing scene must keep rendering under this transition. */
export const overlapOf = (t?: TransitionSpec) => {
  if (!t || !t.dur) return 0;
  const k = norm(t.type, t.props);
  return k === "cut" || k === "match-cut" ? 0 : t.dur;
};

const tornCache = new Map<string, string>();
function tornPolygon(w: number, h: number, dir: string, seed = 7, jag = 8, step = 22) {
  const key = `${w}x${h}:${dir}:${seed}`;
  if (tornCache.has(key)) return tornCache.get(key)!;
  const r = seeded(seed);
  const pts: string[] = [];
  const j = () => (r() * 2 - 1) * jag;
  if (dir === "down" || dir === "up") {
    // sheet covers the frame; the torn edge is the leading edge, just past the frame
    const edge = dir === "down" ? h + jag + 2 : -jag - 2;
    const back = dir === "down" ? -h : 2 * h;
    pts.push(`0px ${back}px`, `${w}px ${back}px`);
    for (let x = w; x >= -step; x -= step) pts.push(`${Math.max(0, x)}px ${(edge + j()).toFixed(1)}px`);
  } else {
    const edge = dir === "left" ? -jag - 2 : w + jag + 2;
    const back = dir === "left" ? 2 * w : -w;
    pts.push(`${back}px 0px`, `${back}px ${h}px`);
    for (let y = h; y >= -step; y -= step) pts.push(`${(edge + j()).toFixed(1)}px ${Math.max(0, y)}px`);
  }
  const poly = `polygon(${pts.join(",")})`;
  tornCache.set(key, poly);
  return poly;
}

export type TransitionLook = { style: React.CSSProperties; overlay?: React.ReactNode };

/** Style for the incoming scene at progress p (0..1, linear). */
export function inLook(spec: TransitionSpec, p: number, w: number, h: number, ease: (x: number) => number): TransitionLook {
  const pr = spec.props ?? {};
  const k = norm(spec.type, pr);
  const e = ease(p);
  const dir = pr.dir ?? (k === "wipe-torn" ? "down" : k === "mask-reveal" ? "up" : "left");
  const sgn = dir === "left" || dir === "up" ? 1 : -1;
  switch (k) {
    case "cut":
      return { style: {} };
    case "match-cut":
      return { style: { transform: `scale(${mix(1.03, 1, ease(p))})` } };
    case "wipe-linear": {
      const edge = (1 - e) * (dir === "up" || dir === "down" ? h : w);
      const inset = dir === "left" ? `inset(0 0 0 ${edge}px)` : dir === "right" ? `inset(0 ${edge}px 0 0)` : dir === "up" ? `inset(${edge}px 0 0 0)` : `inset(0 0 ${edge}px 0)`;
      const ex = dir === "left" ? edge : dir === "right" ? w - edge : w / 2;
      return { style: { clipPath: inset }, overlay: pr.carrier ? <Carrier {...pr.carrier} x={ex} y={h / 2} p={e} dir={dir} w={w} h={h} /> : null };
    }
    case "wipe-torn": {
      const off = (1 - e) * (dir === "down" || dir === "up" ? h + 30 : w + 30);
      const tr = dir === "down" ? `translateY(${-off}px)` : dir === "up" ? `translateY(${off}px)` : dir === "left" ? `translateX(${off}px)` : `translateX(${-off}px)`;
      return { style: { clipPath: tornPolygon(w, h, dir, pr.seed ?? 7), transform: tr } };
    }
    case "wipe-radial":
    case "iris": {
      const [ax, ay] = k === "iris" ? [0.5, 0.5] : pr.at ?? [0.5, 0.5];
      const R = Math.hypot(Math.max(ax, 1 - ax) * w, Math.max(ay, 1 - ay) * h);
      return { style: { clipPath: `circle(${e * R}px at ${ax * w}px ${ay * h}px)` } };
    }
    case "wipe-shape": {
      const s = Math.max(0.001, e * 520);
      return { style: { WebkitMaskImage: `url(${src(pr.shape)})`, WebkitMaskSize: `${s}% auto`, WebkitMaskPosition: "center", WebkitMaskRepeat: "no-repeat" } };
    }
    case "push": {
      const horiz = dir === "left" || dir === "right";
      return { style: { transform: horiz ? `translateX(${sgn * (1 - e) * w}px)` : `translateY(${sgn * (1 - e) * h}px)` } };
    }
    case "soft-push":
      return { style: { transform: `translateX(${sgn * (1 - e) * 0.22 * w}px)`, filter: `blur(${(1 - e) * 14}px)`, opacity: prog(p, 0, 0.45) } };
    case "zoom-through": {
      const q = prog(p, 0.5, 1);
      return { style: { opacity: p >= 0.5 ? 1 : 0, transform: `scale(${mix(1.35, 1, ease(q))})`, filter: `blur(${(1 - ease(q)) * 10}px)` } };
    }
    case "mask-reveal": {
      const edge = (1 - e) * 100;
      const inset = dir === "up" ? `inset(${edge}% 0 0 0)` : dir === "down" ? `inset(0 0 ${edge}% 0)` : dir === "left" ? `inset(0 0 0 ${edge}%)` : `inset(0 ${edge}% 0 0)`;
      return { style: { clipPath: inset } };
    }
    case "morph": {
      const [fx, fy, fw, fh] = pr.from ?? [0.3, 0.3, 0.4, 0.4];
      const t = mix(fy, 0, e) * 100, l = mix(fx, 0, e) * 100, b = mix(1 - fy - fh, 0, e) * 100, r = mix(1 - fx - fw, 0, e) * 100;
      return { style: { clipPath: `inset(${t}% ${r}% ${b}% ${l}% round ${mix(32, 0, e)}px)` } };
    }
    case "color-flip": {
      // the frame flips to a solid brand colour for a beat, then the new scene is there
      const c = pr.color ?? "accent";
      return { style: { opacity: p >= 0.5 ? 1 : 0 }, overlay: p < 0.5 ? <FlatColor color={c} /> : null };
    }
    case "light-streak": {
      // a thin bright line sweeps across; the cut happens under it
      const x = mix(-0.15, 1.15, ease(p)) * w;
      return { style: { clipPath: `inset(0 ${Math.max(0, w - x)}px 0 0)` }, overlay: <Streak x={x} h={h} p={p} color={pr.color} /> };
    }
    case "whip": {
      // fast directional slide with motion blur
      const q = ease(p);
      return { style: { transform: `translateX(${sgn * (1 - q) * w}px)`, filter: `blur(${Math.sin(Math.PI * Math.min(1, p * 1.2)) * 28}px)` } };
    }
    case "flip": {
      const a = mix(-90, 0, ease(prog(p, 0.5, 1)));
      return { style: { opacity: p >= 0.5 ? 1 : 0, transform: `perspective(${w * 2}px) rotateY(${a}deg)` } };
    }
    case "glitch": {
      // two frames of offset slices, then the new scene (use only where the brand allows it)
      const on = p >= 0.35;
      const jx = on && p < 0.7 ? ((Math.floor(p * 40) % 3) - 1) * 0.02 * w : 0;
      return { style: { opacity: on ? 1 : 0, transform: `translateX(${jx}px)`, filter: on && p < 0.7 ? "saturate(1.6) contrast(1.2)" : undefined } };
    }
    default:
      return { style: {} };
  }
}

const FlatColor: React.FC<{ color: string }> = ({ color }) => {
  const b = useBrand();
  return <div style={{ position: "absolute", inset: 0, background: b.color(color) }} />;
};
const Streak: React.FC<{ x: number; h: number; p: number; color?: string }> = ({ x, h, p, color }) => {
  const b = useBrand();
  const c = b.color(color ?? "accent");
  const a = Math.sin(Math.PI * p);
  return <div style={{ position: "absolute", left: x - 3, top: 0, width: 6, height: h, background: c, boxShadow: `0 0 ${40 * a}px ${12 * a}px ${c}`, opacity: a }} />;
};

/** Style for the outgoing scene while the next one comes in. */
export function outLook(spec: TransitionSpec, p: number, w: number, h: number, ease: (x: number) => number): React.CSSProperties {
  const pr = spec.props ?? {};
  const k = norm(spec.type, pr);
  const e = ease(p);
  const dir = pr.dir ?? "left";
  const sgn = dir === "left" || dir === "up" ? -1 : 1;
  switch (k) {
    case "push": {
      const horiz = dir === "left" || dir === "right";
      return { transform: horiz ? `translateX(${sgn * e * w}px)` : `translateY(${sgn * e * h}px)` };
    }
    case "soft-push":
      // the old scene stays in place (only blurs), so no strip of the background behind both ever shows as a seam
      return { filter: `blur(${e * 10}px)` };
    case "zoom-through": {
      const [ax, ay] = pr.at ?? [0.5, 0.5];
      const q = ease(prog(p, 0, 0.5));
      return { transformOrigin: `${ax * 100}% ${ay * 100}%`, transform: `scale(${mix(1, 4, q * q)})`, filter: `blur(${q * 8}px)`, opacity: p < 0.5 ? 1 : 0 };
    }
    case "wipe-torn":
      return { transform: `translateY(${e * 0.04 * h}px)` }; // the old sheet sinks a little under the new one
    case "whip": {
      const q = ease(p);
      return { transform: `translateX(${sgn * q * w}px)`, filter: `blur(${Math.sin(Math.PI * Math.min(1, p * 1.2)) * 28}px)` };
    }
    case "flip":
      return { opacity: p < 0.5 ? 1 : 0, transform: `perspective(${w * 2}px) rotateY(${mix(0, 90, ease(prog(p, 0, 0.5)))}deg)` };
    case "glitch":
      return p > 0.15 && p < 0.35 ? { transform: `translateX(${0.015 * w}px)`, filter: "hue-rotate(40deg)" } : {};
    default:
      return {};
  }
}

/** A brand shape that rides a wipe edge. */
const Carrier: React.FC<{ shape: string; color?: string; size?: number; x: number; y: number; p: number; dir: string; w: number; h: number; rotate?: [number, number] }> = ({ shape, color, size, x, y, p, dir, w, h, rotate }) => {
  const b = useBrand();
  const svg = useSvg(b.shape(shape));
  if (!svg || p <= 0 || p >= 1) return null;
  const S = (size ?? 1.1) * h;
  const lead = dir === "left" ? S * 0.28 : -S * 0.28; // the shape's body trails behind the edge
  const [r0, r1] = rotate ?? [-34, -8];
  return (
    <Img
      src={shapeUri(svg, b.color(color ?? "accent"), { paper: b.paper })}
      style={{ position: "absolute", width: S, height: S, left: x - S / 2 + lead, top: y - S / 2 - 0.04 * h, transform: `rotate(${mix(r0, r1, p)}deg)`, pointerEvents: "none" }}
    />
  );
};

/** Hard-cut helper for a match cut: both scenes put the shared object at `rect`. Returns the rect as style. */
export const matchRect = (rect: { x: number; y: number; size: number }) => ({ position: "absolute" as const, left: rect.x, top: rect.y, width: rect.size });

export const transitionEase = (b: ReturnType<typeof useBrand>) => {
  const c = b.tokens.ease.move;
  return Easing.bezier(c[0], c[1], c[2], c[3]);
};

/* Named exports matching the piece list (thin wrappers the scene builder can use inside a scene). */
export type WipeProps = { p: number; dir?: string; edge?: "linear" | "torn" | "radial" | "iris" | "shape"; shape?: string; children: React.ReactNode; w: number; h: number };
/** Wipe inside a scene (for a background change mid-scene). */
export const Wipe: React.FC<WipeProps> = ({ p, dir, edge = "linear", shape, children, w, h }) => {
  const b = useBrand();
  if (p <= 0) return null;
  const look = inLook({ type: `wipe-${edge}`, props: { dir, shape } }, p, w, h, transitionEase(b));
  return <div style={{ position: "absolute", inset: 0, ...look.style }}>{children}{look.overlay}</div>;
};
export const Push: React.FC<Omit<WipeProps, "edge">> = ({ p, dir, children, w, h }) => {
  const b = useBrand();
  return <div style={{ position: "absolute", inset: 0, ...inLook({ type: "push", props: { dir } }, p, w, h, transitionEase(b)).style }}>{children}</div>;
};
export const SoftPush: React.FC<Omit<WipeProps, "edge">> = ({ p, dir, children, w, h }) => {
  const b = useBrand();
  return <div style={{ position: "absolute", inset: 0, ...inLook({ type: "soft-push", props: { dir } }, p, w, h, transitionEase(b)).style }}>{children}</div>;
};
export const MaskReveal: React.FC<Omit<WipeProps, "edge">> = ({ p, dir = "up", children, w, h }) => {
  const b = useBrand();
  return <div style={{ position: "absolute", inset: 0, ...inLook({ type: "mask-reveal", props: { dir } }, p, w, h, transitionEase(b)).style }}>{children}</div>;
};
export const ZoomThrough: React.FC<{ p: number; at?: [number, number]; from: React.ReactNode; to: React.ReactNode; w: number; h: number }> = ({ p, at, from, to, w, h }) => {
  const b = useBrand();
  const e = transitionEase(b);
  return (
    <>
      <div style={{ position: "absolute", inset: 0, ...outLook({ type: "zoom-through", props: { at } }, p, w, h, e) }}>{from}</div>
      <div style={{ position: "absolute", inset: 0, ...inLook({ type: "zoom-through", props: { at } }, p, w, h, e).style }}>{to}</div>
    </>
  );
};
export const Morph: React.FC<Omit<WipeProps, "edge"> & { from?: [number, number, number, number] }> = ({ p, from, children, w, h }) => {
  const b = useBrand();
  return <div style={{ position: "absolute", inset: 0, ...inLook({ type: "morph", props: { from } }, p, w, h, transitionEase(b)).style }}>{children}</div>;
};
/** MatchCut marker: renders children at a rect shared with the next or previous scene. */
export const MatchCut: React.FC<{ rect: { x: number; y: number; size: number }; children: React.ReactNode }> = ({ rect, children }) => <div style={matchRect(rect)}>{children}</div>;
