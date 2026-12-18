// 3. A sheet of colour drops over shot 2 (colour wipe; in.type "over" keeps shot 2 playing underneath). A tall card
// falls in tilted, settles, then turns over in 3D while a second sheet lands behind it with the second line. The
// back of the card builds bars in a stagger and counts a number up. The card ends upright on the hand-off rect.
import React from "react";
import { AbsoluteFill } from "remotion";
import { FitText, Sheet, Ticker, mix, rectStyle, useGuards, useHandoff, useMo, useShot, useText, useTokens, type SceneProps } from "@kit/toolkit";

export default function SheetShot({ props }: SceneProps) {
  const s = useShot(), t = useTokens(), mo = useMo(), G = useGuards();
  const land = Math.max(s.enter, 10);
  const flipAt = props.flipAt ?? Math.round(s.dur * 0.46); // flipAt_s in shots.json arrives here in frames
  const c1 = t.color(useHandoff("sheet").in?.color ?? "fg"), c2 = t.bg; // the sheet's colour is part of the hand-off
  // the card rests where the next shot's opening grows from
  const card = useHandoff("card").out ?? { id: "card", x: s.w * 0.625, y: s.h * 0.12, w: s.w * 0.23, h: s.h * 0.8, r: 48 };
  const drop = mo.span(land - 9, land + 3, "drop");
  const settle = mo.ease(land, 500);
  const flip = mo.span(flipAt - 10, flipAt + 11, "move") * 180;
  const front = flip < 90;
  const tilt = mix(14, 4, settle) * (1 - mo.span(flipAt, s.dur - 6, "move"));
  const face = front ? t.fg : t.accent, ink = t.on(face);
  const stat = useText("stat"); // a number is text too: the user can change it, the count-up follows
  const bars = [0.42, 0.6, 0.5, 0.74, 0.58, 0.86, 0.7, 0.95];
  return (
    <AbsoluteFill>
      <Sheet color={c1} land={land} />
      <FitText field="headline" kind="stamp" at={land + 1} stagger_ms={90} within_ms={600} out={flipAt - 6} color={t.on(c1)} style={{ position: "absolute", left: G.safe.x, top: s.h * 0.29 }} />
      <Sheet color={c2} land={flipAt} />
      <FitText field="second" kind="stamp" at={flipAt + 3} stagger_ms={90} within_ms={500} color={t.on(c2)} style={{ position: "absolute", left: G.safe.x, top: s.h * 0.36 }} />
      <div style={{ position: "absolute", inset: 0, perspective: 3200, perspectiveOrigin: `${card.x + card.w / 2}px ${card.y + card.h / 2}px` }}>
        <div style={{ ...rectStyle(card), background: face, overflow: "hidden", transform: `translateY(${-s.h * 1.4 * (1 - drop)}px) rotate(${tilt}deg) rotateY(${front ? flip : flip - 180}deg) scale(${1 - 0.06 * Math.sin((flip / 180) * Math.PI)})` }}>
          {front ? (
            [0, 1, 2, 3, 4].map((i) => (
              <div key={i} style={{ position: "absolute", left: "10%", right: `${10 + ((i * 29) % 34)}%`, top: `${12 + i * 13}%`, height: "6.5%", borderRadius: 99, background: ink, opacity: (i === 1 ? 1 : 0.3) * mo.ease(land + 4 + mo.stagger(i), "base") }} />
            ))
          ) : (
            <>
              <Ticker to={Number(stat.value.replace(/[^0-9.]/g, "")) || 0} at={flipAt + 4} dur_ms={1300} style={{ position: "absolute", left: "10%", top: "9%", fontFamily: t.font("display"), fontWeight: 600, fontSize: card.w * 0.3, letterSpacing: "-0.03em", color: ink }} />
              {bars.map((v, i) => (
                <div key={i} style={{ position: "absolute", bottom: "8%", left: `${10 + i * 10.3}%`, width: "7.5%", height: `${v * 46}%`, borderRadius: card.w * 0.02, background: ink, opacity: i === bars.length - 1 ? 1 : 0.45, transformOrigin: "50% 100%", transform: `scaleY(${mo.ease(flipAt + 6 + i * 1.2, 420)})` }} />
              ))}
            </>
          )}
        </div>
      </div>
    </AbsoluteFill>
  );
}
