/**
 * People pieces.
 *
 * TeamGrid     people appear one by one, each cut-out on their own colour (and the brand pattern, if given).
 *              props: people [{ img, color, pattern, name }], times (frame each person lands; default one per beat),
 *                     openAt (panels drop to the lower part of the frame to make room for a line), openTop (0..1),
 *                     bob (deg lean on the beat), push (slow scale)                  Used in: launch, testimonial
 * Presenter    stub: speaker cut-out on the brand background (owned by the talking-head template).
 * FaceWindow   stub: full-frame speaker shrinks into a small window and back (owned by the talking-head template).
 */
import React from "react";
import { Img, useCurrentFrame } from "remotion";
import { useBrand } from "../lib/brand";
import { mix, prog, useBeat, useMotion, useScene } from "../lib/motion";
import { useLayout } from "../lib/layout";
import { src } from "../lib/assets";
import { beatTilt } from "./objects";

export type Person = { img: string; color?: string; pattern?: string; name?: string };

export const TeamGrid: React.FC<{ people: Person[]; times?: number[]; openAt?: number; openTop?: number; bob?: number; push?: number; hopAt?: number; gap?: number }> = ({ people, times, openAt, openTop = 0.37, bob = 0.9, push = 0.05, hopAt, gap = 16 }) => {
  const f = useCurrentFrame();
  const b = useBrand();
  const m = useMotion();
  const L = useLayout();
  const beat = useBeat();
  const sc = useScene();
  const fps = m.fps;
  const n = Math.max(1, people.length);
  const ts = times ?? (beat.has ? beat.between(sc.enter, sc.dur).slice(0, n) : people.map((_, i) => sc.enter + m.stagger(i, 250)));
  const colW = L.w / n;
  const open = openAt == null ? 0 : prog(f, openAt, openAt + 0.6 * fps, m.ease("move"));
  const pushS = 1 + push * prog(f, ts[0] ?? 0, sc.dur);
  const cols = b.shapeColors();
  const g = gap * L.unit;
  return (
    <>
      {people.map((p, i) => {
        const at = ts[i] ?? ts[ts.length - 1] ?? 0;
        const d = prog(f, at - 0.3 * fps, at + 0.05 * fps, m.ease("move"));
        const u = prog(f, at - 0.08 * fps, at + 0.4 * fps, m.ease("enter"));
        const hop = hopAt == null ? 0 : prog(f, hopAt + i * 0.128 * fps, hopAt + (0.5 + i * 0.128) * fps, m.ease("enter"));
        const top = mix(0, openTop * L.h, open);
        const inset = mix(0, i === 0 ? g * 1.5 : g / 2, open);
        const insetR = mix(0, i === n - 1 ? g * 1.5 : g / 2, open);
        const bg = b.color(p.color ?? cols[i % Math.max(1, cols.length)]);
        const portrait = Math.min(colW * 1.33, L.h * 0.6);
        const lean = beat.has ? beatTilt(f, beat.beats, i % 2 ? bob : -bob, fps, m.ease("drop")) * u : 0;
        return (
          <div key={i} style={{ position: "absolute", left: i * colW + inset, width: colW - inset - insetR, top, height: L.h - top, overflow: "hidden", borderRadius: mix(0, b.radius / 3, open), transform: `translateY(${-L.h * 1.02 * (1 - d)}px)`, background: bg }}>
            {p.pattern ? <div style={{ position: "absolute", inset: 0, backgroundImage: `url(${src(p.pattern)})`, backgroundSize: `${400 * L.unit}px`, backgroundPosition: "0 100%" }} /> : null}
            <Img src={src(p.img)} style={{ position: "absolute", width: portrait, height: portrait, left: "50%", marginLeft: -portrait / 2, bottom: -6 * L.unit, objectFit: "contain", transformOrigin: "50% 100%", transform: `translateY(${portrait * 1.06 * (1 - u)}px) rotate(${(i % 2 ? 6 : -6) * (1 - u) + lean}deg) scale(${pushS + 0.05 * hop})` }} />
          </div>
        );
      })}
    </>
  );
};

const Stub: React.FC<{ label: string }> = ({ label }) => {
  const L = useLayout();
  const b = useBrand();
  return (
    <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: b.fg(), fontFamily: b.family("body"), fontSize: 40 * L.unit, opacity: 0.5 }}>
      {label}
    </div>
  );
};
/** Stub: the talking-head template replaces this. */
export const Presenter: React.FC<Record<string, unknown>> = () => <Stub label="presenter placeholder" />;
/** Stub: the talking-head template replaces this. */
export const FaceWindow: React.FC<Record<string, unknown>> = () => <Stub label="face window placeholder" />;
