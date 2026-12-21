import { afterEach, vi } from 'vitest'

export type Box = { clientHeight: number; clientWidth: number }

export function stubLayout(
  box: Box,
  contentHeight: (el: HTMLElement) => number,
  clientHeightOf?: (el: HTMLElement) => number | undefined,
) {
  Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
    configurable: true,
    get(this: HTMLElement) {
      return contentHeight(this)
    },
  })
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get(this: HTMLElement) {
      return clientHeightOf?.(this) ?? box.clientHeight
    },
  })
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get() {
      return box.clientWidth
    },
  })
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
    configurable: true,
    get() {
      return 0
    },
  })
}

export function fontSizeOf(el: HTMLElement) {
  return parseFloat(el.style.fontSize) || 0
}

export type ResizeCallback = () => void

export function stubResizeObserver() {
  const callbacks: ResizeCallback[] = []
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: ResizeCallback) {
        callbacks.push(callback)
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  return callbacks
}

export function trackResizeObservers() {
  const tally = { created: 0, disconnected: 0 }
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor() {
        tally.created += 1
      }
      observe() {}
      unobserve() {}
      disconnect() {
        tally.disconnected += 1
      }
    },
  )
  return tally
}

afterEach(() => {
  for (const key of ['scrollHeight', 'clientHeight', 'clientWidth', 'scrollWidth']) {
    delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key]
  }
  vi.unstubAllGlobals()
  delete (document as unknown as Record<string, unknown>).fonts
})
