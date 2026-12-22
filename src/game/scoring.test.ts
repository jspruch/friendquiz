import { describe, expect, it } from 'vitest'
import type { Question } from '@/editor/types'
import { changes, guessRows, planTieBreaks, standings, type Guesses, type Points } from './scoring'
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

function question(number: number, answer: number | null = 100): Question {
  return {
    id: `q${number}`,
    category_id: null,
    position: number,
    text: `Dogrywka ${number}`,
    answer: '',
    answer_number: answer,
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
  }
}

function guessesOf(entries: Record<string, Record<string, number>>): Guesses {
  return new Map(Object.entries(entries).map(([team, guesses]) => [team, new Map(Object.entries(guesses))]))
}

const questions = [question(1), question(2), question(3)]

function placesOf(plan: { final: { team: Team; place: number }[] }) {
  return plan.final.map((row) => `${row.team.id}:${row.place}`)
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

describe('planTieBreaks', () => {
  it('needs no tie-breakers without a tie for the podium', () => {
    const plan = planTieBreaks(makeTeams(4), pointsOf({ t1: 4, t2: 3, t3: 2, t4: 1 }), questions, new Map())
    expect(plan.steps).toBe(0)
    expect(plan.groups).toEqual([])
    expect(plan.unresolved).toBe(false)
    expect(placesOf(plan)).toEqual(['t1:1', 't2:2', 't3:3', 't4:4'])
  })

  it('leaves ties below the podium shared', () => {
    const plan = planTieBreaks(makeTeams(5), pointsOf({ t1: 9, t2: 8, t3: 7, t4: 2, t5: 2 }), questions, new Map())
    expect(plan.steps).toBe(0)
    expect(placesOf(plan)).toEqual(['t1:1', 't2:2', 't3:3', 't4:4', 't5:4'])
  })

  it('asks for the first tie-breaker and stops while guesses are missing', () => {
    const plan = planTieBreaks(makeTeams(3), pointsOf({ t1: 5, t2: 5, t3: 1 }), questions, new Map())
    expect(plan.steps).toBe(1)
    expect(plan.groups).toHaveLength(1)
    expect(plan.groups[0].number).toBe(1)
    expect(plan.groups[0].place).toBe(1)
    expect(plan.groups[0].question.id).toBe('q1')
    expect(plan.groups[0].teams.map((team) => team.id)).toEqual(['t1', 't2'])
    expect(placesOf(plan)).toEqual(['t1:1', 't2:1', 't3:3'])
  })

  it('keeps the shared place and reports it when nobody in a group answered', () => {
    const plan = planTieBreaks(makeTeams(3), pointsOf({ t1: 5, t2: 5, t3: 1 }), questions, new Map())
    expect(plan.steps).toBe(1)
    expect(plan.unresolved).toBe(true)
    expect(placesOf(plan)).toEqual(['t1:1', 't2:1', 't3:3'])
  })

  it('does not report a tie when the tie-breakers settled it', () => {
    const plan = planTieBreaks(
      makeTeams(3),
      pointsOf({ t1: 5, t2: 5, t3: 1 }),
      questions,
      guessesOf({ t1: { q1: 80 }, t2: { q1: 105 } }),
    )
    expect(plan.unresolved).toBe(false)
  })

  it('reports a tie that stays on the podium while another group was settled', () => {
    const plan = planTieBreaks(
      makeTeams(4),
      pointsOf({ t1: 9, t2: 9, t3: 7, t4: 7 }),
      questions,
      guessesOf({ t1: { q1: 100 } }),
    )
    expect(plan.unresolved).toBe(true)
    expect(placesOf(plan)).toEqual(['t1:1', 't2:2', 't3:3', 't4:3'])
  })

  it('treats guesses 0.1 above and below an answer of 9 460 730 472 580 as equally close', () => {
    const light = 9460730472580
    const plan = planTieBreaks(
      makeTeams(2),
      pointsOf({ t1: 5, t2: 5 }),
      [question(1, light), question(2), question(3)],
      guessesOf({ t1: { q1: light + 0.1 }, t2: { q1: light - 0.1 } }),
    )
    expect(plan.steps).toBe(2)
    expect(placesOf(plan)).toEqual(['t1:1', 't2:1'])
  })

  it('treats small decimals above and below the answer as equally close', () => {
    const plan = planTieBreaks(
      makeTeams(2),
      pointsOf({ t1: 5, t2: 5 }),
      [question(1, 0.3), question(2), question(3)],
      guessesOf({ t1: { q1: 0.4 }, t2: { q1: 0.2 } }),
    )
    expect(plan.steps).toBe(2)
  })

  it('still separates guesses that are a little further apart', () => {
    const plan = planTieBreaks(
      makeTeams(2),
      pointsOf({ t1: 5, t2: 5 }),
      [question(1, 0.3), question(2), question(3)],
      guessesOf({ t1: { q1: 0.301 }, t2: { q1: 0.302 } }),
    )
    expect(plan.steps).toBe(1)
    expect(placesOf(plan)).toEqual(['t1:1', 't2:2'])
  })

  it('ranks the closest guess first whether above or below', () => {
    const plan = planTieBreaks(
      makeTeams(3),
      pointsOf({ t1: 5, t2: 5, t3: 1 }),
      questions,
      guessesOf({ t1: { q1: 80 }, t2: { q1: 105 } }),
    )
    expect(plan.steps).toBe(1)
    expect(placesOf(plan)).toEqual(['t2:1', 't1:2', 't3:3'])
  })

  it('sends equally close guesses above and below to the next tie-breaker', () => {
    const plan = planTieBreaks(
      makeTeams(2),
      pointsOf({ t1: 5, t2: 5 }),
      questions,
      guessesOf({ t1: { q1: 90, q2: 99 }, t2: { q1: 110, q2: 102 } }),
    )
    expect(plan.steps).toBe(2)
    expect(plan.groups[1].number).toBe(2)
    expect(plan.groups[1].teams.map((team) => team.id)).toEqual(['t1', 't2'])
    expect(placesOf(plan)).toEqual(['t1:1', 't2:2'])
  })

  it('compares decimal answers exactly', () => {
    const decimal = [question(1, 0.3), question(2), question(3)]
    const plan = planTieBreaks(
      makeTeams(2),
      pointsOf({ t1: 5, t2: 5 }),
      decimal,
      guessesOf({ t1: { q1: 0.1 + 0.2 + 0.1 }, t2: { q1: 0.2 } }),
    )
    expect(plan.steps).toBe(2)
    expect(plan.groups[1].number).toBe(2)
  })

  it('ranks a decimal guess closer than a whole one', () => {
    const decimal = [question(1, 3.14), question(2), question(3)]
    const plan = planTieBreaks(
      makeTeams(2),
      pointsOf({ t1: 5, t2: 5 }),
      decimal,
      guessesOf({ t1: { q1: 3 }, t2: { q1: 3.2 } }),
    )
    expect(placesOf(plan)).toEqual(['t2:1', 't1:2'])
  })

  it('counts a group as settled once one team has a guess and goes on to the next group', () => {
    const plan = planTieBreaks(
      makeTeams(4),
      pointsOf({ t1: 9, t2: 9, t3: 7, t4: 7 }),
      questions,
      guessesOf({ t1: { q1: 100 } }),
    )
    expect(plan.groups.map((group) => [group.number, group.place])).toEqual([
      [1, 1],
      [2, 3],
    ])
    expect(placesOf(plan)).toEqual(['t1:1', 't2:2', 't3:3', 't4:3'])
  })

  it('keeps two teams without a guess tied behind a team with one', () => {
    const plan = planTieBreaks(
      makeTeams(3),
      pointsOf({ t1: 5, t2: 5, t3: 5 }),
      questions,
      guessesOf({ t2: { q1: 50 } }),
    )
    expect(plan.groups.map((group) => group.number)).toEqual([1, 2])
    expect(plan.groups[1].teams.map((team) => team.id)).toEqual(['t1', 't3'])
    expect(placesOf(plan)).toEqual(['t2:1', 't1:2', 't3:2'])
  })

  it('puts a team without a guess behind every team with one', () => {
    const plan = planTieBreaks(
      makeTeams(3),
      pointsOf({ t1: 5, t2: 5, t3: 5 }),
      questions,
      guessesOf({ t1: { q1: 5000 }, t3: { q1: 1 } }),
    )
    expect(plan.steps).toBe(1)
    expect(plan.groups[0].teams.map((team) => team.id)).toEqual(['t1', 't2', 't3'])
    expect(placesOf(plan)).toEqual(['t3:1', 't1:2', 't2:3'])
  })

  it('settles three teams tied for place 2 in two tie-breakers', () => {
    const plan = planTieBreaks(
      makeTeams(4),
      pointsOf({ t1: 9, t2: 5, t3: 5, t4: 5 }),
      questions,
      guessesOf({
        t2: { q1: 100 },
        t3: { q1: 110, q2: 99 },
        t4: { q1: 90, q2: 90 },
      }),
    )
    expect(plan.steps).toBe(2)
    expect(plan.groups.map((group) => [group.number, group.place, group.teams.map((team) => team.id)])).toEqual([
      [1, 2, ['t2', 't3', 't4']],
      [2, 3, ['t3', 't4']],
    ])
    expect(plan.unresolved).toBe(false)
    expect(placesOf(plan)).toEqual(['t1:1', 't2:2', 't3:3', 't4:4'])
  })

  it('settles ties at place 1 and place 3 one after the other', () => {
    const plan = planTieBreaks(
      makeTeams(4),
      pointsOf({ t1: 8, t2: 8, t3: 4, t4: 4 }),
      questions,
      guessesOf({ t1: { q1: 50 }, t2: { q1: 99 }, t3: { q2: 10 }, t4: { q2: 100 } }),
    )
    expect(plan.groups.map((group) => [group.number, group.place])).toEqual([
      [1, 1],
      [2, 3],
    ])
    expect(placesOf(plan)).toEqual(['t2:1', 't1:2', 't4:3', 't3:4'])
  })

  it('settles three teams tied for place 1 into places 1, 2 and 3', () => {
    const plan = planTieBreaks(
      makeTeams(4),
      pointsOf({ t1: 9, t2: 9, t3: 9, t4: 1 }),
      questions,
      guessesOf({
        t1: { q1: 100 },
        t2: { q1: 90, q2: 99 },
        t3: { q1: 110, q2: 90 },
      }),
    )
    expect(plan.groups.map((group) => [group.number, group.place])).toEqual([
      [1, 1],
      [2, 2],
    ])
    expect(placesOf(plan)).toEqual(['t1:1', 't2:2', 't3:3', 't4:4'])
  })

  it('breaks a tie of four for place 3 once and leaves the rest shared', () => {
    const plan = planTieBreaks(
      makeTeams(6),
      pointsOf({ t1: 9, t2: 8, t3: 4, t4: 4, t5: 4, t6: 4 }),
      questions,
      guessesOf({ t3: { q1: 90 }, t4: { q1: 99 }, t5: { q1: 110 }, t6: { q1: 90 } }),
    )
    expect(plan.steps).toBe(1)
    expect(plan.groups[0].place).toBe(3)
    expect(plan.groups[0].teams).toHaveLength(4)
    expect(plan.unresolved).toBe(false)
    expect(placesOf(plan)).toEqual(['t1:1', 't2:2', 't4:3', 't3:4', 't5:4', 't6:4'])
  })

  it('keeps a tie that a tie-breaker only half settles and runs the next one for it', () => {
    const plan = planTieBreaks(
      makeTeams(3),
      pointsOf({ t1: 5, t2: 5, t3: 5 }),
      questions,
      guessesOf({ t1: { q1: 100 }, t2: { q1: 90 }, t3: { q1: 110 } }),
    )
    expect(plan.groups.map((group) => [group.number, group.place, group.teams.map((team) => team.id)])).toEqual([
      [1, 1, ['t1', 't2', 't3']],
      [2, 2, ['t2', 't3']],
    ])
    expect(plan.steps).toBe(2)
    expect(plan.unresolved).toBe(true)
    expect(placesOf(plan)).toEqual(['t1:1', 't2:2', 't3:2'])
  })

  it('shares the place and reports unresolved after the third tie-breaker', () => {
    const all = guessesOf({
      t1: { q1: 90, q2: 90, q3: 90 },
      t2: { q1: 110, q2: 110, q3: 110 },
    })
    const plan = planTieBreaks(makeTeams(2), pointsOf({ t1: 5, t2: 5 }), questions, all)
    expect(plan.steps).toBe(3)
    expect(plan.unresolved).toBe(true)
    expect(placesOf(plan)).toEqual(['t1:1', 't2:1'])
  })

  it('needs more than three tie-breakers when three groups are tied and stops at three', () => {
    const plan = planTieBreaks(
      makeTeams(6),
      pointsOf({ t1: 9, t2: 9, t3: 7, t4: 7, t5: 5, t6: 5 }),
      questions,
      guessesOf({
        t1: { q1: 90, q2: 90, q3: 90 },
        t2: { q1: 110, q2: 110, q3: 110 },
        t3: { q1: 99, q2: 99, q3: 99 },
        t4: { q1: 101, q2: 101, q3: 101 },
        t5: { q1: 99, q2: 99, q3: 99 },
        t6: { q1: 101, q2: 101, q3: 101 },
      }),
    )
    expect(plan.steps).toBe(3)
    expect(plan.unresolved).toBe(true)
    expect(plan.groups.map((group) => group.place)).toEqual([1, 1, 1])
    expect(plan.final.find((row) => row.team.id === 't3')?.place).toBe(3)
  })

  it('uses a tie-breaker for the next group when the first is settled', () => {
    const plan = planTieBreaks(
      makeTeams(4),
      pointsOf({ t1: 9, t2: 9, t3: 7, t4: 7 }),
      questions,
      guessesOf({ t1: { q1: 100 }, t2: { q1: 1 } }),
    )
    expect(plan.groups.map((group) => [group.number, group.place])).toEqual([
      [1, 1],
      [2, 3],
    ])
  })

  it('treats all equal teams as one group for place 1', () => {
    const plan = planTieBreaks(makeTeams(4), new Map(), questions, new Map())
    expect(plan.steps).toBe(1)
    expect(plan.groups[0].teams).toHaveLength(4)
    expect(plan.groups[0].place).toBe(1)
  })

  it('works with no tie-breaker questions', () => {
    const plan = planTieBreaks(makeTeams(2), pointsOf({ t1: 5, t2: 5 }), [], new Map())
    expect(plan.steps).toBe(0)
    expect(plan.unresolved).toBe(true)
    expect(placesOf(plan)).toEqual(['t1:1', 't2:1'])
  })

  it('follows corrected points on the next plan', () => {
    const teams = makeTeams(2)
    const tied = planTieBreaks(teams, pointsOf({ t1: 5, t2: 5 }), questions, new Map())
    const fixed = planTieBreaks(teams, pointsOf({ t1: 5, t2: 4 }), questions, new Map())
    expect(tied.steps).toBe(1)
    expect(fixed.steps).toBe(0)
    expect(placesOf(fixed)).toEqual(['t1:1', 't2:2'])
  })

  it('does not add points', () => {
    const plan = planTieBreaks(
      makeTeams(2),
      pointsOf({ t1: 5, t2: 5 }),
      questions,
      guessesOf({ t1: { q1: 100 }, t2: { q1: 1 } }),
    )
    expect(plan.final.map((row) => row.total)).toEqual([5, 5])
  })
})

describe('guessRows', () => {
  const group = { number: 1, question: question(1, 100), teams: makeTeams(3), place: 1 }

  it('lists guesses by distance and marks the closest', () => {
    const rows = guessRows(group, guessesOf({ t1: { q1: 80 }, t2: { q1: 105 }, t3: { q1: 300 } }))
    expect(rows.map((row) => [row.team.id, row.difference, row.closest])).toEqual([
      ['t2', 5, true],
      ['t1', 20, false],
      ['t3', 200, false],
    ])
  })

  it('marks both teams closest at the same distance above and below', () => {
    const rows = guessRows(group, guessesOf({ t1: { q1: 90 }, t2: { q1: 110 }, t3: { q1: 500 } }))
    expect(rows.filter((row) => row.closest).map((row) => row.team.id)).toEqual(['t1', 't2'])
  })

  it('lists teams without a guess last with no guess and no difference', () => {
    const rows = guessRows(group, guessesOf({ t2: { q1: 90 } }))
    expect(rows.map((row) => [row.team.id, row.guess, row.difference, row.closest])).toEqual([
      ['t2', 90, 10, true],
      ['t1', null, null, false],
      ['t3', null, null, false],
    ])
  })

  it('marks both closest for guesses 0.1 above and below a very large answer', () => {
    const light = 9460730472580
    const big = { number: 1, question: question(1, light), teams: makeTeams(2), place: 1 }
    const rows = guessRows(big, guessesOf({ t1: { q1: light + 0.1 }, t2: { q1: light - 0.1 } }))
    expect(rows.map((row) => row.closest)).toEqual([true, true])
  })

  it('shows differences rounded to six decimals', () => {
    const rows = guessRows(
      { number: 1, question: question(1, 0.3), teams: makeTeams(1), place: 1 },
      guessesOf({ t1: { q1: 0.4 } }),
    )
    expect(rows[0].difference).toBe(0.1)
  })

  it('marks nobody closest when nobody guessed', () => {
    const rows = guessRows(group, new Map())
    expect(rows.map((row) => row.closest)).toEqual([false, false, false])
  })
})
