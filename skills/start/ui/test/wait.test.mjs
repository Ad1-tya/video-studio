// node --test skills/start/ui/test/
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const STUDIO = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "studio.mjs");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "studio-wait-"));
const runWait = (root, page, extra = []) => new Promise((res) => {
  const p = spawn(process.execPath, [STUDIO, "wait", page, "--project", "Projects/demo", "--root", root, ...extra]);
  let out = "";
  p.stdout.on("data", (d) => (out += d));
  p.on("exit", (code) => res({ code, out }));
});
const answer = (root, page, body) => {
  const d = path.join(root, "Projects/demo/answers");
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, `${page}.json`), JSON.stringify(body));
};

test("an answer ends the wait with a summary", async () => {
  const root = tmp();
  const w = runWait(root, "script", ["--timeout", "0.2"]);
  setTimeout(() => answer(root, "script", { decision: "approve", edits: [{ beat: 2, field: "onScreen", from: "a", to: "b" }] }), 600);
  const { code, out } = await w;
  assert.equal(code, 0);
  assert.match(out, /APPROVED/);
  assert.match(out, /Scene 2 on-screen words: "a" -> "b"/);
  const events = fs.readFileSync(path.join(root, "Projects/demo/events.jsonl"), "utf8");
  assert.match(events, /"kind":"wait"/);
});

test("no answer: exit 2", async () => {
  const root = tmp();
  const { code } = await runWait(root, "brand", ["--timeout", "0.02"]);
  assert.equal(code, 2);
});

test("an answer sent between a timeout and the rerun is picked up at once", async () => {
  const root = tmp();
  assert.equal((await runWait(root, "feedback", ["--timeout", "0.02"])).code, 2);
  answer(root, "feedback", { action: "final", comments: [] });
  const t0 = Date.now();
  const { code, out } = await runWait(root, "feedback", ["--timeout", "0.1"]);
  assert.equal(code, 0);
  assert.ok(Date.now() - t0 < 3000);
  assert.match(out, /Make the final video/);
});

test("an answer sent before the first wait counts; once handed over it doesn't count again", async () => {
  const root = tmp();
  answer(root, "brief", { brief: { what: "A launch film" } });
  assert.equal((await runWait(root, "brief", ["--timeout", "0.1"])).code, 0);
  assert.equal((await runWait(root, "brief", ["--timeout", "0.02"])).code, 2);
});

test("use chat instead", async () => {
  const root = tmp();
  answer(root, "brand", { mode: "chat" });
  const { code, out } = await runWait(root, "brand", ["--timeout", "0.1"]);
  assert.equal(code, 0);
  assert.match(out, /chose chat/);
});
