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

const team = { id: 't1', name: 'Quizowe Lisy', color: 0 }

test('shows the scoreboard for a scoreboard payload', () => {
  render(
    <SlideView
      payload={{
        kind: 'scoreboard',
        quizName: 'Quiz A',
        round: 1,
        rows: [{ team, place: 1, change: null, points: [1, 2, 3], total: 6 }],
        page: 1,
        pages: 1,
        total: 1,
      }}
    />,
  )
  expect(screen.getByText('Po rundzie 1 z 3 · kategorie 1–3')).toBeTruthy()
})

test('shows the tie-breaker question for a tie-breaker question payload', () => {
  render(
    <SlideView
      payload={{ kind: 'tiebreak-question', quizName: 'Quiz A', text: 'Ile?', media: null, teams: [team] }}
    />,
  )
  expect(screen.getByText('Grają: Quizowe Lisy')).toBeTruthy()
})

test('shows the tie-breaker answer for a tie-breaker answer payload', () => {
  render(
    <SlideView
      payload={{
        kind: 'tiebreak-answer',
        quizName: 'Quiz A',
        text: 'Ile?',
        answer: 42,
        guesses: [{ team, guess: 40, difference: 2, closest: true }],
      }}
    />,
  )
  expect(screen.getByText('Poprawna odpowiedź')).toBeTruthy()
})

test('shows the final results for a final payload', () => {
  render(
    <SlideView
      payload={{
        kind: 'final',
        quizName: 'Quiz A',
        rows: [{ team, place: 1, rounds: [1, 2, 3], total: 6 }],
        page: 1,
        pages: 1,
        total: 1,
      }}
    />,
  )
  expect(screen.getByText('Wyniki końcowe · maks. 45 pkt')).toBeTruthy()
})
