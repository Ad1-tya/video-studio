// Scene toolkit, text fit: the designed size while the words fit, smaller down to the role's minimum when they do not,
// wrapped to the allowed lines, never wider or taller than the box. Measured with the brand font on a canvas, so the
// same words always give the same lines and size.

/** Smallest readable size per role, as a share of the frame's short side (the height in 16:9). */
export const ROLE_MIN: Record<string, number> = { headline: 0.06, number: 0.06, sub: 0.037, caption: 0.034, url: 0.03, label: 0.026, ui: 0.022 };
export const roleMin = (role: string | undefined, shortSide: number) => (ROLE_MIN[role ?? "headline"] ?? ROLE_MIN.sub) * shortSide;

let ctx: CanvasRenderingContext2D | null | undefined;
const widths = new Map<string, number>();
/** Width of `text` at 100 px in this font (0.55 em a character where there is no canvas). */
function width100(text: string, family: string, weight: number) {
  if (ctx === undefined) ctx = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  if (!ctx) return text.length * 55;
  const font = `${weight} 100px ${family}`;
  // the first frame can come before the brand font has loaded: measure again once it is there
  const ready = (document as any).fonts?.check?.(font) ? 1 : 0;
  const key = `${ready}|${font}|${text}`;
  let w = widths.get(key);
  if (w == null) {
    ctx.font = font;
    w = ctx.measureText(text).width;
    widths.set(key, w);
  }
  return w;
}

export type FitInput = {
  text: string; family: string; weight?: number;
  /** letter-spacing in em */
  tracking?: number;
  /** the designed font size in px */
  size: number;
  /** the smallest size it may shrink to, in px */
  min: number;
  /** the box: width always, height when the block must not grow past it */
  width: number; height?: number;
  max_lines?: number; lineHeight?: number;
};
export type FitResult = { px: number; lines: string[]; shrunk: boolean; fits: boolean };

const fitCache = new Map<string, FitResult>();
export function fitText(o: FitInput): FitResult {
  const weight = o.weight ?? 500, tracking = o.tracking ?? 0, lh = o.lineHeight ?? 1.1;
  const fontReady = typeof document !== "undefined" && (document as any).fonts?.check?.(`${weight} 100px ${o.family}`) ? 1 : 0;
  const key = JSON.stringify([o.text, o.family, weight, tracking, o.size, o.min, o.width, o.height ?? 0, o.max_lines ?? 0, lh, fontReady]);
  const hit = fitCache.get(key);
  if (hit) return hit;
  const paras = String(o.text ?? "").split("\n").map((p) => p.split(/\s+/).filter(Boolean));
  const w = (s: string, px: number) => (width100(s, o.family, weight) * px) / 100 + tracking * px * [...s].length;
  const space100 = width100("a a", o.family, weight) - width100("aa", o.family, weight);
  const tryAt = (px: number) => {
    const lines: string[] = [];
    let ok = true;
    for (const words of paras) {
      let line = "", lw = 0;
      for (const word of words) {
        const ww = w(word, px);
        if (ww > o.width) ok = false; // one word wider than the box
        const add = (space100 * px) / 100 + tracking * px + ww;
        if (line && lw + add > o.width) { lines.push(line); line = word; lw = ww; }
        else { lw = line ? lw + add : ww; line = line ? `${line} ${word}` : word; }
      }
      lines.push(line);
    }
    if (o.max_lines && lines.length > o.max_lines) ok = false;
    if (o.height && lines.length * px * lh > o.height) ok = false;
    return { ok, lines };
  };
  let res: FitResult | null = null;
  const floor = Math.min(o.min, o.size);
  // down to the role's minimum; below it only as the last resort, because overflowing is worse than small
  for (let px = o.size; px >= floor * 0.4; px = px > floor && px * 0.97 < floor ? floor : px * 0.97) {
    const t = tryAt(px);
    if (t.ok) { res = { px: Math.round(px * 2) / 2, lines: t.lines, shrunk: px < o.size, fits: px >= floor }; break; }
  }
  if (!res) res = { px: floor * 0.4, lines: tryAt(floor * 0.4).lines, shrunk: true, fits: false };
  if (!res.fits && typeof console !== "undefined") console.warn(`[video-kit] text does not fit at its minimum size: "${o.text.slice(0, 40)}"`);
  fitCache.set(key, res);
  return res;
}
