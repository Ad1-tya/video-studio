// site-sections: the pure helpers (kind guess, ids, numbering, path rewriting). No browser here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { kindFor, sectionId, pageSlug, nextNumber, wordCount, absolutize, prefixed, listOf, mergeSections, notesFor } from '../site-sections.mjs';
import { tmpDir, rm } from './helpers.mjs';

test('kindFor: the first section is the hero, a footer is a footer, appended pages have no hero', () => {
  assert.equal(kindFor({ n: 1, heading: 'Anything', tag: 'section' }), 'hero');
  assert.equal(kindFor({ n: 5, heading: 'Contact', tag: 'footer' }), 'footer');
  assert.equal(kindFor({ n: 9, heading: 'Our work', tag: 'section', allowHero: false }), 'proof');
  assert.equal(kindFor({ n: 9, heading: 'Welcome', tag: 'section', allowHero: false }), 'other');
});

test('kindFor: quotes, steps, prices, logos, problem, features', () => {
  assert.equal(kindFor({ n: 4, heading: 'What our clients say', counts: { quotes: 3 } }), 'testimonials');
  assert.equal(kindFor({ n: 4, heading: 'Loved by founders', counts: {} }), 'testimonials');
  assert.equal(kindFor({ n: 3, heading: 'How it works', counts: { steps: 3 } }), 'process');
  assert.equal(kindFor({ n: 3, heading: 'Three easy things', counts: { steps: 4 } }), 'process');
  assert.equal(kindFor({ n: 5, heading: 'Simple plans', text: '$29 per month $99 per month', counts: { prices: 2 } }), 'pricing');
  assert.equal(kindFor({ n: 2, heading: 'Trusted by teams', text: 'a b c', counts: { logos: 6 } }), 'logos');
  assert.equal(kindFor({ n: 3, heading: "You're solving the right problem the wrong way.", counts: {} }), 'problem');
  assert.equal(kindFor({ n: 3, heading: 'Introducing Sprout', counts: {} }), 'solution');
  assert.equal(kindFor({ n: 4, heading: 'Pick your entry point', counts: { cards: 4 } }), 'features');
  assert.equal(kindFor({ n: 6, heading: 'Frequently asked questions', counts: {} }), 'faq');
  assert.equal(kindFor({ n: 7, heading: 'Stop planning. Start building.', text: 'Start my project', counts: { last: true, buttons: 1 } }), 'cta');
  assert.equal(kindFor({ n: 7, heading: 'Misc', text: 'x', counts: {} }), 'other');
});

test('sectionId: slug from the id attribute, else the heading, else the kind; page slug for appended pages', () => {
  assert.equal(sectionId(3, { idAttr: 'how-it-works', heading: 'Steps', kind: 'process' }), 's3-how-it-works');
  assert.equal(sectionId(3, { idAttr: 'section-3a9f2c', heading: 'The speed is the system!', kind: 'process' }), 's3-the-speed-is-the-system');
  assert.equal(sectionId(4, { heading: '', kind: 'cta' }), 's4-cta');
  assert.equal(sectionId(9, { heading: 'Case studies', kind: 'proof', pageSlug: 'work' }), 's9-work-case-studies');
  assert.equal(pageSlug('/work/'), 'work');
  assert.equal(pageSlug('/about/team'), 'about-team');
  assert.equal(pageSlug('/'), '');
});

test('append numbering: new sections continue after the ones in the index', () => {
  assert.equal(nextNumber([]), 1);
  assert.equal(nextNumber([{ n: 1 }, { n: 2 }, { n: 8 }]), 9);
});

test('paths: absolutized for the project, prefixed for brand.json, merged under brand.json sections', () => {
  const list = [{ id: 's1-a', text_file: 'sections/s1-a/text.md', shot: 'sections/s1-a/shot.png', source_dir: 'sections/s1-a', images: ['sections/s1-a/assets/x.png'] }];
  assert.equal(absolutize(list, '/b/refs')[0].shot, '/b/refs/sections/s1-a/shot.png');
  assert.deepEqual(absolutize(list, '/b/refs')[0].images, ['/b/refs/sections/s1-a/assets/x.png']);
  assert.equal(prefixed(list, 'refs/')[0].source_dir, 'refs/sections/s1-a');
  assert.deepEqual(listOf({ sections: list }), list);
  assert.deepEqual(listOf(list), list);
  assert.equal(wordCount('# Title here\n\n- one two\nthree'), 5);
  const d = tmpDir('sections-merge');
  try {
    const f = path.join(d, 'brand.json');
    assert.equal(mergeSections(f, list), false);
    fs.writeFileSync(f, JSON.stringify({ name: 'X' }));
    assert.equal(mergeSections(f, list), true);
    assert.deepEqual(JSON.parse(fs.readFileSync(f, 'utf8')), { name: 'X', sections: list });
  } finally { rm(d); }
  assert.match(notesFor({ id: 's1-a', kind: 'hero', heading: 'Hi', size: [1440, 900], ground: '#fff', words: 4, images: [], cards: 0, motion: ['kf-x'], page: '/' }, { fonts: ['Inter 400'] }), /hero section.*1440 x 900.*`kf-x`/);
});
