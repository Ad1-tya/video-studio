/**
 * Shared scenes. Templates are maps over these. Every scene takes { brand, props, dur, enter } and composes pieces.
 * Positions in props are in a 1920x1080 reference frame and are scaled to the real frame; leave them out to get a
 * layout that fits the ratio (vertical frames stack text over the product).
 * Times in props are frames, local to the scene (0 = the scene's `from`; `enter` = when its entry transition ends).
 */
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import type { SceneProps } from "../types";
import { mix, prog, useBeat, useMotion } from "../lib/motion";
import { useLayout } from "../lib/layout";
import { BigStatement, NumberRoll, Words } from "../pieces/type";
import { DropSettle, Shape, ShapeMotif } from "../pieces/objects";
import { Device, PushIn, ScrollPage, UICard, deviceHeight, deviceSizeFrom, fitDevice } from "../pieces/screens";
import { TeamGrid } from "../pieces/people";
import { EndCard, LogoBuild } from "../pieces/endings";
import { inLook, transitionEase } from "../pieces/transitions";
import { Img } from "remotion";
import { EndCardStack, moreScenes, ScreenHighlight, useStacked } from "./scenes-ui";
import { src } from "../lib/assets";

const Bg: React.FC<{ color: string }> = ({ color }) => <AbsoluteFill style={{ background: color }} />;

type TextBox = { x?: number; y?: number; w?: number; align?: "left" | "center" | "right" };

/** Where a headline goes, given a position name, in real pixels. */
function textBox(L: ReturnType<typeof useLayout>, pos: string | undefined, tb: TextBox = {}): React.CSSProperties {
  const align = tb.align ?? (pos === "left" ? "left" : "center");
  if (tb.x != null || tb.y != null) {
    const st: React.CSSProperties = { top: L.sy(tb.y ?? 120) };
    if (align === "center") Object.assign(st, { left: 0, width: L.w });
    else st.left = L.sx(tb.x ?? 140);
    return st;
  }
  if (pos === "left" && !L.vertical) return { left: L.safe.x + L.sx(20), top: L.h * 0.33 };
  if (pos === "bottom") return { left: 0, width: L.w, top: L.h - L.safe.y - L.type("headline") * 2.4 };
  return { left: 0, width: L.w, top: L.vertical ? L.safe.y + L.h * 0.04 : L.sy(72) };
}

/* ---------- pile: the brand's shapes pile up on the beat around a stamped line ---------- */
export const Pile: React.FC<SceneProps> = ({ brand: b, props: p, dur, enter }) => {
  const L = useLayout();
  const bg = b.color(p.bg ?? "bg");
  const lines = (p.text ?? "").split("\n").length;
  return (
    <AbsoluteFill style={{ background: bg }}>
      <PushIn to={p.push ?? 1.02}>

        <ShapeMotif mode="pile" start={p.start ?? enter} until={p.until ?? dur} seed={p.seed ?? 3} exclude={p.exclude} pool={p.pool} avoid={p.avoid} keepClear={p.keepClear ?? !!p.text} items={p.items} times={p.times} />
        {/* the line stays on top of the pile so it is always readable */}
        <Words text={p.text} times={p.wordTimes} at={p.textAt ?? enter} reveal={p.reveal ?? b.tokens.type_reveal} size={p.size} defaultSize="display"
          color={p.color ?? b.on(bg)} align="center" style={{ left: 0, width: L.w, top: p.y != null ? L.sy(p.y) : L.cy - (L.type(p.size ?? "display") * 1.12 * lines) / 2 }} />
      </PushIn>
    </AbsoluteFill>
  );
};

