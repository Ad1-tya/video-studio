// Build a HyperFrames project from a video.json (the same file the Remotion engine renders).
//   buildHf(video, { publicDir, dir }) -> { warnings, seconds, files }
// Writes <dir>/index.html (scene hosts, captions host, grain), <dir>/compositions/s<i>.html (one per scene, with its own
// GSAP timeline, entry and exit transition), <dir>/compositions/captions.html, and links <dir>/assets -> publicDir.
// Times in video.json are frames; HyperFrames gets seconds. Every size goes through unit = min(w,h)/1080, so a preview
// is the same composition authored at 720p.
//
// Kit (lib/): brand.mjs (port of the Remotion brand resolver), core.mjs (layout, motion tokens, GSAP code builder,
// text rules), pieces.mjs (type reveals, number, shapes, drop and settle, shape pile/swap, device frames, team grid,
// logo build, end card), people.mjs (presenter cut-out, rings, face window, karaoke captions, signature wipe, UI cards),
// transitions.mjs (cut, match-cut, over, wipe linear/torn/radial/iris/shape, push, soft-push, mask-reveal, morph),
// scenes.mjs (the scene ids of all six templates). Unknown scene, transition and reveal ids map to the nearest
// supported one and are listed in the returned warnings; nothing throws for an unknown id. Grain is the Remotion
// engine's stepped tile (the registry's grain-overlay loops a CSS animation, which a seeked render can't rely on).
import fs from 'node:fs';
import path from 'node:path';
import { makeBrand } from './lib/brand.mjs';
import { makeLayout, makeMotion, TL, RUNTIME, ids, el, css, textCleaner } from './lib/core.mjs';
import { readSvg, grainUri } from './lib/svg.mjs';
import { overlapOf, inTransition, outTransition } from './lib/transitions.mjs';
import { buildScene } from './lib/scenes.mjs';
import { karaoke } from './lib/people.mjs';

export const GSAP_URL = 'https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js';

