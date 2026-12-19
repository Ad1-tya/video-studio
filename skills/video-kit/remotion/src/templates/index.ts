/**
 * Templates: one per video type. A template is a map of scene ids to scene components plus a default shot-list
 * generator, defaultShots(script, brand, beats), that the director starts from and then edits.
 * Scene lookup order: the project's custom scenes (@project), then the template's map, then the shared scenes.
 */
import { scenes as custom } from "@project";
import type { BrandJson } from "../lib/brand";
import type { SceneComponent } from "../types";
import { sharedScenes as baseScenes } from "./scenes";
import { moveScenes } from "./scenes-moves";
import { Timeline } from "./timeline";
import { KitSheet } from "./kit-sheet";
// "timeline" plays data shots (board.json); "__kit-sheet" is the kit sheet still (scripts/kit-sheet.mjs)
const sharedScenes = { ...baseScenes, ...moveScenes, timeline: Timeline, "__kit-sheet": KitSheet } as Record<string, SceneComponent>;
import { talkingHead, defaultShots as talkingHeadShots } from "./talking-head";

export type ScriptBeat = { id: number; start: number; end: number; onScreen?: string; visual?: string; voice?: string; sound?: string; scene?: string; story?: string; media?: string };
export type Script = { beats: ScriptBeat[]; ratio?: string; title?: string };
export type Beats = { bpm?: number; beats?: number[]; bars?: number[]; hits?: number[]; end_hit_s?: number };
export type Shot = {
  id: number; scene: string; beats?: number; start_s?: number; end_s?: number; text?: string; media?: string; props?: Record<string, unknown>;
  in?: { type: string; on?: string; ms?: number; props?: Record<string, unknown> }; type?: { reveal?: string; stagger_ms?: number };
  camera?: { push?: number }; sound?: string[]; note?: string;
};
export type Shots = { fps: number; ratio: string; template: string; shots: Shot[] };

type Template = { scenes: Record<string, SceneComponent>; order: (i: number, n: number, brand: BrandJson) => string; defaultShots: (script: Script, brand: BrandJson, beats?: Beats) => Shots };

const countBeats = (b: Beats | undefined, s: number, e: number) => (b?.beats ?? []).filter((x) => x >= s - 0.01 && x < e - 0.01).length || undefined;

function make(name: string, order: Template["order"], extra: Record<string, SceneComponent> = {}): Template {
  const t: Template = {
    scenes: { ...sharedScenes, ...extra },
    order,
    defaultShots: (script, brand, beats) => {
      const tk = brand.motion_tokens ?? {};
      const n = script.beats.length;
      return {
        fps: 30,
        ratio: script.ratio ?? "16x9",
        template: name,
        shots: script.beats.map((sb, i) => {
          const scene = sb.scene ?? order(i, n, brand);
          const cut = i === 0 ? undefined : scene === "end-card" ? { type: "cut" } : { type: (tk.transition as string) ?? "wipe-linear", ms: (tk.dur_ms as Record<string, number> | undefined)?.base ?? 450 };
          return {
            id: sb.id,
            scene,
            beats: countBeats(beats, sb.start, sb.end),
            start_s: sb.start,
            end_s: sb.end,
            text: sb.onScreen,
            media: sb.media,
            props: {},
            in: cut,
            type: { reveal: (tk.type_reveal as string) ?? "mask-up", stagger_ms: (tk.stagger_ms as number) ?? 60 },
            camera: scene === "device" ? { push: 1.04 } : undefined,
            note: sb.visual,
          } as Shot;
        }),
      };
    },
  };
  return t;
}

// Neutral scaffolds: they only say which kind of shot goes where. The opening move, the hero moment and the way the
// name lands are the director's choice for this brand (moves in pieces.md, or one custom scene), never a default.
const ending = (i: number, n: number, _b: BrandJson) => (i === n - 1 ? "end-card" : null);

export const templates: Record<string, Template> = {
  // hook -> problem or claim -> product moments -> proof or people -> name -> end card
  launch: make("launch", (i, n, b) => ending(i, n, b) ?? (i === 0 ? "statement" : i % 2 ? "statement" : "device")),
  // question -> one product moment -> result -> end card
  feature: make("feature", (i, n, b) => ending(i, n, b) ?? (i === 0 ? "statement" : i === n - 2 ? "number" : "device")),
  // steps as scenes, voiceover-led
  explainer: make("explainer", (i, n, b) => ending(i, n, b) ?? (i === 0 ? "statement" : "step")),
  // quote reveal, person, one number, logo
  testimonial: make("testimonial", (i, n, b) => ending(i, n, b) ?? (i === 0 ? "quote" : i === 1 ? "team" : "number")),
  // music-led, 3-5 beats, vertical first
  reel: make("reel", (i, n, b) => ending(i, n, b) ?? (i === 0 ? "statement" : i % 2 ? "device" : "statement")),
  "talking-head": { ...make("talking-head", (i, n) => (i === n - 1 ? "end-card" : "presenter"), talkingHead), defaultShots: (s, b) => talkingHeadShots(s, b) as unknown as Shots },
};

/** True when the project's own custom scenes have this one. */
export const isCustom = (scene: string) => !!(custom as Record<string, SceneComponent>)[scene];

export function resolveScene(template: string, scene: string): SceneComponent | undefined {
  return (custom as Record<string, SceneComponent>)[scene] ?? templates[template]?.scenes[scene] ?? (sharedScenes as Record<string, SceneComponent>)[scene] ?? talkingHead[scene];
}

export const defaultShots = (template: string, script: Script, brand: BrandJson, beats?: Beats) => (templates[template] ?? templates.launch).defaultShots(script, brand, beats);
