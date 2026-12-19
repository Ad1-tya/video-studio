// Motion helpers. Every duration, easing, distance and stagger comes from the brand's motion_tokens.
import React, { createContext, useContext } from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { useBrand } from "./brand";

export type EaseName = "enter" | "exit" | "move" | "drop" | "linear" | string;

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** 0..1 progress of `t` between a and b, eased. Works in frames or seconds. */
export const prog = (t: number, a: number, b: number, e: (x: number) => number = Easing.linear) =>
  b <= a ? (t >= a ? 1 : 0) : interpolate(t, [a, b], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: e });

// A tiny seeded random, so layouts are stable across frames and renders.
export const seeded = (seed: number) => {
  let s = Math.floor(seed * 9973) % 2147483647 || 7;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
};

/** Scene timing (set by Video for each scene): global start frame and the frames its entry transition takes. */
export type SceneInfo = {
  id: number | string; from: number; dur: number; enter: number;
  /** frames this scene keeps playing under the next scene's entry */
  tail?: number;
  /** elements shared with the neighbouring scenes (toolkit/handoff) */
  handoff?: { in?: any[]; out?: any[] };
  /** the shot's text fields (shots.json text): { <field>: { value, role, max_chars, hard_max_chars, max_lines } } */
  text?: Record<string, any>;
  /** the shot's board data (shots.json props.board): place, camera and layer keyframes (toolkit/stage) */
  board?: any;
};
export const SceneCtx = createContext<SceneInfo>({ id: 0, from: 0, dur: 0, enter: 0 });
export const useScene = () => useContext(SceneCtx);

/** The music grid in global frames, from video.json beats. */
export type BeatGrid = { beats: number[]; bars: number[]; hits: number[] };
export const BeatCtx = createContext<BeatGrid>({ beats: [], bars: [], hits: [] });

export function useMotion() {
  const b = useBrand();
  const { fps } = useVideoConfig();
  const tk = b.tokens;
  const ease = (name: EaseName | number[] = "enter") => {
    if (Array.isArray(name)) return Easing.bezier(name[0], name[1], name[2], name[3]);
    if (name === "linear") return Easing.linear;
    const c = tk.ease[name] ?? tk.ease.enter;
    return Easing.bezier(c[0], c[1], c[2], c[3]);
  };
  const ms = (v: number) => (v / 1000) * fps;
  const dur = (name: string | number) => (typeof name === "number" ? ms(name) : ms(tk.dur_ms[name] ?? tk.dur_ms.base));
  /** Entry progress 0..1 from frame `at` over a named duration. */
  const enter = (frame: number, at: number, d: string | number = "base", e: EaseName = "enter") => prog(frame, at, at + dur(d), ease(e));
  const exit = (frame: number, at: number, d: string | number = "base", e: EaseName = "exit") => prog(frame, at, at + dur(d), ease(e));
  /** Spring from the brand's spring token; overshoots only if the brand allows it. */
  const springIn = (frame: number, at: number, opts: { damping?: number; stiffness?: number } = {}) => {
    const damping = opts.damping ?? (tk.overshoot > 0 ? tk.spring.damping : Math.max(tk.spring.damping, 26));
    return spring({ frame: frame - at, fps, config: { damping, stiffness: opts.stiffness ?? tk.spring.stiffness, mass: tk.spring.mass ?? 1 } });
  };
  const stagger = (i: number, msEach?: number) => ms((msEach ?? tk.stagger_ms) * i);
  /** Maps 0..1 to 0..1 with the brand's overshoot (0 = none, 0.1 = 10 % past and back). */
  const settle = (q: number) => {
    if (tk.overshoot <= 0 || q <= 0 || q >= 1) return q;
    const o = tk.overshoot;
    return q < 0.7 ? mix(0, 1 + o, q / 0.7) : mix(1 + o, 1, (q - 0.7) / 0.3);
  };
  return { ease, dur, ms, enter, exit, springIn, stagger, settle, tokens: tk, fps, distance: tk.distance_px, playful: tk.overshoot > 0 || tk.personality.includes("playful") };
}

/** Beats and bars as frames local to the current scene, with helpers. */
export function useBeat() {
  const g = useContext(BeatCtx);
  const sc = useScene();
  const loc = (a: number[]) => a.map((f) => f - sc.from);
  const beats = loc(g.beats);
  const period = g.beats.length > 1 ? (g.beats[g.beats.length - 1] - g.beats[0]) / (g.beats.length - 1) : 15;
  /** First beat at or after local frame f. */
  const next = (f: number) => beats.find((b) => b >= f - 0.01) ?? f;
  /** Beats between local frames a and b. */
  const between = (a: number, b: number) => beats.filter((x) => x >= a - 0.01 && x < b);
  /** Index of the beat that local frame f is in (for bob/swap on the beat). */
  const index = (f: number) => beats.filter((x) => x <= f).length - 1;
  return { beats, bars: loc(g.bars), hits: loc(g.hits), period, next, between, index, has: g.beats.length > 0 };
}

export const useFrame = () => useCurrentFrame();

export const MotionProviders: React.FC<{ beats?: Partial<BeatGrid>; children: React.ReactNode }> = ({ beats, children }) =>
  React.createElement(BeatCtx.Provider, { value: { beats: beats?.beats ?? [], bars: beats?.bars ?? [], hits: beats?.hits ?? [] } }, children);
