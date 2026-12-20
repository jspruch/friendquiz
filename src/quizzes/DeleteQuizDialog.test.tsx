import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { DeleteQuizDialog } from './DeleteQuizDialog'

const movies = { id: 'q2', name: 'Wieczór Filmowy' }

function setup(onDelete = vi.fn().mockResolvedValue(undefined)) {
  const onCancel = vi.fn()
  render(<DeleteQuizDialog quiz={movies} onCancel={onCancel} onDelete={onDelete} />)
  return { onCancel, onDelete }
}

const confirm = () => screen.getByRole('button', { name: 'Usuń quiz' })

test('names the quiz that will be deleted', () => {
  setup()
  expect(screen.getByText('Usunąć quiz?')).toBeTruthy()
  expect(
    screen.getByText('Quiz „Wieczór Filmowy” i wszystkie jego pytania zostaną trwale usunięte.'),
  ).toBeTruthy()
})

test('is closed when no quiz is chosen', () => {
  render(<DeleteQuizDialog quiz={null} onCancel={vi.fn()} onDelete={vi.fn()} />)
  expect(screen.queryByRole('alertdialog')).toBeNull()
})

test('cancel does not delete', async () => {
  const user = userEvent.setup()
  const { onCancel, onDelete } = setup()
  await user.click(screen.getByRole('button', { name: 'Anuluj' }))
  expect(onCancel).toHaveBeenCalledTimes(1)
  expect(onDelete).not.toHaveBeenCalled()
})

test('deletes once when clicked twice quickly', async () => {
  const { onDelete } = setup(vi.fn().mockReturnValue(new Promise(() => {})))
  const button = confirm()
  act(() => {
    fireEvent.click(button)
    fireEvent.click(button)
  })
  expect(onDelete).toHaveBeenCalledTimes(1)
})

test('cannot be cancelled while deleting', async () => {
  const user = userEvent.setup()
  const { onCancel } = setup(vi.fn().mockReturnValue(new Promise(() => {})))
  await user.click(confirm())
  await user.keyboard('{Escape}')
  expect(onCancel).not.toHaveBeenCalled()
})

test('explains a failure and stays open', async () => {
  const user = userEvent.setup()
  const { onCancel } = setup(vi.fn().mockRejectedValue(new Error('boom')))
  await user.click(confirm())
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Nie udało się usunąć quizu. Spróbuj ponownie.',
  )
  expect(screen.getByRole('alertdialog')).toBeTruthy()
  expect(onCancel).not.toHaveBeenCalled()
  expect((confirm() as HTMLButtonElement).disabled).toBe(false)
})

test('forgets an earlier failure for another quiz with the same name', async () => {
  const user = userEvent.setup()
  const onDelete = vi.fn().mockRejectedValue(new Error('boom'))
  const { rerender } = render(
    <DeleteQuizDialog quiz={movies} onCancel={vi.fn()} onDelete={onDelete} />,
  )
  await user.click(confirm())
  await screen.findByRole('alert')
  rerender(
    <DeleteQuizDialog
      quiz={{ id: 'q9', name: movies.name }}
      onCancel={vi.fn()}
      onDelete={onDelete}
    />,
  )
  expect(screen.queryByRole('alert')).toBeNull()
})
