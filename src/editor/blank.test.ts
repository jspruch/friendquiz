import { expect, test } from 'vitest'
import { isBlank } from './blank'

test('counts an empty text as blank', () => {
  expect(isBlank('')).toBe(true)
})

test.each([
  ['spaces', '   '],
  ['a tab', '\t'],
  ['line breaks', '\n\r\n'],
  ['a no-break space', '\u00a0'],
  ['an ideographic space', '\u3000'],
  ['a zero-width space', '\u200b'],
  ['a byte order mark', '\ufeff'],
  ['a mix of them', ' \u200b\n\u00a0\ufeff\t\u3000'],
])('counts %s as blank', (_name, text) => {
  expect(isBlank(text)).toBe(true)
})

test.each([
  ['a letter', 'a'],
  ['a letter between spaces', ' \u200ba\u00a0'],
  ['a digit', '0'],
  ['a dash', '-'],
  ['a thin space', '\u2009'],
])('does not count %s as blank', (_name, text) => {
  expect(isBlank(text)).toBe(false)
})
