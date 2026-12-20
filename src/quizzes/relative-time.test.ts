import { describe, expect, test } from 'vitest'
import { relativeTime } from './relative-time'

const now = new Date(2026, 11, 20, 12, 0, 0)

function ago(ms: number) {
  return new Date(now.getTime() - ms).toISOString()
}

describe('relativeTime', () => {
  test('says just now for under a minute', () => {
    expect(relativeTime(ago(30_000), now)).toBe('przed chwilą')
  })

  test('says just now for a time slightly in the future', () => {
    expect(relativeTime(ago(-20_000), now)).toBe('przed chwilą')
  })

  test('counts minutes', () => {
    expect(relativeTime(ago(5 * 60_000), now)).toBe('5 min temu')
  })

  test('counts hours', () => {
    expect(relativeTime(ago(2 * 3_600_000), now)).toBe('2 godz. temu')
  })

  test('says yesterday for the previous calendar day', () => {
    expect(relativeTime(new Date(2026, 11, 19, 9, 0).toISOString(), now)).toBe(
      'wczoraj',
    )
  })

  test('says yesterday shortly after midnight too', () => {
    const night = new Date(2026, 11, 20, 1, 0)
    expect(relativeTime(new Date(2026, 11, 19, 23, 0).toISOString(), night)).toBe(
      'wczoraj',
    )
  })

  test('counts days', () => {
    expect(relativeTime(new Date(2026, 11, 17, 12, 0).toISOString(), now)).toBe(
      '3 dni temu',
    )
  })

  const daysAgo = (days: number) =>
    relativeTime(new Date(2026, 11, 20 - days, 12, 0).toISOString(), now)

  test('counts two to six days', () => {
    expect(daysAgo(2)).toBe('2 dni temu')
    expect(daysAgo(6)).toBe('6 dni temu')
  })

  test('says a week ago from seven to thirteen days', () => {
    expect(daysAgo(7)).toBe('tydzień temu')
    expect(daysAgo(13)).toBe('tydzień temu')
  })

  test('counts weeks from fourteen to twenty-nine days', () => {
    expect(daysAgo(14)).toBe('2 tyg. temu')
    expect(daysAgo(20)).toBe('2 tyg. temu')
    expect(daysAgo(21)).toBe('3 tyg. temu')
    expect(daysAgo(27)).toBe('3 tyg. temu')
    expect(daysAgo(28)).toBe('4 tyg. temu')
    expect(daysAgo(29)).toBe('4 tyg. temu')
  })

  test('says a month ago from thirty to fifty-nine days', () => {
    expect(daysAgo(30)).toBe('miesiąc temu')
    expect(daysAgo(59)).toBe('miesiąc temu')
  })

  test('counts months from sixty days', () => {
    expect(daysAgo(60)).toBe('2 mies. temu')
    expect(daysAgo(89)).toBe('2 mies. temu')
    expect(daysAgo(90)).toBe('3 mies. temu')
    expect(daysAgo(400)).toBe('13 mies. temu')
  })
})