/* ---------- statement: one line, optionally with a hero object beside it ---------- */
export const Statement: React.FC<SceneProps> = ({ brand: b, props: p, dur, enter }) => {
  const L = useLayout();
  const f = useCurrentFrame();
  const m = useMotion();
  const bg = b.color(p.bg ?? "bg");
  const color = p.color ?? b.on(bg);
  const o = p.object;
  // beside an object, or placed by `textBox`: a positioned line; otherwise one line sized to fill the frame
  const textNode = o || p.textBox
    ? <Words text={p.text} times={p.wordTimes} at={p.textAt ?? enter} reveal={p.reveal} size={p.size} defaultSize="display" color={color} exitAt={p.exitAt} style={textBox(L, L.vertical ? "top" : "left", p.textBox)} align={p.textBox?.align ?? (L.vertical ? "center" : "left")} />
    : <BigStatement text={p.text} times={p.wordTimes} at={p.textAt ?? enter} reveal={p.reveal} size={p.size} color={color} exitAt={p.exitAt} fill={p.fill} y={p.y != null ? L.sy(p.y) : undefined} />;
  let obj: React.ReactNode = null;
  if (o) {
    const S = L.unit * (o.size ?? 900);
    const inner = o.device
      ? <Device kind={o.device} size={S} color={o.color} fill={o.fill ?? p.bg ?? "bg"} media={o.media} />
      : <Shape name={o.shape} color={o.color} size={S} style={{ left: -S / 2, top: -S / 2 }} />;
    const x = o.x != null ? L.sx(o.x) : L.vertical ? L.cx : L.w * 0.72;
    const y = o.y != null ? L.sy(o.y) : L.vertical ? L.h * 0.62 : L.cy;
    const exitTo = o.exitTo ? { x: L.sx(o.exitTo.x), y: L.sy(o.exitTo.y), scale: o.exitTo.scale ?? 1, rotate: o.exitTo.rotate ?? 0, dur: o.exitTo.dur } : undefined;
    obj = (
      <DropSettle at={o.at ?? enter} x={x} y={y} rest={o.rest ?? 0} from={o.from ?? (m.playful ? "top" : "below")} height={o.height ?? 90 * L.unit} rock={o.rock} bob={o.bob} exitAt={o.exitAt} exitTo={exitTo}>
        <div style={{ transform: o.drift ? `scale(${1 + o.drift * prog(f, enter, o.exitAt ?? dur)})` : undefined }}>{inner}</div>
      </DropSettle>
    );
  }
  return (
    <AbsoluteFill style={{ background: bg }}>
      {textNode}
      {obj}
    </AbsoluteFill>
  );
};

