import { finalPageCount, finalPageOf, pageCount, pageOf } from './pages'
import {
  changes,
  guessRows,
  standings,
  type Guesses,
  type Points,
  type TieBreakGroup,
  type TieBreakPlan,
} from './scoring'
import type { FinalRow, ScoreRow, SlidePayload, Team } from './slide-types'

export function scoreboardPayload(
  quizName: string,
  round: 1 | 2 | 3,
  teams: Team[],
  points: Points,
  page: number,
): SlidePayload {
  const current = standings(teams, points, round)
  const moved =
    round === 1
      ? new Map<string, number | null>()
      : changes(standings(teams, points, (round - 1) as 1 | 2), current)
  const rows: ScoreRow[] = current.map((row) => ({
    team: row.team,
    place: row.place,
    change: moved.get(row.team.id) ?? null,
    points: row.points,
    total: row.total,
  }))
  return {
    kind: 'scoreboard',
    quizName,
    round,
    rows: pageOf(rows, page),
    page,
    pages: pageCount(rows.length),
    total: rows.length,
  }
}

export function tieBreakAnswerPayload(
  quizName: string,
  group: TieBreakGroup,
  guesses: Guesses,
): SlidePayload {
  return {
    kind: 'tiebreak-answer',
    quizName,
    text: group.question.text,
    answer: group.question.answer_number ?? 0,
    guesses: guessRows(group, guesses),
  }
}

export function finalPayload(quizName: string, plan: TieBreakPlan, page: number): SlidePayload {
  const rows: FinalRow[] = plan.final.map((row) => ({
    team: row.team,
    place: row.place,
    rounds: [row.rounds[0] ?? 0, row.rounds[1] ?? 0, row.rounds[2] ?? 0],
    total: row.total,
  }))
  return {
    kind: 'final',
    quizName,
    rows: finalPageOf(rows, page),
    page,
    pages: finalPageCount(rows),
    total: rows.length,
    tie: plan.unresolved,
  }
}
