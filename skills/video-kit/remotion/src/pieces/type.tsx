/**
 * Type pieces. All read the brand font, colours and motion tokens.
 *
 * Words         core: lines of words with a reveal. props: text ("\n" = new line) | lines[], at (frame), times[] (frame per
 *               word), reveal (stamp | mask-up | line-stagger | word-stagger | fade-up | blur-in | typewriter | scramble |
 *               scale-pop | draw-on | none; default motion_tokens.type_reveal; unknown -> fade-up with a warning),
 *               stagger_ms, size (type-scale name or px at 1080), weight, color, align, style, exitAt, exit (rise | mask-down)
 * WordStamp     words land one at a time, slightly big and tilted, then settle.          Used in: launch, reel
 * LineReveal    each line slides up from behind an invisible edge.                       Used in: all
 * BigStatement  one short line, sized to fill the frame.                                 Used in: launch, testimonial, reel
 * NumberRoll    a figure counts or rolls to its value. props: value, from, decimals, prefix, suffix, at, dur, mode (roll|count)
 *                                                                                        Used in: feature, testimonial, explainer
 * Highlight     a bar in the accent colour sweeps in behind a word or phrase. props: at, color, children
 *                                                                                        Used in: feature, explainer, testimonial
 * KaraokeCaptions  whole line shows, each word lights up as it is spoken (./type/KaraokeCaptions.tsx).
 */
import React from "react";
import { Easing, useCurrentFrame } from "remotion";
import { useBrand, useText } from "../lib/brand";
import { mix, prog, useMotion, useScene } from "../lib/motion";
import { useLayout } from "../lib/layout";

export type Reveal = "stamp" | "mask-up" | "line-stagger" | "word-stagger" | "fade-up" | "blur-in" | "typewriter" | "scramble" | "scale-pop" | "draw-on" | "none";
export const REVEALS: Reveal[] = ["stamp", "mask-up", "line-stagger", "word-stagger", "fade-up", "blur-in", "typewriter", "scramble", "scale-pop", "draw-on", "none"];
const warned = new Set<string>();
const checkReveal = (r: string): Reveal => {
  if ((REVEALS as string[]).includes(r)) return r as Reveal;
  if (!warned.has(r)) {
    warned.add(r);
    console.warn(`[video-kit] unknown type reveal "${r}", using fade-up`);
  }
  return "fade-up";
};
const GLYPHS = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789";

/**
 * The shot's `type` directions (video.json scenes[].type), provided per scene by Video.tsx. Every Words in the scene
 * uses them unless the piece is given its own value: reveal, stagger_ms, size, speed_cps (typewriter), within_ms
 * (whole reveal done within this time), weight.
 */
export type TypeSpec = { reveal?: string; stagger_ms?: number; size?: string | number; speed_cps?: number; cps?: number; within_ms?: number; weight?: number };
export const TypeCtx = React.createContext<TypeSpec>({});
export const useTypeSpec = () => React.useContext(TypeCtx);

export type WordsProps = {
  text?: string;
  lines?: string[];
  at?: number;
  times?: number[];
  reveal?: Reveal | string;
  stagger_ms?: number;
  size?: string | number;
  weight?: number;
  color?: string;
  align?: "left" | "center" | "right";
  style?: React.CSSProperties;
  exitAt?: number;
  exit?: "rise" | "mask-down";
  lineHeight?: number;
  font?: string;
  /** size used when neither the piece nor the shot's type.size sets one */
  defaultSize?: string | number;
  /** typewriter speed, characters per second */
  speed_cps?: number;
  /** compress the whole reveal into this many ms */
  within_ms?: number;
};

export const splitLines = (text?: string, lines?: string[]) => lines ?? (text ?? "").split("\n");

/** Typewriter state for line `li`: characters shown, whether this line holds the caret, whether it is typing now.
 *  `times` (optional) gives each word's start frame; otherwise letters follow on at `perChar` frames. */
function typeState(ls: string[], li: number, f: number, start: number, perChar: number, times?: number[]) {
  // flatten to words with their global char offsets
  let shownTotal = 0, typing = false, t = start, wi = 0, offset = 0;
  const lineStarts: number[] = [];
  for (let l = 0; l < ls.length; l++) {
    lineStarts.push(offset);
    const words = ls[l].split(" ");
    for (let k = 0; k < words.length; k++) {
      const len = words[k].length + (k < words.length - 1 ? 1 : 0);
      const s = times?.[wi] ?? t;
      const n = Math.max(0, Math.min(len, Math.floor((f - s) / perChar) + 1));
      if (f >= s) {
        shownTotal = offset + n;
        if (n < len) typing = true;
      }
      t = s + len * perChar;
      offset += len;
      wi++;
    }
  }
  lineStarts.push(offset);
  const a = lineStarts[li], z = lineStarts[li + 1];
  const shown = Math.max(0, Math.min(z - a, shownTotal - a));
  const caretLine = Math.max(0, lineStarts.findIndex((x, i) => i < ls.length && shownTotal >= x && (shownTotal < lineStarts[i + 1] || i === ls.length - 1)));
  return { shown, typing, here: caretLine === li };
}

