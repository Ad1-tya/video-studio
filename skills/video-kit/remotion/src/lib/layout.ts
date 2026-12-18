// Layout: safe areas per ratio and a type scale relative to the frame, so one scene works in 16:9, 4:5 and 9:16.
import { useVideoConfig } from "remotion";
import { useBrand } from "./brand";

export type Ratio = "16x9" | "9x16" | "4x5" | "1x1";

export function ratioOf(w: number, h: number): Ratio {
  const r = w / h;
  if (r > 1.3) return "16x9";
  if (r > 0.95) return "1x1";
  if (r > 0.7) return "4x5";
  return "9x16";
}

const SAFE: Record<Ratio, { x: number; y: number }> = {
  "16x9": { x: 0.0625, y: 0.07 },
  "1x1": { x: 0.07, y: 0.07 },
  "4x5": { x: 0.07, y: 0.06 },
  "9x16": { x: 0.08, y: 0.11 }, // room for platform UI at top and bottom
};

// Fallback sizes at 1080 px on the short side, used when the brand has no type_scale entry.
const TYPE: Record<string, number> = { display: 150, headline: 104, title: 80, body: 44, caption: 34, small: 26, name: 56 };
// Floors for video: brand type scales usually come from a website (an H1 of 68 px), which reads tiny in a film watched
// on a phone. A named size never goes below these (px at 1080): headline >= 7 % of the short side, display >= 11 %.
const FLOOR: Record<string, number> = { display: 120, "display xl": 140, headline: 76, h1: 76, title: 64, body: 40, lead: 40, caption: 32, small: 26, name: 48, label: 26 };

export function useLayout() {
  const { width: w, height: h } = useVideoConfig();
  const b = useBrand();
  const ratio = ratioOf(w, h);
  const unit = Math.min(w, h) / 1080; // 1 at 1080p, both orientations
  const vertical = ratio === "9x16" || ratio === "4x5";
  const safe = { x: SAFE[ratio].x * w, y: SAFE[ratio].y * h };
  /** Font size in px for a type-scale name ("display", "headline", ...) or a number at 1080p. */
  const type = (name: string | number) => {
    if (typeof name === "number") return name * unit;
    const key = name.toLowerCase();
    const s = Math.max(b.scale(name)?.size ?? TYPE[key] ?? TYPE.headline, FLOOR[key] ?? 0);
    return s * unit * (vertical && key === "display" ? 0.8 : 1);
  };
  const weight = (name: string) => b.scale(name)?.weight ?? 500;
  const tracking = (name: string) => {
    const t = b.scale(name)?.tracking;
    return t == null ? "-0.02em" : `${t}em`;
  };
  /** Scale a number given at 1920x1080 to this frame (x by width, y by height). */
  const sx = (v: number) => (v / 1920) * w;
  const sy = (v: number) => (v / 1080) * h;
  return { w, h, ratio, unit, vertical, safe, type, weight, tracking, sx, sy, cx: w / 2, cy: h / 2 };
}
