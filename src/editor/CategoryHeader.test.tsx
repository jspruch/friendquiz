import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { TYPING_SAVE_DELAY_MS } from './autosave'
import { CategoryHeader } from './CategoryHeader'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

function setup(props: { position?: number; name?: string; onNameChange?: () => Promise<void> } = {}) {
  const onNameChange = props.onNameChange ?? vi.fn().mockResolvedValue(undefined)
  const view = render(
    <CategoryHeader
      id="c3"
      position={props.position ?? 3}
      name={props.name ?? 'Filmy świąteczne'}
      onNameChange={onNameChange}
    />,
  )
  return { onNameChange, ...view }
}

const field = () => screen.getByLabelText('Kategoria 3 · nazwa') as HTMLInputElement

test('shows the category name in a labelled field', () => {
  setup()
  expect(field().value).toBe('Filmy świąteczne')
})

test('names the round and says the last category comes before the answers', () => {
  setup({ position: 3 })
  expect(screen.getByText('Runda 1 · ostatnia kategoria przed odpowiedziami')).toBeTruthy()
})

test('names the round for the other categories', () => {
  setup({ position: 4 })
  expect(screen.getByText('Runda 2')).toBeTruthy()
})

test('saves the trimmed name once after the person stops typing', async () => {
  const { onNameChange } = setup()
  fireEvent.change(field(), { target: { value: 'Filmy ' } })
  fireEvent.change(field(), { target: { value: '  Filmy zimowe  ' } })
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS - 1))
  expect(onNameChange).not.toHaveBeenCalled()
  await act(() => vi.advanceTimersByTimeAsync(1))
  expect(onNameChange).toHaveBeenCalledTimes(1)
  expect(onNameChange).toHaveBeenCalledWith('Filmy zimowe')
})

test('saves right away when the field loses focus', async () => {
  const { onNameChange } = setup()
  fireEvent.change(field(), { target: { value: 'Nowa' } })
  await act(async () => {
    fireEvent.blur(field())
  })
  expect(onNameChange).toHaveBeenCalledWith('Nowa')
})

test('saves typed text when the header goes away', async () => {
  const { onNameChange, unmount } = setup()
  fireEvent.change(field(), { target: { value: 'Ostatnie litery' } })
  unmount()
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(onNameChange).toHaveBeenCalledWith('Ostatnie litery')
})

test('keeps the typed name when saving fails', async () => {
  const { onNameChange } = setup({ onNameChange: vi.fn().mockRejectedValue(new Error('boom')) })
  fireEvent.change(field(), { target: { value: 'Zostaje' } })
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(onNameChange).toHaveBeenCalledTimes(1)
  expect(field().value).toBe('Zostaje')
})

test('limits the name to 100 characters', () => {
  setup()
  expect(field().maxLength).toBe(100)
})

test('shows a name saved elsewhere when nothing was typed', () => {
  const { rerender, onNameChange } = setup()
  rerender(<CategoryHeader id="c3" position={3} name="Z serwera" onNameChange={onNameChange} />)
  expect(field().value).toBe('Z serwera')
})

test('keeps typed text when an older value arrives from the server', () => {
  const { rerender, onNameChange } = setup()
  fireEvent.change(field(), { target: { value: 'Piszę dalej' } })
  rerender(<CategoryHeader id="c3" position={3} name="Starsza" onNameChange={onNameChange} />)
  expect(field().value).toBe('Piszę dalej')
})
