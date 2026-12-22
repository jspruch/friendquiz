import { expect, test } from 'vitest'
import { chromeOf } from './chrome'

test('gives the lobby a dark background and no header', () => {
  expect(chromeOf({ kind: 'lobby', quizName: 'Q', teams: null })).toEqual({
    background: '#1E1B4B',
    band: '#1E1B4B',
    text: '#FFFFFF',
    header: null,
  })
})

test('colours a category intro with its category under a dark header with progress', () => {
  const chrome = chromeOf({ kind: 'category', quizName: 'Q', position: 5, name: 'x' })
  expect(chrome.background).toBe('var(--color-category-5)')
  expect(chrome.band).toBe('#1E1B4B')
  expect(chrome.header).toEqual({
    kind: 'bar',
    quizName: 'Q',
    right: 'Runda 2',
    accent: false,
    bordered: false,
    category: 5,
  })
})

test('gives a question the question header with its category and number', () => {
  const chrome = chromeOf({
    kind: 'question',
    categoryPosition: 3,
    categoryName: '',
    number: 4,
    text: '?',
    media: null,
  })
  expect(chrome.header).toEqual({
    kind: 'question',
    categoryPosition: 3,
    categoryTitle: 'Kategoria 3',
    number: 4,
  })
})

test('makes the tie-breaker yellow with dark text and a highlighted label', () => {
  const chrome = chromeOf({ kind: 'tiebreak-answer', quizName: 'Q', text: '?', answer: 1, guesses: [] })
  expect(chrome.background).toBe('#FBBF24')
  expect(chrome.text).toBe('#1E1B4B')
  expect(chrome.header).toMatchObject({ kind: 'bar', right: 'Dogrywka', accent: true })
})

test('labels the scoreboards and the final results in their header', () => {
  const board = { kind: 'scoreboard' as const, quizName: 'Q', round: 2 as const, rows: [], page: 1, pages: 1, total: 0 }
  expect(chromeOf(board).header).toMatchObject({ right: 'Po rundzie 2 z 3 · kategorie 1–6', bordered: true })
  const final = { kind: 'final' as const, quizName: 'Q', rows: [], page: 1, pages: 1, total: 0 }
  expect(chromeOf(final).header).toMatchObject({ right: 'Wyniki końcowe · maks. 45 pkt' })
})
