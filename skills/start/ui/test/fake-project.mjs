#!/usr/bin/env node
/**
 * A pretend run for trying the studio page: plays Claude's side of a whole video into <root>/Projects/demo.
 *
 *   node test/fake-project.mjs <root> [--speed 1]
 *   node test/fake-project.mjs <root> --state <brand-loading|build|build-done|revision|feedback|feedback-revision|feedback-loading|music-searching|music-results|script-requests|brief-prefill|build-cut|feedback-question|build-kit|build-dailies|build-look|build-storyboard> [--serve [--port n]]
 *   node studio.mjs serve --root <root> --project Projects/demo
 *
 * Without --state it plays the whole run: files in stages (brand colours, then fonts, then logo; directions one by
 * one; the track; the script), the build's named steps in state.json (script, shots, scenes n of N, cut, review,
 * fixes, preview) with a question in chat halfway, Claude's review.json, then stage "feedback"; notes start a
 * revision build ("Applying your notes", the stage stays "feedback"). It waits for the page's answers like Claude.
 * With --state it writes one still moment and exits, so each state of the page can be looked at:
 *   brand-loading  music found, one direction written, the brand half read: the step bar with skeletons below
 *   build          mid-build: script and shot list done, scenes 4 of 9, stills stacking, story + Timeline
 *   build-done     every step done, stage still "build": the bar waits at 97% on "Opening feedback"
 *   revision       after notes: "Applying your notes" with its own steps
 *   feedback-revision  notes sent, the revision under way: stays on Feedback with the revision strip and per-note states
 *   feedback-loading   stage "feedback" before the preview file exists: the Feedback skeleton
 *   music-searching / music-results  brand page ready, a "Find tracks" request sent: the Music loader / the found tracks
 *   feedback       stage "feedback": preview, Comments, the Text tab (shots.json `text` fields with limits) and
 *                  Claude review with the one note it could not fix
 * --serve also starts the page for that state with a pretend renderer, so "Apply changes" on the Text tab can be
 * tried without rendering anything: it waits a few seconds and copies the preview to a new version. A text that
 * contains the word "fail" makes the pretend render fail, to see the error and that nothing was changed.
 * --aspect 9x16|4x5 makes the scene stills in that shape (default 16x9). Needs ffmpeg for the media files.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { findBin, appendEvent, serve } from "../serve.mjs";

if (process.argv.includes("--help") || process.argv.includes("-h")) {
  console.log(fs.readFileSync(new URL(import.meta.url), "utf8").match(/\/\*\*([\s\S]*?)\*\//)[1].replace(/^ \* ?/gm, "").trim());
  process.exit(0);
}
const root = path.resolve(process.argv[2] || "/tmp/studio-demo");
const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const speed = Number(arg("--speed")) || 1;
const only = arg("--state");
const P = path.join(root, "Projects", "demo");
const ffmpeg = findBin("ffmpeg");
const sleep = (s) => new Promise((r) => setTimeout(r, (s * 1000) / speed));
const write = (rel, obj) => { const f = path.join(P, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof obj === "string" ? obj : JSON.stringify(obj, null, 2)); };
const ev = (step, kind, msg, extra = {}) => appendEvent(P, { step, kind, msg, who: "claude", ...extra });
const ff = (...args) => execFileSync(ffmpeg, ["-v", "error", "-y", ...args]);
const answered = async (page) => { const f = path.join(P, "answers", `${page}.json`); while (!fs.existsSync(f)) await sleep(0.5); return JSON.parse(fs.readFileSync(f, "utf8")); };
const ask = (page) => { write(`answers/${page}.request`, new Date().toISOString()); ev(page, "wait", { brand: "Ready for you to check", script: "The script is ready for you", feedback: "The preview is ready for your notes" }[page] || "Waiting for you", { who: "user" }); };
const done = (page) => { try { fs.rmSync(path.join(P, "answers", `${page}.request`)); } catch {} };

fs.rmSync(P, { recursive: true, force: true });
fs.mkdirSync(path.join(P, "public"), { recursive: true });
if (!ffmpeg) { console.error("ffmpeg is needed for the fake media"); process.exit(1); }

// Media: a logo, a giant poster (the old page showed it full size), a music track, two previews, a final.
write("public/logo.svg", `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="64" viewBox="0 0 240 64"><circle cx="32" cy="32" r="22" fill="#4e3e9e"/><text x="66" y="42" font-family="Georgia" font-size="30" fill="#201b14">Preamb</text></svg>`);
ff("-f", "lavfi", "-i", "color=c=0x4e3e9e:s=1600x2400", "-frames:v", "1", path.join(P, "public/poster.png"));
fs.mkdirSync(path.join(P, "music"), { recursive: true });
ff("-f", "lavfi", "-i", "sine=f=330:d=20", "-f", "lavfi", "-i", "sine=f=495:d=20", "-filter_complex", "amix=inputs=2", "-b:a", "96k", path.join(P, "music/groove.mp3"));
ff("-f", "lavfi", "-i", "sine=f=262:d=12", "-b:a", "96k", path.join(P, "music/calm.mp3"));

const now = () => new Date().toISOString();
/* state.json as the director writes it: the stage, and the build's named steps (ARCHITECTURE.md, "state.json"). */
const LABELS = { script: "Script", shots: "Shot list", scenes: "Scenes", cut: "First cut", review: "Claude's review", fixes: "Fixes", preview: "Preview" };
const WEIGHT = { script: 5, shots: 10, scenes: 40, cut: 15, review: 10, fixes: 15, preview: 5 };
let build = null, stage = "brief";
const startBuild = (kind, ids = Object.keys(LABELS), labels = {}) => { build = { kind, percent: 0, steps: ids.map((id) => ({ id, label: labels[id] || LABELS[id], status: "pending" })) }; };
const startRevision = () => startBuild("revision", ["shots", "scenes", "cut", "preview"], { shots: "Your notes", cut: "New cut" });
const setStage = (st) => { stage = st; write("state.json", { stage, step: stage, choices: {}, ...(build ? { build } : {}), updated: now() }); };
/* build.scenes: one line per scene with its own status (reading | writing | compiled | rendered) and percent. */
const SCENE_PCT = { reading: 15, writing: 45, compiled: 75, rendered: 100 };
const scene = (id, status) => {
  build.scenes ||= Array.from({ length: 9 }, (_, i) => ({ id: i + 1, label: `Scene ${i + 1}`, status: "waiting", pct: 0 }));
  Object.assign(build.scenes[id - 1], { status, pct: SCENE_PCT[status] });
};
const step = (id, status, n, of) => {
  const i = build.steps.findIndex((x) => x.id === id);
  build.steps.forEach((x, k) => { if (k < i) { x.status = "done"; if (x.of != null) x.n = x.of; } });
  Object.assign(build.steps[i], { status }, of != null ? { n, of } : {});
  const total = build.steps.reduce((a, x) => a + WEIGHT[x.id], 0);
  build.percent = Math.round((100 * build.steps.reduce((a, x) => a + WEIGHT[x.id] * (x.status === "done" ? 1 : x.status === "active" && x.of ? x.n / x.of : 0), 0)) / total);
  setStage(stage);
};

