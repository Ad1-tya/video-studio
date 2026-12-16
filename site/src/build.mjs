// Builds site/index.html: one file, every page a hash route (#storyboard, #launch-video ...).
// Run: node site/src/build.mjs
import { writeFileSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { nav, pages, INSTALL, REPO } from "./pages.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const link = (href) => (/^[\w-]+\.html$/.test(href) ? "#" + href.replace(".html", "") : href);
const inline = (s) =>
  esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, t, h) => {
      const u = link(h.replace(/&amp;/g, "&"));
      return `<a href="${u}"${u.startsWith("http") ? ' target="_blank" rel="noopener"' : ""}>${t}</a>`;
    });

const codeBlock = (lang, code) =>
  `<div class="code"><pre><code>${esc(code)}</code></pre><button class="copy" type="button" data-copy="${esc(code)}">Copy</button></div>`;

function md(src) {
  const L = src.replace(/^\n+|\n+$/g, "").split("\n");
  let out = "", i = 0;
  while (i < L.length) {
    const l = L[i];
    if (!l.trim()) { i++; continue; }
    let m;
    if ((m = l.match(/^!\[([^\]]*)\]\(([^ )]+)(?: "([^"]*)")?\)$/))) {
      out += `<figure><img src="${esc(m[2])}" alt="${esc(m[1])}" loading="lazy">${m[3] ? `<figcaption>${esc(m[3])}</figcaption>` : ""}</figure>`;
      i++; continue;
    }
    if (/^::: step /.test(l)) {
      let items = "";
      while (i < L.length && (m = L[i].match(/^::: step (\d+) (\S+) \| (.+)$/))) {
        const body = []; i++;
        while (i < L.length && L[i] !== ":::") body.push(L[i++]);
        i++;
        while (i < L.length && !L[i].trim()) i++;
        items += `<li class="step" id="step-${m[1]}"><div class="clip"><span class="n">${m[1]}</span><a href="#${m[2].slice(1)}" class="sk">${m[2]}</a></div><div class="sb"><h3>${inline(m[3])}</h3>${md(body.join("\n"))}</div></li>`;
      }
      out += `<ol class="steps">${items}</ol>`;
      continue;
    }
    if (l.startsWith("```")) {
      const lang = l.slice(3), body = []; i++;
      while (i < L.length && !L[i].startsWith("```")) body.push(L[i++]);
      i++; out += codeBlock(lang, body.join("\n")); continue;
    }
    if ((m = l.match(/^(#{2,3}) (.+)/))) { const t = m[2]; out += `<h${m[1].length} id="${t.toLowerCase().replace(/[^\w]+/g, "-")}">${inline(t)}</h${m[1].length}>`; i++; continue; }
    if (l.startsWith("|")) {
      const rows = []; while (i < L.length && L[i].startsWith("|")) rows.push(L[i++]);
      const cells = (r) => r.split("|").slice(1, -1).map((c) => c.trim());
      const head = cells(rows[0]);
      out += `<div class="scroll"><table class="stack"><thead><tr>${head.map((h) => `<th>${inline(h)}</th>`).join("")}</tr></thead><tbody>${rows.slice(2).map((r) => `<tr>${cells(r).map((c, k) => `<td data-l="${esc(head[k])}">${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
      continue;
    }
    if ((m = l.match(/^(- |\d+\. )/))) {
      const ord = /\d/.test(m[1]), items = [];
      while (i < L.length && /^(- |\d+\. |  \S)/.test(L[i])) {
        if (/^  \S/.test(L[i])) items[items.length - 1] += " " + L[i].trim(); else items.push(L[i].replace(/^(- |\d+\. )/, ""));
        i++;
      }
      out += `<${ord ? "ol" : "ul"}>${items.map((t) => `<li>${inline(t)}</li>`).join("")}</${ord ? "ol" : "ul"}>`;
      continue;
    }
    const p = []; while (i < L.length && L[i].trim() && !/^(#|```|\||- |\d+\. |:::)/.test(L[i])) p.push(L[i++]);
    out += `<p>${inline(p.join(" "))}</p>`;
  }
  return out;
}

const order = nav.flatMap(([, ids]) => ids);
const label = (id) => pages[id].skill || pages[id].title;

function strip(p) {
  if (!p.workflow) return "";
  const steps = [...p.body.matchAll(/^::: step (\d+) (\S+) \| (.+)$/gm)];
  return `<figure class="strip" aria-label="Steps in this workflow"><div class="ruler"></div><div class="track">${steps
    .map((s) => `<a class="tclip" href="#step-${s[1]}" data-step="${s[1]}"><span>${s[1]}</span>${esc(s[2])}</a>`)
    .join("")}</div><div class="head"></div></figure>`;
}

function section(id) {
  const p = pages[id], k = order.indexOf(id);
  const prev = order[k - 1], next = order[k + 1];
  const wf = p.workflow
    ? `<div class="install">${codeBlock("", INSTALL)}</div><h2 id="when">When to use it</h2><p>${inline(p.when)}</p><h2 id="the-prompt">The whole thing in one prompt</h2>${codeBlock("", p.chain)}<h2 id="steps">Steps</h2>`
    : p.skill ? `<div class="install">${codeBlock("", INSTALL)}</div>` : "";
  return `<article id="p-${id}" data-id="${id}" hidden>
<header class="ph"><p class="crumb">${esc(nav.find(([, ids]) => ids.includes(id))[0])}</p><h1>${esc(p.title)}</h1><p class="lead">${inline(p.lead)}</p>
<button class="copypage" type="button" data-page="${id}">Copy page</button></header>
${id === "index" ? overviewPicture() : strip(p)}
${wf}${md(p.body)}
<nav class="pn">${prev ? `<a href="#${prev}"><small>Previous</small>${esc(label(prev))}</a>` : "<span></span>"}${next ? `<a class="nx" href="#${next}"><small>Next</small>${esc(label(next))}</a>` : ""}</nav>
</article>`;
}

function overviewPicture() {
  // The flow drawn as an editing timeline: four tracks, clips in order, a playhead.
  const clips = [
    ["U1", 1, 14, "/start", "build"],
    ["U1", 85, 14, "/feedback", "check"],
    ["V1", 1, 14, "/brand", "story"],
    ["V1", 16, 22, "/storyboard", "story"],
    ["V1", 39, 13, "/inspo", "look"],
    ["V1", 53, 30, "/make-video", "build"],
    ["A1", 39, 44, "/music", "sound"],
    ["T1", 1, 14, "/taste", "taste"],
    ["T1", 66, 17, "/learn-taste", "taste"],
    ["T1", 85, 14, "/review", "check"],
  ];
  return `<figure class="tl" aria-label="The video-studio flow drawn as an editing timeline"><div class="tlin">
<div class="tc">${[0, 5, 10, 15, 20, 25, 30].map((s) => `<span style="left:${(s / 30) * 100}%">0:${String(s).padStart(2, "0")}</span>`).join("")}</div>
${["U1", "V1", "A1", "T1"].map((t) => `<div class="row"><b>${{ U1: "You", V1: "Picture", A1: "Sound", T1: "Taste" }[t]}</b><div class="lane">${clips
    .filter((c) => c[0] === t)
    .map((c) => `<a class="c ${c[4]}" href="#${c[3].slice(1)}" style="left:${c[1]}%;width:${c[2]}%"><span>${c[3]}</span></a>`)
    .join("")}</div></div>`).join("")}
<div class="ph2" aria-hidden="true"></div></div>
<figcaption>Read left to right. Your feedback at the end becomes the taste the next video starts with.</figcaption></figure>`;
}

const sidebar = nav
  .map(([g, ids]) => `<p class="g">${esc(g)}</p>${ids.map((id) => `<a href="#${id}" data-id="${id}">${esc(pages[id].title)}${pages[id].skill ? ` <code>${esc(pages[id].skill)}</code>` : ""}</a>`).join("")}`)
  .join("");

const raw = Object.fromEntries(Object.entries(pages).map(([id, p]) => [id, `# ${p.title}\n\n${p.lead}\n${p.when ? `\n## When to use it\n\n${p.when}\n` : ""}${p.chain ? `\n## The whole thing in one prompt\n\n${p.chain}\n` : ""}\n${p.body.replace(/^::: step (\d+) (\S+) \| (.+)$/gm, "### $1 $2: $3").replace(/^:::$/gm, "").trim()}\n`]));

const css = readFileSync(join(here, "style.css"), "utf8");
const js = readFileSync(join(here, "app.js"), "utf8");

const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>video-studio docs</title>
<meta name="claude:search" content="Documentation site for video-studio, a set of Claude Code skills for making short videos: storyboard, inspiration, music, build, review and a taste file that learns from feedback. A sidebar of skills and step-by-step workflow pages with copyable prompts, in a clean docs layout with an editing-timeline illustration. Similar to a developer docs site or skills handbook.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@500;600;700&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>${css}</style></head><body>
<header class="top"><button class="menu" type="button" aria-label="Open navigation" aria-expanded="false">Menu</button><a class="brand" href="#index"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M10 9.2v5.6l5-2.8z"/></svg>video-studio</a>
<a class="gh" href="https://github.com/${REPO}" target="_blank" rel="noopener">GitHub</a></header>
<div class="wrap"><aside class="side" id="side">${sidebar}</aside>
<main id="main">${order.map(section).join("\n")}</main>
<aside class="toc" id="toc" aria-label="On this page"></aside></div>
<script id="raw" type="application/json">${JSON.stringify(raw).replace(/</g, "\\u003c")}</script>
<script>${js}</script></body></html>`;
writeFileSync(join(here, "..", "index.html"), html);
console.log("site/index.html", (html.length / 1024).toFixed(1) + " KB");
