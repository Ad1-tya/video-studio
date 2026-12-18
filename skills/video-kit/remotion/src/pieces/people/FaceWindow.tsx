/**
 * FaceWindow   the full-frame speaker shrinks into a small window and later grows back out: one smooth clip, eased
 *              (motion_tokens.ease.move, ~0.8 s), with a little motion blur while it moves. The window shows the brand
 *              background (never the room) and frames head and shoulders. Hide a cut between takes inside the move.
 *              props: window { x, y, w, h, r, k } (px at 1080; k = source scale inside the window, about h / 800),
 *                     face { x, y } (framing centre in the source, px at 1080; default 540, 960),
 *                     clipIn (bool: starts at full frame and shrinks), clipOut (local frame the grow-back starts),
 *                     clipMs (default motion_tokens.face_window.ms or 800), bg (window colour role, default accent),
 *                     pageBg (the scene's background role, so the full-frame end matches it),
 *                     src, dy, takes, push (same as Presenter, so the full-frame ends match it exactly)
 *                                                                                                Used in: talking head
 */
import React from "react";
import { hexToRgb, useBrand, withAlpha } from "../../lib/brand";

const mixHex = (a: string, c: string, k: number) => {
  const [r1, g1, b1] = hexToRgb(a), [r2, g2, b2] = hexToRgb(c);
  return `rgb(${Math.round(mix(r1, r2, k))},${Math.round(mix(g1, g2, k))},${Math.round(mix(b1, b2, k))})`;
};
import { mix, prog, useMotion } from "../../lib/motion";
import { useLayout } from "../../lib/layout";
import { PresenterVideo, pushAt, useGlobalTime } from "./Presenter";

export type WinRect = { x: number; y: number; w: number; h: number; r?: number; k?: number };
export type FaceWindowProps = {
  window: WinRect;
  face?: { x: number; y: number };
  clipIn?: boolean;
  clipOut?: number;
  clipMs?: number;
  bg?: string;
  pageBg?: string;
  src?: string;
  dy?: number;
  takes?: [number, number][];
  push?: number;
};

/** 0 = full frame, 1 = in the window, at local frame f. */
export function windowAmount(f: number, clipIn: boolean | undefined, clipOut: number | undefined, clip: number, ease: (x: number) => number) {
  const a = clipIn ? prog(f, 0, clip, ease) : 1;
  const b = clipOut == null ? 0 : prog(f, clipOut, clipOut + clip, ease);
  return { q: a * (1 - b), moving: (clipIn && f < clip) || (clipOut != null && f >= clipOut && f < clipOut + clip), ea: a, eb: b };
}

export const FaceWindow: React.FC<FaceWindowProps> = ({ window: win, face, clipIn, clipOut, clipMs, bg, pageBg, src, dy = 0, takes, push = 0.035 }) => {
  const b = useBrand();
  const m = useMotion();
  const L = useLayout();
  const { f, t } = useGlobalTime();
  const tk = (b.raw.motion_tokens ?? {}) as Record<string, any>;
  const clip = m.ms(clipMs ?? tk.face_window?.ms ?? 800);
  const { q, ea, eb } = windowAmount(f, clipIn, clipOut, clip, m.ease("move"));
  const u = L.unit;
  const W = { x: win.x * u, y: win.y * u, w: win.w * u, h: win.h * u, r: (win.r ?? 48) * u, k: win.k ?? win.h / 800 };
  const F = { x: (face?.x ?? 540) * u, y: (face?.y ?? 960) * u };
  // rect: full frame -> window
  const x = mix(0, W.x, q), y = mix(0, W.y, q), w = mix(L.w, W.w, q), h = mix(L.h, W.h, q), r = mix(0, W.r, q);
  // inside: at q = 1 the face is centred in the window at scale k; at q = 0 it is exactly the full-frame presenter
  const kFull = pushAt(t, takes, push);
  const s = mix(kFull, W.k, q);
  // full-frame placement of the source (origin bottom centre, like Presenter): left/top of the scaled frame
  const fullLeft = (L.w - L.w * kFull) / 2;
  const fullTop = L.h - L.h * kFull + dy * u;
  const left = mix(fullLeft, W.w / 2 - F.x * W.k, q);
  const top = mix(fullTop, W.h / 2 - F.y * W.k, q);
  // the window's own background fades in once it is clearly a window
  // flat colours only: the window's fill moves from the page colour to its own as it shrinks (never see-through)
  const fill = mixHex(b.color(pageBg ?? "bg"), b.color(bg ?? "accent"), prog(q, 0.2, 1));
  const blur = 5 * (Math.sin(Math.PI * ea) + Math.sin(Math.PI * eb)) * u; // light motion blur, only while moving
  const shadow = r > 4 ? `0 ${2 * u}px ${6 * u}px ${withAlpha(b.fg(), 0.05)}, 0 ${24 * u}px ${60 * u}px ${withAlpha(b.fg(), 0.12)}` : undefined;
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h, borderRadius: r, overflow: "hidden", boxShadow: shadow, background: fill }}>
      <div style={{ position: "absolute", left, top, width: L.w, height: L.h, transform: `scale(${s})`, transformOrigin: "0 0", filter: blur > 0.3 ? `blur(${blur}px)` : undefined }}>
        <PresenterVideo src={src} />
      </div>
    </div>
  );
};
