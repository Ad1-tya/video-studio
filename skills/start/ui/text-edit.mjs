/**
 * Edit the video's on-screen text from the page, without Claude: validate, write shots.json, regenerate video.json and
 * re-render only the scenes whose words changed. Same input, same output.
 *
 *   POST /api/text  { edits: [{ shot, field, value }] }   (or one { shot, field, value })
 *     200 { ok: true, queued: false|true, edits: n }       the job started, or joined the queue behind a running one
 *     400 { ok: false, errors: [{ shot, field, error }] }  nothing was written
 *     409 { ok: false, error }                             a build or revision is running
 *
 * shots.json: each shot has `text: { <field>: { value, role, max_chars, hard_max_chars, max_lines, original?, edited? } }`.
 * The first change to a field keeps its `original` and sets `edited: true`; putting the original back clears both.
 * Every applied edit is one line in P/logs/text-edits.jsonl, so the director sees what changed.
 *
 * The two commands run as child processes from argv arrays (never a shell string):
 *   node <kit>/remotion/shots-to-video.mjs P
 *   node <kit>/scripts/render.mjs P --quality preview --scenes <ids>      -> a new P/out/preview-vN.mp4
 * `runner(argv, { cwd })` is injectable (tests pass a stub); it resolves { code, out }.
 * One job at a time. Edits sent while a job runs wait in a queue and go out together as the next job.
 * If a command fails, shots.json and video.json are put back as they were and an error event says why.
 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const KIT = path.resolve(HERE, "..", "..", "video-kit");

const writeAtomic = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
};
const readText = (f) => { try { return fs.readFileSync(f, "utf8"); } catch { return null; } };

/** The default runner: one child process, argv as given, output kept for the error line. */
export function spawnRunner(argv, { cwd, onData } = {}) {
  return new Promise((resolve) => {
    let out = "";
    let child;
    try { child = spawn(argv[0], argv.slice(1), { cwd, stdio: ["ignore", "pipe", "pipe"], shell: false }); }
    catch (e) { return resolve({ code: 1, out: String(e.message || e) }); }
    const keep = (d) => { out = (out + d).slice(-8000); onData?.(String(d)); };
    child.stdout.on("data", keep);
    child.stderr.on("data", keep);
    child.on("error", (e) => resolve({ code: 1, out: String(e.message || e) }));
    child.on("close", (code) => resolve({ code: code ?? 1, out }));
  });
}

const shotList = (shots) => (Array.isArray(shots) ? shots : Array.isArray(shots?.shots) ? shots.shots : []);
const isField = (f) => f && typeof f === "object" && !Array.isArray(f) && typeof f.value === "string";
export const length = (s) => [...String(s)].length;
/** The ceiling for a field: hard_max_chars, else max_chars, else 200. */
export const hardMax = (f) => (Number(f.hard_max_chars) > 0 ? Number(f.hard_max_chars) : Number(f.max_chars) > 0 ? Number(f.max_chars) : 200);

/**
 * Check edits against shots.json. Returns { ok, errors: [{ shot, field, error }], edits: [{ shot, field, value }] }.
 * A value is plain text: a string, not empty, no control characters (a line break only where the field has more than
 * one line), at most hard_max_chars characters. Later edits to the same field win.
 */
export function validateEdits(shots, edits) {
  const errors = [];
  const out = new Map();
  if (!Array.isArray(edits) || !edits.length) return { ok: false, errors: [{ error: "No edits were sent." }], edits: [] };
  if (edits.length > 200) return { ok: false, errors: [{ error: "Too many edits at once." }], edits: [] };
  const list = shotList(shots);
  for (const e of edits) {
    const shot = e?.shot, field = e?.field;
    const bad = (error) => errors.push({ shot, field, error });
    if ((typeof shot !== "string" && typeof shot !== "number") || typeof field !== "string") { bad("An edit needs a shot and a field."); continue; }
    const s = list.find((x) => String(x?.id) === String(shot));
    if (!s) { bad(`There is no shot ${shot}.`); continue; }
    const f = s.text && typeof s.text === "object" && Object.prototype.hasOwnProperty.call(s.text, field) ? s.text[field] : null;
    if (!isField(f)) { bad(`Shot ${shot} has no text called ${field}.`); continue; }
    if (typeof e.value !== "string") { bad("The text must be plain text."); continue; }
    const value = e.value.replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").trim();
    if (!value) { bad("The text can't be empty."); continue; }
    const lines = Number(f.max_lines) > 0 ? Number(f.max_lines) : 1;
    // eslint-disable-next-line no-control-regex
    if (/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028\u2029]/.test(value)) { bad("The text has characters that can't be shown."); continue; }
    if (value.includes("\n") && value.split("\n").length > lines) { bad(lines > 1 ? `At most ${lines} lines fit here.` : "This text is one line."); continue; }
    if (length(value) > hardMax(f)) { bad(`Too long: ${length(value)} characters, at most ${hardMax(f)} fit.`); continue; }
    out.set(`${s.id}\u0000${field}`, { shot: s.id, field, value });
  }
  return { ok: !errors.length, errors, edits: errors.length ? [] : [...out.values()] };
}

