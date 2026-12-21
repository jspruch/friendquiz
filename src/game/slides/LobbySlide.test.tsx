import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import type { Team } from '../slide-types'
import { fontSizeOf, stubLayout, trackResizeObservers } from './layout-stubs'
import { LobbySlide } from './LobbySlide'

function teams(count: number): Team[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `t${index}`,
    name: `Drużyna ${index + 1}`,
    color: index,
  }))
}

test('stops watching the team list when the slide is removed', () => {
  const tally = trackResizeObservers()
  stubLayout({ clientHeight: 400, clientWidth: 600 }, () => 0)
  const { unmount } = render(<LobbySlide quizName="Quiz" teams={teams(5)} />)
  expect(tally.created).toBeGreaterThan(0)
  unmount()
  expect(tally.disconnected).toBe(tally.created)
})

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

function shownTeams() {
  const list = screen.getByLabelText('Drużyny')
  return Array.from(list.children).filter(
    (chip) => (chip as HTMLElement).style.display !== 'none' && !chip.textContent?.startsWith('+'),
  )
}

function listContent(visibleHeight: (visible: number, size: number) => number) {
  return (el: HTMLElement) => {
    if (el.getAttribute('aria-label') !== 'Drużyny') return 0
    const visible = Array.from(el.children).filter(
      (chip) => (chip as HTMLElement).style.display !== 'none',
    ).length
    return visibleHeight(visible, fontSizeOf(el))
  }
}

test('shows all 30 teams at a readable size when they fit', () => {
  stubLayout({ clientHeight: 300, clientWidth: 1312 }, listContent(() => 100))
  render(<LobbySlide quizName="Quiz" teams={teams(30)} />)
  expect(shownTeams().length).toBe(30)
  expect((screen.getByLabelText('Drużyny').lastElementChild as HTMLElement).style.display).toBe('none')
  expect(screen.getByLabelText('Drużyny').style.fontSize).toBe('26px')
})

test('never shrinks team names below 16px', () => {
  stubLayout({ clientHeight: 300, clientWidth: 1312 }, listContent((visible, size) => visible * size * 1.9))
  render(<LobbySlide quizName="Quiz" teams={teams(30)} />)
  expect(parseInt(screen.getByLabelText('Drużyny').style.fontSize)).toBeGreaterThanOrEqual(16)
})

test('shows as many teams as fit and ends with the number left', () => {
  stubLayout({ clientHeight: 300, clientWidth: 1312 }, listContent((visible) => visible * 30))
  render(<LobbySlide quizName="Quiz" teams={teams(30)} />)
  expect(shownTeams().length).toBe(9)
  expect(screen.getByText('+21')).toBeTruthy()
  expect((screen.getByText('+21') as HTMLElement).style.display).not.toBe('none')
})

test('uses more columns for more teams', () => {
  stubLayout({ clientHeight: 120, clientWidth: 1312 }, listContent(() => 10))
  const { unmount } = render(<LobbySlide quizName="Quiz" teams={teams(3)} />)
  const few = screen.getByLabelText('Drużyny').style.gridTemplateColumns
  unmount()
  render(<LobbySlide quizName="Quiz" teams={teams(30)} />)
  const many = screen.getByLabelText('Drużyny').style.gridTemplateColumns
  const count = (value: string) => parseInt(/repeat\((\d+)/.exec(value)?.[1] ?? '0')
  expect(count(many)).toBeGreaterThan(count(few))
})

test('puts the team list between the round boxes and the closing line', () => {
  render(<LobbySlide quizName="Quiz" teams={teams(2)} />)
  const rounds = screen.getByText('Runda 3').parentElement?.parentElement as HTMLElement
  const list = screen.getByLabelText('Drużyny')
  const closing = screen.getByText('Weźcie długopisy i karty odpowiedzi – zaraz zaczynamy!')
  expect(rounds.nextElementSibling).toBe(list)
  expect(list.nextElementSibling).toBe(closing)
})
