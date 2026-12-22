import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { SlidePayload } from '../slide-types'
import { SLIDE_MS, SlideStage } from './SlideStage'

vi.mock('./SlideView', () => ({
  SlideBody: ({ payload, clip, still }: { payload: SlidePayload; clip?: unknown; still?: boolean }) => (
    <div data-clip={String(Boolean(clip))} data-still={String(Boolean(still))}>
      {payload.kind === 'question' ? payload.text : payload.kind}
    </div>
  ),
}))

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

function question(number: number, text = `Pytanie ${number}`, category = 1): SlidePayload {
  return { kind: 'question', categoryPosition: category, categoryName: 'Geografia', number, text, media: null }
}

const category: SlidePayload = { kind: 'category', quizName: 'Quiz', position: 2, name: 'Historia' }
const lobby: SlidePayload = { kind: 'lobby', quizName: 'Quiz', teams: null }
const tieBreak: SlidePayload = { kind: 'tiebreak-question', quizName: 'Quiz', text: 'Ile?', media: null }

const clip = { command: { playing: false, restarts: 0, volume: 80 }, onState: () => {} }

function bodies(container: HTMLElement) {
  return Array.from(container.querySelectorAll<HTMLElement>('[data-slide]')).map((element) => ({
    role: element.dataset.slide,
    text: element.textContent,
    className: element.className,
    color: element.style.color,
    still: element.firstElementChild?.getAttribute('data-still'),
    clip: element.firstElementChild?.getAttribute('data-clip'),
  }))
}

function headers(container: HTMLElement) {
  return Array.from(container.querySelectorAll<HTMLElement>('[data-header]')).map((element) => ({
    role: element.dataset.header,
    text: element.textContent,
    className: element.className,
  }))
}

const stage = (container: HTMLElement) => container.querySelector('[data-stage]') as HTMLElement
const band = (container: HTMLElement) => container.querySelector('[data-stage-band]') as HTMLElement

test('shows the first slide without moving anything', () => {
  const { container } = render(<SlideStage payload={question(1)} clip={clip} />)
  expect(bodies(container)).toHaveLength(1)
  expect(bodies(container)[0].className).not.toContain('animate-in')
  expect(headers(container)).toEqual([expect.objectContaining({ role: 'current', className: '' })])
})

test('slides only the content: in from the right, the old one out to the left', () => {
  const view = render(<SlideStage payload={question(1)} clip={clip} />)
  view.rerender(<SlideStage payload={question(2)} clip={clip} />)
  const [leaving, current] = bodies(view.container)
  expect(leaving).toMatchObject({ role: 'leaving', text: 'Pytanie 1' })
  expect(leaving.className).toContain('slide-out-to-left')
  expect(current).toMatchObject({ role: 'current', text: 'Pytanie 2' })
  expect(current.className).toContain('slide-in-from-right')
})

test('slides the other way when the presenter goes back', () => {
  const view = render(<SlideStage payload={question(2)} clip={clip} />)
  view.rerender(<SlideStage payload={question(1)} clip={clip} />)
  const [leaving, current] = bodies(view.container)
  expect(leaving.className).toContain('slide-out-to-right')
  expect(current.className).toContain('slide-in-from-left')
})

test('keeps the header in place and only changes the question number in it', () => {
  const view = render(<SlideStage payload={question(1)} clip={clip} />)
  view.rerender(<SlideStage payload={question(2)} clip={clip} />)
  const all = headers(view.container)
  expect(all).toHaveLength(1)
  expect(all[0].text).toContain('Pytanie 2 / 5')
  const number = view.container.querySelector('[data-header] strong span') as HTMLElement
  expect(number.className).toContain('slide-in-from-bottom-2')
})

test('fades the old header out and the new one in when the header changes kind', () => {
  const view = render(<SlideStage payload={category} clip={clip} />)
  view.rerender(<SlideStage payload={question(1, 'Pytanie 1', 2)} clip={clip} />)
  const [leaving, current] = headers(view.container)
  expect(leaving.role).toBe('leaving')
  expect(leaving.className).toContain('fade-out')
  expect(leaving.className).toContain('duration-150')
  expect(current.role).toBe('current')
  expect(current.className).toContain('fade-in')
  expect(current.className).toContain('delay-100')
  expect(current.text).toContain('Pytanie 1 / 5')
})

