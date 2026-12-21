import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import type { ScoreRow, Team } from '../slide-types'
import { fontSizeOf, stubLayout } from './layout-stubs'
import { ScoreboardSlide } from './ScoreboardSlide'

function team(index: number): Team {
  return { id: `t${index}`, name: `Drużyna ${index + 1}`, color: index }
}

function row(index: number, overrides: Partial<ScoreRow> = {}): ScoreRow {
  return {
    team: team(index),
    place: index + 1,
    change: null,
    points: [3, 4, 5],
    total: 12 - index,
    ...overrides,
  }
}

function rows(count: number, overrides: (index: number) => Partial<ScoreRow> = () => ({})) {
  return Array.from({ length: count }, (_, index) => row(index, overrides(index)))
}

function render1(props: Partial<Parameters<typeof ScoreboardSlide>[0]> = {}) {
  return render(
    <ScoreboardSlide
      quizName="Świąteczny Quiz 2026"
      round={1}
      rows={rows(3)}
      page={1}
      pages={1}
      total={30}
      {...props}
    />,
  )
}

function cells(name: string) {
  return Array.from((screen.getByText(name).closest('tr') as HTMLElement).children) as HTMLElement[]
}

test('shows the quiz name, the title and the round', () => {
  render1({ round: 2, rows: rows(3, () => ({ points: [1, 2, 3, 4, 5, 1] })) })
  expect(screen.getByText('Świąteczny Quiz 2026')).toBeTruthy()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Tabela wyników')
  expect(screen.getByText('Po rundzie 2 z 3 · kategorie 1–6')).toBeTruthy()
})

test('names the categories played after round 1 and round 3', () => {
  const { unmount } = render1({ round: 1 })
  expect(screen.getByText('Po rundzie 1 z 3 · kategorie 1–3')).toBeTruthy()
  unmount()
  render1({ round: 3, rows: rows(3, () => ({ points: Array(9).fill(1) })) })
  expect(screen.getByText('Po rundzie 3 z 3 · kategorie 1–9')).toBeTruthy()
})

test('shows a column for every category played', () => {
  for (const [count, round] of [[3, 1], [6, 2], [9, 3]] as const) {
    const { unmount } = render1({
      round,
      rows: rows(2, () => ({ points: Array(count).fill(2) })),
    })
    const headers = screen.getAllByRole('columnheader').map((header) => header.textContent)
    expect(headers.filter((text) => /^K\d$/.test(text ?? ''))).toEqual(
      Array.from({ length: count }, (_, index) => `K${index + 1}`),
    )
    unmount()
  }
})

test('colours each category column header with its category colour', () => {
  render1()
  const header = screen.getByText('K3', { selector: 'th' })
  expect((header.firstElementChild as HTMLElement).style.backgroundColor).toContain('category-3')
})

test('shows empty points as 0', () => {
  render1({ rows: [row(0, { points: [null, 4, null] })] })
  expect(cells('Drużyna 1').slice(3, 6).map((cell) => cell.textContent)).toEqual(['0', '4', '0'])
})

test('shows the total of every team', () => {
  render1({ rows: [row(0, { total: 27 })] })
  expect(cells('Drużyna 1').at(-1)?.textContent).toBe('27')
})

test('colours places 1 to 3 gold, silver and bronze and the rest plain', () => {
  render1({ rows: rows(4) })
  const colors = [0, 1, 2, 3].map(
    (index) => (cells(`Drużyna ${index + 1}`)[0].firstElementChild as HTMLElement).style.backgroundColor,
  )
  expect(colors).toEqual(['rgb(251, 191, 36)', 'rgb(203, 213, 225)', 'rgb(217, 119, 6)', 'rgb(49, 46, 129)'])
})

test('gives teams that share a place the same colour and number', () => {
  render1({
    rows: [row(0, { place: 1 }), row(1, { place: 1 }), row(2, { place: 3 }), row(3, { place: 3 })],
  })
  const box = (name: string) => cells(name)[0].firstElementChild as HTMLElement
  expect(box('Drużyna 1').textContent).toBe('1')
  expect(box('Drużyna 2').textContent).toBe('1')
  expect(box('Drużyna 1').style.backgroundColor).toBe(box('Drużyna 2').style.backgroundColor)
  expect(box('Drużyna 3').textContent).toBe('3')
  expect(box('Drużyna 3').style.backgroundColor).toBe('rgb(217, 119, 6)')
  expect(box('Drużyna 4').style.backgroundColor).toBe('rgb(217, 119, 6)')
})

