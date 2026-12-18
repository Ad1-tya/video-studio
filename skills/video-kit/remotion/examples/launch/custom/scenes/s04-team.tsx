// 4. Revealed through an opening that grows out of shot 3's card (mask reveal from a shared rect). Four columns hold
// four people who pop up on the beat and keep bobbing to it; the columns then open to make room for the line. The
// shot ends by diving into one person (camera move through) whose disc is the hand-off to shot 5.
import React from "react";
import { AbsoluteFill } from "remotion";
import { MaskIn, Reveal, Through, mix, slowPush, useBeats, useGuards, useHandoff, useMo, useShot, useTokens, type SceneProps } from "@kit/toolkit";

export default function Team({ props }: SceneProps) {
  const s = useShot(), t = useTokens(), mo = useMo(), B = useBeats(), G = useGuards();
  const h = useHandoff();
  const people: string[] = props.people ?? ["A", "B", "C", "D"];
  const n = people.length;
  const openAt = B.at(3);
  const open = mo.span(openAt, openAt + mo.sec(0.6), "move");
  const gap = mix(0, s.w * 0.008, open), top = mix(0, s.h * 0.37, open);
  const colW = s.w / n;
  const disc = h.out?.w ?? s.w * 0.125;
  const dive: [number, number] = h.out ? [h.out.x + h.out.w / 2, h.out.y + h.out.h / 2] : [s.w / 2, s.h / 2];
  return (
    <MaskIn from={h.in} shape="rect">
      <Through role="out" at={dive} depth={9}>
        <AbsoluteFill style={{ background: t.fg }}>
          <Reveal text={props.text} kind="stamp" at={openAt + 2} stagger_ms={70} size={G.type(100, "headline")} color={t.on(t.fg)} align="center" style={{ position: "absolute", left: 0, width: s.w, top: G.safe.y }} />
          {people.map((p, i) => {
            const col = t.palette[i % t.palette.length];
            const pop = mo.spring(B.at(0) + 6 + i * (B.period / 2), "bouncy");
            const hop = mo.ease(openAt + i * 4, 500);
            return (
              <div key={i} style={{ position: "absolute", left: i * colW + gap, width: colW - 2 * gap, top, height: s.h - top - gap, borderRadius: mix(0, t.radius * 0.4, open), background: col, overflow: "hidden" }}>
                <div style={{ position: "absolute", left: "50%", bottom: s.h * 0.15, width: disc, height: disc, marginLeft: -disc / 2, borderRadius: "50%", background: t.on(col), color: col, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: t.font("display"), fontWeight: 600, fontSize: disc * 0.46, transformOrigin: "50% 100%", transform: `translateY(${s.h * 0.6 * (1 - pop)}px) rotate(${(i % 2 ? 6 : -6) * (1 - pop) + B.bob(i % 2 ? 1.2 : -1.2) * pop}deg) scale(${slowPush(s.frame, s.dur, 1, 1.05) + 0.05 * Math.sin(hop * Math.PI)})` }}>
                  {p}
                </div>
              </div>
            );
          })}
        </AbsoluteFill>
      </Through>
    </MaskIn>
  );
}
