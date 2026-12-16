// Shared bits for the studio pages.
export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else if (k.startsWith("on")) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "html") el.innerHTML = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}

export async function getData() {
  const r = await fetch("/data");
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export async function submit(body) {
  const r = await fetch("/api/submit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export const fileUrl = (p) => `/file?p=${encodeURIComponent(p)}`;

export function fmt(t, precise = true) {
  if (t == null || Number.isNaN(t)) return "0:00";
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return precise ? `${m}:${s.toFixed(1).padStart(4, "0")}` : `${m}:${String(Math.floor(s)).padStart(2, "0")}`;
}

export function themeToggle() {
  const label = () => (document.documentElement.dataset.theme === "paper" ? "Night" : "Paper");
  const b = h("button", { class: "btn small", type: "button" }, label());
  b.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "paper" ? "night" : "paper";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("studio-theme", next); } catch {}
    b.textContent = label();
  });
  return b;
}

export function bar(left, ...right) {
  return h("header", { class: "bar" }, h("div", { class: "left" }, left), h("div", { class: "row" }, ...right, themeToggle()));
}

export function toast(msg) {
  let t = $(".toast");
  if (!t) document.body.append((t = h("div", { class: "toast", role: "status" })));
  t.textContent = msg;
  t.classList.add("on");
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove("on"), 1800);
}

export function sentScreen(title, line, copyText) {
  const app = $("#app");
  app.replaceChildren(
    h("main", { class: "done" },
      h("div", { class: "stack" },
        h("h1", { class: "type-display" }, title),
        h("p", { class: "type-lead" }, line),
        copyText ? h("button", { class: "btn", onclick: async () => { await navigator.clipboard.writeText(copyText); toast("Copied"); } }, "Copy as text") : null,
      ),
    ),
  );
}

export function fail(e) {
  $("#app").replaceChildren(h("main", { class: "error" }, h("p", { class: "type-lead" }, String(e.message || e))));
}

export function chips(options, { multi = false, value = multi ? [] : "" } = {}) {
  let state = multi ? [...value] : value;
  const wrap = h("div", { class: "chips", role: "group" });
  const render = () => {
    wrap.replaceChildren(...options.map(([v, label]) => {
      const on = multi ? state.includes(v) : state === v;
      return h("button", {
        class: "chip", type: "button", "aria-pressed": String(on),
        onclick: () => { state = multi ? (on ? state.filter((x) => x !== v) : [...state, v]) : on ? "" : v; render(); },
      }, label);
    }));
  };
  render();
  wrap.get = () => state;
  return wrap;
}
