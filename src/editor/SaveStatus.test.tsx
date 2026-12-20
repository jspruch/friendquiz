import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { SaveTrackerProvider, useAutosave } from './autosave'
import { SaveStatus } from './SaveStatus'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

function Field({ save }: { save: (value: string) => Promise<void> }) {
  const [value, setValue] = useState('a')
  useAutosave(value, save)
  return <button onClick={() => setValue('b')}>zmień</button>
}

function setup(save: (value: string) => Promise<void>) {
  render(
    <SaveTrackerProvider>
      <SaveStatus />
      <Field save={save} />
    </SaveTrackerProvider>,
  )
}

test('says everything is saved when nothing is pending', () => {
  setup(vi.fn().mockResolvedValue(undefined))
  expect(screen.getByText('✓ Zapisano wszystkie zmiany')).toBeTruthy()
})

test('says it is saving while a change is pending', () => {
  setup(vi.fn().mockResolvedValue(undefined))
  fireEvent.click(screen.getByRole('button', { name: 'zmień' }))
  expect(screen.getByText('Zapisywanie…')).toBeTruthy()
  expect(screen.queryByText('✓ Zapisano wszystkie zmiany')).toBeNull()
})

test('explains a failed save and saves again on retry', async () => {
  const save = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(undefined)
  setup(save)
  fireEvent.click(screen.getByRole('button', { name: 'zmień' }))
  await act(() => vi.advanceTimersByTimeAsync(800))
  expect(screen.getByRole('alert').textContent).toContain('Nie udało się zapisać. Spróbuj ponownie.')
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }))
  })
  expect(save).toHaveBeenCalledTimes(2)
  expect(screen.getByText('✓ Zapisano wszystkie zmiany')).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})
