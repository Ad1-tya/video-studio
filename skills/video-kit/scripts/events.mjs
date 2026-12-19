#!/usr/bin/env node
// events.mjs: emit | start | end write Projects/<slug>/events.jsonl and timeline.json;
// stage | build | state | review write state.json and review.json (what the studio page reads). Also exports the functions.
import { parseArgs, cli } from './lib/json.mjs';
import { emit, start, end, readEvents } from './lib/events.mjs';
import { isMain } from './lib/paths.mjs';
import { setStage, buildStart, buildStep, buildScene, buildScenes, setKeys, reviewMark, reviewNormalize, readState, assertNoOpenWork, openWork } from './lib/state.mjs';
import { mark } from './lib/timing.mjs';

export { emit, start, end, readEvents, setStage, buildStart, buildStep, buildScene, buildScenes, setKeys, reviewMark, readState, openWork };

const HELP = `usage:
  events.mjs emit <project> <step> <kind> "<msg>" [--pct n] [--eta s] [--who claude|user|chat]
                  kind: start|progress|done|error|wait|ask
  events.mjs start <project> <step> [--who user]    open a timeline entry; --who user marks a user stop (brief, brand, script, feedback, final)
  events.mjs end <project> <step>
  Each event line: {ts, step, kind, msg, pct?, eta?, who?}

  state.json (the page reads it; never write it by hand):
  events.mjs stage <project> <brief|brand|build|feedback|final> [--force]
                  only moves forward (a stage behind the current one is ignored, "kept", unless --force);
                  feedback is refused until every build step is done and review.json has a round
  events.mjs build <project> start [--kind first|revision] [--steps shots,scenes,cut,preview]
                  first: script, shots, scenes, cut, review, fixes, preview. revision: shots, scenes, cut, preview
  events.mjs build <project> <script|shots|scenes|cut|review|fixes|preview> <pending|active|done> [--n 3] [--of 9] [--pct 40]
                  earlier steps become done; build.percent is recomputed and never runs backwards.
                  Refused (exit 1) while a scene or fix worker is still at work (a start in logs/timing.jsonl without
                  its end): scenes done, fixes done, cut active, preview active|done. --force only if a worker died.
  events.mjs build <project> scene <id> <reading|writing|compiled|rendered> [--label "The comb opens"]
                  one scene's progress (25, 70, 90, 100 %) in build.scenes; safe to call from parallel workers
  events.mjs state <project> key=value ...        other keys (engine, brand, direction_id, track_id, files.preview ...)
  logs/timing.jsonl (stages, build steps, stops, scenes and every kit script log themselves; workers add):
  events.mjs time <project> <what> <id> <start|end>   e.g. time P worker brand-scout start
  review.json:
  events.mjs review <project> <fixed|open> <ids,comma | must | all>   set note statuses
  events.mjs review <project> normalize           bring a hand-written review.json to { round, notes: [{ id, t0, t1, shot, text, status }] }`;

if (isMain(import.meta.url)) {
  cli(async (argv) => {
    const a = parseArgs(argv, { bool: ['force'] });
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
    } else if (cmd === 'stage') {
      if (!project || !step) throw new Error('usage: events.mjs stage <project> <brief|brand|build|feedback|final>');
      const r = setStage(project, step, { force: a.force === true });
      if (r.kept) { console.log(`ok stage: kept ${r.state.stage} (${step} is behind it; --force to go back)`); return; }
    } else if (cmd === 'build') {
      if (!project || !step) throw new Error('usage: events.mjs build <project> start | <step> <status>');
      let st;
      if (step === 'scene') {
        const [, , , id, status] = a._;
        if (!id || !status) throw new Error('usage: events.mjs build <project> scene <id> <reading|writing|compiled|rendered>');
        st = buildScene(project, id, status, { label: a.label });
        console.log(`ok build: scene ${id} ${status}, ${st.build.percent}%`);
        return;
      }
      if (step === 'start') st = buildStart(project, a.kind || 'first', a.steps ? String(a.steps).split(',').filter(Boolean) : undefined);
      else {
        if (!kind) throw new Error('usage: events.mjs build <project> <step> <pending|active|done> [--n 3] [--of 9]');
        // a round ends only when all its workers are back: no "fixes done", "scenes done" or preview while one still writes
        if (!a.force && ((['fixes', 'scenes'].includes(step) && kind === 'done') || (step === 'preview' && kind !== 'pending') || (step === 'cut' && kind === 'active'))) assertNoOpenWork(project, `build ${step} ${kind}`);
        st = buildStep(project, step, kind, { n: a.n, of: a.of, pct: a.pct });
      }
      console.log(`ok build: ${step}${kind && step !== 'start' ? ' ' + kind : ''}, ${st.build.kind}, ${st.build.percent}%`);
      return;
    } else if (cmd === 'time') {
      const phase = a._[4];
      if (!project || !step || !kind || !['start', 'end'].includes(phase)) throw new Error('usage: events.mjs time <project> <what> <id> <start|end>');
      mark(project, step, kind, phase);
      console.log(`ok time: ${step} ${kind} ${phase}`);
      return;
    } else if (cmd === 'state') {
      if (!project || a._.length < 3) throw new Error('usage: events.mjs state <project> key=value ...');
      setKeys(project, a._.slice(2));
      console.log(`ok state: ${a._.slice(2).map((p) => p.split('=')[0]).join(', ')}`);
      return;
    } else if (cmd === 'review') {
      if (!project || !step) throw new Error('usage: events.mjs review <project> <fixed|open> <ids | must | all> | normalize');
      if (step === 'normalize') {
        const r = reviewNormalize(project);
        console.log(`ok review: round ${r.round}, ${r.notes.length} notes, ${r.notes.filter((x) => x.status === 'open').length} open`);
        return;
      }
      if (!kind) throw new Error('usage: events.mjs review <project> <fixed|open> <ids | must | all>');
      const { review, changed } = reviewMark(project, step, String(kind).split(',').filter(Boolean));
      console.log(`ok review: ${changed} ${step}, ${review.notes.filter((x) => x.status === 'open').length} open`);
      return;
    } else throw new Error('unknown command (emit|start|end|stage|build|state|review|time)');
    console.log(`ok ${cmd}: ${step}`);
  }, HELP);
}
