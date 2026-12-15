import type { TimelineDate, TimelineSpec } from './core.ts'
import { fillTemplate } from './core.ts'

export const esc = (value: unknown): string => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')

export interface TimelineUi {
  timelineLabel: string
  timelineRange: string
  timelineEvents: string
  timelineEventOf: string
  timelinePrev: string
  timelineNext: string
  timelineMarker: string
}

export const defaultUi: TimelineUi = {
  timelineLabel: 'timeline',
  timelineRange: '{min}–{max}',
  timelineEvents: '{n} events',
  timelineEventOf: 'event {n} of {m}',
  timelinePrev: 'previous event',
  timelineNext: 'next event',
  timelineMarker: '{year} — {title}',
}

export const renderEventDate = (date: TimelineDate): string => {
  const month = date.monthName ? `<span class="tl-event-month">${esc(date.monthName)}</span>` : ''
  return `<time class="tl-date" datetime="${date.iso}"><span class="tl-event-year">${date.year}</span>${month}</time>`
}

export const renderTimeline = (spec: TimelineSpec, ui: TimelineUi = defaultUi): string => {
  const { min, max, span, tickEvery } = spec
  const sorted = spec.events
  const first = sorted[0]
  const markers = sorted.map((event) => {
    const isActive = event === first
    return `<button type="button" class="tl-marker${isActive ? ' is-active' : ''}" style="left:${event.pct}%" data-tl-goto="${event.tlIndex}" aria-label="${esc(fillTemplate(ui.timelineMarker, { year: event.date.year, title: event.title }))}"${isActive ? ' aria-current="true"' : ''}><span class="tl-marker-dot" aria-hidden="true"></span><span class="tl-marker-label" aria-hidden="true">${event.date.year}</span></button>`
  }).join('\n')
  return `<section class="timeline" data-timeline aria-label="${esc(ui.timelineLabel)}">
<div class="timeline-bar" data-tl-bar>
<div class="tl-bar-inner">
<span class="tl-year">${first.date.year}</span>
<span class="tl-current-meta">
<span class="tl-count" data-tl-count-format="${esc(ui.timelineEventOf)}">${esc(fillTemplate(ui.timelineEventOf, { n: 1, m: sorted.length }))}</span>
<span class="tl-current-title">${esc(first.title)}</span>
</span>
<span class="tl-nav">
<button type="button" class="tl-btn" data-tl-bar-prev aria-label="${esc(ui.timelinePrev)}" disabled>←</button>
<button type="button" class="tl-btn" data-tl-bar-next aria-label="${esc(ui.timelineNext)}">→</button>
</span>
</div>
</div>
<div class="timeline-head">
<span class="tl-label">${esc(ui.timelineLabel)} · ${esc(fillTemplate(ui.timelineRange, { min, max }))}</span>
<span class="tl-total">${esc(fillTemplate(ui.timelineEvents, { n: sorted.length }))}</span>
</div>
<div class="timeline-ruler">
<div class="timeline-track" style="--tl-years:${span};--tl-tick-every:${tickEvery}">
${markers}
</div>
</div>
</section>
`
}
