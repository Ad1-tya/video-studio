// site-record: the virtual clock shim (run in a vm with fake globals) and the argument rules. No browser here.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { vclock, scrollAt, recordArgs, clipSeconds } from '../site-record.mjs';

/** A fake window: a Date, a performance object and a document whose animations record their currentTime. */
function fakeWindow(anims = []) {
  const win = { Date, performance: { now: () => 123456 }, document: { getAnimations: () => anims } };
  // install exactly as the page gets it: the function's own source, evaluated in the page's global scope
  vm.runInNewContext(`(${vclock})(win, 1700000000000)`, { win });
  return win;
}
const anim = (currentTime) => ({ currentTime, paused: false, pause() { this.paused = true; } });

test('vclock: time moves only on a step; Date and performance.now follow the virtual clock', () => {
  const w = fakeWindow();
  assert.equal(w.performance.now(), 0);
  assert.equal(w.Date.now(), 1700000000000);
  assert.equal(new w.Date().getTime(), 1700000000000);
  assert.equal(new w.Date(2020, 0, 1).getFullYear(), 2020, 'a date with arguments is a normal date');
  w.__vclock.step(1000 / 30);
  assert.ok(Math.abs(w.performance.now() - 33.333) < 0.01);
  assert.ok(Math.abs(w.Date.now() - 1700000000033.333) < 0.01);
  assert.equal(w.__vclock.step(0), w.performance.now(), 'a zero step changes nothing');
});

test('vclock: timers fire in order at their virtual time; intervals repeat; clears work', () => {
  const w = fakeWindow();
  const log = [];
  w.setTimeout(() => log.push(['b', w.performance.now()]), 50);
  w.setTimeout(() => log.push(['a', w.performance.now()]), 20);
  w.setTimeout(() => log.push(['a2', w.performance.now()]), 20);
  const cancelled = w.setTimeout(() => log.push(['never']), 30);
  w.clearTimeout(cancelled);
  const iv = w.setInterval(() => log.push(['tick', w.performance.now()]), 40);
  w.setTimeout((x, y) => log.push(['args', x + y]), 0, 2, 3);
  w.__vclock.step(10);
  assert.deepEqual(log, [['args', 5]], 'a 0 ms timer fires on the next step');
  w.__vclock.step(90);
  assert.deepEqual(log.slice(1), [['a', 20], ['a2', 20], ['tick', 40], ['b', 50], ['tick', 80]]);
  w.clearInterval(iv);
  w.__vclock.step(200);
  assert.equal(log.filter((x) => x[0] === 'tick').length, 2);
  // a timer set inside a timer for a time still inside the step fires in the same step
  w.setTimeout(() => w.setTimeout(() => log.push(['nested', w.performance.now()]), 5), 5);
  w.__vclock.step(20);
  assert.deepEqual(log.at(-1), ['nested', 310]);
  assert.equal(w.__vclock.timers(), 0);
});

test('vclock: requestAnimationFrame runs once per step with the virtual time; cancel works', () => {
  const w = fakeWindow();
  const seen = [];
  const loop = (t) => { seen.push(t); w.requestAnimationFrame(loop); };
  w.requestAnimationFrame(loop);
  const gone = w.requestAnimationFrame(() => seen.push('never'));
  w.cancelAnimationFrame(gone);
  w.__vclock.step(1000 / 30);
  w.__vclock.step(1000 / 30);
  assert.equal(seen.length, 2, 'once per step, never twice in one step');
  assert.ok(Math.abs(seen[1] - 66.667) < 0.01);
  assert.equal(w.__vclock.frames(), 1, 'the loop asked for the next frame');
});

test('vclock: CSS animations are paused and seeked to the clock; load animations start at zero', () => {
  const early = anim(140); // running when the first frame is taken: recorded from its start
  const anims = [early];
  const w = fakeWindow(anims);
  w.__vclock.step(0);
  assert.equal(early.paused, true);
  assert.equal(early.currentTime, 0);
  w.__vclock.step(100);
  assert.equal(early.currentTime, 100);
  const late = anim(30); // a hover transition met later keeps the time it had
  anims.push(late);
  w.__vclock.step(50);
  assert.equal(late.paused, true);
  assert.equal(late.currentTime, 30);
  assert.equal(early.currentTime, 150);
  w.__vclock.step(20);
  assert.equal(late.currentTime, 50);
});

test('vclock: installing twice keeps one clock', () => {
  const w = fakeWindow();
  w.__vclock.step(10);
  vm.runInNewContext(`(${vclock})(win)`, { win: w });
  assert.equal(w.performance.now(), 10);
});

test('scroll: rests, eases down, rests at the bottom', () => {
  assert.equal(scrollAt(0, 4, 2000), 0);
  assert.equal(scrollAt(0.4, 4, 2000), 0);
  assert.equal(scrollAt(3.6, 4, 2000), 2000);
  assert.equal(scrollAt(4, 4, 2000), 2000);
  const mid = scrollAt(2, 4, 2000);
  assert.ok(mid > 900 && mid < 1100);
  let prev = -1;
  for (let t = 0; t <= 4; t += 1 / 30) { const y = scrollAt(t, 4, 2000); assert.ok(y >= prev); prev = y; }
  assert.equal(clipSeconds('scroll', 3), 4);
  assert.equal(clipSeconds('hero', 3), 3);
});

test('site-record arguments: defaults, clips, interact and the limits', () => {
  const o = recordArgs(['https://sprout.app', '--brand-dir', '/b']);
  assert.deepEqual([o.clips, o.seconds, o.fps, o.width, o.height, o.scale, o.budget, o.interact], [['hero', 'scroll'], 3, 30, 1440, 900, 1, 60, null]);
  assert.equal(o.brandDir, '/b');
  const i = recordArgs(['https://sprout.app', '--out', '/o', '--interact', 'click:.pricing button', '--size', '1280x800', '--seconds', '2']);
  assert.deepEqual(i.clips, ['hero', 'scroll', 'interact']);
  assert.deepEqual(i.interact, { kind: 'click', selector: '.pricing button' });
  assert.deepEqual([i.width, i.height, i.seconds], [1280, 800, 2]);
  assert.ok(recordArgs(['file:///tmp/a.html', '--out', '/o']).url.startsWith('file:'));
  for (const [args, re] of [
    [['sprout.app', '--out', '/o'], /give the site's URL/],
    [['https://a.b'], /say where the clips go/],
    [['https://a.b', '--out', '/o', '--clips', 'hero,dance'], /unknown clip "dance"/],
    [['https://a.b', '--out', '/o', '--clips', 'interact'], /needs --interact/],
    [['https://a.b', '--out', '/o', '--interact', 'drag:.x'], /hover:<selector> or click:<selector>/],
    [['https://a.b', '--out', '/o', '--seconds', '30'], /--seconds must be between 1 and 8/],
    [['https://a.b', '--out', '/o', '--size', 'big'], /--size is WIDTHxHEIGHT/],
    [['https://a.b', '--out', '/o', '--speed', '2'], /unknown flag --speed/],
  ]) assert.throws(() => recordArgs(args), re);
});
