import { test } from 'node:test'
import assert from 'node:assert/strict'
import { computeTimeline, niceTickStep, parseTimelineDate, splitTimelineMarker } from '../src/core.ts'
import type { TimelineEvent } from '../src/core.ts'

const event = (tlIndex: number, rawDate: string, title: string): TimelineEvent => ({
  tlIndex,
  date: parseTimelineDate(rawDate, 'test'),
  title,
})

test('parseTimelineDate parses YYYY', () => {
  const d = parseTimelineDate('1976', 'test')
  assert.equal(d.year, 1976)
  assert.equal(d.iso, '1976-01-01')
  assert.equal(d.monthName, null)
  assert.equal(d.frac, 1976)
})

test('parseTimelineDate parses YYYY-MM', () => {
  const d = parseTimelineDate('1976-11', 'test')
  assert.equal(d.iso, '1976-11-01')
  assert.equal(d.monthName, 'November')
  assert.equal(d.frac, 1976 + 10 / 12)
})

test('parseTimelineDate parses YYYY-MM-DD', () => {
  const d = parseTimelineDate('2010-03-15', 'test')
  assert.equal(d.iso, '2010-03-15')
  assert.equal(d.monthName, 'March')
  assert.equal(d.frac, 2010 + 2 / 12 + 14 / 365)
})

test('parseTimelineDate rejects malformed dates', () => {
  assert.throws(() => parseTimelineDate('19-11', 'f.md'), /f\.md: timeline event date must be YYYY, YYYY-MM or YYYY-MM-DD, got "19-11"/)
  assert.throws(() => parseTimelineDate('1976-13', 'f.md'), /f\.md: timeline event date is out of range: "1976-13"/)
  assert.throws(() => parseTimelineDate('2000-02-32', 'f.md'), /f\.md: timeline event date is out of range: "2000-02-32"/)
})

test('niceTickStep picks a step with at most 10 ticks', () => {
  assert.equal(niceTickStep(10), 1)
  assert.equal(niceTickStep(11), 2)
  assert.equal(niceTickStep(38), 5)
  assert.equal(niceTickStep(100), 10)
  assert.equal(niceTickStep(101), 20)
  assert.equal(niceTickStep(1000), 100)
  assert.equal(niceTickStep(1001), 200)
  assert.equal(niceTickStep(10000), 1000)
})

test('splitTimelineMarker splits title and raw date', () => {
  assert.deepEqual(splitTimelineMarker('New directions [timeline:1976-11]'), { title: 'New directions', raw: '1976-11' })
  assert.equal(splitTimelineMarker('No marker here'), null)
})

test('computeTimeline sorts events and computes percentages', () => {
  const spec = computeTimeline([event(0, '2005-06', 'Beta'), event(1, '2000', 'Alpha')], {}, 'test')
  assert.equal(spec.min, 2000)
  assert.equal(spec.max, 2006)
  assert.equal(spec.span, 7)
  assert.equal(spec.events[0].title, 'Alpha')
  assert.equal(spec.events[0].pct, 0)
  assert.equal(spec.events[1].tlIndex, 0)
})

test('computeTimeline derives range from events when omitted', () => {
  const spec = computeTimeline([event(0, '2010-03-15', 'Only')], {}, 'test')
  assert.equal(spec.min, 2010)
  assert.equal(spec.max, 2011)
})

test('computeTimeline widens a single-event range when min equals max', () => {
  const spec = computeTimeline([event(0, '2010', 'Only')], {}, 'test')
  assert.equal(spec.min, 2009)
  assert.equal(spec.max, 2011)
})

test('computeTimeline validates input like the marked extension', () => {
  assert.throws(() => computeTimeline([], {}, 'f.md'), /f\.md: :::timeline block found but no headings are marked/)
  assert.throws(() => computeTimeline([event(0, '1990', 'A')], { range: [2013, 1976] }, 'f.md'), /f\.md: timeline "range" min must be less than max/)
  assert.throws(() => computeTimeline([event(0, '1990', 'A')], { range: 'nope' }, 'f.md'), /f\.md: timeline "range" must be \[min, max\] years/)
  assert.throws(() => computeTimeline([event(0, '2020-01', 'Too late')], { range: [1976, 2013] }, 'f.md'), /f\.md: timeline event "Too late" \(2020-01-01\) is outside range \[1976, 2013\]/)
})
