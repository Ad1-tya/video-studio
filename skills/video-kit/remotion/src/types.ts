// video.json: the engine's whole input. See video-kit/ARCHITECTURE.md -> "video.json".
import type React from "react";
import type { BrandJson } from "./lib/brand";
import type { TransitionSpec } from "./pieces/transitions";

export type SceneSpec = {
  id: number | string;
  scene: string;
  /** stock scene drawn until a custom `scene` exists in P/custom */
  fallback?: string;
  from: number;
  dur: number;
  props?: Record<string, any>;
  in?: TransitionSpec;
  type?: Record<string, any>;
  camera?: { push?: number; origin?: string; drift?: [number, number] };
  /** strokes drawn over the scene (pieces/draw.tsx) */
  draw?: import("./pieces/draw").DrawSpec[];
  /** shared elements on the cuts into (`in`) and out of (`out`) this scene: { id, x, y, w, h, r, rotate, color } */
  handoff?: { in?: Record<string, any>[]; out?: Record<string, any>[] };
  /** the shot's editable text fields (toolkit useText / FitText): { <field>: { value, role, max_chars, hard_max_chars, max_lines, box_px?, size_px? } } */
  text?: Record<string, Record<string, any>>;
  /** hash of the custom scene's source, so its cached segment is redone when the file changes */
  src?: string;
};

export type VideoProps = {
  fps: number;
  width: number;
  height: number;
  duration: number;
  brand: BrandJson;
  template: string;
  scenes: SceneSpec[];
  beats?: { beats?: number[]; bars?: number[]; hits?: number[] };
  audio?: { src?: string; volume?: number } | null;
  sfx?: { t: number; kind: string }[];
  quality?: "preview" | "final";
  /** objects that carry across cuts, drawn above the scenes (pieces/carry.tsx) */
  carry?: import("./pieces/carry").CarryObj[];
  /** On-screen text rules, e.g. { noPeriods: true }. */
  text?: { noPeriods?: boolean };
  /** dailies only: burn each shot's number into the corner (render.mjs --stills --labels) */
  labels?: boolean;
};

/** Every scene component gets these. `brand` is the resolved brand API (same as useBrand()). */
export type SceneProps<P = Record<string, any>> = {
  brand: import("./lib/brand").BrandApi;
  props: P;
  dur: number;
  enter: number;
  spec: SceneSpec;
};
export type SceneComponent = React.FC<SceneProps<any>>;
