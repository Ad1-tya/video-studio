/**
 * Draw-on overlay: strokes drawn over any element or region, in the brand accent, on the brand's easing. Use it as a
 * motif across shots (underline the number, strike through the fee, tick the done item, circle the button).
 * Shot field `draw: [{ kind, region, at, dur, color, width, count, hand }]` (video.json scenes[].draw).
 *
 * kind     underline | strike | slash | circle | box | tick | cross | tally (count 1..5; the fifth slashes the four) | arrow
 * region   [x, y, w, h]: px on the 1920x1080 reference, or fractions (0..1) of the frame
 * at, dur  frames local to the scene (default: when the entry ends; dur = motion_tokens dur.slow)
 * color    role, name or hex (default accent); width px at 1080 (default 10)
 * hand     hand-drawn wobble; default on for playful, handmade or warm brands or texture paper, clean otherwise
 * Drawn above the scene and moving with its camera.                    Used in: launch, feature, explainer, reel
 */
import React from "react";
import { useCurrentFrame } from "remotion";
import { useBrand } from "../lib/brand";
import { prog, seeded, useMotion, useScene } from "../lib/motion";
import { useLayout } from "../lib/layout";

export type DrawSpec = { kind: string; region: number[]; at?: number; dur?: number; color?: string; width?: number; count?: number; hand?: boolean };

type Pt = [number, number];

function wobble(pts: Pt[], amp: number, seed: number): Pt[] {
  if (!amp) return pts;
  const r = seeded(seed);
  return pts.map(([x, y], i) => (i === 0 || i === pts.length - 1 ? [x + (r() - 0.5) * amp, y + (r() - 0.5) * amp] : [x + (r() - 0.5) * amp * 2, y + (r() - 0.5) * amp * 2]));
}
// a smooth path through points (Catmull-Rom to Bezier)
function smooth(pts: Pt[]) {
  if (pts.length < 3) return `M${pts.map((p) => p.join(" ")).join(" L")}`;
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    d += ` C${p1[0] + (p2[0] - p0[0]) / 6} ${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6} ${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]} ${p2[1]}`;
  }
  return d;
}
const line = (a: Pt, b: Pt, n = 6): Pt[] => Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);

/** The stroke paths for a kind in a box (px). */
export function drawPaths(kind: string, x: number, y: number, w: number, h: number, amp: number, seed: number, count = 5): string[] {
  const W = (pts: Pt[], s = seed) => smooth(wobble(pts, amp, s));
  switch (kind) {
    case "underline":
      return [W(line([x - w * 0.02, y + h * 1.02], [x + w * 1.02, y + h * 0.98]))];
    case "strike":
      return [W(line([x - w * 0.03, y + h * 0.55], [x + w * 1.03, y + h * 0.48]))];
    case "slash":
      return [W(line([x, y + h], [x + w, y]))];
    case "cross":
      return [W(line([x, y], [x + w, y + h])), W(line([x + w, y], [x, y + h]), seed + 7)];
    case "tick":
      return [W([[x, y + h * 0.55], [x + w * 0.35, y + h], [x + w, y]])];
    case "box": {
      const pts: Pt[] = [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x + w * 0.04, y - h * 0.02]];
      return [amp ? smooth(wobble(pts, amp, seed)) : `M${x} ${y} H${x + w} V${y + h} H${x} Z`];
    }
    case "circle": {
      const cx = x + w / 2, cy = y + h / 2, rx = w * 0.58, ry = h * 0.62;
      const pts: Pt[] = [];
      for (let a = -0.6; a <= Math.PI * 2 + 0.25; a += 0.35) pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
      return [W(pts)];
    }
    case "arrow": {
      const a: Pt = [x, y + h], b: Pt = [x + w, y];
      const head = Math.min(w, h) * 0.3;
      return [W(line(a, b)), W([[b[0] - head, b[1] + head * 0.15], b, [b[0] - head * 0.15, b[1] + head]], seed + 3)];
    }
    case "tally": {
      const n = Math.max(1, Math.min(5, count));
      const out: string[] = [];
      for (let i = 0; i < Math.min(4, n); i++) {
        const sx = x + (w * (i + 0.5)) / 4.4;
        out.push(W(line([sx, y], [sx + w * 0.02, y + h]), seed + i * 11));
      }
      if (n === 5) out.push(W(line([x - w * 0.05, y + h * 0.8], [x + w * 1.0, y + h * 0.2]), seed + 99));
      return out;
    }
    default:
      return [W(line([x, y + h], [x + w, y + h]))];
  }
}

export const DrawLayer: React.FC<{ items?: DrawSpec[] }> = ({ items }) => {
  const f = useCurrentFrame();
  const b = useBrand();
  const m = useMotion();
  const L = useLayout();
  const sc = useScene();
  if (!items?.length) return null;
  const pers = b.tokens.personality.join(" ");
  const handDefault = /playful|handmade|warm|indie|rebel/.test(pers) || b.paper;
  return (
    <svg width={L.w} height={L.h} style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none", overflow: "visible" }}>
      {items.map((it, i) => {
        const r = it.region ?? [0.3, 0.45, 0.4, 0.1];
        const frac = r.every((v) => v <= 1);
        const [x, y, w, h] = frac ? [r[0] * L.w, r[1] * L.h, r[2] * L.w, r[3] * L.h] : [L.sx(r[0]), L.sy(r[1]), L.sx(r[2]), L.sy(r[3])];
        const hand = it.hand ?? handDefault;
        const paths = drawPaths(it.kind, x, y, w, h, hand ? 6 * L.unit : 0, 17 + i * 31, it.count);
        const at = it.at ?? sc.enter;
        const d = it.dur ?? m.dur("slow");
        const per = d / paths.length;
        const color = b.color(it.color ?? "accent");
        const sw = (it.width ?? 10) * L.unit;
        return (
          <g key={i}>
            {paths.map((p, k) => {
              const e = prog(f, at + k * per, at + (k + 1) * per, m.ease("move"));
              if (e <= 0) return null;
              return <path key={k} d={p} pathLength={1} fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 1" strokeDashoffset={1 - e} />;
            })}
          </g>
        );
      })}
    </svg>
  );
};

/** Strokes inside a box (a device screen or a card): regions are fractions (0..1) of that box. */
export const Marks: React.FC<{ items: DrawSpec[]; w: number; h: number }> = ({ items, w, h }) => {
  const f = useCurrentFrame();
  const b = useBrand();
  const m = useMotion();
  const L = useLayout();
  const sc = useScene();
  const pers = b.tokens.personality.join(" ");
  const handDefault = /playful|handmade|warm|indie|rebel/.test(pers) || b.paper;
  return (
    <svg width={w} height={h} style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none", overflow: "visible" }}>
      {items.map((it, i) => {
        const r = it.region ?? [0.1, 0.45, 0.8, 0.1];
        const paths = drawPaths(it.kind, r[0] * w, r[1] * h, r[2] * w, r[3] * h, (it.hand ?? handDefault) ? 5 * L.unit : 0, 23 + i * 31, it.count);
        const at = it.at ?? sc.enter + m.dur("slow");
        const d = it.dur ?? m.dur("slow");
        const per = d / paths.length;
        return (
          <g key={i}>
            {paths.map((p, k) => {
              const e = prog(f, at + k * per, at + (k + 1) * per, m.ease("move"));
              return e <= 0 ? null : <path key={k} d={p} pathLength={1} fill="none" stroke={b.color(it.color ?? "accent")} strokeWidth={(it.width ?? 8) * L.unit} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 1" strokeDashoffset={1 - e} />;
            })}
          </g>
        );
      })}
    </svg>
  );
};
