import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { SaveTrackerProvider, TYPING_SAVE_DELAY_MS, useAutosavedValue } from './autosave'
import { SAVED_TOAST_MS, SaveToast } from './SaveToast'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

function Field({ save }: { save: (value: string) => Promise<void> }) {
  const { value, setValue } = useAutosavedValue<string>('question:1:text', '', save)
  return <input aria-label="Treść" value={value} onChange={(event) => setValue(event.target.value)} />
}

function setup(save: (value: string) => Promise<void>) {
  render(
    <SaveTrackerProvider>
      <Field save={save} />
      <SaveToast />
    </SaveTrackerProvider>,
  )
  return {
    type: (value: string) => fireEvent.change(screen.getByLabelText('Treść'), { target: { value } }),
    toast: () => document.querySelector('[data-save-toast]') as HTMLElement,
  }
}

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

test('shows nothing before anything is saved', () => {
  const { toast } = setup(vi.fn())
  expect(toast().textContent).toBe('')
})

test('stays hidden while the change waits and shows a spinner while it saves', async () => {
  const pending = deferred()
  const { type, toast } = setup(vi.fn().mockReturnValue(pending.promise))
  type('a')
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS - 1))
  expect(toast().textContent).toBe('')
  await act(() => vi.advanceTimersByTimeAsync(1))
  expect(toast().textContent).toBe('Zapisywanie…')
  expect(toast().querySelector('svg.animate-spin')).toBeTruthy()
})

test('shows the success for a moment after the save and then hides', async () => {
  const { type, toast } = setup(vi.fn().mockResolvedValue(undefined))
  type('a')
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(toast().textContent).toBe('✓ Zapisano wszystkie zmiany')
  await act(() => vi.advanceTimersByTimeAsync(SAVED_TOAST_MS - 1))
  expect(toast().textContent).toBe('✓ Zapisano wszystkie zmiany')
  await act(() => vi.advanceTimersByTimeAsync(1))
  expect(toast().textContent).toBe('')
})

test('keeps a failed save on screen until a retry succeeds', async () => {
  const save = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined)
  const { type, toast } = setup(save)
  type('a')
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(screen.getByRole('alert').textContent).toContain('Nie udało się zapisać.')
  await act(() => vi.advanceTimersByTimeAsync(60_000))
  expect(screen.getByRole('alert')).toBeTruthy()
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' })))
  expect(screen.queryByRole('alert')).toBeNull()
  expect(toast().textContent).toBe('✓ Zapisano wszystkie zmiany')
})

test('sits in a fixed corner of the screen', () => {
  const { toast } = setup(vi.fn())
  expect(toast().className).toContain('fixed')
  expect(toast().className).toContain('right-6')
  expect(toast().className).toContain('bottom-6')
})
