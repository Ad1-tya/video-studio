# Craft digest for hand-written scenes

The working rules of motion design, condensed. Numbers are at 30 fps. The brand's `motion_tokens` and the user's taste file win over any default here.

## Easing
- Nothing moves linearly except a slow camera push, a ticker and a progress fill.
- **Entrances decelerate** (ease-out, expo or quint): fast off the mark, soft landing. **Exits accelerate** (ease-in) and take about two thirds of the entrance's time. **Moves across the frame** ease in and out.
- Durations: micro 4 to 6 frames (a tick, a colour flip), base 12 to 15 (a word, a card), slow 20 to 24 (a large object, a sheet), hero 30 to 36 (the one big move). Bigger and further means longer; small things are quick.
- A spring is for objects with weight (cards, devices, the logo). Calm or premium brands: no overshoot. Playful brands: one overshoot of 3 to 6%, never a wobble on type.
- Travel 30 to 60 px for a word, 80 to 160 px for a card, from off-frame only for a hero object. Fading without moving is not an entrance.

## Staggers and overlap
- Related items enter in a stagger of 2 to 3 frames each (40 to 90 ms); never all at once, never more than about 12 frames for the whole group.
- Order follows reading order or the direction of the move that brought them.
- Overlap actions: the next thing starts before the last one has settled (3 to 6 frames early). A scene where things happen strictly one after another reads as a slide build.
- Follow-through: when a container lands, its contents arrive 2 to 4 frames later and settle a little after it.

## Anticipation, holds and settling
- A big move gets a small opposite move first (2 to 4 frames, 2 to 4% of the travel).
- After a landing, hold long enough to read: 12 frames per word plus 8, at least 20 frames for a single word.
- A hold is never frozen. During it something keeps living: a drift of 6 to 12 px over the shot, a 1 to 2° rock that dies away, a pulse on the beat, a counter ticking, a cursor, a second layer moving slower.
- Nothing near-static for more than 2 s. A slow push over a still layout does not count as motion.
- One hero move per shot. Everything else supports it or stays quiet.

## Composition
- One subject, filling at least 60% of the frame. Decide what it is before placing anything else.
- Build in depth: background (colour field, texture, large motif), subject, foreground detail. At least two layers that move differently (parallax 0.3 to 0.6 of the subject's move).
- Off-centre beats centred unless the shot is a statement: subject on a third, type on a shared axis with the previous and next shot so the eye doesn't jump.
- Lead the eye: the last thing that moved before the cut sits where the first thing in the next shot appears.
- Scale contrast: one very large element next to small ones. Even sizes read as a table.
- Stay inside the safe area (5% of the frame; 9:16 keeps the bottom 320 px free). Crop UI to the part that matters; never shrink a whole page.
- Enter and exit along the same line of action as the cut's move. Don't reverse direction between neighbouring shots without a reason.

## Type
- Type is an object. Size it for the kind of video (see "Text sizes"): a line that is the subject of the shot is large (10 to 14% of the frame height), a supporting line or label is as small as still reads on a phone, and not everything is big at once. Set it on a baseline, with tight tracking on big sizes (-1 to -3%) and line height 0.95 to 1.1.
- Reveal by word for sentences, by character for a name or a single word, by line for two or three short lines. Mask-up (the word rises from behind its own baseline) is the calm default; a stamp (scale 1.15 to 1, 4 frames) is for hits.
- One emphasis per line: colour, weight or a drawn mark, never all three.
- Words land on beats when the line is short enough: one word per beat or per half beat. The key word lands on the strongest beat.
- At most 6 words on screen at once. Replace, don't stack: the old line leaves (mask down, 4 to 6 frames) as the new one arrives.
- Never animate letter-spacing or stretch type. Keep digits tabular in counters.

## Beat sync
- The cut sits on a bar or a beat; the incoming shot's first landing 0 to 2 frames after the cut.
- The biggest move of the film lands on the music's biggest hit; build toward it and leave air after it (a hold of 15 to 25 frames).
- Visual hits lead the sound by 1 to 2 frames, never lag it.
- Not everything on the beat: lay the main action on beats, let secondary motion run between them. If every element snaps to every beat it turns mechanical.
- Pacing follows energy: short shots (0.8 to 1.5 s) in the busy sections, longer ones (2.5 to 4 s) where the music opens up. Shot lengths vary by at least 2x across the film.

## Cuts that join
- A cut works when something is the same on both sides: an object, a shape, a position, a colour field, a direction of travel.
- Object carry: the element reaches the hand-off rect on the last frame, with speed left in it; the next shot picks it up at that speed and settles it. Don't let it stop on the cut.
- Match cut: same shape, same box, same rotation, different thing. Hold the match for 2 to 3 frames before the new thing moves.
- Colour wipe: the colour grows out of an element that is already on screen (a chip, a dot, a card), covers the frame in 8 to 14 frames, and the next shot's first element is already moving when the cover lands.
- Mask reveal: the next shot is seen through an element's shape that opens to the full frame; the shape's edge keeps the outgoing shot's easing.
- Camera through: push toward a point until one flat colour fills the frame, cut inside that colour, continue the push at the same speed in the next shot.
- Carry momentum across: the same direction and roughly the same speed on both sides of the cut.
- After a cut onto a plain ground, the subject is on screen within 3 frames. No empty frames.

## Logo and ending
- The logo assembles from its own parts or from the motif; it does not just fade in. It lands on the end hit and then stays alive (a slow drift, a last small move at +12 frames).
- The address or call to action arrives 6 to 10 frames after the logo and holds 1.5 to 2.5 s.

## What makes a shot look cheap
- A flat colour with centred text and a fade. Even timing on everything. Elements that pop in together. Motion that starts and stops dead. Small subjects in empty space. Decorative shapes with no job. A cross-fade between two unrelated layouts. A hold with nothing alive in it.
