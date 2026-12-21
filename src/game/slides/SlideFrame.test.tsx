import { act, render } from '@testing-library/react'
import { expect, test } from 'vitest'
import { SlideFrame } from './SlideFrame'
import { stubLayout, stubResizeObserver, trackResizeObservers } from './layout-stubs'

function parts(container: HTMLElement) {
  const frame = container.firstElementChild as HTMLElement
  const stage = frame.firstElementChild as HTMLElement
  return { frame, stage }
}

function scaleOf(stage: HTMLElement) {
  const match = /scale\(([\d.]+)\)/.exec(stage.style.transform)
  return match ? parseFloat(match[1]) : NaN
}

test('draws the slide on a 1440 by 810 stage', () => {
  const { container, getByText } = render(
    <SlideFrame>
      <p>Treść</p>
    </SlideFrame>,
  )
  const { stage } = parts(container)
  expect(stage.style.width).toBe('1440px')
  expect(stage.style.height).toBe('810px')
  expect(stage.contains(getByText('Treść'))).toBe(true)
})

test('stops watching its container when it is removed', () => {
  const tally = trackResizeObservers()
  stubLayout({ clientWidth: 800, clientHeight: 600 }, () => 0)
  const { unmount } = render(<SlideFrame>x</SlideFrame>)
  expect(tally.created).toBe(1)
  unmount()
  expect(tally.disconnected).toBe(1)
})

test('scales the stage up to fill a larger container', () => {
  stubLayout({ clientWidth: 2880, clientHeight: 1620 }, () => 0)
  const { container } = render(<SlideFrame>x</SlideFrame>)
  expect(scaleOf(parts(container).stage)).toBeCloseTo(2, 5)
})

test('scales the stage down by the tighter side', () => {
  stubLayout({ clientWidth: 800, clientHeight: 600 }, () => 0)
  const { container } = render(<SlideFrame>x</SlideFrame>)
  expect(scaleOf(parts(container).stage)).toBeCloseTo(800 / 1440, 5)
})

test('scales by the height when the container is tall and narrow', () => {
  stubLayout({ clientWidth: 1920, clientHeight: 405 }, () => 0)
  const { container } = render(<SlideFrame>x</SlideFrame>)
  expect(scaleOf(parts(container).stage)).toBeCloseTo(0.5, 5)
})

test('centres the stage in its container', () => {
  const { container } = render(<SlideFrame>x</SlideFrame>)
  const { stage } = parts(container)
  expect(stage.style.left).toBe('50%')
  expect(stage.style.top).toBe('50%')
  expect(stage.style.transform).toContain('translate(-50%, -50%)')
})

test('hides anything that would overflow so no scrollbars appear', () => {
  const { container } = render(<SlideFrame>x</SlideFrame>)
  expect(parts(container).frame.className).toContain('overflow-hidden')
})

test('scales again when the container is resized', () => {
  const size = { clientWidth: 1440, clientHeight: 810 }
  const callbacks = stubResizeObserver()
  stubLayout(size, () => 0)
  const { container } = render(<SlideFrame>x</SlideFrame>)
  expect(scaleOf(parts(container).stage)).toBeCloseTo(1, 5)
  size.clientWidth = 720
  size.clientHeight = 405
  act(() => callbacks.forEach((callback) => callback()))
  expect(scaleOf(parts(container).stage)).toBeCloseTo(0.5, 5)
})
