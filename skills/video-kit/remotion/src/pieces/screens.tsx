/**
 * Screen pieces: real product screens inside frames.
 *
 * Device       a screenshot inside a laptop, phone or browser frame. If brand.devices[kind] exists, the frame is the
 *              brand's own drawing (an SVG shape with a screen rect in its viewBox units), with the paper edge when the
 *              texture is paper. Otherwise a clean frame drawn in brand colours.
 *              props: kind (laptop | phone | browser), size (frame width px), color, solid, fill, media | screen, scroll,
 *                     mediaWidth, mediaOffset                                       Used in: launch, feature, explainer, reel
 * ScrollPage   a long page scrolls slowly inside its frame. props: src, width, from, to, at, dur, offset
 *                                                                                   Used in: feature, explainer
 * CardFlip     a card or screen turns over to show the next thing. props: at, dur, front, back, perspective
 *                                                                                   Used in: launch, feature
 * PushIn       the camera moves gently closer so nothing is ever still. props: from, to, start, end, origin, children
 *                                                                                   Used in: all
 * UICard       a floating card holding a screenshot crop or any children, brand radius and surface.  Used in: launch, feature
 */
import React from "react";
import { Img, useCurrentFrame } from "remotion";
import { useBrand, withAlpha } from "../lib/brand";
import { mix, prog, useMotion, useScene } from "../lib/motion";
import { useLayout } from "../lib/layout";
import { shapeUri, src, useSvg } from "../lib/assets";
import { Marks } from "./draw";
import type { DrawSpec } from "./draw";

export type ScrollSpec = { from?: number; to: number; at?: number; dur?: number };

/** Focus: { x, y, w, h } as fractions (0..1) of the screenshot. The region's width fills the frame it sits in (the
 *  screenshot is scaled up and cropped to it), so the relevant part of a UI is big and readable. */
export type Focus = { x: number; y: number; w: number; h?: number };

export const ScrollPage: React.FC<{ src: string; width: number; from?: number; to?: number; at?: number; dur?: number; offset?: [number, number]; height?: number; focus?: Focus }> = ({ src: s, width, from = 0, to = 0, at, dur, offset = [0, 0], height, focus }) => {
  const f = useCurrentFrame();
  const m = useMotion();
  const sc = useScene();
  const a = at ?? sc.enter;
  const d = dur ?? sc.dur - a;
  const y = mix(from, to, prog(f, a, a + d, m.ease("move")));
  if (focus) {
    // translate percentages are relative to the image itself, so the crop works without knowing its pixel size
    return <Img src={src(s)} style={{ position: "absolute", left: offset[0], top: offset[1], width: width / Math.max(0.05, focus.w), transform: `translate(${-focus.x * 100}%, ${-focus.y * 100}%) translateY(${-y}px)` }} />;
  }
  return <Img src={src(s)} style={{ position: "absolute", left: offset[0], top: offset[1], width, height, transform: `translateY(${-y}px)` }} />;
};

const ScreenFill: React.FC<{ media?: string; screen?: React.ReactNode; w: number; scroll?: ScrollSpec; mediaWidth?: number; mediaOffset?: [number, number]; focus?: Focus }> = ({ media, screen, w, scroll, mediaWidth, mediaOffset, focus }) => {
  if (screen) return <>{screen}</>;
  if (!media) return null;
  return <ScrollPage src={media} width={mediaWidth ?? w} from={scroll?.from ?? 0} to={scroll?.to ?? 0} at={scroll?.at} dur={scroll?.dur} offset={mediaOffset} focus={focus} />;
};

/**
 * Device width (px) that fills the free area: the frame minus `top` px reserved above (a headline band), with `fill`
 * of the free width or height, whichever binds first. Brand-drawn frames are about square.
 */
