import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { OnboardingPage } from './OnboardingPage'

function setup(overrides: Partial<Parameters<typeof OnboardingPage>[0]> = {}) {
  const onSubmit = vi.fn().mockResolvedValue(undefined)
  const onSwitchAccount = vi.fn().mockResolvedValue(undefined)
  render(
    <OnboardingPage
      googleName="Jakub Kowalski"
      email="kuba@example.com"
      suggestedName="Jakub"
      onSubmit={onSubmit}
      onSwitchAccount={onSwitchAccount}
      {...overrides}
    />,
  )
  return { onSubmit, onSwitchAccount }
}

const field = () => screen.getByLabelText('Twoja nazwa w aplikacji') as HTMLInputElement
const submitButton = () => screen.getByRole('button', { name: 'Przejdź do moich quizów →' })

test('starts with the name from the Google account', () => {
  setup()
  expect(field().value).toBe('Jakub')
})

test('submits the trimmed name', async () => {
  const user = userEvent.setup()
  const { onSubmit } = setup()
  await user.clear(field())
  await user.type(field(), '  Kuba  ')
  await user.click(submitButton())
  await waitFor(() => expect(onSubmit).toHaveBeenCalledWith('Kuba'))
})

test('asks for a name when only spaces are entered', async () => {
  const user = userEvent.setup()
  const { onSubmit } = setup()
  await user.clear(field())
  await user.type(field(), '   ')
  await user.click(submitButton())
  expect((await screen.findByRole('alert')).textContent).toBe('Wpisz swoją nazwę.')
  expect(field().getAttribute('aria-invalid')).toBe('true')
  expect(onSubmit).not.toHaveBeenCalled()
})

test('rejects a name longer than 50 characters', async () => {
  const user = userEvent.setup()
  const { onSubmit } = setup()
  await user.clear(field())
  await user.type(field(), 'a'.repeat(51))
  await user.click(submitButton())
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Nazwa może mieć maksymalnie 50 znaków.',
  )
  expect(onSubmit).not.toHaveBeenCalled()
})

test('does not submit twice while saving', async () => {
  const user = userEvent.setup()
  const onSubmit = vi.fn().mockReturnValue(new Promise<void>(() => {}))
  setup({ onSubmit })
  await user.click(submitButton())
  await waitFor(() => expect((submitButton() as HTMLButtonElement).disabled).toBe(true))
  expect(onSubmit).toHaveBeenCalledTimes(1)
})

test('keeps the name and explains when saving fails', async () => {
  const user = userEvent.setup()
  setup({ onSubmit: vi.fn().mockRejectedValue(new Error('fail')) })
  await user.clear(field())
  await user.type(field(), 'Kuba')
  await user.click(submitButton())
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Nie udało się zapisać. Spróbuj ponownie.',
  )
  expect(field().value).toBe('Kuba')
  expect((submitButton() as HTMLButtonElement).disabled).toBe(false)
})

test('offers signing in with another account', async () => {
  const user = userEvent.setup()
  const { onSwitchAccount } = setup()
  await user.click(screen.getByRole('button', { name: 'Zaloguj się innym kontem' }))
  expect(onSwitchAccount).toHaveBeenCalledTimes(1)
})

test('explains when switching account fails', async () => {
  const user = userEvent.setup()
  setup({ onSwitchAccount: vi.fn().mockRejectedValue(new Error('fail')) })
  await user.click(screen.getByRole('button', { name: 'Zaloguj się innym kontem' }))
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Nie udało się wylogować. Spróbuj ponownie.',
  )
})
