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

test.each(['/quizzes/abc/edit', '/quizzes/abc/edit/'])(
  'shows the desktop editor skeleton on %s on a wide screen',
  (pathname) => {
    render(<PendingFor pathname={pathname} />)
    expect(document.querySelector('[data-editor-skeleton="desktop"]')).toBeTruthy()
    expect(document.querySelector('[data-quizzes-skeleton]')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Ładowanie…')
  },
)

test('shows the phone editor skeleton below 768px', () => {
  const original = window.matchMedia
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia
  try {
    render(<PendingFor pathname="/quizzes/abc/edit" />)
    expect(document.querySelector('[data-editor-skeleton="phone"]')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe('Ładowanie…')
  } finally {
    window.matchMedia = original
  }
})

test.each(['/login', '/quizzes/abc/play', '/screen/ABC', '/host/abc'])(
  'keeps the plain loading text on %s',
  (pathname) => {
    render(<PendingFor pathname={pathname} />)
    expect(document.querySelector('[data-quizzes-skeleton]')).toBeNull()
    expect(document.querySelector('[data-editor-skeleton]')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Ładowanie…')
  },
)
