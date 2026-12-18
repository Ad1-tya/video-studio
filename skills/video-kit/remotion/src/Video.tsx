// The one composition: lays the scenes of video.json on the timeline with their transitions, brand and beats.
import React from "react";
import { AbsoluteFill, Audio, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { BrandProvider, TextRulesCtx, useBrand } from "./lib/brand";
import { MotionProviders, SceneCtx, prog } from "./lib/motion";
import { src, useFonts } from "./lib/assets";
import { inLook, outLook, overlapOf, transitionEase } from "./pieces/transitions";
import { Grain } from "./pieces/texture";
import { resolveScene } from "./templates";
import type { SceneSpec, VideoProps } from "./types";

const SceneLayer: React.FC<{ spec: SceneSpec; next?: SceneSpec; template: string }> = ({ spec, next, template }) => {
  const f = useCurrentFrame();
  const { width: w, height: h } = useVideoConfig();
  const b = useBrand();
  const ease = transitionEase(b);
  const Comp = resolveScene(template, spec.scene);
  const enter = overlapOf(spec.in) || (spec.in?.type === "match-cut" ? spec.in.dur ?? 0 : 0);

  let style: React.CSSProperties = {};
  let overlay: React.ReactNode = null;
  if (spec.in && spec.in.dur && f < spec.in.dur) {
    const look = inLook(spec.in, prog(f, 0, spec.in.dur), w, h, ease);
    style = look.style;
    overlay = look.overlay;
  }
  if (next?.in && f >= spec.dur) {
    const o = overlapOf(next.in);
    if (o) style = { ...style, ...outLook(next.in, prog(f, spec.dur, spec.dur + o), w, h, ease) };
  }
  // camera: slow push-in over the whole scene, so nothing is ever still
  const push = spec.camera?.push ?? 1;
  const cam = push !== 1 ? `scale(${1 + (push - 1) * prog(f, 0, spec.dur)})` : undefined;

  return (
    <SceneCtx.Provider value={{ id: spec.id, from: spec.from, dur: spec.dur, enter }}>
      <AbsoluteFill style={{ overflow: "hidden", ...style }}>
        <AbsoluteFill style={{ transform: cam }}>
          {Comp ? <Comp brand={b} props={spec.props ?? {}} dur={spec.dur} enter={enter} spec={spec} /> : <Missing name={spec.scene} />}
        </AbsoluteFill>
      </AbsoluteFill>
      {overlay}
    </SceneCtx.Provider>
  );
};

const Missing: React.FC<{ name: string }> = ({ name }) => (
  <AbsoluteFill style={{ background: "#222", color: "#fff", fontSize: 48, alignItems: "center", justifyContent: "center", fontFamily: "sans-serif" }}>
    Unknown scene “{name}”
  </AbsoluteFill>
);

const Inner: React.FC<VideoProps> = (p) => {
  useFonts(p.brand);
  const b = useBrand();
  const scenes = [...(p.scenes ?? [])].sort((a, c) => a.from - c.from);
  return (
    <AbsoluteFill style={{ background: b.bg() }}>
      {scenes.map((s, i) => {
        const next = scenes[i + 1];
        const tail = next ? overlapOf(next.in) : 0;
        return (
          <Sequence key={`${s.id}-${i}`} from={s.from} durationInFrames={Math.max(1, s.dur + tail)} layout="none">
            <SceneLayer spec={s} next={next} template={p.template} />
          </Sequence>
        );
      })}
      <Grain />
      {p.audio?.src ? <Audio src={src(p.audio.src)} volume={p.audio.volume ?? 1} /> : null}
    </AbsoluteFill>
  );
};

export const Video: React.FC<VideoProps> = (p) => (
  <BrandProvider brand={p.brand ?? {}}>
    <MotionProviders beats={p.beats}>
      <TextRulesCtx.Provider value={p.text ?? {}}>
        <Inner {...p} />
      </TextRulesCtx.Provider>
    </MotionProviders>
  </BrandProvider>
);
