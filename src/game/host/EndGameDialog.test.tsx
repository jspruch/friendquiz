import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { EndGameDialog } from './EndGameDialog'

function setup(onConfirm = vi.fn().mockResolvedValue(undefined)) {
  const onCancel = vi.fn()
  render(<EndGameDialog onConfirm={onConfirm} onCancel={onCancel} />)
  return { onConfirm, onCancel }
}

test('asks for confirmation and says what happens', () => {
  setup()
  expect(screen.getByRole('alertdialog', { name: 'Zakończyć grę?' })).toBeTruthy()
  expect(
    screen.getByText('Gracze zobaczą ekran końcowy. Do tej gry nie będzie można wrócić.'),
  ).toBeTruthy()
})

test('cancels without ending the game', async () => {
  const { onConfirm, onCancel } = setup()
  await userEvent.click(screen.getByRole('button', { name: 'Anuluj' }))
  expect(onCancel).toHaveBeenCalledTimes(1)
  expect(onConfirm).not.toHaveBeenCalled()
})

test('ends the game once on a double click', async () => {
  let finish: () => void = () => {}
  const onConfirm = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)))
  setup(onConfirm)
  const button = screen.getByRole('button', { name: 'Zakończ grę' })
  button.click()
  button.click()
  expect(onConfirm).toHaveBeenCalledTimes(1)
  finish()
})

test('shows a message and allows trying again when ending fails', async () => {
  const onConfirm = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(undefined)
  setup(onConfirm)
  await userEvent.click(screen.getByRole('button', { name: 'Zakończ grę' }))
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Nie udało się zakończyć gry. Spróbuj ponownie.',
  )
  await userEvent.click(screen.getByRole('button', { name: 'Zakończ grę' }))
  await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(2))
})
