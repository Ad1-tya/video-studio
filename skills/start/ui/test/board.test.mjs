// Keyframe and layer edits from the page (POST /api/board-edit), the new build steps and the storyboard Timeline.
// Nothing here renders: the runner is a stub that answers like board-edit.mjs does.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { validateBoardEdits, createBoardJobs } from "../board-edit-job.mjs";
import { buildProgress, boardTimeline, stepLabel, reviewRunning, STEP_WEIGHT, STEP_WEIGHT_V3, STEP_WEIGHT_V4 } from "../live.js";

const project = (state = { stage: "feedback", build: { kind: "first", percent: 100, steps: [{ id: "preview", status: "done" }] } }) => {
  const P = fs.mkdtempSync(path.join(os.tmpdir(), "studio-board-"));
  for (const f of ["board.json", "shots.json", "video.json"]) fs.writeFileSync(path.join(P, f), JSON.stringify({ file: f, v: 1 }));
  if (state) fs.writeFileSync(path.join(P, "state.json"), JSON.stringify(state));
  return P;
};
const stub = (calls, { failOn } = {}) => async (argv) => {
  const name = path.basename(argv[1]);
  calls.push({ name, argv });
  if (failOn === name) return { code: 1, out: "error: board-edit: shot 2 has no layer ghost" };
  if (name === "board-edit.mjs") {
    if (argv.includes("--dry-run") && JSON.stringify(argv).includes("nope")) return { code: 1, out: "error: board-edit: shot 9 does not exist" };
    // a real run rewrites the files
    if (!argv.includes("--dry-run")) for (const f of ["board.json", "shots.json"]) fs.writeFileSync(path.join(argv[2], f), JSON.stringify({ file: f, v: 2 }));
    return { code: 0, out: `ok board-edit: 1 edit${argv.includes("--dry-run") ? " (dry run)" : ""}, re-render 2,3\n` };
  }
  return { code: 0, out: "" };
};
const edit = { shot: 2, layer: "card", index: 1, field: "x", value: 640 };

test("validation: plain, bounded edits; `index` becomes board-edit's `keyframe`", () => {
  const v = validateBoardEdits([edit, { shot: "3", field: "camera.zoom", t: 1.5, value: "1.2" }]);
  assert.equal(v.ok, true);
  assert.deepEqual(v.edits[0], { shot: 2, layer: "card", keyframe: 1, field: "x", value: 640 });
  const bad = (e) => assert.equal(validateBoardEdits([e]).ok, false, JSON.stringify(e));
  bad({ field: "x", value: 1 }); bad({ shot: 1, value: 1 }); bad({ shot: 1, field: "x; rm -rf", value: 1 }); bad({ shot: 1, field: "x", value: { a: 1 } });
  bad({ shot: 1, field: "x", value: "a".repeat(501) }); bad({ shot: 1, field: "x", layer: "../../etc", value: 1 }); bad({ shot: 1, field: "x", t: "soon", value: 1 });
  bad({ shot: 1, field: "x", value: "bell\u0007" });
  assert.equal(validateBoardEdits([]).ok, false);
  assert.equal(validateBoardEdits(Array(101).fill(edit)).ok, false);
});

test("a job: dry run first, then board-edit, shots-to-video and a render of the affected shots (argv arrays)", async () => {
  const P = project(); const calls = []; const events = [];
  const jobs = createBoardJobs({ projectDir: P, runner: stub(calls), emit: (k, m, x) => events.push([k, x?.shots]) });
  const r = await jobs.submit([edit]);
  assert.equal(r.code, 200);
  assert.deepEqual(r.body, { ok: true, rerender: ["2", "3"], errors: [], queued: false });
  await jobs.idle();
  assert.deepEqual(calls.map((c) => c.name), ["board-edit.mjs", "board-edit.mjs", "shots-to-video.mjs", "render.mjs"]);
  assert.ok(calls[0].argv.includes("--dry-run") && !calls[1].argv.includes("--dry-run"));
  assert.ok(calls.every((c) => Array.isArray(c.argv)));
  assert.deepEqual(calls[3].argv.slice(-6), ["--quality", "preview", "--scenes", "2,3", "--reason", "board edit"]);
  assert.equal(JSON.parse(calls[1].argv[calls[1].argv.indexOf("--edits") + 1])[0].keyframe, 1);
  assert.deepEqual(events.map((e) => e[0]), ["start", "progress", "progress", "done"]);
  assert.equal(JSON.parse(fs.readFileSync(path.join(P, "board.json"), "utf8")).v, 2);
});

test("errors: a dry-run failure writes nothing; a failed render puts board, shots and video back", async () => {
  const P = project(); const calls = []; const events = [];
  let jobs = createBoardJobs({ projectDir: P, runner: stub(calls), emit: (k, m) => events.push([k, m]) });
  const bad = await jobs.submit([{ shot: "nope", field: "x", value: 1 }]);
  assert.equal(bad.code, 400);
  assert.match(bad.body.errors[0], /shot 9 does not exist/);
  assert.equal(calls.length, 1);
  jobs = createBoardJobs({ projectDir: P, runner: stub([], { failOn: "render.mjs" }), emit: (k, m) => events.push([k, m]) });
  await jobs.submit([edit]); await jobs.idle();
  for (const f of ["board.json", "shots.json", "video.json"]) assert.equal(JSON.parse(fs.readFileSync(path.join(P, f), "utf8")).v, 1, f);
  assert.equal(events.at(-1)[0], "error");
});

