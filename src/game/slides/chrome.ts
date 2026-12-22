import type { SlidePayload } from '../slide-types'
import { categoryColor, categoryTitle, roundOf } from './slide-utils'

export type HeaderSpec =
  | {
      kind: 'bar'
      quizName: string
      right: string
      accent: boolean
      bordered: boolean
      category: number | null
    }
  | { kind: 'question'; categoryPosition: number; categoryTitle: string; number: number }

export type Chrome = {
  background: string
  band: string
  text: string
  header: HeaderSpec | null
}

const DARK = '#1E1B4B'
const WHITE = '#FFFFFF'
const YELLOW = '#FBBF24'

function bar(
  quizName: string,
  right: string,
  options: { accent?: boolean; bordered?: boolean; category?: number } = {},
): HeaderSpec {
  return {
    kind: 'bar',
    quizName,
    right,
    accent: options.accent ?? false,
    bordered: options.bordered ?? true,
    category: options.category ?? null,
  }
}

export function chromeOf(payload: SlidePayload): Chrome {
  const dark = { background: DARK, band: DARK, text: WHITE }
  switch (payload.kind) {
    case 'lobby':
      return { ...dark, header: null }
    case 'category':
      return {
        background: categoryColor(payload.position),
        band: DARK,
        text: WHITE,
        header: bar(payload.quizName, `Runda ${roundOf(payload.position)}`, {
          bordered: false,
          category: payload.position,
        }),
      }
    case 'question':
      return {
        ...dark,
        header: {
          kind: 'question',
          categoryPosition: payload.categoryPosition,
          categoryTitle: categoryTitle(payload.categoryPosition, payload.categoryName),
          number: payload.number,
        },
      }
    case 'answers':
      return { ...dark, header: bar(payload.quizName, `Runda ${payload.round} z 3`) }
    case 'scoreboard':
      return {
        ...dark,
        header: bar(
          payload.quizName,
          `Po rundzie ${payload.round} z 3 · kategorie 1–${payload.round * 3}`,
        ),
      }
    case 'tiebreak-question':
    case 'tiebreak-answer':
      return {
        background: YELLOW,
        band: DARK,
        text: DARK,
        header: bar(payload.quizName, 'Dogrywka', { accent: true, bordered: false }),
      }
    case 'final':
      return { ...dark, header: bar(payload.quizName, 'Wyniki końcowe · maks. 45 pkt') }
  }
}
