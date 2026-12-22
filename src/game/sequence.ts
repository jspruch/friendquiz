import { CATEGORIES_PER_ROUND } from './rounds'

export type Step = {
  key: string
  audience: string | null
  label: string
  group: 'main' | 'question'
}

type SequenceInput = {
  categories: { position: number; name: string }[]
  scorePages: [number, number, number]
  finalPages: number
  tieBreakers: number
}

const QUESTIONS_PER_CATEGORY = 5
const ROUNDS = [1, 2, 3] as const

function pageKey(base: string, page: number): string {
  return page === 1 ? base : `${base}-${page}`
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
    player(`r${round}-answers`, `Odpowiedzi · kategorie ${first}–${last}`)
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

  for (let page = 1; page <= input.finalPages; page += 1) {
    player(pageKey('final', page), 'Wyniki końcowe')
  }

  return steps
}
