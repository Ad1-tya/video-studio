/**
 * ShapeWipe    a brand shape sweeps in until the frame is solid in the next scene's colour; that colour then stays as
 *              the background and the scene builds on top. Use it with `in: { type: "over", dur }` so the old scene keeps
 *              playing underneath while the shape closes in.
 *              props: p (0..1), shape ("spiral" = a many-turn spiral band that winds in from the edges and closes up,
 *                     else a shape name from motion_tokens.shapes or a path in public/; the shape grows and turns until it
 *                     covers the frame), color (role), turns (spiral turns, default 4.6), spin (deg the shape turns)
 *                                                                          Used in: talking head, launch, reel (signature)
 * WipeIn       wraps a scene: draws the ShapeWipe for its first `dur` frames, then the scene. Things that must stay in
 *              front of the wipe (a presenter that does not move) go in `front`.
 */
import React from "react";
import { Img, Sequence, useCurrentFrame } from "remotion";
import { useBrand } from "../../lib/brand";
import { mix, prog, useMotion } from "../../lib/motion";
import { useLayout } from "../../lib/layout";
import { shapeUri, useSvg } from "../../lib/assets";

const spiralCache = new Map<string, string>();
function spiralPath(R: number, turns: number) {
  const key = `${R.toFixed(0)}:${turns}`;
  const hit = spiralCache.get(key);
  if (hit) return hit;
  const P = R / turns;
  const pts: string[] = [];
  for (let th = 0.5 * Math.PI; th <= turns * 2 * Math.PI; th += 0.04) {
    const r = (P * th) / (2 * Math.PI);
    pts.push(`${(r * Math.cos(th)).toFixed(1)},${(r * Math.sin(th)).toFixed(1)}`);
  }
  const d = "M" + pts.join(" L");
  spiralCache.set(key, d);
  return d;
}

export type ShapeWipeProps = { p: number; shape?: string; color?: string; turns?: number; spin?: number };

export const ShapeWipe: React.FC<ShapeWipeProps> = ({ p, shape = "spiral", color = "bg", turns = 4.6, spin }) => {
  const b = useBrand();
  const L = useLayout();
  const c = b.color(color);
  const path = shape === "spiral" ? undefined : b.shape(shape) ?? shape;
  const svg = useSvg(path);
  if (p <= 0 || p >= 1) return null;
  if (shape === "spiral") {
    // the band winds in from the edges while it thickens; past 90 % the centre closes
    const R = Math.hypot(L.w, L.h) / 2 * 1.12;
    const P = R / turns;
    const w = P * (0.2 + 0.32 * p + 0.62 * Math.pow(p, 8));
    return (
      <svg width={L.w} height={L.h} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
        <g transform={`translate(${L.w / 2} ${L.h / 2}) rotate(${-(spin ?? 90) * (1 - p) - 20})`}>
          <path d={spiralPath(R, turns)} pathLength={1} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeDasharray={`${p} 2`} strokeDashoffset={-(1 - p)} />
          {p > 0.9 ? <circle cx={0} cy={0} r={P * 0.9} fill={c} /> : null}
        </g>
      </svg>
    );
  }
  if (!svg) return null;
  // any brand shape: grows from the centre and turns until it covers the frame
  const cover = Math.hypot(L.w, L.h) * 1.6;
  const S = mix(0.02, 1, Math.pow(p, 1.6)) * cover;
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" }}>
      <Img src={shapeUri(svg, c, { paper: b.paper })} style={{ position: "absolute", width: S, height: S, left: L.w / 2 - S / 2, top: L.h / 2 - S / 2, transform: `rotate(${mix(spin ?? -60, 0, p)}deg)` }} />
      {p > 0.92 ? <div style={{ position: "absolute", inset: 0, background: c, opacity: prog(p, 0.92, 1) }} /> : null}
    </div>
  );
};

/** Scene wrapper: the wipe for the first `dur` frames (scene local), then the scene itself. */
export const WipeIn: React.FC<{ dur?: number; shape?: string; color?: string; front?: React.ReactNode; children: React.ReactNode }> = ({ dur, shape, color, front, children }) => {
  const f = useCurrentFrame();
  const m = useMotion();
  const d = dur ?? Math.round(m.ms(620));
  // Content must arrive with the wipe, not after it: the scene takes over a few frames before the band fully closes
  // (it is the same colour, so the switch can't be seen) and runs `lead` frames ahead, so the first frame after the
  // wipe already shows its content moving in. No flat brand-colour frames.
  const lead = Math.round(m.ms(150));
  const handover = Math.max(0, d - 3);
  if (f >= handover) return <Sequence from={-lead} layout="none">{children}</Sequence>;
  const e = prog(f, 0, d, m.ease([0.45, 0, 0.7, 1]));
  return (
    <>
      <ShapeWipe p={Math.max(0.001, e)} shape={shape} color={color} />
      {front}
    </>
  );
};
