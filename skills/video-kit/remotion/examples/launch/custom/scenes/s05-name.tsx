// 5. Opens as a circle growing out of the disc shot 4 dived into, with the camera easing back. Small tiles swap above the name on each beat; on the music's hit the
// frame flips to the dark end state, the name settles with a kick, the address stamps in, one shape rises from the
// bottom and another keeps drifting, so the hold is never a still.
import React from "react";
import { AbsoluteFill, Img } from "remotion";
import { Camera, Drift, MaskIn, Reveal, mix, useBeats, useGuards, useHandoff, useMo, useShot, useTokens, type SceneProps } from "@kit/toolkit";
import { Tile } from "../parts";

export default function Name({ props }: SceneProps) {
  const s = useShot(), t = useTokens(), mo = useMo(), B = useBeats(), G = useGuards();
  const h = useHandoff().in;
  const at: [number, number] = h ? [h.x + h.w / 2, h.y + h.h / 2] : [s.w / 2, s.h / 2];
  const hit = B.hit ?? B.at(4);
  const end = s.frame >= hit;
  const bg = end ? t.fg : t.bg, ink = t.on(bg);
  const kick = 1 + 0.06 * (1 - mo.ease(hit, 600)) * (end ? 1 : 0);
  const rise = mo.ease(hit, 700), dropIn = mo.span(hit, hit + 10, "drop");
  const swaps = [0, 1, 2, 3].map((i) => B.at(i) + 2).filter((f) => f < hit);
  const logo = t.logo(end);
  const url = props.url ?? (t.brand.raw.url as string | undefined);
  return (
    <MaskIn from={h} shape="circle">
      <AbsoluteFill style={{ background: bg }}>
        <Camera zoom={kick * mix(1.35, 1, mo.ease(0, "slow"))} focus={at}>
          {!end && swaps.map((f, i) => {
            if (s.frame < f - 3 || s.frame >= (swaps[i + 1] ?? hit)) return null;
            const q = mo.span(f - 3, f + 4, "drop");
            const col = t.palette[i % t.palette.length];
            return (
              <div key={i} style={{ position: "absolute", left: s.w / 2, top: s.h * 0.27, transform: `translateY(${-90 * (1 - q)}px) scale(${mix(1.14, 1, q)}) rotate(${(i % 2 ? 1 : -1) * mix(10, 2, q)}deg)` }}>
                <Tile size={s.w * 0.14} color={col} ink={t.on(col)} kind={i} />
              </div>
            );
          })}
          <div style={{ position: "absolute", left: 0, width: s.w, top: end ? s.h * 0.3 : s.h * 0.43, display: "flex", justifyContent: "center" }}>
            {logo ? (
              <Img src={logo} style={{ height: G.subject(s.h * 0.2, 0.18), opacity: mo.ease(2, "base") }} />
            ) : (
              <Reveal text={props.text ?? t.name} by="char" kind="mask" at={2} stagger_ms={35} size="display" color={ink} align="center" />
            )}
          </div>
          {end && url ? <Reveal text={url} kind="stamp" at={hit + 6} size={G.type(64, "body")} color={ink} align="center" style={{ position: "absolute", left: 0, width: s.w, top: s.h * 0.55 }} /> : null}
        </Camera>
        {end && (
          <>
            <div style={{ position: "absolute", left: s.w * 0.5 - s.w * 0.16, bottom: -s.w * 0.2, width: s.w * 0.32, height: s.w * 0.32, borderRadius: "50%", background: t.accent, transform: `translateY(${s.h * 0.35 * (1 - rise)}px)` }} />
            <Drift amp={10} period={150} rotate={3} style={{ position: "absolute", left: s.w * 0.8, top: s.h * 0.12 }}>
              <div style={{ width: s.w * 0.09, height: s.w * 0.09, borderRadius: "50%", background: t.palette[3 % t.palette.length], transform: `translateY(${-80 * (1 - dropIn)}px) scale(${mix(1.14, 1, dropIn)})`, opacity: dropIn > 0 ? 1 : 0 }} />
            </Drift>
          </>
        )}
      </AbsoluteFill>
    </MaskIn>
  );
}
