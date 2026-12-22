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
import { planTieBreaks, type Guesses, type Points, type TieBreakPlan } from '@/game/scoring'
import { buildSequence, type Step } from '@/game/sequence'
import { parseStepKey } from '@/game/step-key'
import type { ClipCommand, SessionTeam } from '@/game/session-types'
import type { Clip, SlidePayload, Team } from '@/game/slide-types'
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

export function tieBreakers(data: GameData): Question[] {
  return ordered(data.questions.filter((question) => question.category_id === null))
}

export function planOf(data: GameData): TieBreakPlan {
  const plan = planTieBreaks(teamsOf(data), data.points, tieBreakers(data), data.guesses)
  const lastRoundEntered = [...data.points.values()].some((team) =>
    [...team.keys()].some((category) => category >= LAST_ROUND_FIRST_CATEGORY),
  )
  return lastRoundEntered ? plan : { ...plan, steps: 0, groups: [], unresolved: false }
}

export function buildSteps(data: GameData): Step[] {
  const pages = pageCount(data.teams.length)
  const plan = planOf(data)
  return buildSequence({
    categories: data.categories.map(({ position, name }) => ({ position, name })),
    scorePages: [pages, pages, pages],
    finalPages: finalPageCount(plan.final),
    tieBreakers: plan.steps,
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
      return answersPayload(data.quizName, parsed.round, data.categories, data.questions)

    case 'scores':
      return scoreboardPayload(data.quizName, parsed.round, teams, data.points, parsed.page)

    case 'tiebreak': {
      const group = planOf(data).groups[parsed.number - 1]
      if (!group) return null
      return tieBreakQuestionPayload(
        data.quizName,
        group.question,
        await mediaUrl(group.question, sign),
        group.teams,
      )
    }

    case 'tiebreak-answer': {
      const group = planOf(data).groups[parsed.number - 1]
      if (!group || group.question.answer_number === null) return null
      return tieBreakAnswerPayload(data.quizName, group, data.guesses)
    }

    case 'final':
      return finalPayload(data.quizName, planOf(data), parsed.page)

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
