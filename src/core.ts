export interface TimelineDate {
  year: number
  frac: number
  iso: string
  monthName: string | null
}

export interface TimelineEvent {
  tlIndex: number
  date: TimelineDate
  title: string
}

export interface TimelineEventPosition extends TimelineEvent {
  pct: number
}

export interface TimelineSpec {
  min: number
  max: number
  span: number
  tickEvery: number
  events: TimelineEventPosition[]
}

export interface TimelineBlockData {
  range?: unknown
}

export const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export const parseTimelineDate = (value: unknown, source: string): TimelineDate => {
  const match = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(String(value).trim())
  if (!match) {
    throw new Error(`${source}: timeline event date must be YYYY, YYYY-MM or YYYY-MM-DD, got "${value}"`)
  }
  const year = Number(match[1])
  const month = match[2] ? Number(match[2]) : 0
  const day = match[3] ? Number(match[3]) : 0
  if (month > 12 || day > 31) {
    throw new Error(`${source}: timeline event date is out of range: "${value}"`)
  }
  const frac = year + (month ? (month - 1) / 12 : 0) + (day ? (day - 1) / 365 : 0)
  const iso = `${year}-${String(month || 1).padStart(2, '0')}-${String(day || 1).padStart(2, '0')}`
  return { year, frac, iso, monthName: month ? monthNames[month - 1] : null }
}

export const niceTickStep = (span: number): number => {
  for (const step of [1, 2, 5, 10, 20, 25, 50, 100, 200, 500]) {
    if (span / step <= 10) return step
  }
  return 1000
}

export const fillTemplate = (template: string, values: Record<string, string | number>): string =>
  String(template).replaceAll(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''))

const parseRange = (data: TimelineBlockData, source: string): { min?: number; max?: number } => {
  if (data.range === undefined) return {}
  if (!Array.isArray(data.range) || data.range.length !== 2 || !data.range.every((n) => Number.isFinite(Number(n)))) {
    throw new Error(`${source}: timeline "range" must be [min, max] years`)
  }
  const [min, max] = data.range.map(Number)
  if (min >= max) {
    throw new Error(`${source}: timeline "range" min must be less than max`)
  }
  return { min, max }
}

export const computeTimeline = (rawEvents: TimelineEvent[], data: TimelineBlockData, source: string): TimelineSpec => {
  if (rawEvents.length === 0) {
    throw new Error(`${source}: :::timeline block found but no headings are marked with [timeline:YYYY-MM]`)
  }
  const { min: rangeMin, max: rangeMax } = parseRange(data, source)
  const sorted = rawEvents
    .map((event) => ({ ...event, frac: event.date.frac }))
    .sort((a, b) => a.frac - b.frac)
  let min = rangeMin
  let max = rangeMax
  if (min === undefined || max === undefined) {
    min = Math.floor(sorted[0].frac)
    max = Math.ceil(sorted[sorted.length - 1].frac)
    if (min === max) {
      min -= 1
      max += 1
    }
  }
  const span = max + 1 - min
  const events = sorted.map((event) => {
    if (event.frac < min || event.frac >= max + 1) {
      throw new Error(`${source}: timeline event "${event.title}" (${event.date.iso}) is outside range [${min}, ${max}]`)
    }
    return { ...event, pct: ((event.frac - min) / span) * 100 }
  })
  return { min, max, span, tickEvery: niceTickStep(span), events }
}

export const TIMELINE_MARKER_RE = /\[timeline:([^\]]+)\]\s*$/

export const splitTimelineMarker = (text: string): { title: string; raw: string } | null => {
  const match = TIMELINE_MARKER_RE.exec(text)
  if (!match) return null
  return { title: text.slice(0, match.index).trimEnd(), raw: match[1] }
}
