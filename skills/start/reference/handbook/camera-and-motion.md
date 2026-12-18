# Camera, transforms, motion principles, easing

Numbers: easing curves and duration tokens below the "Official" heading are checked against Material 3 (material-web token source: github.com/material-components/material-web, tokens/versions/v0_192/_md-sys-motion.scss, because m3.material.io renders client-side), IBM Carbon (carbondesignsystem.com/elements/motion/overview) and Atlassian (atlassian.design/foundations/motion/applying-motion). Camera moves and video timings are working defaults.

## Camera moves

| Move | What | Brand fit | Code | Numbers | Avoid |
|---|---|---|---|---|---|
| Push-in | slow scale up on a wrapper | premium, UI; gives a static card life | scale 1 to 1.045 to 1.08, linear over the shot | 3 to 8% over 3 to 12 s | on every shot |
| Pull-out | scale 1.2 to 1 to reveal context | endings, big picture | ease-out | 600 to 900 ms | |
| Pan | lateral move over a large layout | scrolling pages | translateX, ease-in-out | | |
| Extreme crop + drift | start tight on a detail, drift out | technical, dark (Linear) | scale 1.6 to 1.0 or slow translate | 6 to 12 s | tiny unreadable detail |
| Tilted plane | UI on a perspective plane that drifts | dark, tech, gloss | `perspective: 1400px; rotateX 10 to 18; rotateY -8 to -14`, drift 2 to 3 deg and scale 1 to 1.06 linear | spring in 700 ms | tilt where text must be read |
| Parallax / 2.5D | layers at different speeds | depth from flat assets | bg 0.3x, mid 0.6x, fg 1x | | big depth range (pop-up book) |
| Rack focus | blur moves from one layer to another | directing attention | inverse blur on two layers | 400 to 600 ms | |
| Orbit | camera arcs round a 3D object | hardware hero | three.js, rotateY 15 to 30 deg | | |
| Follow | camera tracks a moving element | | shared wrapper translates opposite | | |
| Speed ramp | slow then fast around a moment | sports, travel, reveals | remap frame time with an ease curve | | calm brands |
| Shake | decaying jolt on impacts only | rebel, hits | 4 to 8 frames, amplitude 4 to 10 px | | constant handheld |
| Dolly zoom | scale up while FOV widens | drama | hard in code | | UI |

## Motion principles in video terms

- Anticipation: a 4 to 8 frame dip before the main move (card dips 6 px, then rises).
- Follow-through: children settle after the parent stops (low-damping spring, or child delay 2 to 4 frames).
- Stagger: related items start 40 to 80 ms apart in reading order.
- Overshoot: 3 to 8% for playful brands, 0 for calm; critically damped springs for calm.
- Squash and stretch: subtle, scaleY 1.1 on a fast fall, 0.9 on impact, volume roughly constant.
- Arcs: curve organic paths; straight lines for UI.
- Secondary action: a glint or shadow shift that never competes with the hero move.

## Easing vocabulary (plain words)

| Word | Meaning | Curve (bezier) | Use |
|---|---|---|---|
| Ease-out / decelerate | fast start, soft landing | expo-out `0.16, 1, 0.3, 1` (working default) | entrances |
| Ease-in / accelerate | slow start, fast exit | `0.7, 0, 0.84, 0` (working default) | exits |
| Ease-in-out | soft both ends | `0.65, 0, 0.35, 1` (working default) | moves across screen |
| Linear | constant speed | | slow push-ins, scrolling, spinners |
| Spring | physical settle | damping 12 to 20, stiffness 100 to 200, mass 1 | playful objects; higher damping = calmer |
| Stepped | limited-fps feel | 8 to 12 fps | handmade |

Never use default CSS `ease` everywhere, and never linear for UI entrances.

## Official numbers (verified 2026-12-18)

Material 3 easing: standard `0.2, 0, 0, 1`; standard-decelerate `0, 0, 0, 1`; standard-accelerate `0.3, 0, 1, 1`; emphasized = standard (`0.2, 0, 0, 1`); emphasized-decelerate `0.05, 0.7, 0.1, 1`; emphasized-accelerate `0.3, 0, 0.8, 0.15`; legacy `0.4, 0, 0.2, 1`.
Material 3 durations (ms): short1 to 4 = 50, 100, 150, 200; medium1 to 4 = 250, 300, 350, 400; long1 to 4 = 450, 500, 550, 600; extra-long1 to 4 = 700, 800, 900, 1000. (Steps of 50 up to 600, then 100.)
Carbon durations: fast-01 70, fast-02 110, moderate-01 150, moderate-02 240, slow-01 400, slow-02 700. Productive standard `0.2, 0, 0.38, 0.9`, entrance `0, 0, 0.38, 0.9`, exit `0.2, 0, 1, 0.9`. Expressive standard `0.4, 0.14, 0.3, 1`, entrance `0, 0, 0.3, 1`, exit `0.4, 0.14, 1, 1`. Productive is quick and out of the way; expressive is for rare, important moments.
Atlassian durations: instant 0, xxshort 50, xshort 100, short 150, medium 200, long 250, xlong 400, xxlong 600. Curves: out.practical `0.4, 1, 0.6, 1`; out.bold `0, 0.4, 0, 1`; in.practical `0.6, 0, 0.8, 0.6`; inout.bold `0.4, 0, 0, 1`. Exits run 50 to 100 ms shorter than entrances (the page's component table has Entry and Exit columns swapped; ignore the table, follow the rule).

## Timing ranges for video

UI numbers are for live interaction. A viewer cannot interact, so run about 1.5x slower.

| Move | ms | frames |
|---|---|---|
| Micro feedback (tick, toggle) | 100 to 150 | 3 to 5 |
| Small element | 150 to 250 | 5 to 8 |
| Card or panel entrance | 300 to 500 | 9 to 15 |
| Full-screen transition | 400 to 700 | 12 to 21 |
| Hero move or title | 700 to 1200 | 21 to 36 |
| Number roll | 1000 to 1500 | 30 to 45 |

## Hierarchy and restraint

- One hero move at a time; everything else quieter or still.
- Entrances slower and richer, exits quick (50 to 100 ms shorter).
- One easing family and one set of duration tokens per video; that consistency reads as brand.
- Every move needs a reason: direct attention, show a relationship, or add feel. Remove the rest.
- Stillness is a move: 6 to 12 frames between moves.
