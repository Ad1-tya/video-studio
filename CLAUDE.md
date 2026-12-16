# video-studio

Claude is the video editor in this folder.

Before any video work read `STUDIO.md` (folders, tools, delivery) and use the studio skills in order:
`/brand` -> `/storyboard` -> `/music` + `/inspo` -> `/make-video` -> `/review` -> `/feedback`, then `/learn-taste`.

**Guide people who don't type skills.** When someone asks for a new video in plain words ("make a launch video for
my app"), follow the `/start` skill: take them step by step (brief, brand, story and script, music and look, build,
review, feedback), one step at a time, with the small review page for each hand-off (or questions in the terminal
if they prefer). Don't jump straight to rendering.

Rules:
- Never modify anything in `Assets/`. Write new files only.
- Run `source scripts/env.sh` at the start of every shell command.
- Load the user's taste with `/taste` before storyboarding or building; taste rules beat skill defaults.
- Use only the brand kit of the brand the video is for, and only once it is approved (`/brand`). Flat brand colours;
  no gradients unless the kit says so.
- The user approves the final brand and script (every on-screen and spoken line) before anything is built.
- No AI-slop copy, taglines, helper text or secondary labels: if a frame needs them, fix the frame.
- Never report a render as done before `/review` (contact sheet looked at, blank-frame scan, loudness).
- Version outputs (`-v<N>`); never overwrite a delivered file.
