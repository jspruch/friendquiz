import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { SaveTrackerProvider } from '@/editor/autosave'
import type { Points } from '@/game/scoring'
import type { Team } from '@/game/slide-types'
import { ENTRY_SAVE_DELAY_MS as POINTS_SAVE_DELAY_MS } from './score-input'
import { ScoreEntry } from './ScoreEntry'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

const teams: Team[] = [
  { id: 't1', name: 'Quizowe Lisy', color: 0 },
  { id: 't2', name: 'Mądre Głowy', color: 1 },
  { id: 't3', name: 'Nocne Marki', color: 2 },
]
const categories = [
  { position: 1, name: 'Tradycje świąteczne' },
  { position: 2, name: 'Sporty zimowe' },
  { position: 3, name: 'Filmy świąteczne' },
]

function pointsOf(entries: [string, [number, number][]][]): Points {
  return new Map(entries.map(([team, cells]) => [team, new Map(cells)]))
}

const filled = pointsOf([
  ['t1', [[1, 5], [2, 4], [3, 5]]],
  ['t2', [[1, 5], [2, 5], [3, 5]]],
  ['t3', [[1, 3], [2, 2]]],
])

function setup(overrides: Partial<Parameters<typeof ScoreEntry>[0]> = {}) {
  const handlers = {
    onSave: vi.fn().mockResolvedValue(undefined),
    onRoundChange: vi.fn(),
    onBack: vi.fn(),
    onShow: vi.fn().mockResolvedValue(undefined),
  }
  const props = { round: 1 as const, teams, categories, points: filled, ...handlers, ...overrides }
  const view = render(
    <SaveTrackerProvider>
      <ScoreEntry {...props} />
    </SaveTrackerProvider>,
  )
  return { ...handlers, ...view }
}

const cell = (team: string, category: string) =>
  screen.getByLabelText(`${team} – ${category}`) as HTMLInputElement

test('shows the heading, the explanation and the column headers', () => {
  setup()
  expect(screen.getByText('Po rundzie 1 z 3')).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Wpisz punkty drużyn' })).toBeTruthy()
  expect(
    screen.getByText(
      'Liczba poprawnych odpowiedzi w każdej kategorii (0–5). Gracze nie widzą tego ekranu.',
    ),
  ).toBeTruthy()
  for (const name of ['Drużyna', '1. Tradycje świąteczne', '2. Sporty zimowe', '3. Filmy świąteczne', 'Suma rundy']) {
    expect(screen.getByRole('columnheader', { name })).toBeTruthy()
  }
})

test('lets category headers wrap and narrows the columns on phones', () => {
  setup()
  const header = screen.getByRole('columnheader', { name: '1. Tradycje świąteczne' })
  expect(header.className).toContain('max-sm:wrap-anywhere')
  expect(header.className).toContain('max-sm:w-[108px]')
  expect(screen.getByRole('columnheader', { name: 'Drużyna' }).className).toContain('max-sm:w-[168px]')
  expect(screen.getByRole('table').className).toContain('max-sm:min-w-[580px]')
})

test('shows the saved points and the round total', () => {
  setup()
  expect(cell('Quizowe Lisy', 'Tradycje świąteczne').value).toBe('5')
  const row = screen.getByRole('row', { name: /Quizowe Lisy/ })
  expect(within(row).getByText('14')).toBeTruthy()
  expect(within(row).getByText('/15')).toBeTruthy()
  expect(within(row).getAllByText('/5')).toHaveLength(3)
})

test('marks an empty cell by its border and lists it in the missing-fields bar', () => {
  setup()
  const empty = cell('Nocne Marki', 'Filmy świąteczne')
  expect(empty.value).toBe('')
  expect(empty.className).toContain('border-[#F59E0B]')
  expect(screen.queryByText('uzupełnij')).toBeNull()
  expect(screen.getByText('8 z 9', { exact: false })).toBeTruthy()
  expect(screen.getByText(/brakuje: Nocne Marki – Filmy świąteczne/)).toBeTruthy()
  expect(screen.queryByText('Puste pole liczy się jako 0')).toBeNull()
})

test('names each cell by its team and category for the step gate', () => {
  setup()
  const input = cell('Nocne Marki', 'Filmy świąteczne')
  expect(input.dataset.team).toBeTruthy()
  expect(input.dataset.category).toBe('3')
})

test('lists only five missing fields and counts the rest', () => {
  setup({ points: new Map() })
  expect(screen.getByText(/0 z 9/)).toBeTruthy()
  expect(screen.getByText(/… i 4 więcej/)).toBeTruthy()
})

test('says all fields are filled when nothing is missing', () => {
  setup({
    points: pointsOf([
      ['t1', [[1, 1], [2, 1], [3, 1]]],
      ['t2', [[1, 1], [2, 1], [3, 1]]],
      ['t3', [[1, 1], [2, 1], [3, 1]]],
    ]),
  })
  expect(screen.getByText('Wszystkie pola uzupełnione')).toBeTruthy()
  expect(screen.queryByText('Puste pole liczy się jako 0')).toBeNull()
  expect(screen.queryByText('uzupełnij')).toBeNull()
})

