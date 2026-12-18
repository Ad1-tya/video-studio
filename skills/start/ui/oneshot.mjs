#!/usr/bin/env node
/**
 * One-shot pages (loaded by studio.mjs for start|brand|script|feedback).
 * Studio UI: small local pages that hand a step of the video back to the user and send their answer to Claude.
 *
 *   node studio.mjs start                                   intake: what are we making (or continue a project)
 *   node studio.mjs brand    brands/<brand>                 review the brand Claude pulled (brand.json)
 *   node studio.mjs script   Projects/<slug>                review the final script and copy (script.json)
 *   node studio.mjs feedback Output/<file>.mp4 [--project Projects/<slug>]
 *                                                           watch a render, comment on moments and ranges
 *
 * Options: --root <studio folder> (default: cwd), --port <n> (default 4321, next free one if busy),
 *          --no-open, --timeout <minutes> (default 180).
 *
 * The server listens on 127.0.0.1 only. When the user presses the send button it writes the answer next to the
 * thing being reviewed, prints a markdown summary plus the JSON path to stdout and exits 0. Claude runs it in the
 * background and is woken when it exits. Exit 2 = timed out with no answer.
 * No dependencies: Node 18+. ffmpeg/ffprobe are used for timeline thumbnails when they exist.
 */
import http from "node:http";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { execFile, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { findBin, guard, safeFile } from "./serve.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const flag = (name, def) => {
  const i = argv.indexOf(`--${name}`);
  if (i === -1) return def;
  const v = argv[i + 1];
  argv.splice(i, v && !v.startsWith("--") ? 2 : 1);
  return v && !v.startsWith("--") ? v : true;
};
const ROOT = path.resolve(flag("root", process.cwd()));
const PORT = Number(flag("port", 4321));
const NO_OPEN = flag("no-open", false) === true;
const TIMEOUT_MIN = Number(flag("timeout", 180));
const PROJECT_ARG = flag("project", "");
const [MODE, TARGET = ""] = argv;
const MODES = ["start", "brand", "script", "feedback"];
if (!MODES.includes(MODE)) {
  console.error(`usage: studio.mjs <${MODES.join("|")}> [target] [--project dir] [--root dir] [--port n] [--no-open]`);
  process.exit(1);
}

const abs = (p) => path.resolve(ROOT, p);
const rel = (p) => path.relative(ROOT, p) || ".";
const exists = (p) => fs.existsSync(p);
const readJson = (p, d = null) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return d; } };
const stamp = () => new Date().toISOString().replace(/[-:]/g, "").replace(/\..+/, "").replace("T", "-");
const run = (cmd, args) => new Promise((res) => execFile(cmd, args, { maxBuffer: 1 << 24 }, (e, out) => res(e ? null : out)));
const fmt = (t) => {
  if (t == null || Number.isNaN(t)) return "";
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
};

/* ------------------------------------------------------------ what each page needs */

function slugFromVideo(file) {
  return path.basename(file).replace(/\.[^.]+$/, "").replace(/-(16x9|9x16|4x5|1x1)?-?v\d+$/i, "").replace(/-(16x9|9x16|4x5|1x1)$/i, "");
}

function projectStage(dir, slug) {
  const has = (f) => exists(path.join(dir, f));
  const script = readJson(path.join(dir, "script.json"));
  const outDir = abs("Output");
  const renders = exists(outDir) ? fs.readdirSync(outDir).filter((f) => f.startsWith(slug) && /\.(mp4|mov)$/i.test(f)) : [];
  const fb = exists(path.join(dir, "feedback")) ? fs.readdirSync(path.join(dir, "feedback")).filter((f) => f.endsWith(".json")) : [];
  if (fb.length) return { stage: "Feedback", n: 6 };
  if (renders.length) return { stage: `${renders.length} render${renders.length > 1 ? "s" : ""}`, n: 5 };
  if (script?.approved) return { stage: "Script approved", n: 3 };
  if (has("storyboard.md") || script) return { stage: "Storyboard", n: 2 };
  if (has("brief.json")) return { stage: "Brief", n: 1 };
  return { stage: "Started", n: 0 };
}

