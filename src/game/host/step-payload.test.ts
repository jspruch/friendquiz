import { expect, test, vi } from 'vitest'
import type { Category } from '@/editor/editor-data'
import type { Question } from '@/editor/types'
import type { Guesses, Points } from '@/game/scoring'
import {
  buildSteps,
  clipOfPayload,
  indexOfKey,
  payloadForKey,
  resetClip,
  wholeFinalPayload,
  type GameData,
} from './step-payload'

function question(overrides: Partial<Question>): Question {
  return {
    id: 'q',
    category_id: null,
    position: 1,
    text: 'Treść',
    answer: 'Odpowiedź',
    answer_number: null,
    question_type: 'open',
    option_a: '',
    option_b: '',
    option_c: '',
    correct_option: null,
    media_type: 'none',
    image_path: null,
    image_name: null,
    youtube_url: null,
    yt_start: null,
    yt_end: null,
    yt_sound: true,
    yt_autoplay: false,
    yt_hide_title: true,
    yt_audio_only: false,
    is_complete: true,
    ...overrides,
  }
}

const categories: Category[] = Array.from({ length: 9 }, (_, index) => ({
  id: `c${index + 1}`,
  position: index + 1,
  name: `Kategoria ${index + 1}`,
}))

function dataOf(overrides: Partial<GameData> = {}): GameData {
  const questions: Question[] = []
  for (const category of categories) {
    for (let position = 1; position <= 5; position += 1) {
      questions.push(
        question({
          id: `${category.id}-${position}`,
          category_id: category.id,
          position,
          text: `Pytanie ${category.position}.${position}`,
          answer: `Odpowiedź ${category.position}.${position}`,
        }),
      )
    }
  }
  questions.push(question({ id: 'tb1', position: 1, text: 'Dogrywka', answer_number: 10 }))
  return {
    quizName: 'Quiz',
    categories,
    questions,
    teams: [
      { id: 't1', name: 'Lisy', position: 1 },
      { id: 't2', name: 'Wilki', position: 2 },
    ],
    showTeams: true,
    points: new Map(),
    guesses: new Map(),
    ...overrides,
  }
}

const sign = vi.fn(async (path: string) => `https://signed/${path}`)

function pointsOf(entries: Record<string, Record<number, number>>): Points {
  return new Map(
    Object.entries(entries).map(([team, values]) => [
      team,
      new Map(Object.entries(values).map(([category, value]) => [Number(category), value])),
    ]),
  )
}

function guessesOf(entries: Record<string, Record<string, number>>): Guesses {
  return new Map(Object.entries(entries).map(([team, values]) => [team, new Map(Object.entries(values))]))
}

const tiedAtTheTop = pointsOf({ t1: { 1: 5, 7: 3 }, t2: { 1: 5, 7: 3 } })

test('plays the bonus question in every game, right after the last question of category 9', () => {
  const steps = buildSteps(dataOf())
  expect(steps[0].key).toBe('lobby')
  const slides = steps.filter((step) => step.group !== 'reveal')
  expect(slides.map((step) => step.key).slice(-6)).toEqual([
    'c9q5',
    'tb1',
    'r3-answers',
    'r3-points',
    'tb1-answer',
    'final',
  ])
  expect(slides.length).toBe(1 + 2 * (3 * 6 + 3) + (3 * 6 + 4) + 1)
  expect(steps.length).toBe(slides.length + 3 * 15 + 1)
})

const fourTeams = [
  { id: 't1', name: 'Lisy', position: 1 },
  { id: 't2', name: 'Wilki', position: 2 },
  { id: 't3', name: 'Sowy', position: 3 },
  { id: 't4', name: 'Żubry', position: 4 },
]

const fourPlaces = pointsOf({ t1: { 7: 5 }, t2: { 7: 4 }, t3: { 7: 3 }, t4: { 7: 1 } })

test('reveals the podium of the final results one place at a time, the other places last', async () => {
  const data = dataOf({ teams: fourTeams, points: fourPlaces })
  const keys = buildSteps(data).map((step) => step.key)
  expect(keys.slice(keys.indexOf('final'))).toEqual([
    'final',
    'final-place-3',
    'final-place-2',
    'final-place-1',
    'final-rest',
  ])
  const reveal = async (key: string) => {
    const payload = await payloadForKey(key, data, sign)
    if (payload?.kind !== 'final') throw new Error('wrong kind')
    return payload.reveal
  }
  expect(await reveal('final')).toEqual({ places: [], rest: false })
  expect(await reveal('final-place-3')).toEqual({ places: [3], rest: false })
  expect(await reveal('final-place-2')).toEqual({ places: [2, 3], rest: false })
  expect(await reveal('final-place-1')).toEqual({ places: [1, 2, 3], rest: false })
  expect(await reveal('final-rest')).toEqual({ places: [1, 2, 3], rest: true })
})

