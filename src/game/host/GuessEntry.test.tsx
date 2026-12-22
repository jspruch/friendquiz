import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { SaveTrackerProvider } from '@/editor/autosave'
import { makeQuestion } from '@/editor/test-helpers'
import type { Team } from '@/game/slide-types'
import { GuessEntry } from './GuessEntry'
import { ENTRY_SAVE_DELAY_MS } from './score-input'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

const teams: Team[] = [
  { id: 't1', name: 'Quizowe Lisy', color: 0 },
  { id: 't2', name: 'Mądre Głowy', color: 1 },
]

function setup(overrides: Partial<Parameters<typeof GuessEntry>[0]> = {}) {
  const handlers = {
    onSave: vi.fn().mockResolvedValue(undefined),
    onBack: vi.fn(),
    onShow: vi.fn().mockResolvedValue(undefined),
  }
  const props = {
    question: makeQuestion({ text: 'Ile metrów ma Everest?', answer_number: 8849 }),
    teams,
    guesses: new Map([['t1', 8000]]),
    ...handlers,
    ...overrides,
  }
  const view = render(
    <SaveTrackerProvider>
      <GuessEntry {...props} />
    </SaveTrackerProvider>,
  )
  return { ...handlers, unmount: view.unmount }
}

const field = (team: string) => screen.getByLabelText(team) as HTMLInputElement

test('shows the heading, the instruction, the question and the answer', () => {
  setup()
  expect(screen.getByRole('heading', { name: 'Odpowiedzi drużyn · dogrywka' })).toBeTruthy()
  expect(
    screen.getByText('Wpisz liczby z kart drużyn. Puste pole oznacza brak odpowiedzi.'),
  ).toBeTruthy()
  expect(screen.getByText('Ile metrów ma Everest?')).toBeTruthy()
  expect(screen.getByText('Poprawna odpowiedź: 8 849')).toBeTruthy()
})

test('shows a decimal answer with a comma', () => {
  setup({ question: makeQuestion({ answer_number: 3.14 }) })
  expect(screen.getByText('Poprawna odpowiedź: 3,14')).toBeTruthy()
})

test('shows the saved guesses and leaves the others empty', () => {
  setup()
  expect(field('Quizowe Lisy').value).toBe('8000')
  expect(field('Mądre Głowy').value).toBe('')
})

test('saves a typed guess once, 3 seconds after the last change', async () => {
  const { onSave } = setup()
  fireEvent.change(field('Mądre Głowy'), { target: { value: '8' } })
  fireEvent.change(field('Mądre Głowy'), { target: { value: '8 900' } })
  await act(() => vi.advanceTimersByTimeAsync(ENTRY_SAVE_DELAY_MS - 1))
  expect(onSave).not.toHaveBeenCalled()
  await act(() => vi.advanceTimersByTimeAsync(1))
  expect(onSave).toHaveBeenCalledTimes(1)
  expect(onSave).toHaveBeenCalledWith('t2', 8900)
})

test('saves the guesses of several teams together after the last change', async () => {
  const { onSave } = setup()
  fireEvent.change(field('Quizowe Lisy'), { target: { value: '7000' } })
  await act(() => vi.advanceTimersByTimeAsync(2000))
  fireEvent.change(field('Mądre Głowy'), { target: { value: '9000' } })
  await act(() => vi.advanceTimersByTimeAsync(ENTRY_SAVE_DELAY_MS - 1))
  expect(onSave).not.toHaveBeenCalled()
  await act(() => vi.advanceTimersByTimeAsync(1))
  expect(onSave.mock.calls).toEqual([
    ['t1', 7000],
    ['t2', 9000],
  ])
})

test('does not save a guess just because the cursor leaves its field', async () => {
  const { onSave } = setup()
  const input = field('Mądre Głowy')
  fireEvent.change(input, { target: { value: '8900' } })
  fireEvent.blur(input)
  await act(() => vi.advanceTimersByTimeAsync(1000))
  expect(onSave).not.toHaveBeenCalled()
})

