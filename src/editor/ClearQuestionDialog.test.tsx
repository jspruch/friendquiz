import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { ClearQuestionDialog } from './ClearQuestionDialog'

function setup(onConfirm = vi.fn().mockResolvedValue(undefined), open = true) {
  const onCancel = vi.fn()
  render(<ClearQuestionDialog open={open} onCancel={onCancel} onConfirm={onConfirm} />)
  return { onCancel, onConfirm }
}

test('renders nothing while closed', () => {
  setup(undefined, false)
  expect(screen.queryByRole('alertdialog')).toBeNull()
})

test('asks for confirmation with the agreed copy', () => {
  setup()
  expect(screen.getByRole('alertdialog', { name: 'Wyczyścić pytanie?' })).toBeTruthy()
  expect(
    screen.getByText('Treść, odpowiedź i multimedia tego pytania zostaną usunięte.'),
  ).toBeTruthy()
})

test('cancels without clearing', () => {
  const { onCancel, onConfirm } = setup()
  fireEvent.click(screen.getByRole('button', { name: 'Anuluj' }))
  expect(onCancel).toHaveBeenCalledTimes(1)
  expect(onConfirm).not.toHaveBeenCalled()
})

test('clears once when confirmed twice quickly', () => {
  const onConfirm = vi.fn().mockReturnValue(new Promise(() => {}))
  setup(onConfirm)
  const button = screen.getByRole('button', { name: 'Wyczyść' })
  act(() => {
    fireEvent.click(button)
    fireEvent.click(button)
  })
  expect(onConfirm).toHaveBeenCalledTimes(1)
})

test('cannot be dismissed while clearing', () => {
  const { onCancel } = setup(vi.fn().mockReturnValue(new Promise(() => {})))
  fireEvent.click(screen.getByRole('button', { name: 'Wyczyść' }))
  fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' })
  expect(onCancel).not.toHaveBeenCalled()
  expect((screen.getByRole('button', { name: 'Anuluj' }) as HTMLButtonElement).disabled).toBe(true)
})

test('explains a failure and allows another try', async () => {
  const onConfirm = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(undefined)
  setup(onConfirm)
  fireEvent.click(screen.getByRole('button', { name: 'Wyczyść' }))
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Nie udało się wyczyścić pytania. Spróbuj ponownie.',
  )
  expect((screen.getByRole('button', { name: 'Wyczyść' }) as HTMLButtonElement).disabled).toBe(false)
  fireEvent.click(screen.getByRole('button', { name: 'Wyczyść' }))
  await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(2))
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
})
