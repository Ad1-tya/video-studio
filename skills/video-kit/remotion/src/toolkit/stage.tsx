// Scene toolkit, places and the kit: the world of a shot and the parts in it, in the place's own coordinates.
// See remotion/TOOLKIT.md → "Places, the kit and the board". The maths is lib/keyframes.mjs (shared with the scripts).
import React, { createContext, useContext } from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import { kit as projectKit } from "@project";
import { useBrand } from "../lib/brand";
import { useScene } from "../lib/motion";
import { useShot } from "./core";
// @ts-ignore plain JS module shared with node
import * as KF from "../lib/keyframes.mjs";

export type Camera = { x: number; y: number; zoom: number };
export type Pose = { x: number; y: number; w?: number | null; scale?: number; rotate?: number; opacity?: number; state?: string; props?: Record<string, any> };
export type Layer = { id: string; part?: string; text?: string; box?: [number, number]; size?: number; align?: "left" | "center" | "right"; state?: string; props?: Record<string, any>; bind?: Record<string, string>; z?: number; keyframes?: (Partial<Pose> & { t: number; ease?: string })[]; behaviours?: Record<string, any>[]; hold?: boolean };
export type BoardShot = { place: { id: string; part: string | null; size: [number, number]; infinite?: boolean } | null; camera: (Partial<Camera> & { t: number; ease?: string })[]; layers: Layer[]; enter?: { kind: string; rect?: number[] } };

/** The kit parts of this project (custom/kit), by name. A part that failed to build is missing: draw a stand-in. */
export const kitParts = (): Record<string, React.FC<any>> => (projectKit ?? {}) as Record<string, React.FC<any>>;
export function usePart(name?: string | null): React.FC<any> | null {
  return name ? kitParts()[name] ?? null : null;
}

/** The board data of this shot (shots.json props.board), or null for a shot that has none. */
export function useBoardShot(): BoardShot | null {
  const sc = useScene() as any;
  return (sc?.board ?? null) as BoardShot | null;
}

/** The camera of this shot at the current frame, in the place's coordinates. */
export function useCamera(shot?: BoardShot | null): Camera {
  const s = useShot();
  const b = useBrand();
  const own = useBoardShot();
  const bs = shot ?? own;
  const size = bs?.place?.size ?? [s.w, s.h];
  const fallback = KF.defaultCamera(size, [s.w, s.h]);
  return KF.cameraAt(bs?.camera ?? [], s.frame / s.fps, b.tokens, fallback) as Camera;
}

/** A layer of this shot at the current frame: pose, rect (place px), state, props (behaviours applied). */
export function useLayer(id: string, shot?: BoardShot | null) {
  const s = useShot();
  const b = useBrand();
  const sc = useScene() as any;
  const own = useBoardShot();
  const bs = shot ?? own;
  const L = bs?.layers.find((l) => l.id === id);
  if (!L) return null;
  const meta = (L.part && (kitParts()[L.part] as any)?.kitMeta) || null;
  const texts = Object.fromEntries(Object.entries(sc.text ?? {}).map(([k, v]: [string, any]) => [k, String(v?.value ?? "")]));
  return KF.layerAt(L, s.frame / s.fps, { tokens: b.tokens, texts, natural: meta?.size ?? L.box ?? [400, 120] });
}

/**
 * The world in place coordinates, seen through a camera: children are positioned in place px and the whole thing is
 * scaled and moved so the camera's point sits at the frame's centre. Every place part wraps its drawing in this,
 * so all places move the same way.
 */
/** The frame a place is seen in (the composition's, or a kit sheet cell's). */
export const FrameSizeCtx = createContext<[number, number] | null>(null);
export const PlaceView: React.FC<{ camera?: Camera; size?: [number, number]; children?: React.ReactNode; style?: React.CSSProperties }> = ({ camera, size, children, style }) => {
  const vc = useVideoConfig();
  const [W, H] = useContext(FrameSizeCtx) ?? [vc.width, vc.height];
  const sz = size ?? [W, H];
  const cam = camera ?? (KF.defaultCamera(sz, [W, H]) as Camera);
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: W, height: H, overflow: "hidden" }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: sz[0], height: sz[1], transformOrigin: "0 0", transform: `translate(${W / 2}px, ${H / 2}px) scale(${cam.zoom}) translate(${-cam.x}px, ${-cam.y}px)`, ...style }}>
        {children}
      </div>
    </div>
  );
};

/** Place a part (or anything) in place px: centred on x, y, at width w (default its natural width) times scale. */
export const Placed: React.FC<{ x: number; y: number; natural: [number, number]; w?: number | null; scale?: number; rotate?: number; opacity?: number; z?: number; children?: React.ReactNode }> = ({ x, y, natural, w, scale = 1, rotate = 0, opacity = 1, z, children }) => {
  const s = ((w ?? natural[0]) / natural[0]) * scale;
  return (
    <div style={{ position: "absolute", left: x - natural[0] / 2, top: y - natural[1] / 2, width: natural[0], height: natural[1], transformOrigin: "50% 50%", transform: `scale(${s}) rotate(${rotate}deg)`, opacity, zIndex: z }}>
      {children}
    </div>
  );
};

/** What draws when a kit part is missing (it failed to build): a quiet block in the brand's secondary colour, the
 *  part's size, so the film still renders and the review sees exactly where. */
export const StandIn: React.FC<{ natural: [number, number] }> = ({ natural }) => {
  const b = useBrand();
  return <div style={{ width: natural[0], height: natural[1], borderRadius: b.radius, background: b.color("secondary", b.accent()), opacity: 0.55 }} />;
};

export { KF };
