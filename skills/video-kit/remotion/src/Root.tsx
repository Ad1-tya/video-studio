import React from "react";
import { Composition } from "remotion";
import { Video } from "./Video";
import type { VideoProps } from "./types";

// A tiny default so the composition opens in the Studio without a project.
const sample: VideoProps = {
  fps: 30,
  width: 1920,
  height: 1080,
  duration: 90,
  template: "launch",
  brand: { name: "Sample", colors: [{ name: "Paper", hex: "#f5f3ee", role: "bg" }, { name: "Ink", hex: "#141414", role: "fg" }, { name: "Blue", hex: "#2f5bea", role: "accent" }] },
  scenes: [{ id: 1, scene: "statement", from: 0, dur: 90, props: { text: "Your video starts here" } }],
};

export const Root: React.FC = () => (
  <Composition
    id="Video"
    component={Video as unknown as React.FC<Record<string, unknown>>}
    defaultProps={sample as unknown as Record<string, unknown>}
    width={1920}
    height={1080}
    fps={30}
    durationInFrames={90}
    calculateMetadata={({ props }) => {
      const p = props as unknown as VideoProps;
      return { durationInFrames: Math.max(1, Math.round(p.duration)), fps: p.fps ?? 30, width: p.width ?? 1920, height: p.height ?? 1080 };
    }}
  />
);
