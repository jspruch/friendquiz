import { CATEGORIES_PER_ROUND } from './rounds'

export type Step = {
  key: string
  audience: string | null
  label: string
  group: 'main' | 'question' | 'reveal'
}

type SequenceInput = {
  categories: { position: number; name: string }[]
  scorePages: [number, number, number]
  finalPages: number
  tieBreakers: number
  podiumPlaces: number[]
  finalRest: boolean
}

export const ALL_PODIUM_PLACES = [1, 2, 3]

const QUESTIONS_PER_CATEGORY = 5
const ROUNDS = [1, 2, 3] as const
export const ANSWERS_PER_ROUND = QUESTIONS_PER_CATEGORY * CATEGORIES_PER_ROUND

function pageKey(base: string, page: number): string {
  return page === 1 ? base : `${base}-${page}`
}

export function slidePosition(steps: Step[], index: number): { number: number; count: number } {
  const slides = steps.filter((step) => step.group !== 'reveal')
  const shown = steps.slice(0, index + 1).filter((step) => step.group !== 'reveal').length
  return { number: Math.max(shown, 1), count: slides.length }
}

export function buildSequence(input: SequenceInput): Step[] {
  const categories = [...input.categories].sort((a, b) => a.position - b.position)
  const steps: Step[] = []
  let lastPlayerKey: string | null = null

  function player(key: string, label: string, group: Step['group'] = 'main') {
    steps.push({ key, audience: key, label, group })
    lastPlayerKey = key
  }

  function adminOnly(key: string, label: string) {
    steps.push({ key, audience: lastPlayerKey, label, group: 'main' })
  }

  player('lobby', 'Ekran startowy')

  const tieBreakers = Array.from({ length: input.tieBreakers }, (_, index) => index + 1)

  for (const round of ROUNDS) {
    const first = (round - 1) * CATEGORIES_PER_ROUND + 1
    const last = round * CATEGORIES_PER_ROUND
    const closing = round === ROUNDS.length && tieBreakers.length > 0
    for (const category of categories) {
      if (category.position < first || category.position > last) continue
      const name = category.name.trim() === '' ? `Kategoria ${category.position}` : category.name
      player(`c${category.position}`, `${category.position} · ${name}`)
      for (let number = 1; number <= QUESTIONS_PER_CATEGORY; number += 1) {
        player(`c${category.position}q${number}`, `Pytanie ${number}`, 'question')
      }
    }
    if (closing) {
      for (const number of tieBreakers) player(`tb${number}`, '★ Dogrywka')
    }
    const answers = `Odpowiedzi · kategorie ${first}–${last}`
    player(`r${round}-answers`, answers)
    for (let shown = 1; shown <= ANSWERS_PER_ROUND; shown += 1) {
      player(`r${round}-answers-${shown}`, `${answers} · ${shown} / ${ANSWERS_PER_ROUND}`, 'reveal')
    }
    if (closing) {
      adminOnly(`r${round}-points`, `Punkty · runda ${round} i dogrywka`)
      for (const number of tieBreakers) player(`tb${number}-answer`, 'Odpowiedź · dogrywka')
      continue
    }
    adminOnly(`r${round}-points`, `Punkty · runda ${round}`)
    for (let page = 1; page <= input.scorePages[round - 1]; page += 1) {
      player(pageKey(`r${round}-scores`, page), 'Tabela wyników')
    }
  }

  const results = 'Wyniki końcowe'
  player('final', results)
  for (const place of [3, 2, 1]) {
    if (input.podiumPlaces.includes(place)) {
      player(`final-place-${place}`, `${results} · ${place}. miejsce`, 'reveal')
    }
  }
  if (input.finalRest) player('final-rest', `${results} · pozostałe miejsca`, 'reveal')
  for (let page = 2; page <= input.finalPages; page += 1) {
    player(pageKey('final', page), results)
  }

  return steps
}
