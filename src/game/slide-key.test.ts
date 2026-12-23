import { expect, test } from 'vitest'
import { comesAfter, slideKey } from './slide-key'

test('names each slide by the step it belongs to', () => {
  expect(slideKey({ kind: 'lobby', quizName: 'Q', teams: null })).toBe('lobby')
  expect(slideKey({ kind: 'category', quizName: 'Q', position: 4, name: 'x' })).toBe('c4')
  expect(
    slideKey({ kind: 'question', categoryPosition: 4, categoryName: 'x', number: 2, text: '?', media: null }),
  ).toBe('c4q2')
  expect(slideKey({ kind: 'answers', quizName: 'Q', round: 2, categories: [] })).toBe('r2-answers')
  const revealed = {
    kind: 'answers' as const,
    quizName: 'Q',
    round: 2 as const,
    categories: [{ position: 4, name: 'x', items: [{ question: 'q', answer: 'a' }] }],
  }
  expect(slideKey(revealed)).toBe('r2-answers')
  const board = { kind: 'scoreboard' as const, quizName: 'Q', round: 3 as const, rows: [], pages: 2, total: 13 }
  expect(slideKey({ ...board, page: 1 })).toBe('r3-scores')
  expect(slideKey({ ...board, page: 2 })).toBe('r3-scores-2')
  expect(slideKey({ kind: 'tiebreak-question', quizName: 'Q', text: '?', media: null })).toBe('tb1')
  expect(slideKey({ kind: 'tiebreak-answer', quizName: 'Q', text: '?', answer: 1, guesses: [] })).toBe(
    'tb1-answer',
  )
  const final = { kind: 'final' as const, quizName: 'Q', rows: [], pages: 2, total: 20 }
  expect(slideKey({ ...final, page: 1 })).toBe('final')
  expect(slideKey({ ...final, page: 2 })).toBe('final-2')
})

test('knows which slide comes later in the game', () => {
  expect(comesAfter('c1q2', 'c1q1')).toBe(true)
  expect(comesAfter('c1q1', 'c1q2')).toBe(false)
  expect(comesAfter('c4', 'r1-scores')).toBe(true)
  expect(comesAfter('r1-answers', 'c3q5')).toBe(true)
  expect(comesAfter('final', 'tb1-answer')).toBe(true)
  expect(comesAfter('lobby', 'final-2')).toBe(false)
})
