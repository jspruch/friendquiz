import { act, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { TYPING_SAVE_DELAY_MS } from './autosave'
import { TieBreakerCard } from './TieBreakerCard'
import { makeQuestion } from './test-helpers'
import type { Question, QuestionPatch } from './types'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

function setup(
  question: Question = makeQuestion({ answer_number: null }),
  onChange?: (patch: QuestionPatch) => Promise<void>,
  media?: ReactNode,
) {
  const handler = onChange ?? vi.fn().mockResolvedValue(undefined)
  const view = render(
    <TieBreakerCard question={question} onChange={handler} media={media} />,
  )
  return { onChange: handler, ...view }
}

const number = () => screen.getByLabelText('Poprawna odpowiedź (liczba)') as HTMLInputElement
const text = () => screen.getByLabelText('Treść pytania') as HTMLTextAreaElement

test('shows the heading, the question and the hint', () => {
  setup()
  expect(screen.getByRole('heading', { name: 'Pytanie dogrywkowe' })).toBeTruthy()
  expect(text().value).toBe('Z jakiego filmu pochodzi ten kadr?')
  expect(screen.getByText('Wygrywa drużyna, która poda liczbę najbliższą odpowiedzi.')).toBeTruthy()
})

test('shows the saved number with a decimal comma', () => {
  setup(makeQuestion({ answer_number: 8849.5 }))
  expect(number().value).toBe('8849,5')
})

test('shows an empty field when there is no number yet', () => {
  setup()
  expect(number().value).toBe('')
})

test('saves a typed number once after a pause', async () => {
  const { onChange } = setup()
  fireEvent.change(number(), { target: { value: '8' } })
  fireEvent.change(number(), { target: { value: '8 849' } })
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(onChange).toHaveBeenCalledWith({ answer_number: 8849 })
})

test('saves a number with a decimal comma', async () => {
  const { onChange } = setup()
  fireEvent.change(number(), { target: { value: '3,14' } })
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(onChange).toHaveBeenCalledWith({ answer_number: 3.14 })
})

test('saves an emptied field as no number', async () => {
  const { onChange } = setup(makeQuestion({ answer_number: 5 }))
  fireEvent.change(number(), { target: { value: '' } })
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(onChange).toHaveBeenCalledWith({ answer_number: null })
})

test('refuses letters with a message and does not save', async () => {
  const { onChange } = setup()
  fireEvent.change(number(), { target: { value: 'abc' } })
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  await act(async () => {
    fireEvent.blur(number())
  })
  const alert = screen.getByRole('alert')
  expect(alert.textContent).toBe('Wpisz liczbę, np. 8849 albo 3,14.')
  expect(number().getAttribute('aria-invalid')).toBe('true')
  expect(number().getAttribute('aria-describedby')).toContain(alert.id)
  expect(onChange).not.toHaveBeenCalled()
})

test('does not save the last valid number again while the text is invalid', async () => {
  const { onChange } = setup()
  fireEvent.change(number(), { target: { value: '12' } })
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  fireEvent.change(number(), { target: { value: '12x' } })
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('alert')).toBeTruthy()
})

test('clears the message once the number is valid again', async () => {
  const { onChange } = setup()
  fireEvent.change(number(), { target: { value: 'abc' } })
  fireEvent.change(number(), { target: { value: '42' } })
  expect(screen.queryByRole('alert')).toBeNull()
  expect(number().getAttribute('aria-invalid')).toBeNull()
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(onChange).toHaveBeenCalledWith({ answer_number: 42 })
})

test('saves the question text on its own', async () => {
  const { onChange } = setup()
  fireEvent.change(text(), { target: { value: 'Ile mierzy Mount Everest?' } })
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(onChange).toHaveBeenCalledWith({ text: 'Ile mierzy Mount Everest?' })
})

test('keeps the typed number when saving fails', async () => {
  const { onChange } = setup(makeQuestion(), vi.fn().mockRejectedValue(new Error('boom')))
  fireEvent.change(number(), { target: { value: '77' } })
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(number().value).toBe('77')
})

test('shows which media type is selected', () => {
  setup(makeQuestion({ media_type: 'image' }))
  expect(screen.getByRole('radiogroup', { name: 'Rodzaj multimediów' })).toBeTruthy()
  expect(screen.getByRole('radio', { name: 'Obraz' }).getAttribute('aria-checked')).toBe('true')
})

test('saves the media type when another one is chosen', async () => {
  const { onChange } = setup()
  await act(async () => {
    fireEvent.click(screen.getByRole('radio', { name: 'YouTube' }))
  })
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(onChange).toHaveBeenCalledWith({ media_type: 'youtube' })
})

test('renders the media editor passed in', () => {
  setup(makeQuestion(), undefined, <p>edytor multimediów</p>)
  expect(screen.getByText('edytor multimediów')).toBeTruthy()
})
