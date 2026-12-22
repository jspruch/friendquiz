import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import type { HeaderSpec } from './chrome'
import { SlideHeader } from './SlideHeader'

const bar = (right: string): HeaderSpec => ({
  kind: 'bar',
  quizName: 'Quiz',
  right,
  accent: false,
  bordered: true,
  category: null,
})

test('swaps in only the text that changed when animated', () => {
  const view = render(<SlideHeader spec={bar('Runda 1 z 3')} animated />)
  expect(screen.getByText('Runda 1 z 3').className).not.toContain('animate-in')
  view.rerender(<SlideHeader spec={bar('Runda 2 z 3')} animated />)
  expect(screen.getByText('Runda 2 z 3').className).toContain('slide-in-from-bottom-2')
  expect(screen.getByText('Quiz').className).not.toContain('animate-in')
})

test('does not animate when it is not asked to', () => {
  const view = render(<SlideHeader spec={bar('Runda 1 z 3')} />)
  view.rerender(<SlideHeader spec={bar('Runda 2 z 3')} />)
  expect(screen.getByText('Runda 2 z 3').className).not.toContain('animate-in')
})

test('has the same fixed height for every kind of header, so nothing below it jumps', () => {
  const view = render(<SlideHeader spec={bar('Runda 1')} />)
  expect((view.container.firstElementChild as HTMLElement).className).toContain('h-[73px]')
  view.rerender(
    <SlideHeader spec={{ kind: 'question', categoryPosition: 1, categoryTitle: 'Geografia', number: 2 }} />,
  )
  expect((view.container.firstElementChild as HTMLElement).className).toContain('h-[73px]')
})

test('changes the colours of the progress dots smoothly', () => {
  const { container } = render(
    <SlideHeader
      spec={{ kind: 'question', categoryPosition: 1, categoryTitle: 'Geografia', number: 2 }}
      animated
    />,
  )
  const dots = container.querySelectorAll('[aria-label="Postęp pytań"] span')
  expect(dots).toHaveLength(5)
  for (const dot of dots) expect(dot.className).toContain('transition-colors')
})
