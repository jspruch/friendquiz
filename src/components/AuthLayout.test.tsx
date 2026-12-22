import { render, screen, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import { AuthLayout } from './AuthLayout'

test('shows the brand, the intro panel and the page content', () => {
  render(
    <AuthLayout eyebrow="Panel admina" title="Tytuł" extra={<p>Dodatek</p>} footer="Stopka">
      <h1>Treść</h1>
    </AuthLayout>,
  )
  expect(screen.getAllByText('Friendquiz').length).toBeGreaterThan(0)
  expect(screen.getByText('Panel admina')).toBeTruthy()
  expect(screen.getByRole('heading', { level: 2, name: 'Tytuł' })).toBeTruthy()
  expect(screen.getByText('Dodatek')).toBeTruthy()
  expect(screen.getByText('Stopka')).toBeTruthy()
  expect(
    within(screen.getByRole('main')).getByRole('heading', { level: 1, name: 'Treść' }),
  ).toBeTruthy()
})

test('leaves out the footer when there is none', () => {
  const { container } = render(
    <AuthLayout eyebrow="Panel admina" title="Tytuł" extra={<p>Dodatek</p>}>
      <h1>Treść</h1>
    </AuthLayout>,
  )
  const panel = container.querySelector('section') as HTMLElement
  expect(panel.lastElementChild?.textContent).toBe('')
})

test('shows a small logo above the form that disappears when the panel sits beside it', () => {
  render(
    <AuthLayout eyebrow="Panel admina" title="Tytuł" extra={<p>Dodatek</p>} footer="Stopka">
      <h1>Treść</h1>
    </AuthLayout>,
  )
  const main = screen.getByRole('main')
  const logo = within(main).getByText('Friendquiz')
  const wrapper = logo.closest('[data-phone-logo]') as HTMLElement
  expect(wrapper).toBeTruthy()
  expect(wrapper.className).toContain('min-[960px]:hidden')
  expect(main.firstElementChild).toBe(wrapper)
  expect(wrapper.getAttribute('aria-hidden')).toBe('true')
})
