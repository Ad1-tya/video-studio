---
name: feedback
description: "Open a video review page for a render: the user plays it, clicks the timeline to comment on a moment or drags across it to comment on a range, then presses Send feedback and every note comes back to Claude in one batch. Claude then maps each note to a beat, fixes them, renders the next version and reviews it. Use when the user types /feedback, wants to give notes on a video, or after showing a new version."
argument-hint: "[video file, default: the newest render] [--project Projects/<slug>]"
---

# /feedback

Timestamps beat descriptions. "The caption at 0:07 sits too low" is one fix; "the middle feels off" is three
guesses. This page gets the first kind.

## 1. Open the page
Pick the video: the file the user named, else the newest render in `Output/` for the current project.
- **Called by `/start`:** the studio page already has the feedback step. Nothing to open; wait for the answer with
  `node <skills>/start/ui/studio.mjs wait feedback --project Projects/<slug>` (in the background).
- **On its own:** run, in the background:
  ```bash
  node <skills>/start/ui/studio.mjs serve --project Projects/<slug>     # the studio page, feedback step
  # or the one-shot page for any file:
  node <skills>/start/ui/studio.mjs feedback Output/<file>.mp4 --project Projects/<slug>
  ```
  It opens the browser; in the desktop app use `--no-open` and open the printed URL in the browser pane. Tell the
  user in one line: pause where something is wrong and type, or drag across the Comments lane for a stretch, then
  press Send feedback.

What the page has:
- A player with play/pause, mute and full screen, and the keyboard shortcuts behind a key icon.
- Two lanes. **Video** (frames, a ruler with a tick per second, the script's beats as diamonds) only moves the
  playhead. **Comments** holds every note as a numbered block; overlapping notes share its height in rows.
- The comment box always floats at the bottom of the list. Its time tag follows the playhead; a drag on the
  Comments lane makes it a range (with edges you can pull, snapping to the playhead); its × makes it a note on
  the whole video. Pausing puts the cursor in the box.
- Notes can be selected, edited in place, trimmed or moved on the lane, and deleted (bin, or the Delete key) with
  an Undo toast. Cmd/Ctrl+Z undoes any change.
- Earlier rounds sit behind the history icon in the Comments header, newest first, each note with "Add again".
- Comments are numbered in the order they were written (the list shows the newest first); the answer keeps those numbers (`n`). They survive a refresh until sent. Notes without a time are about the whole video (`"t": null`).

If the page can't open (remote machine, no browser) or the user would rather type: ask for notes as
`0:07 caption too low` / `0:18-0:23 too slow` lines in chat and treat them the same way. If the Send button fails,
the page copies everything as text so the user can paste it.

## 2. When the feedback arrives
The server prints the notes and saves `Projects/<slug>/feedback/<video>-<time>.json` (and `.md`).
1. Read every note. Map each to its beat and to the code or edit that makes that moment (scene, layer, cut).
2. Reply with a short plan: one line per note, what you'll change. Ask only if a note can be read two ways in a
   way that matters; otherwise pick the likely reading and say so.
3. Fix all of them in one pass. Notes about taste ("too slow", "too much text") also check the rest of the video
   for the same problem.
4. Render the next version (bump `-v<N>`), run `/review`, then show it with one line per note saying what changed.
5. Offer `/feedback` on the new version. A send with no comments means approved.
6. After the round, offer `/learn-taste` so general notes become rules for next time.

## Sharing with someone else
The page runs on the user's machine. To collect notes from a client or teammate, send them the video and ask them
for timestamped notes, or, where the claude-artifacts connector is available, publish a review page as an
artifact with a `db` capability and read their comments back with the db tools.