/* ---------- device: a real screen in a laptop, phone or browser, with a headline ---------- */
export const DeviceScene: React.FC<SceneProps> = ({ brand: b, props: p, dur, enter }) => {
  const L = useLayout();
  const f = useCurrentFrame();
  const m = useMotion();
  const fps = m.fps;
  const bg = b.color(p.bg ?? "bg");
  const kind = p.device ?? "laptop";
  const branded = !!b.devices[kind];
  const textPos0 = p.textPos ?? "top";
  // the headline band the device must stay clear of (top text), or the left half (side text)
  const lines = String(p.text ?? "").split("\n").length;
  const band = p.text && textPos0 === "top" ? (p.textY ?? 72) * L.unit + L.type(p.textSize ?? "headline") * 1.15 * lines + 36 * L.unit : 0;
  const side = !!p.text && textPos0 === "left" && !L.vertical;
  // size: px at 1080 for the device's width, a fraction (<= 1) of the frame height for its height, or (default) the
  // largest that fits the free area
  const S = deviceSizeFrom(p.size, kind, L.unit, L.h, branded) ?? (side ? fitDevice(kind, L.w * 0.5, L.h, 0, 0.92, branded) : fitDevice(kind, L.w, L.h, band, 0.94, branded));
  const H = deviceHeight(kind, S, branded);
  const x = p.x != null ? L.sx(p.x) : side ? L.w * 0.73 : L.cx;
  // `top` (px at 1080) places the frame's top edge; otherwise `y` is its centre (default: centred in the free area)
  const y = p.top != null ? p.top * L.unit + H / 2 : p.y != null ? L.sy(p.y) : band + (L.h - band) / 2;
  const mode = p.enter ?? (p.match ? "match" : "rise");
  const e = mode === "match" ? 1 : m.enter(f, enter + (p.deviceAt ?? 0), p.riseDur ?? "slow");
  const kick = mode === "match" && p.pushFrom == null ? 1 + 0.03 * (1 - prog(f, 0, 0.45 * fps, m.ease("enter"))) : 1;
  const push = (p.pushFrom ?? 1) + (p.push ?? 0.045) * prog(f, 0, dur);
  const fallAt = p.exit === "fall" ? (p.exitAt ?? dur - 0.34 * fps) : null;
  const fall = fallAt == null ? 0 : prog(f, fallAt, fallAt + 0.44 * fps, m.ease("exit"));
  const on = prog(f, -0.04 * fps, 0.3 * fps, m.ease("enter"));
  // `rise`: px (at 1080) the frame travels up as it enters; default four times the brand's distance
  const rise = mode === "rise" ? (1 - e) * (p.rise ?? b.tokens.distance_px * 4) * L.unit : 0;
  const origin = p.pushOrigin === "top" ? `0px ${-H / 2}px` : p.pushOrigin === "center" ? "0 0" : "0 -300px";
  const scale = mode === "scale" ? mix(0.85, 1, e) : 1;
  const textPos = p.textPos ?? "top";
  const off = p.mediaOffset ? [p.mediaOffset[0] * L.unit, p.mediaOffset[1] * L.unit] as [number, number] : undefined;
  const scroll = p.scroll ? { from: (p.scroll.from ?? 0) * L.unit - (mode === "match" ? (1 - on) * 60 * L.unit : 0), to: p.scroll.to * L.unit, at: p.scroll.at, dur: p.scroll.dur } : undefined;
  return (
    <AbsoluteFill style={{ background: bg }}>
      {p.text ? <Words text={p.text} times={p.wordTimes} at={p.textAt ?? enter + (mode === "match" ? 0.26 * fps : 0)} reveal={p.reveal} size={p.textSize} defaultSize="headline" color={p.color ?? b.on(bg)} align={textPos === "left" ? "left" : "center"} style={textBox(L, textPos, p.textY != null ? { y: p.textY, ...p.textBox } : p.textBox)} /> : null}
      <div style={{ position: "absolute", left: x, top: y + L.h * fall + rise, transform: `rotate(${7 * fall}deg) scale(${push * kick * scale})`, transformOrigin: origin, opacity: mode === "fade" ? e : 1 }}>
        <Device kind={kind} size={S} color={p.frame ?? p.color2 ?? undefined} solid={p.solid} fill={p.fill ?? (kind === "browser" ? "surface" : "#ffffff")} media={p.media} mediaWidth={p.mediaWidth ? p.mediaWidth * L.unit : undefined} mediaOffset={off} scroll={scroll} url={p.url} focus={p.focus} marks={p.marks}
          screen={p.highlight && p.media ? (
            <>
              <ScrollPage src={p.media} width={(p.mediaWidth ?? (kind === "phone" ? p.size ?? 420 : (p.size ?? 1280) * (kind === "laptop" ? 0.8 : 1))) * L.unit} from={scroll?.from ?? 0} to={scroll?.to ?? 0} at={scroll?.at} dur={scroll?.dur} offset={off} />
              <ScreenHighlight rect={p.highlight} at={p.highlightAt ?? enter + m.dur("hero")} />
            </>
          ) : undefined} />
      </div>
    </AbsoluteFill>
  );
};

