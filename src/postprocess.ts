import { MarkdownRenderChild, parseYaml } from 'obsidian'
import type { MarkdownPostProcessorContext } from 'obsidian'
import type { TimelineEvent } from './core.ts'
import { computeTimeline, parseTimelineDate, splitTimelineMarker } from './core.ts'
import { defaultUi, renderEventDate, renderTimeline } from './render.ts'
import { attachTimelineInteractions, findPreviewRoot } from './interact.ts'

const OPEN_TEXT = ':::timeline'
const CLOSE_TEXT = ':::'
const HEADING_SELECTOR = 'h1, h2, h3, h4, h5, h6'
const SOURCE = 'note'

const SINGLE_BLOCK_RE = /^:::timeline\n([\s\S]*?)\n:::$/
const SINGLE_EMPTY_RE = /^:::timeline\n?:::$/

interface TimelineBlock {
  anchor: HTMLElement
  parts: HTMLElement[]
  inner: string
}

interface RootState {
  child: MarkdownRenderChild
  debounce: number | null
}

const elementText = (el: HTMLElement): string => (el.innerText || el.textContent || '').replace(/\r/g, '')

export class TimelinePostProcessor {
  private roots = new WeakMap<HTMLElement, RootState>()
  private widgetInner = new WeakMap<HTMLElement, string>()
  private blocks = new WeakMap<HTMLElement, TimelineBlock>()
  private pending = new Map<HTMLElement, MarkdownPostProcessorContext>()
  private pendingObserver: MutationObserver | null = null

  handle(el: HTMLElement, ctx: MarkdownPostProcessorContext): void {
    if (!el.isConnected) {
      this.defer(el, ctx)
      return
    }
    const root = findPreviewRoot(el)
    if (!root) return
    const child = new MarkdownRenderChild(root)
    ctx.addChild(child)
    let state = this.roots.get(root)
    if (!state) {
      state = { child, debounce: null }
      this.roots.set(root, state)
    } else {
      state.child = child
    }
    const rootState: RootState = state
    child.register(() => {
      const observer = new MutationObserver(() => this.scheduleRefresh(root, rootState))
      observer.observe(root, { childList: true, subtree: true, characterData: true })
      return () => observer.disconnect()
    })
    this.refresh(root, rootState)
  }

  private defer(el: HTMLElement, ctx: MarkdownPostProcessorContext): void {
    if (el.isConnected) {
      this.handle(el, ctx)
      return
    }
    if (this.pending.has(el)) return
    this.pending.set(el, ctx)
    if (!this.pendingObserver) {
      this.pendingObserver = new MutationObserver(() => this.flushPending())
      this.pendingObserver.observe(document.documentElement, { childList: true, subtree: true })
    }
    const child = new MarkdownRenderChild(el)
    ctx.addChild(child)
    child.register(() => {
      return () => {
        this.pending.delete(el)
        if (this.pending.size === 0) {
          this.pendingObserver?.disconnect()
          this.pendingObserver = null
        }
      }
    })
  }

  private flushPending(): void {
    for (const [el, ctx] of [...this.pending]) {
      if (el.isConnected) {
        this.pending.delete(el)
        this.handle(el, ctx)
      }
    }
    if (this.pending.size === 0) {
      this.pendingObserver?.disconnect()
      this.pendingObserver = null
    }
  }

  private scheduleRefresh(root: HTMLElement, state: RootState): void {
    if (state.debounce !== null) return
    state.debounce = window.setTimeout(() => {
      state.debounce = null
      if (root.isConnected) this.refresh(root, state)
    }, 200)
  }

  private refresh(root: HTMLElement, state: RootState): void {
    const events = this.collectEvents(root)
    const signature = events.map((event) => `${event.tlIndex}:${event.date.iso}:${event.title}`).join('|')
    const blocks = this.findBlocks(root)
    for (const widget of [...root.querySelectorAll<HTMLElement>('[data-tl-widget]')]) {
      const next = widget.nextElementSibling as HTMLElement | null
      const block = next ? this.blocks.get(next) : undefined
      if (!block) {
        widget.remove()
        continue
      }
      if (widget.getAttribute('data-tl-signature') !== signature || this.widgetInner.get(widget) !== block.inner) {
        this.replaceWidget(widget, root, events, signature, state, block.inner)
      }
    }
    for (const block of blocks) {
      this.insertWidget(block, root, events, signature, state)
    }
  }

  private collectEvents(root: HTMLElement): TimelineEvent[] {
    const events: TimelineEvent[] = []
    for (const heading of [...root.querySelectorAll<HTMLElement>(HEADING_SELECTOR)]) {
      if (heading.hasAttribute('data-tl-event')) {
        events.push({
          tlIndex: Number(heading.getAttribute('data-tl-index')),
          date: JSON.parse(heading.getAttribute('data-tl-date') ?? '{}'),
          title: heading.getAttribute('data-tl-title') ?? '',
        })
        continue
      }
      const split = splitTimelineMarker(heading.textContent ?? '')
      if (!split) continue
      const date = parseTimelineDate(split.raw, SOURCE)
      const tlIndex = events.length
      heading.setAttribute('data-tl-event', '')
      heading.setAttribute('data-tl-index', String(tlIndex))
      heading.setAttribute('data-tl-year', String(date.year))
      heading.setAttribute('data-tl-title', split.title)
      heading.setAttribute('data-tl-date', JSON.stringify(date))
      heading.classList.add('tl-event-head')
      if (!heading.id) heading.id = `tl-event-${tlIndex}`
      this.stripMarker(heading)
      heading.insertAdjacentHTML('beforebegin', renderEventDate(date))
      events.push({ tlIndex, date, title: split.title })
    }
    return events
  }

