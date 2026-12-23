import { ALL_PODIUM_PLACES, buildSequence } from './sequence'
import type { SlidePayload } from './slide-types'

function paged(base: string, page: number): string {
  return page === 1 ? base : `${base}-${page}`
}

export function slideKey(payload: SlidePayload): string {
  switch (payload.kind) {
    case 'lobby':
      return 'lobby'
    case 'category':
      return `c${payload.position}`
    case 'question':
      return `c${payload.categoryPosition}q${payload.number}`
    case 'answers':
      return `r${payload.round}-answers`
    case 'scoreboard':
      return paged(`r${payload.round}-scores`, payload.page)
    case 'tiebreak-question':
      return 'tb1'
    case 'tiebreak-answer':
      return 'tb1-answer'
    case 'final':
      return paged('final', payload.page)
  }
}

const order = buildSequence({
  categories: Array.from({ length: 9 }, (_, index) => ({ position: index + 1, name: 'x' })),
  scorePages: [99, 99, 99],
  finalPages: 99,
  tieBreakers: 1,
  podiumPlaces: ALL_PODIUM_PLACES,
  finalRest: true,
})
  .filter((step) => step.audience === step.key)
  .map((step) => step.key)

export function comesAfter(next: string, previous: string): boolean {
  return order.indexOf(next) >= order.indexOf(previous)
}