test('saves a waiting guess at once when the entry closes', async () => {
  const { onSave, unmount } = setup()
  fireEvent.change(field('Mądre Głowy'), { target: { value: '8900' } })
  unmount()
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(onSave).toHaveBeenCalledWith('t2', 8900)
})

test('accepts a decimal comma', async () => {
  const { onSave } = setup()
  fireEvent.change(field('Mądre Głowy'), { target: { value: '3,14' } })
  await act(() => vi.advanceTimersByTimeAsync(ENTRY_SAVE_DELAY_MS))
  expect(onSave).toHaveBeenCalledWith('t2', 3.14)
})

test('clearing a guess saves null', async () => {
  const { onSave } = setup()
  fireEvent.change(field('Quizowe Lisy'), { target: { value: '' } })
  await act(() => vi.advanceTimersByTimeAsync(ENTRY_SAVE_DELAY_MS))
  expect(onSave).toHaveBeenCalledWith('t1', null)
})

test('refuses text with a message tied to the field', async () => {
  const { onSave } = setup()
  const input = field('Mądre Głowy')
  fireEvent.change(input, { target: { value: 'abc' } })
  await act(() => vi.advanceTimersByTimeAsync(1000))
  expect(onSave).not.toHaveBeenCalled()
  const alert = screen.getByRole('alert')
  expect(alert.textContent).toBe('Wpisz liczbę, np. 8849 albo 3,14.')
  expect(input.getAttribute('aria-invalid')).toBe('true')
  expect(input.getAttribute('aria-describedby')).toContain(alert.id)
})

test('Enter and the arrows move between teams', () => {
  setup()
  const first = field('Quizowe Lisy')
  first.focus()
  fireEvent.keyDown(first, { key: 'Enter' })
  expect(document.activeElement).toBe(field('Mądre Głowy'))
  fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowUp' })
  expect(document.activeElement).toBe(first)
})

test('the back button calls onBack', () => {
  const { onBack } = setup()
  fireEvent.click(screen.getByRole('button', { name: '← Wróć do pytania' }))
  expect(onBack).toHaveBeenCalledTimes(1)
})

test('an invalid draft marks the entry so the presenter can block leaving it', () => {
  setup()
  fireEvent.change(field('Mądre Głowy'), { target: { value: 'abc' } })
  expect(document.querySelector('[data-entry] [aria-invalid="true"]')).toBe(field('Mądre Głowy'))
})

test('read only entry keeps the values, ignores typing and cannot be shown', async () => {
  const { onSave, onShow } = setup({ readOnly: true })
  expect(field('Quizowe Lisy').readOnly).toBe(true)
  expect(field('Quizowe Lisy').value).toBe('8000')
  fireEvent.change(field('Quizowe Lisy'), { target: { value: '9000' } })
  await act(() => vi.advanceTimersByTimeAsync(1000))
  expect(field('Quizowe Lisy').value).toBe('8000')
  expect(onSave).not.toHaveBeenCalled()
  const show = screen.getByRole('button', { name: 'Zapisz i pokaż odpowiedź →' })
  expect((show as HTMLButtonElement).disabled).toBe(true)
  fireEvent.click(show)
  expect(onShow).not.toHaveBeenCalled()
})

test('showing calls onShow', async () => {
  const { onShow } = setup()
  fireEvent.click(screen.getByRole('button', { name: 'Zapisz i pokaż odpowiedź →' }))
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(onShow).toHaveBeenCalledTimes(1)
})

test('long names stay in the list with 30 teams', () => {
  const many = Array.from({ length: 30 }, (_, index) => ({
    id: `m${index}`,
    name: `Bardzo długa nazwa drużyny numer ${index + 1} ${'x'.repeat(30)}`,
    color: index % 6,
  }))
  setup({ teams: many, guesses: new Map() })
  expect(screen.getAllByRole('textbox')).toHaveLength(30)
})
