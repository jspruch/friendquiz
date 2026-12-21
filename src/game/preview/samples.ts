import type { SlideMedia, SlidePayload, Team } from '../slide-types'

export type Sample = { label: string; payload: SlidePayload }

const quizName = 'Świąteczny Quiz 2026'

function words(length: number) {
  const base =
    'Który z poniższych filmów świątecznych miał premierę jako pierwszy i kto w nim zagrał główną rolę obok '
  return base
    .repeat(Math.ceil(length / base.length))
    .slice(0, length)
    .replace(/ $/, '.')
}

const wide = 'W'.repeat(100)

function teams(count: number, nameLength = 0): Team[] {
  return Array.from({ length: count }, (_, index) => {
    const name = nameLength ? `${index + 1} ${words(nameLength)}`.slice(0, nameLength) : `Drużyna ${index + 1}`
    return { id: `t${index}`, name, color: index }
  })
}

const frame = encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">' +
    '<rect width="1600" height="900" fill="#312E81"/>' +
    '<line x1="0" y1="0" x2="1600" y2="900" stroke="#6366F1" stroke-width="4"/>' +
    '<line x1="1600" y1="0" x2="0" y2="900" stroke="#6366F1" stroke-width="4"/>' +
    '<text x="800" y="460" text-anchor="middle" font-size="48" fill="#C7D2FE" font-family="sans-serif">Obraz do pytania</text>' +
    '</svg>',
)
const imageUrl = `data:image/svg+xml,${frame}`
const brokenImageUrl = 'data:image/png;base64,AAAA'

function question(
  number: number,
  text: string,
  media: SlideMedia = null,
  categoryName = 'Filmy świąteczne',
  categoryPosition = 3,
): SlidePayload {
  return { kind: 'question', categoryPosition, categoryName, number, text, media }
}

const answerRows = [
  ['Z jakiego filmu pochodzi ten kadr?', 'Kevin sam w domu'],
  ['Jaka piosenka leci w tej scenie?', 'Jingle Bell Rock'],
  ['Wieżowiec w „Szklanej pułapce”?', 'Nakatomi Plaza'],
  ['Kto zagrał Grincha (2000)?', 'Jim Carrey'],
  ['Treść pytania…', '[Odpowiedź 5]'],
]

function column(position: number, name: string, items = answerRows) {
  return {
    position,
    name,
    items: items.map(([question, answer]) => ({ question, answer })),
  }
}

const longAnswerRows = answerRows.map(([q], index) => [
  q,
  index === 1 ? words(200) : index === 3 ? 'W'.repeat(60) : answerRows[index][1],
])

export const samples: Sample[] = [
  { label: 'Ekran startowy', payload: { kind: 'lobby', quizName, teams: null } },
  { label: 'Ekran startowy · 6 drużyn', payload: { kind: 'lobby', quizName, teams: teams(6) } },
  { label: 'Ekran startowy · 30 drużyn', payload: { kind: 'lobby', quizName, teams: teams(30) } },
  {
    label: 'Ekran startowy · 30 drużyn z długimi nazwami',
    payload: { kind: 'lobby', quizName, teams: teams(30, 60) },
  },
  {
    label: 'Ekran startowy · długa nazwa quizu',
    payload: { kind: 'lobby', quizName: words(100), teams: teams(4) },
  },
  { label: 'Kategoria 3', payload: { kind: 'category', quizName, position: 3, name: 'Filmy świąteczne' } },
  { label: 'Kategoria 1', payload: { kind: 'category', quizName, position: 1, name: 'Tradycje świąteczne' } },
  { label: 'Kategoria 9', payload: { kind: 'category', quizName, position: 9, name: 'Muzyka' } },
  { label: 'Kategoria bez nazwy', payload: { kind: 'category', quizName, position: 5, name: '' } },
  { label: 'Kategoria · 100 znaków', payload: { kind: 'category', quizName, position: 6, name: words(100) } },
  { label: 'Kategoria · jedno słowo 100 znaków', payload: { kind: 'category', quizName, position: 8, name: wide } },
  { label: 'Pytanie tekstowe', payload: question(3, 'Jak nazywa się wieżowiec w „Szklanej pułapce”?') },
  { label: 'Pytanie tekstowe · 500 znaków', payload: question(2, words(500)) },
  { label: 'Pytanie tekstowe · jedno słowo 100 znaków', payload: question(4, wide) },
  {
    label: 'Pytanie tekstowe · kategoria bez nazwy',
    payload: question(5, 'Ile reniferów ciągnie sanie?', null, '', 7),
  },
  {
    label: 'Pytanie tekstowe · kategoria 100 znaków',
    payload: question(1, 'Ile reniferów ciągnie sanie?', null, words(100), 9),
  },
  {
    label: 'Pytanie z obrazem',
    payload: question(1, 'Z jakiego filmu pochodzi ten kadr?', { type: 'image', url: imageUrl }),
  },
  {
    label: 'Pytanie z obrazem · 500 znaków',
    payload: question(1, words(500), { type: 'image', url: imageUrl }),
  },
  {
    label: 'Pytanie z obrazem · jedno słowo 100 znaków',
    payload: question(1, wide, { type: 'image', url: imageUrl }),
  },
  {
    label: 'Pytanie z obrazem · obraz się nie wczytał',
    payload: question(1, 'Z jakiego filmu pochodzi ten kadr?', { type: 'image', url: brokenImageUrl }),
  },
  {
    label: 'Odpowiedzi po rundzie 1',
    payload: {
      kind: 'answers',
      quizName,
      round: 1,
      categories: [
        column(1, 'Tradycje świąteczne'),
        column(2, 'Sporty zimowe'),
        column(3, 'Filmy świąteczne'),
      ],
    },
  },
  {
    label: 'Odpowiedzi · długie odpowiedzi i nazwy',
    payload: {
      kind: 'answers',
      quizName,
      round: 2,
      categories: [
        column(4, words(100), longAnswerRows),
        column(5, wide, answerRows),
        column(6, 'Sporty zimowe', longAnswerRows.map(([q]) => [q, words(200)])),
      ],
    },
  },
]
