import { expect, test } from 'vitest'
import { cellTarget, parsePoints } from './score-input'

test.each([
  ['5', 5],
  [' 3 ', 3],
  ['0', 0],
  ['', null],
  ['   ', null],
])('reads %j as %j', (input, expected) => {
  expect(parsePoints(input)).toBe(expected)
})

test.each(['6', '-1', '2,5', '2.5', 'a', '05', '10', '1 2'])('refuses %j', (input) => {
  expect(parsePoints(input)).toBe('invalid')
})

test('Enter and the down arrow go to the next team in the same column', () => {
  expect(cellTarget('Enter', 1, 2, 4, 3)).toEqual({ row: 2, col: 2 })
  expect(cellTarget('ArrowDown', 1, 2, 4, 3)).toEqual({ row: 2, col: 2 })
})

test('Enter at the last team goes to the first team of the next column', () => {
  expect(cellTarget('Enter', 3, 0, 4, 3)).toEqual({ row: 0, col: 1 })
})

test('Enter in the very last cell stays put', () => {
  expect(cellTarget('Enter', 3, 2, 4, 3)).toBeNull()
})

test('the down arrow at the last team stays put', () => {
  expect(cellTarget('ArrowDown', 3, 0, 4, 3)).toBeNull()
})

test('the up arrow goes to the previous team and stops at the first', () => {
  expect(cellTarget('ArrowUp', 2, 1, 4, 3)).toEqual({ row: 1, col: 1 })
  expect(cellTarget('ArrowUp', 0, 1, 4, 3)).toBeNull()
})

test('the side arrows move between columns and stop at the edges', () => {
  expect(cellTarget('ArrowRight', 1, 0, 4, 3)).toEqual({ row: 1, col: 1 })
  expect(cellTarget('ArrowLeft', 1, 1, 4, 3)).toEqual({ row: 1, col: 0 })
  expect(cellTarget('ArrowLeft', 1, 0, 4, 3)).toBeNull()
  expect(cellTarget('ArrowRight', 1, 2, 4, 3)).toBeNull()
})

test('other keys do not move', () => {
  expect(cellTarget('a', 1, 1, 4, 3)).toBeNull()
  expect(cellTarget('Tab', 1, 1, 4, 3)).toBeNull()
})
