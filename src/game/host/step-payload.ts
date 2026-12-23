import type { Category } from '@/editor/editor-data'
import type { Question } from '@/editor/types'
import { finalPageCount, pageCount } from '@/game/pages'
import {
  answersPayload,
  categoryPayload,
  questionPayload,
  tieBreakQuestionPayload,
} from '@/game/payloads'
import { finalPayload, scoreboardPayload, tieBreakAnswerPayload } from '@/game/score-payloads'
import { LAST_ROUND_FIRST_CATEGORY } from '@/game/rounds'
import { settleTieBreak, type Guesses, type Points, type TieBreakResult } from '@/game/scoring'
import { ALL_PODIUM_PLACES, buildSequence, type Step } from '@/game/sequence'
import { parseStepKey, type FinalStage } from '@/game/step-key'
import type { ClipCommand, SessionTeam } from '@/game/session-types'
import type { Clip, FinalReveal, SlidePayload, Team } from '@/game/slide-types'
import { teamColor } from '@/game/teams/team-names'

export type GameData = {
  quizName: string
  categories: Category[]
  questions: Question[]
  teams: SessionTeam[]
  showTeams: boolean
  points: Points
  guesses: Guesses
}

export const DEFAULT_VOLUME = 80

function ordered<T extends { position: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.position - b.position)
}

export function teamsOf(data: GameData): Team[] {
  return ordered(data.teams).map((team) => ({
    id: team.id,
    name: team.name,
    color: teamColor(team.position),
  }))
}

export function tieBreaker(data: GameData): Question | null {
  return ordered(data.questions.filter((question) => question.category_id === null))[0] ?? null
}

export function resultOf(data: GameData): TieBreakResult {
  const result = settleTieBreak(teamsOf(data), data.points, tieBreaker(data), data.guesses)
  const lastRoundEntered = [...data.points.values()].some((team) =>
    [...team.keys()].some((category) => category >= LAST_ROUND_FIRST_CATEGORY),
  )
  return lastRoundEntered ? result : { ...result, unresolved: false }
}

function podiumPlaces(result: TieBreakResult): number[] {
  return ALL_PODIUM_PLACES.filter((place) => result.final.some((row) => row.place === place))
}

function finalReveal(stage: FinalStage, result: TieBreakResult): FinalReveal | undefined {
  if (stage === 'all') return undefined
  const places = podiumPlaces(result)
  if (stage === 'none') return { places: [], rest: false }
  if (stage === 'rest') return { places, rest: true }
  return { places: places.filter((place) => place >= stage), rest: false }
}

export function buildSteps(data: GameData): Step[] {
  const pages = pageCount(data.teams.length)
  const result = resultOf(data)
  return buildSequence({
    categories: data.categories.map(({ position, name }) => ({ position, name })),
    scorePages: [pages, pages, pages],
    finalPages: finalPageCount(result.final),
    tieBreakers: tieBreaker(data) ? 1 : 0,
    podiumPlaces: podiumPlaces(result),
    finalRest: result.final.some((row) => row.place > 3),
  })
}

export function wholeFinalPayload(key: string, data: GameData): SlidePayload | null {
  const parsed = parseStepKey(key)
  if (parsed?.kind !== 'final') return null
  return finalPayload(data.quizName, resultOf(data), parsed.page)
}

function allKeys(tieBreakers: number): string[] {
  return buildSequence({
    categories: Array.from({ length: 9 }, (_, index) => ({ position: index + 1, name: 'x' })),
    scorePages: [99, 99, 99],
    finalPages: 99,
    tieBreakers,
    podiumPlaces: ALL_PODIUM_PLACES,
    finalRest: true,
  }).map((step) => step.key)
}

const everyKey = (() => {
  const keys = allKeys(3)
  const lastScores = allKeys(0).filter((key) => key.startsWith('r3-scores'))
  keys.splice(keys.indexOf('r3-points') + 1, 0, ...lastScores)
  return keys
})()

function currentKey(key: string): string {
  if (/^tb\d-guesses$/.test(key) || /^r3-scores(-\d+)?$/.test(key)) return 'r3-points'
  return key
}

export function indexOfKey(steps: Step[], stored: string): number {
  const exact = steps.findIndex((step) => step.key === stored)
  if (exact >= 0) return exact
  const key = currentKey(stored)
  const moved = steps.findIndex((step) => step.key === key)
  if (moved >= 0) return moved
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
  const parsed = parseStepKey(key)
  if (!parsed) return null

  switch (parsed.kind) {
    case 'lobby':
      return { kind: 'lobby', quizName: data.quizName, teams: data.showTeams ? teams : null }

    case 'category': {
      const category = data.categories.find((item) => item.position === parsed.category)
      return category ? categoryPayload(data.quizName, category) : null
    }

    case 'question': {
      const category = data.categories.find((item) => item.position === parsed.category)
      const question = data.questions.find(
        (item) => item.category_id === category?.id && item.position === parsed.question,
      )
      if (!category || !question) return null
      return questionPayload(category, question, await mediaUrl(question, sign))
    }

    case 'answers':
      return answersPayload(
        data.quizName,
        parsed.round,
        data.categories,
        data.questions,
        parsed.shown,
      )

    case 'scores':
      return scoreboardPayload(data.quizName, parsed.round, teams, data.points, parsed.page)

    case 'tiebreak': {
      const question = parsed.number === 1 ? tieBreaker(data) : null
      if (!question) return null
      return tieBreakQuestionPayload(data.quizName, question, await mediaUrl(question, sign))
    }

    case 'tiebreak-answer':
      if (parsed.number !== 1) return null
      return tieBreakAnswerPayload(data.quizName, resultOf(data), data.guesses)

    case 'final':
      return finalPayload(
        data.quizName,
        resultOf(data),
        parsed.page,
        finalReveal(parsed.stage, resultOf(data)),
      )

    case 'points':
    case 'tiebreak-guesses':
      return null
  }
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
