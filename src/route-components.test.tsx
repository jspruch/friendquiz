import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { Pending } from './route-components'

test('announces that the page is loading', () => {
  render(<Pending />)
  expect(screen.getByRole('status').textContent).toBe('Ładowanie…')
})
