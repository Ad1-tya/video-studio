/**
 * Talking head: the presenter cut out onto the brand background, karaoke captions at chest height, full-page motion
 * beats where the presenter steps away, and face <-> window clips. From Half's AsterConsult rules (taste file,
 * "Talking-head videos"), written so any brand works: colours, fonts, easing and the signature wipe come from brand.json.
 *
 * Scenes (props are per scene; times `at` are LOCAL frames; captions words are in seconds on the whole timeline):
 *   presenter    cut-out on a flat brand colour.  props: bg, presenter {src, dy, takes, push, backdrop},
 *                statement {text, at, y, size, color, exitAt}, chips [{label, at, x, y, rot}], chipsOut,
 *                stack {items [{label, at, success}], y, exitAt}, gather {items [{label, at, x, y}], at, label, y},
 *                captions {words, y, until_s}, wipe {shape, color, dur, behind}
 *   face-window  the presenter clips into a window beside a card.  props: bg, window {x,y,w,h,r,k}, face, clipIn, clipOut,
 *                winBg, presenter {...}, card (file | note, below), captions, wipe
 *   full-page    the presenter steps away; a flat page with one line and a card.  props: bg (default accent), statement,
 *                list {title, tag {label, at}, rows [{label, pill, at}], y}, card, captions, wipe
 *   end-card     the shared end card, optionally entered with the signature wipe.  props: as the shared end-card + wipe
 * Cards: file {kind:"file", title, subtitle, at, items [{label, at}], y} · note {kind:"note", title, at, text, typeAt,
 *        typeFrames, savedAt, savedLabel, y}
 * video.json text.noPeriods (from the taste file) drops sentence periods from all text here and in the captions.
 * statement may be a list (several lines, each with its own at/exitAt). Positions are px at 1080 on the short side. Rules kept in code: overlays sit beside or above the presenter, never
 * over the face; things arrive with their words; no card waits empty for the talk; flat colours only.
 */
import React from "react";
import { AbsoluteFill, Img, useCurrentFrame } from "remotion";
import type { BrandApi, BrandJson } from "../lib/brand";
import { withAlpha } from "../lib/brand";
import { mix, prog, useMotion } from "../lib/motion";
import { useLayout } from "../lib/layout";
import { src } from "../lib/assets";
import type { SceneComponent, SceneProps } from "../types";
import { Words } from "../pieces/type";
import { Presenter, Backdrop, FaceWindow, windowAmount } from "../pieces/people/index";
import type { PresenterProps, WinRect } from "../pieces/people/index";
import { KaraokeCaptions } from "../pieces/type/KaraokeCaptions";
import { WipeIn } from "../pieces/shape-wipe/ShapeWipe";
import { applyRules, useTextRules } from "../pieces/type/textRules";
import { EndCardScene } from "./scenes";

/* ---------- small UI kit, all from brand roles ---------- */
const useUi = (b: BrandApi) => {
  const L = useLayout();
  const u = L.unit;
  const fg = b.fg();
  return {
    u,
    card: b.color("card", "#ffffff"),
    border: b.color("border", withAlpha(fg, 0.1)),
    muted: b.color("muted", withAlpha(fg, 0.06)),
    subtle: withAlpha(b.accent(), 0.08),
    shadow: `0 ${1 * u}px ${2 * u}px ${withAlpha(fg, 0.04)}, 0 ${4 * u}px ${12 * u}px ${withAlpha(fg, 0.05)}, 0 ${24 * u}px ${60 * u}px ${withAlpha(fg, 0.08)}`,
    radius: Math.max(b.radius * 4, 24) * u,
    body: b.family("body"),
    display: b.family("display"),
  };
};

const Card: React.FC<{ b: BrandApi; style?: React.CSSProperties; children: React.ReactNode }> = ({ b, style, children }) => {
  const ui = useUi(b);
  return <div style={{ background: ui.card, borderRadius: ui.radius, border: `${1.5 * ui.u}px solid ${ui.border}`, boxShadow: ui.shadow, padding: 44 * ui.u, fontFamily: ui.body, color: b.fg(), ...style }}>{children}</div>;
};

