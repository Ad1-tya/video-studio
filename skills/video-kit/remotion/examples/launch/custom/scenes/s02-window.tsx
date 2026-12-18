// 2. Picks the window up exactly where shot 1 left it (object carry on a hard cut): the background flips colour, the
// window kicks and settles, its content arrives in a stagger and scrolls, and it tips off the frame as shot 3 lands.
import React from "react";
import { AbsoluteFill } from "remotion";
import { Reveal, mix, slowPush, useCarryIn, useGuards, useMo, useShot, useTokens, type SceneProps } from "@kit/toolkit";
import { Window } from "../parts";

export default function WindowShot({ props }: SceneProps) {
  const s = useShot(), t = useTokens(), mo = useMo(), G = useGuards();
  const on = t.on(t.accent);
  // starts on the hand-off rect, springs a little lower and wider so the headline has room
  const win = useCarryIn("window", { x: s.w * 0.08, y: s.h * 0.27, w: s.w * 0.84, h: s.h * 0.98, r: 36 }, { preset: "smooth" });
  const kick = 1 + 0.03 * (1 - mo.ease(0, 450));
  const fall = mo.span(s.dur - 8, s.dur + s.tail * 0.6, "exit"); // leaves under shot 3's falling sheet
  const scroll = mo.span(mo.sec(0.7), s.dur - 8, "move");
  const rows = 7, rowH = win.h * 0.105;
  return (
    <AbsoluteFill style={{ background: t.accent }}>
      <Reveal text={props.text} kind="stamp" at={5} size={G.type(104, "headline")} color={on} align="center" style={{ position: "absolute", left: 0, width: s.w, top: G.safe.y }} />
      <div style={{ position: "absolute", inset: 0, transformOrigin: `${s.w * 0.5}px ${s.h * 0.2}px`, transform: `translateY(${s.h * 0.85 * fall}px) rotate(${7 * fall}deg) scale(${slowPush(s.frame, s.dur, 1, 1.045) * kick})` }}>
        <Window rect={win} frame={t.fg} dot={t.bg} screen={t.bg}>
          <div style={{ position: "absolute", inset: 0, transform: `translateY(${-rowH * 2.2 * scroll}px)` }}>
            {Array.from({ length: rows }, (_, i) => {
              const q = mo.ease(6 + mo.stagger(i), "base");
              const hot = i === 3;
              const pick = hot ? mo.spring(mo.sec(0.9), "snappy") : 0;
              return (
                <div key={i} style={{ position: "absolute", left: "5%", right: "5%", top: win.h * 0.07 + i * rowH * 1.18, height: rowH, borderRadius: rowH * 0.22, background: hot ? t.accent : t.fg, opacity: (hot ? mix(0.08, 1, pick) : 0.08) * q, transform: `translateY(${(1 - q) * mo.distance}px) scale(${1 + 0.025 * pick})` }} />
              );
            })}
            {Array.from({ length: rows }, (_, i) => {
              const q = mo.ease(9 + mo.stagger(i), "base");
              return <div key={i} style={{ position: "absolute", left: "8%", width: `${30 + ((i * 37) % 40)}%`, top: win.h * 0.07 + i * rowH * 1.18 + rowH * 0.38, height: rowH * 0.24, borderRadius: rowH, background: i === 3 ? on : t.fg, opacity: (i === 3 ? 1 : 0.55) * q }} />;
            })}
          </div>
        </Window>
      </div>
    </AbsoluteFill>
  );
}