const colors = [
  { name: "Butter", hex: "#f6efd9", role: "Background" }, { name: "Ink", hex: "#201b14", role: "Text" },
  { name: "Indigo", hex: "#4e3e9e", role: "Accent" }, { name: "Paper", hex: "#ffffff", role: "Cards" }, { name: "Clay", hex: "#d9774b", role: "Highlights" },
];
const fonts = [{ family: "Fraunces", role: "Headlines", weights: [400] }, { family: "Inter", role: "Body", weights: [400, 600] }];
const fullBrand = { name: "Preamb", slug: "preamb", sample_headline: "Pretty ambitious", source: ["preamb.com"], colors, fonts, logos: [{ file: "public/logo.svg", label: "Wordmark", on: "light" }], images: [{ file: "public/poster.png", label: "Poster from the site" }], patterns: ["Paper cut-outs with soft shadows", "Hand-drawn underline"], motion: ["Drop and settle, then a small bob on the beat"], motion_tokens: { personality: ["playful", "warm"], transition: "wipe-torn", transitions_ok: ["cut", "object"], dont: ["glitch", "crossfade"] }, voice: { tone: "Warm, a little cheeky", use: ["make", "worth"], avoid: ["revolutionary"] }, rules: { do: ["Real UI"], dont: ["Gradients"] } };
const dirs = [
  { id: "a", name: "Pretty ambitious", logline: "The video earns the name, then shows where it came from", hook: "Paper laptops pile up until a hand sweeps them away", beats: ["Software got easy to make", "A hand sweeps the pile away", "One product is left", "The name lands"], tone: "playful", why: "Matches the brand's warmth", recommended: true },
  { id: "b", name: "Quiet confidence", logline: "Calm UI moments, one idea per beat", hook: "A single cursor blinks on butter", beats: ["A blank page", "The product fills it", "Three features, one at a time", "End card"], tone: "calm" },
  { id: "c", name: "Fast cuts", logline: "Every bar a new screen", hook: "Twelve screens in four seconds", beats: ["Rapid montage", "Freeze on the hero screen", "Logo"], tone: "energetic" },
];
const track = { id: "groove", title: "Sunday Groove", artist: "Lesfm", url: "https://pixabay.com/music/", file: "music/groove.mp3", bpm: 104, reason: "Bright funk at 104 BPM; the drop lands on the name", alternatives: [
  { id: "calm", title: "Soft Morning", artist: "Lesfm", file: "music/calm.mp3", reason: "Calmer, for the quiet direction" },
  { id: "drive", title: "Night Drive", artist: "Coma-Media", reason: "Slower, for a late-night feel (no preview: no play button)" },
  { id: "pop", title: "Paper Pop", artist: "QubeSounds", file: "music/calm.mp3", reason: "Playful plucks" }] };
