import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { useWideScreen } from './use-wide-screen'

function stubMatchMedia(initial: boolean) {
  let matches = initial
  const listeners = new Set<() => void>()
  const queries: string[] = []
  window.matchMedia = vi.fn((query: string) => {
    queries.push(query)
    return {
      get matches() {
        return matches
      },
      media: query,
      addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
    }
  }) as unknown as typeof window.matchMedia
  return {
    queries,
    listeners,
    set(next: boolean) {
      matches = next
      for (const listener of [...listeners]) listener()
    },
  }
}

afterEach(() => {
  Reflect.deleteProperty(window, 'matchMedia')
})

test('is true on a screen at least 768px wide', () => {
  const media = stubMatchMedia(true)
  const { result } = renderHook(() => useWideScreen())
  expect(result.current).toBe(true)
  expect(media.queries).toContain('(min-width: 768px)')
})

test('is false on a narrower screen', () => {
  stubMatchMedia(false)
  const { result } = renderHook(() => useWideScreen())
  expect(result.current).toBe(false)
})

test('follows the screen when it is rotated across 768px', () => {
  const media = stubMatchMedia(false)
  const { result } = renderHook(() => useWideScreen())
  act(() => media.set(true))
  expect(result.current).toBe(true)
  act(() => media.set(false))
  expect(result.current).toBe(false)
})

test('stops listening when the component goes away', () => {
  const media = stubMatchMedia(true)
  const { unmount } = renderHook(() => useWideScreen())
  expect(media.listeners.size).toBe(1)
  unmount()
  expect(media.listeners.size).toBe(0)
})

test('assumes a wide screen when the browser cannot match media', () => {
  const { result } = renderHook(() => useWideScreen())
  expect(result.current).toBe(true)
})
