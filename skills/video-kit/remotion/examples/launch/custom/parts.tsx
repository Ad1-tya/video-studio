// Parts the example scenes share. Any file in custom/ that is not in scenes/ is a shared file.
import React from "react";
import { rectStyle, type Rect } from "@kit/toolkit";

/** A small paper tile with a few drawn lines: the neutral stand-in for a brand's own shapes or product cards. */
export const Tile: React.FC<{ size: number; color: string; ink: string; kind?: number; style?: React.CSSProperties }> = ({ size, color, ink, kind = 0, style }) => (
  <div style={{ position: "absolute", width: size, height: size * 0.72, marginLeft: -size / 2, marginTop: -size * 0.36, borderRadius: size * 0.09, background: color, ...style }}>
    {kind % 3 === 0 ? (
      <div style={{ position: "absolute", left: "14%", top: "20%", width: "26%", aspectRatio: "1", borderRadius: "50%", background: ink }} />
    ) : null}
    {[0, 1, 2].map((i) => (
      <div key={i} style={{ position: "absolute", left: kind % 3 === 0 ? "50%" : "14%", right: `${14 + ((i + kind) % 3) * 12}%`, top: `${24 + i * 20}%`, height: "8%", borderRadius: size, background: ink, opacity: i ? 0.45 : 1 }} />
    ))}
  </div>
);

/** A browser-like window drawn at a rect. Every inner size is a share of the rect, so it can grow across a cut. */
export const Window: React.FC<{ rect: Rect; frame: string; screen: string; dot: string; style?: React.CSSProperties; children?: React.ReactNode }> = ({ rect, frame, screen, dot, style, children }) => {
  const bar = rect.w * 0.034, pad = rect.w * 0.008;
  return (
    <div style={{ ...rectStyle({ ...rect, r: rect.r ?? rect.w * 0.02 }), background: frame, ...style }}>
      {[0, 1, 2].map((i) => (
        <div key={i} style={{ position: "absolute", left: bar * (0.5 + i * 0.48), top: bar * 0.34, width: bar * 0.3, height: bar * 0.3, borderRadius: "50%", background: dot, opacity: 0.9 - i * 0.25 }} />
      ))}
      <div style={{ position: "absolute", left: pad, right: pad, top: bar, bottom: pad, borderRadius: (rect.r ?? rect.w * 0.02) * 0.7, background: screen, overflow: "hidden" }}>{children}</div>
    </div>
  );
};