test('skips the reveal of a podium place nobody holds', () => {
  const tied = pointsOf({ t1: { 7: 5 }, t2: { 7: 5 }, t3: { 7: 3 }, t4: { 7: 1 } })
  const keys = buildSteps(dataOf({ teams: fourTeams, points: tied })).map((step) => step.key)
  expect(keys.filter((key) => key.startsWith('final'))).toEqual([
    'final',
    'final-place-3',
    'final-place-1',
    'final-rest',
  ])
})

test('writes the whole final results when the game ends on the podium reveal', () => {
  const data = dataOf({ teams: fourTeams, points: fourPlaces })
  const whole = wholeFinalPayload('final-place-3', data)
  expect(whole?.kind).toBe('final')
  expect(whole && 'reveal' in whole).toBe(false)
  expect(wholeFinalPayload('c1q1', data)).toBeNull()
})

test('shows the answers of a round one more at a time, column by column', async () => {
  const data = dataOf()
  const answersOf = async (key: string) => {
    const payload = await payloadForKey(key, data, sign)
    if (payload?.kind !== 'answers') throw new Error('wrong kind')
    return payload.categories.flatMap((category) => category.items.map((item) => item.answer))
  }
  expect((await answersOf('r2-answers')).every((answer) => answer === null)).toBe(true)
  const six = await answersOf('r2-answers-6')
  expect(six.filter((answer) => answer !== null)).toHaveLength(6)
  expect(six.slice(0, 6).every((answer) => answer !== null)).toBe(true)
  expect((await answersOf('r2-answers-15')).every((answer) => answer !== null)).toBe(true)
})

test('keeps one set of tie-breaker steps whatever the guesses are', () => {
  for (const guesses of [new Map(), guessesOf({ t1: { tb1: 5 }, t2: { tb1: 15 } })]) {
    const keys = buildSteps(dataOf({ points: tiedAtTheTop, guesses })).map((step) => step.key)
    expect(keys.filter((key) => key.startsWith('tb'))).toEqual(['tb1', 'tb1-answer'])
  }
})

test('takes a game stored on a step of the old order to the points of round 3', () => {
  const steps = buildSteps(dataOf())
  const points = steps.findIndex((step) => step.key === 'r3-points')
  expect(indexOfKey(steps, 'tb1-guesses')).toBe(points)
  expect(indexOfKey(steps, 'r3-scores')).toBe(points)
  expect(indexOfKey(steps, 'r3-scores-2')).toBe(points)
})

test('has no tie-breaker steps when the quiz has no tie-breaker question', () => {
  const data = dataOf()
  const keys = buildSteps({
    ...data,
    questions: data.questions.filter((item) => item.category_id !== null),
  }).map((step) => step.key)
  expect(keys.some((key) => key.startsWith('tb'))).toBe(false)
})

test('adds one scoreboard page per twelve teams and keeps one final page while everyone ties', () => {
  const teams = Array.from({ length: 13 }, (_, index) => ({
    id: `t${index}`,
    name: `Drużyna ${index}`,
    position: index + 1,
  }))
  const keys = buildSteps(dataOf({ teams })).map((step) => step.key)
  expect(keys).toContain('r1-scores-2')
  expect(keys).not.toContain('r1-scores-3')
  expect(keys).not.toContain('final-2')
})

test('finds a step by its key', () => {
  const steps = buildSteps(dataOf())
  expect(indexOfKey(steps, 'lobby')).toBe(0)
  expect(indexOfKey(steps, 'c2q3')).toBe(steps.findIndex((step) => step.key === 'c2q3'))
})

test('falls back to the closest earlier step for a key that is no longer there', () => {
  const steps = buildSteps(dataOf())
  const last = indexOfKey(steps, 'r1-scores')
  expect(indexOfKey(steps, 'r1-scores-2')).toBe(last)
  expect(indexOfKey(steps, 'final-3')).toBe(indexOfKey(steps, 'final-place-1'))
  expect(indexOfKey(steps, 'final-place-3')).toBe(indexOfKey(steps, 'final'))
})

test('falls back to the start for a key it does not know', () => {
  expect(indexOfKey(buildSteps(dataOf()), 'nonsense')).toBe(0)
})

test('shows the teams on the lobby slide when they are switched on', async () => {
  const payload = await payloadForKey('lobby', dataOf(), sign)
  expect(payload).toEqual({
    kind: 'lobby',
    quizName: 'Quiz',
    teams: [
      { id: 't1', name: 'Lisy', color: 0 },
      { id: 't2', name: 'Wilki', color: 1 },
    ],
  })
})

