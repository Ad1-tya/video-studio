import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpDir, rm, run } from './helpers.mjs';
import { probe, ffmpegPath } from '../lib/ffmpeg.mjs';

const script = path.resolve(import.meta.dirname, '..', 'assets.mjs');

test('assets shrinks big images, converts webp, lists sizes', (t) => {
  const d = tmpDir('assets');
  try {
    const pub = path.join(d, 'public');
    fs.mkdirSync(pub);
    run(['-f', 'lavfi', '-i', 'testsrc2=s=3200x1800:d=1', '-frames:v', '1', path.join(pub, 'big.jpg')]);
    run(['-f', 'lavfi', '-i', 'testsrc2=s=400x300:d=1', '-frames:v', '1', path.join(pub, 'small.png')]);
    let haveWebp = true;
    try { run(['-f', 'lavfi', '-i', 'testsrc2=s=400x300:d=1', '-frames:v', '1', path.join(pub, 'w.webp')]); } catch { haveWebp = false; }
    run(['-f', 'lavfi', '-i', 'sine=d=1', path.join(pub, 'a.wav')]);
    const r = spawnSync('node', [script, d], { encoding: 'utf8' });
    assert.match(r.stdout, /^ok assets: \d+ files/, r.stdout + r.stderr);
    const info = probe(path.join(pub, 'big.jpg'));
    assert.equal(Math.max(info.width, info.height), 2400);
    const list = JSON.parse(fs.readFileSync(path.join(d, 'assets.json'), 'utf8')).files;
    assert.equal(list.find((x) => x.file === 'big.jpg').resized_from, '3200x1800');
    assert.equal(list.find((x) => x.file === 'small.png').width, 400);
    assert.equal(list.find((x) => x.file === 'a.wav').kind, 'audio');
    if (haveWebp) assert.ok(fs.existsSync(path.join(pub, 'w.png')));
    else t.diagnostic('this ffmpeg has no webp encoder, conversion not tested');
  } finally { rm(d); }
});

test('assets creates public/ and copies the brand folder with brand.json paths', () => {
  const root = tmpDir('assetsroot');
  try {
    const bdir = path.join(root, 'brands', 'acme');
    const P = path.join(root, 'Projects', 'launch');
    fs.mkdirSync(path.join(bdir, 'logos'), { recursive: true });
    fs.mkdirSync(path.join(bdir, 'fonts'), { recursive: true });
    fs.mkdirSync(path.join(bdir, 'shapes'), { recursive: true });
    fs.writeFileSync(path.join(bdir, 'logos', 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"/>');
    fs.writeFileSync(path.join(bdir, 'fonts', 'Acme.woff2'), 'font');
    fs.writeFileSync(path.join(bdir, 'shapes', 'arc.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"/>');
    // screenshots in a folder brand.json doesn't list, one in a nested key, and a top-level file it names
    fs.mkdirSync(path.join(bdir, 'img'), { recursive: true });
    fs.writeFileSync(path.join(bdir, 'img', 'dashboard.png'), 'png');
    fs.mkdirSync(path.join(bdir, 'refs'), { recursive: true });
    fs.writeFileSync(path.join(bdir, 'refs', 'guide.pdf'), 'pdf');
    fs.writeFileSync(path.join(bdir, 'mark.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"/>');
    const brand = { name: 'Acme', slug: 'acme', logos: [{ file: 'logos/logo.svg' }], fonts: [{ family: 'Acme', file: 'fonts/Acme.woff2' }, { family: 'Gone', file: 'fonts/Gone.woff2' }], motion_tokens: { shapes: ['shapes/arc.svg'] }, ui: { screens: [{ file: 'mark.svg', label: 'the mark' }] }, url: 'acme.com' };
    fs.writeFileSync(path.join(bdir, 'brand.json'), JSON.stringify(brand));
    fs.mkdirSync(P, { recursive: true });
    fs.writeFileSync(path.join(P, 'brand.json'), JSON.stringify(brand));
    const r = spawnSync('node', [script, P], { encoding: 'utf8' });
    assert.match(r.stdout, /^ok assets: .*5 brand files copied, 1 brand files missing: fonts\/Gone.woff2/, r.stdout + r.stderr);
    for (const f of ['logos/logo.svg', 'fonts/Acme.woff2', 'shapes/arc.svg', 'img/dashboard.png', 'mark.svg']) assert.ok(fs.existsSync(path.join(P, 'public', f)), f);
    assert.ok(!fs.existsSync(path.join(P, 'public', 'refs')), 'refs/ is not copied');
    const j = JSON.parse(fs.readFileSync(path.join(P, 'assets.json'), 'utf8'));
    assert.deepEqual(j.brand.missing, ['fonts/Gone.woff2']);
    assert.match(spawnSync('node', [script, P], { encoding: 'utf8' }).stdout, /0 brand files copied/, 'second run copies nothing');
  } finally { rm(root); }
});

test('assets copies the site sections into public/sections and writes sections.json', () => {
  const root = tmpDir('assets-sections');
  try {
    const bdir = path.join(root, 'brands', 'acme'), P = path.join(root, 'Projects', 'launch');
    const sec = path.join(bdir, 'refs', 'sections', 's2-problem');
    fs.mkdirSync(path.join(sec, 'assets'), { recursive: true });
    fs.mkdirSync(P, { recursive: true });
    run(['-f', 'lavfi', '-i', 'testsrc2=s=400x300:d=1', '-frames:v', '1', path.join(sec, 'shot.png')]);
    fs.writeFileSync(path.join(sec, 'assets', 'thinker.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"/>');
    fs.writeFileSync(path.join(sec, 'text.md'), '## Problem\n');
    fs.mkdirSync(path.join(bdir, 'recordings'), { recursive: true });
    fs.writeFileSync(path.join(bdir, 'recordings', 's2-problem.mp4'), 'x');
    fs.writeFileSync(path.join(bdir, 'refs', 'sections', 'index.json'), JSON.stringify([{ id: 's2-problem', n: 2, kind: 'problem', heading: 'Problem', words: 1, text_file: 'sections/s2-problem/text.md', shot: 'sections/s2-problem/shot.png', source_dir: 'sections/s2-problem', images: ['sections/s2-problem/assets/thinker.svg'], clip: null }]));
    const brand = { name: 'Acme', slug: 'acme' };
    fs.writeFileSync(path.join(bdir, 'brand.json'), JSON.stringify(brand));
    fs.writeFileSync(path.join(P, 'brand.json'), JSON.stringify(brand));
    const r = spawnSync('node', [script, P], { encoding: 'utf8' });
    assert.match(r.stdout, /^ok assets: .*1 site sections/, r.stdout + r.stderr);
    assert.ok(fs.existsSync(path.join(P, 'public', 'sections', 's2-problem.png')));
    assert.ok(fs.existsSync(path.join(P, 'public', 'sections', 's2-problem', 'thinker.svg')));
    const j = JSON.parse(fs.readFileSync(path.join(P, 'sections.json'), 'utf8'))[0];
    assert.equal(j.shot, 'sections/s2-problem.png');
    assert.deepEqual(j.images, ['sections/s2-problem/thinker.svg']);
    assert.equal(j.clip, 'recordings/s2-problem.mp4');
    assert.equal(j.source_dir, path.join(sec));
    assert.equal(j.text_file, path.join(sec, 'text.md'));
  } finally { rm(root); }
});
