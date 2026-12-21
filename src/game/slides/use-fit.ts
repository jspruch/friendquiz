import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { fitSize } from './fit'

const CONTENT_AREA = 1.2102

function leadingSlack(element: HTMLElement, size: number) {
  const lineHeight = parseFloat(getComputedStyle(element).lineHeight)
  if (!Number.isFinite(lineHeight)) return 0
  return Math.max(0, Math.ceil((size * CONTENT_AREA - lineHeight) / 2))
}

const MAX_CLAMP_LINES = 40

function clampLines(element: HTMLElement, selector: string, lines: number | null) {
  element.querySelectorAll<HTMLElement>(selector).forEach((node) => {
    if (lines === null) {
      node.style.removeProperty('display')
      node.style.removeProperty('overflow')
      node.style.removeProperty('-webkit-box-orient')
      node.style.removeProperty('-webkit-line-clamp')
      delete node.dataset.lines
      return
    }
    node.style.display = '-webkit-box'
    node.style.overflow = 'hidden'
    node.style.setProperty('-webkit-box-orient', 'vertical')
    node.style.setProperty('-webkit-line-clamp', String(lines))
    node.dataset.lines = String(lines)
  })
}

export function useFit<T extends HTMLElement>(max: number, min: number, clampSelector?: string) {
  const ref = useRef<T>(null)
  const [size, setSize] = useState(max)

  const measure = useCallback(() => {
    const element = ref.current
    if (!element) return
    const fits = (candidate: number) => {
      element.style.fontSize = `${candidate}px`
      return (
        element.scrollHeight <= element.clientHeight + leadingSlack(element, candidate) &&
        element.scrollWidth <= element.clientWidth
      )
    }
    element.style.overflowWrap = ''
    if (clampSelector) clampLines(element, clampSelector, null)
    let best = fitSize(fits, max, min)
    if (!fits(best)) {
      element.style.overflowWrap = 'anywhere'
      best = fitSize(fits, max, min)
    }
    element.style.fontSize = `${best}px`
    if (clampSelector && !fits(best)) {
      const lines = fitSize(
        (candidate) => {
          clampLines(element, clampSelector, candidate)
          return fits(best)
        },
        MAX_CLAMP_LINES,
        1,
      )
      clampLines(element, clampSelector, lines)
    }
    setSize(best)
  }, [max, min, clampSelector])

  useLayoutEffect(() => {
    measure()
  })

  useEffect(() => {
    let current = true
    void document.fonts?.ready.then(() => {
      if (current) measure()
    })
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => measure())
    if (observer && ref.current) observer.observe(ref.current)
    return () => {
      current = false
      observer?.disconnect()
    }
  }, [measure])

  return { ref, size }
}