function listBrands() {
  const out = [];
  for (const dirName of ["brands", "Brand"]) {
    const d = abs(dirName);
    if (!exists(d)) continue;
    const add = (folder) => {
      const json = readJson(path.join(folder, "brand.json"));
      const md = exists(path.join(folder, "BRAND.md"));
      if (!json && !md) return;
      out.push({ slug: path.basename(folder), name: json?.name || path.basename(folder), status: json?.status || (md ? "kit" : "draft"), path: rel(folder) });
    };
    if (dirName === "Brand") add(d);
    else for (const e of fs.readdirSync(d, { withFileTypes: true })) if (e.isDirectory() || e.isSymbolicLink()) add(path.join(d, e.name));
  }
  const seen = new Set();
  return out.filter((b) => b.slug !== "example" && !seen.has(b.name) && seen.add(b.name));
}

function listProjects() {
  const d = abs("Projects");
  if (!exists(d)) return [];
  return fs.readdirSync(d, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith(".") && !e.name.startsWith("_") && e.name !== "node_modules")
    .map((e) => {
      const dir = path.join(d, e.name);
      const brief = readJson(path.join(dir, "brief.json"));
      return { slug: e.name, title: brief?.title || e.name, mtime: fs.statSync(dir).mtimeMs, ...projectStage(dir, e.name) };
    })
    .sort((a, b) => b.mtime - a.mtime)
    .slice(0, 12);
}

let thumbDir = null;
async function makeThumbs(video) {
  const probeBin = findBin("ffprobe"), ffmpegBin = findBin("ffmpeg");
  const probe = probeBin ? await run(probeBin, ["-v", "error", "-show_entries", "format=duration:stream=width,height", "-of", "json", video]) : null;
  const info = probe ? JSON.parse(probe) : {};
  const duration = Number(info.format?.duration) || 0;
  const v = (info.streams || []).find((s) => s.width);
  if (!duration) return { duration: 0, thumbs: [], width: v?.width, height: v?.height };
  const count = Math.max(8, Math.min(40, Math.round(duration / 1.5)));
  thumbDir = await fsp.mkdtemp(path.join(os.tmpdir(), "studio-thumbs-"));
  const ok = ffmpegBin === null ? null : await run(ffmpegBin, ["-v", "error", "-i", video, "-vf", `fps=${count}/${duration},scale=-2:120`, "-frames:v", String(count), "-q:v", "5", path.join(thumbDir, "t%03d.jpg")]);
  const files = ok === null ? [] : fs.readdirSync(thumbDir).filter((f) => f.endsWith(".jpg")).sort();
  return { duration, width: v?.width, height: v?.height, thumbs: files.map((f) => `/thumbs/${f}`) };
}