/* script.json: `story` is what the video says and how it flows; `shots[].titles` are the on-screen words with times. */
const shotWords = [["AI made software", "easy to make"], ["Now make it worth using"], ["Preamb"], ["Plan.", "Build.", "Ship."], ["preamb.com"]];
const script = {
  title: "Preamb launch", project: "demo", brand: "preamb", ratio: "16x9", direction: "Pretty ambitious",
  story: "Software got easy to make, and the screen fills with paper laptops to prove it. A hand sweeps the pile away and one is left: the point is no longer making it, but making it worth using.\n\nThat one laptop opens on Preamb itself. Three things it does land one per bar, plan, build, ship, and the wordmark draws on as the music hits its end.",
  shots: shotWords.map((titles, i) => ({ id: i + 1, titles: titles.map((text, k) => ({ text, t_s: +(i * 1.6 + k * 0.5).toFixed(1) })) })),
};
/* shots.json + video.json: the text of each shot as data, with the scene-builder's limits (Plan 5). */
const ROLE = ["headline", "headline", "headline", "label", "url"];
const shotsJson = { fps: 30, shots: shotWords.map((words, i) => ({
  id: i + 1, scene: `custom-${i + 1}`, dur_s: 1.6,
  text: Object.fromEntries(words.map((value, k) => [words.length === 1 ? "title" : `line${k + 1}`, { value, role: ROLE[i], max_chars: Math.max(12, value.length + 6), hard_max_chars: Math.max(18, value.length + 14), max_lines: 1 }])),
})) };
const videoJson = { fps: 30, quality: "preview", scenes: shotWords.map((_, i) => ({ id: i + 1, from: i * 48, dur: 48 })) };
const still = (k) => { fs.mkdirSync(path.join(P, "out/stills"), { recursive: true }); ff("-f", "lavfi", "-i", `testsrc2=s=${arg("--aspect") === "9x16" ? "360x640" : arg("--aspect") === "4x5" ? "512x640" : "640x360"}:r=1:d=1`, "-vf", `hue=h=${k * 40}`, "-frames:v", "1", path.join(P, `out/stills/scene-${String(k).padStart(2, "0")}.png`)); };
const preview = (name, src = "testsrc2") => {
  fs.mkdirSync(path.join(P, "out"), { recursive: true });
  ff("-f", "lavfi", "-i", `${src}=s=1280x720:r=30:d=8`, "-i", path.join(P, "music/groove.mp3"), "-shortest", "-pix_fmt", "yuv420p", "-c:a", "aac", path.join(P, `out/${name}.tmp.mp4`));
  fs.renameSync(path.join(P, `out/${name}.tmp.mp4`), path.join(P, `out/${name}`));
};
/* review.json: the one review round inside Build. Fixed notes are done; open ones are left for the user to see. */
const review = { round: 1, pass: true, notes: [
  { id: "r1", t0: 0.8, t1: 1.6, shot: 1, text: "The pile filled the frame too late; it now lands on the first bar", status: "fixed", must_fix: true, kind: "creative" },
  { id: "r2", t0: 2.5, t1: 3.5, shot: 2, text: "Text sat too close to the top edge", status: "fixed", must_fix: true, kind: "checklist" },
  { id: "r3", t0: 6.2, t1: 6.2, shot: 5, text: "The logo lands a beat late; pull it onto the hit", status: "open", must_fix: false, kind: "taste" },
] };

