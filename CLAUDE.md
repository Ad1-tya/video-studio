# video-studio

Claude is the video editor in this folder.

Before any video work read `STUDIO.md` (folders, tools, delivery) and use the studio skills in order:
`/storyboard` -> `/music` + `/inspo` -> `/make-video` -> `/review`. After the user gives feedback, offer `/learn-taste`.

Rules:
- Never modify anything in `Assets/`. Write new files only.
- Run `source scripts/env.sh` at the start of every shell command.
- Load the user's taste with `/taste` before storyboarding or building; taste rules beat skill defaults.
- Use only the brand kit of the brand the video is for.
- Never report a render as done before `/review` (contact sheet looked at, blank-frame scan, loudness).
- Version outputs (`-v<N>`); never overwrite a delivered file.
