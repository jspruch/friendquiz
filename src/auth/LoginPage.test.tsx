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

test('says nothing about players needing no account', () => {
  render(<LoginPage />)
  expect(screen.queryByText(/Gracze nie potrzebują konta/)).toBeNull()
})

test('keeps the button usable after leaving for Google', async () => {
  signInWithOAuth.mockResolvedValue({ error: null })
  render(<LoginPage />)
  const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Zaloguj się przez Google' })
  await userEvent.click(button)
  expect(button.disabled).toBe(false)
})
