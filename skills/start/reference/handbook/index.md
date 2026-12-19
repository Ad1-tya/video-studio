# Creative director's handbook

**Priority:** the user's taste file > the brief > `brand.json` motion_tokens > this handbook and the template defaults. HARD rules in the taste file are never broken. Everything here is a default for when those say nothing.

Read this file once per video, then open only the topic files you need. Every entry is written as a direction you can paste into `shots.json` or a worker brief, with numbers in ms and frames at 30 fps (100 ms = 3 frames, 300 ms = 9, 600 ms = 18, 1000 ms = 30).

Sources: numbers marked "official" come from Material 3, IBM Carbon and Atlassian (see brand-motion.md and camera-and-motion.md). Shot lengths and film patterns come from 14 real launch films sampled on lowkey.so. Everything else is a working default: tune it by eye on the contact sheet.

## What each file covers

| File | Use it to |
|---|---|
| edit-grammar.md | choose cut types, shot length by material, and sync cuts to the beat |
| transitions.md | pick the one transition family and its code recipe; brand personality to transition table |
| type.md | reveal type, kinetic type, emphasis, reading time, captions |
| camera-and-motion.md | camera moves, transforms, easing words, timing ranges, restraint |
| sound.md | hit points, whooshes, bridges, ducking, silence |
| brand-motion.md | read a brand into `motion_tokens`; ten ready token sets |
| structures.md | beat patterns, lengths and hooks per video type |
| ui-in-motion.md | show product UI so it reads and looks real |
| real-films.md | 15 signature moves from real films, plus 5 worked shot lists |
| not-generic.md | big idea, motif, constraint, contrast; the anti-template list |
| checklist.md | pre-preview check, also used by the picture-check worker (dailies) |

## How to direct a video (12 steps)

1. Read `brand.json` and its `motion_tokens`. If tokens are missing, derive them with brand-motion.md before anything else.
2. Write `treatment.md` before any shot: the big idea in one sentence (not-generic.md), the signature move (from `signature_motion`), the motif, 2 or 3 carries, the pacing curve. If you cannot, stop and ask the story-writer for a sharper direction.
3. Choose one motif: a shape, object, line or move that returns at least three times and can carry the end card.
4. Pick the structure for the video type (structures.md) and the matching arc in real-films.md.
5. Set the pace from the material, not the personality: UI and macro shots slow, image collage fast (edit-grammar.md).
6. Design every cut: a named transition (object carry, match cut, push with a shared element, colour wipe from an element, mask reveal, camera move through) and the element both shots share, with its position, size and frame; one motif-led family, hard cuts only where the treatment asks (transitions.md). Copy `transitions_ok` and `dont` from the tokens.
7. Pick the type behaviour: reveal style, emphasis rule, words per card (type.md).
8. Decide where the video is loud and where it is quiet: one loudest moment, one deliberate hold (not-generic.md, sound.md).
9. Lay out the beats on `beats.json`: section changes on bars, key moves on hits, the end hit on the logo (sound.md).
10. Write `shots.json`: every shot is its own custom scene (a stock piece only as `fallback`); for each give timing on the beats, words, media, the `in` transition with its `move` and ms, the `handoff` element and its rect on the cut, type reveal, camera move, sound hits, and a one-line note that says what the subject does and why this shot exists.
11. Run `shots-lint.mjs` and checklist.md against `shots.json` before building, and again on the first cut, before the user sees it.
12. Brief workers with numbers, not adjectives: "push 1 to 1.045 over the shot, linear; words stagger 60 ms; expo-out 450 ms", never "smooth and premium".

## Defaults when the brief says nothing

The brief's length always wins. With no length: 45 to 75 s for a launch, 30 to 45 s for a feature, 15 s for a reel. For a 15 to 30 s launch use the short launch pattern in structures.md. Four to six chapters of 8 to 12 s. Under 6 words per text card. No crossfades. First frame calm, not a headline.
