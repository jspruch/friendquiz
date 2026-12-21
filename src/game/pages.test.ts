import { expect, test } from 'vitest'
import { finalPageCount, finalPageOf, pageCount, pageOf } from './pages'

const rows = (count: number, place = (index: number) => index + 1) =>
  Array.from({ length: count }, (_, index) => ({ id: index, place: place(index) }))

test('a scoreboard with up to 12 teams has one page', () => {
  expect([0, 1, 7, 12].map(pageCount)).toEqual([1, 1, 1, 1])
})

test('a scoreboard splits into pages of 12 teams', () => {
  expect([13, 24, 25, 30].map(pageCount)).toEqual([2, 2, 3, 3])
})

test('a scoreboard page holds its own 12 teams', () => {
  const all = rows(30)
  expect(pageOf(all, 1).map((row) => row.id)).toEqual(all.slice(0, 12).map((row) => row.id))
  expect(pageOf(all, 3).length).toBe(6)
  expect(pageOf(all, 3)[0].id).toBe(24)
})

test('the final results have one page up to 13 teams', () => {
  expect([1, 2, 3, 8, 13].map((teams) => finalPageCount(teams))).toEqual([1, 1, 1, 1, 1])
})

test('the final results continue on pages of 12 teams after the first 13', () => {
  expect([14, 25, 26, 30].map((teams) => finalPageCount(teams))).toEqual([2, 2, 3, 3])
})

test('shared podium places make the first final page hold more teams', () => {
  expect(finalPageCount(15, 5)).toBe(1)
  expect(finalPageCount(16, 5)).toBe(2)
})

test('the first final page holds the podium and 10 other teams', () => {
  const all = rows(30)
  expect(finalPageOf(all, 1).length).toBe(13)
  expect(finalPageOf(all, 2).map((row) => row.id)[0]).toBe(13)
  expect(finalPageOf(all, 2).length).toBe(12)
  expect(finalPageOf(all, 3).length).toBe(5)
})

test('the first final page keeps every team that shares a podium place', () => {
  const all = rows(30, (index) => (index < 5 ? 1 : index + 1))
  expect(finalPageOf(all, 1).length).toBe(15)
  expect(finalPageOf(all, 2)[0].id).toBe(15)
})

test('a page beyond the last one is empty', () => {
  expect(pageOf(rows(5), 2)).toEqual([])
  expect(finalPageOf(rows(5), 2)).toEqual([])
})
