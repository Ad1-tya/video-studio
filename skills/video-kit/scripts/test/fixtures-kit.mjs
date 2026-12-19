// Hand-written kit parts for the "phone" fixture (a consumer app shown on a phone): a place, a device, a UI card.
// Used by the check-kit and contract tests, and for the two proof renders (kit sheet, dailies).
import fs from 'node:fs';
import path from 'node:path';

export const PARTS = {
  Sill: `import React from "react";
import { PlaceView, useTokens, type Camera } from "@kit/toolkit";
export const kit = { name: "Sill", kind: "place", what: "a sunny window sill where the phone rests", size: [1080, 1920],
  states: { day: {} }, props: { camera: { type: "camera", meaning: "the shot's camera" }, size: { type: "[w, h]", meaning: "place size" } } };
export default function Sill({ camera, size, children }: { camera?: Camera; size?: [number, number]; children?: React.ReactNode }) {
  const t = useTokens();
  return (
    <PlaceView camera={camera} size={size ?? [1080, 1920]}>
      <div style={{ position: "absolute", inset: 0, background: t.bg }} />
      <div style={{ position: "absolute", left: 0, top: 1380, width: 1080, height: 540, background: t.color("Soil"), opacity: 0.9 }} />
      <div style={{ position: "absolute", left: 120, top: 160, width: 840, height: 1100, border: \`18px solid \${t.color("Leaf")}\`, opacity: 0.25 }} />
      {children}
    </PlaceView>
  );
}
`,
  Phone: `import React from "react";
import { useTokens } from "@kit/toolkit";
export const kit = { name: "Phone", kind: "device", what: "the phone with the app on screen", size: [520, 1060],
  states: { camera: {}, result: {} }, props: { state: { type: "camera | result", meaning: "what the screen shows" }, stateT: { type: "seconds", meaning: "time in the state" } } };
export default function Phone({ state = "camera", stateT = 0 }: { state?: string; stateT?: number }) {
  const t = useTokens();
  const flash = state === "result" ? Math.max(0, 1 - stateT * 4) : 0;
  return (
    <div style={{ position: "relative", width: 520, height: 1060, borderRadius: 70, background: t.fg, padding: 22, boxSizing: "border-box" }}>
      <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: 52, overflow: "hidden", background: state === "result" ? t.bg : t.color("Leaf") }}>
        <div style={{ position: "absolute", left: 90, top: 260, width: 296, height: 360, borderRadius: 160, background: t.color("Leaf"), opacity: state === "result" ? 1 : 0.5 }} />
        <div style={{ position: "absolute", left: 60, right: 60, bottom: 90, height: 18, borderRadius: 9, background: t.bg, opacity: 0.8 }} />
        <div style={{ position: "absolute", inset: 0, background: "#ffffff", opacity: flash }} />
      </div>
    </div>
  );
}
`,
  PlantCard: `import React from "react";
import { useTokens } from "@kit/toolkit";
export const kit = { name: "PlantCard", kind: "ui", what: "the plant result card", size: [760, 460],
  states: { rest: {}, due: {} },
  props: { name: { type: "text", role: "ui", meaning: "the plant's name", max_chars: 22, site_value: "Monstera deliciosa" },
           every: { type: "text", role: "label", meaning: "how often to water", max_chars: 22, site_value: "Water every 7 days" },
           state: { type: "rest | due", meaning: "due turns the line to the accent" } } };
export default function PlantCard({ name = "", every = "", state = "rest" }: { name?: string; every?: string; state?: string }) {
  const t = useTokens();
  return (
    <div style={{ width: 760, height: 460, borderRadius: 40, background: t.bg, boxShadow: "0 30px 80px rgba(0,0,0,0.18)", padding: 56, boxSizing: "border-box", fontFamily: t.font("display"), color: t.fg }}>
      <div style={{ fontSize: 64, fontWeight: 700 }}>{name}</div>
      <div style={{ marginTop: 40, fontSize: 44, color: state === "due" ? t.accent : t.fg }}>{every}</div>
    </div>
  );
}
`,
};

/** Write the parts into P/custom/kit. */
export function writeKitParts(dir) {
  const d = path.join(dir, 'custom', 'kit');
  fs.mkdirSync(d, { recursive: true });
  for (const [n, src] of Object.entries(PARTS)) fs.writeFileSync(path.join(d, `${n}.tsx`), src);
  return d;
}
