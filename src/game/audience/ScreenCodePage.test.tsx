import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { ScreenCodePage } from './ScreenCodePage'

afterEach(cleanup)

test('asks for the game code and offers to show the game', () => {
  render(<ScreenCodePage onSubmit={vi.fn()} />)
  expect(screen.getByLabelText('Wpisz kod gry')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Pokaż grę' })).toBeTruthy()
})

test('has the code field ready to type in', () => {
  render(<ScreenCodePage onSubmit={vi.fn()} />)
  expect(document.activeElement).toBe(screen.getByLabelText('Wpisz kod gry'))
})

test('submits the code in upper case without spaces when the button is clicked', async () => {
  const onSubmit = vi.fn()
  render(<ScreenCodePage onSubmit={onSubmit} />)
  await userEvent.type(screen.getByLabelText('Wpisz kod gry'), ' abc 234 ')
  await userEvent.click(screen.getByRole('button', { name: 'Pokaż grę' }))
  expect(onSubmit).toHaveBeenCalledWith('ABC234')
})

test('submits the code with Enter', async () => {
  const onSubmit = vi.fn()
  render(<ScreenCodePage onSubmit={onSubmit} />)
  await userEvent.type(screen.getByLabelText('Wpisz kod gry'), 'k7m2xq{Enter}')
  expect(onSubmit).toHaveBeenCalledWith('K7M2XQ')
})

test('does not submit an empty code', async () => {
  const onSubmit = vi.fn()
  render(<ScreenCodePage onSubmit={onSubmit} />)
  fireEvent.click(screen.getByRole('button', { name: 'Pokaż grę' }))
  await userEvent.type(screen.getByLabelText('Wpisz kod gry'), '   {Enter}')
  expect(onSubmit).not.toHaveBeenCalled()
})

test('limits the code to what a code can hold', () => {
  render(<ScreenCodePage onSubmit={vi.fn()} />)
  expect(screen.getByLabelText('Wpisz kod gry').getAttribute('maxlength')).toBe('12')
})
