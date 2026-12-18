/**
 * KaraokeCaptions  the whole caption line shows; each word turns the accent colour as it is spoken.
 *                  props: words [{ w, start, end }] in seconds on the whole video's timeline (words.json from
 *                         scripts/transcribe.mjs --script), y (px at 1080 for the line's centre; default chest height:
 *                         1470 of 1920 on 9:16, 0.85 h on wide), until_s (no captions after this), maxWords (6),
 *                         maxChars (30 at 9:16, 44 wide), box (role or css colour of the box; default fg at 92 %),
 *                         color (text), active (spoken word; default "highlight" role, else accent), size (px at 1080, 44)
 *                  video.json text.noPeriods drops sentence periods (decimals and web addresses stay).
 *                  Lines break after punctuation, at pauses over 0.6 s, or when the line gets long. A line shows from
 *                  just before its first word until the next line starts (at most 0.6 s after its last word).
 *                                                                               Used in: talking head, explainer
 */
import React from "react";
import { useBrand, withAlpha } from "../../lib/brand";
import { prog, useMotion, useScene } from "../../lib/motion";
import { useLayout } from "../../lib/layout";
import { useCurrentFrame } from "remotion";
import { stripWordPeriod, useTextRules } from "./textRules";

export type CapWord = { w: string; start: number; end: number };
export type CapLine = { start: number; end: number; words: CapWord[] };

/** Group words into caption lines. */
export function captionLines(words: CapWord[], maxWords = 6, maxChars = 30): CapLine[] {
  const out: CapLine[] = [];
  let cur: CapWord[] = [];
  const flush = () => {
    if (cur.length) out.push({ start: cur[0].start, end: cur[cur.length - 1].end, words: cur });
    cur = [];
  };
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const chars = cur.reduce((n, x) => n + x.w.length + 1, 0) + w.w.length;
    const gap = cur.length ? w.start - cur[cur.length - 1].end : 0;
    if (cur.length && (cur.length >= maxWords || chars > maxChars || gap > 0.6)) flush();
    cur.push(w);
    const next = words[i + 1];
    // break after punctuation, unless it would leave a single word hanging on its own
    if (/[.,!?;:]$/.test(w.w) && cur.length >= 2) flush();
    else if (/[.!?]$/.test(w.w)) flush();
    if (next && next.start - w.end > 0.6) flush();
  }
  flush();
  for (let i = 0; i < out.length; i++) {
    const nx = out[i + 1];
    out[i].start = Math.max(0, out[i].start - 0.08);
    out[i].end = nx ? Math.min(nx.start - 0.08, out[i].end + 0.6) : out[i].end + 0.6;
  }
  return out;
}

export const KaraokeCaptions: React.FC<{
  words?: CapWord[]; y?: number; until_s?: number; maxWords?: number; maxChars?: number; box?: string; color?: string; active?: string; size?: number;
}> = ({ words, y, until_s, maxWords, maxChars, box, color, active, size = 44 }) => {
  const b = useBrand();
  const m = useMotion();
  const L = useLayout();
  const f = useCurrentFrame();
  const sc = useScene();
  const rules = useTextRules();
  const lines = React.useMemo(() => captionLines(words ?? [], maxWords ?? 6, maxChars ?? (L.vertical ? 30 : 44)), [words, maxWords, maxChars, L.vertical]);
  const t = (sc.from + f) / m.fps;
  if (!lines.length || (until_s != null && t >= until_s)) return null;
  const line = lines.find((l) => t >= l.start && t < l.end);
  if (!line) return null;
  const i = prog(t, line.start, line.start + m.dur("micro") / m.fps, m.ease("enter"));
  const raw = (b.raw.roles ?? {}) as Record<string, string>;
  const hi = b.color(active ?? (raw.highlight ? "highlight" : "accent"));
  const fill = box ? b.color(box) : withAlpha(b.fg(), 0.92);
  const text = color ? b.color(color) : "#ffffff";
  const cy = (y ?? (L.vertical ? (1470 / 1920) * L.h / L.unit : 0.85 * L.h / L.unit)) * L.unit;
  const px = size * L.unit;
  return (
    <div style={{ position: "absolute", left: 0, width: L.w, top: cy, transform: `translateY(-50%) translateY(${(1 - i) * 10 * L.unit}px)`, display: "flex", justifyContent: "center", opacity: i, pointerEvents: "none" }}>
      <div style={{ background: fill, color: text, fontFamily: b.family("captions"), fontWeight: b.scale("caption")?.weight ?? 600, fontSize: px, lineHeight: 1.25, padding: `${18 * L.unit}px ${34 * L.unit}px`, borderRadius: Math.min(b.radius, 10) * L.unit, maxWidth: L.w - 2 * L.safe.x * 0.75, textAlign: "center" }}>
        {line.words.map((w, j) => (
          <span key={j} style={{ color: t >= w.start ? hi : text }}>
            {rules.noPeriods ? stripWordPeriod(w.w) : w.w}
            {j < line.words.length - 1 ? " " : ""}
          </span>
        ))}
      </div>
    </div>
  );
};
