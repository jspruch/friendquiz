import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { LoginPage } from './LoginPage'

const { signInWithOAuth } = vi.hoisted(() => ({ signInWithOAuth: vi.fn() }))

vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { signInWithOAuth } },
}))

beforeEach(() => {
  signInWithOAuth.mockReset()
})

test('lets the person pick a Google account', async () => {
  signInWithOAuth.mockResolvedValue({ error: null })
  render(<LoginPage />)
  await userEvent.click(screen.getByRole('button', { name: 'Zaloguj się przez Google' }))
  expect(signInWithOAuth).toHaveBeenCalledWith({
    provider: 'google',
    options: {
      redirectTo: window.location.origin,
      queryParams: { prompt: 'select_account' },
    },
  })
})

test('keeps the button usable after leaving for Google', async () => {
  signInWithOAuth.mockResolvedValue({ error: null })
  render(<LoginPage />)
  const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Zaloguj się przez Google' })
  await userEvent.click(button)
  expect(button.disabled).toBe(false)
})

test('explains that sign-in failed', async () => {
  signInWithOAuth.mockResolvedValue({ error: { message: 'Provider is not enabled' } })
  render(<LoginPage />)
  await userEvent.click(screen.getByRole('button', { name: 'Zaloguj się przez Google' }))
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Nie udało się zalogować. Spróbuj ponownie.',
  )
})

test('clears the error on the next attempt', async () => {
  signInWithOAuth.mockResolvedValueOnce({ error: { message: 'x' } })
  signInWithOAuth.mockResolvedValueOnce({ error: null })
  render(<LoginPage />)
  const button = screen.getByRole('button', { name: 'Zaloguj się przez Google' })
  await userEvent.click(button)
  await screen.findByRole('alert')
  await userEvent.click(button)
  expect(screen.queryByRole('alert')).toBeNull()
})
