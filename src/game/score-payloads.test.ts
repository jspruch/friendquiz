import { describe, expect, it } from 'vitest'
import type { Question } from '@/editor/types'
import { finalPayload, scoreboardPayload, tieBreakAnswerPayload } from './score-payloads'
import { settleTieBreak, type Guesses, type Points } from './scoring'
import type { Team } from './slide-types'

function makeTeams(count: number): Team[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `t${index + 1}`,
    name: `Team ${index + 1}`,
    color: index % 6,
  }))
}

function pointsOf(entries: Record<string, Record<number, number>>): Points {
  return new Map(
    Object.entries(entries).map(([team, values]) => [
      team,
      new Map(Object.entries(values).map(([k, v]) => [Number(k), v])),
    ]),
  )
}

function tieBreaker(number: number, answer: number): Question {
  return {
    id: `q${number}`,
    category_id: null,
    position: number,
    text: `Dogrywka ${number}`,
    answer: '',
    answer_number: answer,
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
  }
}

function scoreboard(payload: ReturnType<typeof scoreboardPayload>) {
  if (payload.kind !== 'scoreboard') throw new Error('not a scoreboard')
  return payload
}

function finalSlide(payload: ReturnType<typeof finalPayload>) {
  if (payload.kind !== 'final') throw new Error('not a final')
  return payload
}

describe('scoreboardPayload', () => {
  it('has no changes in round 1', () => {
    const teams = makeTeams(2)
    const payload = scoreboard(scoreboardPayload('Quiz', 1, teams, pointsOf({ t1: { 1: 1 }, t2: { 1: 4 } }), 1))
    expect(payload.rows.map((row) => [row.team.id, row.place, row.change, row.total])).toEqual([
      ['t2', 1, null, 4],
      ['t1', 2, null, 1],
    ])
    expect(payload.rows[0].points).toEqual([4, 0, 0])
  })

  it('shows places gained and lost since the previous round', () => {
    const teams = makeTeams(2)
    const points = pointsOf({ t1: { 1: 1 }, t2: { 1: 4, 4: 0 } })
    points.get('t1')?.set(4, 5)
    const payload = scoreboard(scoreboardPayload('Quiz', 2, teams, points, 1))
    expect(payload.rows.map((row) => [row.team.id, row.change])).toEqual([
      ['t1', 1],
      ['t2', -1],
    ])
    expect(payload.rows[0].points).toHaveLength(6)
  })

  it('splits 30 teams into pages that together hold every team once', () => {
    const teams = makeTeams(30)
    const pages = [1, 2, 3].map((page) => scoreboard(scoreboardPayload('Quiz', 1, teams, new Map(), page)))
    expect(pages.map((payload) => payload.pages)).toEqual([3, 3, 3])
    expect(pages.map((payload) => payload.rows.length)).toEqual([12, 12, 6])
    expect(pages.every((payload) => payload.total === 30)).toBe(true)
    expect(pages.flatMap((payload) => payload.rows.map((row) => row.team.id))).toHaveLength(30)
  })

  it('has one page for one team', () => {
    const payload = scoreboard(scoreboardPayload('Quiz', 1, makeTeams(1), new Map(), 1))
    expect(payload.pages).toBe(1)
    expect(payload.rows[0].place).toBe(1)
  })
})

function guessesOf(entries: Record<string, number>): Guesses {
  return new Map(Object.entries(entries).map(([team, guess]) => [team, new Map([['q1', guess]])]))
}

describe('tieBreakAnswerPayload', () => {
  it('carries the answer and every team with its guess, place and prize', () => {
    const teams = makeTeams(5)
    const points = pointsOf({
      t1: { 1: 5 },
      t2: { 1: 5 },
      t3: { 1: 4 },
      t4: { 1: 3 },
      t5: { 1: 2 },
    })
    const guesses = guessesOf({ t1: 80, t2: 104, t3: 100, t4: 50, t5: 97 })
    const result = settleTieBreak(teams, points, tieBreaker(1, 100), guesses)
    const payload = tieBreakAnswerPayload('Quiz', result, guesses)
    if (payload?.kind !== 'tiebreak-answer') throw new Error('not an answer')
    expect(payload.answer).toBe(100)
    expect(payload.text).toBe('Dogrywka 1')
    expect(
      payload.guesses.map((guess) => [guess.team.id, guess.difference, guess.place, guess.consolation]),
    ).toEqual([
      ['t3', 0, null, false],
      ['t5', 3, null, true],
      ['t2', 4, 1, false],
      ['t1', 20, 2, false],
      ['t4', 50, null, false],
    ])
  })

  it('has nothing to show while the tie-breaker has no answer', () => {
    const result = settleTieBreak(makeTeams(2), new Map(), { ...tieBreaker(1, 100), answer_number: null }, new Map())
    expect(tieBreakAnswerPayload('Quiz', result, new Map())).toBeNull()
  })
})

describe('finalPayload', () => {
  it('lists the teams in the order the tie-breaker produced with their rounds', () => {
    const teams = makeTeams(2)
    const points = pointsOf({ t1: { 1: 5, 4: 1, 7: 2 }, t2: { 1: 5, 4: 1, 7: 2 } })
    const guesses = guessesOf({ t1: 10, t2: 99 })
    const result = settleTieBreak(teams, points, tieBreaker(1, 100), guesses)
    const payload = finalSlide(finalPayload('Quiz', result, 1))
    expect(payload.rows.map((row) => [row.team.id, row.place, row.rounds, row.total])).toEqual([
      ['t2', 1, [5, 1, 2], 8],
      ['t1', 2, [5, 1, 2], 8],
    ])
  })

  it('marks the final results when a tie on the podium is left', () => {
    const result = settleTieBreak(
      makeTeams(2),
      pointsOf({ t1: { 1: 5 }, t2: { 1: 5 } }),
      tieBreaker(1, 100),
      new Map(),
    )
    expect(finalSlide(finalPayload('Quiz', result, 1)).tie).toBe(true)
  })

  it('does not mark the final results when no tie is left on the podium', () => {
    const result = settleTieBreak(
      makeTeams(3),
      pointsOf({ t1: { 1: 5 }, t2: { 1: 3 }, t3: { 1: 1 } }),
      tieBreaker(1, 100),
      new Map(),
    )
    expect(finalSlide(finalPayload('Quiz', result, 1)).tie).toBe(false)
  })

  it('names the consolation prize winners on the first page only', () => {
    const result = settleTieBreak(
      makeTeams(30),
      pointsOf(Object.fromEntries(Array.from({ length: 30 }, (_, index) => [`t${index + 1}`, { 1: 30 - index }]))),
      tieBreaker(1, 100),
      guessesOf({ t20: 99, t25: 101, t5: 50 }),
    )
    expect(finalSlide(finalPayload('Quiz', result, 1)).consolation?.map((team) => team.id)).toEqual([
      't20',
      't25',
    ])
    expect(finalSlide(finalPayload('Quiz', result, 2)).consolation).toEqual([])
  })

  it('splits 30 teams into pages that together hold every team once', () => {
    const result = settleTieBreak(makeTeams(30), new Map(), null, new Map())
    const first = finalSlide(finalPayload('Quiz', result, 1))
    const pages = Array.from({ length: first.pages }, (_, index) =>
      finalSlide(finalPayload('Quiz', result, index + 1)),
    )
    expect(first.total).toBe(30)
    expect(pages.flatMap((payload) => payload.rows.map((row) => row.team.id))).toHaveLength(30)
    expect(new Set(pages.flatMap((payload) => payload.rows.map((row) => row.team.id))).size).toBe(30)
  })
})
