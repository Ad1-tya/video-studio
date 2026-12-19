#!/usr/bin/env node
/**
 * Studio pages. One server per video, plus the old one-shot pages for the standalone skills.
 *
 *   node studio.mjs serve --project Projects/<slug> [--port n] [--no-open] [--root dir]
 *        The studio page: one page that stays open for the whole video (step rail, live activity, answers).
 *   node studio.mjs wait <brief|brand|script|feedback|final> --project Projects/<slug> [--timeout min] [--fresh]
 *        Run in the background. Exits 0 with a markdown summary when the user answers that page; 2 on timeout
 *        (just run it again: an answer sent in between is kept).
 *
 *   node studio.mjs ask --project Projects/<slug> --text "..." [--options "a|b"] [--comment id] [--shot n] [--t0 s --t1 s] [--id q1]
 *        Claude asks the user a question on the page (answers/questions.json); prints its id.
 *   node studio.mjs wait question --project Projects/<slug> --id <id> [--timeout min]
 *        Blocks until the page answered it; prints {"id","answer","option"?}, exit 0 (2 on timeout: run it again).
 *
 *   One-shot (each serves one page, exits after the answer, as before):
 *   node studio.mjs start | brand brands/<brand> | script Projects/<slug> | feedback Output/<file>.mp4 [--project …]
 *
 * Options: --root <studio folder> (default: cwd). Node 18+, no npm packages. Listens on 127.0.0.1 only.
 */
const argv = process.argv.slice(2);
const mode = argv[0];
const opt = (name, def) => {
  const i = argv.indexOf(`--${name}`);
  if (i === -1) return def;
  const v = argv[i + 1];
  return v && !v.startsWith("--") ? v : true;
};

if (mode === "ask") {
  // studio.mjs ask --project P --text "..." [--options "a|b|c"] [--multi] [--comment id] [--shot n] [--t0 s] [--t1 s] [--id q1]
  const path = await import("node:path");
  const { askQuestion } = await import("./serve.mjs");
  const project = opt("project", "");
  const num = (k) => { const v = opt(k, null); return v == null || v === true || Number.isNaN(Number(v)) ? undefined : Number(v); };
  const about = Object.fromEntries(Object.entries({ comment_id: opt("comment", undefined) === true ? undefined : opt("comment", undefined), shot: num("shot"), t0: num("t0"), t1: num("t1") }).filter(([, v]) => v !== undefined));
  try {
    const q = askQuestion({ root: path.resolve(opt("root", process.cwd())), project, text: opt("text", ""), options: String(opt("options", "") === true ? "" : opt("options", "")).split("|"), multi: opt("multi", false) === true, about, id: opt("id", undefined) === true ? undefined : opt("id", undefined) });
    console.log(q.id);
  } catch (e) { console.error(e.message); process.exit(1); }
} else if (mode === "serve" || mode === "wait") {
  const path = await import("node:path");
  const { serve, wait } = await import("./serve.mjs");
  const root = path.resolve(opt("root", process.cwd()));
  const project = opt("project", "");
  if (!project || project === true) {
    console.error(`usage: studio.mjs ${mode}${mode === "wait" ? " <page>" : ""} --project Projects/<slug>`);
    process.exit(1);
  }
  if (mode === "serve") await serve({ root, project, port: Number(opt("port", 4321)), noOpen: opt("no-open", false) === true, hours: Number(opt("hours", 12)) });
  else await wait({ root, project, page: argv[1], timeoutMin: Number(opt("timeout", 30)), fresh: opt("fresh", false) === true, id: opt("id", undefined) });
} else {
  await import("./oneshot.mjs");
}
