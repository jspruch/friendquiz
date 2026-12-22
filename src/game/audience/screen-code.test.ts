import { expect, test } from 'vitest'
import { normalizeCode } from './screen-code'

test('writes the code in upper case without spaces', () => {
  expect(normalizeCode(' abc 234\t')).toBe('ABC234')
})

test('leaves an empty code empty', () => {
  expect(normalizeCode('   ')).toBe('')
})
