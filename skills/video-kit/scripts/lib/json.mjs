// Small JSON helpers: tolerant read, atomic write, and a CLI arg parser shared by the scripts.
import fs from 'node:fs';
import path from 'node:path';
import { scriptTimer } from './timing.mjs';

export function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    if (fallback !== undefined) return fallback;
    throw new Error(`cannot read ${file}: ${e.message}`);
  }
}
export function writeJson(file, data) {
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n');
  fs.renameSync(tmp, file);
}
/** parseArgs(argv, {string:[..], bool:[..]}) -> {_: positionals, flag: value}. Unknown --x takes the next token as value. */
export function parseArgs(argv, { bool = [] } = {}) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      const k = (eq > 0 ? a.slice(2, eq) : a.slice(2));
      if (eq > 0) out[k] = a.slice(eq + 1);
      else if (bool.includes(k) || k === 'help') out[k] = true;
      else out[k] = argv[++i];
    } else out._.push(a);
  }
  return out;
}
/** Facts a script adds to its own line in the timing log (frames, cache hits ...). */
const facts = {};
export const timingFact = (o) => Object.assign(facts, o);
const QUIET = new Set(['events', 'timing', 'tools', 'check-scene']); // their own lines would only be noise
/** Run main(); print `error: msg` and exit 1 on throw. Every script logs its own run time to the project's
 *  logs/timing.jsonl (when its arguments name a project), so the log never depends on the caller. */
export async function cli(main, help, argv = process.argv.slice(2)) {
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(help);
    return;
  }
  const name = path.basename(process.argv[1] || 'script').replace(/\.mjs$/, '');
  const timer = QUIET.has(name) ? null : scriptTimer(name, argv);
  try {
    await main(argv);
    timer?.done(facts);
  } catch (e) {
    timer?.done({ ...facts, error: String(e.message || e).split('\n')[0].slice(0, 160) });
    // exit 1 for certain (so `script && next` never runs next), after stdout has drained (pipes are async on macOS)
    process.exitCode = 1;
    await new Promise((res) => process.stdout.write(`error: ${String(e.message || e).split('\n')[0]}\n`, res));
    process.exit(1);
  }
}