test('saves a typed value once, 3 seconds after the last change', async () => {
  expect(POINTS_SAVE_DELAY_MS).toBe(3000)
  const { onSave } = setup()
  const input = cell('Nocne Marki', 'Filmy świąteczne')
  fireEvent.change(input, { target: { value: '4' } })
  await act(() => vi.advanceTimersByTimeAsync(POINTS_SAVE_DELAY_MS - 1))
  expect(onSave).not.toHaveBeenCalled()
  await act(() => vi.advanceTimersByTimeAsync(1))
  expect(onSave).toHaveBeenCalledTimes(1)
  expect(onSave).toHaveBeenCalledWith('t3', 3, 4)
})

test('saves several typed points together after the last one', async () => {
  const { onSave } = setup()
  fireEvent.change(cell('Quizowe Lisy', 'Tradycje świąteczne'), { target: { value: '1' } })
  await act(() => vi.advanceTimersByTimeAsync(2000))
  fireEvent.change(cell('Mądre Głowy', 'Tradycje świąteczne'), { target: { value: '2' } })
  await act(() => vi.advanceTimersByTimeAsync(2000))
  fireEvent.change(cell('Nocne Marki', 'Filmy świąteczne'), { target: { value: '3' } })
  await act(() => vi.advanceTimersByTimeAsync(POINTS_SAVE_DELAY_MS - 1))
  expect(onSave).not.toHaveBeenCalled()
  await act(() => vi.advanceTimersByTimeAsync(1))
  expect(onSave.mock.calls).toEqual([
    ['t1', 1, 1],
    ['t2', 1, 2],
    ['t3', 3, 3],
  ])
})

test('does not save a point just because the cursor leaves its cell', async () => {
  const { onSave } = setup()
  const input = cell('Nocne Marki', 'Filmy świąteczne')
  fireEvent.change(input, { target: { value: '4' } })
  fireEvent.blur(input)
  await act(() => vi.advanceTimersByTimeAsync(1000))
  expect(onSave).not.toHaveBeenCalled()
})

test('saves a waiting point at once when the entry closes', async () => {
  const { onSave, unmount } = setup()
  fireEvent.change(cell('Nocne Marki', 'Filmy świąteczne'), { target: { value: '4' } })
  unmount()
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(onSave).toHaveBeenCalledWith('t3', 3, 4)
})

test('moves the cursor to the next category after a point is typed', () => {
  setup()
  fireEvent.change(cell('Quizowe Lisy', 'Tradycje świąteczne'), { target: { value: '2' } })
  expect(document.activeElement).toBe(cell('Quizowe Lisy', 'Sporty zimowe'))
  fireEvent.change(cell('Quizowe Lisy', 'Sporty zimowe'), { target: { value: '3' } })
  expect(document.activeElement).toBe(cell('Quizowe Lisy', 'Filmy świąteczne'))
})

test('goes on to the next team after the last category of a row', () => {
  setup()
  fireEvent.change(cell('Quizowe Lisy', 'Filmy świąteczne'), { target: { value: '2' } })
  expect(document.activeElement).toBe(cell('Mądre Głowy', 'Tradycje świąteczne'))
})

test('stays in the cell after a wrong value, after clearing it and in the very last cell', () => {
  setup()
  const first = cell('Quizowe Lisy', 'Tradycje świąteczne')
  first.focus()
  fireEvent.change(first, { target: { value: '7' } })
  expect(document.activeElement).toBe(first)
  fireEvent.change(first, { target: { value: '' } })
  expect(document.activeElement).toBe(first)
  const last = cell('Nocne Marki', 'Filmy świąteczne')
  last.focus()
  fireEvent.change(last, { target: { value: '4' } })
  expect(document.activeElement).toBe(last)
})

test('accepts a value with spaces around it', async () => {
  const { onSave } = setup()
  fireEvent.change(cell('Nocne Marki', 'Filmy świąteczne'), { target: { value: ' 3 ' } })
  await act(() => vi.advanceTimersByTimeAsync(POINTS_SAVE_DELAY_MS))
  expect(onSave).toHaveBeenCalledWith('t3', 3, 3)
})

test('clearing a cell saves null', async () => {
  const { onSave } = setup()
  fireEvent.change(cell('Quizowe Lisy', 'Tradycje świąteczne'), { target: { value: '' } })
  await act(() => vi.advanceTimersByTimeAsync(POINTS_SAVE_DELAY_MS))
  expect(onSave).toHaveBeenCalledWith('t1', 1, null)
})

test.each(['6', '-1', '2,5', 'a'])('refuses %j with a message tied to the field', async (value) => {
  const { onSave } = setup()
  const input = cell('Nocne Marki', 'Filmy świąteczne')
  fireEvent.change(input, { target: { value } })
  await act(() => vi.advanceTimersByTimeAsync(1000))
  expect(onSave).not.toHaveBeenCalled()
  const alert = screen.getByRole('alert')
  expect(alert.textContent).toBe('Wpisz liczbę od 0 do 5.')
  expect(input.getAttribute('aria-invalid')).toBe('true')
  expect(input.getAttribute('aria-describedby')).toContain(alert.id)
})

