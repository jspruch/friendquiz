import { render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { Pending, PendingFor } from './route-components'

vi.mock('@/lib/supabase', () => ({
  supabase: { auth: {}, from: vi.fn(), rpc: vi.fn() },
}))

test('announces that the page is loading', () => {
  render(<Pending />)
  expect(screen.getByRole('status').textContent).toBe('Ładowanie…')
})

test.each(['/', '/quizzes', '/quizzes/'])('shows the quiz list skeleton on %s', (pathname) => {
  render(<PendingFor pathname={pathname} />)
  expect(document.querySelector('[data-quizzes-skeleton]')).toBeTruthy()
  expect(screen.getByRole('status').textContent).toBe('Ładowanie…')
})

test.each(['/login', '/quizzes/abc/edit', '/screen/ABC', '/host/abc'])(
  'keeps the plain loading text on %s',
  (pathname) => {
    render(<PendingFor pathname={pathname} />)
    expect(document.querySelector('[data-quizzes-skeleton]')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Ładowanie…')
  },
)
