/**
 * Choreographed moves: scenes where something physical happens, so a film feels alive instead of a slideshow.
 * All brand-driven (shapes, devices, colours, fonts, motion tokens); pair them with `carry` objects (pieces/carry.tsx)
 * so an element survives the cut into the next shot. Times are frames local to the scene.
 *
 * pile-sweep       brand shapes drop on the beat (one per beat, then halves, quarters, eighths) around a stamped line;
 *                  then one big brand shape (a hand, a sheet, any brand shape) sweeps across and pushes everything off.
 *                  props: text, wordTimes, size, y, start, until, pool, exclude, seed, avoid,
 *                         sweep { shape, color, at, dur, size (share of frame height), rotate [from, to], dir (left) }
 * screen-fill      a device holds a real screen under a headline; then the device grows until its screen fills the
 *                  frame and the page itself is the picture (and can keep scrolling).
 *                  props: bg, text, textAt, textSize, textY, device, frame, solid, fill, media, mediaWidth, mediaOffset,
 *                         x, y, size, enter (match | rise), fillAt, fillDur, scroll {from, to, at, dur}
 * tagline-closeup  a longer phrase closes up into the name by removing letters (the letters of the name stay and slide
 *                  together), then settles larger and higher. With brand.logo_build it uses the logo's own parts
 *                  (set letters: true to close up the type instead).
 *                  props: bg, color, from (phrase), to (name; default brand wordmark text or name), at, closeAt, closeDur,
 *                         size, sizeClosed (px at 1080), y, yClosed, font (role), swap {items, times, x, y, size, exitAt}
 * color-bridge     a short flat brand-colour beat between scenes (optionally one stamped word or one brand shape).
 *                  props: bg, text, size, shape, shapeColor, shapeSize
 * drop-flip        = flip (a device drops in at a tilt, the background changes behind it, the screen turns over)
 * team-pop         = team (people pop up one per beat on their own colours and patterns)
 */
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import type { SceneProps } from "../types";
import { mix, prog, useBeat, useMotion } from "../lib/motion";
import { useLayout } from "../lib/layout";
import { shapeUri, useSvg } from "../lib/assets";
import { Img } from "remotion";
import { useText } from "../lib/text";
import { Words, fitPx } from "../pieces/type";
import { Shape, ShapeMotif } from "../pieces/objects";
import { Device, deviceSizeFrom, fitDevice, screenGeom } from "../pieces/screens";
import { FlipScene, LogoBuildScene, TeamScene } from "./scenes";
import { wordmarkOf } from "./scenes-ui";

/* ---------- pile-sweep ---------- */
export const PileSweep: React.FC<SceneProps> = ({ brand: b, props: p, dur, enter }) => {
  const L = useLayout();
  const f = useCurrentFrame();
  const m = useMotion();
  const bg = b.color(p.bg ?? "bg");
  const sw = p.sweep ?? {};
  const sweepDur = sw.dur ?? Math.round(0.9 * m.fps);
  const sweepAt = sw.at ?? dur - sweepDur;
  const shapeName: string | undefined = sw.shape ?? b.shapes.find((s) => /hand/i.test(s.name))?.name ?? b.shapes[0]?.name;
  const svg = useSvg(shapeName ? b.shape(shapeName) : undefined);
  const S = (sw.size ?? 1.09) * L.h;
  const s = prog(f, sweepAt, sweepAt + sweepDur, m.ease(sw.ease ?? [0.45, 0.05, 0.6, 0.95]));
  const handX = mix(L.w + S * 0.33, -S * 0.83, s);
  const lead = handX - S * 0.28; // the sweeping edge
  const sweeping = f >= sweepAt;
  const clear = sweeping ? lead : undefined;
  const lines = (p.text ?? "").split("\n").length;
  const textPx = L.type(p.size ?? "display");
  const [r0, r1] = sw.rotate ?? [-34, -8];
  return (
    <AbsoluteFill style={{ background: bg }}>
      <AbsoluteFill style={{ transform: `scale(${1 + 0.02 * prog(f, 0, sweepAt)})` }}>
        <ShapeMotif mode="pile" start={p.start ?? enter} until={p.until ?? sweepAt} seed={p.seed ?? 3} exclude={p.exclude ?? (shapeName ? [shapeName] : [])} pool={p.pool} avoid={p.avoid} keepClear={p.keepClear ?? !!p.text} items={p.items} times={p.times} clearX={clear} />
        <div style={{ position: "absolute", inset: 0, clipPath: sweeping ? `inset(0 ${Math.max(0, L.w - (lead + S * 0.2))}px 0 0)` : undefined }}>
          <Words text={p.text} times={p.wordTimes} at={p.textAt ?? enter} size={p.size} defaultSize="display" color={p.color ?? b.on(bg)} align="center"
            style={{ left: 0, width: L.w, top: p.y != null ? L.sy(p.y) : L.cy - (textPx * 1.12 * lines) / 2 }} />
        </div>
      </AbsoluteFill>
      {svg && sweeping && s < 1 ? (
        <Img src={shapeUri(svg, b.color(sw.color ?? "accent"), { paper: b.paper })} style={{ position: "absolute", width: S, height: S, left: handX - S / 2, top: -0.04 * L.h, transform: `rotate(${mix(r0, r1, s)}deg)` }} />
      ) : null}
      {!svg && sweeping && s < 1 ? <div style={{ position: "absolute", top: 0, bottom: 0, left: lead, width: L.w, background: b.color(sw.color ?? "accent") }} /> : null}
    </AbsoluteFill>
  );
};

