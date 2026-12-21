import { expect, test, vi } from 'vitest'
import type { Category } from '@/editor/editor-data'
import type { Question } from '@/editor/types'
import {
  buildSteps,
  clipOfPayload,
  indexOfKey,
  payloadForKey,
  resetClip,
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
    media_type: 'none',
    image_path: null,
    image_name: null,
    youtube_url: null,
    yt_start: null,
    yt_end: null,
    yt_sound: true,
    yt_autoplay: false,
    yt_hide_title: true,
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
  for (let position = 1; position <= 3; position += 1) {
    questions.push(
      question({ id: `tb${position}`, position, text: `Dogrywka ${position}`, answer_number: position * 10 }),
    )
  }
  return {
    quizName: 'Quiz',
    categories,
    questions,
    teams: [
      { id: 't1', name: 'Lisy', position: 1 },
      { id: 't2', name: 'Wilki', position: 2 },
    ],
    showTeams: true,
    ...overrides,
  }
}

const sign = vi.fn(async (path: string) => `https://signed/${path}`)

test('builds the whole sequence for a quiz with three tie-breakers', () => {
  const steps = buildSteps(dataOf())
  expect(steps[0].key).toBe('lobby')
  expect(steps.at(-1)?.key).toBe('final')
  expect(steps.map((step) => step.key)).toContain('tb3-answer')
  expect(steps.length).toBe(1 + 3 * (3 * 6 + 1 + 1 + 1) + 9 + 1)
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
  expect(indexOfKey(steps, 'final-3')).toBe(indexOfKey(steps, 'final'))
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

test('shows every team with zero points on the scoreboard', async () => {
  const payload = await payloadForKey('r2-scores', dataOf(), sign)
  expect(payload).toEqual({
    kind: 'scoreboard',
    quizName: 'Quiz',
    round: 2,
    page: 1,
    pages: 1,
    total: 2,
    rows: [
      { team: { id: 't1', name: 'Lisy', color: 0 }, place: 1, change: null, points: [0, 0, 0, 0, 0, 0], total: 0 },
      { team: { id: 't2', name: 'Wilki', color: 1 }, place: 1, change: null, points: [0, 0, 0, 0, 0, 0], total: 0 },
    ],
  })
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

test('builds the tie-breaker question with the teams and without the number', async () => {
  const payload = await payloadForKey('tb2', dataOf(), sign)
  expect(payload).toMatchObject({ kind: 'tiebreak-question', text: 'Dogrywka 2' })
  expect(JSON.stringify(payload)).not.toContain('20')
})

test('builds the tie-breaker answer slide with no guesses yet', async () => {
  expect(await payloadForKey('tb2-answer', dataOf(), sign)).toEqual({
    kind: 'tiebreak-answer',
    quizName: 'Quiz',
    text: 'Dogrywka 2',
    answer: 20,
    guesses: [],
  })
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