  private stripMarker(heading: HTMLElement): void {
    const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT)
    const textNodes: Text[] = []
    let node = walker.nextNode()
    while (node) {
      textNodes.push(node as Text)
      node = walker.nextNode()
    }
    const full = textNodes.map((n) => n.data).join('')
    const match = /\s*\[timeline:[^\]]+\]\s*$/.exec(full)
    if (!match) return
    let remaining = full.length - match.index
    for (let i = textNodes.length - 1; i >= 0 && remaining > 0; i--) {
      const textNode = textNodes[i]
      if (textNode.data.length <= remaining) {
        remaining -= textNode.data.length
        textNode.remove()
      } else {
        textNode.data = textNode.data.slice(0, textNode.data.length - remaining)
        remaining = 0
      }
    }
  }

  private findBlocks(root: HTMLElement): TimelineBlock[] {
    const found: TimelineBlock[] = []
    for (const p of [...root.querySelectorAll<HTMLElement>('p')]) {
      const known = this.blocks.get(p)
      if (known) {
        found.push(known)
        continue
      }
      if (p.hasAttribute('data-tl-block')) continue
      const text = elementText(p)
      const single = SINGLE_BLOCK_RE.exec(text) ?? SINGLE_EMPTY_RE.exec(text)
      if (single) {
        const block: TimelineBlock = { anchor: p, parts: [p], inner: single[1] ?? '' }
        p.setAttribute('data-tl-block', '')
        this.blocks.set(p, block)
        found.push(block)
        continue
      }
      if (text.trim() !== OPEN_TEXT) continue
      const parts: HTMLElement[] = [p]
      let closed = false
      let sibling = p.nextElementSibling
      while (sibling && sibling.tagName === 'P') {
        parts.push(sibling as HTMLElement)
        if (elementText(sibling as HTMLElement).trim() === CLOSE_TEXT) {
          closed = true
          break
        }
        sibling = sibling.nextElementSibling
      }
      if (!closed) continue
      for (const part of parts) part.setAttribute('data-tl-block', '')
      const inner = parts.slice(1, -1).map((part) => elementText(part)).join('\n').trim()
      const block: TimelineBlock = { anchor: p, parts, inner }
      this.blocks.set(p, block)
      found.push(block)
    }
    return found
  }

  private parseBlockData(inner: string): Record<string, unknown> {
    if (!inner.trim()) return {}
    const parsed: unknown = parseYaml(inner)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error(`${SOURCE}: timeline block content must be a YAML mapping (e.g. "range: [1976, 2013]")`)
    }
    return parsed as Record<string, unknown>
  }

  private buildWidget(events: TimelineEvent[], inner: string): HTMLElement {
    const spec = computeTimeline(events, this.parseBlockData(inner), SOURCE)
    const template = document.createElement('template')
    template.innerHTML = renderTimeline(spec, defaultUi).trim()
    return template.content.firstElementChild as HTMLElement
  }

  private buildError(message: string): HTMLElement {
    const el = document.createElement('section')
    el.className = 'timeline timeline-error'
    el.setAttribute('data-timeline', '')
    el.textContent = message
    return el
  }

  private mountWidget(host: HTMLElement, widget: HTMLElement, inner: string, signature: string, state: RootState): void {
    widget.setAttribute('data-tl-widget', '')
    widget.setAttribute('data-tl-signature', signature)
    this.widgetInner.set(widget, inner)
    host.parentElement?.insertBefore(widget, host)
    const child = new MarkdownRenderChild(widget)
    state.child.addChild(child)
    child.register(() => attachTimelineInteractions(widget, child))
  }

  private replaceWidget(widget: HTMLElement, root: HTMLElement, events: TimelineEvent[], signature: string, state: RootState, inner: string): void {
    let next: HTMLElement
    try {
      next = this.buildWidget(events, inner)
    } catch (err) {
      next = this.buildError(err instanceof Error ? err.message : String(err))
    }
    this.mountWidget(widget, next, inner, signature, state)
    widget.remove()
  }

  private insertWidget(block: TimelineBlock, root: HTMLElement, events: TimelineEvent[], signature: string, state: RootState): void {
    const prev = block.anchor.previousElementSibling as HTMLElement | null
    if (prev && prev.hasAttribute('data-tl-widget')) {
      if (prev.getAttribute('data-tl-signature') !== signature || this.widgetInner.get(prev) !== block.inner) {
        this.replaceWidget(prev, root, events, signature, state, block.inner)
      }
    } else {
      let widget: HTMLElement
      try {
        widget = this.buildWidget(events, block.inner)
      } catch (err) {
        widget = this.buildError(err instanceof Error ? err.message : String(err))
      }
      this.mountWidget(block.anchor, widget, block.inner, signature, state)
    }
    for (const part of block.parts) part.hidden = true
  }
}
