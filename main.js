"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => TimelinePlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian2 = require("obsidian");

// src/postprocess.ts
var import_obsidian = require("obsidian");

// src/core.ts
var monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
var parseTimelineDate = (value, source) => {
  const match = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(String(value).trim());
  if (!match) {
    throw new Error(`${source}: timeline event date must be YYYY, YYYY-MM or YYYY-MM-DD, got "${value}"`);
  }
  const year = Number(match[1]);
  const month = match[2] ? Number(match[2]) : 0;
  const day = match[3] ? Number(match[3]) : 0;
  if (month > 12 || day > 31) {
    throw new Error(`${source}: timeline event date is out of range: "${value}"`);
  }
  const frac = year + (month ? (month - 1) / 12 : 0) + (day ? (day - 1) / 365 : 0);
  const iso = `${year}-${String(month || 1).padStart(2, "0")}-${String(day || 1).padStart(2, "0")}`;
  return { year, frac, iso, monthName: month ? monthNames[month - 1] : null };
};
var niceTickStep = (span) => {
  for (const step of [1, 2, 5, 10, 20, 25, 50, 100, 200, 500]) {
    if (span / step <= 10) return step;
  }
  return 1e3;
};
var fillTemplate = (template, values) => String(template).replaceAll(/\{(\w+)\}/g, (_, key) => {
  var _a;
  return String((_a = values[key]) != null ? _a : "");
});
var parseRange = (data, source) => {
  if (data.range === void 0) return {};
  if (!Array.isArray(data.range) || data.range.length !== 2 || !data.range.every((n) => Number.isFinite(Number(n)))) {
    throw new Error(`${source}: timeline "range" must be [min, max] years`);
  }
  const [min, max] = data.range.map(Number);
  if (min >= max) {
    throw new Error(`${source}: timeline "range" min must be less than max`);
  }
  return { min, max };
};
var computeTimeline = (rawEvents, data, source) => {
  if (rawEvents.length === 0) {
    throw new Error(`${source}: :::timeline block found but no headings are marked with [timeline:YYYY-MM]`);
  }
  const { min: rangeMin, max: rangeMax } = parseRange(data, source);
  const sorted = rawEvents.map((event) => ({ ...event, frac: event.date.frac })).sort((a, b) => a.frac - b.frac);
  let min = rangeMin;
  let max = rangeMax;
  if (min === void 0 || max === void 0) {
    min = Math.floor(sorted[0].frac);
    max = Math.ceil(sorted[sorted.length - 1].frac);
    if (min === max) {
      min -= 1;
      max += 1;
    }
  }
  const span = max + 1 - min;
  const events = sorted.map((event) => {
    if (event.frac < min || event.frac >= max + 1) {
      throw new Error(`${source}: timeline event "${event.title}" (${event.date.iso}) is outside range [${min}, ${max}]`);
    }
    return { ...event, pct: (event.frac - min) / span * 100 };
  });
  return { min, max, span, tickEvery: niceTickStep(span), events };
};
var TIMELINE_MARKER_RE = /\[timeline:([^\]]+)\]\s*$/;
var splitTimelineMarker = (text) => {
  const match = TIMELINE_MARKER_RE.exec(text);
  if (!match) return null;
  return { title: text.slice(0, match.index).trimEnd(), raw: match[1] };
};

