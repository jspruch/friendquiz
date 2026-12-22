import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import type { Guess } from '../slide-types'
import { TieBreakAnswerSlide } from './TieBreakAnswerSlide'

function guess(index: number, value: number, difference: number, closest = false): Guess {
  return {
    team: { id: `t${index}`, name: `Drużyna ${index + 1}`, color: index },
    guess: value,
    difference,
    closest,
  }
}

function show(props: Partial<Parameters<typeof TieBreakAnswerSlide>[0]> = {}) {
  return render(
    <TieBreakAnswerSlide
      quizName="Świąteczny Quiz 2026"
      text="Jak wysoka jest Mount Everest w metrach?"
      answer={8849}
      guesses={[guess(0, 8861, 12, true), guess(1, 8800, 49), guess(2, 9000, 151)]}
      {...props}
    />,
  )
}

test('shows the question small, the label and the answer', () => {
  show()
  expect(screen.getByText('Jak wysoka jest Mount Everest w metrach?')).toBeTruthy()
  expect(screen.getByText('Poprawna odpowiedź')).toBeTruthy()
  expect(screen.getByText('Dogrywka')).toBeTruthy()
  expect(screen.getByText('Świąteczny Quiz 2026')).toBeTruthy()
})

test('writes the answer in Polish format with thousands separated', () => {
  show()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('8\u00a0849')
})

test('writes a decimal answer with a comma', () => {
  show({ answer: 1234.5 })
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('1\u00a0234,5')
})

test('lists the teams from closest to furthest with guess and difference', () => {
  show({ guesses: [guess(2, 9000, 151), guess(0, 8861, 12, true), guess(1, 8800, 49)] })
  const rows = Array.from(document.querySelectorAll('li')).map((item) => item.textContent)
  expect(rows[0]).toContain('Drużyna 1')
  expect(rows[0]).toContain('8\u00a0861')
  expect(rows[0]).toContain('różnica 12')
  expect(rows[1]).toContain('Drużyna 2')
  expect(rows[1]).toContain('różnica 49')
  expect(rows[2]).toContain('Drużyna 3')
  expect(rows[2]).toContain('różnica 151')
})

test('lists a team without an answer last with the text brak odpowiedzi and no difference', () => {
  const silent: Guess = {
    team: { id: 'tx', name: 'Cisi', color: 3 },
    guess: null,
    difference: null,
    closest: false,
  }
  show({ guesses: [silent, guess(0, 8861, 12, true), guess(1, 8800, 49)] })
  const rows = Array.from(document.querySelectorAll('li')).map((item) => item.textContent)
  expect(rows[2]).toContain('Cisi')
  expect(rows[2]).toContain('brak odpowiedzi')
  expect(rows[2]).not.toContain('różnica')
})

test('marks only the closest team', () => {
  show()
  expect(screen.getAllByText('Najbliżej').length).toBe(1)
  expect(screen.getByText('Drużyna 1').closest('li')?.textContent).toContain('Najbliżej')
})

test('marks every team that is equally close', () => {
  show({ guesses: [guess(0, 8850, 1, true), guess(1, 8848, 1, true), guess(2, 9000, 151)] })
  expect(screen.getAllByText('Najbliżej').length).toBe(2)
  expect(screen.getByText('Drużyna 3').closest('li')?.textContent).not.toContain('Najbliżej')
})

test('shows the team colour bar', () => {
  show()
  const bar = screen.getByText('Drużyna 2').previousElementSibling as HTMLElement
  expect(bar.style.backgroundColor).toContain('team-2')
})

test('shows all 30 guesses', () => {
  const guesses = Array.from({ length: 30 }, (_, index) => guess(index, 8000 + index, 849 - index, index === 29))
  show({ guesses })
  expect(document.querySelectorAll('li').length).toBe(30)
})

test('shows a 500-character question and a huge answer in full', () => {
  const long = 'słowo '.repeat(83).trim()
  show({ text: long, answer: 123456789012 })
  expect(screen.getByText(long)).toBeTruthy()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('123\u00a0456\u00a0789\u00a0012')
})