export const Words: React.FC<WordsProps> = ({ text, lines, at, times, reveal, stagger_ms, size: sizeProp, weight, color, align = "left", style, exitAt, exit = "rise", lineHeight = 1.12, font, defaultSize = "headline", speed_cps, within_ms }) => {
  const f = useCurrentFrame();
  const b = useBrand();
  const m = useMotion();
  const L = useLayout();
  const sc = useScene();
  const ts = useTypeSpec();
  const size = sizeProp ?? ts.size ?? defaultSize;
  const start = at ?? sc.enter;
  const mode = checkReveal(reveal ?? ts.reveal ?? b.tokens.type_reveal);
  const px = L.type(size as any);
  const clean = useText();
  const ls = splitLines(text, lines).map((l) => clean(l));
  const nWords = ls.reduce((x, l) => x + l.split(" ").filter(Boolean).length, 0);
  let step = m.ms(stagger_ms ?? ts.stagger_ms ?? (mode === "stamp" ? Math.max(b.tokens.stagger_ms, 70) : b.tokens.stagger_ms));
  const within = within_ms ?? ts.within_ms;
  let wordDur = m.dur("base");
  if (within != null && nWords > 1) {
    // the whole line is in by `within`: shorten each word and the gaps to fit
    const W = m.ms(within);
    if (wordDur + (nWords - 1) * step > W) {
      wordDur = Math.min(wordDur, W * 0.6);
      step = (W - wordDur) / (nWords - 1);
    }
  }
  weight = weight ?? ts.weight;
  const tilt = b.tokens.tilt_deg || 5;
  const sec = m.fps;
  const k = exitAt == null ? 0 : prog(f, exitAt, exitAt + m.dur("micro") * 1.2, m.ease("exit"));
  const drop = m.ease("drop");
  const enterE = m.ease("enter");
  let n = 0;
  const baseStyle: React.CSSProperties = {
    position: "absolute",
    fontFamily: font ?? b.family("display"),
    fontWeight: weight ?? L.weight(typeof size === "string" ? size : "headline"),
    fontSize: px,
    lineHeight,
    letterSpacing: L.tracking(typeof size === "string" ? size : "headline"),
    color: b.color(color ?? "fg"),
    textAlign: align,
    whiteSpace: "nowrap",
    ...style,
  };
  if (exit === "rise" && k > 0) {
    baseStyle.transform = `${style?.transform ?? ""} translateY(${-L.unit * 50 * k}px)`;
    baseStyle.opacity = 1 - k;
  }
  return (
    <div style={baseStyle}>
      {ls.map((line, li) => {
        const lineStart = start + li * step * 2.2;
        if (mode === "mask-up" && exit !== "mask-down") {
          // each word rises from behind its own edge, `step` apart
          const words = line.split(" ");
          return (
            <div key={li}>
              {words.map((w, wi) => {
                const i = n++;
                const s0 = Math.round(times?.[i] ?? start + i * step);
                const e = prog(f, s0, s0 + wordDur, enterE);
                return (
                  <React.Fragment key={wi}>
                    <span style={{ display: "inline-block", overflow: "hidden", verticalAlign: "top", paddingBottom: "0.1em", marginBottom: "-0.1em" }}>
                      <span style={{ display: "inline-block", transform: `translateY(${(1 - e) * 110}%)` }}>{w || "\u00a0"}</span>
                    </span>
                    {wi < words.length - 1 ? " " : ""}
                  </React.Fragment>
                );
              })}
            </div>
          );
        }
        if (mode === "mask-up" || exit === "mask-down") {
          const e = mode === "mask-up" ? prog(f, lineStart, lineStart + m.dur("base"), enterE) : 1;
          const out = exit === "mask-down" && exitAt != null ? prog(f, exitAt + li * step, exitAt + li * step + m.dur("micro") * 2, m.ease("exit")) : 0;
          return (
            <div key={li} style={{ overflow: "hidden", paddingBottom: "0.08em", marginBottom: "-0.08em" }}>
              <div style={{ transform: `translateY(${(1 - e) * 110 + out * 110}%)` }}>{line || "\u00a0"}</div>
            </div>
          );
        }
        if (mode === "line-stagger") {
          const e = prog(f, lineStart, lineStart + m.dur("base"), enterE);
          return <div key={li} style={{ opacity: prog(f, lineStart, lineStart + m.dur("micro") * 2), transform: `translateY(${(1 - e) * m.distance * L.unit * 0.7}px)` }}>{line || "\u00a0"}</div>;
        }
        if (mode === "typewriter") {
          const cps = speed_cps ?? ts.speed_cps ?? ts.cps;
          const perChar = cps ? m.fps / cps : m.ms(Math.max(28, (stagger_ms ?? b.tokens.stagger_ms) * 0.6));
          const tw = typeState(ls, li, f, start, perChar, times);
          // caret: steady while typing, blinks (530 ms) while waiting; only on the line being typed (or the last line)
          const period = m.ms(530);
          const caretOn = tw.here && (tw.typing || Math.floor(f / period) % 2 === 0);
          return (
            <div key={li}>
              {line.slice(0, tw.shown)}
              {tw.here ? <span style={{ display: "inline-block", width: "0.055em", marginLeft: "0.03em", marginRight: "-0.085em", height: "0.9em", verticalAlign: "-0.12em", background: "currentColor", opacity: caretOn ? 1 : 0 }} /> : null}
              <span style={{ opacity: 0 }}>{line.slice(tw.shown)}</span>
            </div>
          );
        }
        if (mode === "draw-on") {
          const e = prog(f, lineStart, lineStart + m.dur("slow"), m.ease("move"));
          const fill = prog(f, lineStart + m.dur("slow") * 0.7, lineStart + m.dur("slow") * 1.3);
          return (
            <div key={li} style={{ position: "relative" }}>
              <div style={{ WebkitTextStroke: `${Math.max(1, px / 60)}px currentColor`, WebkitTextFillColor: "transparent", clipPath: `inset(-10% ${(1 - e) * 100}% -10% 0)` }}>{line || "\u00a0"}</div>
              <div style={{ position: "absolute", inset: 0, opacity: fill }}>{line}</div>
            </div>
          );
        }
        const words = line.split(" ");
        return (
          <div key={li}>
            {words.map((w, wi) => {
              const i = n++;
              const s = times?.[i] ?? start + i * step;
              let st: React.CSSProperties = {};
              if (mode === "stamp") {
                const q = prog(f, s - 0.1 * sec, s + 0.16 * sec, drop);
                st = { opacity: prog(f, s - 0.1 * sec, s - 0.02 * sec), transform: `translateY(${-0.3 * (1 - q)}em) scale(${mix(1.14, 1, q)}) rotate(${(i % 2 ? tilt : -tilt) * (1 - q)}deg)` };
              } else if (mode === "word-stagger") {
                const e = prog(f, s, s + m.dur("base"), enterE);
                st = { opacity: prog(f, s, s + m.dur("micro") * 1.5), transform: `translateY(${(1 - e) * m.distance * L.unit * 0.6}px)` };
              } else if (mode === "scale-pop") {
                const q = m.springIn(f, s);
                st = { opacity: prog(f, s, s + 3), transform: `scale(${mix(0.6, 1, q)})` };
              } else if (mode === "blur-in") {
                const e = prog(f, s, s + m.dur("slow"), enterE);
                st = { opacity: e, filter: `blur(${(1 - e) * 14 * L.unit}px)` };
              } else if (mode === "scramble") {
                const settleAt = s + m.dur("base");
                if (f < s) st = { opacity: 0 };
                else if (f < settleAt) {
                  const r = (k: number) => GLYPHS[Math.abs(Math.floor(Math.sin((f >> 1) * 12.9898 + k * 78.233 + i * 3.1) * 43758.5453)) % GLYPHS.length];
                  const done = Math.floor(((f - s) / (settleAt - s)) * w.length);
                  const txt = w.split("").map((ch, ci) => (ci < done ? ch : r(ci))).join("");
                  return (
                    <React.Fragment key={wi}>
                      <span style={{ display: "inline-block", fontVariantNumeric: "tabular-nums" }}>{txt}</span>
                      {wi < words.length - 1 ? " " : ""}
                    </React.Fragment>
                  );
                }
              } else if (mode === "fade-up") {
                const e = prog(f, start, start + m.dur("slow"), enterE);
                st = { opacity: e, transform: `translateY(${(1 - e) * m.distance * L.unit}px)` };
              }
              return (
                <React.Fragment key={wi}>
                  <span style={{ display: "inline-block", ...st }}>{w}</span>
                  {wi < words.length - 1 ? " " : ""}
                </React.Fragment>
              );
            })}
          </div>
        );
      })}
    </div>
  );
};