// src/render.ts
var esc = (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
var defaultUi = {
  timelineLabel: "timeline",
  timelineRange: "{min}\u2013{max}",
  timelineEvents: "{n} events",
  timelineEventOf: "event {n} of {m}",
  timelinePrev: "previous event",
  timelineNext: "next event",
  timelineMarker: "{year} \u2014 {title}"
};
var renderEventDate = (date) => {
  const month = date.monthName ? `<span class="tl-event-month">${esc(date.monthName)}</span>` : "";
  return `<time class="tl-date" datetime="${date.iso}"><span class="tl-event-year">${date.year}</span>${month}</time>`;
};
var renderTimeline = (spec, ui = defaultUi) => {
  const { min, max, span, tickEvery } = spec;
  const sorted = spec.events;
  const first = sorted[0];
  const markers = sorted.map((event) => {
    const isActive = event === first;
    return `<button type="button" class="tl-marker${isActive ? " is-active" : ""}" style="left:${event.pct}%" data-tl-goto="${event.tlIndex}" aria-label="${esc(fillTemplate(ui.timelineMarker, { year: event.date.year, title: event.title }))}"${isActive ? ' aria-current="true"' : ""}><span class="tl-marker-dot" aria-hidden="true"></span><span class="tl-marker-label" aria-hidden="true">${event.date.year}</span></button>`;
  }).join("\n");
  return `<section class="timeline" data-timeline aria-label="${esc(ui.timelineLabel)}">
<div class="timeline-bar" data-tl-bar>
<div class="tl-bar-inner">
<span class="tl-year">${first.date.year}</span>
<span class="tl-current-meta">
<span class="tl-count" data-tl-count-format="${esc(ui.timelineEventOf)}">${esc(fillTemplate(ui.timelineEventOf, { n: 1, m: sorted.length }))}</span>
<span class="tl-current-title">${esc(first.title)}</span>
</span>
<span class="tl-nav">
<button type="button" class="tl-btn" data-tl-bar-prev aria-label="${esc(ui.timelinePrev)}" disabled>\u2190</button>
<button type="button" class="tl-btn" data-tl-bar-next aria-label="${esc(ui.timelineNext)}">\u2192</button>
</span>
</div>
</div>
<div class="timeline-head">
<span class="tl-label">${esc(ui.timelineLabel)} \xB7 ${esc(fillTemplate(ui.timelineRange, { min, max }))}</span>
<span class="tl-total">${esc(fillTemplate(ui.timelineEvents, { n: sorted.length }))}</span>
</div>
<div class="timeline-ruler">
<div class="timeline-track" style="--tl-years:${span};--tl-tick-every:${tickEvery}">
${markers}
</div>
</div>
</section>
`;
};

// src/interact.ts
var findPreviewRoot = (el) => el.closest(".markdown-preview-view, .markdown-source-view");
var attachTimelineInteractions = (timeline, child) => {
  var _a;
  const scope = (_a = findPreviewRoot(timeline)) != null ? _a : timeline;
  const events = [...scope.querySelectorAll("[data-tl-event]")];
  if (!events.length) return;
  const bar = timeline.querySelector("[data-tl-bar]");
  const barScope = bar != null ? bar : timeline;
  const markers = [...timeline.querySelectorAll("[data-tl-goto]")];
  const yearEls = [...barScope.querySelectorAll(".tl-year")];
  const countEls = [...barScope.querySelectorAll(".tl-count")];
  const titleEls = [...barScope.querySelectorAll(".tl-current-title")];
  const prevButtons = [...barScope.querySelectorAll("[data-tl-bar-prev]")];
  const nextButtons = [...barScope.querySelectorAll("[data-tl-bar-next]")];
  const order = markers.map((marker) => Number(marker.dataset.tlGoto));
  let active = -1;
  let suppressUntil = 0;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const setActive = (index, scroll = false) => {
    var _a2;
    active = Math.max(0, Math.min(events.length - 1, index));
    const rank = order.indexOf(active);
    events.forEach((event, i) => event.classList.toggle("is-active", i === active));
    markers.forEach((marker) => {
      const isActive = Number(marker.dataset.tlGoto) === active;
      marker.classList.toggle("is-active", isActive);
      if (isActive) {
        marker.setAttribute("aria-current", "true");
      } else {
        marker.removeAttribute("aria-current");
      }
    });
    const current = events[active];
    const format = String(((_a2 = countEls[0]) == null ? void 0 : _a2.dataset.tlCountFormat) || "");
    yearEls.forEach((el) => {
      var _a3;
      el.textContent = (_a3 = current.dataset.tlYear) != null ? _a3 : "";
    });
    titleEls.forEach((el) => {
      var _a3;
      el.textContent = (_a3 = current.dataset.tlTitle) != null ? _a3 : "";
    });
    countEls.forEach((el) => {
      el.textContent = format.replace("{n}", String(rank + 1)).replace("{m}", String(events.length));
    });
    prevButtons.forEach((button) => {
      button.disabled = rank === 0;
    });
    nextButtons.forEach((button) => {
      button.disabled = rank === order.length - 1;
    });
    if (scroll) {
      suppressUntil = Date.now() + 800;
      current.scrollIntoView({ behavior: reducedMotion.matches ? "auto" : "smooth", block: "start" });
    }
  };
  const updateFromViewport = () => {
    if (bar) {
      const stripPast = timeline.getBoundingClientRect().top <= 0;
      const eventsRemain = events[events.length - 1].getBoundingClientRect().bottom > 0;
      bar.classList.toggle("is-visible", stripPast && eventsRemain);
    }
    if (Date.now() < suppressUntil) return;
    const line = window.innerHeight * 0.4;
    let index = 0;
    events.forEach((event, i) => {
      if (event.getBoundingClientRect().top <= line) index = i;
    });
    const doc = document.documentElement;
    if (window.innerHeight + window.scrollY >= doc.scrollHeight - 80) {
      index = events.length - 1;
    } else if (window.scrollY <= 80) {
      index = order[0];
    }
    setActive(index);
  };
  child.registerDomEvent(window, "scroll", updateFromViewport, { passive: true });
  prevButtons.forEach((button) => child.registerDomEvent(button, "click", () => setActive(order[(order.indexOf(active) + order.length - 1) % order.length], true)));
  nextButtons.forEach((button) => child.registerDomEvent(button, "click", () => setActive(order[(order.indexOf(active) + 1) % order.length], true)));
  markers.forEach((marker) => child.registerDomEvent(marker, "click", () => setActive(Number(marker.dataset.tlGoto), true)));
  setActive(order[0]);
  updateFromViewport();
};

// src/postprocess.ts
var OPEN_TEXT = ":::timeline";
var CLOSE_TEXT = ":::";
var HEADING_SELECTOR = "h1, h2, h3, h4, h5, h6";
var SOURCE = "note";
var SINGLE_BLOCK_RE = /^:::timeline\n([\s\S]*?)\n:::$/;
var SINGLE_EMPTY_RE = /^:::timeline\n?:::$/;
var elementText = (el) => (el.innerText || el.textContent || "").replace(/\r/g, "");
var TimelinePostProcessor = class {
  constructor() {
    this.roots = /* @__PURE__ */ new WeakMap();
    this.widgetInner = /* @__PURE__ */ new WeakMap();
    this.blocks = /* @__PURE__ */ new WeakMap();
    this.pending = /* @__PURE__ */ new Map();
    this.pendingObserver = null;
  }
  handle(el, ctx) {
    if (!el.isConnected) {
      this.defer(el, ctx);
      return;
    }
    const root = findPreviewRoot(el);
    if (!root) return;
    const child = new import_obsidian.MarkdownRenderChild(root);
    ctx.addChild(child);
    let state = this.roots.get(root);
    if (!state) {
      state = { child, debounce: null };
      this.roots.set(root, state);
    } else {
      state.child = child;
    }
    const rootState = state;
    child.register(() => {
      const observer = new MutationObserver(() => this.scheduleRefresh(root, rootState));
      observer.observe(root, { childList: true, subtree: true, characterData: true });
      return () => observer.disconnect();
    });
    this.refresh(root, rootState);
  }
  defer(el, ctx) {
    if (el.isConnected) {
      this.handle(el, ctx);
      return;
    }
    if (this.pending.has(el)) return;
    this.pending.set(el, ctx);
    if (!this.pendingObserver) {
      this.pendingObserver = new MutationObserver(() => this.flushPending());
      this.pendingObserver.observe(document.documentElement, { childList: true, subtree: true });
    }
    const child = new import_obsidian.MarkdownRenderChild(el);
    ctx.addChild(child);
    child.register(() => {
      return () => {
        var _a;
        this.pending.delete(el);
        if (this.pending.size === 0) {
          (_a = this.pendingObserver) == null ? void 0 : _a.disconnect();
          this.pendingObserver = null;
        }
      };
    });
  }
  flushPending() {
    var _a;
    for (const [el, ctx] of [...this.pending]) {
      if (el.isConnected) {
        this.pending.delete(el);
        this.handle(el, ctx);
      }
    }
    if (this.pending.size === 0) {
      (_a = this.pendingObserver) == null ? void 0 : _a.disconnect();
      this.pendingObserver = null;
    }
  }
  scheduleRefresh(root, state) {
    if (state.debounce !== null) return;
    state.debounce = window.setTimeout(() => {
      state.debounce = null;
      if (root.isConnected) this.refresh(root, state);
    }, 200);
  }
  refresh(root, state) {
    const events = this.collectEvents(root);
    const signature = events.map((event) => `${event.tlIndex}:${event.date.iso}:${event.title}`).join("|");
    const blocks = this.findBlocks(root);
    for (const widget of [...root.querySelectorAll("[data-tl-widget]")]) {
      const next = widget.nextElementSibling;
      const block = next ? this.blocks.get(next) : void 0;
      if (!block) {
        widget.remove();
        continue;
      }
      if (widget.getAttribute("data-tl-signature") !== signature || this.widgetInner.get(widget) !== block.inner) {
        this.replaceWidget(widget, root, events, signature, state, block.inner);
      }
    }
    for (const block of blocks) {
      this.insertWidget(block, root, events, signature, state);
    }
  }
  collectEvents(root) {
    var _a, _b, _c;
    const events = [];
    for (const heading of [...root.querySelectorAll(HEADING_SELECTOR)]) {
      if (heading.hasAttribute("data-tl-event")) {
        events.push({
          tlIndex: Number(heading.getAttribute("data-tl-index")),
          date: JSON.parse((_a = heading.getAttribute("data-tl-date")) != null ? _a : "{}"),
          title: (_b = heading.getAttribute("data-tl-title")) != null ? _b : ""
        });
        continue;
      }
      const split = splitTimelineMarker((_c = heading.textContent) != null ? _c : "");
      if (!split) continue;
      const date = parseTimelineDate(split.raw, SOURCE);
      const tlIndex = events.length;
      heading.setAttribute("data-tl-event", "");
      heading.setAttribute("data-tl-index", String(tlIndex));
      heading.setAttribute("data-tl-year", String(date.year));
      heading.setAttribute("data-tl-title", split.title);
      heading.setAttribute("data-tl-date", JSON.stringify(date));
      heading.classList.add("tl-event-head");
      if (!heading.id) heading.id = `tl-event-${tlIndex}`;
      this.stripMarker(heading);
      heading.insertAdjacentHTML("beforebegin", renderEventDate(date));
      events.push({ tlIndex, date, title: split.title });
    }
    return events;
  }
  stripMarker(heading) {
    const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    let node = walker.nextNode();
    while (node) {
      textNodes.push(node);
      node = walker.nextNode();
    }
    const full = textNodes.map((n) => n.data).join("");
    const match = /\s*\[timeline:[^\]]+\]\s*$/.exec(full);
    if (!match) return;
    let remaining = full.length - match.index;
    for (let i = textNodes.length - 1; i >= 0 && remaining > 0; i--) {
      const textNode = textNodes[i];
      if (textNode.data.length <= remaining) {
        remaining -= textNode.data.length;
        textNode.remove();
      } else {
        textNode.data = textNode.data.slice(0, textNode.data.length - remaining);
        remaining = 0;
      }
    }
  }
  findBlocks(root) {
    var _a, _b;
    const found = [];
    for (const p of [...root.querySelectorAll("p")]) {
      const known = this.blocks.get(p);
      if (known) {
        found.push(known);
        continue;
      }
      if (p.hasAttribute("data-tl-block")) continue;
      const text = elementText(p);
      const single = (_a = SINGLE_BLOCK_RE.exec(text)) != null ? _a : SINGLE_EMPTY_RE.exec(text);
      if (single) {
        const block2 = { anchor: p, parts: [p], inner: (_b = single[1]) != null ? _b : "" };
        p.setAttribute("data-tl-block", "");
        this.blocks.set(p, block2);
        found.push(block2);
        continue;
      }
      if (text.trim() !== OPEN_TEXT) continue;
      const parts = [p];
      let closed = false;
      let sibling = p.nextElementSibling;
      while (sibling && sibling.tagName === "P") {
        parts.push(sibling);
        if (elementText(sibling).trim() === CLOSE_TEXT) {
          closed = true;
          break;
        }
        sibling = sibling.nextElementSibling;
      }
      if (!closed) continue;
      for (const part of parts) part.setAttribute("data-tl-block", "");
      const inner = parts.slice(1, -1).map((part) => elementText(part)).join("\n").trim();
      const block = { anchor: p, parts, inner };
      this.blocks.set(p, block);
      found.push(block);
    }
    return found;
  }
  parseBlockData(inner) {
    if (!inner.trim()) return {};
    const parsed = (0, import_obsidian.parseYaml)(inner);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error(`${SOURCE}: timeline block content must be a YAML mapping (e.g. "range: [1976, 2013]")`);
    }
    return parsed;
  }
  buildWidget(events, inner) {
    const spec = computeTimeline(events, this.parseBlockData(inner), SOURCE);
    const template = document.createElement("template");
    template.innerHTML = renderTimeline(spec, defaultUi).trim();
    return template.content.firstElementChild;
  }
  buildError(message) {
    const el = document.createElement("section");
    el.className = "timeline timeline-error";
    el.setAttribute("data-timeline", "");
    el.textContent = message;
    return el;
  }
  mountWidget(host, widget, inner, signature, state) {
    var _a;
    widget.setAttribute("data-tl-widget", "");
    widget.setAttribute("data-tl-signature", signature);
    this.widgetInner.set(widget, inner);
    (_a = host.parentElement) == null ? void 0 : _a.insertBefore(widget, host);
    const child = new import_obsidian.MarkdownRenderChild(widget);
    state.child.addChild(child);
    child.register(() => attachTimelineInteractions(widget, child));
  }
  replaceWidget(widget, root, events, signature, state, inner) {
    let next;
    try {
      next = this.buildWidget(events, inner);
    } catch (err) {
      next = this.buildError(err instanceof Error ? err.message : String(err));
    }
    this.mountWidget(widget, next, inner, signature, state);
    widget.remove();
  }
  insertWidget(block, root, events, signature, state) {
    const prev = block.anchor.previousElementSibling;
    if (prev && prev.hasAttribute("data-tl-widget")) {
      if (prev.getAttribute("data-tl-signature") !== signature || this.widgetInner.get(prev) !== block.inner) {
        this.replaceWidget(prev, root, events, signature, state, block.inner);
      }
    } else {
      let widget;
      try {
        widget = this.buildWidget(events, block.inner);
      } catch (err) {
        widget = this.buildError(err instanceof Error ? err.message : String(err));
      }
      this.mountWidget(block.anchor, widget, block.inner, signature, state);
    }
    for (const part of block.parts) part.hidden = true;
  }
};

// src/main.ts
var TimelinePlugin = class extends import_obsidian2.Plugin {
  constructor() {
    super(...arguments);
    this.processor = new TimelinePostProcessor();
  }
  onload() {
    this.registerMarkdownPostProcessor((el, ctx) => this.processor.handle(el, ctx));
  }
};