export function fitDevice(kind: string, w: number, h: number, top = 0, fill = 0.9, branded = false) {
  const ratio = branded ? 1 : kind === "phone" ? 2.05 : kind === "browser" ? 0.66 : 0.56; // height / width
  const freeH = Math.max(h * 0.3, h - top);
  return Math.min(w * fill, (freeH * fill) / ratio);
}
/** `size` given as a fraction (<= 1): that share of the frame HEIGHT for the device's height. */
export function deviceSizeFrom(size: number | undefined, kind: string, unit: number, h: number, branded = false) {
  if (size == null) return undefined;
  if (size <= 1) return (size * h) / (branded ? 1 : kind === "phone" ? 2.05 : kind === "browser" ? 0.66 : 0.56);
  return size * unit;
}

export const Device: React.FC<{
  kind?: "laptop" | "phone" | "browser";
  size: number;
  color?: string;
  solid?: string;
  fill?: string;
  media?: string;
  screen?: React.ReactNode;
  scroll?: ScrollSpec;
  mediaWidth?: number;
  mediaOffset?: [number, number];
  style?: React.CSSProperties;
  url?: string;
  focus?: Focus;
  /** strokes drawn on the screen: regions as fractions (0..1) of the visible screen */
  marks?: DrawSpec[];
}> = ({ kind = "laptop", size, color, solid, fill, media, screen, scroll, mediaWidth, mediaOffset, style, url, focus, marks }) => {
  const b = useBrand();
  const frame = b.devices[kind];
  const svg = useSvg(frame?.shape);
  const has = !!(media || screen);
  if (frame) {
    if (!svg) return null;
    const [x, y, w, h] = svg.viewBox;
    const pad = b.paper ? 0.0273 * w : 0;
    const k = size / (w + 2 * pad);
    const H = (h + 2 * pad) * k;
    const [rx, ry, rw, rh] = frame.screen;
    const g = 0.012 * size;
    const sw = rw * k + 2 * g;
    const box = { left: (rx - (x - pad)) * k - g, top: (ry - (y - pad)) * k - g, width: sw, height: rh * k + 2 * g };
    const col = b.color(color ?? "fg");
    return (
      <div style={{ position: "absolute", width: size, height: H, left: -size / 2, top: -H / 2, ...style }}>
        <div style={{ position: "absolute", overflow: "hidden", background: fill ? b.color(fill) : undefined, borderRadius: (frame.radius ?? 0.02) * size, ...box }}>
          <ScreenFill media={media} screen={screen} w={sw} scroll={scroll} mediaWidth={mediaWidth} mediaOffset={mediaOffset} focus={focus} />
          {marks ? <Marks items={marks} w={box.width} h={box.height} /> : null}
        </div>
        {has && <Img src={shapeUri(svg, b.color(solid ?? color ?? "fg"), { paper: b.paper, grain: false })} style={{ position: "absolute", width: size, height: H, left: 0, top: 0 }} />}
        <Img src={shapeUri(svg, col, { paper: b.paper })} style={{ position: "absolute", width: size, height: H, left: 0, top: 0 }} />
      </div>
    );
  }
  // Clean frames in brand colours.
  const col = b.color(color ?? "fg");
  const r = b.radius;
  if (kind === "phone") {
    const W = size, H = size * 2.05, bez = size * 0.035;
    return (
      <div style={{ position: "absolute", width: W, height: H, left: -W / 2, top: -H / 2, borderRadius: W * 0.16, background: col, padding: bez, boxSizing: "border-box", ...style }}>
        <div style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden", borderRadius: W * 0.13, background: fill ? b.color(fill) : "#fff" }}>
          <ScreenFill media={media} screen={screen} w={W - 2 * bez} scroll={scroll} mediaWidth={mediaWidth} mediaOffset={mediaOffset} focus={focus} />
          {marks ? <Marks items={marks} w={W - 2 * bez} h={H - 2 * bez} /> : null}
          <div style={{ position: "absolute", top: W * 0.03, left: "50%", width: W * 0.3, height: W * 0.085, marginLeft: -W * 0.15, borderRadius: 99, background: col }} />
        </div>
      </div>
    );
  }
  if (kind === "browser") {
    const W = size, bar = Math.max(28, size * 0.035), H = W * 0.625 + bar;
    const surface = b.color(fill ?? "surface", "#ffffff");
    return (
      <div style={{ position: "absolute", width: W, height: H, left: -W / 2, top: -H / 2, borderRadius: r, overflow: "hidden", background: surface, boxShadow: `0 0 0 ${Math.max(1, size / 900)}px ${withAlpha(col, 0.14)}, 0 ${size * 0.03}px ${size * 0.08}px ${withAlpha(col, 0.12)}`, ...style }}>
        <div style={{ height: bar, display: "flex", alignItems: "center", gap: bar * 0.25, padding: `0 ${bar * 0.5}px`, borderBottom: `1px solid ${withAlpha(col, 0.1)}` }}>
          {[0, 1, 2].map((i) => <div key={i} style={{ width: bar * 0.3, height: bar * 0.3, borderRadius: 99, background: withAlpha(col, 0.18) }} />)}
          {url ? <div style={{ marginLeft: bar * 0.6, height: bar * 0.56, flex: "0 1 40%", borderRadius: 99, background: withAlpha(col, 0.06), fontFamily: b.family("body"), fontSize: bar * 0.32, color: withAlpha(col, 0.55), display: "flex", alignItems: "center", paddingLeft: bar * 0.4 }}>{url}</div> : null}
        </div>
        <div style={{ position: "relative", width: W, height: H - bar, overflow: "hidden" }}>
          <ScreenFill media={media} screen={screen} w={W} scroll={scroll} mediaWidth={mediaWidth} mediaOffset={mediaOffset} focus={focus} />
          {marks ? <Marks items={marks} w={W} h={H - bar} /> : null}
        </div>
      </div>
    );
  }
  // laptop: screen with bezel, thin base
  const sw = size * 0.8, sh = sw * 0.625, bez = size * 0.016, baseH = size * 0.028;
  const H = sh + 2 * bez + baseH;
  return (
    <div style={{ position: "absolute", width: size, height: H, left: -size / 2, top: -H / 2, ...style }}>
      <div style={{ position: "absolute", left: (size - sw) / 2 - bez, top: 0, width: sw + 2 * bez, height: sh + 2 * bez, borderRadius: size * 0.018, background: col, padding: bez, boxSizing: "border-box" }}>
        <div style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden", borderRadius: size * 0.006, background: fill ? b.color(fill) : "#fff" }}>
          <ScreenFill media={media} screen={screen} w={sw} scroll={scroll} mediaWidth={mediaWidth} mediaOffset={mediaOffset} focus={focus} />
          {marks ? <Marks items={marks} w={sw} h={sh} /> : null}
        </div>
      </div>
      <div style={{ position: "absolute", left: 0, top: sh + 2 * bez, width: size, height: baseH, background: col, borderRadius: `0 0 ${size * 0.03}px ${size * 0.03}px`, opacity: 0.92 }} />
    </div>
  );
};