test("refused while a build or a revision runs, or without a storyboard", async () => {
  const running = project({ stage: "build", build: { kind: "first", percent: 40, steps: [{ id: "scenes", status: "active" }] } });
  assert.equal((await createBoardJobs({ projectDir: running, runner: stub([]) }).submit([edit])).code, 409);
  const none = project(); fs.rmSync(path.join(none, "board.json"));
  assert.equal((await createBoardJobs({ projectDir: none, runner: stub([]) }).submit([edit])).code, 409);
  assert.equal((await createBoardJobs({ projectDir: project(), runner: stub([]), otherBusy: () => true }).submit([edit])).code, 409);
});

test("the new first build's steps: labels, weights, the dailies count as the review", () => {
  const ids = ["script", "board", "kit", "scenes", "dailies", "fixes", "preview"];
  const mk = (status) => ({ state: { stage: "build", build: { kind: "first", percent: 0, steps: ids.map((id, i) => ({ id, status: status[i] || "pending" })) } } });
  const bp = buildProgress(mk(["done", "done", "active"]), []);
  assert.deepEqual(bp.steps.map(stepLabel), ["Script", "Storyboard", "Kit", "Scenes", "Dailies", "Fixes", "Preview"]);
  assert.equal(bp.active.id, "kit");
  assert.ok(bp.percent > 0 && bp.percent < 97);
  for (const id of ids) assert.ok(STEP_WEIGHT[id] > 0, id);
  assert.equal(reviewRunning(mk(["done", "done", "done", "done", "active"])), true);
  // Old ids still render with their old labels.
  const old = buildProgress({ state: { stage: "build", build: { kind: "first", steps: [{ id: "shots", status: "done" }, { id: "cut", status: "active" }, { id: "review", status: "pending" }] } } }, []);
  assert.deepEqual(old.steps.map(stepLabel), ["Shot list", "First cut", "Claude's review"]);
});

test("the storyboard Timeline: each shot with its place, words and time", () => {
  const board = { places: [{ id: "app", what: "the workspace" }, { id: "end", part: "Ground" }], shots: [
    { id: 1, start_s: 0, place: "app", text: { a: { value: "Plan." }, b: { value: "Build." } } }, { id: 2, start_s: 2.5, place: "end", text: {} }, { id: 3, start_s: 4, place: "zz" }] };
  assert.deepEqual(boardTimeline(board), [
    { shot: 1, place: "the workspace", t_s: 0, titles: [{ text: "Plan.", t_s: 0 }, { text: "Build.", t_s: 0 }] },
    { shot: 2, place: "Ground", t_s: 2.5, titles: [] }, { shot: 3, place: "zz", t_s: 4, titles: [] }]);
  assert.deepEqual(boardTimeline(null), []);
});

test("the one-author build's steps (script, scenes, check, preview): labels, weights, the look counts as the review", () => {
  const ids = ["script", "scenes", "check", "preview"];
  const mk = (status) => ({ state: { stage: "build", build: { kind: "first", percent: 0, steps: ids.map((id, i) => ({ id, label: id === "script" ? "Storyboard" : undefined, status: status[i] || "pending" })) } } });
  const bp = buildProgress(mk(["done", "active"]), []);
  assert.deepEqual(bp.steps.map(stepLabel), ["Storyboard", "Scenes", "Claude's look", "Preview"]);
  assert.equal(bp.active.id, "scenes");
  assert.equal(Math.round(bp.percent), 8); // script's share of 8+62+16+14
  assert.deepEqual(STEP_WEIGHT_V4, { script: 8, scenes: 62, check: 16, preview: 14 });
  assert.equal(reviewRunning(mk(["done", "done", "active"])), true);
});

test("a project whose build still has a world step keeps its steps and its own weights", () => {
  const ids = ["script", "world", "scenes", "check", "preview"];
  const mk = (status) => ({ state: { stage: "build", build: { kind: "first", percent: 0, steps: ids.map((id, i) => ({ id, status: status[i] || "pending" })) } } });
  const bp = buildProgress(mk(["done", "active"]), []);
  assert.deepEqual(bp.steps.map(stepLabel), ["Script", "World", "Scenes", "Claude's look", "Preview"]);
  assert.equal(bp.active.id, "world");
  assert.equal(Math.round(bp.percent), 8); // script's share of 8+22+45+13+12
  assert.deepEqual(STEP_WEIGHT_V3, { script: 8, world: 22, scenes: 45, check: 13, preview: 12 });
});

test("a re-render by the page's jobs says why and shows that it waits for the render lock", async () => {
  const P = project(); const events = [];
  const runner = async (argv, opts) => {
    if (path.basename(argv[1]) === "render.mjs") { opts.onData("waiting for another render to finish (director)\n"); return { code: 0, out: "" }; }
    return { code: 0, out: "ok board-edit: 1 edit, re-render 2\n" };
  };
  const jobs = createBoardJobs({ projectDir: P, runner, emit: (k, m) => events.push(m) });
  await jobs.submit([edit]); await jobs.idle();
  assert.ok(events.includes("Waiting for a render to finish"));
  const src = fs.readFileSync(new URL("../text-edit.mjs", import.meta.url), "utf8");
  assert.match(src, /"--reason", "text edit"/);
  assert.match(src, /Waiting for a render to finish/);
});
