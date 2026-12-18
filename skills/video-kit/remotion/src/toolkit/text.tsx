// Scene toolkit, text: one reveal component, split per char, word or line. See remotion/TOOLKIT.md.
import React from "react";
import { Easing, useCurrentFrame, useVideoConfig } from "remotion";
import { useBrand } from "../lib/brand";
import { mix, prog, useMotion } from "../lib/motion";
import { useLayout } from "../lib/layout";
import { useText } from "../lib/text";

export type RevealProps = {
  text?: string;
  /** explicit lines; otherwise `text` splits on \n */
  lines?: string[];
  by?: "word" | "char" | "line";
  /** rise: fade and travel up. mask: slides up from behind its own line. stamp: lands big and tilted, then flat.
   *  fade, blur: no travel. */
  kind?: "rise" | "mask" | "stamp" | "fade" | "blur";
  /** frame the first unit starts (stamp: lands) */
  at?: number;
  /** one frame per unit instead of at + stagger, for words on beats */
  times?: number[];
  stagger_ms?: number;
  /** frame the whole block leaves */
  out?: number;
  /** a type-scale name ("display", "headline", "title", "body") or px at a 1080 frame; never below the video floor */
  size?: string | number;
  weight?: number;
  color?: string;
  /** font role: "display" (default) or "body" */
  font?: string;
  align?: "left" | "center" | "right";
  lineHeight?: number;
  tracking?: string;
  /** words drawn in `accentColor` (default the brand accent) */
  accent?: string[];
  accentColor?: string;
  /** position it yourself: { position: "absolute", left, top, width } */
  style?: React.CSSProperties;
};

export const Reveal: React.FC<RevealProps> = ({ text, lines, by = "word", kind = "rise", at = 0, times, stagger_ms, out, size = "headline", weight, color, font = "display", align = "left", lineHeight = 1.1, tracking, accent, accentColor, style }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const m = useMotion();
  const b = useBrand();
  const L = useLayout();
  const clean = useText();
  const ls = (lines ?? (text ?? "").split("\n")).map((l) => clean(l));
  const name = typeof size === "string" ? size : "headline";
  const px = Math.max(L.type(size), 26 * L.unit);
  const tilt = m.tokens.tilt_deg || 5;
  const acc = new Set((accent ?? []).map((w) => w.toLowerCase()));
  const accCol = b.color(accentColor ?? "accent");
  let n = 0;
  const unit = (content: string, key: React.Key, colour?: string) => {
    const i = n++;
    const s = times?.[i] ?? at + m.stagger(i, stagger_ms);
    let st: React.CSSProperties;
    if (kind === "stamp") {
      const q = prog(f, s - 0.1 * fps, s + 0.16 * fps, m.ease("drop"));
      st = { opacity: prog(f, s - 0.1 * fps, s - 0.02 * fps), transform: `translateY(${-0.3 * (1 - q)}em) scale(${mix(1.14, 1, q)}) rotate(${(i % 2 ? tilt : -tilt) * (1 - q)}deg)` };
    } else if (kind === "mask") {
      const q = prog(f, s, s + m.dur("slow"), m.ease("enter"));
      return (
        <span key={key} style={{ display: "inline-block", overflow: "hidden", verticalAlign: "top", paddingBottom: "0.14em", marginBottom: "-0.14em" }}>
          <span style={{ display: "inline-block", whiteSpace: "pre", color: colour, transform: `translateY(${(1 - q) * 115}%)` }}>{content}</span>
        </span>
      );
    } else {
      const q = prog(f, s, s + m.dur("base"), m.ease("enter"));
      const o = prog(f, s, s + m.dur("base") * 0.6, Easing.linear);
      st = kind === "fade" ? { opacity: q } : kind === "blur" ? { opacity: o, filter: q < 1 ? `blur(${(1 - q) * 14 * L.unit}px)` : undefined } : { opacity: o, transform: `translateY(${(1 - q) * m.distance * L.unit}px)` };
    }
    return <span key={key} style={{ display: "inline-block", whiteSpace: "pre", color: colour, ...st }}>{content}</span>;
  };
  const k = out == null ? 0 : prog(f, out, out + 0.18 * fps, m.ease("exit"));
  return (
    <div style={{ fontFamily: b.family(font), fontWeight: weight ?? L.weight(name), fontSize: px, lineHeight, letterSpacing: tracking ?? L.tracking(name), color: b.color(color ?? "fg"), textAlign: align, opacity: 1 - k, transform: k ? `translateY(${-m.distance * L.unit * k}px)` : undefined, ...style }}>
      {ls.map((line, li) => (
        <div key={li}>
          {by === "line"
            ? unit(line, li)
            : line.split(" ").filter(Boolean).map((w, wi, arr) => {
                const col = acc.has(w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "")) ? accCol : undefined;
                return (
                  <React.Fragment key={wi}>
                    {by === "word" ? unit(w, wi, col) : <span style={{ display: "inline-block", whiteSpace: "nowrap" }}>{[...w].map((c, ci) => unit(c, ci, col))}</span>}
                    {wi < arr.length - 1 ? " " : ""}
                  </React.Fragment>
                );
              })}
        </div>
      ))}
    </div>
  );
};
