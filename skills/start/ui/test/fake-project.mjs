#!/usr/bin/env node
/**
 * A pretend run for trying the studio page: plays Claude's side of a whole video into <root>/Projects/demo.
 *
 *   node test/fake-project.mjs <root> [--speed 1]
 *   node studio.mjs serve --root <root> --project Projects/demo
 *
 * It writes files in stages (brand colours, then fonts, then logo; directions one by one; the track; the script
 * scene by scene), emits progress events, asks a question in chat halfway through the build, makes a preview with no
 * sound first (the feedback page must refuse it) and then one with sound, and waits for the page's answers like
 * Claude would. Needs ffmpeg for the media files.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { findBin, appendEvent } from "../serve.mjs";

const root = path.resolve(process.argv[2] || "/tmp/studio-demo");
const speed = Number(process.argv[process.argv.indexOf("--speed") + 1]) || 1;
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

console.log(`Fake project at ${P}. Open the studio page now; fill in the brief.`);
write("state.json", { step: "brief", choices: {}, updated: new Date().toISOString() });
ask("brief");
const brief = await answered("brief");
done("brief");
console.log("brief:", brief.brief?.what || brief.mode);

/* Brand, directions and music, all at once, filling in over time. */
write("state.json", { step: "brand", choices: {}, updated: new Date().toISOString() });
ask("brand");
ev("brand-scout", "start", "Reading preamb.com");
await sleep(2);
const colors = [
  { name: "Butter", hex: "#f6efd9", role: "Background" }, { name: "Ink", hex: "#201b14", role: "Text" },
  { name: "Indigo", hex: "#4e3e9e", role: "Accent" }, { name: "Paper", hex: "#ffffff", role: "Cards" }, { name: "Clay", hex: "#d9774b", role: "Highlights" },
];
write("brand.json", { name: "Preamb", slug: "preamb", partial: true, colors });
ev("brand-scout", "progress", "Found 5 colours", { pct: 35 });
ev("story-writer", "start", "Writing three directions");
await sleep(2.5);
write("brand.json", { name: "Preamb", slug: "preamb", partial: true, sample_headline: "Pretty ambitious", colors, fonts: [{ family: "Fraunces", role: "Headlines", weights: [400] }, { family: "Inter", role: "Body", weights: [400, 600] }] });
ev("brand-scout", "progress", "Found the fonts: Fraunces and Inter", { pct: 70 });
const dirs = [
  { id: "a", name: "Pretty ambitious", logline: "The video earns the name, then shows where it came from", hook: "Paper laptops pile up until a hand sweeps them away", beats: ["Software got easy to make", "A hand sweeps the pile away", "One product is left", "The name lands"], tone: "playful", why: "Matches the brand's warmth", recommended: true },
  { id: "b", name: "Quiet confidence", logline: "Calm UI moments, one idea per beat", hook: "A single cursor blinks on butter", beats: ["A blank page", "The product fills it", "Three features, one at a time", "End card"], tone: "calm" },
  { id: "c", name: "Fast cuts", logline: "Every bar a new screen", hook: "Twelve screens in four seconds", beats: ["Rapid montage", "Freeze on the hero screen", "Logo"], tone: "energetic" },
];
for (let i = 0; i < 3; i++) { await sleep(1.5); write("directions.json", dirs.slice(0, i + 1)); ev("story-writer", "progress", `Wrote direction ${i + 1} of 3`, { pct: (i + 1) * 33 }); }
ev("story-writer", "done", "Three directions ready");
await sleep(1);
write("brand.json", { name: "Preamb", slug: "preamb", sample_headline: "Pretty ambitious", source: ["preamb.com"], colors, fonts: [{ family: "Fraunces", role: "Headlines", weights: [400] }, { family: "Inter", role: "Body", weights: [400, 600] }], logos: [{ file: "public/logo.svg", label: "Wordmark", on: "light" }], images: [{ file: "public/poster.png", label: "Poster from the site" }], patterns: ["Paper cut-outs with soft shadows", "Hand-drawn underline"], motion: ["Drop and settle, then a small bob on the beat"], motion_tokens: { personality: ["playful", "warm"], transition: "wipe-torn", transitions_ok: ["cut", "object"], dont: ["glitch", "crossfade"] }, voice: { tone: "Warm, a little cheeky", use: ["make", "worth"], avoid: ["revolutionary"] }, rules: { do: ["Real UI"], dont: ["Gradients"] } });
ev("brand-scout", "done", "Brand ready");
ev("music-pick", "start", "Found 3 tracks that fit, checking they're safe for Instagram");
await sleep(2);
write("music/track.json", { id: "groove", title: "Sunday Groove", artist: "Lesfm", url: "https://pixabay.com/music/", file: "music/groove.mp3", bpm: 104, reason: "Bright funk at 104 BPM; the drop lands on the name", alternatives: [
  { id: "calm", title: "Soft Morning", artist: "Lesfm", file: "music/calm.mp3", reason: "Calmer, for the quiet direction" },
  { id: "drive", title: "Night Drive", artist: "Coma-Media", reason: "Not downloaded yet" },
  { id: "pop", title: "Paper Pop", artist: "QubeSounds", file: "music/calm.mp3", reason: "Playful plucks" }] });
ev("music-pick", "done", "Picked Sunday Groove");
const brand = await answered("brand");
done("brand");
console.log("brand:", brand.direction, brand.track?.id, (brand.edits || []).length, "edits");