const Check: React.FC<{ b: BrandApi; on: number; size: number; color?: string }> = ({ b, on, size, color }) => {
  const ui = useUi(b);
  const c = b.color(color ?? "accent");
  return (
    <div style={{ width: size, height: size, borderRadius: size, background: on > 0.5 ? c : ui.muted, display: "flex", alignItems: "center", justifyContent: "center", transform: `scale(${0.85 + 0.15 * on})`, flexShrink: 0 }}>
      <svg width={size * 0.5} height={size * 0.5} viewBox="0 0 24 24" fill="none" stroke={b.on(c)} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" style={{ opacity: on }}>
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    </div>
  );
};

/** Rises in at local frame `at`. */
const Pop: React.FC<{ at: number; dy?: number; children: React.ReactNode }> = ({ at, dy = 30, children }) => {
  const f = useCurrentFrame();
  const m = useMotion();
  const L = useLayout();
  if (f < at) return null;
  const i = m.enter(f, at, "slow");
  return <div style={{ opacity: Math.min(1, i * 1.4), transform: `translateY(${(1 - i) * dy * L.unit}px) scale(${0.94 + 0.06 * i})` }}>{children}</div>;
};

/* ---------- overlays ---------- */
type Statement = { text: string; at?: number; y?: number; size?: string | number; color?: string; exitAt?: number };
const StatementLine: React.FC<{ s?: Statement | Statement[]; bg: string; b: BrandApi; enter: number }> = ({ s, bg, b, enter }) => {
  const L = useLayout();
  const r = useTextRules();
  const list = (Array.isArray(s) ? s : s ? [s] : []).filter((x) => x.text);
  return (
    <>
      {list.map((x, i) => (
        <Words key={i} text={applyRules(x.text, r)} at={x.at ?? enter} size={x.size ?? "display"} color={x.color ? b.color(x.color) : b.on(bg)} align="center" exitAt={x.exitAt} style={{ left: 0, width: L.w, top: (x.y ?? 300) * L.unit }} />
      ))}
    </>
  );
};

type Chip = { label: string; at: number; x: number; y: number; rot?: number };
const Chips: React.FC<{ chips?: Chip[]; out?: number; b: BrandApi }> = ({ chips, out, b }) => {
  const f = useCurrentFrame();
  const m = useMotion();
  const ui = useUi(b);
  if (!chips?.length) return null;
  const gone = out == null ? 0 : m.exit(f, out, "base");
  const r = useTextRules();
  return (
    <>
      {chips.map((c, i) => {
        if (f < c.at) return null;
        const a = m.enter(f, c.at, "slow");
        const bob = Math.sin((f / m.fps) * 1.6 + i) * 8 * ui.u;
        return (
          <div key={i} style={{ position: "absolute", left: c.x * ui.u, top: c.y * ui.u + bob, opacity: a * (1 - gone), transform: `translateY(${(1 - a) * m.distance * ui.u}px) rotate(${c.rot ?? 0}deg) scale(${0.85 + 0.15 * a})` }}>
            <div style={{ display: "flex", alignItems: "center", gap: 20 * ui.u, background: ui.card, borderRadius: ui.radius * 0.8, padding: `${26 * ui.u}px ${36 * ui.u}px`, boxShadow: ui.shadow, border: `${1.5 * ui.u}px solid ${ui.border}`, fontFamily: ui.body, fontSize: 44 * ui.u, fontWeight: 600, color: b.fg(), whiteSpace: "nowrap" }}>
              <div style={{ width: 18 * ui.u, height: 18 * ui.u, borderRadius: 4 * ui.u, background: b.accent() }} />
              {applyRules(c.label, r)}
            </div>
          </div>
        );
      })}
    </>
  );
};

