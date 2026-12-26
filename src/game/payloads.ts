import { choiceOptions, correctAnswer } from '@/editor/choice'
import type { Category } from '@/editor/editor-data'
import type { Question } from '@/editor/types'
import { youTubeId } from '@/editor/youtube'
import { CATEGORIES_PER_ROUND, firstCategoryOf } from './rounds'
import type { Clip, SlideMedia, SlidePayload } from './slide-types'

export function clipOf(question: Question): Clip | null {
  if (question.media_type !== 'youtube' || question.youtube_url === null) return null
  const videoId = youTubeId(question.youtube_url)
  if (videoId === null) return null
  return {
    videoId,
    start: question.yt_start,
    end: question.yt_end,
    sound: question.yt_sound,
    autoplay: question.yt_autoplay,
    hideTitle: question.yt_hide_title,
    ...(question.yt_audio_only ? { audioOnly: true } : {}),
  }
}

function mediaOf(question: Question, mediaUrl: string | null): SlideMedia {
  if (question.media_type === 'image') {
    return mediaUrl === null ? null : { type: 'image', url: mediaUrl }
  }
  if (question.media_type === 'youtube') {
    const clip = clipOf(question)
    return clip === null ? null : { type: 'youtube', clip }
  }
  return null
}

function byPosition<T extends { position: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.position - b.position)
}

export function categoryPayload(quizName: string, category: Category): SlidePayload {
  return { kind: 'category', quizName, position: category.position, name: category.name }
}

export function questionPayload(
  category: Category,
  question: Question,
  mediaUrl: string | null,
): SlidePayload {
  return {
    kind: 'question',
    categoryPosition: category.position,
    categoryName: category.name,
    number: question.position,
    text: question.text,
    media: mediaOf(question, mediaUrl),
    ...(question.question_type === 'choice' ? { options: choiceOptions(question) } : {}),
  }
}

export function answersPayload(
  quizName: string,
  round: 1 | 2 | 3,
  categories: Category[],
  questions: Question[],
  shown: number,
): SlidePayload {
  const first = firstCategoryOf(round)
  const last = round * CATEGORIES_PER_ROUND
  const inRound = byPosition(categories).filter((c) => c.position >= first && c.position <= last)
  let order = 0
  return {
    kind: 'answers',
    quizName,
    round,
    categories: inRound.map((category) => ({
      position: category.position,
      name: category.name,
      items: byPosition(questions.filter((q) => q.category_id === category.id)).map((q) => {
        order += 1
        return { question: q.text, answer: order <= shown ? correctAnswer(q) : null }
      }),
    })),
  }
}

export type RevealTarget = { category: number; number: number; text: string }

export function questionToReveal(
  round: 1 | 2 | 3,
  categories: Category[],
  questions: Question[],
  shown: number,
): RevealTarget | null {
  const first = firstCategoryOf(round)
  const last = round * CATEGORIES_PER_ROUND
  const inRound = byPosition(categories).filter((c) => c.position >= first && c.position <= last)
  const ordered = inRound.flatMap((category) =>
    byPosition(questions.filter((q) => q.category_id === category.id)).map((q) => ({
      category: category.position,
      number: q.position,
      text: q.text,
    })),
  )
  return ordered[shown] ?? null
}

export function tieBreakQuestionPayload(
  quizName: string,
  question: Question,
  mediaUrl: string | null,
): SlidePayload {
  return {
    kind: 'tiebreak-question',
    quizName,
    text: question.text,
    media: mediaOf(question, mediaUrl),
  }
}
