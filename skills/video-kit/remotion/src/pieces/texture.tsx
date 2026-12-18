/**
 * Texture: Grain. Off unless motion_tokens.texture is "grain", "paper" or "noise".
 * Strength from motion_tokens.grain (default 0.06). The tile is generated, no file needed, and moves every 2 frames.
 * Used in: all, only when the brand or the user's taste asks for it.
 */
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { useBrand } from "../lib/brand";
import { grainUri } from "../lib/assets";

export const Grain: React.FC<{ force?: boolean; opacity?: number }> = ({ force, opacity }) => {
  const b = useBrand();
  const f = useCurrentFrame();
  const t = b.tokens.texture;
  if (!force && !["grain", "paper", "noise"].includes(t)) return null;
  const g = Math.floor(f / 2);
  return (
    <AbsoluteFill
      style={{
        backgroundImage: `url("${grainUri()}")`,
        backgroundSize: "256px 256px",
        backgroundPosition: `${(g * 173) % 256}px ${(g * 311) % 256}px`,
        mixBlendMode: "overlay",
        opacity: opacity ?? b.tokens.grain ?? 0.06,
        pointerEvents: "none",
      }}
    />
  );
};