/** Height of a clean device frame of width `size` (brand-drawn frames: about square). */
export const deviceHeight = (kind: string, size: number, branded = false) =>
  branded ? size : kind === "phone" ? size * 2.05 : kind === "browser" ? size * 0.625 + Math.max(28, size * 0.035) : size * 0.56;

/**
 * Where a device's screen sits, relative to the device's centre, for a frame of width `size`:
 * { dx, dy, sw, sh } in px. Brand-drawn frames need the frame SVG's viewBox (from useSvg).
 */
export function screenGeom(kind: string, size: number, frame?: { screen: [number, number, number, number] }, viewBox?: [number, number, number, number], paper = false) {
  if (frame && viewBox) {
    const [x, y, w, h] = viewBox;
    const pad = paper ? 0.0273 * w : 0;
    const k = size / (w + 2 * pad);
    const H = (h + 2 * pad) * k;
    const [rx, ry, rw, rh] = frame.screen;
    const g = 0.012 * size;
    const left = (rx - (x - pad)) * k - g, top = (ry - (y - pad)) * k - g;
    const sw = rw * k + 2 * g, sh = rh * k + 2 * g;
    return { dx: left + sw / 2 - size / 2, dy: top + sh / 2 - H / 2, sw, sh };
  }
  if (kind === "phone") {
    const bez = size * 0.035;
    return { dx: 0, dy: 0, sw: size - 2 * bez, sh: size * 2.05 - 2 * bez };
  }
  if (kind === "browser") {
    const bar = Math.max(28, size * 0.035);
    const H = size * 0.625 + bar;
    return { dx: 0, dy: bar / 2, sw: size, sh: H - bar };
  }
  const sw = size * 0.8, sh = sw * 0.625, bez = size * 0.016, baseH = size * 0.028;
  const H = sh + 2 * bez + baseH;
  return { dx: 0, dy: bez + sh / 2 - H / 2, sw, sh };
}