export const WordStamp: React.FC<WordsProps> = (p) => <Words {...p} reveal="stamp" />;
export const LineReveal: React.FC<WordsProps> = (p) => <Words {...p} reveal="mask-up" />;

/** px size at which `text` spans `target` px, measured with the loaded brand font (falls back to an estimate). */
export function fitPx(text: string, family: string, weight: number, trackingEm: number, target: number) {
  try {
    const ctx = document.createElement("canvas").getContext("2d")!;
    ctx.font = `${weight} 100px ${family}`;
    const w100 = ctx.measureText(text).width + trackingEm * 100 * Math.max(0, text.length - 1);
    return (target / Math.max(1, w100)) * 100;
  } catch {
    return target / (text.length * 0.5);
  }
}

/** One short line sized to fill the frame width inside the safe area (or at the shot's type.size, if given). */
export const BigStatement: React.FC<WordsProps & { fill?: number; y?: number }> = ({ fill: fillProp, y, ...p }) => {
  const fillGiven = fillProp != null;
  const fill = fillProp ?? 0.84;
  const L = useLayout();
  const b = useBrand();
  const ts = useTypeSpec();
  const clean = useText();
  const lines = splitLines(p.text, p.lines).map((l) => clean(l));
  const longest = lines.reduce((a, l) => (l.length > a.length ? l : a), "");
  const given = p.size ?? ts.size;
  const weight = p.weight ?? ts.weight ?? L.weight("display");
  const trackingEm = parseFloat(L.tracking("display")) || -0.02;
  // an explicit `fill` is honoured up to 30 % of the frame height; the default fit is capped a little lower
  const cap = fillGiven ? L.h * 0.3 : Math.max(L.type("display") * 1.6, L.h * 0.14);
  const fit = Math.min(cap, fitPx(longest, b.family("display"), weight, trackingEm, (L.w - 2 * L.safe.x) * fill));
  const px = given != null ? L.type(given as any) : fit;
  const h = px * (p.lineHeight ?? 1.12) * lines.length;
  return <Words {...p} weight={weight} size={px / L.unit} align="center" style={{ left: 0, width: L.w, top: y ?? (L.h - h) / 2, ...p.style }} />;
};

