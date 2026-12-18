/**
 * Ending pieces.
 *
 * Logo         the brand logo file drawn in any brand colour (CSS mask, so one file serves every background).
 *              props: file, color, width, style
 * LogoBuild    the logo forms from its own parts. With brand.logo_build (parts in order, `keep: false` parts fold away),
 *              a longer word closes up into the short one. Without it, the logo rises from behind an edge and settles.
 *              props: at, closeAt, closeDur, color, y, yClosed, height, heightClosed, parts       Used in: launch, reel, sting
 * EndCard      logo and web address land on the final music hit, brand shapes rise or drop around them.
 *              props: at, url, urlAt, logo (file | "build"), color, y, shapes [{shape,color,x,y,size,enter:rise|drop}]
 *                                                                                                Used in: all
 */
import React from "react";
import { useCurrentFrame } from "remotion";
import { useBrand } from "../lib/brand";
import { mix, prog, useMotion, useScene } from "../lib/motion";
import { useLayout } from "../lib/layout";
import { src } from "../lib/assets";
import { Shape } from "./objects";
import { Words } from "./type";

export const Logo: React.FC<{ file: string; color?: string; width: number; aspect?: number; style?: React.CSSProperties }> = ({ file, color, width, aspect = 0.26, style }) => {
  const b = useBrand();
  return <div style={{ position: "absolute", width, height: width * aspect, background: b.color(color ?? "fg"), WebkitMaskImage: `url(${src(file)})`, WebkitMaskSize: "100% 100%", WebkitMaskRepeat: "no-repeat", ...style }} />;
};

export const LogoBuild: React.FC<{
  at?: number; closeAt?: number; closeDur?: number; color?: string; y?: number; yClosed?: number; height?: number; heightClosed?: number;
  parts?: { src: string; w: number; keep?: boolean }[]; partH?: number; file?: string; aspect?: number; hold?: boolean;
}> = ({ at, closeAt, closeDur, color, y, yClosed, height, heightClosed, parts, partH, file, aspect, hold }) => {
  const f = useCurrentFrame();
  const b = useBrand();
  const m = useMotion();
  const L = useLayout();
  const sc = useScene();
  const fps = m.fps;
  const a = at ?? sc.enter;
  const col = b.color(color ?? "fg");
  const build = parts ?? b.logoBuild?.parts;
  const PH = partH ?? b.logoBuild?.h ?? 910;
  const inn = prog(f, a - 0.12 * fps, a + 0.2 * fps, m.ease("drop"));
  if (build && build.length) {
    const k = closeAt == null ? (hold ? 1 : 0) : prog(f, closeAt, closeAt + (closeDur ?? 1.5 * fps), m.ease("move"));
    const hOpen = (height ?? 207) * L.unit, hClosed = (heightClosed ?? 300) * L.unit;
    const s = mix(hOpen, hClosed, k) / PH;
    const ws = build.map((p) => p.w * s * (p.keep === false ? 1 - k : 1));
    const total = ws.reduce((x, z) => x + z, 0);
    let x = L.cx - total / 2;
    const y0 = mix(y ?? L.h * 0.435, yClosed ?? L.h * 0.27, k);
    return (
      <div style={{ position: "absolute", inset: 0, opacity: inn > 0 ? 1 : 0, transform: `translateY(${-50 * L.unit * (1 - inn)}px) scale(${mix(1.08, 1, inn)})` }}>
        {build.map((p, i) => {
          const left = x;
          x += ws[i];
          if (!p.src) return null;
          const fade = p.keep === false ? 1 - prog(k, 0.45, 0.85) : 1;
          return (
            <div key={i} style={{ position: "absolute", left, top: y0, width: ws[i] + (p.keep === false ? 0 : 4), height: PH * s, overflow: "hidden", opacity: fade }}>
              <div style={{ width: p.w * s, height: PH * s, background: col, WebkitMaskImage: `url(${src(p.src)})`, WebkitMaskSize: "100% 100%" }} />
            </div>
          );
        })}
      </div>
    );
  }
  const lf = file ?? b.logo(b.isDark(b.bg()));
  if (!lf) return null;
  const W = (heightClosed ?? 300) * L.unit / (aspect ?? 0.26);
  const e = m.enter(f, a, "slow");
  return (
    <div style={{ position: "absolute", left: L.cx - W / 2, top: yClosed ?? L.cy - (W * (aspect ?? 0.26)) / 2, width: W, height: W * (aspect ?? 0.26), overflow: "hidden" }}>
      <Logo file={lf} color={color} width={W} aspect={aspect} style={{ transform: `translateY(${(1 - e) * 105}%)` }} />
    </div>
  );
};

export type EndShape = { shape: string; color?: string; x: number; y: number; size: number; enter?: "rise" | "drop"; drift?: boolean };

export const EndCard: React.FC<{
  at?: number; url?: string; urlAt?: number; logo?: string; color?: string; y?: number; logoHeight?: number; aspect?: number; shapes?: EndShape[]; urlSize?: number;
}> = ({ at, url, urlAt, logo = "build", color, y, logoHeight, aspect, shapes = [], urlSize = 72 }) => {
  const f = useCurrentFrame();
  const b = useBrand();
  const m = useMotion();
  const L = useLayout();
  const sc = useScene();
  const fps = m.fps;
  const a = at ?? 0;
  const logoY = y ?? L.h * 0.27;
  const lh = (logoHeight ?? 300) * L.unit;
  return (
    <>
      {logo === "build" ? (
        <LogoBuild at={-100} hold color={color} yClosed={logoY} heightClosed={logoHeight ?? 300} aspect={aspect} />
      ) : (
        <LogoBuild at={a} file={logo} color={color} yClosed={logoY} heightClosed={logoHeight ?? 160} aspect={aspect} />
      )}
      {url ? <Words text={url} at={urlAt ?? a + 0.4 * fps} size={urlSize} reveal={b.tokens.type_reveal === "stamp" ? "stamp" : "mask-up"} color={color} align="center" style={{ left: 0, width: L.w, top: logoY + lh * 1.04 }} /> : null}
      {shapes.map((s, i) => {
        const S = s.size * L.unit;
        const rise = prog(f, a - 0.02 * fps, a + 0.7 * fps, m.ease("enter"));
        const drop = prog(f, a - 0.02 * fps, a + 0.32 * fps, m.ease("drop"));
        const drift = s.drift ? prog(f, a, sc.dur) : 0;
        const tr = s.enter === "drop"
          ? `translate(${-14 * drift * L.unit}px, ${-80 * L.unit * (1 - drop) - 10 * drift * L.unit}px) rotate(${mix(12, 2, drop)}deg) scale(${mix(1.14, 1, drop)})`
          : `translateY(${S * 0.75 * (1 - rise)}px)`;
        return <Shape key={i} name={s.shape} color={s.color} size={S} style={{ left: L.sx(s.x), top: L.sy(s.y), transform: tr }} />;
      })}
    </>
  );
};
