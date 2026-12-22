import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { CategoryNav } from './CategoryNav'

const names = [
  'Tradycje świąteczne',
  'Sporty zimowe',
  'Filmy świąteczne',
  'Jedzenie i napoje',
  'Muzyka',
  'Geografia',
  'Nauka',
  'Popkultura lat 90.',
  'Historia Polski',
]
const done = [5, 5, 5, 5, 4, 5, 3, 5, 4]

function setup(overrides: Partial<Parameters<typeof CategoryNav>[0]> = {}) {
  const onSelect = vi.fn()
  render(
    <CategoryNav
      categories={names.map((name, index) => ({ position: index + 1, name, done: done[index] }))}
      tieBreakersDone={0}
      current={3}
      onSelect={onSelect}
      {...overrides}
    />,
  )
  return { onSelect }
}

test('shows the overall progress out of 46', () => {
  setup()
  expect(screen.getByText('Struktura · 41/46')).toBeTruthy()
})

test('counts the finished tie-breaker in the overall progress', () => {
  setup({ tieBreakersDone: 1 })
  expect(screen.getByText('Struktura · 42/46')).toBeTruthy()
})

test('shows every category with its name and progress', () => {
  setup()
  expect(screen.getByRole('navigation', { name: 'Kategorie' })).toBeTruthy()
  expect(screen.getByRole('button', { name: /Tradycje świąteczne/ }).textContent).toContain('5/5')
  expect(screen.getByRole('button', { name: /Muzyka/ }).textContent).toContain('4/5')
})

test('marks a category as done only when all five questions are done', () => {
  setup()
  const full = screen.getAllByText('5/5')
  expect(full).toHaveLength(6)
  for (const element of full) expect(element.className).toContain('text-[#166534]')
  for (const text of ['4/5', '3/5']) {
    for (const element of screen.getAllByText(text)) {
      expect(element.className).toContain('text-[#92400E]')
    }
  }
})

test('puts the answers divider after categories 3, 6 and 9', () => {
  setup()
  const dividers = screen.getAllByText('↳ Slajd z odpowiedziami')
  expect(dividers).toHaveLength(3)
  const before = dividers.map((divider) => divider.previousElementSibling?.textContent ?? '')
  expect(before[0]).toContain('Filmy świąteczne')
  expect(before[1]).toContain('Geografia')
  expect(before[2]).toContain('Historia Polski')
})

test('shows the tie-breaker row with its progress', () => {
  setup({ tieBreakersDone: 1 })
  const row = screen.getByRole('button', { name: /Dogrywka/ })
  expect(row.textContent).toContain('★')
  expect(row.textContent).toContain('1/1')
})

test('marks the current category', () => {
  setup({ current: 3 })
  expect(screen.getByRole('button', { name: /Filmy świąteczne/ }).getAttribute('aria-current')).toBe(
    'true',
  )
  expect(screen.getByRole('button', { name: /Muzyka/ }).getAttribute('aria-current')).toBeNull()
})

test('marks the tie-breaker row when it is current', () => {
  setup({ current: 'tb' })
  expect(screen.getByRole('button', { name: /Dogrywka/ }).getAttribute('aria-current')).toBe('true')
})

test('selects a category and the tie-breakers', () => {
  const { onSelect } = setup()
  fireEvent.click(screen.getByRole('button', { name: /Muzyka/ }))
  expect(onSelect).toHaveBeenLastCalledWith(5)
  fireEvent.click(screen.getByRole('button', { name: /Dogrywka/ }))
  expect(onSelect).toHaveBeenLastCalledWith('tb')
})

test('shows a placeholder for a category without a name', () => {
  setup({ categories: [{ position: 1, name: '', done: 0 }] })
  expect(screen.getByRole('button', { name: /Kategoria 1/ })).toBeTruthy()
})

test('shows a placeholder for a category named with zero-width spaces', () => {
  setup({ categories: [{ position: 1, name: '\u200b\u00a0', done: 0 }] })
  expect(screen.getByRole('button', { name: /Kategoria 1/ })).toBeTruthy()
})