/* ---------- one still moment of the page (--state) */
if (only) {
  const ago = (s) => new Date(Date.now() - s * 1000).toISOString();
  write("answers/brief.json", { brief: { what: "A launch film for preamb.com", type: "launch" }, page: "brief", at: ago(600) });
  write("brief.json", { what: "A launch film for preamb.com", type: "launch", slug: "demo" });
  if (only === "brand-loading") {
    write("brand.json", { name: "Preamb", slug: "preamb", partial: true, colors });
    write("directions.json", dirs.slice(0, 1));
    write("music/track.json", track); // the music is usually the first thing to arrive
    setStage("brand");
    ev("brand", "progress", "Music ready: Sunday Groove");
    ev("brand-scout", "start", "Reading preamb.com");
    ev("brand-scout", "progress", "Found 5 colours", { pct: 35 });
    ev("story-writer", "start", "Writing three directions");
    ev("story-writer", "progress", "Wrote direction 1 of 3", { pct: 33 });
  } else if (only === "brief-prefill") {
    // The /start chat's words, waiting for the Brief page to open: nothing sent yet.
    fs.rmSync(path.join(P, "answers/brief.json"), { force: true }); fs.rmSync(path.join(P, "brief.json"), { force: true });
    write("answers/brief-prefill.json", { idea: "A 30 second launch film for Preamb", url: "https://preamb.com", brand: "Preamb", type: "launch", format: ["16x9", "9x16"], length_s: 30, sound: "text", references: ["https://example.com/ref"] });
    setStage("brief");
  } else if (only === "music-searching" || only === "music-results") {
    // The brand page ready for approval; the user asked for other music ("Find tracks").
    const req = { id: "m1", query: "slow lo-fi piano, no drums", ts: ago(20) };
    write("brand.json", fullBrand); write("directions.json", dirs); write("script.json", script);
    const found = only === "music-results" ? [{ id: "w1", title: "Rainy Keys", artist: "Lofium", file: "music/calm.mp3", reason: "Soft piano, no drums" }, { id: "w2", title: "Late Hour", artist: "Pixelwave", file: "music/groove.mp3", reason: "Slow lo-fi, warm" }] : [];
    write("music/track.json", { ...track, alternatives: [...track.alternatives, ...found] });
    write("answers/music-request.json", req);
    setStage("brand");
    write("state.json", { stage: "brand", step: "brand", choices: {}, music_search: { id: "m1", query: req.query, status: only === "music-results" ? "done" : "searching", added: found.map((x) => x.id) }, updated: now() });
    ask("brand");
  } else {
    write("brand.json", fullBrand); write("directions.json", dirs); write("music/track.json", track); write("script.json", script);
    write("shots.json", shotsJson); write("video.json", videoJson);
    write("answers/brand.json", { decision: "approve", direction: "a", track: { id: "groove", title: "Sunday Groove" }, page: "brand", at: ago(500) });
    ev("story-writer", "done", "Script ready");
    stage = "build";
    if (only === "build") {
      startBuild("first");
      for (let k = 1; k <= 4; k++) still(k);
      ev("build", "start", "Writing 9 scenes by hand. This might take a while");
      for (let k = 0; k < 4; k++) ev("render", "progress", "Preparing the engine", { pct: 1 });
      ev("build", "progress", "Scene 4 of 9 rendered");
      for (let k = 1; k <= 9; k++) scene(k, k <= 4 ? "rendered" : k <= 6 ? "compiled" : k <= 8 ? "writing" : "reading");
      step("scenes", "active", 4, 9);
    } else if (only === "build-look") {
      // The one-author build: script (the storyboard), scenes, check, preview. The box shows the author's own contact sheet.
      startBuild("first", ["script", "scenes", "check", "preview"], { script: "Storyboard", check: "Claude's look" });
      Object.assign(WEIGHT, { script: 8, scenes: 62, check: 16, preview: 14 });
      fs.mkdirSync(path.join(P, "out"), { recursive: true });
      ff("-f", "lavfi", "-i", "testsrc2=s=1600x900:r=1:d=1", "-vf", "hue=h=200", "-frames:v", "1", path.join(P, "out/look.jpg"));
      step("scenes", "active", 3, 6);
    } else if (only === "build-storyboard") {
      // The storyboard on the Build page: every shot with its picture (a section still, an image, or a kind tile), layout and how it leaves.
      startBuild("first", ["script", "scenes", "check", "preview"], { script: "Storyboard", check: "Claude's look" });
      Object.assign(WEIGHT, { script: 8, scenes: 62, check: 16, preview: 14 });
      for (let k = 1; k <= 3; k++) still(k);
      fs.mkdirSync(path.join(P, "public/sections"), { recursive: true });
      ff("-f", "lavfi", "-i", "testsrc2=s=640x360:r=1:d=1", "-vf", "hue=h=120", "-frames:v", "1", path.join(P, "public/sections/s2-problem.png"));
      const pic = (frame, uses, layout, out, i) => ({ uses, frame, layout, ground: "Paper #f6f1e7", moves: "the cards rise in turn", in: i ? "push from the last card" : "", out, from_site: null });
      const sbs = [
        [[{ kind: "type" }], "hero-type", "the headline centred, big, on bare paper", "the headline lifts away"],
        [[{ kind: "section", ref: "s2-problem", how: "rebuilt as live cards" }], "card-row", "three cards in a row, the middle one raised", "the cards slide left"],
        [[{ kind: "image", ref: "poster.png" }], "full-bleed", "the product still fills the frame", "a hard cut on the beat"],
        [[{ kind: "logo" }], "end-card", "the logo and the address, centred", ""],
        [[{ kind: "object", ref: "asterisk" }], "object-hero", "the asterisk alone, large", ""]];
      script.world = "The brand is a desk of paper cards.";
      script.shots = script.shots.map((x, i) => ({ ...x, story: ["The headline arrives.", "Three problems on three cards.", "The product, full frame.", "The logo closes it.", "One last mark."][i], start: +(i * 1.6).toFixed(1), end: +((i + 1) * 1.6).toFixed(1), picture: pic(sbs[i][1], sbs[i][0], sbs[i][2], sbs[i][3], i) }));
      write("script.json", script);
      step("scenes", "active", 3, 5);
    } else if (only === "build-kit" || only === "build-dailies") {
      // The new first build: storyboard, kit, scenes, dailies, fixes, preview. The box shows the kit sheet, then the dailies.
      const ids = ["script", "board", "kit", "scenes", "dailies", "fixes", "preview"];
      startBuild("first", ids, { board: "Storyboard", kit: "Kit", dailies: "Dailies" });
      WEIGHT.board = 10; WEIGHT.kit = 15; WEIGHT.dailies = 8;
      fs.mkdirSync(path.join(P, "out"), { recursive: true });
      ff("-f", "lavfi", "-i", "testsrc2=s=1600x900:r=1:d=1", "-frames:v", "1", path.join(P, "out/kit-sheet.png"));
      write("board.json", { version: 1, ratio: "16x9", places: [{ id: "app", what: "the workspace on its paper ground" }, { id: "end", what: "the brand colour and its type" }],
        shots: shotWords.map((words, i) => ({ id: i + 1, start_s: +(i * 1.6).toFixed(1), end_s: +((i + 1) * 1.6).toFixed(1), place: i < 3 ? "app" : "end", story: words[0], text: Object.fromEntries(words.map((w, k) => [`l${k + 1}`, { value: w, role: "headline" }])) })) });
      if (only === "build-dailies") {
        ff("-f", "lavfi", "-i", "testsrc2=s=1600x1000:r=1:d=1", "-vf", "hue=h=90", "-frames:v", "1", path.join(P, "out/dailies.jpg"));
        step("dailies", "active");
      } else step("kit", "active");
    } else if (only === "build-cut") {
      // The first cut exists and Claude is reviewing it: the stills box is a small player for the cut.
      startBuild("first");
      for (let k = 1; k <= 9; k++) still(k);
      preview("preview-v1.mp4");
      step("review", "active");
    } else if (only === "script-requests") {
      // The build page with the script's change chat: one done, one being updated, one waiting, one that failed.
      startBuild("first");
      for (let k = 1; k <= 4; k++) still(k);
      step("scenes", "active", 4, 9);
      write("state.json", { stage, step: stage, choices: {}, build, updated: now(), script_requests: [
        { id: "s1", text: "Make the opening shorter", status: "done", ts: ago(300) },
        { id: "s2", text: "Say Preamb out loud in the last line", status: "working", ts: ago(120) },
        { id: "s3", text: "Less about laptops, more about the product", status: "sent", ts: ago(60) },
        { id: "s4", text: "Add a pricing line", status: "failed", note: "the script is locked after the shot list", ts: ago(30) }] });
    } else if (only === "build-done") {
      startBuild("first");
      for (let k = 1; k <= 9; k++) still(k);
      write("review.json", review);
      ev("build", "done", "Fixes rendered");
      step("preview", "done");
    } else if (only === "feedback-question") {
      // Feedback is open and Claude has two questions: one about a comment, one general.
      for (let k = 1; k <= 9; k++) still(k);
      preview("preview-v1.mp4");
      write("review.json", review);
      startBuild("first");
      step("preview", "done");
      setStage("feedback");
      ask("feedback");
      write("answers/questions.json", [
        { id: "q1", text: "Which of the two openings do you prefer?", options: ["The pile of laptops", "The single cursor"], multi: false, status: "open", ts: ago(30) },
        { id: "q2", about: { shot: 2, t0: 2.4 }, text: "Should the hold be a full second, or just a beat?", multi: false, status: "answered", answer: "Just a beat", ts: ago(120) }] );
    } else if (only === "feedback-loading") {
      // Feedback is the stage but the preview file is not there yet: the page shows its skeleton.
      for (let k = 1; k <= 9; k++) still(k);
      startBuild("first");
      step("preview", "active");
      setStage("feedback");
      ev("render", "progress", "Rendering the preview", { pct: 40 });
    } else if (only === "revision" || only === "feedback-revision") {
      for (let k = 1; k <= 9; k++) still(k);
      preview("preview-v1.mp4");
      write("review.json", review);
      write("answers/feedback.json", { action: "notes", comments: [{ id: 101, n: 1, t: 2.4, shot_id: 2, shot: "custom-2", text: "Hold this a beat longer" }, { id: 102, n: 2, t: 5.1, shot_id: 4, shot: "custom-4", text: "Make the three words land one by one" }, { id: 103, n: 3, t: null, text: "Music a little lower" }], page: "feedback", at: ago(60) });
      ev("feedback", "answered", "You sent your notes", { who: "user" });
      stage = "feedback";
      startRevision();
      ev("build", "start", "Rebuilding the scenes you commented on");
      ev("build", "progress", "Rebuilding scene 1 of 3");
      scene(2, "rendered"); scene(4, "writing"); scene(5, "reading");
      step("scenes", "active", 1, 3);
    } else if (only === "feedback") {
      for (let k = 1; k <= 9; k++) still(k);
      preview("preview-v1.mp4");
      write("review.json", review);
      startBuild("first");
      step("preview", "done");
      setStage("feedback");
      ask("feedback");
    } else { console.error(`unknown --state ${only}`); process.exit(1); }
  }
  if (!process.argv.includes("--serve")) {
    console.log(`Fake project at ${P} in state "${only}". Run: node studio.mjs serve --root ${root} --project Projects/demo`);
    process.exit(0);
  }
  // The page with a pretend renderer: no Remotion, no real work. render.mjs "renders" by copying the preview.
  const pretend = async (argv) => {
    if (!/render\.mjs$/.test(argv[1])) return { code: 0, out: "ok" };
    const shots = JSON.parse(fs.readFileSync(path.join(P, "shots.json"), "utf8")).shots;
    for (const pct of [8, 35, 70, 96]) { await sleep(1); appendEvent(P, { step: "render", kind: "progress", msg: pct === 96 ? "Joining scenes" : "Rendering", pct }); }
    if (shots.some((x) => Object.values(x.text).some((f) => /\bfail\b/i.test(f.value)))) return { code: 1, out: "error: scene custom-2 did not compile" };
    const n = fs.readdirSync(path.join(P, "out")).filter((f) => /^preview-v\d+\.mp4$/.test(f)).length + 1;
    fs.copyFileSync(path.join(P, "out/preview-v1.mp4"), path.join(P, `out/preview-v${n}.mp4`));
    return { code: 0, out: `ok render: out/preview-v${n}.mp4` };
  };
  await serve({ root, project: "Projects/demo", port: Number(arg("--port")) || 4321, noOpen: true, textRunner: pretend });
  await new Promise(() => {});
}