/* Script, scene by scene. */
write("state.json", { step: "script", choices: { direction: brand.direction }, updated: new Date().toISOString() });
ev("story-writer", "start", "Writing the script");
const beats = [
  ["Paper laptops pile up on butter until the frame is nearly full", "AI made software easy to make"],
  ["A hand sweeps the whole pile away; one laptop is left rocking", "Now make it worth using"],
  ["The laptop screen fills the frame with the real product", "Preamb"],
  ["Three features land one per bar", "Plan. Build. Ship."],
  ["The wordmark draws on, the music hits the end", "preamb.com"],
];
const script = { title: "Preamb launch", project: "demo", brand: "preamb", ratio: "16x9", direction: "Pretty ambitious", beats: [] };
for (let i = 0; i < beats.length; i++) {
  await sleep(1.2);
  const story = i === 3 ? `Three features land one per bar: ${beats[i][1]}` : beats[i][0];
  script.beats.push({ id: i + 1, start: i * 6, end: (i + 1) * 6, story, onScreen: beats[i][1], visual: beats[i][0], scene: "word-stamp" });
  write("script.json", script);
  ev("story-writer", "progress", `Wrote scene ${i + 1} of ${beats.length}`, { pct: Math.round((100 * (i + 1)) / beats.length) });
}
ev("story-writer", "done", "Script ready");
// No script stop any more: the script shows on the Build page, where the user can edit it while it builds.

/* Build, with a question in chat halfway. */
write("state.json", { step: "build", choices: {}, updated: new Date().toISOString() });
ev("render", "start", "Building your video");
for (let k = 1; k <= 9; k++) {
  await sleep(1.5);
  ev("render", "progress", `Building scene ${k} of 9`, { pct: Math.round((k / 9) * 90) });
  fs.mkdirSync(path.join(P, "out/stills"), { recursive: true });
  ff("-f", "lavfi", "-i", `testsrc2=s=640x360:r=1:d=1`, "-vf", `hue=h=${k * 40}`, "-frames:v", "1", path.join(P, `out/stills/scene-${String(k).padStart(2, "0")}.png`));
  if (k === 4) { ev("render", "ask", "Claude is asking to run ffmpeg", { who: "chat" }); await sleep(5); }
}
// The first preview comes out with no sound: the feedback page has to refuse it.
fs.mkdirSync(path.join(P, "out"), { recursive: true });
ff("-f", "lavfi", "-i", "testsrc2=s=1280x720:r=30:d=8", "-pix_fmt", "yuv420p", path.join(P, "out/preview-latest.mp4"));
ev("render", "done", "Preview ready (no sound yet)");
write("state.json", { step: "feedback", choices: {}, updated: new Date().toISOString() });
await sleep(8);
ev("mix", "start", "Adding the music");
ff("-f", "lavfi", "-i", "testsrc2=s=1280x720:r=30:d=8", "-i", path.join(P, "music/groove.mp3"), "-shortest", "-pix_fmt", "yuv420p", "-c:a", "aac", path.join(P, "out/preview-latest.mp4.tmp.mp4"));
fs.renameSync(path.join(P, "out/preview-latest.mp4.tmp.mp4"), path.join(P, "out/preview-latest.mp4"));
ev("mix", "done", "Preview ready with sound");
// Claude reviews the preview too; its notes land in the user's list.
ev("review", "start", "Reviewing the preview", { who: "claude" });
await sleep(3);
appendEvent(P, { step: "review", kind: "note", who: "claude", msg: "The logo lands a beat late; pull it onto the hit", t_s: 6.2, shot_id: 5 });
write("review.json", [{ t: 2.5, t2: 3.5, shot: 2, must_fix: true, kind: "layout", text: "Text sits too close to the top edge" }]);
ev("review", "done", "Review written");
ask("feedback");
let fb = await answered("feedback");
done("feedback");
console.log("feedback:", fb.action, (fb.comments || []).length, "comments");
while (fb.action !== "final") {
  write("state.json", { step: "build", choices: {}, updated: new Date().toISOString() });
  ev("render", "start", "Re-rendering the scenes you commented on", { eta: 12 });
  for (let k = 1; k <= 4; k++) { await sleep(2); ev("render", "progress", `Scene ${k} of 4`, { pct: k * 25 }); }
  ff("-f", "lavfi", "-i", "testsrc=s=1280x720:r=30:d=8", "-i", path.join(P, "music/groove.mp3"), "-shortest", "-pix_fmt", "yuv420p", "-c:a", "aac", path.join(P, "out/preview-v2.mp4"));
  fs.copyFileSync(path.join(P, "out/preview-v2.mp4"), path.join(P, "out/preview-latest.mp4"));
  ev("render", "done", "New preview ready");
  write("state.json", { step: "feedback", choices: {}, updated: new Date().toISOString() });
  fs.rmSync(path.join(P, "answers/feedback.json"));
  ask("feedback");
  fb = await answered("feedback");
  done("feedback");
}

/* Final render. */
write("state.json", { step: "final", choices: {}, updated: new Date().toISOString() });
ev("final-render", "start", "Rendering at full quality");
for (let k = 1; k <= 5; k++) { await sleep(1.5); ev("final-render", "progress", `Full quality: ${k * 20}%`, { pct: k * 20 }); }
ff("-f", "lavfi", "-i", "testsrc2=s=1920x1080:r=30:d=8", "-i", path.join(P, "music/groove.mp3"), "-shortest", "-pix_fmt", "yuv420p", "-c:a", "aac", path.join(P, "out/final-16x9-v1.mp4"));
write("credits.txt", "Music: “Sunday Groove” by Lesfm (Pixabay)");
ev("final-render", "done", "Your video is ready");
console.log("final ready");
