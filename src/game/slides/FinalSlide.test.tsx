import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import type { FinalRow } from '../slide-types'
import { FinalSlide } from './FinalSlide'
import { fontSizeOf, stubLayout } from './layout-stubs'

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

function show(
  rows: FinalRow[],
  page = 1,
  pages = 1,
  total = 30,
  tie = false,
  more: Partial<Parameters<typeof FinalSlide>[0]> = {},
) {
  return render(
    <FinalSlide
      quizName="Świąteczny Quiz 2026"
      rows={rows}
      page={page}
      pages={pages}
      total={total}
      tie={tie}
      {...more}
    />,
  )
}

const shownOf = (name: string) => step(name).closest('[data-shown]')?.getAttribute('data-shown')

const TIE_NOTE = 'Remis bez rozstrzygnięcia – drużyny dzielą miejsce.'

function rowHeights() {
  return Array.from(document.querySelectorAll('tbody tr')).map((tr) =>
    parseFloat((tr.firstElementChild as HTMLElement).style.height),
  )
}

function step(name: string) {
  return screen.getByText(name).parentElement as HTMLElement
}

function stepFrame(name: string) {
  return step(name).lastElementChild as HTMLElement
}

function stepBox(name: string) {
  return stepFrame(name).querySelector('[data-block]') as HTMLElement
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
  const height = (name: string) => parseInt(stepFrame(name).style.height)
  expect(height('Drużyna 1')).toBeGreaterThan(height('Drużyna 2'))
  expect(height('Drużyna 2')).toBeGreaterThan(height('Drużyna 3'))
})

test('lists the remaining places in a table', () => {
  show(distinct(6))
  expect(screen.getByText('Pozostałe miejsca')).toBeTruthy()
  const rowOf = (name: string) =>
    Array.from((screen.getByText(name).closest('tr') as HTMLElement).children).map((cell) => cell.textContent)
  expect(rowOf('Drużyna 4')).toEqual(['4.', 'Drużyna 4', '10', '11', '12', '37'])
})

test('says nothing about a tie when there is none', () => {
  show(distinct(6))
  expect(screen.queryByText(TIE_NOTE)).toBeNull()
  expect(screen.queryByText('Remis? Rozstrzyga dogrywka.')).toBeNull()
})

test('says that the teams share the place under the table when a tie is left', () => {
  show([row(0, 1), row(1, 1), row(2, 3), row(3, 4), row(4, 5)], 1, 1, 5, true)
  expect(screen.getByText(TIE_NOTE)).toBeTruthy()
  expect(screen.queryByText('Remis? Rozstrzyga dogrywka.')).toBeNull()
})

test('says that the teams share the place when nobody is left for the table', () => {
  show([row(0, 1), row(1, 1), row(2, 3)], 1, 1, 3, true)
  expect(screen.getByText(TIE_NOTE)).toBeTruthy()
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
  expect(screen.queryByText(TIE_NOTE)).toBeNull()
  expect(screen.queryByRole('table')).toBeNull()
})

test('puts teams that share a place on the same step with the same number', () => {
  show([row(0, 1), row(1, 1), row(2, 3), row(3, 4)])
  const first = stepBox('Drużyna 1')
  const second = stepBox('Drużyna 2')
  expect(first.textContent).toBe('1')
  expect(second.textContent).toBe('1')
  expect(stepFrame('Drużyna 1').style.height).toBe(stepFrame('Drużyna 2').style.height)
  expect(first.closest('[data-step]')).toBe(second.closest('[data-step]'))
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

test('shows the shared place of teams that tie below the podium', () => {
  show([row(0, 1), row(1, 2), row(2, 3), row(3, 4), row(4, 4), row(5, 6)])
  const places = Array.from(document.querySelectorAll('tbody tr')).map(
    (tr) => tr.firstElementChild?.textContent,
  )
  expect(places).toEqual(['4.', '4.', '6.'])
})

test('shows only the table on page 2 and later', () => {
  show(distinct(30).slice(13, 25), 2, 3)
  expect(screen.queryByText('Zwycięzcy wieczoru')).toBeNull()
  expect(document.querySelector('[data-step]')).toBeNull()
  expect(screen.getByText('Drużyna 14')).toBeTruthy()
  expect(screen.getAllByRole('row').length).toBe(13)
})

test('says which places a later page shows and out of how many teams', () => {
  show(distinct(30).slice(25), 3, 3)
  expect(screen.getByText('Miejsca 26–30 z 30')).toBeTruthy()
})

test('says Miejsca with the first and last place of a later page', () => {
  show(distinct(30).slice(13, 25), 2, 3)
  expect(screen.getByText('Miejsca 14–25 z 30')).toBeTruthy()
})

test('says Miejsce for a later page that holds one row', () => {
  show(distinct(14).slice(13), 2, 2, 14)
  expect(screen.getByText('Miejsce 14 z 14')).toBeTruthy()
})

test('says Miejsce for a later page whose rows share one place', () => {
  show([row(0, 21), row(1, 21), row(2, 21)], 3, 3)
  expect(screen.getByText('Miejsce 21 z 30')).toBeTruthy()
})

test('keeps the design row height for up to 10 table rows and shrinks them evenly after', () => {
  const { unmount } = show(distinct(13))
  expect(new Set(rowHeights())).toEqual(new Set([49]))
  expect(10 * 49).toBeLessThanOrEqual(490)
  unmount()
  show(distinct(30).slice(13, 25), 2, 3)
  expect(new Set(rowHeights())).toEqual(new Set([46]))
  expect(12 * 46).toBeLessThanOrEqual(552)
})

test('keeps table headers and table texts at readable sizes', () => {
  show(distinct(30).slice(13, 25), 2, 3)
  const size = (element: HTMLElement) => parseFloat(element.style.fontSize)
  for (const header of Array.from(document.querySelectorAll('thead th')) as HTMLElement[]) {
    expect(size(header)).toBeGreaterThanOrEqual(14)
  }
  for (const cell of Array.from(document.querySelectorAll('tbody td')) as HTMLElement[]) {
    expect(size(cell)).toBeGreaterThanOrEqual(18)
  }
})

test('keeps a team name on one line in the table and on the podium', () => {
  const name = 'Ś'.repeat(60)
  show(distinct(6).map((r, index) => (index === 0 || index === 4 ? { ...r, team: { ...r.team, name } } : r)))
  for (const element of screen.getAllByText(name)) {
    expect(element.className).toContain('truncate')
    expect(element.style.lineHeight).toBe('1.2')
  }
})

test('shrinks a name that does not fit down to 16px and no further', () => {
  stubLayout({ clientHeight: 100, clientWidth: 100 }, () => 0)
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
    configurable: true,
    get(this: HTMLElement) {
      return fontSizeOf(this) * (this.textContent ?? '').length * 0.5
    },
  })
  const name = 'Ś'.repeat(60)
  show(distinct(6).map((r, index) => (index === 0 || index === 4 ? { ...r, team: { ...r.team, name } } : r)))
  for (const element of screen.getAllByText(name)) expect(fontSizeOf(element)).toBe(16)
})

