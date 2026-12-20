import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { AppHeader } from './AppHeader'

test('shows who is signed in', () => {
  render(<AppHeader displayName="kuba" email="kuba@example.com" onSignOut={vi.fn()} />)
  expect(screen.getByText('kuba@example.com')).toBeTruthy()
  expect(screen.getByText('K')).toBeTruthy()
})

test('signs out', async () => {
  const user = userEvent.setup()
  const onSignOut = vi.fn().mockResolvedValue(undefined)
  render(<AppHeader displayName="kuba" email="kuba@example.com" onSignOut={onSignOut} />)
  await user.click(screen.getByRole('button', { name: 'Wyloguj' }))
  expect(onSignOut).toHaveBeenCalledTimes(1)
})

test('explains when signing out fails', async () => {
  const user = userEvent.setup()
  render(
    <AppHeader
      displayName="kuba"
      email="kuba@example.com"
      onSignOut={vi.fn().mockRejectedValue(new Error('fail'))}
    />,
  )
  await user.click(screen.getByRole('button', { name: 'Wyloguj' }))
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Nie udało się wylogować. Spróbuj ponownie.',
  )
})