test('removes the message once the value is valid', () => {
  setup()
  const input = cell('Nocne Marki', 'Filmy świąteczne')
  fireEvent.change(input, { target: { value: '6' } })
  fireEvent.change(input, { target: { value: '5' } })
  expect(screen.queryByRole('alert')).toBeNull()
  expect(input.getAttribute('aria-invalid')).toBeNull()
})

test('updates the total and the missing count while typing', () => {
  setup()
  fireEvent.change(cell('Nocne Marki', 'Filmy świąteczne'), { target: { value: '5' } })
  const row = screen.getByRole('row', { name: /Nocne Marki/ })
  expect(within(row).getByText('10')).toBeTruthy()
  expect(screen.getByText('Wszystkie pola uzupełnione')).toBeTruthy()
})

test('Enter moves to the same category of the next team', () => {
  setup()
  const first = cell('Quizowe Lisy', 'Sporty zimowe')
  first.focus()
  fireEvent.keyDown(first, { key: 'Enter' })
  expect(document.activeElement).toBe(cell('Mądre Głowy', 'Sporty zimowe'))
})

test('arrows move between cells', () => {
  setup()
  const start = cell('Mądre Głowy', 'Sporty zimowe')
  start.focus()
  fireEvent.keyDown(start, { key: 'ArrowRight' })
  expect(document.activeElement).toBe(cell('Mądre Głowy', 'Filmy świąteczne'))
  fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowUp' })
  expect(document.activeElement).toBe(cell('Quizowe Lisy', 'Filmy świąteczne'))
  fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowLeft' })
  expect(document.activeElement).toBe(cell('Quizowe Lisy', 'Sporty zimowe'))
})

test('round tabs show the current round and switch rounds', () => {
  const { onRoundChange } = setup({ round: 2 })
  expect(screen.getByRole('tab', { name: 'Runda 2' }).getAttribute('aria-selected')).toBe('true')
  expect(screen.getByRole('tab', { name: 'Runda 1' }).getAttribute('aria-selected')).toBe('false')
  fireEvent.click(screen.getByRole('tab', { name: 'Runda 3' }))
  expect(onRoundChange).toHaveBeenCalledWith(3)
  fireEvent.click(screen.getByRole('tab', { name: 'Runda 2' }))
  expect(onRoundChange).toHaveBeenCalledTimes(1)
})

test('the back button calls onBack', () => {
  const { onBack } = setup()
  fireEvent.click(screen.getByRole('button', { name: '← Wróć do odpowiedzi' }))
  expect(onBack).toHaveBeenCalledTimes(1)
})

test('an invalid draft marks the entry so the presenter can block leaving it', () => {
  setup()
  fireEvent.change(cell('Mądre Głowy', 'Sporty zimowe'), { target: { value: '6' } })
  expect(document.querySelector('[data-entry] [aria-invalid="true"]')).toBe(
    cell('Mądre Głowy', 'Sporty zimowe'),
  )
})

test('showing calls onShow once the invalid draft is corrected', async () => {
  const { onShow } = setup()
  fireEvent.change(cell('Mądre Głowy', 'Sporty zimowe'), { target: { value: '6' } })
  fireEvent.change(cell('Mądre Głowy', 'Sporty zimowe'), { target: { value: '4' } })
  fireEvent.click(screen.getByRole('button', { name: 'Zapisz i pokaż tabelę wyników →' }))
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(onShow).toHaveBeenCalledTimes(1)
})

test('read only entry keeps the values, ignores typing and cannot be shown', async () => {
  const { onSave, onShow } = setup({ readOnly: true })
  const first = cell('Quizowe Lisy', 'Tradycje świąteczne')
  expect(first.readOnly).toBe(true)
  expect(first.value).toBe('5')
  fireEvent.change(first, { target: { value: '2' } })
  await act(() => vi.advanceTimersByTimeAsync(1000))
  expect(first.value).toBe('5')
  expect(onSave).not.toHaveBeenCalled()
  const show = screen.getByRole('button', { name: 'Zapisz i pokaż tabelę wyników →' })
  expect((show as HTMLButtonElement).disabled).toBe(true)
  fireEvent.click(show)
  expect(onShow).not.toHaveBeenCalled()
})

test('two quick clicks call onShow once', async () => {
  const { onShow } = setup()
  const button = screen.getByRole('button', { name: 'Zapisz i pokaż tabelę wyników →' })
  fireEvent.click(button)
  fireEvent.click(button)
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(onShow).toHaveBeenCalledTimes(1)
})

test('long team names stay in the table with 30 teams', () => {
  const many = Array.from({ length: 30 }, (_, index) => ({
    id: `m${index}`,
    name: `Bardzo długa nazwa drużyny numer ${index + 1} ${'x'.repeat(30)}`,
    color: index % 6,
  }))
  setup({ teams: many, points: new Map() })
  expect(screen.getAllByRole('row')).toHaveLength(31)
})