export function buildHf(video, { publicDir, dir }) {
  const warnings = [];
  const seen = new Set();
  const warn = (msg) => {
    if (!seen.has(msg)) {
      seen.add(msg);
      warnings.push(msg);
    }
  };
  const fps = video.fps ?? 30;
  const W = video.width ?? 1920, H = video.height ?? 1080;
  const b = makeBrand(video.brand ?? {});
  const L = makeLayout(W, H, b);
  const m = makeMotion(b, fps);
  const scenes = [...(video.scenes ?? [])].sort((a, c) => a.from - c.from);
  const total = video.duration ?? Math.max(...scenes.map((s) => s.from + s.dur), fps);
  const grid = video.beats ?? {};
  const src = (p) => (!p ? '' : /^(https?:|data:)/.test(p) ? p : 'assets/' + String(p).replace(/^\/?public\//, '').replace(/^\//, ''));
  const svg = (p) => (p ? readSvg(publicDir, p) : null);

  fs.mkdirSync(path.join(dir, 'compositions'), { recursive: true });
  const link = path.join(dir, 'assets');
  try { fs.rmSync(link, { recursive: true, force: true }); } catch {}
  fs.symlinkSync(publicDir, link, process.platform === 'win32' ? 'junction' : 'dir');

  // fonts: @font-face for every brand font shipped as a file (needed in every composition file)
  const fontCss = (b.fonts ?? []).filter((f) => f.file).map((f) => `@font-face{font-family:'${f.family}';src:url('${src(f.file)}');font-weight:100 900;font-style:normal;}`).join('');
  const sceneFile = (cid, body, code) => `<template>
<style>${fontCss}#root{position:absolute;inset:0;overflow:hidden}#root img{max-width:none}</style>
<div id="root" data-composition-id="${cid}" data-width="${W}" data-height="${H}">
${body}
</div>
<script>(function(){${RUNTIME}
var tl=gsap.timeline({paused:true});
${code}
window.__timelines["${cid}"]=tl;})();</script>
</template>
`;
  const beatFor = (from) => {
    const loc = (a) => (a ?? []).map((f) => f - from);
    const beats = loc(grid.beats);
    const all = grid.beats ?? [];
    const period = all.length > 1 ? (all[all.length - 1] - all[0]) / (all.length - 1) : 15;
    return { beats, all: beats, bars: loc(grid.bars), period, has: all.length > 0, between: (a, z) => beats.filter((x) => x >= a - 0.01 && x < z) };
  };
  const rules = video.text ?? {};
  const clean = textCleaner(rules);
  const ctx = (i, sc) => ({ b, L, m, tl: new TL(fps, m), id: ids(`s${i}`), sc, beat: beatFor(sc.from), src, svg, warn, fps, rules, clean });

  const hosts = [];
  const lanes = [];
  scenes.forEach((spec, i) => {
    const next = scenes[i + 1];
    const tail = next ? overlapOf(next.in, warn) : 0;
    const span = Math.max(1, spec.dur + tail);
    const enter = overlapOf(spec.in, warn) || (spec.in?.type === 'match-cut' ? spec.in.dur ?? 0 : 0);
    const cid = `s${i}`;
    const c = ctx(i, { id: spec.id, from: spec.from, dur: spec.dur, enter, span });
    const label = `scene ${spec.id} (${spec.scene})`;
    let content;
    try {
      content = buildScene(c, spec, video.template);
    } catch (e) {
      warn(`${label}: could not be drawn (${String(e.message).split('\n')[0]}), shown as a plain frame`);
      content = el('div', { style: { position: 'absolute', inset: 0, background: b.bg() } });
    }
    const push = spec.camera?.push ?? 1;
    if (push !== 1) c.tl.ft(`#${cid}-cam`, { scale: 1 }, { scale: push }, 0, spec.dur, 'none');
    const look = i > 0 ? inTransition(c, `#${cid}-in`, spec.in) : { overlay: '' };
    if (next) outTransition(c, `#${cid}-out`, next.in, spec.dur);
    const body = el('div', { id: `${cid}-out`, style: { position: 'absolute', inset: 0 } },
      el('div', { id: `${cid}-in`, style: { position: 'absolute', inset: 0, ...(look.style ?? {}) } },
        el('div', { id: `${cid}-cam`, style: { position: 'absolute', inset: 0 } }, content))) + (look.overlay ?? '');
    fs.writeFileSync(path.join(dir, 'compositions', `${cid}.html`), sceneFile(cid, body, c.tl.code()));
    // Studio lanes: scenes that overlap during a transition take the next lane
    let lane = 0;
    while ((lanes[lane] ?? -1) > spec.from) lane++;
    lanes[lane] = spec.from + span;
    hosts.push(el('div', {
      id: cid, 'data-composition-id': cid, 'data-composition-src': `compositions/${cid}.html`, 'data-start': (spec.from / fps).toFixed(4), 'data-duration': (span / fps).toFixed(4),
      'data-track-index': String(1 + lane), 'data-track-kind': 'graphics', 'data-width': W, 'data-height': H, style: { zIndex: i + 1 },
    }));
  });

  // captions: one layer over the whole video, from the first scene that carries caption words
  const capScene = scenes.find((s) => s.props?.captions?.words?.length);
  if (capScene) {
    const c = ctx('c', { id: 'captions', from: 0, dur: total, enter: 0, span: total });
    // As in the Remotion engine, captions belong to the scenes that carry them: hidden while a scene without captions
    // is on top, and while a signature wipe is still covering its scene.
    const gate = scenes.map((s) => {
      const on = !!s.props?.captions?.words?.length;
      const d = s.props?.wipe ? s.props.wipe.dur ?? Math.round(m.ms(620)) : 0;
      return { from: s.from, show: on ? s.from + d : null };
    });
    const capBody = karaoke(c, capScene.props.captions);
    const gid = 'captions-gate';
    let shown = true;
    gate.forEach((g) => {
      if (g.show == null) { if (shown) c.tl.set('#' + gid, { opacity: 0 }, g.from); shown = false; return; }
      if (g.show > g.from && shown) c.tl.set('#' + gid, { opacity: 0 }, g.from);
      c.tl.set('#' + gid, { opacity: 1 }, g.show);
      shown = true;
    });
    const body = el('div', { id: gid, style: { position: 'absolute', inset: 0 } }, capBody);
    fs.writeFileSync(path.join(dir, 'compositions', 'captions.html'), sceneFile('captions', body, c.tl.code()));
    hosts.push(el('div', { id: 'captions', 'data-composition-id': 'captions', 'data-composition-src': 'compositions/captions.html', 'data-start': '0', 'data-duration': (total / fps).toFixed(4), 'data-track-index': String(lanes.length + 1), 'data-track-kind': 'captions', 'data-width': W, 'data-height': H, style: { zIndex: 900 } }));
  }

  // texture: grain only when the brand asks for it (texture grain | paper | noise), stepped every 2 frames like Remotion's
  const tex = b.tokens.texture;
  let grain = '', grainJs = '';
  if (['grain', 'paper', 'noise'].includes(tex)) {
    grain = el('div', { id: 'vk-grain', style: { position: 'absolute', inset: 0, zIndex: 950, pointerEvents: 'none', backgroundImage: `url("${grainUri()}")`, backgroundSize: '256px 256px', mixBlendMode: 'overlay', opacity: b.tokens.grain ?? 0.06 } });
    grainJs = `(function(){var g=document.getElementById("vk-grain");var o={f:0};function u(){var k=Math.floor(o.f/2);g.style.backgroundPosition=((k*173)%256)+"px "+((k*311)%256)+"px";}tl.fromTo(o,{f:0},{f:${total},duration:${(total / fps).toFixed(4)},ease:"none",onUpdate:u},0);u();})();`;
  }

  const seconds = total / fps;
  const index = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=${W}, height=${H}" />
<script src="${GSAP_URL}"></script>
<style>${fontCss}*{margin:0;padding:0;box-sizing:border-box}html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;background:${b.bg()}}#main{position:relative;width:100%;height:100%;overflow:hidden}#vk-bg{position:absolute;inset:0;background:${b.bg()}}</style>
</head>
<body>
<div id="main" data-composition-id="main" data-start="0" data-duration="${seconds.toFixed(4)}" data-width="${W}" data-height="${H}" data-fps="${fps}">
<div id="vk-bg"></div>
${hosts.join('\n')}
${grain}
</div>
<script>var tl=gsap.timeline({paused:true});${grainJs}window.__timelines["main"]=tl;</script>
</body>
</html>
`;
  fs.writeFileSync(path.join(dir, 'index.html'), index);
  fs.writeFileSync(path.join(dir, 'hyperframes.json'), JSON.stringify({ paths: { blocks: 'compositions', components: 'compositions/components', assets: 'assets' }, media: { autoProxy: true } }, null, 2) + '\n');
  return { warnings, seconds, scenes: scenes.length, captions: !!capScene, css };
}
