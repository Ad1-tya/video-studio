// Scene toolkit, transitions: wrappers a scene puts around its own content. See remotion/TOOLKIT.md.
// "in" wrappers run over the shot's entry (shots.json in.ms), "out" wrappers over its tail (the next shot's in.ms),
// or over the last frames before a hard cut. Pass `p` (0..1) to drive one yourself.
import React, { createContext, useContext } from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import { useBrand } from "../lib/brand";
import { mix, prog, seeded, type EaseName } from "../lib/motion";
import { useMo, useShot } from "./core";
import { rect as toRect, rectMix, rectStyle, type Rect } from "./handoff";

type Role = "in" | "out";
type Dir = "left" | "right" | "up" | "down";

/** Progress of this shot's entry or exit, eased with a brand curve. */
export function useTransition(role: Role, p?: number, ease: EaseName = "move") {
  const s = useShot(), m = useMo();
  if (p != null) return p;
  if (role === "in") return s.enter > 0 ? m.curve(ease)(s.enterP) : 1;
  if (s.tail > 0) return m.curve(ease)(s.exitP);
  return m.span(s.dur - m.dur("base"), s.dur, ease); // hard cut: the last frames before it
}

/* ---------- push, with elements that stay put ---------- */
const PushCtx = createContext({ dx: 0, dy: 0 });
/** The scene slides in (role "in") or out (role "out") in `dir`. Wrap the previous shot in role "out" with the
 *  same dir, and anything inside <Pinned> stays still on screen: the shared element both shots push around. */
export const Push: React.FC<{ role: Role; dir?: Dir; p?: number; ease?: EaseName; children: React.ReactNode }> = ({ role, dir = "left", p, ease, children }) => {
  const { width: w, height: h } = useVideoConfig();
  const q = useTransition(role, p, ease);
  const k = role === "in" ? 1 - q : -q;
  const dx = dir === "left" ? k * w : dir === "right" ? -k * w : 0;
  const dy = dir === "up" ? k * h : dir === "down" ? -k * h : 0;
  return (
    <PushCtx.Provider value={{ dx, dy }}>
      <AbsoluteFill style={{ transform: dx || dy ? `translate(${dx}px, ${dy}px)` : undefined }}>{children}</AbsoluteFill>
    </PushCtx.Provider>
  );
};
export const Pinned: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { dx, dy } = useContext(PushCtx);
  return <AbsoluteFill style={{ transform: dx || dy ? `translate(${-dx}px, ${-dy}px)` : undefined }}>{children}</AbsoluteFill>;
};

/* ---------- mask reveal: the incoming scene is uncovered ---------- */
/** Clips the scene while it enters. `from` = a rect (often the hand-off rect) the opening grows out of, as a
 *  circle or a rounded box; or `dir` for an edge that travels. The previous shot shows outside the opening. */
export const MaskIn: React.FC<{ from?: Rect | number[]; shape?: "circle" | "rect"; dir?: Dir; p?: number; ease?: EaseName; children: React.ReactNode }> = ({ from, shape = "circle", dir = "up", p, ease, children }) => {
  const { width: w, height: h } = useVideoConfig();
  const q = useTransition("in", p, ease);
  let clip: string | undefined;
  if (q < 1) {
    if (from) {
      const r = toRect(from), cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      if (shape === "circle") {
        const far = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy));
        clip = `circle(${mix(Math.max(r.w, r.h) / 2, far, q)}px at ${cx}px ${cy}px)`;
      } else {
        const a = rectMix(r, { x: 0, y: 0, w, h, r: 0 }, q);
        clip = `inset(${a.y}px ${w - a.x - a.w}px ${h - a.y - a.h}px ${a.x}px round ${a.r}px)`;
      }
    } else {
      const c = (1 - q) * 100;
      clip = dir === "up" ? `inset(${c}% 0 0 0)` : dir === "down" ? `inset(0 0 ${c}% 0)` : dir === "left" ? `inset(0 0 0 ${c}%)` : `inset(0 ${c}% 0 0)`;
    }
  }
  return <AbsoluteFill style={{ clipPath: clip }}>{children}</AbsoluteFill>;
};

/* ---------- colour wipe grown from an element ---------- */
/** A flat colour that grows out of a rect until it covers the frame. Draw it last in the outgoing scene (the next
 *  shot starts on that colour), or first in the incoming one. Nothing is drawn at p = 0. */