test('shows how places changed', () => {
  render1({
    round: 2,
    rows: [
      row(0, { change: 1, points: [1, 2, 3, 4, 5, 1] }),
      row(1, { change: -1, points: [1, 2, 3, 4, 5, 1] }),
      row(2, { change: 0, points: [1, 2, 3, 4, 5, 1] }),
    ],
  })
  expect(cells('Drużyna 1')[2].textContent).toBe('▲ 1')
  expect(cells('Drużyna 2')[2].textContent).toBe('▼ 1')
  expect(cells('Drużyna 3')[2].textContent).toBe('–')
})

test('shows nothing in the change column after round 1', () => {
  render1({ rows: rows(3) })
  expect(cells('Drużyna 1')[2].textContent).toBe('')
  expect(screen.getByText('Zmiana')).toBeTruthy()
})

test('shows the team colour bar next to the name', () => {
  render1({ rows: [row(1)] })
  const bar = screen.getByText('Drużyna 2').previousElementSibling as HTMLElement
  expect(bar.style.backgroundColor).toContain('team-2')
})

function rowHeights() {
  return Array.from(document.querySelectorAll('tbody tr')).map((tr) =>
    parseFloat((tr.firstElementChild as HTMLElement).style.height),
  )
}

test('keeps the design row height for up to 7 teams', () => {
  render1({ rows: rows(7) })
  expect(new Set(rowHeights())).toEqual(new Set([77]))
})

test('shrinks the rows evenly when there are more than 7 teams and never past the space for them', () => {
  const { unmount } = render1({ rows: rows(12), pages: 3 })
  expect(new Set(rowHeights())).toEqual(new Set([45]))
  expect(12 * 45).toBeLessThanOrEqual(540)
  unmount()
  render1({ rows: rows(8), pages: 1 })
  expect(new Set(rowHeights())).toEqual(new Set([67]))
})

test('keeps names and points at 18px or more and headers and changes at 14px or more for 12 teams', () => {
  stubLayout({ clientHeight: 100, clientWidth: 1000 }, () => 0)
  render1({
    round: 2,
    rows: rows(12, (index) => ({ points: [1, 2, 3, 4, 5, 6], change: index % 2 === 0 ? 2 : -1 })),
    pages: 2,
  })
  const size = (element: HTMLElement) => parseFloat(element.style.fontSize)
  for (const name of ['Drużyna 1', 'Drużyna 12']) expect(size(screen.getByText(name))).toBeGreaterThanOrEqual(18)
  for (const cell of cells('Drużyna 12').slice(3)) expect(size(cell)).toBeGreaterThanOrEqual(18)
  for (const header of Array.from(document.querySelectorAll('thead th')) as HTMLElement[]) {
    expect(size(header)).toBeGreaterThanOrEqual(14)
  }
  for (const change of Array.from(document.querySelectorAll('tbody td span')) as HTMLElement[]) {
    expect(size(change)).toBeGreaterThanOrEqual(14)
  }
})

test('keeps a team name on one line and ends it with an ellipsis', () => {
  const name = 'Ś'.repeat(60)
  render1({ rows: [row(0, { team: { id: 'x', name, color: 0 } })] })
  const element = screen.getByText(name)
  expect(element.className).toContain('truncate')
  expect(element.style.lineHeight).toBe('1.2')
})

test('shrinks a name that does not fit down to 16px and no further', () => {
  const box = { clientHeight: 100, clientWidth: 100 }
  stubLayout(box, () => 0)
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
    configurable: true,
    get(this: HTMLElement) {
      return fontSizeOf(this) * (this.textContent ?? '').length * 0.5
    },
  })
  const name = 'Ś'.repeat(60)
  render1({ rows: [row(0, { team: { id: 'x', name, color: 0 } })] })
  expect(fontSizeOf(screen.getByText(name))).toBe(16)
})

test('names the places shown when the table is split over pages', () => {
  render1({ rows: rows(6), page: 3, pages: 3, total: 30 })
  expect(screen.getByText('Miejsca 25–30 z 30')).toBeTruthy()
})

test('names the first places shown on an earlier page with the number of teams', () => {
  render1({ rows: rows(12), page: 2, pages: 3, total: 30 })
  expect(screen.getByText('Miejsca 13–24 z 30')).toBeTruthy()
})

test('says Miejsce for a page that holds one row', () => {
  render1({ rows: rows(1), page: 2, pages: 2, total: 13 })
  expect(screen.getByText('Miejsce 13 z 13')).toBeTruthy()
})

test('says nothing about places when the table is on one page', () => {
  render1({ rows: rows(7) })
  expect(screen.queryByText(/^Miejsca/)).toBeNull()
})

test('shows a 60-character team name in full', () => {
  const name = 'Ś'.repeat(60)
  render1({ rows: [row(0, { team: { id: 'x', name, color: 0 } })] })
  expect(screen.getByText(name)).toBeTruthy()
})
