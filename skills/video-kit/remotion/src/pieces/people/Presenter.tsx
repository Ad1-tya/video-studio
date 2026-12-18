/**
 * Presenter    the speaker, cut out of their room (presenter.webm with alpha, from scripts/matte.mjs), on the brand
 *              background with quiet motion behind. Always muted: the voice is in the mix.
 *              props: src (default "presenter.webm"), dy (px at 1080 the cut-out sits lower than the source frame),
 *                     takes [[start_s, end_s]] (a slow push-in runs across each take, so it is continuous across scenes),
 *                     push (amount per take, default 0.035), backdrop ("rings" | "none"; default from motion_tokens.background_motion),
 *                     backdropColor (role), opacity                                                  Used in: talking head
 * Backdrop     the quiet motion behind a presenter: thin rings drifting outwards, flat brand colour only.
 *              props: kind ("rings" | "none"), color (role), cx, cy (0..1)                    Used in: talking head, explainer
 *
 * Times: the cut-out plays in sync with the whole video (global frame = scene from + local frame), so any scene can
 * show the presenter without re-trimming the file.
 */
import React from "react";
import { useCurrentFrame } from "remotion";
import { Video as MediaVideo } from "@remotion/media";
import { useBrand, withAlpha } from "../../lib/brand";
import { prog, useMotion, useScene } from "../../lib/motion";
import { useLayout } from "../../lib/layout";
import { src as resolveSrc } from "../../lib/assets";

export type PresenterProps = {
  src?: string;
  dy?: number;
  takes?: [number, number][];
  push?: number;
  backdrop?: string;
  backdropColor?: string;
  opacity?: number;
  blur?: number;
};

/** Global time in seconds for the current frame. */
export function useGlobalTime() {
  const f = useCurrentFrame();
  const sc = useScene();
  const m = useMotion();
  return { f, g: sc.from + f, t: (sc.from + f) / m.fps, fps: m.fps, from: sc.from };
}

/** Scale of the slow per-take push-in at global time t (seconds). */
export function pushAt(t: number, takes: [number, number][] | undefined, amount = 0.035) {
  if (!takes?.length || !amount) return 1;
  const tk = takes.find(([a, b]) => t >= a && t < b) ?? (t < takes[0][0] ? takes[0] : takes[takes.length - 1]);
  return 1 + amount * prog(t, tk[0], tk[1]);
}

/** The cut-out video element, frame-synced to the global timeline. */
export const PresenterVideo: React.FC<{ src?: string; style?: React.CSSProperties }> = ({ src, style }) => {
  const sc = useScene();
  const L = useLayout();
  return (
    <MediaVideo
      src={resolveSrc(src ?? "presenter.webm")}
      muted
      trimBefore={sc.from > 0 ? sc.from : undefined}
      fallbackOffthreadVideoProps={{ transparent: true }}
      style={{ position: "absolute", left: 0, top: 0, width: L.w, height: L.h, ...style }}
    />
  );
};

export const Backdrop: React.FC<{ kind?: string; color?: string; cx?: number; cy?: number }> = ({ kind, color, cx = 0.5, cy = 0.51 }) => {
  const b = useBrand();
  const L = useLayout();
  const { t } = useGlobalTime();
  const want = kind ?? String((b.raw.motion_tokens as Record<string, unknown> | undefined)?.background_motion ?? "none");
  if (!/ring/i.test(want)) return null;
  const c = b.color(color ?? "accent");
  const base = 260 * L.unit, gap = 150 * L.unit, span = 750 * L.unit;
  const strength = b.isDark(b.color("bg")) ? 0.1 : 0.07;
  return (
    <svg width={L.w} height={L.h} style={{ position: "absolute", inset: 0 }}>
      {[0, 1, 2, 3, 4].map((i) => {
        const r = base + i * gap + ((t * 22 * L.unit) % gap);
        return <circle key={i} cx={cx * L.w} cy={cy * L.h} r={r} fill="none" stroke={withAlpha(c, Math.max(0, strength * (1 - (r - base) / span)))} strokeWidth={2 * L.unit} />;
      })}
    </svg>
  );
};

export const Presenter: React.FC<PresenterProps> = ({ src, dy = 0, takes, push = 0.035, backdrop, backdropColor, opacity = 1, blur = 0 }) => {
  const L = useLayout();
  const { t } = useGlobalTime();
  const k = pushAt(t, takes, push);
  return (
    <>
      {backdrop !== "none" ? <Backdrop kind={backdrop} color={backdropColor} /> : null}
      <div style={{ position: "absolute", left: 0, top: 0, width: L.w, height: L.h, opacity, transform: `translateY(${dy * L.unit}px) scale(${k})`, transformOrigin: `50% 100%`, filter: blur > 0.3 ? `blur(${blur}px)` : undefined }}>
        <PresenterVideo src={src} />
      </div>
    </>
  );
};