async function pageData() {
  if (MODE === "start") {
    return { root: path.basename(ROOT), brands: listBrands(), projects: listProjects() };
  }
  if (MODE === "brand") {
    const dir = abs(TARGET);
    const brand = readJson(path.join(dir, "brand.json"));
    if (!brand) throw new Error(`${rel(dir)}/brand.json not found. /brand writes it before the review.`);
    return { dir: rel(dir), brand };
  }
  if (MODE === "script") {
    const dir = abs(TARGET);
    const script = readJson(path.join(dir, "script.json"));
    if (!script) throw new Error(`${rel(dir)}/script.json not found. /storyboard writes it before the review.`);
    const brandSlug = script.brand;
    const brandDir = brandSlug ? [abs(`brands/${brandSlug}`), abs("Brand")].find((d) => exists(path.join(d, "brand.json"))) : null;
    return { dir: rel(dir), script, brand: brandDir ? readJson(path.join(brandDir, "brand.json")) : null, brandDir: brandDir ? rel(brandDir) : null };
  }
  // feedback
  const video = abs(TARGET);
  if (!exists(video)) throw new Error(`${TARGET} not found`);
  const slug = slugFromVideo(video);
  const projectDir = PROJECT_ARG ? abs(PROJECT_ARG) : exists(abs(`Projects/${slug}`)) ? abs(`Projects/${slug}`) : null;
  const meta = await makeThumbs(video);
  const script = projectDir ? readJson(path.join(projectDir, "script.json")) : null;
  // Every earlier round of notes for this project, newest first, so the reviewer can check what they asked for.
  const history = [];
  const fbDir = projectDir ? path.join(projectDir, "feedback") : null;
  if (fbDir && exists(fbDir)) {
    for (const f of fs.readdirSync(fbDir).filter((f) => f.endsWith(".json")).sort().reverse()) {
      const r = readJson(path.join(fbDir, f));
      if (r?.comments?.length || r?.general) history.push({ video: r.video || "", at: r.at || f.match(/(\d{8}-\d{6})/)?.[1] || "", comments: r.comments || [], general: r.general || "" });
    }
  }
  return { video: rel(video), name: path.basename(video), slug, project: projectDir ? rel(projectDir) : null, ...meta, beats: script?.beats || [], history };
}

/* ------------------------------------------------------------ answers */

function summarise(kind, body) {
  const L = [];
  if (kind === "start") {
    if (body.action === "continue") return `# Continue project\n\nProject: ${body.project}\n`;
    L.push(`# New video brief`, "");
    for (const [k, v] of Object.entries(body.brief || {})) if (v && (!Array.isArray(v) || v.length)) L.push(`- **${k}:** ${Array.isArray(v) ? v.join(", ") : v}`);
    return L.join("\n");
  }
  if (kind === "brand" || kind === "script") {
    L.push(`# ${kind === "brand" ? "Brand" : "Script"} review: ${body.decision === "approve" ? "APPROVED" : "CHANGES REQUESTED"}`, "");
    for (const e of body.edits || []) L.push(`- Edit ${e.where}: "${e.from}" -> "${e.to}"`);
    for (const [k, v] of Object.entries(body.notes || {})) if (v?.trim()) L.push(`- Note on ${k}: ${v.trim()}`);
    for (const r of body.removedItems || []) L.push(`- Remove ${r}`);
    for (const c of body.removedColors || []) L.push(`- Remove colour ${c.name} ${c.hex} from brand.json and BRAND.md`);
    for (const c of body.addedColors || []) L.push(`- New colour ${c.name || "(no name)"} ${c.hex}${c.role ? ` for ${c.role}` : ""}: add it to brand.json and BRAND.md`);
    for (const u of body.uploads || []) L.push(`- Uploaded ${u.file}${u.label ? ` (${u.label})` : ""}: add it to brand.json and BRAND.md`);
    if (body.general?.trim()) L.push("", `General: ${body.general.trim()}`);
    return L.join("\n");
  }
  L.push(`# Feedback on ${body.video}`, "");
  // Listed in the order the reviewer wrote them, with the numbers they saw on the page.
  const cs = [...(body.comments || [])];
  cs.forEach((c, i) => L.push(`${c.n ?? i + 1}. [${c.t == null ? "whole video" : c.t2 != null ? `${fmt(c.t)}-${fmt(c.t2)}` : fmt(c.t)}]${c.beat ? ` (beat ${c.beat})` : ""} ${c.text}`));
  if (body.general?.trim()) L.push("", `General: ${body.general.trim()}`);
  if (!cs.length && !body.general?.trim()) L.push("No comments: approved as is.");
  return L.join("\n");
}