test('hides the teams on the lobby slide when they are switched off', async () => {
  const payload = await payloadForKey('lobby', dataOf({ showTeams: false }), sign)
  expect(payload).toMatchObject({ kind: 'lobby', teams: null })
})

test('builds the category slide', async () => {
  expect(await payloadForKey('c4', dataOf(), sign)).toEqual({
    kind: 'category',
    quizName: 'Quiz',
    position: 4,
    name: 'Kategoria 4',
  })
})

test('builds a question slide without the answer', async () => {
  const payload = await payloadForKey('c2q3', dataOf(), sign)
  expect(payload).toMatchObject({ kind: 'question', categoryPosition: 2, number: 3, text: 'Pytanie 2.3' })
  expect(JSON.stringify(payload)).not.toContain('Odpowiedź 2.3')
})

test('signs the image of a question for six hours', async () => {
  const data = dataOf()
  const target = data.questions.find((item) => item.id === 'c1-1')!
  Object.assign(target, { media_type: 'image', image_path: 'u/q.png' })
  const payload = await payloadForKey('c1q1', data, sign)
  expect(sign).toHaveBeenCalledWith('u/q.png')
  expect(payload).toMatchObject({ media: { type: 'image', url: 'https://signed/u/q.png' } })
})

test('builds the answers recap only for the three categories of the round', async () => {
  const payload = await payloadForKey('r2-answers', dataOf(), sign)
  expect(payload).toMatchObject({ kind: 'answers', round: 2 })
  expect(payload?.kind === 'answers' && payload.categories.map((c) => c.position)).toEqual([4, 5, 6])
})

test('shows every team with zero points on the scoreboard before anything is entered', async () => {
  const payload = await payloadForKey('r2-scores', dataOf(), sign)
  expect(payload).toEqual({
    kind: 'scoreboard',
    quizName: 'Quiz',
    round: 2,
    page: 1,
    pages: 1,
    total: 2,
    rows: [
      { team: { id: 't1', name: 'Lisy', color: 0 }, place: 1, change: 0, points: [0, 0, 0, 0, 0, 0], total: 0 },
      { team: { id: 't2', name: 'Wilki', color: 1 }, place: 1, change: 0, points: [0, 0, 0, 0, 0, 0], total: 0 },
    ],
  })
})

test('shows the entered points, places and changes on the scoreboard', async () => {
  const points = pointsOf({ t1: { 1: 5, 4: 0 }, t2: { 1: 2, 4: 5 } })
  const payload = await payloadForKey('r2-scores', dataOf({ points }), sign)
  expect(payload?.kind === 'scoreboard' && payload.rows.map((row) => [row.team.id, row.place, row.change, row.total])).toEqual([
    ['t2', 1, 1, 7],
    ['t1', 2, -1, 5],
  ])
})

test('does not use tie-breakers on a scoreboard between rounds', async () => {
  const points = pointsOf({ t1: { 1: 5 }, t2: { 1: 5 } })
  const payload = await payloadForKey('r1-scores', dataOf({ points }), sign)
  expect(payload?.kind === 'scoreboard' && payload.rows.map((row) => row.place)).toEqual([1, 1])
})

test('follows points corrected for an earlier round on the later scoreboard and the final results', async () => {
  const before = pointsOf({ t1: { 1: 5, 4: 1, 7: 1 }, t2: { 1: 2, 4: 1, 7: 1 } })
  const after = pointsOf({ t1: { 1: 5, 4: 1, 7: 1 }, t2: { 1: 5, 4: 1, 7: 1 } })
  const scoreboard = async (points: Points) => {
    const payload = await payloadForKey('r3-scores', dataOf({ points }), sign)
    return payload?.kind === 'scoreboard' ? payload.rows.map((row) => row.place) : []
  }
  expect(await scoreboard(before)).toEqual([1, 2])
  expect(await scoreboard(after)).toEqual([1, 1])
  const final = await payloadForKey('final', dataOf({ points: after }), sign)
  expect(final?.kind === 'final' && final.rows.map((row) => row.total)).toEqual([7, 7])
})

test('builds the second scoreboard page with the teams that did not fit on the first', async () => {
  const teams = Array.from({ length: 13 }, (_, index) => ({
    id: `t${index}`,
    name: `D${index}`,
    position: index + 1,
  }))
  const payload = await payloadForKey('r1-scores-2', dataOf({ teams }), sign)
  expect(payload).toMatchObject({ kind: 'scoreboard', page: 2, pages: 2, total: 13 })
  expect(payload?.kind === 'scoreboard' && payload.rows.length).toBe(1)
})

test('builds the tie-breaker question without teams and without the answer', async () => {
  const payload = await payloadForKey('tb1', dataOf({ points: tiedAtTheTop }), sign)
  expect(payload).toEqual({ kind: 'tiebreak-question', quizName: 'Quiz', text: 'Dogrywka', media: null })
  expect(JSON.stringify(payload)).not.toContain('"answer')
})

