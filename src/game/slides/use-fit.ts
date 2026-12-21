import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { fitSize } from './fit'

const CONTENT_AREA = 1.2102

function leadingSlack(element: HTMLElement, size: number) {
  const lineHeight = parseFloat(getComputedStyle(element).lineHeight)
  if (!Number.isFinite(lineHeight)) return 0
  return Math.max(0, Math.ceil((size * CONTENT_AREA - lineHeight) / 2))
}

export function useFit<T extends HTMLElement>(max: number, min: number) {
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
    let best = fitSize(fits, max, min)
    if (!fits(best)) {
      element.style.overflowWrap = 'anywhere'
      best = fitSize(fits, max, min)
    }
    element.style.fontSize = `${best}px`
    setSize(best)
  }, [max, min])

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
