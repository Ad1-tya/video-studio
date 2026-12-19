# Scene toolkit: the calls that matter

A cheat-sheet of `SKILLS/video-kit/remotion/TOOLKIT.md` (the full reference; open it only for something not covered here).

**File:** one shot = `P/custom/scenes/<scene>.tsx`, default export, `<scene>` = the shot's `scene` in `shots.json`. Never write `P/custom/index.ts`. Imports: `react`, `remotion`, `@remotion/paths`, `@kit/toolkit`, `@kit/pieces/...`; nothing else is installed. Write no shared files: every scene is one self-contained file, because its neighbours are being written at the same moment. The element two shots share is drawn by each side from the hand-off spec (`rect`, `r`, `rotate`, `color`, `draw`).

```tsx
import React from "react";
import { AbsoluteFill } from "remotion";
import { useShot, useTokens, useMo, useBeats, useGuards, useHandoff, useCarryIn, useCarryOut, Shared, Reveal, Drift, Parallax, mix, src, type SceneProps } from "@kit/toolkit";

export default function Shot({ props }: SceneProps) {
  const s = useShot();      // { frame, t, fps, w, h, dur, enter, tail, enterP, exitP, sec() }  frame 0 = the shot's first frame
  const t = useTokens();    // { bg, fg, accent, palette, color(roleOrName), on(bg), font(role), radius, logo(onDark), name }
  const mo = useMo();       // spring(at, "brand"|"snappy"|"smooth"|"heavy"), ease(at, "micro"|"base"|"slow"|"hero", "enter"|"exit"|"move"|"drop"), span(a, b), stagger(i), dur(name), sec(s), distance
  const B = useBeats();     // at(n) frame of the nth beat in this shot, hit (the accent, if any), pulse(), bob(deg), snap(frame)
  const G = useGuards();    // safe, type(px, "headline"), subject(size), fit(w, h, box), cols(n, gap, box), w, h, cx, cy
  ...
}
```

1. **`useShot()`**: time and size. `dur` = frames to the cut; the shot keeps drawing for `tail` frames after it (the next shot's entry), `enter` frames at the start overlap the previous shot (keep your background transparent until your cover has landed).
2. **`useTokens()`**: every colour and font. No hex values, no font names in a scene.
3. **`useMo()`**: every easing, spring and duration, from the brand's `motion_tokens`. `const p = mo.spring(B.at(1), "snappy")`, `const y = (1 - mo.ease(12 + mo.stagger(i), "base")) * mo.distance`.
4. **`useBeats()`**: land moves on `B.at(n)`, the big one on `B.hit ?? B.at(4)`; `B.pulse()` and `B.bob(1.2)` keep a hold alive.
5. **`<FitText field="headline" box={{ w, h, x, y }} size={120} kind at stagger_ms within_ms />`** and **`useText("field")`** → `{ value, words, role, max_chars, ... }`: every word on screen. Never type words; never `<Reveal text="...">` with a literal. `<FitText>` keeps the designed size while the words fit, shrinks to the role's minimum, wraps to `max_lines`. Declare limits in the file: `export const text = { headline: { max_chars, hard_max_chars, max_lines, box_px, size_px } }`.
5b. **`<Reveal by="word|char|line" kind="rise|mask|stamp|fade|blur" ...>`** is what `<FitText>` draws with (same entrance props); use it directly only with `useText(...).value`. Old form: `<Reveal text by="word|char|line" kind="rise|mask|stamp|fade|blur" at={f} | times={[...]} stagger_ms size color accent out style />`**: all type. `times={words.map((_, i) => B.at(i))}` puts words on beats.
6. **`useHandoff(id)`** → `{ in, out }`: the shared element's rect on the cut (`in` = from the previous shot, `out` = to the next), exactly as in `shots.json`.
7. **`useCarryOut(id, restRect, { lead })`** (outgoing: travels to the rect by the cut) and **`useCarryIn(id, restRect)`** (incoming: starts on the rect, springs to its place); draw with **`<Shared rect color />`**, or your own element placed with `rectStyle(rect)` and drawn exactly as the spec's `draw` says.
8. **Transition wrappers:** `<Push role="in|out" dir>` with `<Pinned>` for the element that stays put; `<MaskIn from={useHandoff(id).in} shape="rect|circle">`; `<GrowFrom from={rect} color p />`; `<Sheet color land={12} />`; `<Through role="in|out" at={[x, y]} depth>`; `<Camera zoom focus>`.
9. **`useGuards()`**: `G.type(120, "headline")` never goes under the size floor, `G.subject(size)` never under 45% of the short side, `G.fit(16, 10, G.safe)` is the largest box in the safe area.
10. **Secondary motion:** `<Drift amp={10} period={150} rotate={3}>`, `<Parallax depth={0.4} pan={[x, 0]}>`, `rock(s.frame, landFrame, { amp, fps })`, `slowPush(s.frame, s.dur, 1, 1.04)`, `<Ticker to at dur_ms />`. Something from this list is in every hold.

**Props:** the shot's `props` plus `media`, `logo` (words are never props: they are text fields). A time written as `"flipAt_s": 1.6` in `shots.json` arrives as `props.flipAt` in frames. Media: `src("img/x.png")` from `P/public/`. Coordinates are frame pixels (1920x1080 for 16:9).

**Which side does what, per `in.move`:**
| move | outgoing shot | incoming shot |
|---|---|---|
| `object-carry` | `useCarryOut(id, rest)` reaches the rect on the cut | `useCarryIn(id, rest)` starts on it |
| `match-cut` | ends with its element on the rect | a different element of the same shape starts on the rect |
| `push-shared` | `<Push role="out">`, shared element in `<Pinned>` | `<Push role="in">`, same element in `<Pinned>` |
| `colour-wipe` | keeps playing, or `<GrowFrom>` from its element | `<Sheet>` lands, or starts on the grown colour |
| `mask-reveal` | keeps playing underneath | `<MaskIn from={handoff.in}>` |
| `camera-through` | `<Through role="out" at={point}>` | `<Through role="in" at={point}>` |

**Check:** `node SKILLS/video-kit/scripts/check-scene.mjs P <scene>` (compile only, about a second). A scene that does not compile is drawn as its stock fallback.

## A custom shot on the storyboard (`board.json` → `custom`)

```tsx
import Place from "../kit/<Place>"; import Part from "../kit/<Part>";            // every part the shot names, and its place
import { useBoardShot, useCamera, useLayer, Placed, KF } from "@kit/toolkit";
const bs = useBoardShot();            // { place: { id, part, size }, camera, layers } of this shot, continuity resolved
const cam = useCamera();              // { x, y, zoom } now, in place px
const L = useLayer("card");           // { pose: { x, y, w, scale, rotate, opacity }, rect, state, stateT, props } now
<Place camera={cam} size={bs.place.size}>
  {L && <Placed x={L.pose.x} y={L.pose.y} natural={[760, 460]} w={L.pose.w} scale={L.pose.scale} rotate={L.pose.rotate} opacity={L.pose.opacity}>
    <Part state={L.state} stateT={L.stateT} {...L.props} />
  </Placed>}
  {/* the moment this shot is custom for, in place px */}
</Place>
```
Never draw your own ground, window, card or device: the kit does. `check-scene.mjs` fails a scene that does not render
its place and import its parts, or that declares a component under a kit part's name.

