# Showing product UI in motion

Sources: GitHub brand motion principles (show product UI accurately, minimal abstraction) and 14 real launch films. Numbers are working defaults.

## Principles

- Real or faithful UI only: real screenshots or recorded states, minus noise (extra nav, personal data, empty states). Never invent features. Rebuild in code only for key moments and match type and spacing exactly.
- Show UI small and in context (device, floating window, tilted plane) or cropped huge with a camera move. Rarely flat full-bleed with no move.
- The change is the star: animate the row that appears, the count that ticks. Result delay after an action: 200 to 400 ms.

## Presentation

| Choice | When | Build |
|---|---|---|
| Floating card with soft shadow | premium, modern, timeless | no device; shadow 0 24 px 60 px at 12 to 20% black |
| Device frame (laptop, phone, browser) | form factor is the story, or to place the viewer | `Device` piece; do not use one just to look like a product film |
| Tilted plane | dark, technical, gloss | rotateX 10 to 18, rotateY -8 to -14, perspective 1400 px; ends flat enough to read; slow drift |
| Extreme crop | first frame, readable on mute | sidebar or one panel fills frame, large type |
| Macro inventory | detail-rich UI | 6 to 10 crops of one hi-res screenshot, 150 to 250% zoom, 3% drift, 3 to 5 s each, hard cuts on beats |
| Specimen object | feature or design tool | one small component carried through every chapter, one property changes per chapter, springs 400 to 600 ms |

## Cursor

- Include a cursor to teach a workflow; omit it for atmospheric or outcome-led pieces.
- Path: a curve, ease-in-out, about 600 ms, arrives 6 frames before the click. Click pulse ring 8 frames. Never teleport.
- Cursor-driven conversation: it types lowercase thoughts as the story voice, 14 to 20 chars/s.
- Toggle thesis: cursor flips an A/B toggle; the pill slides under B in 350 to 450 ms expo-out; B's label becomes the product.

## Zoom, highlight, sequence

- Zoom to the detail: wide for 1 to 2 s, push in to 120 to 180% on the active region while the rest dims to 30 to 40%, hold the detail 1.5 to 3 s. Never zoom through a transition into an unreadable view.
- Highlight: a rounded-rect outline or a spotlight, pulsed once, one at a time.
- Sequence: before, action, after. Stagger list items 40 to 80 ms, 24 px slide-up, 450 ms ease-out. Exit as a group, ease-in, 250 ms. Highlight only one item.
- Scroll page: linear scroll at 120 to 200 px/s with a slight ease at start and stop; stop on the element that matters for 1.5 s.
- Typing: show the prompt typing, then the result sliding up with a mask reveal at 600 ms.

## Composition (the director's defaults)

- One subject per shot, filling at least 60% of the frame. A dashboard at 1000 px wide in a 1920 frame reads as tiny: crop it.
- Crop to the part that matters with the device's `focus` (the screen region to show), instead of shrinking the whole page; a card's `crop` is in pixels of the source image (see `pieces.md`).
- Device `size` is the frame's **width**; a phone is about 2.05 times as tall as wide, so a phone near 500 px wide already fills the height. Give a device headline its own space (`top`/`textPos`) so the device doesn't cover it.
- Size type for the kind of video: in a launch film a hero line is 10 to 14% of the frame height when it is the subject and headlines at least 6%, while supporting lines and labels stay as small as still reads on a phone; UI text is scaled up until it reads.
- Carry the motif across shots with the `draw` overlays (strokes, underlines, strikes drawn over cards and the end card).
- Nothing near-static for more than 2 s: a slow push over a still screen is still static; add a scroll, a highlight, a cursor-free click, or cut.

## Readability

- Text on screen at least 28 to 32 px equivalent at 1080p, 36 px+ for vertical. Crop to the active region on 9:16.
- Hold each state: about 0.3 s per short word, 2 to 3 s for a 10-word label. Reading time is more often too short than too long.
- Test: freeze three random frames; each must read without context.
- Tilt text-bearing cards 8 to 15 degrees at most, and land them flat.

## Ending on the product

End on the product's own empty input ("What would you like to build?") with a blinking caret (500 ms period), then the URL 10 frames later. Works for any AI or tool product.

## Avoid

Fake dashboards with invented numbers; leftover personal data; showing the entire settings page; UI shrunk until unreadable; a device frame as decoration; many small windows with no hero.
