/**
 * Continuity layer: objects that live ABOVE the scenes and carry across cuts (video.json `carry`).
 * An object keeps its identity while scenes change under it: the laptop that survives a sweep, grows, and its screen
 * fills the frame; a word that stays put while the background flips; a shape that drops in one shot and is still
 * there in the next.
 *
 * carry: [{ id, kind: shape | device | word | image,
 *           shape (brand shape name) | device (laptop | phone | browser) | text | src,
 *           color, fill (screen fill colour), solid, media (screen image), size (px at 1080: width of the shape, device
 *           or image; font size for a word), font (role), weight, z,
 *           keys: [{ t (global frame), x, y (centre, 1920x1080 reference), scale, rotate, opacity,
 *                    ease (token name or bezier; how it moves INTO this key, default "move"),
 *                    fill: true (device: grow so the screen covers the frame), media (screen image from here on),
 *                    rock (deg, a damped wobble after this key), color (from this key on) }] }]
 * Before the first key and after the last the object is not drawn (add a key with the same values to hold).
 * Used by: launch, reel, feature. Built by shots-to-video from shot-level `carry` fields.
 */
import React from "react";
import { Img, useCurrentFrame } from "remotion";
import { useBrand } from "../lib/brand";
import { mix, prog, useMotion } from "../lib/motion";
import { useLayout } from "../lib/layout";
import { src as srcOf, useSvg } from "../lib/assets";
import { Device, screenGeom } from "./screens";
import { Shape } from "./objects";

export type CarryKey = { t: number; color?: string; frameColor?: string; x?: number; y?: number; scale?: number; rotate?: number; opacity?: number; ease?: string | number[]; fill?: boolean; media?: string; rock?: number };
export type CarryObj = {
  id: string; kind: "shape" | "device" | "word" | "image"; shape?: string; device?: "laptop" | "phone" | "browser"; text?: string; src?: string;
  color?: string; fill?: string; solid?: string; media?: string; mediaWidth?: number; size?: number; font?: string; weight?: number; z?: number; keys: CarryKey[];
};

type State = { X: number; Y: number; scale: number; rotate: number; opacity: number };

const CarryItem: React.FC<{ o: CarryObj }> = ({ o }) => {
  const f = useCurrentFrame();
  const b = useBrand();
  const m = useMotion();
  const L = useLayout();
  const kind = o.device ?? "laptop";
  const frame = o.kind === "device" ? b.devices[kind] : undefined;
  const svg = useSvg(frame?.shape);
  const keys = [...(o.keys ?? [])].sort((a, c) => a.t - c.t);
  if (!keys.length || f < keys[0].t || f > keys[keys.length - 1].t) return null;
  const S = (o.size ?? (o.kind === "word" ? 120 : 400)) * L.unit;

  // resolve every key to absolute px, filling missing values from the key before
  const geom = o.kind === "device" ? screenGeom(kind, S, frame, svg?.viewBox, b.paper) : null;
  const states: State[] = [];
  let last: State = { X: L.cx, Y: L.cy, scale: 1, rotate: 0, opacity: 1 };
  for (const k of keys) {
    let st: State = {
      X: k.x != null ? L.sx(k.x) : last.X,
      Y: k.y != null ? L.sy(k.y) : last.Y,
      scale: k.scale ?? last.scale,
      rotate: k.rotate ?? last.rotate,
      opacity: k.opacity ?? last.opacity,
    };
    if (k.fill && geom) {
      const sc = Math.max(L.w / geom.sw, L.h / geom.sh) * 1.01;
      st = { X: L.cx - geom.dx * sc, Y: L.cy - geom.dy * sc, scale: sc, rotate: 0, opacity: 1 };
    }
    states.push(st);
    last = st;
  }
  let i = 0;
  while (i < keys.length - 1 && f >= keys[i + 1].t) i++;
  const a = states[i], z = states[Math.min(i + 1, states.length - 1)];
  const kb = keys[Math.min(i + 1, keys.length - 1)];
  const q = i + 1 < keys.length ? prog(f, keys[i].t, kb.t, m.ease(kb.ease ?? "move")) : 1;
  const cur: State = { X: mix(a.X, z.X, q), Y: mix(a.Y, z.Y, q), scale: mix(a.scale, z.scale, q), rotate: mix(a.rotate, z.rotate, q), opacity: mix(a.opacity, z.opacity, q) };
  // a damped wobble after a key that asks for it (a landing object rocking to rest)
  const rk = keys[i];
  if (rk.rock && f >= rk.t) {
    const t = (f - rk.t) / m.fps;
    cur.rotate += Math.exp(-3 * t) * Math.sin(t * 11) * rk.rock;
  }
  let media = o.media;
  let color = o.color;
  for (const k of keys) {
    if (k.media && f >= k.t) media = k.media;
    if (k.color && f >= k.t) color = k.color;
  }

  let body: React.ReactNode = null;
  if (o.kind === "device") {
    body = <Device kind={kind} size={S} color={color} solid={o.solid} fill={o.fill ?? "#ffffff"} media={media} mediaWidth={o.mediaWidth ? o.mediaWidth * L.unit : geom?.sw} />;
  } else if (o.kind === "shape" && o.shape) {
    body = <Shape name={o.shape} color={color} size={S} style={{ left: -S / 2, top: -S / 2 }} />;
  } else if (o.kind === "image" && (o.src ?? media)) {
    body = <Img src={srcOf(o.src ?? media)} style={{ position: "absolute", width: S, left: -S / 2, top: -S / 2 }} />;
  } else if (o.kind === "word") {
    body = (
      <div style={{ position: "absolute", left: 0, top: 0, transform: "translate(-50%, -50%)", whiteSpace: "nowrap", fontFamily: b.family(o.font ?? "display"), fontWeight: o.weight ?? L.weight("display"), fontSize: S, letterSpacing: L.tracking("display"), color: b.color(color ?? "fg") }}>
        {o.text}
      </div>
    );
  }
  return (
    <div style={{ position: "absolute", left: cur.X, top: cur.Y, zIndex: o.z, opacity: cur.opacity, transform: `rotate(${cur.rotate}deg) scale(${cur.scale})` }}>
      {body}
    </div>
  );
};

export const CarryLayer: React.FC<{ items?: CarryObj[] }> = ({ items }) => {
  if (!items?.length) return null;
  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      {[...items].sort((a, c) => (a.z ?? 0) - (c.z ?? 0)).map((o) => <CarryItem key={o.id} o={o} />)}
    </div>
  );
};
