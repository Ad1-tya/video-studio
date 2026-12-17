#!/usr/bin/env node
// Setup for the video studio: the full studio (recommended) or just the skills.
//   npx github:designbyhalf/video-studio            asks which
//   npx github:designbyhalf/video-studio --full [folder]
//   npx github:designbyhalf/video-studio --skills
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline/promises";

const REPO = "designbyhalf/video-studio";
const args = process.argv.slice(2);
const bold = (s) => (process.stdout.isTTY ? `\x1b[1m${s}\x1b[0m` : s);
const dim = (s) => (process.stdout.isTTY ? `\x1b[2m${s}\x1b[0m` : s);
const run = (cmd, a, opts = {}) => spawnSync(cmd, a, { stdio: "inherit", ...opts }).status === 0;
const has = (cmd) => spawnSync("sh", ["-c", `command -v ${cmd}`], { stdio: "ignore" }).status === 0;

async function ask(q, fallback) {
  if (!process.stdin.isTTY) return fallback;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const a = (await rl.question(q)).trim();
  rl.close();
  return a || fallback;
}

async function full(folder) {
  if (!has("git")) { console.log("\nThe full studio needs git. On a Mac run: xcode-select --install\nThen run this again."); process.exit(1); }
  const dir = resolve(folder || (await ask(`Folder for the studio ${dim("(video-studio)")}: `, "video-studio")));
  if (existsSync(join(dir, "skills", "start", "SKILL.md"))) console.log(`\n${dir} already has the studio. Updating it.`), run("git", ["-C", dir, "pull", "--ff-only"]);
  else if (!run("git", ["clone", `https://github.com/${REPO}.git`, dir])) process.exit(1);
  console.log(`\n${bold("Installing the tools")} ${dim("(anything you already have is skipped)")}`);
  const ok = run("bash", [join(dir, "scripts", "setup.sh")], { cwd: dir });
  console.log(`\n${bold(ok ? "Your studio is ready." : "The studio is there, but some tools didn't install.")}`);
  if (!ok) console.log(`Run ${bold(`./scripts/setup.sh`)} in it again, or let /start install them.`);
  console.log(`\n  cd ${JSON.stringify(dir)}\n  claude\n\nThen type ${bold("/start")}.\n`);
}

async function skills() {
  console.log(`\n${bold("Adding the skills")}`);
  if (!run("npx", ["--yes", "skills@latest", "add", REPO])) process.exit(1);
  const home = process.env.VIDEO_STUDIO_HOME || join(homedir(), ".video-studio");
  mkdirSync(home, { recursive: true });
  writeFileSync(join(home, "setup-choice"), "skills-only\n");
  const tools = [join(process.cwd(), ".claude", "skills", "start", "tools.sh"), join(homedir(), ".claude", "skills", "start", "tools.sh")].find(existsSync);
  if (tools) {
    const go = await ask(`\nInstall the tools the skills need (ffmpeg, whisper.cpp, Node, Python, yt-dlp)? ${dim("(Y/n)")} `, "y");
    if (/^y/i.test(go)) run("bash", [tools, "install"]);
    else console.log("Skipped. /start will offer again before anything is built.");
  }
  console.log(`\nOpen Claude Code here and type ${bold("/start")}.\n`);
}

if (args.includes("--full")) await full(args.find((a) => !a.startsWith("-")));
else if (args.includes("--skills")) await skills();
else {
  console.log(`\n${bold("Video Studio")}\n\n  1  Full studio ${dim("(recommended)")}  folders for footage, projects and finished videos, a taste file\n                                that learns from your notes, brands and setup scripts\n  2  Just the skills            add the skills to this project\n`);
  if (!process.stdin.isTTY) { console.log("Run again with --full [folder] or --skills."); process.exit(1); }
  const pick = await ask(`Pick 1 or 2 ${dim("(1)")}: `, "1");
  if (pick.startsWith("2")) await skills(); else await full();
}
