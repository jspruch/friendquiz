import { expect, test } from 'vitest'
import { parseRich, plainAnswer, richToMarkup } from './rich-answer'

test('reads plain text as one regular part', () => {
  expect(parseRich('Lampa naftowa')).toEqual([{ text: 'Lampa naftowa', bold: false }])
})

test('reads the parts between double stars as bold', () => {
  expect(parseRich('Lampa **naftowa** Łukasiewicza')).toEqual([
    { text: 'Lampa ', bold: false },
    { text: 'naftowa', bold: true },
    { text: ' Łukasiewicza', bold: false },
  ])
})

test('reads a whole bold answer', () => {
  expect(parseRich('**Zorro**')).toEqual([{ text: 'Zorro', bold: true }])
})

test('keeps an unclosed mark as text', () => {
  expect(parseRich('2 ** 3 = 8')).toEqual([{ text: '2 ** 3 = 8', bold: false }])
  expect(parseRich('**a** i **b')).toEqual([
    { text: 'a', bold: true },
    { text: ' i **b', bold: false },
  ])
})

test('writes bold parts with double stars and joins neighbours of the same weight', () => {
  expect(
    richToMarkup([
      { text: 'Lampa ', bold: false },
      { text: 'naf', bold: true },
      { text: 'towa', bold: true },
      { text: '', bold: false },
    ]),
  ).toBe('Lampa **naftowa**')
})

test('writes nothing for an answer of only spaces, bold or not', () => {
  expect(richToMarkup([{ text: '  ', bold: true }, { text: ' ', bold: false }])).toBe('')
})

test('does not mark bold spaces', () => {
  expect(richToMarkup([{ text: 'a', bold: false }, { text: ' ', bold: true }, { text: 'b', bold: false }])).toBe('a b')
})

test('gives the answer without marks', () => {
  expect(plainAnswer('Lampa **naftowa**')).toBe('Lampa naftowa')
})