type StackT = { items: { label: string; at: number; success?: boolean }[]; y?: number; exitAt?: number };
const Stack: React.FC<{ s?: StackT; b: BrandApi; bg: string }> = ({ s, b, bg }) => {
  const f = useCurrentFrame();
  const m = useMotion();
  const L = useLayout();
  const ui = useUi(b);
  if (!s?.items?.length) return null;
  const out = s.exitAt == null ? 0 : m.exit(f, s.exitAt, "micro");
  const ink = b.on(bg);
  const r = useTextRules();
  return (
    <>
      {s.items.map((it, i) => {
        if (f < it.at) return null;
        const on = m.enter(f, it.at, "slow");
        const next = s.items[i + 1];
        const done = next && f >= next.at ? m.enter(f, next.at, "slow") : 0;
        const size = (it.success ? 150 : 96) * ui.u;
        return (
          <div key={i} style={{ position: "absolute", left: 0, width: L.w, top: ((s.y ?? 170) + i * 122) * ui.u + (it.success ? -6 * ui.u : 0), display: "flex", justifyContent: "center", alignItems: "center", gap: 22 * ui.u, fontFamily: ui.display, fontSize: size, lineHeight: 1, letterSpacing: "-0.035em", color: it.success ? b.accent() : withAlpha(ink, 1 - 0.55 * done), opacity: Math.min(on, 1 - out), transform: `translateY(${(1 - on) * m.distance * ui.u - out * 30 * ui.u}px)`, filter: on < 0.99 ? `blur(${(1 - on) * 8 * ui.u}px)` : undefined, whiteSpace: "nowrap" }}>
            {it.success ? <Check b={b} on={on} size={96 * ui.u} /> : null}
            {applyRules(it.label, r)}
          </div>
        );
      })}
    </>
  );
};

type GatherT = { items: { label: string; at: number; x: number; y: number }[]; at: number; label?: string; y?: number };
const Gather: React.FC<{ g?: GatherT; b: BrandApi }> = ({ g, b }) => {
  const f = useCurrentFrame();
  const m = useMotion();
  const L = useLayout();
  const ui = useUi(b);
  if (!g?.items?.length) return null;
  const k = prog(f, g.at, g.at + m.dur("slow"), m.ease("move"));
  const gy = (g.y ?? 300) * ui.u;
  const mark = b.shapes[0]?.src;
  const r = useTextRules();
  return (
    <>
      {g.items.map((it, i) => {
        if (f < it.at || k >= 1) return null;
        const on = m.enter(f, it.at, "slow");
        const tx = mix(it.x * ui.u, L.cx - 200 * ui.u, k);
        const ty = mix(it.y * ui.u, gy, k);
        return (
          <div key={i} style={{ position: "absolute", left: tx, top: ty + Math.sin((f / m.fps) * 1.4 + i) * 8 * ui.u * (1 - k), opacity: on * (1 - k), transform: `scale(${(0.9 + 0.1 * on) * (1 - 0.3 * k)})` }}>
            <div style={{ background: ui.card, border: `${1.5 * ui.u}px solid ${ui.border}`, boxShadow: ui.shadow, borderRadius: ui.radius * 0.6, padding: `${24 * ui.u}px ${36 * ui.u}px`, fontFamily: ui.body, fontSize: 44 * ui.u, fontWeight: 600, color: b.fg(), whiteSpace: "nowrap" }}>{applyRules(it.label, r)}</div>
          </div>
        );
      })}
      {g.label && k > 0 ? (
        <div style={{ position: "absolute", top: gy, width: L.w, display: "flex", justifyContent: "center", opacity: k, transform: `scale(${0.85 + 0.15 * k})` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 28 * ui.u, background: ui.card, borderRadius: ui.radius, padding: `${30 * ui.u}px ${52 * ui.u}px ${30 * ui.u}px ${40 * ui.u}px`, boxShadow: ui.shadow }}>
            {mark ? <Img src={src(mark)} style={{ width: 84 * ui.u, height: 84 * ui.u }} /> : null}
            <div style={{ fontFamily: ui.display, fontSize: 86 * ui.u, letterSpacing: "-0.025em", color: b.fg(), whiteSpace: "nowrap" }}>{applyRules(g.label, r)}</div>
          </div>
        </div>
      ) : null}
    </>
  );
};