export const CardFlip: React.FC<{ at: number; dur?: number; front: React.ReactNode; back: React.ReactNode; perspective?: number; style?: React.CSSProperties }> = ({ at, dur, front, back, perspective = 3200, style }) => {
  const f = useCurrentFrame();
  const m = useMotion();
  const d = dur ?? m.dur("slow");
  const flip = prog(f, at - d / 2, at + d / 2, m.ease("move")) * 180;
  const showFront = flip < 90;
  return (
    <div style={{ position: "absolute", perspective, ...style }}>
      <div style={{ transform: `rotateY(${showFront ? flip : flip - 180}deg) scale(${1 - 0.06 * Math.sin((flip / 180) * Math.PI)})` }}>{showFront ? front : back}</div>
    </div>
  );
};

export const PushIn: React.FC<{ from?: number; to?: number; start?: number; end?: number; origin?: string; children: React.ReactNode; style?: React.CSSProperties }> = ({ from = 1, to = 1.05, start = 0, end, origin = "50% 50%", children, style }) => {
  const f = useCurrentFrame();
  const sc = useScene();
  const s = mix(from, to, prog(f, start, end ?? sc.dur));
  return <div style={{ position: "absolute", inset: 0, transformOrigin: origin, transform: `scale(${s})`, ...style }}>{children}</div>;
};

/** crop: [x, y, w, h] as fractions (0..1) of the screenshot (the region fills the card's width), or the older
 *  [left px, top px, rendered image width px]. */
export const UICard: React.FC<{ media?: string; width: number; height: number; crop?: number[]; children?: React.ReactNode; style?: React.CSSProperties; surface?: string; marks?: DrawSpec[] }> = ({ media, width, height, crop, children, style, surface, marks }) => {
  const frac = !!crop && crop.length >= 3 && crop.every((v) => v >= 0 && v <= 1);
  const b = useBrand();
  const fg = b.fg();
  return (
    <div style={{ position: "absolute", width, height, borderRadius: b.radius * 1.4, overflow: "hidden", background: b.color(surface ?? "surface", "#ffffff"), boxShadow: `0 0 0 1px ${withAlpha(fg, 0.08)}, 0 ${width * 0.04}px ${width * 0.1}px ${withAlpha(fg, 0.1)}`, ...style }}>
      {media && frac ? <ScrollPage src={media} width={width} focus={{ x: crop![0], y: crop![1], w: crop![2], h: crop![3] }} /> : null}
      {media && !frac ? <Img src={src(media)} style={{ position: "absolute", left: -(crop?.[0] ?? 0), top: -(crop?.[1] ?? 0), width: crop?.[2] ?? width }} /> : null}
      {children}
      {marks ? <Marks items={marks} w={width} h={height} /> : null}
    </div>
  );
};
