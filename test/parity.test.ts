import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'
import { computeTimeline, parseTimelineDate } from '../src/core.ts'
import type { TimelineEvent } from '../src/core.ts'
import { renderEventDate, renderTimeline } from '../src/render.ts'

const here = dirname(fileURLToPath(import.meta.url))
const fixturesDir = join(here, 'fixtures')
const expectedDir = join(here, 'expected')

const MARKED_SUFFIX = /\n?Please report this to https:\/\/github\.com\/markedjs\/marked\.\n?/g
const normalize = (message: string): string => message.replace(MARKED_SUFFIX, '')

const HEADING_RE = /^(#{1,6})[ \t]+(.+?)[ \t]+\[timeline:([^\]]+)\][ \t]*$/gm
const BLOCK_RE = /^:::timeline[ \t]*\n(?:([\s\S]*?)\n)?:::[ \t]*(?:\n|$)/m

const extractEvents = (body: string, source: string): TimelineEvent[] => {
  const events: TimelineEvent[] = []
  for (const match of body.matchAll(HEADING_RE)) {
    const date = parseTimelineDate(match[3], source)
    const title = match[2].trim().replaceAll(/[*_`]/g, '')
    events.push({ tlIndex: events.length, date, title })
  }
  return events
}

const extractBlockInner = (body: string): string => BLOCK_RE.exec(body)?.[1] ?? ''

const buildFromFixture = (name: string, body: string) => {
  const source = `test/fixtures/${name}.md`
  const events = extractEvents(body, source)
  const inner = extractBlockInner(body)
  const data = inner.trim() ? parse(inner) : {}
  return { spec: computeTimeline(events, data, source), source, inner }
}

interface GoldenEvent {
  iso: string
  dateHtml: string
  depth: number
  tlIndex: number
  headingClass: string
  year: number
  title: string
  headingInner: string
}

interface Golden {
  fixture: string
  error: string | null
  timelineHtml: string | null
  events: GoldenEvent[]
}

const fixtureFiles = readdirSync(fixturesDir).filter((f) => f.endsWith('.md')).sort()

for (const file of fixtureFiles) {
  const name = file.replace(/\.md$/, '')
  test(`parity: ${name}`, () => {
    const body = readFileSync(join(fixturesDir, file), 'utf8')
    const golden = JSON.parse(readFileSync(join(expectedDir, `${name}.json`), 'utf8')) as Golden
    if (golden.error) {
      const expected = normalize(golden.error)
      if (name === 'bad-yaml') {
        assert.ok(expected.startsWith(`${`test/fixtures/${file}`}: timeline block has invalid YAML:`))
        assert.throws(() => parse(extractBlockInner(body)))
        return
      }
      assert.throws(() => buildFromFixture(name, body), (err: Error) => normalize(err.message) === expected)
      return
    }
    const { spec } = buildFromFixture(name, body)
    assert.equal(renderTimeline(spec), golden.timelineHtml)
    const byIndex = new Map(spec.events.map((e) => [e.tlIndex, e]))
    assert.equal(golden.events.length, spec.events.length)
    for (const g of golden.events) {
      const e = byIndex.get(g.tlIndex)
      assert.ok(e, `event tlIndex ${g.tlIndex} exists`)
      assert.equal(e.date.iso, g.iso)
      assert.equal(e.date.year, g.year)
      assert.equal(e.title, g.title)
      assert.equal(renderEventDate(e.date), g.dateHtml)
    }
  })
}
