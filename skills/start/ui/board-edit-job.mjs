/**
 * Keyframe and layer edits from the page, without Claude (the storyboard's board.json), like the Text editor.
 *
 *   POST /api/board-edit  { edits: [{ shot, layer?, t | index, field, value }] }
 *     200 { ok: true, rerender: [shot ids], errors: [], queued }   validated by board-edit.mjs --dry-run, then queued
 *     400 { ok: false, rerender: [], errors: [..] }                nothing was written
 *     409 { ok: false, error }                                     a build or revision (or another edit job) is running
 *
 * A job runs, from argv arrays only (never a shell string):
 *   node <kit>/scripts/board-edit.mjs P --edits '<json>'          writes board.json and shots.json, logs the edits
 *   node <kit>/remotion/shots-to-video.mjs P
 *   node <kit>/scripts/render.mjs P --quality preview --scenes <ids>
 * One job at a time; edits sent while it runs wait and go out together. If a command fails, board.json, shots.json
 * and video.json are put back as they were and an error event on step "text" says why (the Text editor's channel).
 */
import fs from "node:fs";
import path from "node:path";
import { KIT, spawnRunner, buildRunning } from "./text-edit.mjs";

const writeAtomic = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); const tmp = `${file}.${process.pid}.${Date.now()}.tmp`; fs.writeFileSync(tmp, text); fs.renameSync(tmp, file); };
const readText = (f) => { try { return fs.readFileSync(f, "utf8"); } catch { return null; } };
const NAME = /^[\w.\-]{1,40}$/;
const LAYER = /^[\w.\- ]{1,60}$/;

/** Plain, bounded edits only. Returns { ok, errors, edits } with `index` renamed to board-edit's `keyframe`. */
export function validateBoardEdits(edits) {
  const errors = [];
  if (!Array.isArray(edits) || !edits.length) return { ok: false, errors: ["No edits were sent."], edits: [] };
  if (edits.length > 100) return { ok: false, errors: ["Too many edits at once."], edits: [] };
  const out = [];
  edits.forEach((e, i) => {
    const bad = (m) => errors.push(`Edit ${i + 1}: ${m}`);
    if (!e || typeof e !== "object" || Array.isArray(e)) return bad("not an edit.");
    if (!(typeof e.shot === "string" || typeof e.shot === "number") || !NAME.test(String(e.shot))) return bad("needs a shot.");
    if (typeof e.field !== "string" || !NAME.test(e.field)) return bad("needs a field.");
    if (e.layer != null && (typeof e.layer !== "string" || !LAYER.test(e.layer))) return bad("the layer name isn't valid.");
    for (const k of ["t", "index", "keyframe"]) if (e[k] != null && !(typeof e[k] === "number" && Number.isFinite(e[k]))) return bad(`${k} must be a number.`);
    const v = e.value;
    // eslint-disable-next-line no-control-regex
    if (!(typeof v === "number" ? Number.isFinite(v) : typeof v === "boolean" || (typeof v === "string" && v.length <= 500 && !/[\u0000-\u0008\u000b-\u001f\u007f]/.test(v)))) return bad("the value must be a number, true/false or plain text.");
    const { index, ...rest } = e;
    out.push({ shot: e.shot, ...(e.layer != null ? { layer: e.layer } : {}), ...(e.t != null ? { t: e.t } : {}), ...(index != null ? { keyframe: index } : rest.keyframe != null ? { keyframe: rest.keyframe } : {}), field: e.field, value: v });
  });
  return { ok: !errors.length, errors, edits: errors.length ? [] : out };
}

export function createBoardJobs({ projectDir, kit = KIT, runner = spawnRunner, emit = () => {}, node = process.execPath, otherBusy = () => false }) {
  const files = ["board.json", "shots.json", "video.json"].map((f) => path.join(projectDir, f));
  let queue = [], running = null;
  const readState = () => { try { return JSON.parse(fs.readFileSync(path.join(projectDir, "state.json"), "utf8")); } catch { return null; } };
  const editScript = path.join(kit, "scripts", "board-edit.mjs");
  const why = (r) => { const lines = String(r?.out || "").trim().split("\n").map((l) => l.trim()).filter(Boolean); return (lines.reverse().find((l) => /^error\b/i.test(l)) || lines[0] || `exit ${r?.code ?? "?"}`).replace(/^error:\s*(board-edit:\s*)?/i, "").slice(0, 300); };

  async function runJob(edits) {
    const before = files.map(readText);
    const restore = () => files.forEach((f, i) => { if (before[i] != null) writeAtomic(f, before[i]); });
    try {
      emit("start", "Updating the motion");
      const a = await runner([node, editScript, projectDir, "--edits", JSON.stringify(edits)], { cwd: projectDir });
      if (!a || a.code !== 0) throw new Error(why(a));
      const ids = (String(a.out).match(/re-render ([\w.,\-]+)/)?.[1] || "").split(",").filter((x) => x && x !== "none");
      if (!ids.length) { emit("done", "Nothing to render again", { shots: [] }); return; }
      for (const [msg, argv] of [
        ["Placing the changes", [node, path.join(kit, "remotion", "shots-to-video.mjs"), projectDir]],
        [`Rendering ${ids.length === 1 ? `shot ${ids[0]}` : `${ids.length} shots`} again`, [node, path.join(kit, "scripts", "render.mjs"), projectDir, "--quality", "preview", "--scenes", ids.join(","), "--reason", "board edit"]],
      ]) {
        emit("progress", msg);
        const r = await runner(argv, { cwd: projectDir, onData: (d) => { if (/waiting for another render/i.test(d)) emit("progress", "Waiting for a render to finish"); } });
        if (!r || r.code !== 0) throw new Error(`${path.basename(argv[1])}: ${why(r)}`);
      }
      emit("done", "Motion updated", { shots: ids });
    } catch (e) {
      try { restore(); } catch {}
      emit("error", `The change wasn't made. ${String(e.message || e)}`, { failed: true });
    }
  }
  async function pump() {
    if (running) return running;
    running = (async () => { while (queue.length) { const batch = queue; queue = []; await runJob(batch); } })().finally(() => { running = null; });
    return running;
  }

  return {
    async submit(rawEdits) {
      if (buildRunning(readState()) || otherBusy()) return { code: 409, body: { ok: false, error: "The video is being built or changed. Try again when that is done." } };
      if (!fs.existsSync(path.join(projectDir, "board.json"))) return { code: 409, body: { ok: false, error: "There is no storyboard yet." } };
      const v = validateBoardEdits(rawEdits);
      if (!v.ok) return { code: 400, body: { ok: false, rerender: [], errors: v.errors } };
      // Dry run first: board-edit.mjs says which edits don't fit and which shots will be drawn again.
      const d = await runner([node, editScript, projectDir, "--edits", JSON.stringify(v.edits), "--dry-run"], { cwd: projectDir });
      if (!d || d.code !== 0) return { code: 400, body: { ok: false, rerender: [], errors: [why(d)] } };
      const rerender = (String(d.out).match(/re-render ([\w.,\-]+)/)?.[1] || "").split(",").filter((x) => x && x !== "none");
      const queued = !!running;
      queue.push(...v.edits);
      pump();
      return { code: 200, body: { ok: true, rerender, errors: [], queued } };
    },
    busy: () => !!running,
    idle: async () => { while (running) await running; },
  };
}
