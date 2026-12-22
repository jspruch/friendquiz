import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expect, test, vi } from 'vitest'
import { CreateQuizDialog } from './CreateQuizDialog'

function setup(onCreate = vi.fn().mockResolvedValue(undefined)) {
  const onOpenChange = vi.fn()
  render(<CreateQuizDialog open onOpenChange={onOpenChange} onCreate={onCreate} />)
  return { onCreate, onOpenChange }
}

const field = () => screen.getByLabelText('Nazwa quizu') as HTMLInputElement
const submit = () => screen.getByRole('button', { name: 'Utwórz i otwórz edytor' })

test('creates a quiz with the trimmed name', async () => {
  const user = userEvent.setup()
  const { onCreate } = setup()
  await user.type(field(), '  Quiz świąteczny  ')
  await user.click(submit())
  await waitFor(() => expect(onCreate).toHaveBeenCalledWith('Quiz świąteczny'))
})

test('says the quiz gets one tie-breaker question', () => {
  setup()
  const description = screen.getByText(/Quiz zostanie utworzony z pustą strukturą/)
  expect(description.textContent).toContain('9 kategorii × 5 pytań + 1 pytanie dogrywkowe.')
})

test('asks for a name when the field is empty', async () => {
  const user = userEvent.setup()
  const { onCreate } = setup()
  await user.click(submit())
  expect((await screen.findByRole('alert')).textContent).toBe('Wpisz nazwę quizu.')
  expect(field().getAttribute('aria-invalid')).toBe('true')
  expect(field().getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id)
  expect(onCreate).not.toHaveBeenCalled()
})

test('asks for a name when only spaces are entered', async () => {
  const user = userEvent.setup()
  const { onCreate } = setup()
  await user.type(field(), '   ')
  await user.click(submit())
  expect((await screen.findByRole('alert')).textContent).toBe('Wpisz nazwę quizu.')
  expect(onCreate).not.toHaveBeenCalled()
})

test('rejects a name longer than 100 characters', async () => {
  const user = userEvent.setup()
  const { onCreate } = setup()
  await user.click(field())
  await user.paste('a'.repeat(101))
  await user.click(submit())
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Nazwa może mieć maksymalnie 100 znaków.',
  )
  expect(onCreate).not.toHaveBeenCalled()
})

test('opens with the cursor in the name field', async () => {
  setup()
  await waitFor(() => expect(document.activeElement).toBe(field()))
})

test('counts characters rather than UTF-16 units in the name limit', async () => {
  const user = userEvent.setup()
  const { onCreate } = setup()
  await user.click(field())
  await user.paste('😀'.repeat(100))
  await user.click(submit())
  await waitFor(() => expect(onCreate).toHaveBeenCalledWith('😀'.repeat(100)))
})

test('rejects a name of 101 emoji', async () => {
  const user = userEvent.setup()
  const { onCreate } = setup()
  await user.click(field())
  await user.paste('😀'.repeat(101))
  await user.click(submit())
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Nazwa może mieć maksymalnie 100 znaków.',
  )
  expect(onCreate).not.toHaveBeenCalled()
})

test('creates once when submitted twice quickly', async () => {
  const user = userEvent.setup()
  const onCreate = vi.fn().mockReturnValue(new Promise(() => {}))
  setup(onCreate)
  await user.type(field(), 'Quiz')
  const form = field().closest('form') as HTMLFormElement
  act(() => {
    fireEvent.submit(form)
    fireEvent.submit(form)
  })
  expect(onCreate).toHaveBeenCalledTimes(1)
})

test('keeps the name and explains when creating fails', async () => {
  const user = userEvent.setup()
  const { onOpenChange } = setup(vi.fn().mockRejectedValue(new Error('boom')))
  await user.type(field(), 'Quiz')
  await user.click(submit())
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Nie udało się utworzyć quizu. Spróbuj ponownie.',
  )
  expect(field().value).toBe('Quiz')
  expect(onOpenChange).not.toHaveBeenCalled()
  expect((submit() as HTMLButtonElement).disabled).toBe(false)
})

test('starts empty when opened again', async () => {
  const user = userEvent.setup()
  function Host() {
    const [open, setOpen] = useState(true)
    return (
      <>
        <button onClick={() => setOpen(true)}>otwórz</button>
        <CreateQuizDialog open={open} onOpenChange={setOpen} onCreate={vi.fn()} />
      </>
    )
  }
  render(<Host />)
  await user.type(field(), 'Stara nazwa')
  await user.click(screen.getByRole('button', { name: 'Anuluj' }))
  expect(screen.queryByLabelText('Nazwa quizu')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'otwórz' }))
  expect(field().value).toBe('')
})

test('cannot be closed while creating', async () => {
  const user = userEvent.setup()
  const onCreate = vi.fn().mockReturnValue(new Promise(() => {}))
  const { onOpenChange } = setup(onCreate)
  await user.type(field(), 'Quiz')
  await user.click(submit())
  await user.keyboard('{Escape}')
  await user.click(screen.getByRole('button', { name: 'Zamknij' }))
  await user.click(screen.getByRole('button', { name: 'Anuluj' }))
  expect(onOpenChange).not.toHaveBeenCalled()
  expect(screen.getByRole('dialog')).toBeTruthy()
})

test('closes from the close button when idle', async () => {
  const user = userEvent.setup()
  const { onOpenChange } = setup()
  await user.click(screen.getByRole('button', { name: 'Zamknij' }))
  expect(onOpenChange).toHaveBeenCalledWith(false)
})