test('has nothing to show for a tie-breaker key from the time of three tie-breakers', async () => {
  expect(await payloadForKey('tb2', dataOf(), sign)).toBeNull()
  expect(await payloadForKey('tb2-answer', dataOf(), sign)).toBeNull()
})

test('has no tie-breaker answer slide while the tie-breaker has no answer', async () => {
  const data = dataOf()
  const questions = data.questions.map((item) =>
    item.category_id === null ? { ...item, answer_number: null } : item,
  )
  expect(await payloadForKey('tb1-answer', { ...data, questions }, sign)).toBeNull()
})

test('builds the tie-breaker answer slide with every team, the places won and silent teams last', async () => {
  const teams = [1, 2, 3].map((index) => ({ id: `t${index}`, name: `D${index}`, position: index }))
  const points = pointsOf({ t1: { 7: 5 }, t2: { 7: 5 }, t3: { 7: 5 } })
  const guesses = guessesOf({ t3: { tb1: 12 }, t1: { tb1: 30 } })
  const payload = await payloadForKey('tb1-answer', dataOf({ teams, points, guesses }), sign)
  expect(payload).toMatchObject({ kind: 'tiebreak-answer', text: 'Dogrywka', answer: 10 })
  expect(
    payload?.kind === 'tiebreak-answer' &&
      payload.guesses.map((row) => [row.team.id, row.guess, row.difference, row.place, row.consolation]),
  ).toEqual([
    ['t3', 12, 2, 1, false],
    ['t1', 30, 20, 2, false],
    ['t2', null, null, 3, false],
  ])
})

test('names the consolation prize winner on the answer slide and the final results', async () => {
  const teams = [1, 2, 3, 4, 5].map((index) => ({ id: `t${index}`, name: `D${index}`, position: index }))
  const points = pointsOf({ t1: { 7: 9 }, t2: { 7: 8 }, t3: { 7: 7 }, t4: { 7: 6 }, t5: { 7: 5 } })
  const guesses = guessesOf({ t1: { tb1: 10 }, t4: { tb1: 30 }, t5: { tb1: 12 } })
  const data = dataOf({ teams, points, guesses })
  const answer = await payloadForKey('tb1-answer', data, sign)
  expect(
    answer?.kind === 'tiebreak-answer' &&
      answer.guesses.filter((row) => row.consolation).map((row) => row.team.id),
  ).toEqual(['t5'])
  const final = await payloadForKey('final', data, sign)
  expect(final?.kind === 'final' && final.consolation?.map((team) => team.name)).toEqual(['D5'])
})

test('builds the final results in the order the tie-breakers produced', async () => {
  const points = pointsOf({ t1: { 7: 5 }, t2: { 7: 5 } })
  const guesses = guessesOf({ t1: { tb1: 90 }, t2: { tb1: 11 } })
  const payload = await payloadForKey('final', dataOf({ points, guesses }), sign)
  expect(payload?.kind === 'final' && payload.rows.map((row) => [row.team.id, row.place])).toEqual([
    ['t2', 1],
    ['t1', 2],
  ])
})

test('builds the final results with zero points', async () => {
  expect(await payloadForKey('final', dataOf(), sign)).toMatchObject({
    kind: 'final',
    page: 1,
    pages: 1,
    total: 2,
    rows: [
      { place: 1, rounds: [0, 0, 0], total: 0 },
      { place: 1, rounds: [0, 0, 0], total: 0 },
    ],
  })
})

test('has no payload of its own for a key the admin only sees', async () => {
  expect(await payloadForKey('r1-points', dataOf(), sign)).toBeNull()
  expect(await payloadForKey('tb1-guesses', dataOf(), sign)).toBeNull()
})

test('finds the clip of a payload and starts it from the clip setting', async () => {
  const data = dataOf()
  const target = data.questions.find((item) => item.id === 'c1-1')!
  Object.assign(target, {
    media_type: 'youtube',
    youtube_url: 'https://youtu.be/dQw4w9WgXcQ',
    yt_start: 42,
    yt_end: 65,
    yt_autoplay: true,
  })
  const payload = await payloadForKey('c1q1', data, sign)
  expect(clipOfPayload(payload!)?.videoId).toBe('dQw4w9WgXcQ')
  expect(resetClip(payload!)).toEqual({ playing: true, restarts: 0, volume: 80 })
})

test('resets the clip to paused when the slide has no autoplay clip', async () => {
  const payload = await payloadForKey('c1q1', dataOf(), sign)
  expect(clipOfPayload(payload!)).toBeNull()
  expect(resetClip(payload!)).toEqual({ playing: false, restarts: 0, volume: 80 })
})
