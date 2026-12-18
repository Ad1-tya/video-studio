#!/usr/bin/env node
// beats.mjs <audio> --out beats.json : tempo, beats, bars, hits and end hit of a music file.
import { parseArgs, writeJson, cli } from './lib/json.mjs';
import { analyzeFile } from './lib/beatgrid.mjs';

const HELP = `usage: beats.mjs <audio> --out beats.json [--min-bpm 70] [--max-bpm 180]
  writes {bpm, offset_s, beats[], bars[], hits[], end_hit_s, duration_s}`;
cli(async (argv) => {
  const a = parseArgs(argv);
  if (!a._[0]) throw new Error('missing audio file');
  const r = analyzeFile(a._[0], { minBpm: Number(a['min-bpm'] || 70), maxBpm: Number(a['max-bpm'] || 180) });
  const out = a.out || 'beats.json';
  writeJson(out, r);
  console.log(`ok beats: ${r.bpm} BPM, ${r.beats.length} beats, ${r.bars.length} bars, end hit ${r.end_hit_s}s -> ${out}`);
}, HELP);
