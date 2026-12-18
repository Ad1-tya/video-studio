// The page's own logic (live.js): when Feedback opens, the build's named steps, Claude's review, the script.
// Plus the fake project's still states and the alignment rules in the stylesheet.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { currentStep, feedbackOpen, buildProgress, stepLabel, reviewNotes, reviewRunning, scriptTimeline, scriptText, running, norm, quietEvent } from "../live.js";
import { findBin } from "../serve.mjs";

const UI = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const iso = (msAgo = 0) => new Date(Date.now() - msAgo).toISOString();
const answered = { brief: { at: iso(9e5) }, brand: { decision: "approve", at: iso(8e5) } };
const first = (statuses, extra = {}) => ["script", "shots", "scenes", "cut", "review", "fixes", "preview"].map((id, i) => ({ id, status: statuses[i] || "pending", ...(extra[id] || {}) }));
const ev = (step, kind, msg = "", extra = {}) => norm({ step, kind, msg, ts: iso(), ...extra });

test("Feedback stays shut while the stage is build, even with a preview file and a waiting request", () => {
  const snap = { answers: answered, pending: ["feedback"], preview: { file: "out/preview-v1.mp4", mtime: Date.now() },
    state: { stage: "build", step: "build", updated: iso(1000), build: { kind: "first", percent: 80, steps: first(["done", "done", "done", "done", "done", "active"]) } } };
  assert.equal(feedbackOpen(snap), false);
  assert.equal(currentStep(snap), "preview");
});

test("Feedback opens the moment the stage is feedback", () => {
  const snap = { answers: answered, pending: ["feedback"], preview: { mtime: Date.now() },
    state: { stage: "feedback", updated: iso(1000), build: { kind: "first", percent: 100, steps: first(Array(7).fill("done")) } } };
  assert.equal(currentStep(snap), "feedback");
});

test("notes sent: back on Build as a revision, before and after the director starts it; the stage stays feedback", () => {
  const done = { kind: "first", percent: 100, steps: first(Array(7).fill("done")) };
  const sent = { answers: { ...answered, feedback: { action: "notes", at: iso(1000) } }, pending: [], preview: { mtime: Date.now() - 5e4 }, state: { stage: "feedback", updated: iso(60000), build: done } };
  assert.equal(currentStep(sent), "preview");
  const early = buildProgress(sent, []);
  assert.equal(early.kind, "revision");
  assert.equal(early.title, "Applying your notes");
  assert.equal(early.done, false);
  assert.deepEqual(early.steps.map((s) => s.status), ["active", "pending", "pending", "pending"]);

  const rev = { ...sent, state: { stage: "feedback", updated: iso(0), build: { kind: "revision", percent: 40, steps: [
    { id: "shots", label: "Your notes", status: "done" }, { id: "scenes", label: "Scenes", status: "active", n: 1, of: 3 }, { id: "cut", label: "New cut", status: "pending" }, { id: "preview", label: "Preview", status: "pending" }] } } };
  assert.equal(currentStep(rev), "preview");
  const bp = buildProgress(rev, []);
  assert.equal(bp.title, "Applying your notes");
  assert.equal(bp.percent, 40);
  assert.equal(bp.done, false);
  assert.deepEqual(bp.steps.map(stepLabel), ["Your notes", "Scenes 1 of 3", "New cut", "Preview"]);
  // No first-build step (script, review, fixes) is replayed.
  assert.ok(!bp.steps.some((s) => ["script", "review", "fixes"].includes(s.id)));

  const back = { ...rev, pending: ["feedback"], state: { stage: "feedback", updated: iso(0), build: { ...rev.state.build, percent: 100, steps: rev.state.build.steps.map((s) => ({ ...s, status: "done" })) } } };
  assert.equal(currentStep(back), "feedback");
});

test("asking for the final video goes to Final", () => {
  const snap = { answers: { ...answered, feedback: { action: "final", at: iso(0) } }, pending: [], state: { stage: "feedback", updated: iso(5000) } };
  assert.equal(currentStep(snap), "final");
});

test("build steps come from state.json: labels, scenes n of N, percent", () => {
  const snap = { state: { stage: "build", build: { kind: "first", percent: 31, steps: first(["done", "done", "active"], { scenes: { n: 4, of: 9 } }) } } };
  const bp = buildProgress(snap, []);
  assert.equal(bp.title, "Building your video");
  assert.equal(bp.percent, 31);
  assert.equal(bp.done, false);
  assert.deepEqual(bp.steps.map(stepLabel), ["Script", "Shot list", "Scenes 4 of 9", "First cut", "Claude's review", "Fixes", "Preview"]);
  assert.equal(bp.active.id, "scenes");
});

