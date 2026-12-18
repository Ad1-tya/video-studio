// Scene toolkit, hand-off: one element shared by two neighbouring shots, so the cut joins. See remotion/TOOLKIT.md.
// shots.json, on the incoming shot: "handoff": { "id": "card", "rect": [x, y, w, h], "r": 28, "color": "accent" }
// = where that element is on the cut. The outgoing shot reads it as `out`, the incoming shot as `in`.
import React from "react";
import { useVideoConfig } from "remotion";
import { useBrand } from "../lib/brand";
import { mix, useScene, type EaseName } from "../lib/motion";
import { useMo, useShot, type SpringPreset } from "./core";

/** x, y = top-left corner in frame px; r = corner radius; rotate in degrees. */
export type Rect = { x: number; y: number; w: number; h: number; r?: number; rotate?: number };
export type HandoffEl = Rect & { id: string; color?: string; [k: string]: any };

export const rect = (v: number[] | Rect): Rect => (Array.isArray(v) ? { x: v[0], y: v[1], w: v[2], h: v[3] } : v);
export const rectMix = (a: Rect, b: Rect, k: number): Rect => ({
  x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), w: mix(a.w, b.w, k), h: mix(a.h, b.h, k),
  r: mix(a.r ?? 0, b.r ?? 0, k), rotate: mix(a.rotate ?? 0, b.rotate ?? 0, k),
});
export const rectStyle = (r: Rect): React.CSSProperties => ({
  position: "absolute", left: r.x, top: r.y, width: r.w, height: r.h, borderRadius: r.r || undefined,
  transform: r.rotate ? `rotate(${r.rotate}deg)` : undefined,
});
/** The whole frame as a rect (a hand-off that fills the screen). */
export const useFrameRect = (): Rect => {
  const { width: w, height: h } = useVideoConfig();
  return { x: 0, y: 0, w, h, r: 0, rotate: 0 };
};

/** The hand-offs of this shot: `in` = shared with the previous shot, `out` = shared with the next. */
export function useHandoff(id?: string): { in?: HandoffEl; out?: HandoffEl } {
  const h = useScene().handoff ?? {};
  const pick = (l?: HandoffEl[]) => (!l?.length ? undefined : id ? l.find((e) => e.id === id) : l[0]);
  return { in: pick(h.in), out: pick(h.out) };
}

/** Outgoing side: the element rests at `rest`, then travels so it sits exactly on the hand-off rect at the cut.
 *  `lead` = frames before the cut the move starts (default the brand's slow duration). */
export function useCarryOut(id: string | undefined, rest: Rect, o: { lead?: number; ease?: EaseName } = {}): Rect & { p: number } {
  const s = useShot(), m = useMo();
  const out = useHandoff(id).out;
  if (!out) return { ...rest, p: 0 };
  const p = m.span(s.dur - (o.lead ?? m.dur("slow")), s.dur, o.ease ?? "move");
  return { ...rectMix(rest, out, p), p };
}

/** Incoming side: the element starts exactly on the hand-off rect and springs to `rest`. */
export function useCarryIn(id: string | undefined, rest: Rect, o: { preset?: SpringPreset; delay?: number } = {}): Rect & { p: number } {
  const m = useMo();
  const inn = useHandoff(id).in;
  if (!inn) return { ...rest, p: 1 };
  const p = m.spring(o.delay ?? 0, o.preset ?? "smooth");
  return { ...rectMix(inn, rest, p), p };
}

/** A box drawn at a rect. Put the shared element's content inside; it fills the box. */
export const Shared: React.FC<{ rect: Rect; color?: string; style?: React.CSSProperties; children?: React.ReactNode }> = ({ rect: r, color, style, children }) => {
  const b = useBrand();
  return <div style={{ ...rectStyle(r), overflow: "hidden", background: color ? b.color(color) : undefined, ...style }}>{children}</div>;
};