/** A figure that rolls (digit columns) or counts to its value. */
export const NumberRoll: React.FC<{
  value: number; from?: number; decimals?: number; prefix?: string; suffix?: string; at?: number; dur?: number; mode?: "roll" | "count";
  size?: string | number; color?: string; style?: React.CSSProperties; weight?: number; align?: "left" | "center";
}> = ({ value, from = 0, decimals = 0, prefix = "", suffix = "", at, dur, mode = "roll", size = "display", color, style, weight, align = "left" }) => {
  const f = useCurrentFrame();
  const b = useBrand();
  const m = useMotion();
  const L = useLayout();
  const sc = useScene();
  const s = at ?? sc.enter;
  const d = dur ?? m.dur("hero");
  const q = prog(f, s, s + d, Easing.bezier(0.3, 0.2, 0.3, 1));
  const fmt = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const px = L.type(size as any);
  const base: React.CSSProperties = {
    position: "absolute", fontFamily: b.family("display"), fontWeight: weight ?? L.weight("display"), fontSize: px, lineHeight: 1,
    letterSpacing: L.tracking("display"), color: b.color(color ?? "fg"), fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", textAlign: align, ...style,
  };
  const clean = useText();
  suffix = clean(suffix);
  prefix = clean(prefix);
  // Counts from `from` with tabular figures and no padded zeros. The final value reserves its width, so the number
  // grows in place instead of jittering. ("roll" and "count" render the same way; kept as names for the director.)
  const v = q >= 1 ? value : mix(from, value, q);
  const shown = prefix + fmt(v) + suffix;
  const final = prefix + fmt(value) + suffix;
  const anchor = align === "center" ? "center" : "left";
  return (
    <div style={base}>
      <span style={{ position: "relative", display: "inline-block" }}>
        <span style={{ visibility: "hidden" }}>{final}</span>
        <span style={{ position: "absolute", top: 0, right: anchor === "center" ? undefined : 0, left: anchor === "center" ? "50%" : undefined, transform: anchor === "center" ? "translateX(-50%)" : undefined, whiteSpace: "nowrap", opacity: prog(f, s - 2, s + 4) }}>{shown}</span>
      </span>
    </div>
  );
};

/** Accent bar that sweeps in behind its children. */
export const Highlight: React.FC<{ at?: number; color?: string; children: React.ReactNode; height?: number }> = ({ at, color, children, height = 0.42 }) => {
  const f = useCurrentFrame();
  const b = useBrand();
  const m = useMotion();
  const sc = useScene();
  const s = at ?? sc.enter + m.dur("base");
  const e = prog(f, s, s + m.dur("base"), m.ease("move"));
  return (
    <span style={{ position: "relative", display: "inline-block" }}>
      <span style={{ position: "absolute", left: "-0.06em", right: "-0.06em", bottom: "0.06em", height: `${height}em`, background: b.color(color ?? "accent"), transform: `scaleX(${e})`, transformOrigin: "0 50%", zIndex: 0 }} />
      <span style={{ position: "relative" }}>{children}</span>
    </span>
  );
};

export { KaraokeCaptions, captionLines } from "./type/KaraokeCaptions";
