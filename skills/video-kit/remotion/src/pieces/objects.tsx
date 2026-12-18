/**
 * Object pieces.
 *
 * Shape        one brand shape (motion_tokens.shapes) in a brand colour. Gets the rough paper edge and grain only when
 *              motion_tokens.texture is "paper". props: name, color, size, style, grain
 * DropSettle   an object falls in, lands with a little bounce (only if the brand has overshoot) and rests at a lean.
 *              props: at, x, y, rest (deg), from (top | below | scale), height (px fallen), tilt (start deg), rock, bob, children
 *                                                                                            Used in: launch, reel
 * ShapeMotif   the brand's own shapes pile up, swap or float on the beat. Any brand with shapes, not paper only.
 *              props: mode (pile | swap | float), items [{shape,color,x,y,size,r}] or auto, times, density (build | beat),
 *              avoid [x,y,w,h] (0..1, kept clear at first), pool (names, repeat = more often), exclude, exitAt, x, y, size (swap)  Used in: launch, reel
 * beatTilt()   helper: a lean that flips side on every beat (the "beat bob").
 */
import React from "react";
import { Img, useCurrentFrame } from "remotion";
import { useBrand } from "../lib/brand";
import { mix, prog, seeded, useBeat, useMotion, useScene } from "../lib/motion";
import { useLayout } from "../lib/layout";
import { shapeUri, useSvg } from "../lib/assets";

export const Shape: React.FC<{ name: string; color?: string; size: number; style?: React.CSSProperties; grain?: boolean; paper?: boolean }> = ({ name, color, size, style, grain, paper }) => {
  const b = useBrand();
  const path = b.shape(name);
  const svg = useSvg(path);
  if (!svg) return null;
  const [, , w, h] = svg.viewBox;
  const usePaper = paper ?? b.paper;
  return <Img src={shapeUri(svg, b.color(color ?? "fg"), { paper: usePaper, grain })} style={{ position: "absolute", width: size, height: (size * h) / w, ...style }} />;
};

/** A lean that flips side on each beat, easing over ~0.2 s. */
export function beatTilt(f: number, beats: number[], amp: number, fps: number, ease: (x: number) => number) {
  const k = beats.filter((x) => x <= f + 0.13 * fps).length - 1;
  if (k < 0) return -amp;
  const q = prog(f, beats[k] - 0.05 * fps, beats[k] + 0.15 * fps, ease);
  const a = k % 2 ? amp : -amp;
  return mix(-a, a, q);
}

export const DropSettle: React.FC<{
  at: number; x: number; y: number; rest?: number; from?: "top" | "below" | "scale"; height?: number; tilt?: number; dur?: number;
  rock?: boolean; bob?: number; exitAt?: number; exitTo?: { x: number; y: number; scale: number; rotate?: number; dur?: number }; children: React.ReactNode; z?: number;
}> = ({ at, x, y, rest = 0, from = "top", height, tilt, dur, rock, bob, exitAt, exitTo, children, z }) => {
  const f = useCurrentFrame();
  const m = useMotion();
  const L = useLayout();
  const beat = useBeat();
  const d = dur ?? m.dur("micro") * 1.75;
  const q = m.settle(prog(f, at - d * 0.45, at + d * 0.55, m.ease("drop")));
  if (f < at - d * 0.5) return null;
  const H = height ?? 300 * L.unit;
  const t0 = tilt ?? (rest >= 0 ? 12 : -12);
  let dy = 0, sc = 1, rot = mix(t0, rest, q);
  if (from === "top") { dy = -H * (1 - q); sc = mix(1.14, 1, q); }
  else if (from === "below") dy = H * (1 - q);
  else sc = mix(0.6, 1, q);
  if (rock && f > at) {
    const t = (f - at) / m.fps;
    rot += Math.exp(-3 * t) * Math.sin(t * 11) * 12;
  }
  if (bob && beat.has) rot += beatTilt(f, beat.beats, bob, m.fps, m.ease("drop")) * q;
  let X = x, Y = y;
  if (exitAt != null && exitTo) {
    const e = prog(f, exitAt, exitAt + (exitTo.dur ?? m.dur("slow")), m.ease("move"));
    X = mix(x, exitTo.x, e); Y = mix(y, exitTo.y, e); sc *= mix(1, exitTo.scale, e); rot = mix(rot, exitTo.rotate ?? 0, e);
  }
  return <div style={{ position: "absolute", left: X, top: Y, zIndex: z, transform: `translateY(${dy}px) rotate(${rot}deg) scale(${sc})` }}>{children}</div>;
};

type Item = { shape: string; color: string; x: number; y: number; size: number; r: number };

/** Drop times that start one per beat and get denser (halves, quarters, eighths), like a pile building up. */
export function buildTimes(start: number, until: number, period: number, beats: number[]) {
  const first = beats.find((b) => b >= start - 0.01) ?? start;
  const out: number[] = [];
  const span = Math.max(1, until - first);
  let t = first;
  while (t < until && out.length < 60) {
    out.push(t);
    const fr = (t - first) / span;
    t += fr < 0.15 ? period : fr < 0.45 ? period / 2 : fr < 0.76 ? period / 4 : period / 8;
  }
  return out;
}

