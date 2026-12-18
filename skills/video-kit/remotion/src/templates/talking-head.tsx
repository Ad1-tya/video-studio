/**
 * Talking head: STUB. Another builder adds the real scenes (presenter cut-out on the brand background, karaoke
 * captions, full-page motion beats, face <-> window clips) using the kit's lib and pieces. The names are fixed here so
 * shot lists and video.json files can already refer to them.
 */
import React from "react";
import { AbsoluteFill } from "remotion";
import type { SceneComponent, SceneProps } from "../types";
import { FaceWindow, Presenter } from "../pieces/people";
import { KaraokeCaptions } from "../pieces/type";

const PresenterScene: React.FC<SceneProps> = ({ brand: b, props: p }) => (
  <AbsoluteFill style={{ background: b.color(p.bg ?? "bg") }}>
    <Presenter {...p} />
    <KaraokeCaptions {...p} />
  </AbsoluteFill>
);
const WindowScene: React.FC<SceneProps> = ({ brand: b, props: p }) => (
  <AbsoluteFill style={{ background: b.color(p.bg ?? "bg") }}>
    <FaceWindow {...p} />
  </AbsoluteFill>
);

export const talkingHead: Record<string, SceneComponent> = {
  presenter: PresenterScene,
  "face-window": WindowScene,
};
