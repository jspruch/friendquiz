import { expect, test } from 'vitest'
import { formatNumber, parseNumber } from './numbers'

test('parses a whole number', () => {
  expect(parseNumber('8849')).toBe(8849)
})

test('parses a number with a space as thousands separator', () => {
  expect(parseNumber('8 849')).toBe(8849)
})

test('parses a number with a non-breaking space as thousands separator', () => {
  expect(parseNumber('8\u00a0849')).toBe(8849)
})

test('parses a decimal comma', () => {
  expect(parseNumber('8849,5')).toBe(8849.5)
})

test('parses a decimal dot', () => {
  expect(parseNumber('3.14')).toBe(3.14)
})

test('parses a negative number', () => {
  expect(parseNumber('-12')).toBe(-12)
})

test('ignores spaces around the number', () => {
  expect(parseNumber('  42  ')).toBe(42)
})

test('refuses exponent notation', () => {
  expect(parseNumber('1e3')).toBeNull()
})

test('refuses letters', () => {
  expect(parseNumber('abc')).toBeNull()
  expect(parseNumber('12abc')).toBeNull()
})

test('refuses two decimal marks', () => {
  expect(parseNumber('1,2,3')).toBeNull()
})

test('returns null for empty input and spaces only', () => {
  expect(parseNumber('')).toBeNull()
  expect(parseNumber('   ')).toBeNull()
})

test('formats with a decimal comma', () => {
  expect(formatNumber(8849.5)).toBe('8849,5')
})

test('formats a whole number without decimals', () => {
  expect(formatNumber(8849)).toBe('8849')
})

test('formats a negative number', () => {
  expect(formatNumber(-12)).toBe('-12')
})