function autoItems(n: number, b: ReturnType<typeof useBrand>, w: number, h: number, avoid: number[], seed: number, exclude: string[], pool?: string[], keepClear = false): Item[] {
  const r = seeded(seed);
  const names = pool?.length ? pool : b.shapes.map((s) => s.name).filter((s) => !exclude.includes(s));
  const cols = b.shapeColors();
  if (!names.length) return [];
  const C = 7, R = 4;
  const cells: { x: number; y: number; inside: boolean }[] = [];
  for (let j = 0; j < R; j++)
    for (let i = 0; i < C; i++) {
      const x = ((i + 0.5) / C) * w + (r() - 0.5) * (w / C) * 0.5;
      const y = ((j + 0.5) / R) * h + (r() - 0.5) * (h / R) * 0.5;
      const [ax, ay, aw, ah] = avoid;
      const inside = x > ax * w && x < (ax + aw) * w && y > ay * h && y < (ay + ah) * h;
      cells.push({ x, y, inside });
    }
  // outside cells first (in random order), then the ones over the text
  const outside = cells.filter((c) => !c.inside).sort(() => r() - 0.5);
  const order = keepClear ? outside : [...outside, ...cells.filter((c) => c.inside).sort(() => r() - 0.5)];
  const out: Item[] = [];
  for (let k = 0; k < n; k++) {
    const c = order[k % order.length];
    const extra = k >= order.length ? (r() - 0.5) * 120 : 0;
    out.push({
      shape: names[(k * 3 + Math.floor(r() * names.length)) % names.length],
      color: cols[(k + Math.floor(r() * cols.length)) % cols.length],
      x: c.x + extra,
      y: c.y + extra,
      size: h * (0.24 + r() * 0.14),
      r: (r() < 0.5 ? -1 : 1) * (2 + r() * 4),
    });
  }
  return out;
}

export const ShapeMotif: React.FC<{
  mode?: "pile" | "swap" | "float";
  items?: Item[] | { shape: string; color?: string }[];
  times?: number[];
  start?: number;
  until?: number;
  avoid?: number[];
  seed?: number;
  exclude?: string[];
  /** shape names to draw from; repeat a name to make it more frequent */
  pool?: string[];
  /** never drop shapes inside `avoid` (keeps a headline readable) */
  keepClear?: boolean;
  x?: number; y?: number; size?: number;
  exitAt?: number;
  /** a sweeping edge (px from the left) that clears shapes as it passes, for a carrier wipe */
  clearX?: number;
}> = ({ mode = "pile", items, times, start, until, avoid = [0.15, 0.3, 0.7, 0.4], seed = 3, exclude = [], pool, keepClear, x, y, size, exitAt, clearX }) => {
  const f = useCurrentFrame();
  const b = useBrand();
  const m = useMotion();
  const L = useLayout();
  const beat = useBeat();
  const sc = useScene();
  const fps = m.fps;
  const s0 = start ?? sc.enter;
  if (mode === "swap") {
    const list = (items ?? b.shapes.map((s, i) => ({ shape: s.name, color: b.shapeColors()[i % Math.max(1, b.shapeColors().length)] }))) as { shape: string; color?: string }[];
    const ts = times ?? (beat.has ? beat.between(s0, until ?? sc.dur).slice(0, list.length) : list.map((_, i) => s0 + i * m.dur("slow")));
    const S = size ?? 300 * L.unit;
    const out = exitAt != null ? prog(f, exitAt, exitAt + 0.28 * fps, m.ease("exit")) : 0;
    return (
      <>
        {list.map((it, i) => {
          const a = ts[i], z = ts[i + 1] ?? 1e9;
          if (a == null || f < a - 0.08 * fps || f >= z) return null;
          const q = prog(f, a - 0.08 * fps, a + 0.14 * fps, m.ease("drop"));
          const turn = i % 2 ? 1 : -1;
          return (
            <Shape key={i} name={it.shape} color={it.color} size={S}
              style={{ left: (x ?? L.cx) - S / 2, top: (y ?? L.h * 0.15) , transform: `translateY(${-90 * L.unit * (1 - q) - 560 * L.unit * out}px) scale(${mix(1.14, 1, q)}) rotate(${turn * mix(10, 2, q) + 20 * out}deg)` }} />
          );
        })}
      </>
    );
  }
  if (mode === "float") {
    const list = (items as Item[]) ?? autoItems(6, b, L.w, L.h, avoid, seed, exclude);
    return (
      <>
        {list.map((it, i) => {
          const t = f / fps;
          const e = m.enter(f, s0 + m.stagger(i, 120), "slow");
          return <Shape key={i} name={it.shape} color={it.color} size={it.size} style={{ left: it.x - it.size / 2, top: it.y - it.size / 2 + Math.sin(t * 1.3 + i) * 10 * L.unit, opacity: e, transform: `rotate(${it.r + Math.sin(t * 0.9 + i * 2) * 3}deg) scale(${mix(0.9, 1, e)})` }} />;
        })}
      </>
    );
  }
  // pile
  const end = until ?? sc.dur;
  const ts = times ?? (beat.has ? buildTimes(s0, end, beat.period, beat.beats) : Array.from({ length: 24 }, (_, i) => s0 + i * m.dur("micro")));
  const list = (items as Item[]) ?? autoItems(ts.length, b, L.w, L.h, avoid, seed, exclude, pool, keepClear);
  return (
    <>
      {list.map((it, i) => {
        const at = ts[i];
        if (at == null || f < at - 0.12 * fps) return null;
        const q = prog(f, at - 0.12 * fps, at + 0.14 * fps, m.ease("drop"));
        const over = clearX == null ? 0 : Math.max(0, it.x - (clearX + (i % 5) * 26 * L.unit));
        return (
          <Shape key={i} name={it.shape} color={it.color} size={it.size}
            style={{ left: it.x - it.size / 2, top: it.y - it.size / 2, transform: `translate(${-over}px, ${-0.3 * it.size * (1 - q) + over * 0.06 * ((i % 3) - 1)}px) rotate(${mix(i % 2 ? 12 : -12, it.r, q) - over * 0.05}deg) scale(${mix(1.14, 1, q)})` }} />
        );
      })}
    </>
  );
};