test("a finished build is done: no active step, bar full, whatever the last event said", () => {
  const events = [ev("render", "start", "Joining scenes"), ev("render", "progress", "Joining scenes", { pct: 96 })];
  for (const state of [
    { stage: "build", build: { kind: "first", percent: 100, steps: first(Array(7).fill("done")) } },
    { stage: "feedback", build: { kind: "first", percent: 96, steps: first(["done", "done", "done", "done", "done", "done", "active"]) } },
  ]) {
    const bp = buildProgress({ state }, events);
    assert.equal(bp.done, true);
    assert.equal(bp.active, null);
    assert.equal(bp.percent, 100);
    assert.ok(bp.steps.every((s) => s.status === "done"));
  }
  // Looking back at Build from a later step is always the finished state.
  assert.equal(buildProgress({ state: { stage: "build", build: { percent: 50, steps: first(["done", "active"]) } } }, events, { readOnly: true }).done, true);
});

test("older projects without build.steps: steps are derived, nothing throws", () => {
  const none = buildProgress({ state: { step: "build" } }, []);
  assert.deepEqual(none.steps.map((s) => s.id), ["script", "shots", "scenes", "cut", "review", "preview"]);
  assert.equal(none.steps[0].status, "active");
  const mid = buildProgress({ state: { step: "build" }, script: { beats: [{ id: 1, onScreen: "Hi" }] }, shots: { shots: Array(9).fill({}) }, stills: Array(4).fill({}) },
    [ev("render", "start", "Building"), ev("render", "progress", "Building scene 4 of 9")]);
  assert.deepEqual(mid.steps.map((s) => s.status), ["done", "done", "active", "pending", "pending", "pending"]);
  assert.equal(stepLabel(mid.steps[2]), "Scenes 4 of 9");
  assert.ok(mid.percent > 0 && mid.percent < 100);
  assert.equal(buildProgress({}, []).done, false);
  // No state.json at all keeps the old rule: a new preview opens Feedback.
  assert.equal(currentStep({ answers: answered, preview: { mtime: Date.now() } }), "feedback");
  // A `step` without `stage` or `build` opens Feedback only on that step or when Claude waits for notes.
  assert.equal(currentStep({ answers: answered, preview: { mtime: Date.now() }, state: { step: "build", updated: iso(0) } }), "preview");
  assert.equal(currentStep({ answers: answered, preview: { mtime: Date.now() }, pending: ["feedback"], state: { step: "build", updated: iso(0) } }), "feedback");
});

test("review.json: the contract's notes, fixed and open; older shapes still read", () => {
  const notes = reviewNotes({ reviewNotes: { round: 1, pass: true, notes: [
    { id: "r1", t0: 1, t1: 2, shot: 1, text: "Fixed thing", status: "fixed", must_fix: true, kind: "creative" },
    { id: "r2", t0: 6.2, t1: 6.2, shot: 5, text: "Open thing", status: "open" }] } });
  assert.deepEqual(notes, [
    { id: "r1", t0: 1, t1: 2, shot: 1, text: "Fixed thing", status: "fixed" },
    { id: "r2", t0: 6.2, t1: null, shot: 5, text: "Open thing", status: "open" }]);
  const old = reviewNotes({ reviewNotes: [{ t: 2.5, t2: 3.5, shot: 2, must_fix: true, text: "Too close to the edge" }] });
  assert.deepEqual(old, [{ id: "1", t0: 2.5, t1: 3.5, shot: 2, text: "Too close to the edge", status: "open" }]);
  assert.deepEqual(reviewNotes({}), []);
});

test("Claude is reviewing while the review step is active", () => {
  assert.equal(reviewRunning({ state: { build: { steps: first(["done", "done", "done", "done", "active"]) } } }), true);
  assert.equal(reviewRunning({ state: { build: { steps: first(Array(7).fill("done")) } } }, [ev("review", "start")]), false);
  assert.equal(reviewRunning({}, [ev("review", "start", "Reviewing")]), true);
  assert.equal(reviewRunning({}, [ev("review", "start"), ev("review", "done")]), false);
});

test("review events show as work now; single notes stay quiet", () => {
  assert.equal(quietEvent(ev("checks", "start", "Reviewing the first cut")), false);
  assert.equal(quietEvent(ev("review", "note", "Logo late")), true);
  assert.equal(running([ev("review", "start", "Reviewing")]).step, "review");
});

