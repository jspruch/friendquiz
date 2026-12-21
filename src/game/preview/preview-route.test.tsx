import { render, screen } from '@testing-library/react'
import { createMemoryHistory } from '@tanstack/react-router'
import { expect, test, vi } from 'vitest'
import { App } from '../../App'
import { AuthProvider } from '../../auth/AuthProvider'

vi.mock('../../lib/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: (callback: (event: string, session: null) => void) => {
        callback('INITIAL_SESSION', null)
        return { data: { subscription: { unsubscribe: vi.fn() } } }
      },
    },
    from: vi.fn(),
  },
}))

test('opens the slide preview without signing in during development', async () => {
  render(
    <AuthProvider>
      <App history={createMemoryHistory({ initialEntries: ['/podglad-slajdow'] })} />
    </AuthProvider>,
  )
  expect(await screen.findByRole('combobox')).toBeTruthy()
})
