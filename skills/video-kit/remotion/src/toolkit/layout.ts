// Scene toolkit, layout guards: the safe area and the smallest type and subject a video frame can carry.
import { useLayout } from "../lib/layout";
import type { Rect } from "./handoff";

export function useGuards() {
  const L = useLayout();
  const short = Math.min(L.w, L.h);
  const safe: Rect = { x: L.safe.x, y: L.safe.y, w: L.w - 2 * L.safe.x, h: L.h - 2 * L.safe.y };
  /** smallest font sizes in px for this frame */
  const minType = { headline: 0.07 * short, body: 40 * L.unit, small: 26 * L.unit };
  return {
    w: L.w, h: L.h, cx: L.cx, cy: L.cy, unit: L.unit, ratio: L.ratio, vertical: L.vertical,
    /** the area text and subjects must stay inside */
    safe, minType,
    /** px for a type-scale name or a px-at-1080 number, never below a floor: type("headline"), type(30, "body") */
    type: (name: string | number, floor: keyof typeof minType = "small") => Math.max(L.type(name), minType[floor]),
    /** a subject's size, never below a share of the frame's short side (the hero reads at 45 %) */
    subject: (size: number, share = 0.45) => Math.max(size, share * short),
    /** move (and if needed shrink) a rect so it sits inside the safe area */
    inSafe: (r: Rect): Rect => {
      const k = Math.min(1, safe.w / r.w, safe.h / r.h);
      const w = r.w * k, h = r.h * k;
      return { ...r, w, h, x: Math.min(Math.max(r.x, safe.x), safe.x + safe.w - w), y: Math.min(Math.max(r.y, safe.y), safe.y + safe.h - h) };
    },
    /** the largest w:h box centred in `box` (default the safe area); "cover" fills it instead */
    fit: (w: number, h: number, box: Rect = safe, mode: "contain" | "cover" = "contain"): Rect => {
      const k = mode === "contain" ? Math.min(box.w / w, box.h / h) : Math.max(box.w / w, box.h / h);
      return { x: box.x + (box.w - w * k) / 2, y: box.y + (box.h - h * k) / 2, w: w * k, h: h * k };
    },
    /** n equal columns across `box` */
    cols: (n: number, gap = 0, box: Rect = safe): Rect[] => {
      const w = (box.w - gap * (n - 1)) / n;
      return Array.from({ length: n }, (_, i) => ({ x: box.x + i * (w + gap), y: box.y, w, h: box.h }));
    },
    /** scale a number drawn for 1920x1080 to this frame */
    sx: L.sx, sy: L.sy,
  };
}
