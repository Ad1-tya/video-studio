import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpDir, rm, run } from './helpers.mjs';
import { findGlitches, findNearStatic } from '../checks.mjs';

const script = path.resolve(import.meta.dirname, '..', 'checks.mjs');
const chk = (d, v, ...extra) => {
  const r = spawnSync('node', [script, v, '--out', path.join(d, 'checks.json'), ...extra], { encoding: 'utf8' });
  return { r, j: JSON.parse(fs.readFileSync(path.join(d, 'checks.json'), 'utf8')) };
};
// moving gradient video, 4 s at 30 fps, with a sine tone
const base = (d, name, { vf = '', audio = 'sine=f=440:r=48000:d=4', black = false } = {}) => {
  const f = path.join(d, name);
  run(['-f', 'lavfi', '-i', 'testsrc2=s=320x180:r=30:d=4', '-f', 'lavfi', '-i', audio, '-vf', vf || 'null', '-af', 'volume=0.5', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', f]);
  return f;
};

test('a clean clip passes', () => {
  const d = tmpDir('chk');
  try {
    const { r, j } = chk(d, base(d, 'ok.mp4'), '--expect-duration', '4', '--expect-size', '320x180', '--lufs', '-24');
    assert.equal(j.pass, true, JSON.stringify(j.issues));
    assert.match(r.stdout, /^ok checks/);
    assert.ok(fs.existsSync(path.join(d, 'contact.jpg')));
    assert.equal(j.metrics.width, 320);
  } finally { rm(d); }
});

test('a black frame is flagged as a black and a glitch', () => {
  const d = tmpDir('chkb');
  try {
    const v = base(d, 'b.mp4', { vf: "drawbox=x=0:y=0:w=iw:h=ih:color=black:t=fill:enable='eq(n,60)'" });
    const { r, j } = chk(d, v, '--lufs', '-24');
    assert.equal(j.pass, false);
    assert.ok(j.issues.some((i) => i.kind === 'black'), JSON.stringify(j.issues));
    assert.ok(j.issues.some((i) => i.kind === 'glitch'), JSON.stringify(j.issues));
    assert.equal(r.status, 1);
  } finally { rm(d); }
});

test('silent audio and wrong size are flagged; missing audio too', () => {
  const d = tmpDir('chks');
  try {
    const v = base(d, 's.mp4', { audio: 'anullsrc=r=48000:cl=stereo' });
    const { j } = chk(d, v, '--expect-size', '640x360');
    assert.ok(j.issues.some((i) => i.kind === 'audio' && /silent/.test(i.msg)), JSON.stringify(j.issues));
    assert.ok(j.issues.some((i) => i.kind === 'specs'));
    const na = path.join(d, 'na.mp4');
    run(['-i', v, '-an', '-c:v', 'copy', na]);
    const { j: j2 } = chk(d, na);
    assert.ok(j2.issues.some((i) => /no audio/.test(i.msg)));
  } finally { rm(d); }
});

test('a still stretch warns, and glitch finder ignores hard cuts', () => {
  const d = tmpDir('chkf');
  try {
    const v = base(d, 'f.mp4', { vf: 'tpad=start_mode=clone:start_duration=1.5' });
    const { j } = chk(d, v, '--lufs', '-24');
    assert.ok(j.issues.some((i) => i.kind === 'freeze' && i.severity === 'warning'), JSON.stringify(j.issues));
    const A = new Uint8Array(2304).fill(30), B = new Uint8Array(2304).fill(200);
    assert.equal(findGlitches([A, A, A, B, B, B], 30).length, 0);
    assert.equal(findGlitches([A, A, B, A, A], 30).length, 1);
  } finally { rm(d); }
});

test('dark brand frames with text pass, an empty gap and pure black are flagged', () => {
  const d = tmpDir('chke');
  try {
    // 4 s of #121212 with a white bar standing in for a line of text
    const dark = (name, extra = '') => {
      const f = path.join(d, name);
      run(['-f', 'lavfi', '-i', 'color=c=0x121212:s=640x360:r=30:d=4', '-f', 'lavfi', '-i', 'sine=f=440:r=48000:d=4', '-vf',
        `drawbox=x=100:y=170:w=300:h=14:color=white:t=fill${extra}`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', f]);
      return f;
    };
    const ok = chk(d, dark('t.mp4'), '--lufs', '-24');
    assert.ok(!ok.j.issues.some((i) => i.kind === 'black' || i.kind === 'empty'), JSON.stringify(ok.j.issues));
    // hide the bar for 0.5 s in the middle: only the background remains
    const gap = chk(d, dark('g.mp4', ":enable='gt(abs(t-2.5),0.25)'"), '--lufs', '-24');
    const e = gap.j.issues.find((i) => i.kind === 'empty');
    assert.ok(e && e.severity === 'error' && /only the background/.test(e.msg), JSON.stringify(gap.j.issues));
    assert.ok(e.t > 1.5 && e.t < 3, `t ${e.t}`);
    // empty gap in the first 0.4 s is allowed
    const edgeV = chk(d, dark('h.mp4', ":enable='gt(t,0.4)'"), '--lufs', '-24');
    assert.ok(!edgeV.j.issues.some((i) => i.kind === 'empty'), JSON.stringify(edgeV.j.issues));
    // pure black mid-video
    const bl = chk(d, base(d, 'k.mp4', { vf: "drawbox=x=0:y=0:w=iw:h=ih:color=black:t=fill:enable='between(t,1.5,2)'" }), '--lufs', '-24');
    assert.ok(bl.j.issues.some((i) => i.kind === 'black' && i.severity === 'error'), JSON.stringify(bl.j.issues));
  } finally { rm(d); }
});

test('findNearStatic: slow change over a still layout is flagged, motion and the end-card tail are not', () => {
  const n = 64 * 36, fps = 30;
  const frame = (v) => new Uint8Array(n).fill(v);
  // 0-4 s: creeping by 0.01 grey level a frame (a slow push); 4-6 s: big change every frame; 6-9 s: still end card
  const frames = [];
  for (let i = 0; i < 4 * fps; i++) frames.push(frame(100 + Math.floor(i / 100)));
  for (let i = 0; i < 2 * fps; i++) frames.push(frame((i * 37) % 255));
  for (let i = 0; i < 3 * fps; i++) frames.push(frame(50));
  const runs = findNearStatic(frames, fps);
  assert.equal(runs.length, 1, JSON.stringify(runs));
  assert.equal(runs[0].start, 0);
  assert.ok(runs[0].len >= 2.9 && runs[0].len <= 4, JSON.stringify(runs));
  // a 1.5 s still is fine
  assert.deepEqual(findNearStatic([...Array(45)].map(() => frame(9)).concat([...Array(200)].map((_, i) => frame((i * 37) % 255))), fps), []);
});

test('a slow push on a flat layout warns as near-static', () => {
  const d = tmpDir('chkns');
  try {
    const f = path.join(d, 'push.mp4');
    run(['-f', 'lavfi', '-i', "color=c=0xf4f1ea:s=640x360:d=1,drawbox=x=200:y=140:w=240:h=80:color=0x161616:t=fill,trim=end_frame=1,loop=loop=-1:size=1,fps=30", '-f', 'lavfi', '-i', 'sine=f=440:r=48000:d=7',
      '-t', '7', '-vf', "zoompan=z='1+0.04*on/210':d=1:s=320x180:fps=30:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'", '-af', 'volume=0.5', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', f]);
    const { j } = chk(d, f, '--lufs', '-24');
    const st = j.issues.filter((i) => i.kind === 'static');
    assert.equal(st.length, 1, JSON.stringify(j.issues));
    assert.equal(st[0].severity, 'warning');
    assert.match(st[0].msg, /near-static for [\d.]+ s from 0(\.\d+)? s/);
  } finally { rm(d); }
});
