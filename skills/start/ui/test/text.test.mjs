// Editing the video's text from the page: validation, the atomic write and the restore on failure, the job queue,
// the endpoint's protections, and what the Text tab reads. Nothing here renders: the runner is a stub.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { validateEdits, applyEdits, buildRunning, createTextJobs, KIT } from "../text-edit.mjs";
import { textFields, textFit, textJob, railTabs, openReviewNotes, norm } from "../live.js";

const field = (value, extra = {}) => ({ value, role: "headline", max_chars: 20, hard_max_chars: 28, max_lines: 1, ...extra });
const shotsDoc = () => ({ fps: 30, shots: [
  { id: 1, scene: "custom-1", text: { title: field("Now make it worth using"), sub: field("Line one", { max_lines: 2 }) } },
  { id: 2, scene: "custom-2", text: { title: field("Preamb") } },
  { id: 3, scene: "old", text: "A plain string, as older projects had" },
] });
const project = (state = { stage: "feedback", build: { kind: "first", percent: 100, steps: [{ id: "preview", status: "done" }] } }) => {
  const P = fs.mkdtempSync(path.join(os.tmpdir(), "studio-text-"));
  fs.writeFileSync(path.join(P, "shots.json"), JSON.stringify(shotsDoc(), null, 2) + "\n");
  fs.writeFileSync(path.join(P, "video.json"), JSON.stringify({ fps: 30, scenes: [{ id: 1, from: 0, dur: 60 }, { id: 2, from: 60, dur: 90 }] }));
  if (state) fs.writeFileSync(path.join(P, "state.json"), JSON.stringify(state));
  return P;
};
const read = (P, f) => JSON.parse(fs.readFileSync(path.join(P, f), "utf8"));
const logLines = (P) => fs.readFileSync(path.join(P, "logs/text-edits.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));

test("validation: the shot and field must exist, plain text, within the ceiling, no control characters", () => {
  const shots = shotsDoc();
  const bad = (edit, re) => { const v = validateEdits(shots, [edit]); assert.equal(v.ok, false); assert.match(v.errors[0].error, re); assert.deepEqual(v.edits, []); };
  bad({ shot: 9, field: "title", value: "Hi" }, /no shot 9/);
  bad({ shot: 1, field: "nope", value: "Hi" }, /no text called nope/);
  bad({ shot: 1, field: "__proto__", value: "Hi" }, /no text called/);
  bad({ shot: 3, field: "0", value: "Hi" }, /no text called/); // a string `text` has no fields
  bad({ shot: 1, field: "title", value: 12 }, /plain text/);
  bad({ shot: 1, field: "title", value: { toString: () => "x" } }, /plain text/);
  bad({ shot: 1, field: "title", value: "   " }, /empty/);
  bad({ shot: 1, field: "title", value: "Bell\u0007" }, /can't be shown/);
  bad({ shot: 1, field: "title", value: "Tab\there" }, /can't be shown/);
  bad({ shot: 1, field: "title", value: "Two\nlines" }, /one line/);
  bad({ shot: 1, field: "sub", value: "a\nb\nc" }, /At most 2 lines/);
  bad({ shot: 1, field: "title", value: "x".repeat(29) }, /Too long: 29 characters, at most 28/);
  bad({ field: "title", value: "Hi" }, /needs a shot and a field/);
  assert.equal(validateEdits(shots, []).ok, false);
  assert.equal(validateEdits(shots, "x").ok, false);
  // Fine: at the ceiling, a line break where two lines fit, the shot as a string id, the last edit to a field wins.
  const ok = validateEdits(shots, [{ shot: "1", field: "title", value: "x".repeat(28) }, { shot: 1, field: "sub", value: " Line one \r\nLine two " }, { shot: 1, field: "title", value: "Worth using" }]);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.edits, [{ shot: 1, field: "title", value: "Worth using" }, { shot: 1, field: "sub", value: "Line one\nLine two" }]);
  // One bad edit refuses the lot.
  assert.equal(validateEdits(shots, [{ shot: 1, field: "title", value: "Fine" }, { shot: 2, field: "title", value: "" }]).edits.length, 0);
});

test("applying: `original` is kept once, `edited` is set, and the original put back clears both", () => {
  const shots = shotsDoc();
  assert.deepEqual(applyEdits(shots, [{ shot: 2, field: "title", value: "Preamb 2" }]), [{ shot: 2, field: "title", from: "Preamb", to: "Preamb 2" }]);
  applyEdits(shots, [{ shot: 2, field: "title", value: "Preamb 3" }]);
  assert.deepEqual([shots.shots[1].text.title.value, shots.shots[1].text.title.original, shots.shots[1].text.title.edited], ["Preamb 3", "Preamb", true]);
  applyEdits(shots, [{ shot: 2, field: "title", value: "Preamb" }]);
  assert.deepEqual(Object.keys(shots.shots[1].text.title).sort(), ["hard_max_chars", "max_chars", "max_lines", "role", "value"]);
  assert.deepEqual(applyEdits(shots, [{ shot: 2, field: "title", value: "Preamb" }]), []);
});

test("a job: shots.json written, both commands run as argv arrays, events and the edit log", async () => {
  const P = project();
  const calls = [], events = [];
  const jobs = createTextJobs({ projectDir: P, node: "node", emit: (kind, msg) => events.push([kind, msg]),
    runner: async (argv, o) => { calls.push({ argv, cwd: o.cwd, title: read(P, "shots.json").shots[0].text.title.value }); return { code: 0, out: "ok" }; } });
  const r = jobs.submit([{ shot: 1, field: "title", value: "Make it; rm -rf $HOME `x`" }, { shot: 2, field: "title", value: "Preamb!" }]);
  assert.deepEqual(r, { code: 200, body: { ok: true, queued: false, edits: 2 } });
  await jobs.idle();
  assert.deepEqual(calls.map((c) => c.argv), [
    ["node", path.join(KIT, "remotion", "shots-to-video.mjs"), P],
    ["node", path.join(KIT, "scripts", "render.mjs"), P, "--quality", "preview", "--scenes", "1,2", "--reason", "text edit"],
  ]);
  // The words never reach a command line, and shots.json was already written when the first command ran.
  assert.ok(calls.every((c) => !c.argv.join(" ").includes("rm -rf") && c.cwd === P));
  assert.equal(calls[0].title, "Make it; rm -rf $HOME `x`");
  const t = read(P, "shots.json").shots[0].text.title;
  assert.deepEqual([t.value, t.original, t.edited], ["Make it; rm -rf $HOME `x`", "Now make it worth using", true]);
  assert.equal(read(P, "shots.json").shots[2].text, "A plain string, as older projects had");
  assert.deepEqual(events.map((e) => e[0]), ["start", "progress", "progress", "done"]);
  assert.equal(events[0][1], "Updating the text");
  const log = logLines(P);
  assert.deepEqual(log.map((l) => l.status), ["applied", "applied", "rendered"]);
  assert.deepEqual([log[0].shot, log[0].field, log[0].from, log[0].to], [1, "title", "Now make it worth using", "Make it; rm -rf $HOME `x`"]);
  assert.ok(!fs.readdirSync(P).some((f) => f.endsWith(".tmp")), "no temp files left behind");
});

test("a failed render puts shots.json and video.json back exactly, and says why", async () => {
  const P = project();
  const before = [fs.readFileSync(path.join(P, "shots.json"), "utf8"), fs.readFileSync(path.join(P, "video.json"), "utf8")];
  const events = [];
  const jobs = createTextJobs({ projectDir: P, emit: (kind, msg) => events.push([kind, msg]),
    runner: async (argv) => {
      if (/shots-to-video/.test(argv[1])) { fs.writeFileSync(path.join(P, "video.json"), "{\"changed\":true}"); return { code: 0, out: "" }; }
      return { code: 1, out: "Preparing\nerror: scene custom-2 did not compile\n" };
    } });
  assert.equal(jobs.submit([{ shot: 2, field: "title", value: "Broken" }]).code, 200);
  await jobs.idle();
  assert.deepEqual([fs.readFileSync(path.join(P, "shots.json"), "utf8"), fs.readFileSync(path.join(P, "video.json"), "utf8")], before);
  assert.deepEqual(events.at(-1), ["error", "The text wasn't changed. render.mjs: scene custom-2 did not compile"]);
  assert.deepEqual(logLines(P).map((l) => l.status), ["applied", "reverted"]);
  // The next job starts clean.
  const ok = createTextJobs({ projectDir: P, runner: async () => ({ code: 0, out: "" }) });
  ok.submit([{ shot: 2, field: "title", value: "Works" }]);
  await ok.idle();
  assert.equal(read(P, "shots.json").shots[1].text.title.value, "Works");
});

test("one job at a time: edits sent while it runs wait, then go out together", async () => {
  const P = project();
  let active = 0, most = 0, release;
  const gate = new Promise((r) => (release = r));
  const renders = [];
  const jobs = createTextJobs({ projectDir: P, runner: async (argv) => {
    active++; most = Math.max(most, active);
    if (/render\.mjs$/.test(argv[1])) { renders.push(argv[argv.indexOf("--scenes") + 1]); if (renders.length === 1) await gate; }
    active--;
    return { code: 0, out: "" };
  } });
  assert.equal(jobs.submit([{ shot: 1, field: "title", value: "First" }]).body.queued, false);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(jobs.busy(), true);
  assert.equal(jobs.submit([{ shot: 2, field: "title", value: "Second" }]).body.queued, true);
  assert.equal(jobs.submit([{ shot: 1, field: "sub", value: "Third" }]).body.queued, true);
  // Still only the first job's words on disk.
  assert.equal(read(P, "shots.json").shots[1].text.title.value, "Preamb");
  release();
  await jobs.idle();
  assert.deepEqual(renders, ["1", "2,1"]);
  assert.equal(most, 1);
  assert.deepEqual([read(P, "shots.json").shots[0].text.sub.value, read(P, "shots.json").shots[1].text.title.value], ["Third", "Second"]);
  assert.equal(jobs.busy(), false);
});

test("refused while a build or a revision is running; a bad edit writes nothing", () => {
  assert.equal(buildRunning({ build: { kind: "revision", percent: 40, steps: [{ id: "scenes", status: "active" }] } }), true);
  assert.equal(buildRunning({ build: { kind: "first", percent: 100, steps: [{ id: "preview", status: "done" }] } }), false);
  assert.equal(buildRunning({ build: { kind: "first", percent: 12 } }), true);
  assert.equal(buildRunning({ stage: "feedback" }), false);
  const P = project({ stage: "feedback", build: { kind: "revision", percent: 40, steps: [{ id: "scenes", status: "active" }] } });
  let ran = 0;
  const jobs = createTextJobs({ projectDir: P, runner: async () => { ran++; return { code: 0, out: "" }; } });
  const r = jobs.submit([{ shot: 1, field: "title", value: "Later" }]);
  assert.equal(r.code, 409);
  assert.match(r.body.error, /being built/);
  const Q = project();
  const before = fs.readFileSync(path.join(Q, "shots.json"), "utf8");
  const bad = createTextJobs({ projectDir: Q, runner: async () => { ran++; return { code: 0, out: "" }; } }).submit([{ shot: 1, field: "title", value: "x".repeat(40) }]);
  assert.equal(bad.code, 400);
  assert.equal(fs.readFileSync(path.join(Q, "shots.json"), "utf8"), before);
  assert.equal(ran, 0);
  assert.ok(!fs.existsSync(path.join(Q, "logs")));
});

test("POST /api/text: same Host and Origin rules as the other POSTs, and the stub runner does the work", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "studio-text-http-"));
  process.env.VIDEO_STUDIO_HOME = path.join(root, "home");
  const P = path.join(root, "Projects", "demo");
  fs.mkdirSync(P, { recursive: true });
  fs.writeFileSync(path.join(P, "shots.json"), JSON.stringify(shotsDoc()));
  fs.writeFileSync(path.join(P, "state.json"), JSON.stringify({ stage: "feedback" }));
  const ran = [];
  const { serve } = await import("../serve.mjs");
  const log = console.log; console.log = () => {};
  const srv = await serve({ root, project: "Projects/demo", port: 4700 + Math.floor(Math.random() * 200), noOpen: true, exitOnStop: false, textRunner: async (argv) => { ran.push(path.basename(argv[1])); return { code: 0, out: "" }; } });
  console.log = log;
  const post = (body, headers = {}) => new Promise((res, rej) => {
    const r = http.request({ host: "127.0.0.1", port: srv.port, path: "/api/text", method: "POST", headers: { Host: `127.0.0.1:${srv.port}`, "Content-Type": "application/json", ...headers } }, (x) => {
      let d = ""; x.on("data", (c) => (d += c)); x.on("end", () => res({ code: x.statusCode, body: d }));
    });
    r.on("error", rej); r.end(typeof body === "string" ? body : JSON.stringify(body));
  });
  try {
    const edit = { edits: [{ shot: 2, field: "title", value: "Preamb, now" }] };
    assert.equal((await post(edit, { Origin: "https://evil.example" })).code, 403);
    assert.equal((await post(edit, { Host: "evil.example" })).code, 403);
    assert.equal(read(P, "shots.json").shots[1].text.title.value, "Preamb");
    assert.equal((await post("{not json")).code, 400);
    const bad = await post({ edits: [{ shot: 2, field: "title", value: "x".repeat(99) }] });
    assert.equal(bad.code, 400);
    assert.match(JSON.parse(bad.body).errors[0].error, /Too long/);
    const ok = await post(edit, { Origin: `http://127.0.0.1:${srv.port}` });
    assert.deepEqual([ok.code, JSON.parse(ok.body)], [200, { ok: true, queued: false, edits: 1 }]);
    await srv.textJobs.idle();
    assert.deepEqual(ran, ["shots-to-video.mjs", "render.mjs"]);
    assert.equal(read(P, "shots.json").shots[1].text.title.value, "Preamb, now");
    const kinds = fs.readFileSync(path.join(P, "events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l)).filter((e) => e.step === "text").map((e) => e.kind);
    assert.deepEqual(kinds, ["start", "progress", "progress", "done"]);
    // One { shot, field, value } without the edits wrapper is accepted too.
    assert.equal((await post({ shot: 2, field: "title", value: "Preamb" })).code, 200);
    await srv.textJobs.idle();
    assert.equal(read(P, "shots.json").shots[1].text.title.edited, undefined);
  } finally { await srv.close(); }
});

test("the Text tab reads fields with their times and limits; older shots give nothing", () => {
  const snap = { shots: shotsDoc(), video: { fps: 30, scenes: [{ id: 1, from: 0, dur: 60 }, { id: 2, from: 60, dur: 90 }] } };
  snap.shots.shots[1].text.title = { ...snap.shots.shots[1].text.title, value: "Preamb!", original: "Preamb", edited: true };
  const fields = textFields(snap);
  assert.deepEqual(fields.map((f) => [f.shot, f.n, f.field, f.t, f.value]), [[1, 1, "title", 0, "Now make it worth using"], [1, 1, "sub", 0, "Line one"], [2, 2, "title", 2, "Preamb!"]]);
  assert.deepEqual([fields[2].max, fields[2].hard, fields[2].lines, fields[2].original, fields[2].edited, fields[2].end], [20, 28, 1, "Preamb", true, 5]);
  assert.deepEqual(textFields({ shots: { shots: [{ id: 1, text: "Old words" }, { id: 2 }] } }), []);
  assert.deepEqual(textFields({}), []);
  const f = fields[0];
  assert.equal(textFit("x".repeat(20), f), "ok");
  assert.equal(textFit("x".repeat(21), f), "shrink");
  assert.equal(textFit("x".repeat(28), f), "shrink");
  assert.equal(textFit("x".repeat(29), f), "over");
  // With the scene's box and size, the real width in the brand font warns before the character count does.
  const boxed = textFields({ shots: { shots: [{ id: 1, text: { title: { ...field("Hi"), box_px: [600, 200], size_px: 96 } } }] } })[0];
  assert.deepEqual([boxed.box, boxed.size], [[600, 200], 96]);
  const measure = (line, size) => line.length * size * (/W/.test(line) ? 0.9 : 0.5);
  assert.equal(textFit("iiiiiiiiii", boxed, measure), "ok"); // 10 narrow letters: 480 px
  assert.equal(textFit("WWWWWWWWWW", boxed, measure), "shrink"); // 10 wide letters: 864 px, in 600
  assert.equal(textFit("WWWWWWWWWW", boxed), "ok"); // nothing to measure with: characters only
  assert.equal(textFit("WWWWWWWWWW", f, measure), "ok"); // no box exported: characters only
});

test("the text job as the page sees it: running with the render's percent, done, failed", () => {
  const ev = (step, kind, msg = "", extra = {}) => norm({ step, kind, msg, ts: new Date().toISOString(), ...extra });
  assert.equal(textJob([]).running, false);
  const run = textJob([ev("render", "progress", "Old", { pct: 90 }), ev("text", "start", "Updating the text"), ev("text", "progress", "Rendering shot 2 again"), ev("render", "progress", "Scene 2", { pct: 40 })]);
  assert.deepEqual([run.running, run.msg, run.pct, run.error], [true, "Rendering shot 2 again", 40, null]);
  assert.deepEqual([textJob([ev("text", "start"), ev("text", "done", "Text updated")]).running, textJob([ev("text", "start"), ev("text", "done")]).error], [false, null]);
  const failed = textJob([ev("text", "start"), ev("text", "error", "The text wasn't changed. render.mjs: scene custom-2 did not compile")]);
  assert.deepEqual([failed.running, failed.error], [false, "The text wasn't changed. render.mjs: scene custom-2 did not compile"]);
});

test("rail tabs: Text only with editable text, Claude review only with notes left open, fixed notes nowhere", () => {
  const fields = [{ shot: 1, field: "title" }];
  const fixed = [{ id: "r1", status: "fixed" }, { id: "r2", status: "fixed" }];
  const mixed = [...fixed, { id: "r3", status: "open" }];
  assert.deepEqual(railTabs({ fields, notes: fixed }), ["comments", "text"]);
  assert.deepEqual(railTabs({ fields, notes: [] }), ["comments", "text"]);
  assert.deepEqual(railTabs({ fields, notes: mixed }), ["comments", "text", "claude"]);
  assert.deepEqual(railTabs({ fields: [], notes: mixed }), ["comments", "claude"]);
  assert.deepEqual(railTabs({ fields: [], notes: fixed }), ["comments"]); // one tab: no switch
  assert.deepEqual(railTabs({ fields, notes: [], canEdit: false }), ["comments"]);
  assert.deepEqual(openReviewNotes(mixed).map((n) => n.id), ["r3"]);
  const src = fs.readFileSync(new URL("../feedback.js", import.meta.url), "utf8");
  assert.match(src, /\["comments", "Comments"\], \["text", "Text"\], \["claude", "Claude review"\]/);
  assert.match(src, /openReviewNotes\(r\?\.notes/);
  assert.doesNotMatch(src, /"Fixed"/);
  for (const words of ["will shrink", "Ask Claude to refit this shot", "Apply changes", "Updating the text"]) assert.ok(src.includes(words), words);
});
