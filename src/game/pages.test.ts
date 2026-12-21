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
  expect([1, 2, 3, 8, 13].map((teams) => finalPageCount(rows(teams)))).toEqual([1, 1, 1, 1, 1])
})

test('the final results continue on pages of 12 teams after the first 13', () => {
  expect([14, 25, 26, 30].map((teams) => finalPageCount(rows(teams)))).toEqual([2, 2, 3, 3])
})

test('shared podium places make the first final page hold more teams', () => {
  const shared = (teams: number) => rows(teams, (index) => (index < 5 ? 1 : index + 1))
  expect(finalPageCount(shared(15))).toBe(1)
  expect(finalPageCount(shared(16))).toBe(2)
})

test('a shared third place never leaves an empty last final page', () => {
  const places = [1, 2, 3, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]
  const all = rows(places.length, (index) => places[index])
  expect(finalPageCount(all)).toBe(1)
  expect(finalPageOf(all, 1).length).toBe(14)
})

test('every final page holds teams and together they hold all of them', () => {
  for (const [count, ties] of [[13, 0], [14, 2], [25, 4], [26, 0], [30, 5], [37, 3]]) {
    const all = rows(count, (index) => (index < ties ? 1 : index + 1))
    const pages = finalPageCount(all)
    const seen = Array.from({ length: pages }, (_, page) => finalPageOf(all, page + 1))
    expect(seen.every((page) => page.length > 0)).toBe(true)
    expect(seen.flat().length).toBe(count)
  }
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
