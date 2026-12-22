import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { TimerControls } from './TimerControls'

afterEach(() => {
  vi.useRealTimers()
})

test('offers to start the minute before it runs', async () => {
  const onStart = vi.fn()
  render(<TimerControls startedAt={null} onStart={onStart} />)
  expect(screen.getByText('Odliczanie na ekranie · 1:00')).toBeTruthy()
  expect(screen.getByRole('timer').textContent).toBe('1:00')
  await userEvent.click(screen.getByRole('button', { name: '▶ Start' }))
  expect(onStart).toHaveBeenCalledTimes(1)
})

test('shows the time left while it runs and offers to start again', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  vi.setSystemTime(new Date('2026-12-22T20:00:00Z'))
  render(<TimerControls startedAt={Date.now()} onStart={vi.fn()} />)
  expect(screen.getByRole('button', { name: '↺ Od nowa' })).toBeTruthy()
  await act(() => vi.advanceTimersByTimeAsync(25_000))
  expect(screen.getByRole('timer').textContent).toBe('0:35')
  await act(() => vi.advanceTimersByTimeAsync(35_000))
  expect(screen.getByRole('timer').textContent).toBe('Czas minął')
})
