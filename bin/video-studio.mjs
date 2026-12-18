#!/usr/bin/env node
// Setup for the video studio. Default: add the skills (no questions, no Homebrew).
//   npx github:designbyhalf/video-studio                  adds the skills
//   npx github:designbyhalf/video-studio --full [folder]  clones the full studio and runs setup
// /start installs the core tools itself, in the background, on first use.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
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
  const dir = resolve(folder || (await ask(`Folder name ${dim("(video-studio)")}: `, "video-studio")));
  if (existsSync(join(dir, "skills", "start", "SKILL.md"))) console.log(`\n${dir} already has the studio. Updating it.`), run("git", ["-C", dir, "pull", "--ff-only"]);
  else if (!run("git", ["clone", `https://github.com/${REPO}.git`, dir])) process.exit(1);
  console.log(`\n${bold("Installing the tools")} ${dim("(about 850 MB, no password)")}`);
  const ok = run("bash", [join(dir, "scripts", "setup.sh")], { cwd: dir });
  console.log(`\n${bold(ok ? "Your studio is ready." : "The studio is there, but some tools didn't install.")}`);
  if (!ok) console.log(`Run ${bold(`./scripts/setup.sh`)} in it again, or let /start install them.`);
  console.log(`\nOpen Claude Code here and type ${bold("/start")}:\n\n  cd ${JSON.stringify(dir)}\n  claude\n`);
}

async function skills() {
  console.log(`\n${bold("Adding the skills")}`);
  if (!run("npx", ["--yes", "skills@latest", "add", REPO])) process.exit(1);
  console.log(`\nOpen Claude Code here and type ${bold("/start")}. It asks once before installing the tools it needs (about 850 MB, no password).\n`);
}

if (args.includes("--full")) await full(args.find((a) => !a.startsWith("-")));
else await skills();
