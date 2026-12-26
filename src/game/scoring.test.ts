import { describe, expect, it } from 'vitest'
import type { Question } from '@/editor/types'
import { changes, guessRows, settleTieBreak, standings, type Guesses, type Points } from './scoring'
import type { Team } from './slide-types'

function makeTeams(count: number): Team[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `t${index + 1}`,
    name: `Team ${index + 1}`,
    color: index % 6,
  }))
}

function pointsOf(totals: Record<string, number | Record<number, number>>): Points {
  const points: Points = new Map()
  for (const [team, value] of Object.entries(totals)) {
    points.set(
      team,
      new Map(typeof value === 'number' ? [[1, value]] : Object.entries(value).map(([k, v]) => [Number(k), v])),
    )
  }
  return points
}

function question(answer: number | null = 100): Question {
  return {
    id: 'q1',
    category_id: null,
    position: 1,
    text: 'Dogrywka',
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

function guessesOf(entries: Record<string, number>): Guesses {
  return new Map(Object.entries(entries).map(([team, guess]) => [team, new Map([['q1', guess]])]))
}

function placesOf(result: { final: { team: Team; place: number }[] }) {
  return result.final.map((row) => `${row.team.id}:${row.place}`)
}

function idsOf(teams: Team[]) {
  return teams.map((team) => team.id)
}

describe('standings', () => {
  it('sorts by total and then by the order of the teams', () => {
    const teams = makeTeams(3)
    const rows = standings(teams, pointsOf({ t1: 3, t2: 5, t3: 3 }), 1)
    expect(rows.map((row) => row.team.id)).toEqual(['t2', 't1', 't3'])
    expect(rows.map((row) => row.place)).toEqual([1, 2, 2])
  })

  it('shares places and skips the next one after a tie', () => {
    const rows = standings(makeTeams(4), pointsOf({ t1: 5, t2: 5, t3: 2, t4: 1 }), 1)
    expect(rows.map((row) => row.place)).toEqual([1, 1, 3, 4])
  })

  it('counts missing points as zero and keeps a team without any points', () => {
    const rows = standings(makeTeams(2), pointsOf({ t1: 4 }), 1)
    expect(rows[1].team.id).toBe('t2')
    expect(rows[1].total).toBe(0)
    expect(rows[1].points).toEqual([0, 0, 0])
    expect(rows[1].place).toBe(2)
  })

  it('counts only the categories up to the round', () => {
    const points = pointsOf({ t1: { 1: 2, 4: 3, 7: 5 } })
    const [round1] = standings(makeTeams(1), points, 1)
    const [round2] = standings(makeTeams(1), points, 2)
    const [round3] = standings(makeTeams(1), points, 3)
    expect(round1.total).toBe(2)
    expect(round2.total).toBe(5)
    expect(round3.total).toBe(10)
    expect(round3.points).toEqual([2, 0, 0, 3, 0, 0, 5, 0, 0])
    expect(round3.rounds).toEqual([2, 3, 5])
    expect(round2.rounds).toEqual([2, 3])
  })

  it('handles one team, two teams and thirty teams', () => {
    expect(standings(makeTeams(1), new Map(), 3)[0].place).toBe(1)
    expect(standings(makeTeams(2), pointsOf({ t1: 1, t2: 2 }), 1).map((row) => row.place)).toEqual([1, 2])
    const thirty = standings(makeTeams(30), new Map(), 3)
    expect(thirty).toHaveLength(30)
    expect(thirty.every((row) => row.place === 1)).toBe(true)
    expect(thirty[0].team.id).toBe('t1')
  })

  it('uses the current name of a renamed team', () => {
    const teams = makeTeams(2)
    const renamed = [{ ...teams[0], name: 'Nowa nazwa' }, teams[1]]
    expect(standings(renamed, pointsOf({ t1: 3 }), 1)[0].team.name).toBe('Nowa nazwa')
  })
})

describe('changes', () => {
  it('is null for every team in round 1', () => {
    const current = standings(makeTeams(2), pointsOf({ t1: 1, t2: 2 }), 1)
    expect([...changes([], current).values()]).toEqual([null, null])
  })

  it('reports places gained as positive and lost as negative', () => {
    const teams = makeTeams(3)
    const previous = standings(teams, pointsOf({ t1: 5, t2: 3, t3: 1 }), 1)
    const current = standings(teams, pointsOf({ t1: { 1: 5 }, t2: { 1: 3, 4: 5 }, t3: { 1: 1, 4: 5 } }), 2)
    const result = changes(previous, current)
    expect(result.get('t1')).toBe(-2)
    expect(result.get('t2')).toBe(1)
    expect(result.get('t3')).toBe(1)
  })

  it('compares shared places before and after a tie', () => {
    const teams = makeTeams(4)
    const previous = standings(teams, pointsOf({ t1: 5, t2: 5, t3: 2, t4: 1 }), 1)
    const current = standings(teams, pointsOf({ t1: { 1: 5 }, t2: { 1: 5 }, t3: { 1: 2, 4: 3 }, t4: { 1: 1, 4: 2 } }), 2)
    expect(current.map((row) => row.place)).toEqual([1, 1, 1, 4])
    const result = changes(previous, current)
    expect(result.get('t1')).toBe(0)
    expect(result.get('t2')).toBe(0)
    expect(result.get('t3')).toBe(2)
    expect(result.get('t4')).toBe(0)
  })
})

describe('settleTieBreak', () => {
  it('changes no place without a tie on the podium', () => {
    const result = settleTieBreak(
      makeTeams(4),
      pointsOf({ t1: 4, t2: 3, t3: 2, t4: 1 }),
      question(),
      guessesOf({ t1: 1, t2: 2, t3: 3, t4: 4 }),
    )
    expect(placesOf(result)).toEqual(['t1:1', 't2:2', 't3:3', 't4:4'])
    expect(result.tied.size).toBe(0)
    expect(result.unresolved).toBe(false)
  })

  it('gives the higher place to the closer guess, above or below the answer', () => {
    const result = settleTieBreak(
      makeTeams(3),
      pointsOf({ t1: 5, t2: 5, t3: 1 }),
      question(),
      guessesOf({ t1: 80, t2: 105, t3: 100 }),
    )
    expect(placesOf(result)).toEqual(['t2:1', 't1:2', 't3:3'])
    expect([...result.tied]).toEqual(['t2', 't1'])
    expect(result.unresolved).toBe(false)
  })

  it('settles every tie on the podium with the one question', () => {
    const result = settleTieBreak(
      makeTeams(4),
      pointsOf({ t1: 8, t2: 8, t3: 4, t4: 4 }),
      question(),
      guessesOf({ t1: 50, t2: 99, t3: 10, t4: 100 }),
    )
    expect(placesOf(result)).toEqual(['t2:1', 't1:2', 't4:3', 't3:4'])
    expect(result.unresolved).toBe(false)
  })

  it('settles three teams tied for place 1 into places 1, 2 and 3', () => {
    const result = settleTieBreak(
      makeTeams(4),
      pointsOf({ t1: 9, t2: 9, t3: 9, t4: 1 }),
      question(),
      guessesOf({ t1: 100, t2: 90, t3: 120 }),
    )
    expect(placesOf(result)).toEqual(['t1:1', 't2:2', 't3:3', 't4:4'])
  })

  it('keeps the shared place and reports it while nobody has a guess', () => {
    const result = settleTieBreak(makeTeams(3), pointsOf({ t1: 5, t2: 5, t3: 1 }), question(), new Map())
    expect(placesOf(result)).toEqual(['t1:1', 't2:1', 't3:3'])
    expect(result.unresolved).toBe(true)
  })

  it('shares the place for equally close guesses above and below', () => {
    const result = settleTieBreak(
      makeTeams(2),
      pointsOf({ t1: 5, t2: 5 }),
      question(),
      guessesOf({ t1: 90, t2: 110 }),
    )
    expect(placesOf(result)).toEqual(['t1:1', 't2:1'])
    expect(result.unresolved).toBe(true)
  })

  it('treats guesses 0.1 above and below an answer of 9 460 730 472 580 as equally close', () => {
    const light = 9460730472580
    const result = settleTieBreak(
      makeTeams(2),
      pointsOf({ t1: 5, t2: 5 }),
      question(light),
      guessesOf({ t1: light + 0.1, t2: light - 0.1 }),
    )
    expect(placesOf(result)).toEqual(['t1:1', 't2:1'])
  })

  it('compares decimal answers exactly', () => {
    const result = settleTieBreak(
      makeTeams(2),
      pointsOf({ t1: 5, t2: 5 }),
      question(0.3),
      guessesOf({ t1: 0.1 + 0.2 + 0.1, t2: 0.2 }),
    )
    expect(placesOf(result)).toEqual(['t1:1', 't2:1'])
  })

  it('still separates guesses that are a little further apart', () => {
    const result = settleTieBreak(
      makeTeams(2),
      pointsOf({ t1: 5, t2: 5 }),
      question(0.3),
      guessesOf({ t1: 0.301, t2: 0.302 }),
    )
    expect(placesOf(result)).toEqual(['t1:1', 't2:2'])
  })

  it('puts teams without a guess behind every team with one and keeps them tied', () => {
    const result = settleTieBreak(
      makeTeams(3),
      pointsOf({ t1: 5, t2: 5, t3: 5 }),
      question(),
      guessesOf({ t2: 5000 }),
    )
    expect(placesOf(result)).toEqual(['t2:1', 't1:2', 't3:2'])
    expect(result.unresolved).toBe(true)
  })

  it('spreads a tie for place 3 below the podium and leaves the rest shared', () => {
    const result = settleTieBreak(
      makeTeams(6),
      pointsOf({ t1: 9, t2: 8, t3: 4, t4: 4, t5: 4, t6: 4 }),
      question(),
      guessesOf({ t3: 90, t4: 99, t5: 110, t6: 90 }),
    )
    expect(placesOf(result)).toEqual(['t1:1', 't2:2', 't4:3', 't3:4', 't5:4', 't6:4'])
    expect(result.unresolved).toBe(false)
  })

  it('leaves ties below the podium shared', () => {
    const result = settleTieBreak(
      makeTeams(5),
      pointsOf({ t1: 9, t2: 8, t3: 7, t4: 2, t5: 2 }),
      question(),
      guessesOf({ t4: 100, t5: 1 }),
    )
    expect(placesOf(result)).toEqual(['t1:1', 't2:2', 't3:3', 't4:4', 't5:4'])
    expect(result.tied.size).toBe(0)
  })

  it('gives the consolation prize to the closest team outside the podium', () => {
    const result = settleTieBreak(
      makeTeams(6),
      pointsOf({ t1: 9, t2: 8, t3: 7, t4: 6, t5: 5, t6: 4 }),
      question(),
      guessesOf({ t1: 100, t2: 100, t3: 100, t4: 50, t5: 98, t6: 130 }),
    )
    expect(idsOf(result.consolation)).toEqual(['t5'])
  })

  it('shares the consolation prize between equally close teams', () => {
    const result = settleTieBreak(
      makeTeams(6),
      pointsOf({ t1: 9, t2: 8, t3: 7, t4: 6, t5: 5, t6: 4 }),
      question(),
      guessesOf({ t4: 90, t5: 110, t6: 130 }),
    )
    expect(idsOf(result.consolation)).toEqual(['t4', 't5'])
  })

  it('can give the consolation prize to a team the tie-breaker moved off the podium', () => {
    const result = settleTieBreak(
      makeTeams(5),
      pointsOf({ t1: 9, t2: 8, t3: 4, t4: 4, t5: 1 }),
      question(),
      guessesOf({ t3: 101, t4: 95, t5: 50 }),
    )
    expect(placesOf(result)).toEqual(['t1:1', 't2:2', 't3:3', 't4:4', 't5:5'])
    expect(idsOf(result.consolation)).toEqual(['t4'])
  })

  it('gives a team tied below the podium the consolation prize when it is closest', () => {
    const result = settleTieBreak(
      makeTeams(5),
      pointsOf({ t1: 9, t2: 8, t3: 7, t4: 2, t5: 2 }),
      question(),
      guessesOf({ t4: 100, t5: 1 }),
    )
    expect(idsOf(result.consolation)).toEqual(['t4'])
  })

  it('gives no consolation prize when nobody outside the podium has a guess', () => {
    const result = settleTieBreak(
      makeTeams(5),
      pointsOf({ t1: 9, t2: 8, t3: 7, t4: 6, t5: 5 }),
      question(),
      guessesOf({ t1: 100 }),
    )
    expect(result.consolation).toEqual([])
  })

  it('gives no consolation prize with three teams or fewer', () => {
    const result = settleTieBreak(
      makeTeams(3),
      pointsOf({ t1: 9, t2: 8, t3: 7 }),
      question(),
      guessesOf({ t1: 1, t2: 2, t3: 100 }),
    )
    expect(result.consolation).toEqual([])
  })

  it('settles nothing and gives no prize without an answer', () => {
    const result = settleTieBreak(
      makeTeams(5),
      pointsOf({ t1: 5, t2: 5, t3: 1, t4: 0, t5: 0 }),
      question(null),
      guessesOf({ t1: 1, t2: 2, t4: 3 }),
    )
    expect(placesOf(result)).toEqual(['t1:1', 't2:1', 't3:3', 't4:4', 't5:4'])
    expect(result.consolation).toEqual([])
    expect(result.unresolved).toBe(true)
  })

  it('works without a tie-breaker question', () => {
    const result = settleTieBreak(makeTeams(2), pointsOf({ t1: 5, t2: 5 }), null, new Map())
    expect(placesOf(result)).toEqual(['t1:1', 't2:1'])
    expect(result.unresolved).toBe(true)
    expect(result.consolation).toEqual([])
  })

  it('treats all equal teams as one tie for place 1', () => {
    const result = settleTieBreak(makeTeams(4), new Map(), question(), new Map())
    expect(result.tied.size).toBe(4)
    expect(result.final.every((row) => row.place === 1)).toBe(true)
  })

  it('follows corrected points', () => {
    const teams = makeTeams(2)
    const guesses = guessesOf({ t1: 1, t2: 100 })
    expect(placesOf(settleTieBreak(teams, pointsOf({ t1: 5, t2: 5 }), question(), guesses))).toEqual([
      't2:1',
      't1:2',
    ])
    expect(placesOf(settleTieBreak(teams, pointsOf({ t1: 5, t2: 4 }), question(), guesses))).toEqual([
      't1:1',
      't2:2',
    ])
  })

  it('does not add points', () => {
    const result = settleTieBreak(
      makeTeams(2),
      pointsOf({ t1: 5, t2: 5 }),
      question(),
      guessesOf({ t1: 100, t2: 1 }),
    )
    expect(result.final.map((row) => row.total)).toEqual([5, 5])
  })
})

describe('guessRows', () => {
  const teams = makeTeams(5)
  const points = pointsOf({ t1: 9, t2: 9, t3: 7, t4: 6, t5: 5 })

  it('lists every team by distance with teams without a guess last', () => {
    const guesses = guessesOf({ t1: 80, t2: 105, t3: 300, t5: 90 })
    const rows = guessRows(settleTieBreak(teams, points, question(), guesses), guesses)
    expect(rows.map((row) => [row.team.id, row.guess, row.difference])).toEqual([
      ['t2', 105, 5],
      ['t5', 90, 10],
      ['t1', 80, 20],
      ['t3', 300, 200],
      ['t4', null, null],
    ])
  })

  it('shows the place won only for teams that were tied on the podium', () => {
    const guesses = guessesOf({ t1: 80, t2: 105, t3: 300, t5: 90 })
    const rows = guessRows(settleTieBreak(teams, points, question(), guesses), guesses)
    expect(Object.fromEntries(rows.map((row) => [row.team.id, row.place]))).toEqual({
      t1: 2,
      t2: 1,
      t3: null,
      t4: null,
      t5: null,
    })
  })

  it('marks the consolation prize', () => {
    const guesses = guessesOf({ t1: 80, t2: 105, t3: 300, t4: 150, t5: 90 })
    const rows = guessRows(settleTieBreak(teams, points, question(), guesses), guesses)
    expect(rows.filter((row) => row.consolation).map((row) => row.team.id)).toEqual(['t5'])
  })

  it('shows differences rounded to six decimals', () => {
    const guesses = guessesOf({ t1: 0.4 })
    const rows = guessRows(settleTieBreak(makeTeams(1), new Map(), question(0.3), guesses), guesses)
    expect(rows[0].difference).toBe(0.1)
  })

  it('marks nothing when nobody guessed', () => {
    const rows = guessRows(settleTieBreak(teams, points, question(), new Map()), new Map())
    expect(rows.every((row) => row.guess === null && !row.consolation)).toBe(true)
  })
})