type CardT =
  | { kind: "file"; title?: string; subtitle?: string; at: number; items: { label: string; at: number }[]; y?: number }
  | { kind: "note"; title?: string; at: number; text: string; typeAt: number; typeFrames?: number; savedAt?: number; savedLabel?: string; y?: number };
const InfoCard: React.FC<{ c?: CardT; b: BrandApi; vis?: number }> = ({ c, b, vis = 1 }) => {
  const f = useCurrentFrame();
  const m = useMotion();
  const L = useLayout();
  const ui = useUi(b);
  const r = useTextRules();
  if (!c) return null;
  const avatar = (size: number) => (
    <div style={{ width: size, height: size, borderRadius: size, background: ui.subtle, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      <svg width={size * 0.5} height={size * 0.5} viewBox="0 0 24 24" fill={b.accent()}>
        <circle cx="12" cy="8" r="4.2" />
        <path d="M3.5 21c.8-4.4 4.3-7 8.5-7s7.7 2.6 8.5 7z" />
      </svg>
    </div>
  );
  let body: React.ReactNode;
  if (c.kind === "note") {
    const n = Math.floor(c.text.length * prog(f, c.typeAt, c.typeAt + (c.typeFrames ?? 54)));
    const saved = c.savedAt == null ? 0 : m.enter(f, c.savedAt, "base");
    const caret = Math.floor((f / m.fps) * 2.5) % 2 === 0 && saved < 0.5;
    body = (
      <Card b={b}>
        {c.title ? (
          <div style={{ display: "flex", alignItems: "center", gap: 24 * ui.u, marginBottom: 26 * ui.u }}>
            {avatar(80 * ui.u)}
            <div style={{ fontFamily: ui.display, fontSize: 58 * ui.u, letterSpacing: "-0.02em" }}>{applyRules(c.title, r)}</div>
          </div>
        ) : null}
        <div style={{ background: b.bg(), border: `${1.5 * ui.u}px solid ${ui.border}`, borderRadius: ui.radius * 0.7, padding: `${30 * ui.u}px ${34 * ui.u}px`, fontSize: 46 * ui.u, lineHeight: 1.35, minHeight: 200 * ui.u }}>
          {applyRules(c.text, r).slice(0, Math.min(n, applyRules(c.text, r).length))}
          <span style={{ opacity: caret ? 1 : 0, color: b.accent() }}>|</span>
        </div>
        {c.savedLabel ? (
          <div style={{ display: "flex", alignItems: "center", gap: 18 * ui.u, marginTop: 28 * ui.u, opacity: saved, transform: `translateY(${(1 - saved) * 12 * ui.u}px)` }}>
            <Check b={b} on={saved} size={54 * ui.u} />
            <div style={{ fontSize: 40 * ui.u, fontWeight: 600, color: b.accent() }}>{applyRules(c.savedLabel, r)}</div>
          </div>
        ) : null}
      </Card>
    );
  } else {
    body = (
      <Card b={b}>
        {c.title ? (
          <div style={{ display: "flex", alignItems: "center", gap: 30 * ui.u, marginBottom: 30 * ui.u }}>
            {avatar(110 * ui.u)}
            <div>
              <div style={{ fontFamily: ui.display, fontSize: 64 * ui.u, letterSpacing: "-0.02em" }}>{applyRules(c.title, r)}</div>
              {c.subtitle ? <div style={{ fontSize: 34 * ui.u, color: withAlpha(b.fg(), 0.55), marginTop: 6 * ui.u }}>{applyRules(c.subtitle, r)}</div> : null}
            </div>
          </div>
        ) : null}
        {c.items.map((it, i) => {
          // a row appears when it is spoken, never as an empty row waiting for the talk
          if (f < it.at) return null;
          const on = m.enter(f, it.at, "base");
          return (
            <div key={i} style={{ opacity: Math.min(1, on * 1.5), display: "flex", alignItems: "center", gap: 26 * ui.u, padding: `${26 * ui.u}px ${30 * ui.u}px`, marginTop: 14 * ui.u, borderRadius: ui.radius * 0.7, background: withAlpha(b.accent(), 0.07 * on), border: `${1.5 * ui.u}px solid ${on > 0.5 ? withAlpha(b.accent(), 0.18) : ui.border}`, transform: `scale(${0.97 + 0.03 * on})` }}>
              <Check b={b} on={on} size={54 * ui.u} />
              <div style={{ fontSize: 44 * ui.u, fontWeight: 600, color: on > 0.5 ? b.fg() : withAlpha(b.fg(), 0.5) }}>{applyRules(it.label, r)}</div>
            </div>
          );
        })}
      </Card>
    );
  }
  return (
    <div style={{ position: "absolute", left: 60 * ui.u, width: L.w - 120 * ui.u, top: (c.y ?? 830) * ui.u, opacity: vis, transform: `translateY(${(1 - vis) * 120 * ui.u}px)` }}>
      <Pop at={c.at} dy={60}>
        {body}
      </Pop>
    </div>
  );
};

type ListT = { title?: string; tag?: { label: string; at: number }; rows: { label: string; pill?: string; at: number }[]; y?: number; at?: number };
const ListCard: React.FC<{ l?: ListT; b: BrandApi }> = ({ l, b }) => {
  const f = useCurrentFrame();
  const m = useMotion();
  const L = useLayout();
  const ui = useUi(b);
  const r = useTextRules();
  if (!l?.rows?.length) return null;
  const first = l.at ?? Math.min(...l.rows.map((r) => r.at)) - 2;
  if (f < first) return null; // no empty card waiting for the talk
  const cardIn = m.enter(f, first, "slow");
  const tag = l.tag && f >= l.tag.at ? m.enter(f, l.tag.at, "base") : 0;
  return (
    <div style={{ position: "absolute", left: 60 * ui.u, width: L.w - 120 * ui.u, top: (l.y ?? 500) * ui.u, opacity: cardIn, transform: `translateY(${(1 - cardIn) * 80 * ui.u}px) scale(${0.96 + 0.04 * cardIn})` }}>
      <Card b={b} style={{ padding: `${40 * ui.u}px ${44 * ui.u}px`, border: "none" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 * ui.u }}>
          <div style={{ fontFamily: ui.display, fontSize: 64 * ui.u, letterSpacing: "-0.02em" }}>{applyRules(l.title ?? "", r)}</div>
          {l.tag ? <div style={{ opacity: tag, transform: `scale(${0.7 + 0.3 * tag})`, background: b.accent(), color: b.on(b.accent()), fontSize: 38 * ui.u, fontWeight: 600, padding: `${14 * ui.u}px ${32 * ui.u}px`, borderRadius: b.radius * 1.3 * ui.u }}>{applyRules(l.tag.label, r)}</div> : null}
        </div>
        {l.rows.map((row, i) => {
          if (f < row.at) return null;
          const k = prog(f, row.at, row.at + m.dur("base"), m.ease("enter"));
          return (
            <div key={i} style={{ opacity: Math.min(1, k * 1.6), transform: `translateX(${(1 - k) * 120 * ui.u}px)`, filter: k < 0.98 ? `blur(${(1 - k) * 6 * ui.u}px)` : undefined }}>
              <div style={{ display: "flex", alignItems: "center", gap: 26 * ui.u, padding: `${22 * ui.u}px 0`, borderTop: `${1.5 * ui.u}px solid ${ui.border}` }}>
                <div style={{ width: 72 * ui.u, height: 72 * ui.u, borderRadius: 72 * ui.u, background: ui.subtle, flexShrink: 0 }} />
                <div style={{ fontSize: 42 * ui.u, fontWeight: 500, flex: 1 }}>{applyRules(row.label, r)}</div>
                {row.pill ? <div style={{ background: ui.subtle, color: b.accent(), fontSize: 32 * ui.u, fontWeight: 600, padding: `${12 * ui.u}px ${24 * ui.u}px`, borderRadius: b.radius * 1.3 * ui.u }}>{applyRules(row.pill, r)}</div> : null}
              </div>
            </div>
          );
        })}
      </Card>
    </div>
  );
};

/* ---------- scenes ---------- */
type Common = {
  bg?: string;
  presenter?: PresenterProps;
  captions?: { words?: { w: string; start: number; end: number }[]; y?: number; until_s?: number };
  wipe?: { shape?: string; color?: string; dur?: number; behind?: boolean };
};

const Captions: React.FC<{ c?: Common["captions"] }> = ({ c }) => (c?.words?.length ? <KaraokeCaptions words={c.words} y={c.y} until_s={c.until_s} /> : null);

const withWipe = (p: Common, bg: string, body: React.ReactNode, front?: React.ReactNode) =>
  p.wipe ? (
    <WipeIn dur={p.wipe.dur} shape={p.wipe.shape ?? "spiral"} color={p.wipe.color ?? bg} front={front}>
      {body}
    </WipeIn>
  ) : (
    body
  );

const ringColor = (b: BrandApi, bg: string) => (b.isDark(bg) ? b.on(bg) : "accent");
const backdropKind = (b: BrandApi, p?: PresenterProps) => p?.backdrop ?? String((b.raw.motion_tokens as Record<string, unknown> | undefined)?.background_motion ?? "none");

type PresenterSceneProps = Common & { statement?: Statement | Statement[]; chips?: Chip[]; chipsOut?: number; stack?: StackT; gather?: GatherT };
const PresenterScene: React.FC<SceneProps<PresenterSceneProps>> = ({ brand: b, props: p, enter }) => {
  const bg = b.color(p.bg ?? "bg");
  const pres = <Presenter {...(p.presenter ?? {})} backdrop="none" />;
  const body = (
    <AbsoluteFill style={{ background: bg }}>
      <Backdrop kind={backdropKind(b, p.presenter)} color={ringColor(b, bg)} />
      <StatementLine s={p.statement} bg={bg} b={b} enter={enter} />
      <Stack s={p.stack} b={b} bg={bg} />
      {pres}
      <Gather g={p.gather} b={b} />
      <Chips chips={p.chips} out={p.chipsOut} b={b} />
      <Captions c={p.captions} />
    </AbsoluteFill>
  );
  // by default the wipe winds in behind the presenter, who stays in front
  return <>{withWipe(p, bg, body, p.wipe?.behind === false ? null : pres)}</>;
};

type WindowSceneProps = Common & { window: WinRect; face?: { x: number; y: number }; clipIn?: boolean; clipOut?: number; winBg?: string; card?: CardT };
const WindowScene: React.FC<SceneProps<WindowSceneProps>> = ({ brand: b, props: p }) => {
  const f = useCurrentFrame();
  const m = useMotion();
  const bg = b.color(p.bg ?? "bg");
  const clip = m.ms(((b.raw.motion_tokens ?? {}) as Record<string, any>).face_window?.ms ?? 800);
  const { q } = windowAmount(f, p.clipIn, p.clipOut, clip, m.ease("move"));
  const body = (
    <AbsoluteFill style={{ background: bg }}>
      <Backdrop kind={backdropKind(b, p.presenter)} color={ringColor(b, bg)} />
      <InfoCard c={p.card} b={b} vis={q} />
      {p.window ? <FaceWindow window={p.window} face={p.face} clipIn={p.clipIn} clipOut={p.clipOut} bg={p.winBg ?? "accent"} pageBg={p.bg ?? "bg"} src={p.presenter?.src} dy={p.presenter?.dy} takes={p.presenter?.takes} push={p.presenter?.push} /> : null}
      <Captions c={p.captions} />
    </AbsoluteFill>
  );
  return <>{withWipe(p, bg, body)}</>;
};

type FullPageProps = Common & { statement?: Statement | Statement[]; list?: ListT; card?: CardT };
const FullPageScene: React.FC<SceneProps<FullPageProps>> = ({ brand: b, props: p, enter }) => {
  const bg = b.color(p.bg ?? "accent");
  const body = (
    <AbsoluteFill style={{ background: bg }}>
      <Backdrop kind={backdropKind(b)} color={ringColor(b, bg)} />
      <StatementLine s={p.statement} bg={bg} b={b} enter={enter} />
      <ListCard l={p.list} b={b} />
      <InfoCard c={p.card} b={b} />
      <Captions c={p.captions} />
    </AbsoluteFill>
  );
  return <>{withWipe(p, bg, body)}</>;
};

const EndScene: SceneComponent = (sp) => {
  const p = sp.props as Common & Record<string, any>;
  const m = useMotion();
  const bg = sp.brand.color(p.bg ?? "fg");
  const d = p.wipe ? p.wipe.dur ?? Math.round(m.ms(620)) : 0;
  // the card's content is drawn once the wipe has covered the frame; start its entrance half a beat earlier so the
  // first frame after the wipe already shows the logo on its way in (never an empty brand-colour frame)
  const lead = d ? Math.round(m.dur("hero") * 0.25) : 0; // WipeIn already runs the card 150 ms ahead
  return <>{withWipe(p, bg, <EndCardScene {...sp} enter={sp.enter + d} props={{ ...p, at: (p.at ?? 0) + d - lead }} />)}</>;
};

export const talkingHead: Record<string, SceneComponent> = {
  presenter: PresenterScene as SceneComponent,
  "face-window": WindowScene as SceneComponent,
  "full-page": FullPageScene as SceneComponent,
  "end-card": EndScene,
};

/* ---------- default shot list ---------- */
type Beat = { id: number; start: number; end: number; onScreen?: string; visual?: string; voice?: string; scene?: string };
/**
 * Starting shot list from script.json: presenter by default, a face-window every third beat, full-page where the script
 * says so, the end card last. The signature wipe (motion_tokens.signature, else the brand's first shape, else the
 * spiral) goes only into full pages and the end card and never twice in a row; other changes are cuts, because the
 * window clips do the moving. The director then fills in props (statement, chips, cards) and captions.
 */
export function defaultShots(script: { beats: Beat[]; ratio?: string }, brand: BrandJson) {
  const tk = (brand.motion_tokens ?? {}) as Record<string, any>;
  const sig = tk.signature ?? {};
  const shape = sig.style === "spiral" ? "spiral" : sig.shape ?? tk.shapes?.[0] ?? "spiral";
  const n = script.beats.length;
  let lastWipe = -9;
  const shots = script.beats.map((sb, i) => {
    const scene = sb.scene ?? (i === n - 1 ? "end-card" : i % 3 === 2 ? "face-window" : "presenter");
    const wipe = (scene === "full-page" || scene === "end-card") && i - lastWipe > 1;
    if (wipe) lastWipe = i;
    return {
      id: sb.id,
      scene,
      start_s: sb.start,
      end_s: sb.end,
      text: sb.onScreen,
      props: { bg: scene === "presenter" || scene === "face-window" ? "bg" : "accent", ...(wipe ? { wipe: { shape } } : {}) },
      in: wipe ? { type: "over", ms: 620 } : { type: "cut" },
      camera: scene === "full-page" ? { push: 1.04 } : undefined, // nothing is ever still: the presenter has its own push
      note: sb.visual,
    };
  });
  return { fps: 30, ratio: script.ratio ?? "9x16", template: "talking-head", shots };
}