test('blends the background to the colour of the new slide', () => {
  const view = render(<SlideStage payload={question(1)} clip={clip} />)
  expect(stage(view.container).style.backgroundColor).toBe('rgb(30, 27, 75)')
  view.rerender(<SlideStage payload={category} clip={clip} />)
  expect(stage(view.container).style.backgroundColor).toBe('var(--color-category-2)')
  expect(stage(view.container).className).toContain('transition-[background-color]')
  expect(stage(view.container).className).toContain('duration-350')
})

test('opens and closes the header band smoothly for the lobby, which has none', () => {
  const view = render(<SlideStage payload={lobby} clip={clip} />)
  expect(band(view.container).style.gridTemplateRows).toBe('0fr')
  expect(headers(view.container)).toEqual([])
  view.rerender(<SlideStage payload={category} clip={clip} />)
  expect(band(view.container).style.gridTemplateRows).toBe('1fr')
  expect(band(view.container).className).toContain('transition-[grid-template-rows,background-color]')
})

test('gives each slide its own text colour while they move', () => {
  const view = render(<SlideStage payload={question(1)} clip={clip} />)
  view.rerender(<SlideStage payload={tieBreak} clip={clip} />)
  const [leaving, current] = bodies(view.container)
  expect(leaving.color).toBe('rgb(255, 255, 255)')
  expect(current.color).toBe('rgb(30, 27, 75)')
})

test('removes the old slide and header once the move is over', async () => {
  const view = render(<SlideStage payload={category} clip={clip} />)
  view.rerender(<SlideStage payload={question(1, 'Pytanie 1', 2)} clip={clip} />)
  await act(() => vi.advanceTimersByTimeAsync(SLIDE_MS - 1))
  expect(bodies(view.container)).toHaveLength(2)
  expect(headers(view.container)).toHaveLength(2)
  await act(() => vi.advanceTimersByTimeAsync(1))
  expect(bodies(view.container).map((slide) => slide.text)).toEqual(['Pytanie 1'])
  expect(headers(view.container).map((header) => header.role)).toEqual(['current'])
})

test('plays a clip only on the new slide and shows the old one still', () => {
  const view = render(<SlideStage payload={question(1)} clip={clip} />)
  view.rerender(<SlideStage payload={question(2)} clip={clip} />)
  const [leaving, current] = bodies(view.container)
  expect(leaving).toMatchObject({ still: 'true', clip: 'false' })
  expect(current).toMatchObject({ still: 'false', clip: 'true' })
})

test('updates the same slide in place without moving it', () => {
  const view = render(<SlideStage payload={question(1)} clip={clip} />)
  view.rerender(<SlideStage payload={question(1, 'Pytanie 1 poprawione')} clip={clip} />)
  const all = bodies(view.container)
  expect(all).toHaveLength(1)
  expect(all[0].text).toBe('Pytanie 1 poprawione')
  expect(all[0].className).not.toContain('animate-in')
})

test('moves for 350 ms', () => {
  expect(SLIDE_MS).toBe(350)
  const view = render(<SlideStage payload={question(1)} clip={clip} />)
  view.rerender(<SlideStage payload={question(2)} clip={clip} />)
  for (const slide of bodies(view.container)) expect(slide.className).toContain('duration-350')
})

test('turns every animation off when the device asks for less motion', () => {
  const view = render(<SlideStage payload={category} clip={clip} />)
  view.rerender(<SlideStage payload={question(1, 'Pytanie 1', 2)} clip={clip} />)
  for (const slide of bodies(view.container)) expect(slide.className).toContain('motion-reduce:animate-none')
  for (const header of headers(view.container)) {
    expect(header.className).toContain('motion-reduce:animate-none')
  }
  expect(stage(view.container).className).toContain('motion-reduce:transition-none')
  expect(band(view.container).className).toContain('motion-reduce:transition-none')
})