test('shows a 60-character team name on the podium and in the table', () => {
  const name = 'Ś'.repeat(60)
  const rows = distinct(6).map((r, index) =>
    index === 0 || index === 4 ? { ...r, team: { ...r.team, name } } : r,
  )
  show(rows)
  expect(screen.getAllByText(name).length).toBe(2)
})

test('keeps every podium place hidden in its place before the reveal starts', () => {
  show(distinct(6), 1, 1, 6, false, { reveal: { places: [], rest: false } })
  for (const name of ['Drużyna 1', 'Drużyna 2', 'Drużyna 3']) {
    expect(shownOf(name)).toBe('false')
    expect(stepBox(name).className).toContain('translate-y-full')
    expect(stepBox(name).className).toContain('invisible')
  }
  expect(stepFrame('Drużyna 1').style.height).toBe('360px')
  expect(document.querySelector('[data-rest]')?.className).toContain('invisible')
})

test('raises the third place first and keeps the others down', () => {
  show(distinct(6), 1, 1, 6, false, { reveal: { places: [3], rest: false } })
  expect(shownOf('Drużyna 3')).toBe('true')
  expect(stepBox('Drużyna 3').className).toContain('translate-y-0')
  expect(stepBox('Drużyna 3').className).toContain('motion-reduce:transition-none')
  expect(shownOf('Drużyna 2')).toBe('false')
  expect(shownOf('Drużyna 1')).toBe('false')
  expect(screen.getByText('Drużyna 3').className).toContain('delay-400')
})

test('shows the other places and the prize only at the last step', () => {
  const consolation = [{ id: 't4', name: 'Drużyna 5', color: 4 }]
  show(distinct(6), 1, 1, 6, false, { reveal: { places: [1, 2, 3], rest: false }, consolation })
  expect(shownOf('Drużyna 1')).toBe('true')
  expect(document.querySelector('[data-rest]')?.className).toContain('invisible')
  expect(document.querySelector('[data-note]')?.className).toContain('invisible')
  show(distinct(6), 1, 1, 6, false, { reveal: { places: [1, 2, 3], rest: true }, consolation })
  expect(document.querySelectorAll('[data-rest]')[1].className).toContain('visible translate-x-0')
  expect(document.querySelectorAll('[data-note]')[1].className).toContain('visible opacity-100')
})

test('shows the prize under the podium with the first place when nobody else is left', () => {
  const consolation = [{ id: 't2', name: 'Drużyna 3', color: 2 }]
  show(distinct(3), 1, 1, 3, false, { reveal: { places: [2, 3], rest: false }, consolation })
  expect(document.querySelector('[data-note]')?.className).toContain('invisible')
  show(distinct(3), 1, 1, 3, false, { reveal: { places: [1, 2, 3], rest: false }, consolation })
  expect(document.querySelectorAll('[data-note]')[1].className).toContain('visible')
})

test('shows everything at once when the payload has no reveal', () => {
  show(distinct(6))
  for (const name of ['Drużyna 1', 'Drużyna 2', 'Drużyna 3']) expect(shownOf(name)).toBe('true')
  expect(document.querySelector('[data-rest]')?.className).toContain('visible')
})