/* ---------- flip: a phone (or card) lands, the background changes, the screen turns over ---------- */
export const FlipScene: React.FC<SceneProps> = ({ brand: b, props: p, dur, enter }) => {
  const L = useLayout();
  const f = useCurrentFrame();
  const m = useMotion();
  const fps = m.fps;
  const bg1 = b.color(p.bg ?? "bg"), bg2 = b.color(p.bg2 ?? p.bg ?? "bg");
  const flipAt = p.flipAt ?? Math.round(dur / 2);
  const sheetDur = p.sheetDur ?? Math.round(0.42 * fps);
  const sheetP = prog(f, flipAt - sheetDur, flipAt);
  const sheet = inLook({ type: p.change ?? b.tokens.transition, props: p.changeProps }, sheetP, L.w, L.h, transitionEase(b));
  const S = L.unit * (p.size ?? 1700);
  const x = p.x != null ? L.sx(p.x) : L.vertical ? L.cx : L.w * 0.755;
  const yBase = p.y != null ? L.sy(p.y) : L.vertical ? L.h * 0.62 : L.h * 0.79;
  // `landAt`: when the device lands (default: as the entry transition ends)
  const landF = p.landAt ?? enter;
  const land = prog(f, landF - 0.3 * fps, landF + 0.06 * fps, m.ease("drop"));
  const settle = prog(f, landF, landF + 0.5 * fps, m.ease("enter"));
  const flip = prog(f, flipAt - 0.32 * fps, flipAt + 0.36 * fps, m.ease("move")) * 180;
  const front = flip < 90;
  const rise = prog(f, enter, dur, m.ease("linear"));
  const lean = p.rest ?? 4;
  const tb: React.CSSProperties = L.vertical ? { left: 0, width: L.w, top: L.safe.y + L.h * 0.03 } : { left: L.sx(120), top: L.h * 0.3 };
  const kind = p.device ?? "phone";
  const dev = (side: 1 | 2) => (
    <Device kind={kind} size={S} color={side === 1 ? p.frame : p.frame2 ?? p.frame} solid={side === 1 ? p.solid : p.solid2 ?? p.solid} fill={side === 1 ? p.fill ?? "#000" : p.fill2 ?? p.fill ?? "#fff"}
      media={side === 1 ? p.media : p.media2} mediaWidth={p.mediaWidth ? p.mediaWidth * L.unit : undefined} mediaOffset={p.mediaOffset ? [p.mediaOffset[0] * L.unit, p.mediaOffset[1] * L.unit] : undefined} />
  );
  return (
    <AbsoluteFill style={{ background: bg1 }}>
      <Words text={p.text} at={landF + 0.02 * fps} reveal={p.reveal} size={p.textSize} defaultSize="display" color={p.color ?? b.on(bg1)} align={L.vertical ? "center" : "left"} style={tb} lineHeight={1.12} />
      {sheetP > 0 && (
        <AbsoluteFill style={{ background: bg2, ...sheet.style }}>
          <Words text={p.text2} at={flipAt + 0.08 * fps} reveal={p.reveal} size={p.textSize} defaultSize="display" color={p.color2 ?? b.on(bg2)} align={L.vertical ? "center" : "left"} style={tb} lineHeight={1.12} />
        </AbsoluteFill>
      )}
      <div style={{ position: "absolute", left: x, top: yBase - 90 * L.unit * rise, perspective: 3200 }}>
        <div style={{ transform: `translateY(${-1500 * L.unit * (1 - land)}px) rotate(${mix(14, lean, settle) - 7 * prog(f, flipAt, flipAt + 0.5 * fps, m.ease("enter"))}deg) rotateY(${front ? flip : flip - 180}deg) scale(${1 + 0.03 * rise - 0.06 * Math.sin((flip / 180) * Math.PI)})` }}>
          {dev(front ? 1 : 2)}
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- cards: product moments as floating UI cards ---------- */
export const CardsScene: React.FC<SceneProps> = ({ brand: b, props: p, enter }) => {
  const L = useLayout();
  const f = useCurrentFrame();
  const m = useMotion();
  const bg = b.color(p.bg ?? "bg");
  const cards: any[] = p.cards ?? [];
  return (
    <AbsoluteFill style={{ background: bg }}>
      {p.text ? <Words text={p.text} at={p.textAt ?? enter} reveal={p.reveal} size={p.textSize} defaultSize="headline" color={p.color ?? b.on(bg)} align="center" style={textBox(L, p.textPos ?? "top", p.textBox)} /> : null}
      {cards.map((c, i) => {
        const at = c.at ?? enter + m.stagger(i, 160) + m.dur("micro");
        const e = m.enter(f, at, "slow");
        // default: the cards share the free area and fill it (a row of N, at most 62 % of the frame height tall)
        const n = cards.length;
        const band = p.text ? L.type(p.textSize ?? "headline") * 1.3 + 110 * L.unit : 0;
        const autoW = (L.w * 0.88 - (n - 1) * 40 * L.unit) / n;
        const autoH = Math.min((L.h - band) * 0.8, L.h * 0.62, autoW * 0.8);
        const w = c.w != null ? (c.w <= 1 ? c.w * L.w : c.w * L.unit) : autoW;
        const h = c.h != null ? (c.h <= 1 ? c.h * L.h : c.h * L.unit) : autoH;
        const cx = c.x != null ? (c.x <= 1 ? c.x * L.w : L.sx(c.x)) : L.w * 0.06 + w / 2 + i * (w + 40 * L.unit);
        const cy = c.y != null ? (c.y <= 1 ? c.y * L.h : L.sy(c.y)) : band + (L.h - band) / 2;
        const fl = Math.sin((f / m.fps) * 0.8 + i * 1.7) * 6 * L.unit;
        return (
          <UICard key={i} media={c.media} width={w} height={h} marks={c.marks} crop={c.crop ? (c.crop.every((v: number) => v <= 1) ? c.crop : [c.crop[0] * L.unit, c.crop[1] * L.unit, c.crop[2] * L.unit]) : undefined}
            style={{ left: cx - w / 2, top: cy - h / 2 + (1 - e) * m.distance * 2 * L.unit + fl, opacity: prog(f, at, at + m.dur("micro")), transform: `scale(${mix(0.96, 1, e)}) rotate(${c.r ?? 0}deg)` }}>
            {!c.media && (c.title || c.value || c.text) ? (
              // a drawn UI card (no screenshot needed): label, a big value, a line
              <div style={{ position: "absolute", inset: 0, padding: 40 * L.unit, display: "flex", flexDirection: "column", justifyContent: "center", gap: 14 * L.unit, fontFamily: b.family("body"), color: b.on(b.color(c.surface ?? "surface", "#ffffff")) }}>
                {c.title ? <div style={{ fontSize: 34 * L.unit, opacity: 0.65 }}>{c.title}</div> : null}
                {c.value ? <div style={{ fontFamily: b.family("display"), fontSize: (c.valueSize ?? 96) * L.unit, fontWeight: 600, letterSpacing: "-0.02em", lineHeight: 1, color: c.accent ? b.accent() : undefined, fontVariantNumeric: "tabular-nums" }}>{c.value}</div> : null}
                {c.text ? <div style={{ fontSize: 36 * L.unit, lineHeight: 1.3 }}>{c.text}</div> : null}
              </div>
            ) : null}
          </UICard>
        );
      })}
    </AbsoluteFill>
  );
};

/* ---------- number: one figure rolls to its value, with a short label ---------- */
export const NumberScene: React.FC<SceneProps> = ({ brand: b, props: p, enter }) => {
  const L = useLayout();
  const m = useMotion();
  const bg = b.color(p.bg ?? "bg");
  const color = p.color ?? b.on(bg);
  const size = L.type("display") * (p.scale ?? 1.6);
  return (
    <AbsoluteFill style={{ background: bg }}>
      <NumberRoll value={p.value} from={p.from} decimals={p.decimals} prefix={p.prefix} suffix={p.suffix} at={p.at ?? Math.min(enter, m.dur("micro"))} mode={p.mode ?? "roll"} size={size / L.unit} color={p.accent ? b.color(p.accent) : color} align="center"
        style={{ left: 0, width: L.w, top: L.cy - size * 0.75 }} />
      {p.text ? <Words text={p.text} at={enter + m.dur("base")} reveal={p.reveal ?? "mask-up"} size={p.textSize} defaultSize="headline" color={color} align="center" style={{ left: 0, width: L.w, top: L.cy + size * 0.42 }} /> : null}
    </AbsoluteFill>
  );
};

/* ---------- team: people pop up one per beat on their own colours ---------- */
export const TeamScene: React.FC<SceneProps> = ({ brand: b, props: p, dur, enter }) => {
  const L = useLayout();
  const f = useCurrentFrame();
  const beat = useBeat();
  const m = useMotion();
  const fps = m.fps;
  const people = p.people ?? [];
  const times: number[] = p.times ?? (beat.has ? beat.between(enter, dur).slice(0, people.length) : people.map((_: unknown, i: number) => enter + m.stagger(i, 250)));
  const full = (times[times.length - 1] ?? enter) + 0.1 * fps;
  const openAt = p.openAt ?? full;
  const back = b.color(p.bg ?? "fg");
  const tc = p.color ?? b.on(back);
  return (
    <AbsoluteFill>
      {f > full - 1 && <AbsoluteFill style={{ background: back }} />}
      <Words text={p.text} at={p.textAt ?? full + 0.5 * fps} reveal={p.reveal} size={p.textSize} defaultSize="display" color={tc} align="center" exitAt={p.text2At != null ? p.text2At - 0.2 * fps : undefined} style={{ left: 0, width: L.w, top: L.sy(p.textY ?? 122) }} />
      {p.text2 ? <Words text={p.text2} at={p.text2At} reveal={p.reveal} size={p.text2Size} defaultSize="headline" color={tc} align="center" style={{ left: 0, width: L.w, top: L.sy(p.text2Y ?? 78) }} /> : null}
      <TeamGrid people={people} times={times} openAt={openAt} openTop={p.openTop ?? 0.37} hopAt={p.text2At} />
    </AbsoluteFill>
  );
};

/* ---------- logo-build: the name forms, brand shapes swap above it on the beat ---------- */
export const LogoBuildScene: React.FC<SceneProps> = ({ brand: b, props: p, dur, enter }) => {
  const L = useLayout();
  const bg = b.color(p.bg ?? "bg");
  const swap = p.swap;
  return (
    <AbsoluteFill style={{ background: bg }}>
      {swap ? <ShapeMotif mode="swap" items={swap.items} times={swap.times} start={enter} until={p.closeAt ?? dur} x={swap.x != null ? L.sx(swap.x) : undefined} y={swap.y != null ? L.sy(swap.y) : undefined} size={(swap.size ?? 300) * L.unit} exitAt={swap.exitAt ?? p.closeAt} /> : null}
      <LogoBuild at={enter} closeAt={p.closeAt} closeDur={p.closeDur} color={p.color ?? b.on(bg)} y={p.y != null ? L.sy(p.y) : undefined} yClosed={p.yClosed != null ? L.sy(p.yClosed) : undefined} height={p.height} heightClosed={p.heightClosed} file={p.logo} />
    </AbsoluteFill>
  );
};

/* ---------- end-card: logo and address land on the last hit ---------- */
export const EndCardScene: React.FC<SceneProps> = (sp) => {
  const { brand: b, props: p } = sp;
  if (useStacked(p, !!b.logoBuild)) return <EndCardStack {...sp} />;
  return <EndCardBuild {...sp} />;
};
const EndCardBuild: React.FC<SceneProps> = ({ brand: b, props: p, enter }) => {
  const L = useLayout();
  const bg = b.color(p.bg ?? "fg");
  return (
    <AbsoluteFill style={{ background: bg }}>
      <EndCard at={p.at ?? enter} url={p.url ?? (b.raw.url as string | undefined)} urlAt={p.urlAt} logo={p.logo ?? (b.logoBuild ? "build" : b.logo(b.isDark(bg)))} color={p.color ?? b.on(bg)}
        y={p.y != null ? L.sy(p.y) : undefined} logoHeight={p.logoHeight} aspect={p.aspect} shapes={p.shapes} urlSize={p.urlSize} />
    </AbsoluteFill>
  );
};

/* ---------- quote (testimonial): the words, then who said them ---------- */
export const QuoteScene: React.FC<SceneProps> = ({ brand: b, props: p, enter }) => {
  const L = useLayout();
  const f = useCurrentFrame();
  const m = useMotion();
  const bg = b.color(p.bg ?? "bg");
  const color = p.color ?? b.on(bg);
  const lines = (p.text ?? "").split("\n").length;
  const size = L.type(p.textSize ?? "headline");
  const top = L.cy - (size * 1.2 * lines) / 2 - 40 * L.unit;
  const nameAt = enter + m.dur("slow") + lines * m.stagger(3);
  const e = m.enter(f, nameAt, "base");
  return (
    <AbsoluteFill style={{ background: bg }}>
      <Words text={p.text} at={enter} reveal={p.reveal ?? "mask-up"} size={p.textSize} defaultSize="headline" color={color} align="center" lineHeight={1.2} style={{ left: 0, width: L.w, top }} />
      <div style={{ position: "absolute", left: 0, width: L.w, top: top + size * 1.2 * lines + 50 * L.unit, display: "flex", justifyContent: "center", alignItems: "center", gap: 20 * L.unit, opacity: e, transform: `translateY(${(1 - e) * m.distance * L.unit * 0.5}px)` }}>
        {p.img ? <Img src={src(p.img)} style={{ width: 72 * L.unit, height: 72 * L.unit, borderRadius: 99, objectFit: "cover" }} /> : null}
        <div style={{ fontFamily: b.family("body"), fontSize: L.type("caption"), color, lineHeight: 1.25 }}>
          <div style={{ fontWeight: 600 }}>{p.name}</div>
          {p.role ? <div style={{ opacity: 0.7 }}>{p.role}</div> : null}
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- step (explainer): numbered step with a line and an optional screen ---------- */
export const StepScene: React.FC<SceneProps> = ({ brand: b, props: p, dur, enter }) => {
  const L = useLayout();
  const f = useCurrentFrame();
  const m = useMotion();
  const bg = b.color(p.bg ?? "bg");
  const color = p.color ?? b.on(bg);
  const e = m.enter(f, enter, "base");
  const hasMedia = !!p.media;
  const tx = L.vertical || !hasMedia ? 0 : L.safe.x;
  const tw = L.vertical || !hasMedia ? L.w : L.w * 0.42;
  return (
    <AbsoluteFill style={{ background: bg }}>
      <div style={{ position: "absolute", left: tx, width: tw, top: L.vertical ? L.safe.y : L.h * 0.3, textAlign: hasMedia && !L.vertical ? "left" : "center", fontFamily: b.family("display"), fontSize: L.type("title"), color: b.accent(), opacity: e, transform: `translateY(${(1 - e) * 20 * L.unit}px)`, fontVariantNumeric: "tabular-nums" }}>
        {String(p.n ?? 1).padStart(2, "0")}
      </div>
      <Words text={p.text} at={enter + m.dur("micro")} reveal={p.reveal} size={p.textSize} defaultSize="headline" color={color} align={hasMedia && !L.vertical ? "left" : "center"} style={{ left: tx, width: hasMedia && !L.vertical ? undefined : L.w, top: (L.vertical ? L.safe.y : L.h * 0.3) + L.type("title") * 1.4 }} />
      {hasMedia ? (
        <div style={{ position: "absolute", left: L.vertical ? L.cx : L.w * 0.715, top: L.vertical ? L.h * 0.64 : L.cy, transform: `translateY(${(1 - m.enter(f, enter + m.dur("micro"), "slow")) * L.h * 0.4}px) scale(${1 + 0.03 * prog(f, 0, dur)})` }}>
          <Device kind={p.device ?? "browser"} size={(p.size ?? (L.vertical ? 900 : 820)) * L.unit} media={p.media} mediaWidth={p.mediaWidth ? p.mediaWidth * L.unit : undefined} color={p.frame} fill={p.fill} url={p.url} />
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

export const sharedScenes = {
  pile: Pile,
  statement: Statement,
  device: DeviceScene,
  flip: FlipScene,
  cards: CardsScene,
  number: NumberScene,
  team: TeamScene,
  "logo-build": LogoBuildScene,
  "end-card": EndCardScene,
  quote: QuoteScene,
  step: StepScene,
  ...moreScenes,
};
