// The studio page: one page that stays open for the whole video.
// A step rail on top, live activity in the bar, a banner when Claude needs you in chat, and the page for the step.
import { h, $, themeToggle, toast, quiet, loadBrandFonts } from "./common.js";
import { connect, STEPS, currentStep, chatWait, running, ago, answer, quietEvent } from "./live.js";
import { mountBrief } from "./page-brief.js";
import { mountBrand } from "./page-brand.js";
import { mountPreview } from "./page-preview.js";
import { mountFeedbackStep } from "./page-feedback.js";
import { mountFinal } from "./page-final.js";

const MOUNT = { brief: mountBrief, brand: mountBrand, preview: mountPreview, feedback: mountFeedbackStep, final: mountFinal };
const ORDER = STEPS.map((s) => s.id);

let snap = null;
let events = [];
let shown = null; // { id, readOnly, view }
let follow = null; // the step the page should be on
let connected = true;

const app = $("#app");
const activity = h("div", { class: "activity", role: "status", "aria-live": "polite" }, h("span", { class: "dot", "aria-hidden": "true" }), h("span", { class: "activity-msg" }, "Connecting"), h("span", { class: "activity-age" }));
let asked = false; // a question of Claude's is open: the tab title gets a dot
const title = { textContent: "" }; // the project title only names the browser tab
const rail = h("nav", { class: "rail", "aria-label": "Steps" });
const bannerMsg = h("p", { class: "banner-msg" });
let bannerClosedAt = 0; // the prompt (by its time) the user closed; a new prompt shows again
let bannerWait = null;
const closeBanner = () => { if (bannerWait) bannerClosedAt = bannerWait.t; banner.hidden = true; };
const banner = h("div", { class: "banner", role: "alert", hidden: true },
  h("div", { class: "banner-inner" },
    h("div", { class: "banner-text" },
      h("p", { class: "banner-title" }, "Waiting for you in Claude"),
      bannerMsg),
    h("button", { class: "banner-close", type: "button", "aria-label": "Close", onclick: closeBanner }, "×")));
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !banner.hidden) closeBanner(); });
const view = h("main", { class: "view", id: "view", tabindex: "-1" });
const readBar = h("div", { class: "readonly-bar", hidden: true });

app.replaceChildren(h("div", { class: "studio" },
  h("header", { class: "bar" }, rail, h("div", { class: "bar-right" }, activity, themeToggle())),
  banner, readBar, view, pageAddress()));

const setTitle = () => { document.title = `${asked ? "● " : ""}${title.textContent || "Studio"} · Studio`; };

/* ---------- a short name for the bar: "Preamb launch", not the first 80 characters of the brief */
export function shortTitle(s) {
  const fits = (t) => t && t.length <= 40 ? t : null;
  const b = s.brief || {};
  const human = (x) => String(x || "").replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim();
  const derived = () => {
    const text = `${b.what || ""} ${b.title || ""}`;
    const site = text.match(/(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+)\.[a-z]{2,}/i)?.[1];
    const name = (s.brand?.name && !/^(brand|untitled)$/i.test(s.brand.name) ? s.brand.name : null) || (site ? human(site) : null);
    if (!name) return null;
    const kind = (b.type || text.match(/\b(launch|teaser|explainer|reel|promo|trailer|testimonial|feature)\b/i)?.[1] || "video").toLowerCase().replace("-", " ");
    return `${name} ${kind}`;
  };
  return fits(b.title) || fits(s.script?.title) || derived() || human(s.slug) || "Studio";
}

/* ---------- the page's own address, so it can be opened again after closing it */
function pageAddress() {
  const url = `${location.origin}/`;
  const copy = h("button", { class: "quiet", type: "button", onclick: async () => { try { await navigator.clipboard.writeText(url); toast("Address copied"); } catch { toast(url); } } }, "Copy");
  return h("footer", { class: "studio-foot" }, h("span", { class: "hint" }, "Open this page again at"), h("code", { class: "addr" }, url), copy);
}

/* ---------- step rail */
function drawRail() {
  const cur = ORDER.indexOf(follow);
  rail.replaceChildren(h("ol", {}, ...STEPS.map((s, i) => {
    const state = i < cur ? "is-done" : i === cur ? "is-now" : "is-next";
    const on = shown?.id === s.id;
    const b = h("button", {
      type: "button", class: `rail-step ${state}${on ? " on" : ""}`,
      "aria-current": on ? "step" : null, disabled: state === "is-next",
      "aria-label": `${i + 1}. ${s.label}${state === "is-done" ? ", done, open to look back" : state === "is-now" ? ", current step" : ", not open yet"}`,
      onclick: () => show(s.id),
    }, h("span", { class: "rail-n", "aria-hidden": "true" }, h("span", { class: "cap" }, state === "is-done" ? "✓" : String(i + 1))), h("span", { class: "rail-label" }, s.label));
    return h("li", {}, b);
  })));
}

