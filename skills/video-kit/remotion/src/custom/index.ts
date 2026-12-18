// Project scenes. render.mjs points the `@project` alias at Projects/<slug>/custom when that folder exists;
// otherwise this empty registry is used. A project's custom/index.ts exports `scenes: Record<string, SceneComponent>`.
import type { SceneComponent } from "../types";
export const scenes: Record<string, SceneComponent> = {};
