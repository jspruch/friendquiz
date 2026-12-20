import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Session } from '@supabase/supabase-js'
import { MemoryRouter } from 'react-router'
import { beforeEach, expect, test, vi } from 'vitest'
import { App } from './App'
import { AuthProvider } from './auth/AuthProvider'

const auth = vi.hoisted(() => ({
  onAuthStateChange: vi.fn(),
  signInWithOAuth: vi.fn(),
  signOut: vi.fn(),
}))

vi.mock('./lib/supabase', () => ({ supabase: { auth } }))

const session = { user: { email: 'host@example.com' } } as Session

function renderApp(path: string, initialSession: Session | null) {
  auth.onAuthStateChange.mockImplementation((callback) => {
    callback('INITIAL_SESSION', initialSession)
    return { data: { subscription: { unsubscribe: vi.fn() } } }
  })
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.resetAllMocks()
})

test('sends signed-out visitors from the host page to sign in', () => {
  renderApp('/host', null)

  expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: 'Host a quiz' })).toBeNull()
})

test('shows the host page to signed-in users', () => {
  renderApp('/host', session)

  expect(screen.getByRole('heading', { name: 'Host a quiz' })).toBeTruthy()
})

test('starts Google sign-in from the home page', async () => {
  auth.signInWithOAuth.mockResolvedValue({ error: null })
  renderApp('/', null)

  await userEvent.click(
    screen.getByRole('button', { name: 'Sign in with Google' }),
  )

  expect(auth.signInWithOAuth).toHaveBeenCalledWith({
    provider: 'google',
    options: { redirectTo: window.location.origin },
  })
})

test('shows the reason when sign-in fails', async () => {
  auth.signInWithOAuth.mockResolvedValue({
    error: { message: 'Provider is not enabled' },
  })
  renderApp('/', null)

  await userEvent.click(
    screen.getByRole('button', { name: 'Sign in with Google' }),
  )

  expect((await screen.findByRole('alert')).textContent).toBe(
    'Provider is not enabled',
  )
})