/* ---------- screen-fill ---------- */
export const ScreenFill: React.FC<SceneProps> = ({ brand: b, props: p, dur, enter }) => {
  const L = useLayout();
  const f = useCurrentFrame();
  const m = useMotion();
  const bg = b.color(p.bg ?? "bg");
  const kind = p.device ?? "laptop";
  const frame = b.devices[kind];
  const svg = useSvg(frame?.shape);
  const band = p.text ? (p.textY ?? 72) * L.unit + L.type(p.textSize ?? "headline") * 1.15 + 36 * L.unit : 0;
  const S = deviceSizeFrom(p.size, kind, L.unit, L.h, !!frame) ?? fitDevice(kind, L.w, L.h, band, 0.94, !!frame);
  const g = screenGeom(kind, S, frame, svg?.viewBox, b.paper);
  const x0 = p.x != null ? L.sx(p.x) : L.cx, y0 = p.y != null ? L.sy(p.y) : band + (L.h - band) / 2;
  const fillAt = p.fillAt ?? Math.round(dur * 0.55);
  const fillDur = p.fillDur ?? m.dur("hero");
  const k = prog(f, fillAt, fillAt + fillDur, m.ease("move"));
  const scF = Math.max(L.w / g.sw, L.h / g.sh) * 1.01;
  const X = mix(x0, L.cx - g.dx * scF, k), Y = mix(y0, L.cy - g.dy * scF, k);
  const match = p.enter === "match";
  const e = match ? 1 : m.enter(f, enter, "slow");
  const rise = (1 - e) * (p.rise ?? b.tokens.distance_px * 4) * L.unit;
  const kick = match ? 1 + 0.03 * (1 - prog(f, 0, 0.45 * m.fps, m.ease("enter"))) : 1;
  const push = 1 + (p.push ?? 0.03) * prog(f, 0, fillAt);
  const sc = mix(push * kick, scF, k);
  const scroll = p.scroll ? { from: (p.scroll.from ?? 0) * L.unit, to: p.scroll.to * L.unit, at: p.scroll.at, dur: p.scroll.dur } : undefined;
  const textOut = prog(f, fillAt - m.dur("micro"), fillAt + m.dur("base"), m.ease("exit"));
  return (
    <AbsoluteFill style={{ background: bg }}>
      {p.text ? (
        <div style={{ position: "absolute", inset: 0, opacity: 1 - textOut, transform: `translateY(${-textOut * 40 * L.unit}px)` }}>
          <Words text={p.text} at={p.textAt ?? enter + (match ? Math.round(0.26 * m.fps) : 0)} size={p.textSize} defaultSize="headline" color={p.color ?? b.on(bg)} align="center" style={{ left: 0, width: L.w, top: (p.textY ?? 72) * L.unit }} />
        </div>
      ) : null}
      <div style={{ position: "absolute", left: X, top: Y + rise, transform: `scale(${sc})` }}>
        <Device kind={kind} size={S} color={p.frame} solid={p.solid} fill={p.fill ?? "#ffffff"} media={p.media} mediaWidth={p.mediaWidth ? p.mediaWidth * L.unit : g.sw}
          mediaOffset={p.mediaOffset ? [p.mediaOffset[0] * L.unit, p.mediaOffset[1] * L.unit] : undefined} scroll={scroll} focus={p.focus} marks={p.marks} />
      </div>
    </AbsoluteFill>
  );
};

/* ---------- tagline-closeup ---------- */
/** Which letters of `from` spell `to` (in order, ignoring case and spaces). null if they don't. */
export function closeupMask(from: string, to: string): boolean[] | null {
  const keep = Array(from.length).fill(false);
  const t = to.toLowerCase().replace(/\s+/g, "");
  let j = 0;
  for (let i = 0; i < from.length && j < t.length; i++) if (from[i].toLowerCase() === t[j]) { keep[i] = true; j++; }
  return j === t.length ? keep : null;
}

