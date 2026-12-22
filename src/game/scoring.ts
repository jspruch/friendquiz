import type { Question } from '@/editor/types'
import { CATEGORIES_PER_ROUND } from './rounds'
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
export type TieBreakResult = {
  question: Question | null
  final: Standing[]
  unresolved: boolean
  tied: Set<string>
  consolation: Team[]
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

function guessOf(question: Question | null, guesses: Guesses, teamId: string): number | undefined {
  return question ? guesses.get(teamId)?.get(question.id) : undefined
}

export function settleTieBreak(
  teams: Team[],
  points: Points,
  question: Question | null,
  guesses: Guesses,
): TieBreakResult {
  const ranked = standings(teams, points, 3)
  const distanceOf = (row: Standing) =>
    question ? distance(question, guessOf(question, guesses, row.team.id)) : Infinity
  const final: Standing[] = []
  const tied = new Set<string>()

  let start = 0
  while (start < ranked.length) {
    const place = ranked[start].place
    let end = start + 1
    while (end < ranked.length && ranked[end].place === place) end += 1
    const run = ranked.slice(start, end)
    if (run.length > 1 && place <= PODIUM) {
      const sorted = [...run].sort((a, b) => byDistance(distanceOf(a), distanceOf(b)))
      for (const row of sorted) {
        tied.add(row.team.id)
        const first = sorted.findIndex((other) => sameDistance(distanceOf(other), distanceOf(row)))
        final.push({ ...row, place: place + first })
      }
    } else {
      final.push(...run)
    }
    start = end
  }

  const outside = final.filter((row) => row.place > PODIUM && Number.isFinite(distanceOf(row)))
  const best = Math.min(...outside.map(distanceOf))
  const consolation = Number.isFinite(best)
    ? outside.filter((row) => sameDistance(distanceOf(row), best)).map((row) => row.team)
    : []

  return { question, final, unresolved: podiumTie(final), tied, consolation }
}

export function guessRows(result: TieBreakResult, guesses: Guesses): Guess[] {
  const winners = new Set(result.consolation.map((team) => team.id))
  const answered: { row: Guess; distance: number }[] = []
  const silent: Guess[] = []
  for (const standing of result.final) {
    const place = result.tied.has(standing.team.id) ? standing.place : null
    const consolation = winners.has(standing.team.id)
    const guess = guessOf(result.question, guesses, standing.team.id)
    const gap = result.question && guess !== undefined ? distance(result.question, guess) : Infinity
    if (guess === undefined || !Number.isFinite(gap)) {
      silent.push({ team: standing.team, guess: guess ?? null, difference: null, place, consolation })
    } else {
      answered.push({
        row: { team: standing.team, guess, difference: round6(gap), place, consolation },
        distance: gap,
      })
    }
  }
  answered.sort((a, b) => byDistance(a.distance, b.distance))
  return [...answered.map((entry) => entry.row), ...silent]
}
