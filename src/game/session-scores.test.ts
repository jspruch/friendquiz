import { beforeEach, describe, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  result: { data: null as unknown, error: null as unknown },
  calls: [] as [string, ...unknown[]][],
}))

vi.mock('@/lib/supabase', () => ({ supabase: { from: mocks.from, rpc: vi.fn() } }))

import { guessesQuery, saveGuess, saveScore, scoresQuery } from './session-data'

function chain() {
  const settle = () => Promise.resolve({ ...mocks.result })
  const link: Record<string, unknown> = {}
  for (const name of ['select', 'eq', 'upsert', 'delete']) {
    link[name] = (...args: unknown[]) => {
      mocks.calls.push([name, ...args])
      return Object.assign(settle(), link)
    }
  }
  return link
}

beforeEach(() => {
  mocks.calls = []
  mocks.result.data = null
  mocks.result.error = null
  mocks.from.mockReset()
  mocks.from.mockImplementation((table: string) => {
    mocks.calls.push(['from', table])
    return chain()
  })
})

describe('scoresQuery', () => {
  test('groups the scores of a game by team and category', async () => {
    mocks.result.data = [
      { team_id: 't1', category_position: 1, points: 4 },
      { team_id: 't1', category_position: 2, points: 0 },
      { team_id: 't2', category_position: 1, points: 5 },
    ]
    const options = scoresQuery('s1')
    expect(options.queryKey).toEqual(['scores', 's1'])
    const points = await (options.queryFn as () => Promise<Map<string, Map<number, number>>>)()
    expect(points.get('t1')?.get(2)).toBe(0)
    expect(points.get('t1')?.get(1)).toBe(4)
    expect(points.get('t2')?.get(1)).toBe(5)
    expect(mocks.calls).toContainEqual(['from', 'scores'])
    expect(mocks.calls).toContainEqual(['eq', 'teams.session_id', 's1'])
  })

  test('is empty when nothing was entered', async () => {
    mocks.result.data = []
    const points = await (scoresQuery('s1').queryFn as () => Promise<Map<string, unknown>>)()
    expect(points.size).toBe(0)
  })

  test('fails when the scores cannot be read', async () => {
    mocks.result.error = new Error('denied')
    await expect((scoresQuery('s1').queryFn as () => Promise<unknown>)()).rejects.toBeTruthy()
  })
})

describe('guessesQuery', () => {
  test('groups the guesses of a game by team and question as numbers', async () => {
    mocks.result.data = [
      { team_id: 't1', question_id: 'q1', guess: '8849.5' },
      { team_id: 't2', question_id: 'q1', guess: 12 },
    ]
    const options = guessesQuery('s1')
    expect(options.queryKey).toEqual(['guesses', 's1'])
    const guesses = await (options.queryFn as () => Promise<Map<string, Map<string, number>>>)()
    expect(guesses.get('t1')?.get('q1')).toBe(8849.5)
    expect(guesses.get('t2')?.get('q1')).toBe(12)
    expect(mocks.calls).toContainEqual(['eq', 'teams.session_id', 's1'])
  })
})

describe('saveScore', () => {
  test('writes a value with an upsert on the team and category', async () => {
    await saveScore('t1', 3, 4)
    expect(mocks.calls).toContainEqual(['from', 'scores'])
    expect(mocks.calls).toContainEqual([
      'upsert',
      { team_id: 't1', category_position: 3, points: 4 },
      { onConflict: 'team_id,category_position' },
    ])
  })

  test('writes zero as a value', async () => {
    await saveScore('t1', 3, 0)
    expect(mocks.calls.some(([name]) => name === 'upsert')).toBe(true)
    expect(mocks.calls.some(([name]) => name === 'delete')).toBe(false)
  })

  test('deletes the row for an empty value', async () => {
    await saveScore('t1', 3, null)
    expect(mocks.calls).toContainEqual(['delete'])
    expect(mocks.calls).toContainEqual(['eq', 'team_id', 't1'])
    expect(mocks.calls).toContainEqual(['eq', 'category_position', 3])
  })

  test('fails when the write is refused', async () => {
    mocks.result.error = new Error('denied')
    await expect(saveScore('t1', 3, 4)).rejects.toBeTruthy()
    await expect(saveScore('t1', 3, null)).rejects.toBeTruthy()
  })
})

describe('saveGuess', () => {
  test('writes a guess with an upsert on the team and question', async () => {
    await saveGuess('t1', 'q1', 8849.5)
    expect(mocks.calls).toContainEqual(['from', 'tiebreak_guesses'])
    expect(mocks.calls).toContainEqual([
      'upsert',
      { team_id: 't1', question_id: 'q1', guess: 8849.5 },
      { onConflict: 'team_id,question_id' },
    ])
  })

  test('deletes the row for an empty value', async () => {
    await saveGuess('t1', 'q1', null)
    expect(mocks.calls).toContainEqual(['delete'])
    expect(mocks.calls).toContainEqual(['eq', 'question_id', 'q1'])
  })

  test('fails when the write is refused', async () => {
    mocks.result.error = new Error('denied')
    await expect(saveGuess('t1', 'q1', 3)).rejects.toBeTruthy()
  })
})
