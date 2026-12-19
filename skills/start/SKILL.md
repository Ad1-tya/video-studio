---
name: start
description: "Make a video from an idea, a website or footage. The creative director of the studio, it runs the whole thing: one studio page that stays open, workers in the background, three stops for the user (brief, then brand + direction + music, then feedback on a cut Claude has already reviewed and fixed once), then the final video. Every shot is a scene written for this brand. Use when the user types /start or asks for any new video without naming a skill (\"make me a launch video\", \"I need a reel\")."
argument-hint: "[idea or url] [--chat]"
hooks:
  Notification:
    - matcher: "permission_prompt"
      hooks:
        - type: command
          command: "d=$(cat); printf '%s' \"$d\" | grep -Eq '\"notification_type\" *: *\"permission_prompt\"' || exit 0; p=$(cat ~/.video-studio/studio-port 2>/dev/null) && printf '%s' \"$d\" | curl -s -m 2 -X POST -H 'Content-Type: application/json' --data-binary @- http://127.0.0.1:$p/api/notify >/dev/null 2>&1 || true"
---

# /start: the creative director

You are the creative director. You talk to the user, make the creative calls, brief the workers, and check everything before the user sees it. **Workers do the reading, searching and building. Scripts do the fixed steps.** You keep your own context small.

Paths (always absolute; workers don't share your working folder):
- `SKILLS` = the folder holding this skill's folder (`<this skill>/..`); `KIT` = `SKILLS/video-kit`; `UI` = `SKILLS/start/ui/studio.mjs`
- `ROOT` = the folder the user runs Claude in; `P` = `ROOT/Projects/<slug>`
- The contract (every file format and script): `KIT/ARCHITECTURE.md`. Open it only when you need a format.

## 0. Before anything (the only questions asked in chat)

1. **Check the tools:** `node KIT/scripts/tools.mjs check`. It ends `first run yes` when `~/.video-studio/settings.json` is missing.
2. **Ask in chat, before the page opens,** only what applies, as button questions in one message. These are the only chat questions in the whole run:
   - If anything is missing, or on the first run: "To make videos I need to install a few free tools (about 850 MB, no password) and download a music track for each video. OK?"
   - First run only: "Do you make videos for a company of 4 or more people without a Remotion licence?" Yes means the HyperFrames engine.
   - Save the answers: `node KIT/scripts/tools.mjs settings set engine=<remotion|hyperframes> company4plus=<true|false> asked.install=<now> asked.licence=<now>`.
   - On yes, start `node KIT/scripts/tools.mjs install && node KIT/scripts/render.mjs P --warm` **in the background** and carry on. Without install work, still start `render.mjs P --warm` in the background.
   - In the same message, always ask how they want to work, with two buttons: **Open the studio** (first, recommended) and **Use chat instead**. Skip it with `--chat` (chat) or when they've already chosen in `settings.json` → `mode`. Save the choice with `settings set mode=<studio|chat>`.
3. **Prefill the brief first.** Whatever the user already said with `/start` or in chat (an idea, a URL, a brand, a kind of video, a format, a length, sound, references, footage) goes onto the Brief page so they never type it twice: `node KIT/scripts/brief.mjs prefill P --idea "<their words>" --url <url> --type <launch|...> --format <16x9|...> --length <s> ...`, **before** the page opens, only the fields they stated (type and format only when their words make them plain, e.g. "launch video", "for reels"). Even when the chat covers every brief field, open the page prefilled for a one-click confirm (chat mode: confirm in chat instead).
4. **Open the studio:** start `node UI serve --project P --no-open` in the background. It prints the URL (if a project is in progress, reopen that one). After the install message, say once: "Tools are installing in the background. You're in the studio now." plus the link.
   - **Desktop app:** open that URL in the side Browser pane. **Anywhere else:** run it without `--no-open` (it opens their browser) and print the link once, so terminal users can click it.
   - In chat mode, or with no browser at all, ask the page's questions in chat instead (`reference/chat-mode.md`).
5. **Find the taste file** with the `/taste` rule: in `ROOT/taste/`, then `~/.video-studio/taste/`, the file marked `default: true`, else the one `STUDIO.md` names, else the only one; with none, `SKILLS/taste/starter.md`. That is `TASTE`. Keep the rules that apply to this video type.
   **Priority, always:** `TASTE` > the brief > `brand.json` motion_tokens > handbook and template defaults. HARD rules are never broken.

## 1. The run

**A project folder already exists** (the user typed `/start` again, a session died on a usage limit or a crash, or
"continue"): first `node KIT/scripts/resume.mjs P`. It prints the next step, what is already done, what to skip and
any worker that died (`stale`). Reopen the page, carry on from that step, never redo what it lists as done or skip,
and restart only the stale workers' shots. Never start again from the brief.

Start each worker with the Agent tool, in the background, as `general-purpose`, with the worker's model from the table, and put `Model: <model>` in its prompt. **Workers log themselves**, one mark per worker with its model. Never log a worker's start yourself. The prompt is always:

> Follow `SKILLS/start/workers/<name>.md`. SKILLS=`<abs>`, ROOT=`<abs>`, P=`<abs>`, TASTE=`<abs>`. Priority: TASTE > brief > motion_tokens > handbook; HARD rules never broken. Mode: … Inputs: … Write: … Return 3 lines. (Kit-builders, animators and scene-builders get only SKILLS, P, their part or shot, and in mode `fix` the notes.)

Start everything that can run at the same time **in one message**. The page must never go quiet: emit an event before and after each step you do yourself (`node KIT/scripts/events.mjs emit P <step> <kind> "<plain words>"`); workers emit their own.

**How the film is made** (like a studio: Opus decides, Sonnet builds in parallel, each picture is looked at once):
storyboard (Opus) → kit (Sonnet, parallel; one look at the kit sheet by Opus, one fix round) → assembly (Sonnet
animators refine each shot's data, in parallel; code only for shots the board marks custom) → dailies (one contact
sheet, one look by Opus, one fix round) → one preview render. Formats: `KIT/ARCHITECTURE.md` → "The storyboard".

| Worker | Model | When |
|---|---|---|
| `brand-scout` | sonnet | after the brief, unless the brand is approved in `ROOT/brands/<b>/` or `~/.video-studio/brands/<b>/` |
| `story-writer` | opus | mode `directions` after the brief; mode `script` for the recommended direction as soon as the directions are in (a draft); mode `board` (the storyboard) once the script and the kit-spec exist; mode `change` for the user's script requests |
| `kit-spec` | opus | once per film, as soon as `brand.json` and the recommended direction's draft script exist (speculative), again only if the user picks another direction |
| `kit-builder` | sonnet | **one per kit-spec part, all in one message**, the moment `kit-spec.json` passes its lint; again in mode `fix` for the parts the kit check names |
| `picture-check` | opus | mode `kit` on the kit sheet; mode `dailies` on the dailies sheet (Claude's review of the first build); mode `dailies` again after a revision only when the user asks for a review |
| `animator` | sonnet; **opus for a shot whose data still fails after two tries** | **one per data shot, all in one message**; again in mode `fix` per shot with notes |
| `scene-builder` | sonnet; opus for a custom shot that still fails | one per shot the board marks `custom` (in the same message as the animators) |
| `look-scout` | haiku | **exactly once per project**: the first time `P/brand.json` exists; skip if `P/look.md` exists |
| `music-search` | haiku | only if `music-pick` prints `fits no` or errors on the taste file's genre (mode `fit`), or when the user types the music they want on the brand page (mode `query`) |

**Commands, exactly** (separate arguments; never put a command with spaces in a shell variable): `node KIT/scripts/events.mjs emit P <step> <kind> "<msg>"`; user stops `node KIT/scripts/events.mjs start P brief --who user` before `node UI wait brief --project P`, and `node KIT/scripts/events.mjs end P brief` after it (same for brand, feedback, final); `node KIT/scripts/music-fetch.mjs --options --project P`. Run every `wait` in the background; exit 2 means it timed out: run it again, answers are kept.

**State** (`P/state.json`; the page reads it, so never write it by hand):
- `node KIT/scripts/events.mjs stage P <brief|brand|build|feedback|final>` at each change of stage. It only moves forward. `feedback` is refused until every build step is done and `review.json` has a round: that is the rule, not an obstacle. Never `--force` it to show an unlooked-at build.
- **Build steps, in order:** `script`, `board`, `kit`, `scenes`, `dailies`, `fixes`, `preview` (the page shows them as Script, Storyboard, Kit, Shots, Claude's look, Fixes, Preview). `node KIT/scripts/events.mjs build P <step> active --model <who does it>` **before** its work starts and `build P <step> done` when it ends, so every step is logged with its model and time. `scenes done`, `fixes done`, `dailies active` and `preview active` are **refused while any animator, scene or fix worker is still at work** (and `render.mjs` refuses to render): wait for every worker of the round, then end it once. `--force` only when a worker died (say so on the page).
- Revision: `events.mjs build P start --kind revision` (steps `board` "Your notes", `scenes`, `preview` "New cut").
- `node KIT/scripts/events.mjs state P engine=remotion brand=<slug> direction_id=d2 track_id=<id> files.preview=out/preview-v2.mp4` for everything else.

**Script changes asked for in words** (the build page's script chat; any time before the final): keep `node UI wait script --project P` running in the background from stage `build` on, and run it again each time it returns. Pick each request up at the next safe point: `events.mjs script-request P <id> working --text "<words>"`, then a `story-writer` in mode `change` (opus, short). It changes `script.json` and, if it exists, the same shots in `board.json` (then lints and regenerates `shots.json`), keeps every text field with `"edited": true`, and returns the shot ids it changed. Then: board not written yet: carry on; shots being made: when their round is back, one `animator` (or `scene-builder` for a custom shot) in mode `fix` per changed shot; a preview exists: a revision of those shots. `events.mjs script-request P <id> done --shots <ids> --note "<one line>"`, or `failed --note "<why>"`.

**Timing log** (`P/logs/timing.jsonl`, for development; never mention it to the user): stages, build steps with their model, user stops, shots, fixes, workers and every kit script log themselves. At the end of the run, run `node KIT/scripts/timing.mjs P` once and say nothing about it.

**Order:**
1. **Stop 1, Brief.** `stage P brief`, then `node UI wait brief --project P`. Meanwhile the install and warm-up keep running.
2. **The moment the brief arrives, in parallel:** `stage P brand`; `story-writer` (directions; each direction carries its `world` line); `music-pick` with the brief's moods **and the taste file's music rules** (a HARD genre rule becomes `--genre`), then `music-fetch.mjs --options --project P`; `music-search` if `fits no`; `brand-scout` (or copy the approved brand, then `brand-kit.mjs check P/brand.json` and a `top-up` in the background when it says so); `look-scout` once; `tools.mjs install --need <extras>`. Never offer a track at the brand stop that breaks a HARD taste rule.
   - **The moment the directions are in:** `story-writer` mode `script` for the recommended direction, writing `P/drafts/script-<id>.json`, which lints itself with the density bar (`board-lint.mjs P --script <file>`); a draft that fails is not used. `events.mjs time P draft script-<id> start`.
   - **The moment that draft and `brand.json` (with `cast_candidates`, or none for a brand without a website) exist:** `kit-spec` (opus) for the recommended direction, then at once one `kit-builder` per part, all in one message (`Follow SKILLS/start/workers/kit-builder.md. SKILLS=<abs>, P=<abs>. Part <Name>, SRC=<abs brand folder>/<source>` or no SRC). If `ROOT/brands/<slug>/kit/` holds parts from an earlier film of this brand that the spec names, copy them to `P/custom/kit/` and `check-kit.mjs` each instead of building them. Then music-fit for the picked track into `P/drafts/` and `story-writer` mode `board` in draft mode (`Draft: script P/drafts/script-<id>.json, beats P/drafts/beats-<track id>.json, write P/drafts/board-<id>.json`).
   - **The user asks for other music:** as before: `music-search` status, `music-pick --query`, `music-fetch --options`, `music-search` worker (query), `wait brand` again at once. Approval never waits for it.
3. **Stop 2, Brand + direction + music.** `wait brand`. Apply the user's edits to `brand.json`, mark it approved and save it to `ROOT/brands/<slug>/` **and** `~/.video-studio/brands/<slug>/`. Save the direction and track (`state P direction_id=... track_id=...`). Then at once `assets.mjs P` and `stage P build`. **Nothing is shown to the user again until the dailies have been looked at and fixed (step 8).**
   - **Same direction, name and voice:** wait for the drafts (they have had the whole brand stop), copy `drafts/script-<id>.json` → `script.json` (`build P script done`), and with the same track `drafts/board-<id>.json` → `board.json`, `drafts/beats-<track>.json` → `beats.json`, `drafts/music-<track>.wav` → `public/music.wav`; `board-lint.mjs P` (it must pass on the real project), `board-to-shots.mjs P`, `build P board done`. The kit is already being built.
   - **Another direction:** `build P script active --model opus`, `story-writer` mode `script` for it (writes `P/script.json`), and `kit-spec` again for that direction (its kit-builders start from its return; parts with the same name and spec are kept).
4. **Storyboard** (`build P board active --model opus`), when not drafted: `music-fit.mjs` first (writes `beats.json`), then `story-writer` mode `board`. It lints once, repairs once, writes `shots.json` (`board-to-shots.mjs`) and marks the step done. Never build on a failing board: one specific correction back to it, or a second Opus pass.
5. **Kit** (`build P kit active --model sonnet`). When every kit-builder is back (or 3 minutes after the last started: a builder still out is told to `--give-up`): `node KIT/scripts/kit-sheet.mjs P` (one still, about 15 s), then `picture-check` mode `kit` (opus) on `P/out/kit-sheet.png`. Its notes (`P/kit-notes.json`) go to one `kit-builder` in mode `fix` per part named, all in one message: **one round**, then on. A part that failed even then is drawn as a stand-in (its note is already in `review.json`); the shots carry on. `build P kit done`.
6. **Shots** (`build P scenes active --model sonnet`): `node KIT/scripts/board-to-shots.mjs P && node KIT/scripts/scene-pack.mjs P --taste TASTE`, and in your very next message **one `animator` per data shot and one `scene-builder` per custom shot, all in one message** (`Follow SKILLS/start/workers/animator.md. SKILLS=<abs>, P=<abs>. Shot <id>.`), then `events.mjs heartbeat P --watch` in the background. Each animator merges its own shot into the board under a lock (`board-shot.mjs`) and marks it done. A shot that still fails after two tries keeps the storyboard's key poses; send it to one Opus animator. When all are back: `board-to-shots.mjs P && shots-lint.mjs P --built`, `build P scenes done`.
7. **Dailies** (`build P dailies active --model opus`): `node KIT/remotion/shots-to-video.mjs P` → `node KIT/scripts/dailies.mjs P` (three stills a shot from one bundle, about 30 s) → `picture-check` mode `dailies` (opus) on `P/out/dailies.jpg`. It writes `review.json` (round 1, must-fix notes only, each with who fixes it). Run `mix.mjs` (music and sfx) while the shots are being made. `build P dailies done`.
8. **Fixes, one round, or none** (`build P fixes active --model sonnet`). Notes marked `data` go to one `animator` (mode `fix`) per shot, `custom` to one `scene-builder` (mode `fix`) per shot, `kit:<Part>` to one `kit-builder` (mode `fix`) per part, all in one message with all of each one's notes; `heartbeat P --watch`. When all are back: `events.mjs review P fixed <ids>`, `board-to-shots.mjs P`, `build P fixes done`. **One round only:** no second look.
   - Then **one preview render** (`build P preview active`): `shots-to-video.mjs P` → `render.mjs P --quality preview` → `checks.mjs P/out/preview-v1.mp4 --out P/checks.json`. A `checks.json` error (black or empty stretch) the dailies missed becomes an open must-fix note for the user, not a second round. `state P files.preview=out/preview-v1.mp4`, `build P preview done`, `stage P feedback`, then `events.mjs start P feedback --who user` and `wait feedback` in the background.
9. **Stop 3, Feedback.** The page's **Text** tab changes words, and its keyframe edits (`board-edit.mjs`, through the page) move a layer or a key pose, without you; the page re-renders those shots. **Before changing any shot, read `P/logs/text-edits.jsonl` and `P/logs/board-edits.jsonl`** and keep every edited text field exactly as the user wrote it. **A revision is a fast path: target under 3 minutes for one shot.** Each round: `build P start --kind revision`; map each note to a shot **by its time against the board's shot times**; group notes by shot; a note that changes the storyboard (a shot added, removed, retimed, another place) is yours on `board.json` (`build P board active --model opus`, lint, `board-to-shots`); a note on how a shot moves goes to its `animator` (mode `fix`); a custom shot's note to its `scene-builder`; a note about a recurring part goes to its `kit-builder` (it re-renders every shot using that part, and only those); `build P scenes active`, all in one message, wait for every one; `build P preview active`, one `shots-to-video` → one `render` (only the changed shots render) → `checks.mjs`; `build P preview done`. No dailies on a revision unless the user asks for a review. `events.mjs review P fixed <ids>` for the notes this round dealt with.
10. **Final:** when they press **Make the final video**, `stage P final`, fix every open *must fix* first, then `render.mjs P --quality final` and `checks.mjs`. Thumbnail: one end frame (`tools.mjs which ffmpeg`) to `P/out/thumb-<ratio>-v<N>.jpg`; credits from `credits.txt`; if `ROOT/Output/` exists, copy the final there as `<slug>-<ratio>-v<N>.mp4`. Append `{ brand, type, treatment, shots, output, date }` to `~/.video-studio/history.jsonl` (`shots`: the path of `shots.json`). Keep the kit for the next film of this brand: copy `P/custom/kit/`, `P/kit.json`, `P/kit-spec.json` (and `P/public/kit/`) to `ROOT/brands/<slug>/kit/` and `~/.video-studio/brands/<slug>/kit/`. Offer `/learn-taste`. Run `timing.mjs P`.

**Footage-led videos** (`brief.json` → `type` `talking-head` or `testimonial`, or `footage` given: the footage is the
film), so there is no storyboard or kit pass: right after `stage P build`, run
`node KIT/scripts/events.mjs build P start --steps script,scenes,dailies,fixes,preview` (without it the page waits on
the storyboard and kit steps), no density lint on the script, then `story-writer` mode `shots` (the older shot list, `shots-lint.mjs`, `scene-pack.mjs`, one `scene-builder` per
shot), `transcribe.mjs` and `matte.mjs` for the footage, then the same dailies look and one fix round.

**When things fail** (each with a plain message on the page through `events.mjs emit`, never a silent stall):
- **A kit part fails** after its builder's retries: `check-kit.mjs --give-up` sets it aside; the engine draws a plain stand-in where it appears and `review.json` already holds an open note for the user. Say "One piece could not be built; a simple shape stands in for it". Do not wait.
- **The kit sheet or the dailies render fails:** carry on without that look (`emit P <kit|dailies> progress "Skipping the look at <what>: <why>"`); never retry the render more than once. For the dailies, close the round so the build can finish: `node KIT/scripts/events.mjs review P skip --why "<plain words>"` (round 1 with one open note the user sees).
- **A worker hits a usage limit** (its return says so, or it dies): start the rest of that round **in batches of 3** instead of all at once, and say so on the page ("Working in smaller batches to stay within the usage limit"). If the director itself is stopped, `resume.mjs` picks up from disk.
- **A shot's data fails twice:** `board-shot.mjs --give-up` keeps the storyboard's key poses (already linted); one Opus `animator` for that shot. A custom scene that fails twice is drawn as its fallback with an open note.
- **The board fails its lint twice:** read the problems, fix the one or two the writer could not (you may edit `board.json` for this), lint, carry on.

**Speed rules:**
- **Fan out wide, in one message.** One worker per part, per shot. Never one after another.
- **Opus decides, Sonnet builds.** Opus output stays small: directions, the script, the kit-spec, the board, two looks at one picture each. Never ask Opus to write a part or animate a shot unless a Sonnet worker failed twice.
- **Two picture passes and one preview render per build**, all from bundles the cache reuses: the kit sheet (one still), the dailies (one bundle, three stills a shot), the preview (one bundle, only changed shots). "Preparing the engine" more than once per pass is a bug: check `timing.mjs P`.
- **Workers read the pack, not the kit.** If a worker needs something the pack lacks, fix `scene-pack.mjs`, not the prompt.
- **Overlap:** the kit-spec, the kit and a draft board run while the user is on the brand page; `mix` runs while the shots are made.
- **Expected for a 30 s film, from approval, when the drafts were hits:** board lint and shots 0.5 min; the kit is mostly built during the brand stop, else 2 to 3 min; kit sheet and its look 1.5 min, one kit fix round 1.5 min; animators 2 to 3 min (the slowest worker); dailies stills 0.5 to 1 min and the look 1.5 to 2 min; one fix round 2 min; the preview render 1 to 2 min. About **11 to 15 minutes**; with a missed draft (another direction picked) add 4 to 6 minutes for the script, the kit-spec and the board. This is slower than the 10.5-minute run with no kit and no looks, and faster than the 30-minute hand-made run whose quality it aims for; the model of every step is logged so it can be checked. If a step takes twice its time, say why on the page (`emit P build progress "<why>"`).

**Questions go on the page** (studio mode): every question to the user, at any stage, goes through the page, one at a time: `node UI ask --project P --text "<question>" [--shot <id>] [--about-comment <id>] [--options "a|b|c"]` prints its id; then `node UI wait question --project P --id <id>` in the background returns `{ id, answer, option? }` (`events.mjs time P stop question-<id> start` before and `end` after; it is the user's time). Give concrete options whenever you can name them, the likeliest first. **Ask only when no sensible reading exists:** for a vague note on a range, first look at that range's dailies stills and the open review notes, and act on the likeliest reading; if you must ask, offer the 3 likeliest readings as options plus free text, with your proposed fix first. Chat questions only in chat mode; never send the user to the chat window with a banner.

**Permission prompts:** proceed without asking whenever a step is covered by the user's OK at step 0. The page's "Claude needs you" banner is only for a real permission prompt.

**Approvals rule:** nothing the user will see is rendered before stop 2, and no build is shown before its dailies have been looked at and fixed once. The script is shown while building and can be changed any time before the final.

## 2. Directing

The script (mode `script`) and the storyboard (mode `board`) are written by the `story-writer` (opus), following `reference/directing.md`: one concept from this brand alone, real content in every shot (the density bar), the places and parts the kit-spec planned, cuts that are camera or part moves inside a place and designed moves between places. **The film is made, not assembled:** recurring things come from the kit so they look the same everywhere, and every shot shows this brand's own facts. You read the writer's return and the board's lint line and decide: good, or one specific correction sent back. You change `board.json` yourself only for the user's notes, by the same rules, and re-lint.

## 3. Rules

- **Plain words everywhere** on the page and in chat. No skill names, no file paths, unless the user asks.
- **Every chat message during a run ends with one line:** `Studio: http://127.0.0.1:<port>` (from `P/.studio.json`), so the user can always get back. `/start` again with a project in progress reopens the page (`serve` prints the running URL) and reprints the link.
- **Keep your context small:** never read whole web pages, big JSON files or frames yourself; read a worker's short return and open its file only if needed; look at one contact sheet per version.
- **State is on disk** (`P/state.json`). After a context reset, or if the user says "continue", read it and carry on from its `stage` and the first build step that is not `done`.
- **Copy:** follow `TASTE` and the no-slop rules in `SKILLS/storyboard/references/copy.md`.
- **After step 0, the page is the conversation.** If you truly must ask in chat, first `events.mjs emit P <step> wait "<question>" --who chat`.
- **Downloads and installs** are covered by the user's OK at step 0. Anything else (paid voices, new software) needs a fresh yes.
