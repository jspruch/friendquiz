import { expect, test, vi } from 'vitest'
import { fitSize } from './fit'

test('keeps the maximum when it fits', () => {
  expect(fitSize(() => true, 72, 12)).toBe(72)
})

test('falls back to the minimum when nothing fits', () => {
  expect(fitSize(() => false, 72, 12)).toBe(12)
})

test('finds the largest whole size that fits', () => {
  for (const limit of [12, 13, 37, 50, 71]) {
    expect(fitSize((size) => size <= limit, 72, 12)).toBe(limit)
  }
})

test('returns a whole number when the limits are not whole', () => {
  expect(Number.isInteger(fitSize((size) => size <= 40.5, 72, 12))).toBe(true)
})

test('asks only a handful of times', () => {
  const fits = vi.fn((size: number) => size <= 33)
  fitSize(fits, 128, 8)
  expect(fits.mock.calls.length).toBeLessThanOrEqual(10)
})
