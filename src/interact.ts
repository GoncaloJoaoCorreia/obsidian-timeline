import type { MarkdownRenderChild } from 'obsidian'

export const findPreviewRoot = (el: HTMLElement): HTMLElement | null =>
  el.closest('.markdown-preview-view, .markdown-source-view')

export const attachTimelineInteractions = (timeline: HTMLElement, child: MarkdownRenderChild): void => {
  const scope = findPreviewRoot(timeline) ?? timeline
  const events = [...scope.querySelectorAll<HTMLElement>('[data-tl-event]')]
  if (!events.length) return
  const bar = timeline.querySelector<HTMLElement>('[data-tl-bar]')
  const barScope = bar ?? timeline
  const markers = [...timeline.querySelectorAll<HTMLElement>('[data-tl-goto]')]
  const yearEls = [...barScope.querySelectorAll<HTMLElement>('.tl-year')]
  const countEls = [...barScope.querySelectorAll<HTMLElement>('.tl-count')]
  const titleEls = [...barScope.querySelectorAll<HTMLElement>('.tl-current-title')]
  const prevButtons = [...barScope.querySelectorAll<HTMLButtonElement>('[data-tl-bar-prev]')]
  const nextButtons = [...barScope.querySelectorAll<HTMLButtonElement>('[data-tl-bar-next]')]
  const order = markers.map((marker) => Number(marker.dataset.tlGoto))
  let active = -1
  let suppressUntil = 0
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

  const setActive = (index: number, scroll = false) => {
    active = Math.max(0, Math.min(events.length - 1, index))
    const rank = order.indexOf(active)
    events.forEach((event, i) => event.classList.toggle('is-active', i === active))
    markers.forEach((marker) => {
      const isActive = Number(marker.dataset.tlGoto) === active
      marker.classList.toggle('is-active', isActive)
      if (isActive) {
        marker.setAttribute('aria-current', 'true')
      } else {
        marker.removeAttribute('aria-current')
      }
    })
    const current = events[active]
    const format = String(countEls[0]?.dataset.tlCountFormat || '')
    yearEls.forEach((el) => { el.textContent = current.dataset.tlYear ?? '' })
    titleEls.forEach((el) => { el.textContent = current.dataset.tlTitle ?? '' })
    countEls.forEach((el) => {
      el.textContent = format.replace('{n}', String(rank + 1)).replace('{m}', String(events.length))
    })
    prevButtons.forEach((button) => { button.disabled = rank === 0 })
    nextButtons.forEach((button) => { button.disabled = rank === order.length - 1 })
    if (scroll) {
      suppressUntil = Date.now() + 800
      current.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'start' })
    }
  }

  const updateFromViewport = () => {
    if (bar) {
      const stripPast = timeline.getBoundingClientRect().top <= 0
      const eventsRemain = events[events.length - 1].getBoundingClientRect().bottom > 0
      bar.classList.toggle('is-visible', stripPast && eventsRemain)
    }
    if (Date.now() < suppressUntil) return
    const line = window.innerHeight * 0.4
    let index = 0
    events.forEach((event, i) => {
      if (event.getBoundingClientRect().top <= line) index = i
    })
    const doc = document.documentElement
    if (window.innerHeight + window.scrollY >= doc.scrollHeight - 80) {
      index = events.length - 1
    } else if (window.scrollY <= 80) {
      index = order[0]
    }
    setActive(index)
  }
  child.registerDomEvent(window, 'scroll', updateFromViewport, { passive: true })

  prevButtons.forEach((button) => child.registerDomEvent(button, 'click', () => setActive(order[(order.indexOf(active) + order.length - 1) % order.length], true)))
  nextButtons.forEach((button) => child.registerDomEvent(button, 'click', () => setActive(order[(order.indexOf(active) + 1) % order.length], true)))
  markers.forEach((marker) => child.registerDomEvent(marker, 'click', () => setActive(Number(marker.dataset.tlGoto), true)))

  setActive(order[0])
  updateFromViewport()
}
