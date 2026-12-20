import { render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { Pending } from './route-components'

vi.mock('@/lib/supabase', () => ({
  supabase: { auth: {}, from: vi.fn(), rpc: vi.fn() },
}))

test('announces that the page is loading', () => {
  render(<Pending />)
  expect(screen.getByRole('status').textContent).toBe('Ładowanie…')
})
