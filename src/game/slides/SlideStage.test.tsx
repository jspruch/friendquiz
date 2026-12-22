import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { SlidePayload } from '../slide-types'
import { SLIDE_MS, SlideStage } from './SlideStage'

vi.mock('./SlideView', () => ({
  SlideView: ({ payload, clip, still }: { payload: SlidePayload; clip?: unknown; still?: boolean }) => (
    <div data-clip={String(Boolean(clip))} data-still={String(Boolean(still))}>
      {payload.kind === 'question' ? `${payload.text}` : payload.kind}
    </div>
  ),
}))

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

function question(number: number, text = `Pytanie ${number}`): SlidePayload {
  return { kind: 'question', categoryPosition: 1, categoryName: 'Geografia', number, text, media: null }
}

const clip = { command: { playing: false, restarts: 0, volume: 80 }, onState: () => {} }

function slides(container: HTMLElement) {
  return Array.from(container.querySelectorAll<HTMLElement>('[data-slide]')).map((element) => ({
    role: element.dataset.slide,
    text: element.textContent,
    className: element.className,
    still: element.firstElementChild?.getAttribute('data-still'),
    clip: element.firstElementChild?.getAttribute('data-clip'),
  }))
}

test('shows the first slide without moving it', () => {
  const { container } = render(<SlideStage payload={question(1)} clip={clip} />)
  const [only] = slides(container)
  expect(slides(container)).toHaveLength(1)
  expect(only.text).toBe('Pytanie 1')
  expect(only.className).not.toContain('animate-in')
})

test('slides the next slide in from the right and the old one out to the left', () => {
  const view = render(<SlideStage payload={question(1)} clip={clip} />)
  view.rerender(<SlideStage payload={question(2)} clip={clip} />)
  const [leaving, current] = slides(view.container)
  expect(leaving).toMatchObject({ role: 'leaving', text: 'Pytanie 1' })
  expect(leaving.className).toContain('slide-out-to-left')
  expect(current).toMatchObject({ role: 'current', text: 'Pytanie 2' })
  expect(current.className).toContain('slide-in-from-right')
})

test('slides the other way when the presenter goes back', () => {
  const view = render(<SlideStage payload={question(2)} clip={clip} />)
  view.rerender(<SlideStage payload={question(1)} clip={clip} />)
  const [leaving, current] = slides(view.container)
  expect(leaving.className).toContain('slide-out-to-right')
  expect(current.className).toContain('slide-in-from-left')
})

test('removes the old slide once the move is over', async () => {
  const view = render(<SlideStage payload={question(1)} clip={clip} />)
  view.rerender(<SlideStage payload={question(2)} clip={clip} />)
  await act(() => vi.advanceTimersByTimeAsync(SLIDE_MS - 1))
  expect(slides(view.container)).toHaveLength(2)
  await act(() => vi.advanceTimersByTimeAsync(1))
  expect(slides(view.container).map((slide) => slide.text)).toEqual(['Pytanie 2'])
})

test('plays a clip only on the new slide and shows the old one still', () => {
  const view = render(<SlideStage payload={question(1)} clip={clip} />)
  view.rerender(<SlideStage payload={question(2)} clip={clip} />)
  const [leaving, current] = slides(view.container)
  expect(leaving).toMatchObject({ still: 'true', clip: 'false' })
  expect(current).toMatchObject({ still: 'false', clip: 'true' })
})

test('updates the same slide in place without moving it', () => {
  const view = render(<SlideStage payload={question(1)} clip={clip} />)
  view.rerender(<SlideStage payload={question(1, 'Pytanie 1 poprawione')} clip={clip} />)
  const all = slides(view.container)
  expect(all).toHaveLength(1)
  expect(all[0].text).toBe('Pytanie 1 poprawione')
  expect(all[0].className).not.toContain('animate-in')
})

test('moves for 350 ms', () => {
  expect(SLIDE_MS).toBe(350)
  const view = render(<SlideStage payload={question(1)} clip={clip} />)
  view.rerender(<SlideStage payload={question(2)} clip={clip} />)
  for (const slide of slides(view.container)) expect(slide.className).toContain('duration-350')
})

test('turns the animation off when the device asks for less motion', () => {
  const view = render(<SlideStage payload={question(1)} clip={clip} />)
  view.rerender(<SlideStage payload={question(2)} clip={clip} />)
  for (const slide of slides(view.container)) expect(slide.className).toContain('motion-reduce:animate-none')
})
