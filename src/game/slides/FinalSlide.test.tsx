import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import type { FinalRow } from '../slide-types'
import { FinalSlide } from './FinalSlide'

function row(index: number, place: number, total = 40 - index): FinalRow {
  return {
    team: { id: `t${index}`, name: `Drużyna ${index + 1}`, color: index },
    place,
    rounds: [10, 11, 12],
    total,
  }
}

function distinct(count: number) {
  return Array.from({ length: count }, (_, index) => row(index, index + 1))
}

function show(rows: FinalRow[], page = 1, pages = 1) {
  return render(<FinalSlide quizName="Świąteczny Quiz 2026" rows={rows} page={page} pages={pages} />)
}

function step(name: string) {
  return screen.getByText(name).parentElement as HTMLElement
}

function stepBox(name: string) {
  return step(name).lastElementChild as HTMLElement
}

test('shows the header, the title and the maximum points', () => {
  show(distinct(6))
  expect(screen.getByText('Świąteczny Quiz 2026')).toBeTruthy()
  expect(screen.getByText('Wyniki końcowe · maks. 45 pkt')).toBeTruthy()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Zwycięzcy wieczoru')
})

test('puts the winner in the middle between second and third place', () => {
  show(distinct(6))
  const podium = Array.from(document.querySelectorAll('[data-step]')).map((element) => element.textContent)
  expect(podium.length).toBe(3)
  expect(podium[0]).toContain('Drużyna 2')
  expect(podium[1]).toContain('Drużyna 1')
  expect(podium[2]).toContain('Drużyna 3')
})

test('shows the place number and the points on each step', () => {
  show(distinct(6))
  expect(stepBox('Drużyna 1').textContent).toBe('1')
  expect(stepBox('Drużyna 2').textContent).toBe('2')
  expect(stepBox('Drużyna 3').textContent).toBe('3')
  expect(step('Drużyna 1').textContent).toContain('40 pkt')
})

test('colours the steps gold, silver and bronze with the team colour on top', () => {
  show(distinct(6))
  expect(stepBox('Drużyna 1').style.backgroundColor).toBe('rgb(251, 191, 36)')
  expect(stepBox('Drużyna 2').style.backgroundColor).toBe('rgb(203, 213, 225)')
  expect(stepBox('Drużyna 3').style.backgroundColor).toBe('rgb(217, 119, 6)')
  expect(stepBox('Drużyna 2').style.borderTopColor).toContain('team-2')
})

test('makes the winner step the highest', () => {
  show(distinct(6))
  const height = (name: string) => parseInt(stepBox(name).style.height)
  expect(height('Drużyna 1')).toBeGreaterThan(height('Drużyna 2'))
  expect(height('Drużyna 2')).toBeGreaterThan(height('Drużyna 3'))
})

test('lists the remaining places in a table', () => {
  show(distinct(6))
  expect(screen.getByText('Pozostałe miejsca')).toBeTruthy()
  const rowOf = (name: string) =>
    Array.from((screen.getByText(name).closest('tr') as HTMLElement).children).map((cell) => cell.textContent)
  expect(rowOf('Drużyna 4')).toEqual(['4.', 'Drużyna 4', '10', '11', '12', '37'])
  expect(screen.getByText('Remis? Rozstrzyga dogrywka.')).toBeTruthy()
})

test('shows only the steps that are needed for two teams', () => {
  show(distinct(2))
  expect(screen.queryByText('Drużyna 3')).toBeNull()
  expect(stepBox('Drużyna 1').textContent).toBe('1')
  expect(stepBox('Drużyna 2').textContent).toBe('2')
})

test('shows one step for a single team', () => {
  show(distinct(1))
  expect(stepBox('Drużyna 1').textContent).toBe('1')
  expect(document.querySelectorAll('[data-step]').length).toBe(1)
})

test('drops the table and its note when nobody is left', () => {
  show(distinct(3))
  expect(screen.queryByText('Pozostałe miejsca')).toBeNull()
  expect(screen.queryByText('Remis? Rozstrzyga dogrywka.')).toBeNull()
  expect(screen.queryByRole('table')).toBeNull()
})

test('puts teams that share a place on the same step with the same number', () => {
  show([row(0, 1), row(1, 1), row(2, 3), row(3, 4)])
  const first = stepBox('Drużyna 1')
  const second = stepBox('Drużyna 2')
  expect(first.textContent).toBe('1')
  expect(second.textContent).toBe('1')
  expect(first.style.height).toBe(second.style.height)
  expect(first.parentElement?.parentElement).toBe(second.parentElement?.parentElement)
  expect(stepBox('Drużyna 3').textContent).toBe('3')
  expect(document.querySelectorAll('[data-step]').length).toBe(2)
})

test('shows every team of a five-way tie for first place', () => {
  show([0, 1, 2, 3, 4].map((index) => row(index, 1, 30)))
  for (let index = 1; index <= 5; index++) expect(screen.getByText(`Drużyna ${index}`)).toBeTruthy()
  expect(document.querySelectorAll('[data-step]').length).toBe(1)
})

test('shows a crown above every winner', () => {
  show([row(0, 1), row(1, 1), row(2, 3)])
  expect(document.querySelectorAll('svg[data-crown]').length).toBe(2)
})

test('shows only the table on page 2 and later', () => {
  show(distinct(30).slice(13, 25), 2, 3)
  expect(screen.queryByText('Zwycięzcy wieczoru')).toBeNull()
  expect(document.querySelector('[data-step]')).toBeNull()
  expect(screen.getByText('Drużyna 14')).toBeTruthy()
  expect(screen.getAllByRole('row').length).toBe(13)
})

test('says which places a later page shows', () => {
  show(distinct(30).slice(25), 3, 3)
  expect(screen.getByText(/^Miejsca 26–30/)).toBeTruthy()
})

test('keeps design size for up to 10 table rows and shrinks them evenly after', () => {
  const { unmount } = show(distinct(13))
  expect(screen.getByRole('table').style.getPropertyValue('--f')).toBe('1')
  unmount()
  show(distinct(30).slice(13, 25), 2, 3)
  expect(parseFloat(screen.getByRole('table').style.getPropertyValue('--f'))).toBeCloseTo(10 / 12, 3)
})

test('shows a 60-character team name on the podium and in the table', () => {
  const name = 'Ś'.repeat(60)
  const rows = distinct(6).map((r, index) =>
    index === 0 || index === 4 ? { ...r, team: { ...r.team, name } } : r,
  )
  show(rows)
  expect(screen.getAllByText(name).length).toBe(2)
})
