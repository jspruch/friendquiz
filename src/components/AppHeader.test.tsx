import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { AppHeader } from './AppHeader'

function renderHeader(onSignOut = vi.fn().mockResolvedValue(undefined)) {
  render(<AppHeader displayName="kuba" email="kuba@example.com" onSignOut={onSignOut} />)
  return { onSignOut }
}

test('shows who is signed in', () => {
  renderHeader()
  expect(screen.getByText('kuba@example.com')).toBeTruthy()
  expect(screen.getByText('K')).toBeTruthy()
})

test('keeps sign-out in the account menu, not in the header', () => {
  renderHeader()
  expect(screen.queryByRole('button', { name: 'Wyloguj' })).toBeNull()
  expect(screen.queryByRole('menuitem', { name: 'Wyloguj' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Menu konta' }).getAttribute('aria-haspopup')).toBe(
    'menu',
  )
})

test('hides the email on narrow screens and keeps the avatar', () => {
  renderHeader()
  const email = document.querySelector('[data-account-email]') as HTMLElement
  expect(email.textContent).toBe('kuba@example.com')
  expect(email.className).toContain('max-md:hidden')
  expect(screen.getByText('K').className).not.toContain('hidden')
})

test('repeats the email in the menu only on narrow screens', async () => {
  const user = userEvent.setup()
  renderHeader()
  await user.click(screen.getByRole('button', { name: 'Menu konta' }))
  const label = document.querySelector('[data-menu-email]') as HTMLElement
  expect(label.textContent).toBe('kuba@example.com')
  expect(label.className).toContain('md:hidden')
  expect(screen.getByRole('menu').querySelector('[role="separator"]')?.className).toContain(
    'md:hidden',
  )
})

test('shows no arrow next to the avatar', () => {
  renderHeader()
  expect(screen.getByRole('button', { name: 'Menu konta' }).querySelector('svg')).toBeNull()
})

test('signs out from the account menu', async () => {
  const user = userEvent.setup()
  const { onSignOut } = renderHeader()
  await user.click(screen.getByRole('button', { name: 'Menu konta' }))
  expect(screen.getByRole('menu')).toBeTruthy()
  await user.click(screen.getByRole('menuitem', { name: 'Wyloguj' }))
  expect(onSignOut).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('menu')).toBeNull()
})

test('explains when signing out fails', async () => {
  const user = userEvent.setup()
  renderHeader(vi.fn().mockRejectedValue(new Error('fail')))
  await user.click(screen.getByRole('button', { name: 'Menu konta' }))
  await user.click(screen.getByRole('menuitem', { name: 'Wyloguj' }))
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Nie udało się wylogować. Spróbuj ponownie.',
  )
})
