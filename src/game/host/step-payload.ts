import type { Category } from '@/editor/editor-data'
import type { Question } from '@/editor/types'
import { finalPageCount, finalPageOf, pageCount, pageOf } from '@/game/pages'
import {
  answersPayload,
  categoryPayload,
  questionPayload,
  tieBreakQuestionPayload,
} from '@/game/payloads'
import { buildSequence, type Step } from '@/game/sequence'
import type { ClipCommand, SessionTeam } from '@/game/session-types'
import type { Clip, FinalRow, ScoreRow, SlidePayload, Team } from '@/game/slide-types'
import { teamColor } from '@/game/teams/team-names'

export type GameData = {
  quizName: string
  categories: Category[]
  questions: Question[]
  teams: SessionTeam[]
  showTeams: boolean
}

export const DEFAULT_VOLUME = 80

function ordered<T extends { position: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.position - b.position)
}

function teamsOf(data: GameData): Team[] {
  return ordered(data.teams).map((team) => ({
    id: team.id,
    name: team.name,
    color: teamColor(team.position),
  }))
}

function tieBreakers(data: GameData): Question[] {
  return ordered(data.questions.filter((question) => question.category_id === null))
}

function finalRows(data: GameData): FinalRow[] {
  return teamsOf(data).map((team) => ({ team, place: 1, rounds: [0, 0, 0], total: 0 }))
}

export function buildSteps(data: GameData): Step[] {
  const pages = pageCount(data.teams.length)
  return buildSequence({
    categories: data.categories.map(({ position, name }) => ({ position, name })),
    scorePages: [pages, pages, pages],
    finalPages: finalPageCount(finalRows(data)),
    tieBreakers: tieBreakers(data).length,
  })
}

const everyKey = buildSequence({
  categories: Array.from({ length: 9 }, (_, index) => ({ position: index + 1, name: 'x' })),
  scorePages: [99, 99, 99],
  finalPages: 99,
  tieBreakers: 3,
}).map((step) => step.key)

export function indexOfKey(steps: Step[], key: string): number {
  const exact = steps.findIndex((step) => step.key === key)
  if (exact >= 0) return exact
  const rank = everyKey.indexOf(key)
  if (rank < 0) return 0
  let found = 0
  steps.forEach((step, index) => {
    if (everyKey.indexOf(step.key) <= rank) found = index
  })
  return found
}

async function mediaUrl(question: Question, sign: (path: string) => Promise<string>) {
  return question.media_type === 'image' && question.image_path !== null
    ? sign(question.image_path)
    : null
}

export async function payloadForKey(
  key: string,
  data: GameData,
  sign: (path: string) => Promise<string>,
): Promise<SlidePayload | null> {
  const teams = teamsOf(data)
  const round = (value: string) => Number(value) as 1 | 2 | 3

  if (key === 'lobby') {
    return { kind: 'lobby', quizName: data.quizName, teams: data.showTeams ? teams : null }
  }

  let match = /^c(\d)$/.exec(key)
  if (match) {
    const category = data.categories.find((item) => item.position === Number(match![1]))
    return category ? categoryPayload(data.quizName, category) : null
  }

  match = /^c(\d)q(\d)$/.exec(key)
  if (match) {
    const category = data.categories.find((item) => item.position === Number(match![1]))
    const question = data.questions.find(
      (item) => item.category_id === category?.id && item.position === Number(match![2]),
    )
    if (!category || !question) return null
    return questionPayload(category, question, await mediaUrl(question, sign))
  }

  match = /^r([123])-answers$/.exec(key)
  if (match) {
    return answersPayload(data.quizName, round(match[1]), data.categories, data.questions)
  }

  match = /^r([123])-scores(?:-(\d+))?$/.exec(key)
  if (match) {
    const scoreRound = round(match[1])
    const page = match[2] ? Number(match[2]) : 1
    const rows: ScoreRow[] = teams.map((team) => ({
      team,
      place: 1,
      change: null,
      points: Array.from({ length: scoreRound * 3 }, () => 0),
      total: 0,
    }))
    return {
      kind: 'scoreboard',
      quizName: data.quizName,
      round: scoreRound,
      rows: pageOf(rows, page),
      page,
      pages: pageCount(rows.length),
      total: rows.length,
    }
  }

  match = /^tb(\d)$/.exec(key)
  if (match) {
    const question = tieBreakers(data)[Number(match[1]) - 1]
    if (!question) return null
    return tieBreakQuestionPayload(
      data.quizName,
      question,
      await mediaUrl(question, sign),
      teams,
    )
  }

  match = /^tb(\d)-answer$/.exec(key)
  if (match) {
    const question = tieBreakers(data)[Number(match[1]) - 1]
    if (!question || question.answer_number === null) return null
    return {
      kind: 'tiebreak-answer',
      quizName: data.quizName,
      text: question.text,
      answer: question.answer_number,
      guesses: [],
    }
  }

  match = /^final(?:-(\d+))?$/.exec(key)
  if (match) {
    const rows = finalRows(data)
    const page = match[1] ? Number(match[1]) : 1
    return {
      kind: 'final',
      quizName: data.quizName,
      rows: finalPageOf(rows, page),
      page,
      pages: finalPageCount(rows),
      total: rows.length,
    }
  }

  return null
}

export function clipOfPayload(payload: SlidePayload): Clip | null {
  if (
    (payload.kind === 'question' || payload.kind === 'tiebreak-question') &&
    payload.media?.type === 'youtube'
  ) {
    return payload.media.clip
  }
  return null
}

export function resetClip(payload: SlidePayload): ClipCommand {
  return { playing: clipOfPayload(payload)?.autoplay ?? false, restarts: 0, volume: DEFAULT_VOLUME }
}
