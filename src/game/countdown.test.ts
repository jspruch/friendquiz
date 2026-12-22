import { expect, test } from 'vitest'
import { TIE_BREAK_SECONDS, formatCountdown, secondsLeft } from './countdown'

test('gives the tie-breaker one minute', () => {
  expect(TIE_BREAK_SECONDS).toBe(60)
})

test('counts whole seconds down from a minute and stops at zero', () => {
  const start = 1_000_000
  expect(secondsLeft(start, start)).toBe(60)
  expect(secondsLeft(start, start + 400)).toBe(60)
  expect(secondsLeft(start, start + 1000)).toBe(59)
  expect(secondsLeft(start, start + 59_500)).toBe(1)
  expect(secondsLeft(start, start + 60_000)).toBe(0)
  expect(secondsLeft(start, start + 600_000)).toBe(0)
})

test('never shows more than a minute when the screen’s clock is behind', () => {
  expect(secondsLeft(1_000_000, 990_000)).toBe(60)
})

test('writes minutes and seconds', () => {
  expect(formatCountdown(60)).toBe('1:00')
  expect(formatCountdown(42)).toBe('0:42')
  expect(formatCountdown(5)).toBe('0:05')
})