export const TaglineCloseup: React.FC<SceneProps> = (sp) => {
  const { brand: b, props: p, dur, enter } = sp;
  const L = useLayout();
  const f = useCurrentFrame();
  const m = useMotion();
  const clean = useText();
  const bg = b.color(p.bg ?? "bg");
  const color = p.color ? b.color(p.color) : b.on(bg);
  const wm = wordmarkOf(b, p.to, p.font);
  const from = clean(p.from ?? "");
  const to = p.to ?? wm.text ?? "";
  const mask = from ? closeupMask(from, to) : null;
  // the brand's own logo parts close up exactly (preferred), otherwise the letters do
  if (b.logoBuild && !p.letters) return <LogoBuildScene {...sp} props={{ ...p, closeAt: p.closeAt ?? Math.round(dur * 0.4), y: p.y, yClosed: p.yClosed }} />;
  const closeAt = p.closeAt ?? Math.round(dur * 0.4);
  const closeDur = p.closeDur ?? Math.round(1.5 * m.fps);
  const k = prog(f, closeAt, closeAt + closeDur, m.ease("move"));
  const family = wm.family;
  const weight = wm.weight;
  const pxOpen = (p.size ?? 190) * L.unit, pxClosed = (p.sizeClosed ?? 280) * L.unit;
  const px = mix(pxOpen, pxClosed, k);
  const yOpen = p.y != null ? L.sy(p.y) : L.cy - pxOpen * 0.6, yClosed = p.yClosed != null ? L.sy(p.yClosed) : L.cy - pxClosed * 0.6;
  const y = mix(yOpen, yClosed, k);
  const inn = prog(f, (p.at ?? enter) - 0.12 * m.fps, (p.at ?? enter) + 0.2 * m.fps, m.ease("drop"));
  const swap = p.swap;
  if (!mask) {
    // the name isn't spelled inside the phrase: the phrase leaves, the name lands
    return (
      <AbsoluteFill style={{ background: bg }}>
        <Words text={from} at={p.at ?? enter} exitAt={closeAt} exit="mask-down" size={pxOpen / L.unit} font={family} weight={weight} color={color} align="center" style={{ left: 0, width: L.w, top: yOpen }} />
        <Words text={to} at={closeAt + m.dur("base")} reveal="mask-up" size={pxClosed / L.unit} font={family} weight={weight} color={color} align="center" style={{ left: 0, width: L.w, top: yClosed }} />
      </AbsoluteFill>
    );
  }
  // width of every character at 100 px in the brand font
  const w100 = (() => {
    try {
      const ctx = document.createElement("canvas").getContext("2d")!;
      ctx.font = `${wm.style === "italic" ? "italic " : ""}${weight} 100px ${family}`;
      return from.split("").map((c) => ctx.measureText(c).width);
    } catch {
      return from.split("").map(() => 55);
    }
  })();
  const s = px / 100;
  const widths = from.split("").map((_, i) => w100[i] * s * (mask[i] ? 1 : 1 - k));
  const total = widths.reduce((a, c) => a + c, 0);
  let x = L.cx - total / 2;
  return (
    <AbsoluteFill style={{ background: bg }}>
      {swap ? <ShapeMotif mode="swap" items={swap.items} times={swap.times} start={enter} until={closeAt} x={swap.x != null ? L.sx(swap.x) : undefined} y={swap.y != null ? L.sy(swap.y) : undefined} size={(swap.size ?? 300) * L.unit} exitAt={swap.exitAt ?? closeAt} /> : null}
      <div style={{ position: "absolute", inset: 0, opacity: inn > 0 ? 1 : 0, transform: `translateY(${-50 * L.unit * (1 - inn)}px) scale(${mix(1.08, 1, inn)})` }}>
        {from.split("").map((c, i) => {
          const left = x;
          x += widths[i];
          const fade = mask[i] ? 1 : 1 - prog(k, 0.45, 0.85);
          return (
            <div key={i} style={{ position: "absolute", left, top: y, width: widths[i] + (mask[i] ? 2 : 0), overflow: "hidden", opacity: fade, height: px * 1.3 }}>
              <span style={{ fontFamily: family, fontWeight: weight, fontStyle: wm.style, fontSize: px, lineHeight: 1.2, color, whiteSpace: "pre" }}>{c}</span>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

/* ---------- color-bridge ---------- */
export const ColorBridge: React.FC<SceneProps> = ({ brand: b, props: p, enter }) => {
  const L = useLayout();
  const bg = b.color(p.bg ?? "accent");
  const S = (p.shapeSize ?? 360) * L.unit;
  return (
    <AbsoluteFill style={{ background: bg }}>
      {p.shape ? <Shape name={p.shape} color={p.shapeColor ?? b.on(bg)} size={S} style={{ left: L.cx - S / 2, top: L.cy - S / 2 }} /> : null}
      {p.text ? <Words text={p.text} at={p.textAt ?? Math.min(enter, 2)} reveal={p.reveal ?? "stamp"} size={p.size} defaultSize="display" color={p.color ?? b.on(bg)} align="center" style={{ left: 0, width: L.w, top: L.cy - L.type(p.size ?? "display") * 0.56 }} /> : null}
    </AbsoluteFill>
  );
};

export const moveScenes = {
  "pile-sweep": PileSweep,
  "screen-fill": ScreenFill,
  "tagline-closeup": TaglineCloseup,
  "color-bridge": ColorBridge,
  "drop-flip": FlipScene,
  "team-pop": TeamScene,
};
