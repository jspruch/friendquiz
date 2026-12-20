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
})
