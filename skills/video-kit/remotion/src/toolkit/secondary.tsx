// Scene toolkit, secondary motion: the small moves that keep a held frame alive, and the music grid.
import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { mix, prog, useBeat, useMotion, useScene } from "../lib/motion";
import { beatTilt } from "../pieces/objects";

/** A slow float that never repeats on screen: { x, y, rotate } for this frame. amp in px, period in frames. */
export const drift = (frame: number, o: { amp?: number; period?: number; seed?: number; rotate?: number } = {}) => {
  const { amp = 6, period = 180, seed = 0, rotate = 0 } = o;
  const a = (frame / period) * Math.PI * 2 + seed * 1.7;
  return { x: Math.sin(a) * amp, y: Math.cos(a * 0.73 + seed) * amp * 0.8, rotate: Math.sin(a * 0.61 + seed * 2.3) * rotate };
};
export const Drift: React.FC<{ amp?: number; period?: number; seed?: number; rotate?: number; style?: React.CSSProperties; children: React.ReactNode }> = ({ children, style, ...o }) => {
  const d = drift(useCurrentFrame(), o);
  return <div style={{ ...style, transform: `translate(${d.x}px, ${d.y}px) rotate(${d.rotate}deg)` }}>{children}</div>;
};

/** A layer at a depth: 0 stays with the frame, 1 moves with the camera pan, above 1 moves more (foreground). */
export const Parallax: React.FC<{ depth: number; pan: [number, number]; style?: React.CSSProperties; children: React.ReactNode }> = ({ depth, pan, style, children }) => (
  <div style={{ position: "absolute", inset: 0, ...style, transform: `translate(${pan[0] * depth}px, ${pan[1] * depth}px)` }}>{children}</div>
);

/** A wobble that dies away after an object lands or is hit: degrees for this frame. */
export const rock = (frame: number, at: number, o: { amp?: number; freq?: number; decay?: number; fps?: number } = {}) => {
  const { amp = 12, freq = 11, decay = 3, fps = 30 } = o;
  const t = (frame - at) / fps;
  return t <= 0 ? 0 : Math.exp(-decay * t) * Math.sin(t * freq) * amp;
};

/** Scale for a slow push over the whole shot, so nothing is ever still. */
export const slowPush = (frame: number, dur: number, from = 1, to = 1.04) => mix(from, to, prog(frame, 0, dur));

/** A number on its way from `from` to `to` at progress p. */
export const tick = (from: number, to: number, p: number, decimals = 0) =>
  mix(from, to, p).toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
/** A number that counts up from frame `at`. Digits keep their width, so the line does not shake. */
export const Ticker: React.FC<{ from?: number; to: number; at?: number; dur_ms?: number; decimals?: number; prefix?: string; suffix?: string; style?: React.CSSProperties }> = ({ from = 0, to, at = 0, dur_ms = 1100, decimals = 0, prefix = "", suffix = "", style }) => {
  const f = useCurrentFrame();
  const m = useMotion();
  const p = prog(f, at, at + m.ms(dur_ms), m.ease("enter"));
  return <span style={{ fontVariantNumeric: "tabular-nums", ...style }}>{prefix}{tick(from, to, p, decimals)}{suffix}</span>;
};

/** The music grid inside this shot, in the shot's own frames. */
export function useBeats() {
  const b = useBeat();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const sc = useScene();
  const m = useMotion();
  const inShot = b.beats.filter((x) => x >= -0.01 && x < sc.dur + (sc.tail ?? 0));
  const last = [...b.beats].reverse().find((x) => x <= frame);
  return {
    has: b.has, period: b.period,
    /** beats that fall inside this shot (local frames) */
    beats: inShot,
    /** frame of the nth beat in this shot; keeps counting at the tempo past the last one (and with no music) */
    at: (n: number) => inShot[n] ?? (inShot.length ? inShot[inShot.length - 1] + (n - inShot.length + 1) * b.period : n * b.period),
    /** the beat nearest to a local frame */
    snap: (f: number) => (b.beats.length ? b.beats.reduce((a, x) => (Math.abs(x - f) < Math.abs(a - f) ? x : a), b.beats[0]) : f),
    /** 1 on each beat, falling to 0 over about `decay` frames: for a kick of scale or brightness */
    pulse: (decay = 6) => (last == null ? 0 : Math.exp(-(frame - last) / decay)),
    /** a lean that flips side on every beat, in degrees */
    bob: (amp = 1.5) => (b.has ? beatTilt(frame, b.beats, amp, fps, m.ease("drop")) : 0),
    /** the first accent (hit) in this shot, if the track has one here */
    hit: b.hits.find((x) => x >= 0 && x < sc.dur),
    bars: b.bars.filter((x) => x >= -0.01 && x < sc.dur),
  };
}
