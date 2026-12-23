import { describe, expect, it } from 'vitest'
import { buildSequence, slidePosition, type Step } from './sequence'

const slideKeys = (steps: Step[]) => steps.filter((s) => s.group !== 'reveal').map((s) => s.key)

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
    podiumPlaces: [1, 2, 3],
    finalRest: true,
    ...overrides,
  }
}

describe('buildSequence', () => {
  it('lists the steps of round one in order', () => {
    const steps = buildSequence(input())
    expect(steps.slice(0, 3).map((s) => s.key)).toEqual(['lobby', 'c1', 'c1q1'])
    expect(steps.slice(6, 8).map((s) => s.key)).toEqual(['c1q5', 'c2'])
    const keys = slideKeys(steps)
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
    const keys = slideKeys(buildSequence(input()))
    expect(keys.slice(-4)).toEqual(['r3-answers', 'r3-points', 'r3-scores', 'final'])
  })

  it('has 65 slides and 62 player slides without a tie, plus the reveal steps', () => {
    const steps = buildSequence(input())
    expect(slideKeys(steps)).toHaveLength(65)
    expect(steps).toHaveLength(65 + 3 * 15 + 4)
    expect(steps.filter((s) => s.group !== 'reveal' && s.audience === s.key)).toHaveLength(62)
  })

  it('follows each answers slide with one reveal step per answer, then the points', () => {
    const steps = buildSequence(input())
    const keys = steps.map((s) => s.key)
    const answers = keys.indexOf('r2-answers')
    expect(keys.slice(answers, answers + 17)).toEqual([
      'r2-answers',
      ...Array.from({ length: 15 }, (_, index) => `r2-answers-${index + 1}`),
      'r2-points',
    ])
    const reveal = steps[answers + 3]
    expect(reveal).toEqual({
      key: 'r2-answers-3',
      audience: 'r2-answers-3',
      label: 'Odpowiedzi · kategorie 4–6 · 3 / 15',
      group: 'reveal',
    })
    expect(steps[answers].group).toBe('main')
  })

  it('counts the slide of the presenter header without the reveal steps', () => {
    const steps = buildSequence(input())
    const keys = steps.map((s) => s.key)
    const total = slideKeys(steps).length
    expect(slidePosition(steps, 0)).toEqual({ number: 1, count: total })
    const answers = keys.indexOf('r1-answers')
    const number = slideKeys(steps).indexOf('r1-answers') + 1
    expect(slidePosition(steps, answers)).toEqual({ number, count: total })
    expect(slidePosition(steps, keys.indexOf('r1-answers-15'))).toEqual({ number, count: total })
    expect(slidePosition(steps, keys.indexOf('r1-points'))).toEqual({ number: number + 1, count: total })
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
    const keys = slideKeys(buildSequence(input({ finalPages: 3 })))
    expect(keys.slice(-3)).toEqual(['final', 'final-2', 'final-3'])
  })

  it('reveals the podium from the third place to the first, then the other places, before the next page', () => {
    const steps = buildSequence(input({ finalPages: 2 }))
    const keys = steps.map((s) => s.key)
    expect(keys.slice(keys.indexOf('final'))).toEqual([
      'final',
      'final-place-3',
      'final-place-2',
      'final-place-1',
      'final-rest',
      'final-2',
    ])
    const label = (key: string) => steps.find((s) => s.key === key)?.label
    expect(label('final')).toBe('Wyniki końcowe')
    expect(label('final-place-3')).toBe('Wyniki końcowe · 3. miejsce')
    expect(label('final-place-1')).toBe('Wyniki końcowe · 1. miejsce')
    expect(label('final-rest')).toBe('Wyniki końcowe · pozostałe miejsca')
    expect(steps.filter((s) => s.key.startsWith('final-place') || s.key === 'final-rest').map((s) => s.group)).toEqual(
      ['reveal', 'reveal', 'reveal', 'reveal'],
    )
    expect(steps.find((s) => s.key === 'final-2')?.group).toBe('main')
  })

  it('reveals only the podium places that exist and the other places only when there are any', () => {
    const keys = buildSequence(input({ podiumPlaces: [1, 3], finalRest: false })).map((s) => s.key)
    expect(keys.slice(keys.indexOf('final'))).toEqual(['final', 'final-place-3', 'final-place-1'])
  })

  it('ends the last round with the bonus question, the answers, the points, the bonus answer and the results', () => {
    const keys = slideKeys(buildSequence(input({ tieBreakers: 1 })))
    expect(keys.slice(-7)).toEqual([
      'c9q4',
      'c9q5',
      'tb1',
      'r3-answers',
      'r3-points',
      'tb1-answer',
      'final',
    ])
  })

  it('has no scoreboard after the last round when there is a bonus question', () => {
    const keys = buildSequence(input({ scorePages: [1, 1, 2], tieBreakers: 1 })).map((s) => s.key)
    expect(keys.filter((key) => key.startsWith('r3-scores'))).toEqual([])
    expect(keys).toContain('r2-scores')
  })

  it('keeps the scoreboard after the last round for a quiz without a bonus question', () => {
    const keys = slideKeys(buildSequence(input({ scorePages: [1, 1, 2] })))
    expect(keys.slice(-4)).toEqual(['r3-points', 'r3-scores', 'r3-scores-2', 'final'])
  })

  it('labels the bonus steps and the points step that also takes the guesses', () => {
    const steps = buildSequence(input({ tieBreakers: 1 }))
    const label = (key: string) => steps.find((s) => s.key === key)?.label
    expect(label('tb1')).toBe('★ Dogrywka')
    expect(label('r3-points')).toBe('Punkty · runda 3 i dogrywka')
    expect(label('tb1-answer')).toBe('Odpowiedź · dogrywka')
    expect(label('r2-points')).toBe('Punkty · runda 2')
  })

  it('shows admin-only steps the slide before them to the players', () => {
    const steps = buildSequence(input({ tieBreakers: 1 }))
    const audience = (key: string) => steps.find((s) => s.key === key)?.audience
    expect(audience('r1-points')).toBe('r1-answers-15')
    expect(audience('r3-points')).toBe('r3-answers-15')
    expect(audience('tb1')).toBe('tb1')
    expect(audience('lobby')).toBe('lobby')
    expect(audience('c1q1')).toBe('c1q1')
    expect(audience('final')).toBe('final')
  })

  it('has no separate guess step any more', () => {
    const keys = buildSequence(input({ tieBreakers: 1 })).map((s) => s.key)
    expect(keys.filter((key) => key.startsWith('tb'))).toEqual(['tb1', 'tb1-answer'])
  })
})
