import type { Question } from '@/editor/types'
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

export function standings(_teams: Team[], _points: Points, _round: 1 | 2 | 3): Standing[] {
  return []
}

export function changes(_previous: Standing[], _current: Standing[]): Map<string, number | null> {
  return new Map()
}

export function planTieBreaks(
  _teams: Team[],
  _points: Points,
  _tieBreakers: Question[],
  _guesses: Guesses,
): TieBreakPlan {
  return { steps: 0, groups: [], final: [], unresolved: false }
}

export function guessRows(_group: TieBreakGroup, _guesses: Guesses): Guess[] {
  return []
}
