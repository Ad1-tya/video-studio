# Director's checklist (before building, and for the picture-check worker)

Run it on `shots.json` before building, then again on the preview contact sheet. Each item is checkable from the sheet (1 frame per second) plus `checks.json`. Mark each pass, fix, or must fix. Items marked (sheet) can be judged from the contact sheet alone.

1. **One idea (sheet).** Can you state the idea in one sentence, and does every frame serve it? Nothing could be cut without loss.
2. **Hook (sheet).** The first 3 s make a promise and are understandable on mute. The first frame is calm or specific, not a generic headline.
3. **Motif (sheet).** The motif appears at least 3 times and is on or near the end card.
4. **Pacing (sheet).** Shot lengths vary by at least 2x; there is at least one deliberate hold and one hit; no static frame over about 4 s without a reason; a new idea about every 8 to 15 s.
5. **Contrast (sheet).** There is one loudest and one quietest moment; scale, colour or density changes between sections.
6. **Legibility (sheet).** All text readable at its hold time, at phone size, inside safe zones; under 6 words per card; contrast passes. Freeze three random frames: each reads without context.
7. **Brand (sheet).** Colours, fonts, shapes match `brand.json`; no item from `motion_tokens.dont`; no gradients unless the brand uses them; no tagline, helper text or secondary labels.
8. **UI accuracy (sheet).** Screens are real or faithful; no invented features; no leftover personal data; UI is not shrunk below readable.
9. **Transitions (sheet).** One motif-led family; every transition motivated; no accidental crossfades; none longer than the token duration; none starting before the previous move settles.
10. **Motion quality.** Entrances decelerate, exits are quicker, no unintended overshoot (token `overshoot`), no jitter; one hero move per shot; stagger and easing from tokens, not hand-tuned.
11. **Type.** One emphasis per line; reveal finished before the voice moves on; reading time met (12 frames per word + 8).
12. **Sound.** Section changes on bars, key moves on hits; one whoosh, one impact, one tick; voice over music by 6 dB; about -14 LUFS social, -16 to -18 web; no abrupt music cut; a stinger on the logo.
13. **Ending (sheet).** Clear final frame; logo or URL held 1.5 to 2 s (2 to 4 s for premium); one CTA; the ending reuses the motif.
14. **Formats.** Each ratio checked on its own, not as a crop of 16:9; UI, logo and URL out of platform UI zones (9:16: bottom 320 px free).
15. **Technical (`checks.json`).** Correct size, fps and codec; no black, empty or flash frames, frozen stretches or single-frame glitches; audio present; contact sheet looked at. Every `checks.json` error and every problem seen in a still is *must fix*: never wave one off as "just a dark background". If an error is truly fine, say which frame you looked at and why in `review.md`.
16. **No empty frames (stills).** After a cut or wipe onto a plain background, text or an object is on screen within 3 frames; nothing sits blank waiting for a reveal.
17. **Composition (stills).** One subject per shot, filling at least 60% of the frame; text sized for the kind of video (voice-led: big captions and headlines; a launch film: by the design, a hero line 10 to 14% of the frame height when it is the subject, no headline under 6%, supporting lines and labels as small as still reads on a phone); UI cropped to the part that matters, never a whole page shrunk; nothing important behind another element or cut by the frame edge.
18. **Always moving.** No stretch near-static for more than 2 s outside the end-card hold (`checks.json` kind `static`); a slow push over a still layout counts as static.
19. **Not a slideshow (stills).** No shot is a flat coloured field with centred text; every shot has a subject that does something and at least two layers that move differently; no shot would work as a slide.
20. **Cuts join.** Every cut has the named transition from `shots.json` and the shared element sits in the same box on both sides (last frame before, hand-off frame after); no plain cut or cross-fade without a reason in the shot list.
21. **Real, varied material:** no shot another brand could run with its logo swapped in; at least half the shots show the brand's real sections, screens, objects or imagery; neighbouring shots differ in composition; the motif returns at a few moments and is never the subject of most shots.
22. **The site's motion is used.** No shot is a flat static screenshot where the site itself moves; a shot cast with a `site_motion` shows it rebuilt with real elements.

## Report format (picture-check)

`must fix`: breaks 1, 2, 6, 7, 8, 9, 15, 16, 17, 18, 19, 20, 21 or 22. `should fix`: pacing, contrast, motif, sound. `note`: taste only. Return a list of `{ item, shot id, what is wrong, what to change in numbers }`. Prefer a concrete change ("shot 4 hold 90 frames, not 40") over a feeling ("feels rushed").
