import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import type { Team } from '../slide-types'
import { LobbySlide } from './LobbySlide'

function teams(count: number): Team[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `t${index}`,
    name: `Drużyna ${index + 1}`,
    color: index,
  }))
}

test('shows the quiz name, the tagline and the closing line', () => {
  render(<LobbySlide quizName="Świąteczny Quiz 2026" teams={null} />)
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Świąteczny Quiz 2026')
  expect(screen.getByText('Wieczór quizowy')).toBeTruthy()
  expect(screen.getByText('9 kategorii · 45 pytań')).toBeTruthy()
  expect(screen.getByText('Weźcie długopisy i karty odpowiedzi – zaraz zaczynamy!')).toBeTruthy()
})

test('shows three round boxes with the colours of categories 1, 4 and 7', () => {
  render(<LobbySlide quizName="Quiz" teams={null} />)
  const expected = [
    ['Runda 1', 'Kategorie 1–3', 'category-1'],
    ['Runda 2', 'Kategorie 4–6', 'category-4'],
    ['Runda 3', 'Kategorie 7–9', 'category-7'],
  ]
  for (const [round, range, color] of expected) {
    const box = screen.getByText(round).parentElement as HTMLElement
    expect(box.textContent).toContain(range)
    expect(box.style.borderTopColor).toContain(color)
  }
})

test('shows no team list when teams are hidden', () => {
  render(<LobbySlide quizName="Quiz" teams={null} />)
  expect(screen.queryByLabelText('Drużyny')).toBeNull()
})

test('shows team names with their colour bars', () => {
  render(<LobbySlide quizName="Quiz" teams={teams(3)} />)
  const list = screen.getByLabelText('Drużyny')
  expect(list.textContent).toContain('Drużyna 1')
  expect(list.textContent).toContain('Drużyna 3')
  const bar = screen.getByText('Drużyna 2').previousElementSibling as HTMLElement
  expect(bar.style.backgroundColor).toContain('team-2')
})

test('reuses team colours after the sixth team', () => {
  render(<LobbySlide quizName="Quiz" teams={teams(7)} />)
  const bar = screen.getByText('Drużyna 7').previousElementSibling as HTMLElement
  expect(bar.style.backgroundColor).toContain('team-1)')
})

test('shows all 30 teams', () => {
  render(<LobbySlide quizName="Quiz" teams={teams(30)} />)
  expect(screen.getByLabelText('Drużyny').children.length).toBe(30)
})

test('puts the team list between the round boxes and the closing line', () => {
  render(<LobbySlide quizName="Quiz" teams={teams(2)} />)
  const rounds = screen.getByText('Runda 3').parentElement?.parentElement as HTMLElement
  const list = screen.getByLabelText('Drużyny')
  const closing = screen.getByText('Weźcie długopisy i karty odpowiedzi – zaraz zaczynamy!')
  expect(rounds.nextElementSibling).toBe(list)
  expect(list.nextElementSibling).toBe(closing)
})