async function save(body) {
  let dir, base;
  if (MODE === "start") {
    if (body.action === "continue") return { file: null };
    const slug = (body.brief?.slug || "").replace(/[^a-z0-9-]/g, "") || `video-${stamp().slice(0, 8)}`;
    dir = abs(`Projects/${slug}`);
    base = "brief";
    body.brief.slug = slug;
  } else if (MODE === "brand" || MODE === "script") {
    dir = abs(TARGET);
    base = `${MODE}-review-${stamp()}`;
  } else {
    const data = await dataPromise;
    dir = data.project ? path.join(abs(data.project), "feedback") : path.join(path.dirname(abs(TARGET)), "_feedback");
    base = `${path.basename(TARGET).replace(/\.[^.]+$/, "")}-${stamp()}`;
  }
  await fsp.mkdir(dir, { recursive: true });
  const file = path.join(dir, `${base}.json`);
  const payload = MODE === "start" && body.action !== "continue" ? body.brief : { ...body, kind: MODE, at: new Date().toISOString() };
  await fsp.writeFile(file, JSON.stringify(payload, null, 2));
  const md = summarise(MODE, body);
  if (MODE === "feedback") await fsp.writeFile(file.replace(/\.json$/, ".md"), md + "\n");
  return { file, md };
}

/* ------------------------------------------------------------ server */

const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".mp4": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".otf": "font/otf", ".pdf": "application/pdf" };

function sendFile(req, res, file) {
  const stat = fs.statSync(file);
  const type = TYPES[path.extname(file).toLowerCase()] || "application/octet-stream";
  const range = req.headers.range?.match(/bytes=(\d*)-(\d*)/);
  if (range) {
    const start = range[1] ? Number(range[1]) : 0;
    const end = range[2] ? Math.min(Number(range[2]), stat.size - 1) : stat.size - 1;
    if (!(start <= end) || start >= stat.size) { res.writeHead(416, { "Content-Range": `bytes */${stat.size}` }); return res.end(); }
    res.writeHead(206, { "Cache-Control": "no-store", "Content-Type": type, "Content-Range": `bytes ${start}-${end}/${stat.size}`, "Accept-Ranges": "bytes", "Content-Length": end - start + 1 });
    fs.createReadStream(file, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { "Cache-Control": "no-store", "Content-Type": type, "Content-Length": stat.size, "Accept-Ranges": "bytes" });
    fs.createReadStream(file).pipe(res);
  }
}

const html = () => `<!doctype html>
<html lang="en" data-theme="${process.env.STUDIO_THEME || ""}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${{ start: "New video", brand: "Brand review", script: "Script review", feedback: "Feedback" }[MODE]}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Brygada+1918:ital,wght@0,400..700;1,400..700&family=Familjen+Grotesk:ital,wght@0,400..700;1,400..700&display=swap">
<link rel="stylesheet" href="/ui/studio.css">
<script>try{var t=localStorage.getItem("studio-theme");if(t)document.documentElement.dataset.theme=t}catch(e){}</script>
</head>
<body data-mode="${MODE}">
<div id="app"></div>
<script type="module" src="/ui/${MODE}.js"></script>
</body>
</html>`;

let finished = false;
const dataPromise = pageData();
dataPromise.catch((e) => { console.error(String(e.message || e)); process.exit(1); });

