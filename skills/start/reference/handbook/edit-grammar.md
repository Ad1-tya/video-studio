# Edit grammar: cuts, pacing, beat sync

Sources: cut definitions from StudioBinder, Adobe, Vimeo and No Film School summaries. Shot lengths from 14 real launch films (lowkey.so), estimated from sample gaps, not counted. The rest are working defaults.

## Cuts

| Cut | What it is | Feel | Build it | Avoid |
|---|---|---|---|---|
| Hard cut | instant switch | confident, modern | sequence boundary, no overlap | cutting between near-identical framings (reads as a glitch) |
| Match cut | two shots share a shape, colour, motion or sound | elegant, intentional | last frame of A and first of B share position, scale, rotation; hold the shared object fixed, animate the rest | alignment off by even 20 px |
| Cut on action | cut mid-move so motion hides the edit | fluid | end A at peak velocity, start B mid-move in the same direction | cutting at rest |
| J-cut | next scene's sound starts first | eases in | B's audio starts 8 to 15 frames before B's picture | |
| L-cut | previous sound runs over the next picture | holds a feeling, lets VO continue | extend A's audio 8 to 15 frames into B | |
| Jump cut | removes time inside one shot | energetic, talking head | alternate 100% and 110% to 112% punch-in so it reads as intended | calm or premium pieces |
| Smash cut | abrupt switch between opposite energies | shock, comic | cut from silence into a hit; once per video | repeating it |
| Cutaway / insert | a second shot or detail that supports the first | adds information | UI close-up while VO explains | covering the speaker over 4 s |
| Cross-cutting | alternates two threads | parallel, before/after | keep each side the same length | uneven lengths |
| Dip to black | 6 to 10 frames through black | calm break | 8 frames; hold black 2 to 4 | using it between every scene |
| Hard colour flip | whole frame switches brand colour on a cut | bold, playful | scene bg from brand colours; type inverts on the same frame, on the beat | dissolving between colours |

## Hold and breath

After a key line or reveal hold 8 to 20 frames of stillness so it lands. Leave 6 to 12 frames of stillness between moves. No static frame longer than about 4 s unless it is a deliberate hold or a slow camera move.

## Shot length by material (real films, estimates)

| Material | Shot length | Notes |
|---|---|---|
| Macro product close-ups (Ferrari) | 3 to 6 s | one object per shot, lit from different sides |
| One screen with a camera move (Linear) | 5 to 15 s | the move is the motion, not graphics |
| Cursor-driven UI beats (Cowork, Warp) | 3 to 8 s | end each with a click |
| Crafted object scenes (Apple M6 mini) | 1.5 to 3 s | one capability per scene |
| Figma, Lovable style product beats | 3 to 6 s | |
| Type cards (Whop) | 1 to 2 s | 1 to 4 words |
| Black word cards between clips (Notion) | 0.8 to 1.5 s | |
| Archival images in runs (Notion) | 3 to 6 s | |
| Image collage (Fable 5) | 0.5 to 1 s | fast is fine if tone and texture stay consistent |
| Live-action narrative | 8 to 15 s per beat | product late |

Rule: pace follows the material, not the personality. A premium film can be fast if every image shares one tone. A playful film can hold if the object is doing the work. Real films ran 38 to 80 s for launches, with a new idea every 8 to 15 s whatever the cut rate.

## Rhythm

- One dominant rhythm and one deliberate break. Shorten shots as the video builds, then follow a fast run with one long hold.
- Uniform shot length feels machine-made. Vary by at least 2x across the video.
- Social: the first 3 s must be understandable on mute. Micro-cuts 0.4 to 1.2 s for the first 2 to 3 shots, then 2 to 5 s.
- Talking head: a change of visual every 3 to 8 s; a graphic at most once per 5 to 8 s.

## Beat-sync rules

- Frame of a beat = round(beat_seconds x 30). Read `beats.json`, never count by hand.
- Section changes land on a bar line (downbeat). Inside a section, cut on beats; use off-beats for extra energy.
- Strong move = on the beat. Soft move (a fade, a drift) can ignore the grid.
- A visual that ends a move on a hit looks tight; a visual that starts on the hit looks late. Nudge visuals 2 to 4 frames early.
- Slow or calm music: cut every 2 to 4 beats, not every beat. Fast music: every 2 beats at most.
- The last shot ends on `end_hit_s`; the logo locks on that frame.
- If the film has no music grid (VO only), cut on sentence ends and key nouns, and hold 6 frames after each sentence.

Avoid: cuts that ignore the music; every cut on the same beat position; transitions that start before the previous move has finished its settle.