export const GrowFrom: React.FC<{ from: Rect | number[]; color?: string; shape?: "circle" | "rect"; p: number }> = ({ from, color = "accent", shape = "circle", p }) => {
  const { width: w, height: h } = useVideoConfig();
  const b = useBrand();
  if (p <= 0) return null;
  const r = toRect(from), bg = b.color(color);
  if (shape === "rect") return <div style={{ ...rectStyle(rectMix(r, { x: 0, y: 0, w, h, r: 0 }, p)), background: bg }} />;
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  const d = 2 * mix(Math.max(r.w, r.h) / 2, Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)), p);
  return <div style={{ position: "absolute", left: cx - d / 2, top: cy - d / 2, width: d, height: d, borderRadius: "50%", background: bg }} />;
};

/* ---------- sheet: a flat colour that drops over the previous shot ---------- */
const tornCache = new Map<string, string>();
const tornPath = (w: number, h: number) => {
  const key = `${w}x${h}`;
  if (!tornCache.has(key)) {
    const r = seeded(7);
    let d = `M0 0L${w + 80} 0`;
    for (let x = w + 80; x >= 0; x -= 22) d += `L${x} ${(h + 24 + (r() * 2 - 1) * 8).toFixed(1)}`;
    tornCache.set(key, d + "Z");
  }
  return tornCache.get(key)!;
};
/** A sheet of colour falls from the top and lands at frame `land`, covering what is behind it. Draw it first in
 *  the incoming scene (transparent background until then), with `in: { type: "over" }` so the old shot keeps
 *  playing underneath. `edge` "torn" for paper brands (the default when the brand's texture is paper). */
export const Sheet: React.FC<{ color?: string; land?: number; dur_ms?: number; edge?: "torn" | "straight"; children?: React.ReactNode }> = ({ color = "bg", land, dur_ms = 340, edge, children }) => {
  const { width: w, height: h } = useVideoConfig();
  const b = useBrand(), s = useShot(), m = useMo();
  const at = land ?? Math.max(s.enter, m.ms(dur_ms));
  const q = prog(s.frame, at - m.ms(dur_ms), at + m.ms(80), m.curve("move"));
  if (q <= 0) return null;
  const H = h + 60;
  const torn = (edge ?? (b.paper ? "torn" : "straight")) === "torn";
  return (
    <AbsoluteFill style={{ transform: q < 1 ? `translateY(${-H * (1 - q)}px)` : undefined }}>
      {torn ? (
        <svg width={w + 80} height={H} style={{ position: "absolute", left: -40, top: 0 }}><path d={tornPath(w, h)} fill={b.color(color)} /></svg>
      ) : (
        <div style={{ position: "absolute", left: 0, top: -60, width: w, height: H + 60, background: b.color(color) }} />
      )}
      {children}
    </AbsoluteFill>
  );
};

/* ---------- camera ---------- */
/** One camera for the whole scene. `zoom` scales around `focus` (frame px); `pan` 0..1 slides the focus to the
 *  centre of the frame. Animate zoom and pan with useMo(). */
export const Camera: React.FC<{ zoom?: number; focus?: [number, number]; pan?: number; rotate?: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ zoom = 1, focus, pan = 0, rotate = 0, children, style }) => {
  const { width: w, height: h } = useVideoConfig();
  const [fx, fy] = focus ?? [w / 2, h / 2];
  return (
    <AbsoluteFill style={{ transformOrigin: `${fx}px ${fy}px`, transform: `translate(${(w / 2 - fx) * pan}px, ${(h / 2 - fy) * pan}px) scale(${zoom}) rotate(${rotate}deg)`, ...style }}>
      {children}
    </AbsoluteFill>
  );
};
/** Camera move through: the outgoing scene (role "out") dives into the point `at`; the incoming one (role "in")
 *  opens out of the same point. Use the same `at` on both sides. */
export const Through: React.FC<{ role: Role; at?: [number, number]; depth?: number; p?: number; children: React.ReactNode }> = ({ role, at, depth = 5, p, children }) => {
  const { width: w, height: h } = useVideoConfig();
  const q = useTransition(role, p, role === "in" ? "enter" : "exit");
  const [x, y] = at ?? [w / 2, h / 2];
  const st: React.CSSProperties = role === "out"
    ? { transform: `scale(${mix(1, depth, q)})`, opacity: 1 - prog(q, 0.75, 1) }
    : { transform: `scale(${mix(1 / depth, 1, q)})`, opacity: prog(q, 0, 0.25) };
  return <AbsoluteFill style={{ transformOrigin: `${x}px ${y}px`, ...(q > 0 && q < 1 ? st : role === "out" && q >= 1 ? { opacity: 0 } : role === "in" && q <= 0 ? { opacity: 0 } : {}) }}>{children}</AbsoluteFill>;
};