/** Put edits into a parsed shots.json (in place). Returns the changes made: [{ shot, field, from, to }]. */
export function applyEdits(shots, edits) {
  const changes = [];
  for (const e of edits) {
    const s = shotList(shots).find((x) => String(x?.id) === String(e.shot));
    const f = s?.text?.[e.field];
    if (!isField(f) || f.value === e.value) continue;
    const from = f.value;
    if (f.original === undefined) f.original = from;
    f.value = e.value;
    if (f.value === f.original) { delete f.original; delete f.edited; } else f.edited = true;
    changes.push({ shot: s.id, field: e.field, from, to: e.value });
  }
  return changes;
}

/** A build or a revision is running: state.json has build.kind and its percent is under 100. */
export function buildRunning(state) {
  const b = state?.build;
  if (!b || !b.kind) return false;
  if (Array.isArray(b.steps) && b.steps.length) return b.steps.some((s) => s.status !== "done");
  return !(Number(b.percent) >= 100);
}

/**
 * The job queue for one project.
 *   const jobs = createTextJobs({ projectDir, kit, runner, emit, node })
 *   jobs.submit(edits) -> { code, body }        what the endpoint answers
 *   jobs.idle()        -> a promise that resolves when nothing is running or queued (tests)
 * emit(kind, msg, extra) writes an event on step "text" (start, progress, done, error).
 */
export function createTextJobs({ projectDir, kit = KIT, runner = spawnRunner, emit = () => {}, node = process.execPath }) {
  const shotsFile = path.join(projectDir, "shots.json");
  const videoFile = path.join(projectDir, "video.json");
  const logFile = path.join(projectDir, "logs", "text-edits.jsonl");
  let queue = [];
  let running = null;
  const log = (line) => { fs.mkdirSync(path.dirname(logFile), { recursive: true }); fs.appendFileSync(logFile, JSON.stringify({ at: new Date().toISOString(), ...line }) + "\n"); };
  const readShots = () => { const raw = readText(shotsFile); if (raw == null) return null; try { return JSON.parse(raw); } catch { return null; } };
  const readState = () => { try { return JSON.parse(fs.readFileSync(path.join(projectDir, "state.json"), "utf8")); } catch { return null; } };

  async function runJob(edits) {
    const beforeShots = readText(shotsFile);
    const beforeVideo = readText(videoFile);
    const t0 = Date.now();
    let changes = [];
    const restore = () => {
      if (beforeShots != null) writeAtomic(shotsFile, beforeShots);
      if (beforeVideo != null) writeAtomic(videoFile, beforeVideo);
    };
    try {
      const shots = JSON.parse(beforeShots);
      // The queue was checked when each edit came in; check again against the file as it is now.
      const v = validateEdits(shots, edits);
      if (!v.ok) throw new Error(v.errors[0]?.error || "The edit no longer fits the shot list.");
      changes = applyEdits(shots, v.edits);
      if (!changes.length) return;
      const ids = [...new Set(changes.map((c) => String(c.shot)))];
      emit("start", "Updating the text", { shots: ids });
      writeAtomic(shotsFile, JSON.stringify(shots, null, 2) + "\n");
      for (const c of changes) log({ ...c, status: "applied" });
      const steps = [
        ["Placing the new words", [node, path.join(kit, "remotion", "shots-to-video.mjs"), projectDir]],
        [`Rendering ${ids.length === 1 ? `shot ${ids[0]}` : `${ids.length} shots`} again`, [node, path.join(kit, "scripts", "render.mjs"), projectDir, "--quality", "preview", "--scenes", ids.join(","), "--reason", "text edit"]],
      ];
      for (const [msg, argv] of steps) {
        emit("progress", msg);
        // render.mjs waits for the render lock by itself: say so while it does, and never time out.
        const r = await runner(argv, { cwd: projectDir, onData: (d) => { if (/waiting for another render/i.test(d)) emit("progress", "Waiting for a render to finish"); } });
        if (!r || r.code !== 0) {
          const lines = String(r?.out || "").trim().split("\n").map((l) => l.trim()).filter(Boolean);
          const why = lines.reverse().find((l) => /^error\b/i.test(l)) || lines[0] || `exit ${r?.code ?? "?"}`;
          throw new Error(`${path.basename(argv[1])}: ${why.replace(/^error:\s*/i, "")}`.slice(0, 300));
        }
      }
      emit("done", "Text updated", { shots: ids, secs: Number(((Date.now() - t0) / 1000).toFixed(1)) });
      log({ status: "rendered", shots: ids, secs: Number(((Date.now() - t0) / 1000).toFixed(1)) });
    } catch (e) {
      const why = String(e.message || e);
      try { restore(); } catch {}
      for (const c of changes) log({ ...c, status: "reverted", error: why });
      emit("error", `The text wasn't changed. ${why}`, { failed: true });
    }
  }

  async function pump() {
    if (running) return running;
    running = (async () => {
      while (queue.length) {
        const batch = queue;
        queue = [];
        await runJob(batch);
      }
    })().finally(() => { running = null; });
    return running;
  }

  return {
    submit(edits) {
      if (buildRunning(readState())) return { code: 409, body: { ok: false, error: "The video is being built. Text can be changed when the build is done." } };
      const shots = readShots();
      if (!shots) return { code: 409, body: { ok: false, error: "There is no shot list yet." } };
      const v = validateEdits(shots, edits);
      if (!v.ok) return { code: 400, body: { ok: false, errors: v.errors } };
      const queued = !!running;
      queue.push(...v.edits);
      pump();
      return { code: 200, body: { ok: true, queued, edits: v.edits.length } };
    },
    busy: () => !!running,
    idle: async () => { while (running) await running; },
  };
}
