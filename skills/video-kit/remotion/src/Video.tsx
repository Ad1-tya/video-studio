// The one composition: lays the scenes of video.json on the timeline with their transitions, brand and beats.
import React from "react";
import { AbsoluteFill, Audio, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { BrandProvider, TextRulesCtx, useBrand } from "./lib/brand";
import { MotionProviders, SceneCtx, prog } from "./lib/motion";
import { src, useFonts } from "./lib/assets";
import { inLook, outLook, overlapOf, transitionEase } from "./pieces/transitions";
import { Grain } from "./pieces/texture";
import { CarryLayer } from "./pieces/carry";
import { DrawLayer } from "./pieces/draw";
import { TypeCtx } from "./pieces/type";
import { Easing } from "remotion";
import { isCustom, resolveScene } from "./templates";
import { SceneGuard } from "./toolkit/guard";
import type { SceneSpec, VideoProps } from "./types";

const SceneLayer: React.FC<{ spec: SceneSpec; next?: SceneSpec; template: string }> = ({ spec, next, template }) => {
  const f = useCurrentFrame();
  const { width: w, height: h } = useVideoConfig();
  const b = useBrand();
  const tokEase = (e: unknown) => {
    if (Array.isArray(e) && e.length === 4) return Easing.bezier(e[0], e[1], e[2], e[3]);
    if (typeof e === "string" && e !== "linear") { const c = b.tokens.ease[e]; if (c) return Easing.bezier(c[0], c[1], c[2], c[3]); }
    if (e === "linear") return Easing.linear;
    return transitionEase(b);
  };
  // the shot's own wipe easing (in.ease: token name or bezier), else the brand's `move`
  const ease = tokEase(spec.in?.ease);
  const nextEase = tokEase(next?.in?.ease);
  let Comp = resolveScene(template, spec.scene);
  if (!Comp) {
    // a custom scene that hasn't landed yet (or a typo): draw the shot's stock fallback meanwhile
    const fb = spec.fallback ?? "statement";
    warnOnce(`scene "${spec.scene}" not found yet, drawn as "${fb}"`);
    Comp = resolveScene(template, fb) ?? resolveScene(template, "statement");
  }
  // a custom scene that throws is replaced by the shot's stock fallback
  const custom = isCustom(spec.scene);
  const Fallback = custom ? resolveScene(template, spec.fallback && !isCustom(spec.fallback) ? spec.fallback : "statement") : undefined;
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
    if (o) style = { ...style, ...outLook(next.in, prog(f, spec.dur, spec.dur + o), w, h, nextEase) };
  }
  // camera: slow push-in over the whole scene, so nothing is ever still. Scenes that are only text get one by default.
  const push = spec.camera?.push ?? (spec.camera == null && isTextOnly(spec) ? 1.06 : 1);
  const origin = spec.camera?.origin ?? "50% 50%";
  const span = spec.dur + (next ? overlapOf(next.in) : 0);
  // secondary motion: scenes that are mostly flat (type, numbers, cards) also drift a little, so no stretch is ever
  // near-still; camera.drift [from, to] in % of the frame height overrides, [0, 0] turns it off
  const drift = spec.camera?.drift ?? (isTextOnly(spec) || spec.scene === "cards" ? [0.8, -0.8] : [0, 0]);
  const dy = ((drift[0] + (drift[1] - drift[0]) * prog(f, 0, span)) / 100) * h;
  // the scale always covers the drift, so the frame edge never shows what's behind the scene
  const sc = Math.max(1 + (push - 1) * prog(f, 0, span), dy ? 1 + (2 * Math.abs(dy)) / h + 0.004 : 1);
  const camParts = [sc !== 1 ? `scale(${sc})` : "", dy ? `translateY(${dy}px)` : ""].filter(Boolean);
  const cam = camParts.length ? camParts.join(" ") : undefined;

  return (
    <SceneCtx.Provider value={{ id: spec.id, from: spec.from, dur: spec.dur, enter, tail: next ? overlapOf(next.in) : 0, handoff: spec.handoff, board: spec.props?.board, text: spec.text ?? (typeof spec.props?.text === "string" ? { text: { value: spec.props.text, role: "headline" } } : undefined) }}>
      <AbsoluteFill style={{ overflow: "hidden", ...style }}>
        <AbsoluteFill style={{ transform: cam, transformOrigin: origin }}>
          <TypeCtx.Provider value={spec.type ?? {}}>
            {!Comp ? <Missing name={spec.scene} /> : custom && Fallback ? (
              <SceneGuard name={spec.scene} fallback={<Fallback brand={b} props={spec.props ?? {}} dur={spec.dur} enter={enter} spec={spec} />}>
                <Comp brand={b} props={spec.props ?? {}} dur={spec.dur} enter={enter} spec={spec} />
              </SceneGuard>
            ) : <Comp brand={b} props={spec.props ?? {}} dur={spec.dur} enter={enter} spec={spec} />}
            <DrawLayer items={spec.draw} />
          </TypeCtx.Provider>
        </AbsoluteFill>
      </AbsoluteFill>
      {overlay}
    </SceneCtx.Provider>
  );
};

const warned = new Set<string>();
const warnOnce = (m: string) => {
  if (warned.has(m)) return;
  warned.add(m);
  console.warn(`[video-kit] ${m}`);
};
/** Scenes with nothing but type on a flat background: they get a slow push unless the shot sets a camera. */
const isTextOnly = (s: SceneSpec) => {
  const p = s.props ?? {};
  if (s.scene === "statement") return !p.object;
  if (s.scene === "end-card") return !p.shapes?.length;
  return ["number", "quote", "typed-prompt", "wordmark", "cards-pick"].includes(s.scene);
};

const Missing: React.FC<{ name: string }> = ({ name }) => (
  <AbsoluteFill style={{ background: "#222", color: "#fff", fontSize: 48, alignItems: "center", justifyContent: "center", fontFamily: "sans-serif" }}>
    Unknown scene “{name}”
  </AbsoluteFill>
);

/** Dailies: the shot number burned into the corner of every still (video.json labels: true; never in a film). */
const ShotLabel: React.FC<{ scenes: SceneSpec[] }> = ({ scenes }) => {
  const f = useCurrentFrame();
  const { height: h } = useVideoConfig();
  const cur = [...scenes].reverse().find((s) => f >= s.from);
  if (!cur) return null;
  const px = Math.round(h * 0.06);
  return (
    <div style={{ position: "absolute", left: px * 0.4, top: px * 0.4, padding: `${px * 0.12}px ${px * 0.3}px`, background: "#000000cc", color: "#ffffff", fontFamily: "monospace", fontWeight: 700, fontSize: px, lineHeight: 1 }}>
      {String(cur.id)}
    </div>
  );
};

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
      <CarryLayer items={p.carry} />
      <Grain />
      {p.labels ? <ShotLabel scenes={scenes} /> : null}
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
