import { expect, test } from 'vitest'
import { initial } from './initial'

test('keeps an emoji whole', () => {
  expect(initial('🎉 Kuba')).toBe('🎉')
})

test('uppercases a letter', () => {
  expect(initial('ola')).toBe('O')
})

test('returns nothing for an empty name', () => {
  expect(initial('')).toBe('')
})
