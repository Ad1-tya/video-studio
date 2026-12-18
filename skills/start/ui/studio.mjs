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

if (mode === "serve" || mode === "wait") {
  const path = await import("node:path");
  const { serve, wait } = await import("./serve.mjs");
  const root = path.resolve(opt("root", process.cwd()));
  const project = opt("project", "");
  if (!project || project === true) {
    console.error(`usage: studio.mjs ${mode}${mode === "wait" ? " <page>" : ""} --project Projects/<slug>`);
    process.exit(1);
  }
  if (mode === "serve") await serve({ root, project, port: Number(opt("port", 4321)), noOpen: opt("no-open", false) === true, hours: Number(opt("hours", 12)) });
  else await wait({ root, project, page: argv[1], timeoutMin: Number(opt("timeout", 30)), fresh: opt("fresh", false) === true });
} else {
  await import("./oneshot.mjs");
}
