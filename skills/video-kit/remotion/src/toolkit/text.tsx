// Scene toolkit, text: one reveal component, split per char, word or line. See remotion/TOOLKIT.md.
import React from "react";
import { Easing, useCurrentFrame, useVideoConfig } from "remotion";
import { useBrand } from "../lib/brand";
import { mix, prog, useMotion } from "../lib/motion";
import { useLayout } from "../lib/layout";
import { useText as useTextRules } from "../lib/text";
import { useScene } from "../lib/motion";
import { fitText, roleMin } from "./fit";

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
  /** one frame per unit instead of at + stagger, for words on beats: a list (continued at its last interval when
   *  the text has more units) or (i, count) => frame, so the timing follows however many words there are now */
  times?: number[] | ((i: number, count: number) => number);
  stagger_ms?: number;
  /** every unit has started within this many ms of `at`: the stagger tightens when the text gets longer */
  within_ms?: number;
  /** exact font size in px (FitText sets it); wins over `size` */
  px?: number;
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

export const Reveal: React.FC<RevealProps> = ({ text, lines, by = "word", kind = "rise", at = 0, times, stagger_ms, within_ms, px: pxProp, out, size = "headline", weight, color, font = "display", align = "left", lineHeight = 1.1, tracking, accent, accentColor, style }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const m = useMotion();
  const b = useBrand();
  const L = useLayout();
  const clean = useTextRules();
  const ls = (lines ?? (text ?? "").split("\n")).map((l) => clean(l));
  const name = typeof size === "string" ? size : "headline";
  const px = pxProp ?? Math.max(L.type(size), 26 * L.unit);
  const count = by === "line" ? ls.length : ls.reduce((a, l) => a + (by === "word" ? l.split(" ").filter(Boolean).length : [...l.replace(/\s+/g, "")].length), 0);
  const each = m.stagger(1, stagger_ms);
  const step = within_ms != null && count > 1 ? Math.min(each, m.ms(within_ms) / (count - 1)) : each;
  const startOf = (i: number) => {
    if (typeof times === "function") return times(i, count);
    if (times?.length) return i < times.length ? times[i] : times[times.length - 1] + (i - times.length + 1) * (times.length > 1 ? times[times.length - 1] - times[times.length - 2] : step);
    return at + i * step;
  };
  const tilt = m.tokens.tilt_deg || 5;
  const acc = new Set((accent ?? []).map((w) => w.toLowerCase()));
  const accCol = b.color(accentColor ?? "accent");
  let n = 0;
  const unit = (content: string, key: React.Key, colour?: string) => {
    const i = n++;
    const s = startOf(i);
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

/* ---------- text as data: shots.json -> text -> the scene ---------- */
export type TextField = {
  /** false when the shot has no such field (value is then "") */
  has: boolean;
  value: string; words: string[];
  role: string; max_chars?: number; hard_max_chars?: number; max_lines?: number;
  /** the box [w, h] and designed size the scene-builder wrote next to the limits, if any (frame px) */
  box_px?: number[]; size_px?: number;
};
const warnedField = new Set<string>();
/** One text field of this shot (shots.json `text.<field>`), with the user's text rules applied. Scenes never type
 *  words: every word on screen comes from here, so the user can change it without touching the scene. */
export function useText(field: string): TextField {
  const sc = useScene();
  const clean = useTextRules();
  const f = sc.text?.[field];
  if (!f && !warnedField.has(`${sc.id}:${field}`)) {
    warnedField.add(`${sc.id}:${field}`);
    console.warn(`[video-kit] shot ${sc.id} has no text field "${field}" in shots.json`);
  }
  const value = clean(String(f?.value ?? ""));
  return { has: !!f, value, words: value.split(/\s+/).filter(Boolean), role: f?.role ?? "headline", max_chars: f?.max_chars, hard_max_chars: f?.hard_max_chars, max_lines: f?.max_lines, box_px: f?.box_px, size_px: f?.size_px };
}

export type FitTextProps = Omit<RevealProps, "text" | "lines" | "px" | "size"> & {
  /** the shot's text field to draw */
  field?: string;
  /** or words that are not a field (the brand's name) */
  text?: string;
  /** the box it must stay inside, frame px: width always, height optional. Default: the field's box_px, else the
   *  width of the safe area. With x and y the block is placed there. */
  box?: { w: number; h?: number; x?: number; y?: number };
  /** the designed size: a type-scale name or px at a 1080 frame. Default: the field's size_px, else "headline". */
  size?: string | number;
  /** the smallest size in px; default the role's minimum (toolkit ROLE_MIN) */
  min?: number;
  role?: string;
  max_lines?: number;
};
/** Draws a text field at its designed size while the words fit, shrinks it down to the role's minimum when they do
 *  not, wraps to max_lines and never leaves its box. Takes every <Reveal> prop for the entrance. */
export const FitText: React.FC<FitTextProps> = ({ field, text, box, size, min, role, max_lines, style, ...rest }) => {
  const sc = useScene();
  const b = useBrand();
  const L = useLayout();
  const clean = useTextRules();
  const f = field ? sc.text?.[field] : undefined;
  const value = clean(String(text ?? f?.value ?? ""));
  const bx = box ?? (f?.box_px ? { w: f.box_px[0], h: f.box_px[1] } : { w: L.w - 2 * L.safe.x });
  const designed = size ?? f?.size_px ?? "headline";
  const name = typeof designed === "string" ? designed : "headline";
  const short = Math.min(L.w, L.h);
  const fit = fitText({
    text: value, family: b.family(rest.font ?? "display"), weight: rest.weight ?? L.weight(name), tracking: parseFloat(rest.tracking ?? L.tracking(name)) || 0,
    size: L.type(designed), min: min ?? roleMin(role ?? f?.role, short), width: bx.w, height: bx.h, max_lines: max_lines ?? f?.max_lines, lineHeight: rest.lineHeight ?? 1.1,
  });
  const place: React.CSSProperties = bx.x != null && bx.y != null ? { position: "absolute", left: bx.x, top: bx.y, width: bx.w } : { width: bx.w };
  return <Reveal {...rest} lines={fit.lines} px={fit.px} style={{ whiteSpace: "nowrap", ...place, ...style }} />;
};