/* ---------- the whole run */
console.log(`Fake project at ${P}. Open the studio page now; fill in the brief.`);
setStage("brief");
ask("brief");
const brief = await answered("brief");
done("brief");
console.log("brief:", brief.brief?.what || brief.mode);

/* Brand, directions and music, all at once, filling in over time. */
setStage("brand");
ask("brand");
ev("brand-scout", "start", "Reading preamb.com");
await sleep(2);
write("brand.json", { name: "Preamb", slug: "preamb", partial: true, colors });
ev("brand-scout", "progress", "Found 5 colours", { pct: 35 });
ev("story-writer", "start", "Writing three directions");
await sleep(2.5);
write("brand.json", { name: "Preamb", slug: "preamb", partial: true, sample_headline: "Pretty ambitious", colors, fonts });
ev("brand-scout", "progress", "Found the fonts: Fraunces and Inter", { pct: 70 });
for (let i = 0; i < 3; i++) { await sleep(1.5); write("directions.json", dirs.slice(0, i + 1)); ev("story-writer", "progress", `Wrote direction ${i + 1} of 3`, { pct: (i + 1) * 33 }); }
ev("story-writer", "done", "Three directions ready");
await sleep(1);
write("brand.json", fullBrand);
ev("brand-scout", "done", "Brand ready");
ev("music-pick", "start", "Found 3 tracks that fit, checking they're safe for Instagram");
await sleep(2);
write("music/track.json", track);
ev("music-pick", "done", "Picked Sunday Groove");
const brand = await answered("brand");
done("brand");
console.log("brand:", brand.direction, brand.track?.id, (brand.edits || []).length, "edits");

