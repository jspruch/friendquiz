import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { TeamNamesDialog } from './TeamNamesDialog'

const teams = [
  { id: 't1', name: 'Lisy', position: 1 },
  { id: 't2', name: 'Wilki', position: 2 },
]

function setup(onSave = vi.fn().mockResolvedValue(undefined)) {
  const onClose = vi.fn()
  render(<TeamNamesDialog teams={teams} onSave={onSave} onClose={onClose} />)
  return { onSave, onClose }
}

async function rename(label: string, value: string) {
  const field = screen.getByLabelText(label)
  await userEvent.clear(field)
  if (value) await userEvent.type(field, value)
}

test('lists the teams with their names', () => {
  setup()
  expect((screen.getByLabelText('Nazwa drużyny 1') as HTMLInputElement).value).toBe('Lisy')
  expect((screen.getByLabelText('Nazwa drużyny 2') as HTMLInputElement).value).toBe('Wilki')
})

test('saves only the names that changed and closes', async () => {
  const { onSave, onClose } = setup()
  await rename('Nazwa drużyny 2', '  Sowy ')
  await userEvent.click(screen.getByRole('button', { name: 'Zapisz nazwy' }))
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
  expect(onSave).toHaveBeenCalledWith([{ id: 't2', name: 'Sowy' }])
})

test('closes without saving when nothing changed', async () => {
  const { onSave, onClose } = setup()
  await userEvent.click(screen.getByRole('button', { name: 'Zapisz nazwy' }))
  expect(onClose).toHaveBeenCalledTimes(1)
  expect(onSave).not.toHaveBeenCalled()
})

test('asks for a name when one is blank', async () => {
  const { onSave } = setup()
  await rename('Nazwa drużyny 1', '')
  await userEvent.click(screen.getByRole('button', { name: 'Zapisz nazwy' }))
  expect(await screen.findByText('Wpisz nazwę drużyny.')).toBeTruthy()
  expect(onSave).not.toHaveBeenCalled()
})

test('refuses a name longer than 60 characters', async () => {
  const { onSave } = setup()
  await rename('Nazwa drużyny 1', 'a'.repeat(61))
  await userEvent.click(screen.getByRole('button', { name: 'Zapisz nazwy' }))
  expect(await screen.findByText('Nazwa może mieć maksymalnie 60 znaków.')).toBeTruthy()
  expect(onSave).not.toHaveBeenCalled()
})

test('refuses a name another team already has, ignoring case', async () => {
  const { onSave } = setup()
  await rename('Nazwa drużyny 2', 'LISY')
  await userEvent.click(screen.getByRole('button', { name: 'Zapisz nazwy' }))
  expect(await screen.findByText('Taka drużyna już jest.')).toBeTruthy()
  expect(onSave).not.toHaveBeenCalled()
})

test('does not save a name that only gained spaces', async () => {
  const { onSave } = setup()
  await rename('Nazwa drużyny 1', 'Lisy ')
  await userEvent.click(screen.getByRole('button', { name: 'Zapisz nazwy' }))
  expect(onSave).not.toHaveBeenCalled()
})

test('saves once on a double click', async () => {
  let finish: () => void = () => {}
  const onSave = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)))
  setup(onSave)
  await rename('Nazwa drużyny 1', 'Nowi')
  const button = screen.getByRole('button', { name: 'Zapisz nazwy' })
  button.click()
  button.click()
  expect(onSave).toHaveBeenCalledTimes(1)
  finish()
})

test('keeps the dialog open and shows a message when saving fails', async () => {
  const { onClose } = setup(vi.fn().mockRejectedValue(new Error('boom')))
  await rename('Nazwa drużyny 1', 'Nowi')
  await userEvent.click(screen.getByRole('button', { name: 'Zapisz nazwy' }))
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Nie udało się zapisać nazw. Spróbuj ponownie.',
  )
  expect(onClose).not.toHaveBeenCalled()
  expect((screen.getByLabelText('Nazwa drużyny 1') as HTMLInputElement).value).toBe('Nowi')
})

test('closes with Anuluj without saving', async () => {
  const { onSave, onClose } = setup()
  await rename('Nazwa drużyny 1', 'Nowi')
  await userEvent.click(screen.getByRole('button', { name: 'Anuluj' }))
  expect(onClose).toHaveBeenCalledTimes(1)
  expect(onSave).not.toHaveBeenCalled()
})
