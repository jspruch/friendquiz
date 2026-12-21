import { act, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { FitText } from './FitText'
import { fontSizeOf, stubLayout, stubResizeObserver, trackResizeObservers } from './layout-stubs'

const box = { clientHeight: 100, clientWidth: 1000 }

function lineHeightFactor(el: HTMLElement) {
  return fontSizeOf(el) * (el.textContent ?? '').length
}

test('keeps the maximum size when the text fits', () => {
  stubLayout(box, (el) => lineHeightFactor(el) / 10)
  render(<FitText text={'a'.repeat(10)} max={72} min={12} />)
  expect(screen.getByText('a'.repeat(10)).style.fontSize).toBe('72px')
})

test('shrinks the text to the largest whole size that fits', () => {
  stubLayout(box, (el) => lineHeightFactor(el) / 10)
  render(<FitText text={'a'.repeat(30)} max={72} min={12} />)
  expect(screen.getByText('a'.repeat(30)).style.fontSize).toBe('33px')
})

test('stops at the minimum when nothing fits', () => {
  stubLayout(box, () => 10000)
  render(<FitText text="x" max={72} min={12} />)
  expect(screen.getByText('x').style.fontSize).toBe('12px')
})

test('fits again when the text changes', () => {
  stubLayout(box, (el) => lineHeightFactor(el) / 10)
  const { rerender } = render(<FitText text={'a'.repeat(30)} max={72} min={12} />)
  rerender(<FitText text={'b'.repeat(50)} max={72} min={12} />)
  expect(screen.getByText('b'.repeat(50)).style.fontSize).toBe('20px')
})

test('fits again when the box changes size', () => {
  const size = { clientHeight: 100, clientWidth: 1000 }
  const callbacks = stubResizeObserver()
  stubLayout(size, (el) => lineHeightFactor(el) / 10)
  render(<FitText text={'a'.repeat(30)} max={72} min={12} />)
  expect(screen.getByText('a'.repeat(30)).style.fontSize).toBe('33px')
  size.clientHeight = 50
  act(() => callbacks.forEach((callback) => callback()))
  expect(screen.getByText('a'.repeat(30)).style.fontSize).toBe('16px')
})

test('stops watching the box when the text is removed', () => {
  const tally = trackResizeObservers()
  stubLayout(box, () => 0)
  const { unmount } = render(<FitText text="abc" max={72} min={12} />)
  expect(tally.created).toBeGreaterThan(0)
  unmount()
  expect(tally.disconnected).toBe(tally.created)
})

test('fits again when the font has loaded', async () => {
  let loaded = false
  let resolve: () => void = () => {}
  const ready = new Promise<void>((done) => {
    resolve = done
  })
  Object.defineProperty(document, 'fonts', { configurable: true, value: { ready } })
  stubLayout(box, (el) => (lineHeightFactor(el) / 10) * (loaded ? 2 : 1))
  render(<FitText text={'a'.repeat(30)} max={72} min={12} />)
  expect(screen.getByText('a'.repeat(30)).style.fontSize).toBe('33px')
  loaded = true
  await act(async () => {
    resolve()
    await ready
  })
  expect(screen.getByText('a'.repeat(30)).style.fontSize).toBe('16px')
})

test('does not shrink text only because a tight line height cuts into its own leading', () => {
  stubLayout(
    { clientHeight: 0, clientWidth: 1000 },
    (el) => Math.round(fontSizeOf(el) * (1.05 + (1.2102 - 1.05) / 2)),
    (el) => Math.round(fontSizeOf(el) * 1.05),
  )
  const real = window.getComputedStyle.bind(window)
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element) => {
    const style = real(el)
    const size = parseFloat((el as HTMLElement).style.fontSize)
    return new Proxy(style, {
      get: (target, key) =>
        key === 'lineHeight' ? `${size * 1.05}px` : Reflect.get(target, key),
    })
  })
  render(<FitText text="Jedna linia" max={96} min={12} />)
  expect(screen.getByText('Jedna linia').style.fontSize).toBe('96px')
  vi.restoreAllMocks()
})

test('breaks a word only when it cannot fit even at the minimum size', () => {
  stubLayout(box, () => 0)
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
    configurable: true,
    get(this: HTMLElement) {
      return this.style.overflowWrap === 'anywhere' ? 0 : 5000
    },
  })
  render(<FitText text={'W'.repeat(100)} max={72} min={12} />)
  expect(screen.getByText('W'.repeat(100)).style.overflowWrap).toBe('anywhere')
})

test('keeps words whole when the text fits', () => {
  stubLayout(box, (el) => lineHeightFactor(el) / 10)
  render(<FitText text={'a'.repeat(30)} max={72} min={12} />)
  expect(screen.getByText('a'.repeat(30)).style.overflowWrap).toBe('')
})

test('renders the element it is asked to render', () => {
  render(<FitText as="h1" text="Tytuł" max={72} min={12} className="custom" />)
  const heading = screen.getByRole('heading', { level: 1 })
  expect(heading.textContent).toBe('Tytuł')
  expect(heading.className).toContain('custom')
})
