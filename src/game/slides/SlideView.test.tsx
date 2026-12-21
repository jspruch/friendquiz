import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import type { SlidePayload } from '../slide-types'
import { SlideView } from './SlideView'

test('shows the lobby for a lobby payload', () => {
  render(<SlideView payload={{ kind: 'lobby', quizName: 'Quiz A', teams: null }} />)
  expect(screen.getByText('Wieczór quizowy')).toBeTruthy()
})

test('shows the category intro for a category payload', () => {
  render(<SlideView payload={{ kind: 'category', quizName: 'Quiz A', position: 2, name: 'Sport' }} />)
  expect(screen.getByText('Kategoria 2 z 9')).toBeTruthy()
})

test('shows the question for a question payload', () => {
  const payload: SlidePayload = {
    kind: 'question',
    categoryPosition: 2,
    categoryName: 'Sport',
    number: 4,
    text: 'Ile graczy jest w drużynie?',
    media: null,
  }
  render(<SlideView payload={payload} />)
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ile graczy jest w drużynie?')
})

test('shows the answers for an answers payload', () => {
  render(
    <SlideView
      payload={{
        kind: 'answers',
        quizName: 'Quiz A',
        round: 1,
        categories: [{ position: 1, name: 'Sport', items: [{ question: 'Q', answer: 'A' }] }],
      }}
    />,
  )
  expect(screen.getByText('Runda 1 z 3')).toBeTruthy()
})

test('shows nothing for a kind it has no slide for yet', () => {
  const { container } = render(
    <SlideView payload={{ kind: 'final', quizName: 'Quiz A', rows: [], page: 1, pages: 1 }} />,
  )
  expect(container.textContent).toBe('')
})
