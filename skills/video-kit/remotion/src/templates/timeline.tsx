// The timeline player: renders a data shot (board.json → shots.json props.board) with no scene code. It mounts the
// shot's place part with the camera, then every layer's kit part (or a text field in the brand's type) at its
// sampled pose, state, props and behaviours, all from lib/keyframes.mjs, the same maths the scripts lint with.
// Deterministic: the same data and kit files give the same frames, so the per-scene cache keys on them.
import React from "react";
import { AbsoluteFill } from "remotion";
import { useBrand } from "../lib/brand";
import { useScene } from "../lib/motion";
import { useShot } from "../toolkit/core";
import { FitText } from "../toolkit/text";
import { useBeats } from "../toolkit/secondary";
import { KF, PlaceView, Placed, StandIn, kitParts, type BoardShot, type Layer } from "../toolkit/stage";
import { SceneGuard } from "../toolkit/guard";
import type { SceneProps } from "../types";

const LayerView: React.FC<{ L: Layer; t: number; texts: Record<string, string>; beats: number[]; order: number }> = ({ L, t, texts, beats, order }) => {
  const b = useBrand();
  const parts = kitParts();
  const Part = L.part ? (parts[L.part] as any) : null;
  const natural: [number, number] = (Part?.kitMeta?.size as [number, number]) ?? (L.box as [number, number]) ?? [400, 120];
  const a = KF.layerAt(L, t, { tokens: b.tokens, texts, beats, natural });
  const p = a.pose;
  if ((p.opacity ?? 1) <= 0.001) return null;
  const bound: Record<string, string> = {};
  for (const [prop, field] of Object.entries(L.bind ?? {})) bound[prop] = texts[field as string] ?? "";
  let body: React.ReactNode;
  if (L.text) {
    const typed = a.props.text;
    body = <FitText field={typed == null ? L.text : undefined} text={typed ?? undefined} box={{ w: natural[0], h: natural[1], x: 0, y: 0 }} size={L.size ?? undefined} align={L.align ?? "center"} at={-1000} />;
  } else if (Part) {
    // a part that throws is drawn as a stand-in: one bad part never takes the whole film down
    body = <SceneGuard name={`kit part ${L.part}`} fallback={<StandIn natural={natural} />}><Part {...(L.props ?? {})} {...bound} {...a.props} state={a.state} stateT={a.stateT} t={t} /></SceneGuard>;
  } else body = <StandIn natural={natural} />;
  return <Placed x={p.x} y={p.y} natural={natural} w={p.w ?? null} scale={p.scale} rotate={p.rotate} opacity={p.opacity} z={L.z ?? order}>{body}</Placed>;
};

export const Timeline: React.FC<SceneProps> = ({ props, spec }) => {
  const s = useShot();
  const b = useBrand();
  const sc = useScene() as any;
  const B = useBeats();
  const bs = (props?.board ?? null) as BoardShot | null;
  if (!bs) return <AbsoluteFill style={{ background: b.bg() }} />;
  const t = s.frame / s.fps;
  const size = bs.place?.size ?? [s.w, s.h];
  const cam = KF.cameraAt(bs.camera ?? [], t, b.tokens, KF.defaultCamera(size, [s.w, s.h]));
  const texts: Record<string, string> = Object.fromEntries(Object.entries(sc.text ?? spec?.text ?? {}).map(([k, v]: [string, any]) => [k, String(v?.value ?? "")]));
  const beats = (B.beats ?? []).map((f: number) => f / s.fps);
  const Place = bs.place?.part ? (kitParts()[bs.place.part] as any) : null;
  const layers = [...bs.layers].map((L, i) => ({ L, i })).sort((x, y) => (x.L.z ?? x.i) - (y.L.z ?? y.i));
  const content = layers.map(({ L, i }) => <LayerView key={L.id} L={L} t={t} texts={texts} beats={beats} order={i} />);
  const plain = <AbsoluteFill style={{ background: b.bg() }}><PlaceView camera={cam} size={size}>{content}</PlaceView></AbsoluteFill>;
  const world = Place
    ? <SceneGuard name={`kit place ${bs.place?.part}`} fallback={plain}><Place camera={cam} size={size} t={t}>{content}</Place></SceneGuard>
    : plain;
  // a mask reveal between places opens out of the outgoing layer's rect over the entry
  const en = bs.enter;
  if (en?.kind === "mask" && Array.isArray(en.rect) && s.enter > 0 && s.frame < s.enter) {
    const k = KF.easeFn("move", b.tokens)(s.frame / s.enter);
    const [x, y, w, h] = en.rect as number[];
    const inset = [y * (1 - k), (s.w - x - w) * (1 - k), (s.h - y - h) * (1 - k), x * (1 - k)].map((v) => `${Math.max(0, v)}px`).join(" ");
    return <AbsoluteFill style={{ clipPath: `inset(${inset} round ${(1 - k) * 24}px)` }}>{world}</AbsoluteFill>;
  }
  return world;
};