/* Build: every named step, with a question in chat halfway. The preview only reaches the user after the review. */
startBuild("first");
stage = "build";
step("script", "active");
ev("story-writer", "start", "Writing the script");
await sleep(2.5);
write("script.json", script);
ev("story-writer", "done", "Script ready");
write("shots.json", shotsJson); write("video.json", videoJson);
step("shots", "active");
ev("build", "start", "Writing the shot list");
await sleep(2);
ev("build", "progress", "Writing 9 scenes by hand, three groups in parallel. This might take a while");
for (let k = 1; k <= 9; k++) scene(k, "reading");
step("scenes", "active", 0, 9);
await sleep(3);
for (let k = 1; k <= 9; k++) scene(k, "writing");
step("scenes", "active", 0, 9);
for (let k = 1; k <= 9; k++) {
  await sleep(1);
  scene(k, "compiled");
  ev("build", "progress", `Scene ${k} of 9 written`);
  step("scenes", "active", k - 1, 9);
  await sleep(1);
  ev("render", "progress", "Preparing the engine", { pct: 1 });
  still(k);
  scene(k, "rendered");
  step("scenes", "active", k, 9);
  // A real permission prompt arrives as a notification through /api/notify; the next event lowers the banner.
  if (k === 4) { appendEvent(P, { step: "build", kind: "notification", who: "chat", msg: "Claude needs your permission to use Bash", type: "permission_prompt" }); await sleep(5); }
}
step("cut", "active");
ev("build", "progress", "Joining the scenes with the music");
await sleep(3);
step("review", "active");
ev("checks", "start", "Reviewing the first cut");
await sleep(3);
write("review.json", { ...review, pass: false, notes: review.notes.map((n) => ({ ...n, status: "open" })) });
ev("checks", "done", "Review written: 2 to fix");
step("fixes", "active", 0, 2);
ev("build", "progress", "Fixing shot 1");
await sleep(2);
step("fixes", "active", 1, 2);
ev("build", "progress", "Fixing shot 2");
await sleep(2);
write("review.json", review);
step("preview", "active");
ev("build", "progress", "Rendering the reviewed cut");
await sleep(2);
preview("preview-v1.mp4");
ev("build", "done", "Build finished");
step("preview", "done");
setStage("feedback");
ask("feedback");
let fb = await answered("feedback");
done("feedback");
console.log("feedback:", fb.action, (fb.comments || []).length, "comments");
let v = 1;
while (fb.action !== "final") {
  v++;
  // A revision: its own four steps; the stage stays "feedback" and the page shows "Applying your notes".
  startRevision();
  step("shots", "active");
  ev("build", "start", "Reading your notes");
  await sleep(2);
  for (let k = 1; k <= 3; k++) { step("scenes", "active", k - 1, 3); ev("build", "progress", `Rebuilding scene ${k} of 3`); await sleep(2); }
  step("cut", "active");
  ev("build", "progress", "Joining the new cut");
  await sleep(2);
  preview(`preview-v${v}.mp4`, "testsrc");
  ev("build", "done", "Build finished");
  fs.rmSync(path.join(P, "answers/feedback.json"));
  step("preview", "done");
  ask("feedback");
  fb = await answered("feedback");
  done("feedback");
}

/* Final render. */
setStage("final");
ev("final-render", "start", "Rendering at full quality");
for (let k = 1; k <= 5; k++) { await sleep(1.5); ev("final-render", "progress", `Full quality: ${k * 20}%`, { pct: k * 20 }); }
ff("-f", "lavfi", "-i", "testsrc2=s=1920x1080:r=30:d=8", "-i", path.join(P, "music/groove.mp3"), "-shortest", "-pix_fmt", "yuv420p", "-c:a", "aac", path.join(P, "out/final-16x9-v1.mp4"));
write("credits.txt", "Music: “Sunday Groove” by Lesfm (Pixabay)");
ev("final-render", "done", "Your video is ready");
console.log("final ready");
