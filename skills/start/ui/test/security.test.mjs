// The studio page server refuses other hosts (DNS rebinding), other origins, and paths outside what it serves.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const STUDIO = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "studio.mjs");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "studio-sec-"));
const P = path.join(root, "Projects", "demo");
let proc, port;

const req = (p, { method = "GET", headers = {}, body } = {}) => new Promise((res, rej) => {
  const r = http.request({ host: "127.0.0.1", port, path: p, method, headers: { Host: `127.0.0.1:${port}`, ...headers } }, (x) => {
    let d = ""; x.on("data", (c) => (d += c)); x.on("end", () => res({ code: x.statusCode, body: d }));
  });
  r.on("error", rej);
  if (body) r.write(body);
  r.end();
});

before(async () => {
  fs.mkdirSync(path.join(P, "out"), { recursive: true });
  fs.writeFileSync(path.join(root, "secret.txt"), "top secret");
  fs.writeFileSync(path.join(P, "out", "ok.txt"), "fine");
  fs.writeFileSync(path.join(P, ".env"), "KEY=1");
  fs.symlinkSync(path.join(root, "secret.txt"), path.join(P, "out", "link.txt"));
  proc = spawn(process.execPath, [STUDIO, "serve", "--root", root, "--project", "Projects/demo", "--no-open", "--port", "4890"]);
  port = await new Promise((res) => proc.stdout.on("data", (d) => { const m = String(d).match(/:(\d+)\//); if (m) res(Number(m[1])); }));
});
after(() => proc.kill());

test("own host works", async () => {
  assert.equal((await req("/api/ping")).code, 200);
  assert.equal((await req("/file?p=Projects/demo/out/ok.txt")).body, "fine");
  assert.equal((await req("/api/ping", { headers: { Host: `localhost:${port}` } })).code, 200);
});

test("wrong Host: 403 (DNS rebinding)", async () => {
  assert.equal((await req("/file?p=Projects/demo/out/ok.txt", { headers: { Host: `evil.example:${port}` } })).code, 403);
  assert.equal((await req("/", { headers: { Host: "evil.example" } })).code, 403);
});

test("wrong Origin on a POST or the stream: 403", async () => {
  const r = await req("/api/answer/script", { method: "POST", headers: { Origin: "http://evil.example", "Content-Type": "application/json" }, body: "{}" });
  assert.equal(r.code, 403);
  assert.ok(!fs.existsSync(path.join(P, "answers", "script.json")));
  assert.equal((await req("/api/stream", { headers: { Origin: "http://evil.example" } })).code, 403);
  // No Origin (the Notification hook's curl) is fine.
  assert.equal((await req("/api/notify", { method: "POST", body: "{}" })).code, 200);
});

test("traversal, files outside the project, dotfiles and symlink escapes: refused", async () => {
  for (const p of ["../../etc/passwd", "secret.txt", "Projects/demo/../../secret.txt", "/etc/passwd", "Projects/demo/.env", "Projects/demo/.studio.json", "Projects/demo/out/link.txt"]) {
    const r = await req(`/file?p=${encodeURIComponent(p)}`);
    assert.ok([403, 404].includes(r.code), `${p} -> ${r.code}`);
  }
  for (const p of ["../../secret.txt", "../secret.txt", ".env"]) assert.equal((await req(`/asset?p=${encodeURIComponent(p)}`)).code, 404);
});

test("unsatisfiable range: 416", async () => {
  assert.equal((await req("/file?p=Projects/demo/out/ok.txt", { headers: { Range: "bytes=999-" } })).code, 416);
});

test("notifications: banner only for real prompts in chat", async () => {
  const events = () => (fs.existsSync(path.join(P, "events.jsonl")) ? fs.readFileSync(path.join(P, "events.jsonl"), "utf8") : "").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.kind === "notification");
  const before = events().length;
  const post = (b) => req("/api/notify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
  await post({ message: "Claude is waiting for your input", notification_type: "idle_prompt" });
  await post({ message: "Something happened" });
  assert.equal(events().length, before, "idle and untyped payloads raise nothing");
  await post({ message: "Claude needs your permission to use Bash", notification_type: "permission_prompt" });
  const last = events().pop();
  assert.equal(last.msg, "Claude needs your permission to use Bash");
  assert.equal(events().length, before + 1);
  // Anything that is not a permission prompt is ignored: questions, dialogs, a script's own "banner: true".
  for (const b of [{ message: "Pick one", notification_type: "elicitation_dialog" }, { message: "x", banner: true }, { message: "x", notification_type: "question" }]) await post(b);
  assert.equal(events().length, before + 1);
});

test("wantsBanner", async () => {
  const { wantsBanner } = await import("../serve.mjs");
  assert.equal(wantsBanner({ notification_type: "permission_prompt" }), true);
  assert.equal(wantsBanner({ notification_type: "idle_prompt" }), false);
  assert.equal(wantsBanner({}), false);
  assert.equal(wantsBanner({ message: "x", banner: true }), false);
  assert.equal(wantsBanner({ notification_type: "elicitation_dialog" }), false);
});

test("POST /api/music-request: same Host/Origin rules, plain text up to 200 characters, written to answers/music-request.json", async () => {
  const post = (b, headers = {}) => req("/api/music-request", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: typeof b === "string" ? b : JSON.stringify(b) });
  const file = path.join(P, "answers", "music-request.json");
  assert.equal((await post({ query: "x" }, { Origin: "http://evil.example" })).code, 403);
  assert.equal((await post({ query: "x" }, { Host: `evil.example:${port}` })).code, 403);
  assert.ok(!fs.existsSync(file));
  for (const bad of [{}, { query: "   " }, { query: 5 }, { query: "a".repeat(201) }, { query: "line\u0000break" }, "not json"]) assert.equal((await post(bad)).code, 400, JSON.stringify(bad));
  assert.ok(!fs.existsSync(file));
  const ok = await post({ query: "  slow   lo-fi piano " });
  assert.equal(ok.code, 200);
  const r = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(r.query, "slow lo-fi piano");
  assert.equal(JSON.parse(ok.body).id, r.id);
  assert.match(r.ts, /^\d{4}-/);
  // The page's data carries the request, and tracks a search added come on top of Claude's four.
  fs.mkdirSync(path.join(P, "music"), { recursive: true });
  fs.writeFileSync(path.join(P, "music", "track.json"), JSON.stringify({ id: "t", title: "T", alternatives: ["a", "b", "c", "d", "e"].map((id) => ({ id, title: id })).concat([{ id: "f", title: "f", query: "slow lo-fi piano" }, { id: "g", title: "g" }]) }));
  fs.writeFileSync(path.join(P, "state.json"), JSON.stringify({ music_search: { id: r.id, query: r.query, status: "done", added: ["g"] } }));
  await new Promise((res) => setTimeout(res, 300));
  const snap = JSON.parse((await req("/api/project")).body || "{}");
  assert.equal(snap.musicRequest?.id, r.id);
  assert.deepEqual(snap.alternatives.map((x) => x.id), ["a", "b", "c", "d", "f", "g"]);
});

test("POST /api/question: Host/Origin rules, plain text, one of the options, only while open", async () => {
  const { askQuestion } = await import("../serve.mjs");
  askQuestion({ root, project: "Projects/demo", text: "Pick one", options: ["x", "y"], id: "qa" });
  const post = (b, headers = {}) => req("/api/question", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(b) });
  assert.equal((await post({ id: "qa", answer: "x" }, { Origin: "http://evil.example" })).code, 403);
  assert.equal((await post({ id: "nope", answer: "x" })).code, 404);
  assert.equal((await post({ id: "qa", answer: "" })).code, 400);
  assert.equal((await post({ id: "qa", answer: "z", option: "z" })).code, 400);
  assert.equal((await post({ id: "qa", answer: "a".repeat(2001) })).code, 400);
  assert.equal((await post({ id: "qa", answer: "x", option: "x" })).code, 200);
  assert.equal((await post({ id: "qa", answer: "again" })).code, 409);
  const q = JSON.parse(fs.readFileSync(path.join(P, "answers", "questions.json"), "utf8")).find((x) => x.id === "qa");
  assert.equal(q.status, "answered"); assert.equal(q.answer, "x"); assert.equal(q.option, "x");
  const snap = JSON.parse((await req("/api/project")).body);
  assert.ok(snap.questions.some((x) => x.id === "qa" && x.status === "answered"));
});

test("POST /api/board-edit: same Host/Origin rules; no storyboard yet is refused", async () => {
  const post = (b, headers = {}) => req("/api/board-edit", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(b) });
  assert.equal((await post({ edits: [] }, { Origin: "http://evil.example" })).code, 403);
  assert.equal((await post({ edits: [{ shot: 1, field: "x", value: 1 }] }, { Host: `evil.example:${port}` })).code, 403);
  const r = await post({ edits: [{ shot: 1, field: "x", value: 1 }] });
  assert.equal(r.code, 409);
  assert.equal(JSON.parse(r.body).ok, false);
});
