import { describe, expect, it } from 'vitest'
import { buildSequence } from './sequence'

const names = [
  'Kino',
  'Muzyka',
  'Filmy świąteczne',
  'Sport',
  'Geografia',
  'Historia',
  'Nauka',
  'Jedzenie',
  'Zwierzęta',
]

function input(overrides: Partial<Parameters<typeof buildSequence>[0]> = {}) {
  return {
    categories: names.map((name, index) => ({ position: index + 1, name })),
    scorePages: [1, 1, 1] as [number, number, number],
    finalPages: 1,
    tieBreakers: 0,
    ...overrides,
  }
}

describe('buildSequence', () => {
  it('lists the steps of round one in order', () => {
    const steps = buildSequence(input())
    expect(steps.slice(0, 3).map((s) => s.key)).toEqual(['lobby', 'c1', 'c1q1'])
    expect(steps.slice(6, 8).map((s) => s.key)).toEqual(['c1q5', 'c2'])
    const keys = steps.map((s) => s.key)
    const answers = keys.indexOf('r1-answers')
    expect(keys.slice(answers - 2, answers + 4)).toEqual([
      'c3q4',
      'c3q5',
      'r1-answers',
      'r1-points',
      'r1-scores',
      'c4',
    ])
  })

  it('ends with the last scoreboard and the final results when nobody is tied', () => {
    const keys = buildSequence(input()).map((s) => s.key)
    expect(keys.slice(-4)).toEqual(['r3-answers', 'r3-points', 'r3-scores', 'final'])
  })

  it('has 65 steps and 62 player slides without a tie', () => {
    const steps = buildSequence(input())
    expect(steps).toHaveLength(65)
    expect(steps.filter((s) => s.audience === s.key)).toHaveLength(62)
  })

  it('has unique keys', () => {
    const keys = buildSequence(input({ tieBreakers: 3 })).map((s) => s.key)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('labels the steps with the texts of the presenter design', () => {
    const steps = buildSequence(input())
    const label = (key: string) => steps.find((s) => s.key === key)?.label
    expect(label('lobby')).toBe('Ekran startowy')
    expect(label('c3')).toBe('3 · Filmy świąteczne')
    expect(label('c3q2')).toBe('Pytanie 2')
    expect(label('r1-answers')).toBe('Odpowiedzi · kategorie 1–3')
    expect(label('r2-answers')).toBe('Odpowiedzi · kategorie 4–6')
    expect(label('r3-answers')).toBe('Odpowiedzi · kategorie 7–9')
    expect(label('r1-points')).toBe('Punkty · runda 1')
    expect(label('r1-scores')).toBe('Tabela wyników')
    expect(label('final')).toBe('Wyniki końcowe')
  })

  it('puts question steps in the question group and the rest in main', () => {
    const steps = buildSequence(input())
    const group = (key: string) => steps.find((s) => s.key === key)?.group
    expect(group('c2q3')).toBe('question')
    expect(group('c2')).toBe('main')
    expect(group('lobby')).toBe('main')
    expect(group('r2-points')).toBe('main')
    expect(group('final')).toBe('main')
  })

  it('labels a category without a name with its number', () => {
    const steps = buildSequence(
      input({ categories: names.map((_, index) => ({ position: index + 1, name: index === 2 ? '' : names[index] })) }),
    )
    expect(steps.find((s) => s.key === 'c3')?.label).toBe('3 · Kategoria 3')
  })

  it('labels a category with a blank name with its number', () => {
    const steps = buildSequence(
      input({ categories: names.map((_, index) => ({ position: index + 1, name: index === 2 ? '   ' : names[index] })) }),
    )
    expect(steps.find((s) => s.key === 'c3')?.label).toBe('3 · Kategoria 3')
  })

  it('orders categories by position whatever the input order', () => {
    const reversed = input({
      categories: names.map((name, index) => ({ position: index + 1, name })).reverse(),
    })
    expect(buildSequence(reversed)).toEqual(buildSequence(input()))
  })

  it('adds a scoreboard step for every extra page', () => {
    const steps = buildSequence(input({ scorePages: [1, 3, 2] }))
    const keys = steps.map((s) => s.key)
    expect(keys).toContain('r2-scores')
    expect(keys).toContain('r2-scores-2')
    expect(keys).toContain('r2-scores-3')
    expect(keys).not.toContain('r2-scores-4')
    expect(keys).not.toContain('r1-scores-2')
    expect(keys).toContain('r3-scores-2')
    expect(keys.indexOf('r2-points')).toBeLessThan(keys.indexOf('r2-scores'))
    expect(keys.indexOf('r2-scores-3')).toBeLessThan(keys.indexOf('c7'))
    expect(steps.find((s) => s.key === 'r2-scores-2')?.label).toBe('Tabela wyników')
  })

  it('adds a final results step for every extra page', () => {
    const keys = buildSequence(input({ finalPages: 3 })).map((s) => s.key)
    expect(keys.slice(-3)).toEqual(['final', 'final-2', 'final-3'])
  })

  it('puts tie-breakers between the last scoreboard and the final results', () => {
    const keys = buildSequence(input({ tieBreakers: 2 })).map((s) => s.key)
    expect(keys.slice(-8)).toEqual([
      'r3-scores',
      'tb1',
      'tb1-guesses',
      'tb1-answer',
      'tb2',
      'tb2-guesses',
      'tb2-answer',
      'final',
    ])
  })

  it('puts tie-breakers after every page of the last scoreboard', () => {
    const keys = buildSequence(input({ scorePages: [1, 1, 2], tieBreakers: 1 })).map((s) => s.key)
    expect(keys.slice(-6)).toEqual([
      'r3-scores',
      'r3-scores-2',
      'tb1',
      'tb1-guesses',
      'tb1-answer',
      'final',
    ])
  })

  it('labels the tie-breaker steps without a number', () => {
    const steps = buildSequence(input({ tieBreakers: 1 }))
    const label = (key: string) => steps.find((s) => s.key === key)?.label
    expect(label('tb1')).toBe('★ Dogrywka')
    expect(label('tb1-guesses')).toBe('Odpowiedzi drużyn · dogrywka')
    expect(label('tb1-answer')).toBe('Odpowiedź · dogrywka')
  })

  it('shows admin-only steps the slide before them to the players', () => {
    const steps = buildSequence(input({ tieBreakers: 1 }))
    const audience = (key: string) => steps.find((s) => s.key === key)?.audience
    expect(audience('r1-points')).toBe('r1-answers')
    expect(audience('r3-points')).toBe('r3-answers')
    expect(audience('tb1-guesses')).toBe('tb1')
    expect(audience('tb1')).toBe('tb1')
    expect(audience('lobby')).toBe('lobby')
    expect(audience('c1q1')).toBe('c1q1')
    expect(audience('final')).toBe('final')
  })

  it('adds the tie-breaker steps once for one tie-breaker question', () => {
    const keys = buildSequence(input({ tieBreakers: 1 })).map((s) => s.key)
    expect(keys.filter((key) => key.startsWith('tb'))).toEqual(['tb1', 'tb1-guesses', 'tb1-answer'])
  })

  it('keeps the keys and their order when tie-breakers are added later', () => {
    const without = buildSequence(input()).map((s) => s.key)
    const withTies = buildSequence(input({ tieBreakers: 3 })).map((s) => s.key)
    expect(withTies.filter((key) => without.includes(key))).toEqual(without)
    const beforeFinal = without.indexOf('final')
    expect(withTies.slice(0, beforeFinal)).toEqual(without.slice(0, beforeFinal))
  })
})
