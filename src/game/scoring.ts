import type { Question } from '@/editor/types'
import { CATEGORIES_PER_ROUND, MAX_TIE_BREAKERS } from './rounds'
import type { Guess, Team } from './slide-types'

export type Points = Map<string, Map<number, number>>
export type Guesses = Map<string, Map<string, number>>
export type Standing = {
  team: Team
  points: number[]
  rounds: number[]
  total: number
  place: number
}
export type TieBreakGroup = { number: number; question: Question; teams: Team[]; place: number }
export type TieBreakPlan = {
  steps: number
  groups: TieBreakGroup[]
  final: Standing[]
  unresolved: boolean
}

const PODIUM = 3
const RELATIVE_TOLERANCE = 1e-12

function round6(value: number): number {
  return Math.round(value * 1e6) / 1e6
}

function withPlaces(rows: Standing[]): Standing[] {
  const placed: Standing[] = []
  rows.forEach((row, index) => {
    const tied = index > 0 && rows[index - 1].total === row.total
    placed.push({ ...row, place: tied ? placed[index - 1].place : index + 1 })
  })
  return placed
}

export function standings(teams: Team[], points: Points, round: 1 | 2 | 3): Standing[] {
  const rows: Standing[] = teams.map((team) => {
    const teamPoints = points.get(team.id)
    const entered = Array.from(
      { length: round * CATEGORIES_PER_ROUND },
      (_, index) => teamPoints?.get(index + 1) ?? 0,
    )
    const rounds = Array.from({ length: round }, (_, index) =>
      entered
        .slice(index * CATEGORIES_PER_ROUND, (index + 1) * CATEGORIES_PER_ROUND)
        .reduce((sum, value) => sum + value, 0),
    )
    return {
      team,
      points: entered,
      rounds,
      total: rounds.reduce((sum, value) => sum + value, 0),
      place: 0,
    }
  })
  const order = new Map(teams.map((team, index) => [team.id, index]))
  rows.sort(
    (a, b) => b.total - a.total || (order.get(a.team.id) ?? 0) - (order.get(b.team.id) ?? 0),
  )
  return withPlaces(rows)
}

export function changes(previous: Standing[], current: Standing[]): Map<string, number | null> {
  const before = new Map(previous.map((row) => [row.team.id, row.place]))
  return new Map(
    current.map((row) => {
      const was = before.get(row.team.id)
      return [row.team.id, was === undefined ? null : was - row.place]
    }),
  )
}

function distance(question: Question, guess: number | undefined): number {
  if (guess === undefined || question.answer_number === null) return Infinity
  return Math.abs(guess - question.answer_number)
}

function sameDistance(a: number, b: number): boolean {
  if (a === b) return true
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false
  return Math.abs(a - b) <= RELATIVE_TOLERANCE * Math.max(a, b)
}

function byDistance(a: number, b: number): number {
  return sameDistance(a, b) ? 0 : a - b
}

function podiumTie(rows: Standing[]): boolean {
  return rows.some(
    (row, index) =>
      row.place <= PODIUM && rows.some((other, at) => at !== index && other.place === row.place),
  )
}

export function planTieBreaks(
  teams: Team[],
  points: Points,
  tieBreakers: Question[],
  guesses: Guesses,
): TieBreakPlan {
  let ranked = standings(teams, points, 3)
  const groups: TieBreakGroup[] = []
  const available = Math.min(MAX_TIE_BREAKERS, tieBreakers.length)

  while (true) {
    const start = ranked.findIndex(
      (row, index) =>
        row.place <= PODIUM && ranked.some((other, at) => at !== index && other.place === row.place),
    )
    if (start < 0) break
    const place = ranked[start].place
    let end = start
    while (end < ranked.length && ranked[end].place === place) end += 1

    if (groups.length >= available) break

    const question = tieBreakers[groups.length]
    const run = ranked.slice(start, end)
    groups.push({
      number: groups.length + 1,
      question,
      teams: run.map((row) => row.team),
      place,
    })

    const distances = new Map(
      run.map((row) => [row.team.id, distance(question, guesses.get(row.team.id)?.get(question.id))]),
    )
    const sorted = [...run].sort((a, b) =>
      byDistance(distances.get(a.team.id) ?? Infinity, distances.get(b.team.id) ?? Infinity),
    )
    const settled = sorted.map((row) => {
      const first = sorted.findIndex((other) =>
        sameDistance(distances.get(other.team.id) ?? Infinity, distances.get(row.team.id) ?? Infinity),
      )
      return { ...row, place: place + first }
    })
    ranked = [...ranked.slice(0, start), ...settled, ...ranked.slice(end)]

    const answered = run.some((row) => guesses.get(row.team.id)?.has(question.id))
    if (!answered) break
  }

  return { steps: groups.length, groups, final: ranked, unresolved: podiumTie(ranked) }
}

export function guessRows(group: TieBreakGroup, guesses: Guesses): Guess[] {
  const answered: Guess[] = []
  const silent: Guess[] = []
  for (const team of group.teams) {
    const guess = guesses.get(team.id)?.get(group.question.id)
    if (guess === undefined) {
      silent.push({ team, guess: null, difference: null, closest: false })
    } else {
      const difference = distance(group.question, guess)
      answered.push({
        team,
        guess,
        difference: Number.isFinite(difference) ? difference : null,
        closest: false,
      })
    }
  }
  answered.sort((a, b) => byDistance(a.difference ?? Infinity, b.difference ?? Infinity))
  const best = answered.length > 0 ? answered[0].difference : null
  return [
    ...answered.map((row) => ({
      ...row,
      difference: row.difference === null ? null : round6(row.difference),
      closest:
        best !== null &&
        row.difference !== null &&
        sameDistance(row.difference, best),
    })),
    ...silent,
  ]
}