test("script: story with shots[].titles, and beats[] as the fallback", () => {
  const script = { story: "It opens on a pile of laptops.", shots: [{ id: 1, titles: [{ text: "AI made software", t_s: 0.4 }, { text: "easy to make", t_s: 0.9 }] }, { id: 2, titles: [] }, { id: 3, titles: [{ text: "Preamb", t_s: 3.2 }] }] };
  assert.deepEqual(scriptTimeline(script), [
    { shot: 1, titles: [{ text: "AI made software", t_s: 0.4 }, { text: "easy to make", t_s: 0.9 }] },
    { shot: 3, titles: [{ text: "Preamb", t_s: 3.2 }] }]);
  assert.equal(scriptText(script), "AI made software\neasy to make\nPreamb");
  const old = { beats: [{ id: 1, start: 0, end: 6, onScreen: "Hello" }, { id: 2, start: 6, end: 12, onScreen: "" }, { id: 3, start: 12, end: 18, onScreen: "World" }] };
  assert.deepEqual(scriptTimeline(old), [{ shot: 1, titles: [{ text: "Hello", t_s: 0 }] }, { shot: 3, titles: [{ text: "World", t_s: 12 }] }]);
  assert.equal(scriptText(old), "Hello\nWorld");
  assert.equal(scriptText(null), "");
});

test("stylesheet and pages: cap-height trimming with a fallback, no Preview ready, Claude's notes off the user's list", () => {
  const css = fs.readFileSync(path.join(UI, "studio.css"), "utf8");
  assert.match(css, /@supports \(text-box-trim: trim-both\)/);
  assert.match(css, /text-box-edge: cap alphabetic/);
  assert.match(css, /\.cap \{[^}]*padding-bottom: 0\.14em/);
  assert.match(css, /\.progress-panel\.done \.loader[^{]*\{ display: none; \}/);
  assert.doesNotMatch(css, /gradient\(/);
  const src = (f) => fs.readFileSync(path.join(UI, f), "utf8");
  for (const f of ["app.js", "live.js", "page-preview.js", "page-feedback.js", "feedback.js", "serve.mjs", "test/fake-project.mjs"]) assert.doesNotMatch(src(f), /preview ready/i, f);
  assert.doesNotMatch(src("feedback.js"), /addClaudeNotes|by: "claude"/);
  assert.match(src("feedback.js"), /"Comments"\], \["claude", "Claude review"\]/);
  assert.match(src("feedback.js"), /Claude is reviewing/);
  assert.match(src("page-brand.js"), /"Brand"[\s\S]*"Directions"[\s\S]*"Music"/);
});

test("fake project: each still state lands on the right page", { skip: !findBin("ffmpeg") && "ffmpeg not found" }, () => {
  const read = (P, rel) => { try { return JSON.parse(fs.readFileSync(path.join(P, rel), "utf8")); } catch { return null; } };
  const mt = (f) => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } };
  const snapOf = (P) => {
    const answers = {};
    for (const p of ["brief", "brand", "script", "feedback", "final"]) { const a = read(P, `answers/${p}.json`); if (a) answers[p] = a; }
    const pending = ["brief", "brand", "script", "feedback", "final"].filter((p) => mt(path.join(P, "answers", `${p}.request`)) > mt(path.join(P, "answers", `${p}.json`)));
    const out = fs.existsSync(path.join(P, "out")) ? fs.readdirSync(path.join(P, "out")).filter((f) => /^preview.*\.mp4$/.test(f)) : [];
    const stills = fs.existsSync(path.join(P, "out/stills")) ? fs.readdirSync(path.join(P, "out/stills")) : [];
    return { answers, pending, state: read(P, "state.json"), script: read(P, "script.json"), reviewNotes: read(P, "review.json"), brand: read(P, "brand.json"), directions: read(P, "directions.json"), track: read(P, "music/track.json"),
      preview: out.length ? { file: out[0], mtime: mt(path.join(P, "out", out[0])) } : null, stills: stills.map((name) => ({ name })) };
  };
  const expect = { "brand-loading": "brand", build: "preview", "build-done": "preview", revision: "preview", feedback: "feedback" };
  for (const [state, page] of Object.entries(expect)) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "studio-fake-"));
    execFileSync(process.execPath, [path.join(UI, "test/fake-project.mjs"), root, "--state", state], { stdio: "pipe" });
    const snap = snapOf(path.join(root, "Projects/demo"));
    assert.equal(currentStep(snap), page, state);
    const bp = buildProgress(snap, []);
    if (state === "build") { assert.equal(bp.done, false); assert.equal(stepLabel(bp.steps[2]), "Scenes 4 of 9"); assert.ok(snap.script.story); assert.equal(snap.stills.length, 4); }
    if (state === "build-done") { assert.equal(bp.done, true); assert.equal(bp.percent, 100); }
    if (state === "revision") { assert.equal(bp.title, "Applying your notes"); assert.equal(bp.done, false); assert.equal(bp.steps.length, 4); }
    if (state === "feedback") { assert.equal(bp.done, true); assert.deepEqual(reviewNotes(snap).map((n) => n.status), ["fixed", "fixed", "open"]); }
    if (state === "brand-loading") { assert.equal(snap.brand.partial, true); assert.equal(snap.track, null); }
    fs.rmSync(root, { recursive: true, force: true });
  }
});
