// 1. A pile builds on the beat, one sweep clears it, and the one survivor grows into the next shot (object carry).
// Patterns: words stamped on beats, drops that settle from a tilt, a sweep whose edge pushes what it touches,
// a rock that dies away, and a hand-off: the survivor ends exactly on the rect the next shot starts from.
import React from "react";
import { AbsoluteFill } from "remotion";
import { FitText, mix, rock, seeded, slowPush, useBeats, useCarryOut, useGuards, useMo, useShot, useTokens, type SceneProps } from "@kit/toolkit";
import { Tile, Window } from "../parts";

export default function Pile(_: SceneProps) {
  const s = useShot(), t = useTokens(), mo = useMo(), B = useBeats(), G = useGuards();
  const half = B.period / 2;
  // the pile: seeded once, kept out of the middle band where the headline sits
  const r = seeded(11);
  const pile = Array.from({ length: 16 }, (_, i) => {
    const top = i % 2 === 0;
    return { x: (0.04 + 0.92 * r()) * s.w, y: (top ? 0.04 + 0.2 * r() : 0.78 + 0.2 * r()) * s.h, size: (0.15 + 0.07 * r()) * s.w, tilt: (r() * 2 - 1) * 5, at: B.at(1) + i * half * 0.5, color: t.palette[i % t.palette.length], kind: i };
  });
  // the sweep: a slab crosses right to left; its leading edge pushes every tile it reaches
  const sweep = [B.at(5), B.at(5) + mo.sec(1)];
  const sw = mo.span(sweep[0], sweep[1], "move");
  const lead = mix(s.w * 1.2, -s.w * 0.5, sw);
  const cleared = s.frame > sweep[1] + 3;
  // the survivor: rests bottom right, is knocked by the sweep, then travels to the hand-off rect by the cut
  const rest = { x: s.w * 0.73, y: s.h * 0.58, w: s.w * 0.22, h: s.w * 0.142, r: 10, rotate: -3 };
  const land = mo.span(B.at(1) - 4, B.at(1) + 5, "drop");
  const win = useCarryOut("window", rest, { lead: s.dur - sweep[1] + 4 });
  const knock = rock(s.frame, sweep[0] + mo.sec(0.45), { amp: 10, fps: s.fps });
  return (
    <AbsoluteFill style={{ background: t.bg }}>
      {!cleared && (
        <AbsoluteFill style={{ transform: `scale(${slowPush(s.frame, sweep[1], 1, 1.03)})` }}>
          <AbsoluteFill style={{ clipPath: `inset(0 ${Math.max(0, s.w - (lead - 80))}px 0 0)` }}>
            {/* words land on half beats; with more words the step tightens so the line is always down before the sweep */}
            <FitText field="headline" kind="stamp" times={(i, n) => B.at(0) + 4 + i * Math.min(half, (sweep[0] - 24) / n)} align="center" box={{ w: s.w * 0.57, h: s.h * 0.3, x: s.w * 0.215, y: s.h * 0.36 }} />
          </AbsoluteFill>
          {pile.map((p, i) => {
            if (s.frame < p.at - 4) return null;
            const q = mo.span(p.at - 4, p.at + 4, "drop");
            const over = Math.max(0, p.x - (lead + (i % 5) * 26));
            return (
              <div key={i} style={{ position: "absolute", left: p.x, top: p.y, transform: `translate(${-over}px, ${-0.3 * p.size * (1 - q) + over * 0.06 * ((i % 3) - 1)}px) rotate(${mix(i % 2 ? 12 : -12, p.tilt, q) - over * 0.05}deg) scale(${mix(1.14, 1, q)})` }}>
                <Tile size={p.size} color={p.color} ink={t.on(p.color)} kind={p.kind} />
              </div>
            );
          })}
        </AbsoluteFill>
      )}
      <FitText field="second" kind="stamp" at={sweep[1] - 6} stagger_ms={130} within_ms={520} out={s.dur - 10} style={{ position: "absolute", left: G.safe.x, top: s.h * 0.34 }} />
      <Window
        rect={{ ...win, rotate: mix(rest.rotate, 0, win.p) + knock * (1 - win.p) + B.bob(1.4) * (1 - win.p) - 8 * (1 - land) }}
        frame={t.fg} dot={t.bg} screen={t.bg}
        style={{ opacity: land > 0 ? 1 : 0, marginTop: -90 * (1 - land), scale: String(mix(1.14, 1, land)) }}
      />
      {!cleared && sw > 0 && (
        <div style={{ position: "absolute", left: lead, top: -s.h * 0.2, width: s.w * 0.5, height: s.h * 1.4, borderRadius: s.w * 0.05, background: t.accent, transform: `rotate(${mix(-14, -4, sw)}deg)` }} />
      )}
    </AbsoluteFill>
  );
}
