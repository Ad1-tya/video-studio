// The kit sheet: every kit part in every state on one still, labelled, for one look before any shot is assembled
// (scripts/kit-sheet.mjs renders it). Props: { cells: [{ part, state, props, size: [w, h], place }], cols, cell: [w, h] }.
import React from "react";
import { AbsoluteFill } from "remotion";
import { useBrand } from "../lib/brand";
import { FrameSizeCtx, KF, StandIn, kitParts } from "../toolkit/stage";
import { SceneGuard } from "../toolkit/guard";
import type { SceneProps } from "../types";

type Cell = { part: string; state: string; props?: Record<string, any>; size: [number, number]; place?: boolean };

export const KitSheet: React.FC<SceneProps> = ({ props }) => {
  const b = useBrand();
  const parts = kitParts();
  const cells: Cell[] = props?.cells ?? [];
  const cols: number = props?.cols ?? 4;
  const [cw, ch]: [number, number] = props?.cell ?? [480, 400];
  const label = 44;
  const pad = 24;
  return (
    <AbsoluteFill style={{ background: b.color("secondary", "#e9e9e9") }}>
      {cells.map((c, i) => {
        const col = i % cols, row = Math.floor(i / cols);
        const Part = parts[c.part] as any;
        const box = [cw - 2 * pad, ch - label - 2 * pad];
        const s = Math.min(box[0] / c.size[0], box[1] / c.size[1]);
        const guarded = (el: React.ReactNode) => <SceneGuard name={`kit part ${c.part}`} fallback={<StandIn natural={c.size} />}>{el}</SceneGuard>;
        const inner0 = c.place
          ? (Part ? <Part camera={KF.defaultCamera(c.size, c.size)} size={c.size} state={c.state} stateT={1} t={1} {...(c.props ?? {})} /> : <StandIn natural={c.size} />)
          : (Part ? <Part state={c.state} stateT={1} t={1} {...(c.props ?? {})} /> : <StandIn natural={c.size} />);
        const inner = guarded(inner0);
        return (
          <div key={i} style={{ position: "absolute", left: col * cw, top: row * ch, width: cw, height: ch, boxSizing: "border-box", border: `1px solid ${b.fg()}22` }}>
            <div style={{ position: "absolute", left: pad + (box[0] - c.size[0] * s) / 2, top: pad + (box[1] - c.size[1] * s) / 2, width: c.size[0], height: c.size[1], transform: `scale(${s})`, transformOrigin: "0 0", background: c.place ? b.bg() : undefined, overflow: c.place ? "hidden" : "visible" }}>
              {c.place ? <FrameSizeCtx.Provider value={c.size}><div style={{ position: "relative", width: c.size[0], height: c.size[1], overflow: "hidden" }}>{inner}</div></FrameSizeCtx.Provider> : inner}
            </div>
            <div style={{ position: "absolute", left: pad, bottom: 10, fontFamily: "monospace", fontSize: 24, color: b.fg() }}>
              {`${c.part} · ${c.state}${Part ? "" : " · MISSING"}`}
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