const server = http.createServer(async (req, res) => {
  try {
    if (!guard(req, res, server.address().port)) return;
    const url = new URL(req.url, "http://x");
    if (url.pathname === "/") { res.writeHead(200, { "Cache-Control": "no-store", "Content-Type": TYPES[".html"] }); return res.end(html()); }
    if (url.pathname === "/data") { res.writeHead(200, { "Content-Type": TYPES[".json"] }); return res.end(JSON.stringify({ mode: MODE, ...(await dataPromise) })); }
    if (url.pathname.startsWith("/ui/")) {
      const f = path.join(HERE, path.basename(url.pathname));
      if (exists(f) && !f.endsWith(".mjs")) return sendFile(req, res, f);
    }
    if (url.pathname.startsWith("/thumbs/") && thumbDir) {
      const f = path.join(thumbDir, path.basename(url.pathname));
      if (exists(f)) return sendFile(req, res, f);
    }
    if (url.pathname === "/file") {
      // Only files inside the studio folder (videos, logos, fonts, pattern images).
      const f = safeFile(path.resolve(ROOT, url.searchParams.get("p") || ""), [ROOT]);
      if (f) return sendFile(req, res, f);
      res.writeHead(404); return res.end("not found");
    }
    if (url.pathname === "/api/upload" && req.method === "POST" && MODE === "brand") {
      // A logo, font or other brand file dropped on the brand page. Saved in the brand's assets/ folder.
      const OK = /\.(svg|png|jpe?g|webp|gif|pdf|ai|eps|woff2?|ttf|otf|mp4|mov)$/i;
      const name = path.basename(url.searchParams.get("name") || "").replace(/[^\w.\- ]+/g, "").trim();
      if (!name || !OK.test(name)) { res.writeHead(400); return res.end("That file type isn't supported here."); }
      const chunks = []; let size = 0;
      for await (const c of req) { size += c.length; if (size > 80 * 1024 * 1024) { res.writeHead(413); return res.end("Files up to 80 MB."); } chunks.push(c); }
      const dir = path.join(abs(TARGET), "assets");
      await fsp.mkdir(dir, { recursive: true });
      let file = path.join(dir, name);
      for (let n = 2; exists(file); n++) file = path.join(dir, name.replace(/(\.[^.]+)$/, `-${n}$1`));
      await fsp.writeFile(file, Buffer.concat(chunks));
      res.writeHead(200, { "Content-Type": TYPES[".json"] });
      return res.end(JSON.stringify({ ok: true, file: path.relative(abs(TARGET), file) }));
    }
    if (url.pathname === "/api/submit" && req.method === "POST") {
      let raw = "";
      for await (const c of req) raw += c;
      const body = JSON.parse(raw || "{}");
      const { file, md } = await save(body);
      res.writeHead(200, { "Content-Type": TYPES[".json"] });
      res.end(JSON.stringify({ ok: true, file: file ? rel(file) : null }));
      if (!finished) {
        finished = true;
        process.stdout.write(`\n----- ${MODE.toUpperCase()} ANSWER -----\n${md || ""}\n\n${file ? `Saved: ${rel(file)}\n` : ""}`);
        if (MODE === "start") process.stdout.write(`JSON: ${JSON.stringify(body)}\n`);
        setTimeout(() => { server.close(); if (thumbDir) fs.rmSync(thumbDir, { recursive: true, force: true }); process.exit(0); }, 400);
      }
      return;
    }
    res.writeHead(404); res.end("not found");
  } catch (e) {
    res.writeHead(500, { "Content-Type": "text/plain" }); res.end(String(e.message || e));
  }
});

server.on("listening", () => {
  const url = `http://127.0.0.1:${server.address().port}/`;
  console.log(`Studio ${MODE} page: ${url}`);
  console.log(`Waiting for the answer (closes itself after ${TIMEOUT_MIN} min)...`);
  if (!NO_OPEN) {
    const opener = process.platform === "darwin" ? "open" : process.platform === "win32" ? "explorer" : "xdg-open";
    try { spawn(opener, [url], { stdio: "ignore", detached: true }).unref(); } catch {}
  }
});
function listen(port, tries = 20) {
  server.once("error", (e) => (e.code === "EADDRINUSE" && tries > 0 ? listen(port + 1, tries - 1) : (console.error(e.message), process.exit(1))));
  server.listen(port, "127.0.0.1");
}
listen(PORT);
setTimeout(() => { if (!finished) { console.log("Timed out with no answer."); process.exit(2); } }, TIMEOUT_MIN * 60 * 1000).unref?.();
