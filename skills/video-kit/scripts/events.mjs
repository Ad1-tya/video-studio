#!/usr/bin/env node
// events.mjs: emit | start | end. Writes Projects/<slug>/events.jsonl and timeline.json. Also exports emit/start/end/readEvents.
import { fileURLToPath } from 'node:url';
import { parseArgs, cli } from './lib/json.mjs';
import { emit, start, end, readEvents } from './lib/events.mjs';

export { emit, start, end, readEvents };

const HELP = `usage:
  events.mjs emit <project> <step> <kind> "<msg>" [--pct n] [--eta s] [--who claude|user|chat]
                  kind: start|progress|done|error|wait|ask
  events.mjs start <project> <step> [--who user]    open a timeline entry; --who user marks a user stop (brief, brand, script, feedback, final)
  events.mjs end <project> <step>
  Each event line: {ts, step, kind, msg, pct?, eta?, who?}`;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  cli(async (argv) => {
    const a = parseArgs(argv);
    const [cmd, project, step, kind, msg] = a._;
    if (cmd === 'emit') {
      if (!project || !step || !kind) throw new Error('usage: events.mjs emit <project> <step> <kind> "<msg>"');
      emit(project, step, kind, msg || '', { pct: a.pct, eta: a.eta, who: a.who });
    } else if (cmd === 'start') {
      if (!project || !step) throw new Error('usage: events.mjs start <project> <step>');
      start(project, step, a.who || 'claude');
    } else if (cmd === 'end') {
      if (!project || !step) throw new Error('usage: events.mjs end <project> <step>');
      end(project, step);
    } else throw new Error('unknown command (emit|start|end)');
    console.log(`ok ${cmd}: ${step}`);
  }, HELP);
}
