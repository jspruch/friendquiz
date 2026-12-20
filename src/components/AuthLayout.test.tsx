import { render, screen, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import { AuthLayout } from './AuthLayout'

test('shows the brand, the intro panel and the page content', () => {
  render(
    <AuthLayout eyebrow="Panel admina" title="Tytuł" extra={<p>Dodatek</p>} footer="Stopka">
      <h1>Treść</h1>
    </AuthLayout>,
  )
  expect(screen.getByText('Friendquiz')).toBeTruthy()
  expect(screen.getByText('Panel admina')).toBeTruthy()
  expect(screen.getByRole('heading', { level: 2, name: 'Tytuł' })).toBeTruthy()
  expect(screen.getByText('Dodatek')).toBeTruthy()
  expect(screen.getByText('Stopka')).toBeTruthy()
  expect(
    within(screen.getByRole('main')).getByRole('heading', { level: 1, name: 'Treść' }),
  ).toBeTruthy()
})