/* ---------- the page for a step */
function show(id, { focus = true, force = false } = {}) {
  const readOnly = ORDER.indexOf(id) < ORDER.indexOf(follow);
  if (!force && shown?.id === id && shown.readOnly === readOnly) return;
  shown?.view?.destroy?.();
  const el = h("div", { class: `step step-${id}` });
  view.replaceChildren(el);
  view.classList.toggle("full", id === "feedback" && !readOnly);
  view.scrollTop = 0;
  const ctx = {
    snap, events, readOnly,
    send: async (page, body) => {
      await answer(page, body);
    },
    useChat: async (page) => {
      await answer(page, { mode: "chat" });
      toast("Claude will ask you in chat instead");
    },
  };
  // "Use chat instead" was pressed for this step: say so, and offer the page again.
  const a = snap.answers?.[id];
  const inChat = !readOnly && a?.mode === "chat" && !pageAgain.has(id) && Date.parse(a.at) >= (Date.parse(snap.state?.updated) || 0);
  shown = { id, readOnly, view: inChat ? chatNotice(el, id) : MOUNT[id](el, ctx) };
  readBar.hidden = !readOnly;
  if (readOnly) readBar.replaceChildren(h("p", {}, `${STEPS.find((s) => s.id === id).label} is done.${snap.answers?.[id] ? " This is what you sent." : ""}`), quiet(`Back to ${STEPS.find((s) => s.id === follow).label}`, () => show(follow)));
  drawRail();
  if (focus) view.focus({ preventScroll: true });
}

const pageAgain = new Set();
let lastChatKey = "";
function chatNotice(el, id) {
  el.replaceChildren(h("div", { class: "page narrow" }, h("div", { class: "head" },
    h("h1", { class: "type-display" }, "Answering in chat"),
    h("p", { class: "type-lead" }, "Claude asks the questions for this step in the Claude window. This page keeps showing what's happening."),
    h("div", {}, quiet("Use this page instead", () => { pageAgain.add(id); show(id, { force: true }); })))));
  return {};
}

/* ---------- live activity, banner, quiet check */
function drawActivity() {
  const msg = activity.querySelector(".activity-msg");
  const age = activity.querySelector(".activity-age");
  if (!connected) { activity.className = "activity lost"; msg.textContent = "Reconnecting to the studio"; age.textContent = ""; activity.title = msg.textContent; return; }
  const run = running(events);
  activity.className = `activity${run ? " busy" : ""}`;
  // Hook notifications speak through the banner; the activity line keeps showing the work.
  const lastWork = [...events].reverse().find((e) => !quietEvent(e));
  const asking = (snap?.questions || []).some((q) => q.status === "open");
  msg.textContent = asking ? "Claude has a question" : lastWork ? lastWork.msg || "Working" : "Ready";
  if (asking !== asked) { asked = asking; setTitle(); }
  age.textContent = lastWork && !asking ? ago(Date.now() - lastWork.t) : "";
  activity.title = [msg.textContent, age.textContent].filter(Boolean).join(" · ");
  // The banner is only for a real permission prompt; any newer event lowers it, and the × hides that prompt.
  const wait = chatWait(events);
  bannerWait = wait;
  banner.hidden = !wait || wait.t === bannerClosedAt;
  if (wait) bannerMsg.textContent = wait.msg ? wait.msg.replace(/\.?$/, ".") : "Answer in the Claude window.";
}

function refresh() {
  if (!snap) return;
  // The page never steps back on its own. The one way back is Feedback to Build, while a revision is being made.
  let next = currentStep(snap);
  if (follow && ORDER.indexOf(next) < ORDER.indexOf(follow) && !(follow === "feedback" && next === "preview")) next = follow;
  const moved = next !== follow;
  follow = next;
  title.textContent = shortTitle(snap);
  setTitle();
  if (snap.brand) loadBrandFonts(snap.brand);
  const a = snap.answers?.[follow];
  const chatKey = a?.mode === "chat" ? a.at : "";
  const chatChanged = chatKey !== lastChatKey;
  lastChatKey = chatKey;
  if (!shown || (moved && !shown.readOnly) || (moved && shown.id === follow)) show(follow, { focus: !!shown });
  else if (chatChanged && shown.id === follow) show(follow, { force: true });
  else shown.view?.update?.({ snap, events, readOnly: shown.readOnly });
  drawRail();
  drawActivity();
}

connect({
  onSnap: (s) => { snap = s; refresh(); },
  onEvents: (all, fresh) => {
    events = all;
    drawActivity();
    if (shown) shown.view?.update?.({ snap, events, readOnly: shown.readOnly, fresh });
  },
  onStatus: (s) => { connected = s === "live"; drawActivity(); },
});
setInterval(drawActivity, 1000);
