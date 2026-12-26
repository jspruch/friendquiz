import { finalPageCount, finalPageOf, pageCount, pageOf } from '../pages'
import type {
  FinalReveal,
  FinalRow,
  Guess,
  ScoreRow,
  SlideMedia,
  SlidePayload,
  Team,
} from '../slide-types'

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

function choice(payload: SlidePayload, options: [string, string, string]): SlidePayload {
  return { ...payload, options } as SlidePayload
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

const teamNames = [
  'Quizowe Lisy',
  'Mądre Głowy',
  'Pod Złotym Kuflem',
  'Sąsiedzi z czwórki',
  'Ekipa Kuby',
  'Nocne Marki',
  'Szybkie Strzały',
  'Dream Team',
  'Zielone Żaby',
  'Ostatni Mohikanie',
  'Wszechwiedzący',
  'Znawcy Kina',
  'Kuchenni Rewolucjoniści',
]

function namedTeam(index: number, long = false): Team {
  const base = teamNames[index % teamNames.length]
  const name = long ? `${base} ${words(60)}`.slice(0, 60) : index < teamNames.length ? base : `${base} ${Math.floor(index / teamNames.length) + 1}`
  return { id: `t${index}`, name, color: index }
}

type Longness = boolean | 'all'

function ranked(count: number, ties: number[] = [], long: Longness = false) {
  const totals: number[] = []
  let total = 40
  for (let index = 0; index < count; index++) {
    if (!ties.includes(index)) total -= 1 + (index % 3)
    totals.push(Math.max(0, total))
  }
  return totals.map((points, index) => ({
    team: namedTeam(index, long === 'all' || (long && index % 4 === 0)),
    total: points,
    place: totals.findIndex((value) => value === points) + 1,
    index,
  }))
}

function scoreRows(count: number, round: 1 | 2 | 3, ties: number[] = [], long: Longness = false): ScoreRow[] {
  return ranked(count, ties, long).map(({ team, total, place, index }) => ({
    team,
    place,
    total,
    change: round === 1 ? null : [1, -1, 0, 2, null][index % 5] ?? 0,
    points: Array.from({ length: round * 3 }, (_, cell) => ((index + cell) % 6 === 5 ? null : (index + cell) % 6)),
  }))
}

function finalRows(count: number, ties: number[] = [], long: Longness = false): FinalRow[] {
  return ranked(count, ties, long).map(({ team, total, place }) => ({
    team,
    place,
    total,
    rounds: [Math.floor(total / 3), Math.floor(total / 3), total - 2 * Math.floor(total / 3)],
  }))
}

function scoreboard(label: string, count: number, round: 1 | 2 | 3, page: number, ties: number[] = [], long: Longness = false): Sample {
  const all = scoreRows(count, round, ties, long)
  return {
    label,
    payload: {
      kind: 'scoreboard',
      quizName,
      round,
      rows: pageOf(all, page),
      page,
      pages: pageCount(count),
      total: count,
    },
  }
}

function finalResults(
  label: string,
  count: number,
  page: number,
  ties: number[] = [],
  long: Longness = false,
  prize: number[] = [],
): Sample {
  const all = finalRows(count, ties, long)
  return {
    label,
    payload: {
      kind: 'final',
      quizName,
      rows: finalPageOf(all, page),
      page,
      pages: finalPageCount(all),
      total: count,
      tie: ties.some((place) => place <= 3),
      consolation: page === 1 ? prize.map((index) => all[index].team) : [],
    },
  }
}

const guessRows = (
  answer: number,
  values: number[],
  places: Record<number, number> = {},
  prize: number[] = [],
): Guess[] =>
  values.map((value, index) => ({
    team: namedTeam(index),
    guess: value,
    difference: Math.abs(value - answer),
    place: places[index] ?? null,
    consolation: prize.includes(index),
  }))

const clip = (videoId: string) => ({
  type: 'youtube' as const,
  clip: { videoId, start: 20, end: 40, sound: true, autoplay: false, hideTitle: true },
})


const designTeam = (index: number): Team => ({ id: `d${index}`, name: designNames[index], color: index })
const designNames = [
  'Quizowe Lisy',
  'Mądre Głowy',
  'Pod Złotym Kuflem',
  'Sąsiedzi z czwórki',
  'Ekipa Kuby',
  'Nocne Marki',
]
const designPoints = [
  [5, 4, 5, 4, 5, 4],
  [5, 5, 5, 3, 4, 4],
  [3, 4, 5, 4, 4, 5],
  [4, 3, 4, 3, 5, 3],
  [2, 4, 3, 4, 3, 4],
  [3, 2, 3, 2, 3, 3],
]
const designChange = [1, -1, 0, 0, 0, 0]

const designSamples: Sample[] = [
  {
    label: 'Tabela · runda 2 · jak w projekcie',
    payload: {
      kind: 'scoreboard',
      quizName,
      round: 2,
      page: 1,
      pages: 1,
      total: designPoints.length,
      rows: designPoints.map((points, index) => ({
        team: designTeam(index),
        place: index + 1,
        change: designChange[index],
        points,
        total: points.reduce((sum, value) => sum + value, 0),
      })),
    },
  },
  {
    label: 'Wyniki · jak w projekcie',
    payload: {
      kind: 'final',
      quizName,
      page: 1,
      pages: 1,
      total: 6,
      rows: [
        { team: designTeam(0), place: 1, rounds: [13, 14, 13], total: 40 },
        { team: designTeam(1), place: 2, rounds: [13, 13, 13], total: 39 },
        { team: designTeam(2), place: 3, rounds: [12, 13, 13], total: 38 },
        { team: designTeam(3), place: 4, rounds: [11, 11, 11], total: 33 },
        { team: designTeam(4), place: 5, rounds: [9, 11, 10], total: 30 },
        { team: designTeam(5), place: 6, rounds: [8, 8, 8], total: 24 },
      ],
    },
  },
  {
    label: 'Dogrywka · pytanie · jak w projekcie',
    payload: {
      kind: 'tiebreak-question',
      quizName,
      text: '[Treść pytania bonusowego – może też mieć obraz lub wideo, tak jak zwykłe pytania]',
      media: null,
    },
  },
]

function finalRevealSamples(): Sample[] {
  const design = designSamples.find((sample) => sample.payload.kind === 'final')!.payload
  const stages: [string, FinalReveal][] = [
    ['przed odsłonięciem', { places: [], rest: false }],
    ['3. miejsce', { places: [3], rest: false }],
    ['2. miejsce', { places: [2, 3], rest: false }],
    ['1. miejsce', { places: [1, 2, 3], rest: false }],
  ]
  return stages.map(([label, reveal]) => ({
    label: `Wyniki · odsłanianie · ${label}`,
    payload: { ...design, reveal } as SlidePayload,
  }))
}

const extraSamples: Sample[] = [
  ...designSamples,
  {
    label: 'Pytanie z filmem',
    payload: question(2, 'Z jakiego filmu pochodzi ten fragment?', clip('aqz-KE-bpKQ')),
  },
  {
    label: 'Pytanie z filmem · fragment 0:20.3–0:24.7',
    payload: question(2, 'Z jakiego filmu pochodzi ten fragment?', {
      type: 'youtube',
      clip: { videoId: 'aqz-KE-bpKQ', start: 20.3, end: 24.7, sound: true, autoplay: false, hideTitle: true },
    }),
  },
  {
    label: 'Pytanie z filmem · tylko dźwięk',
    payload: question(2, 'Jaka to melodia?', {
      type: 'youtube',
      clip: { videoId: 'aqz-KE-bpKQ', start: 20, end: 40, sound: true, autoplay: false, hideTitle: true, audioOnly: true },
    }),
  },
  {
    label: 'Pytanie z filmem · zły identyfikator',
    payload: question(2, 'Z jakiego filmu pochodzi ten fragment?', clip('xxxxxxxxxxx')),
  },
  {
    label: 'Pytanie z filmem · 500 znaków',
    payload: question(2, words(500), clip('aqz-KE-bpKQ')),
  },
  scoreboard('Tabela · runda 1 · 1 drużyna', 1, 1, 1),
  scoreboard('Tabela · runda 1 · 2 drużyny', 2, 1, 1),
  scoreboard('Tabela · runda 1 · 3 drużyny', 3, 1, 1),
  scoreboard('Tabela · runda 2 · 6 drużyn', 6, 2, 1),
  scoreboard('Tabela · runda 2 · 7 drużyn, remisy na 1. miejscu', 7, 2, 1, [1, 2]),
  scoreboard('Tabela · runda 3 · 7 drużyn, remis na 2. i 3. miejscu', 7, 3, 1, [2, 4]),
  scoreboard('Tabela · runda 2 · 13 drużyn (strona 1)', 13, 2, 1, [1]),
  scoreboard('Tabela · runda 2 · 13 drużyn (strona 2)', 13, 2, 2, [1]),
  scoreboard('Tabela · runda 3 · 30 drużyn (strona 1)', 30, 3, 1, [1, 2, 3, 4]),
  scoreboard('Tabela · runda 3 · 30 drużyn (strona 2)', 30, 3, 2, [1, 2, 3, 4]),
  scoreboard('Tabela · runda 3 · 30 drużyn (strona 3)', 30, 3, 3, [1, 2, 3, 4]),
  scoreboard('Tabela · runda 2 · długie nazwy', 12, 2, 1, [], true),
  scoreboard('Tabela · runda 2 · 12 drużyn, wszystkie nazwy 60 znaków', 12, 2, 1, [], 'all'),
  scoreboard('Tabela · runda 3 · 30 drużyn, nazwy 60 znaków (strona 1)', 30, 3, 1, [], 'all'),
  scoreboard('Tabela · runda 3 · 30 drużyn, nazwy 60 znaków (strona 3)', 30, 3, 3, [], 'all'),
  finalResults('Wyniki · 1 drużyna', 1, 1),
  finalResults('Wyniki · 2 drużyny', 2, 1),
  finalResults('Wyniki · 3 drużyny', 3, 1),
  finalResults('Wyniki · 7 drużyn', 7, 1),
  finalResults('Wyniki · 7 drużyn, remis na 1. miejscu', 7, 1, [1]),
  finalResults('Wyniki · 7 drużyn, remis na 2. miejscu', 7, 1, [2]),
  finalResults('Wyniki · 13 drużyn', 13, 1),
  finalResults('Wyniki · 30 drużyn (strona 1)', 30, 1, [1, 2]),
  finalResults('Wyniki · 30 drużyn (strona 2)', 30, 2, [1, 2]),
  finalResults('Wyniki · 30 drużyn (strona 3)', 30, 3, [1, 2]),
  finalResults('Wyniki · 5 drużyn remisuje na 1. miejscu', 9, 1, [1, 2, 3, 4]),
  finalResults('Wyniki · długie nazwy', 8, 1, [], true),
  finalResults('Wyniki · 12 drużyn, wszystkie nazwy 60 znaków', 12, 1, [], 'all'),
  finalResults('Wyniki · 13 drużyn, wszystkie nazwy 60 znaków', 13, 1, [], 'all'),
  finalResults('Wyniki · 30 drużyn, nazwy 60 znaków (strona 1)', 30, 1, [], 'all'),
  finalResults('Wyniki · 30 drużyn, nazwy 60 znaków (strona 2)', 30, 2, [], 'all'),
  finalResults('Wyniki · 30 drużyn, nazwy 60 znaków (strona 3)', 30, 3, [], 'all'),
  finalResults('Wyniki · 13 drużyn, remis na 4. miejscu', 13, 1, [4]),
  finalResults('Wyniki · 7 drużyn, nagroda pocieszenia', 7, 1, [], false, [4]),
  finalResults('Wyniki · 5 drużyn, remis i dwie nagrody pocieszenia', 5, 1, [1], false, [3, 4]),
  finalResults('Wyniki · 13 drużyn, nazwy 60 znaków, remis i nagroda', 13, 1, [1], 'all', [5, 6]),
  {
    label: 'Dogrywka · pytanie',
    payload: {
      kind: 'tiebreak-question',
      quizName,
      text: 'Ile metrów wysokości ma Mount Everest?',
      media: null,
    },
  },
  {
    label: 'Dogrywka · pytanie 500 znaków',
    payload: { kind: 'tiebreak-question', quizName, text: words(500), media: null },
  },
  {
    label: 'Dogrywka · pytanie, jedno słowo 100 znaków',
    payload: { kind: 'tiebreak-question', quizName, text: wide, media: null },
  },
  {
    label: 'Dogrywka · pytanie z obrazem',
    payload: {
      kind: 'tiebreak-question',
      quizName,
      text: 'Ile osób stoi na tym zdjęciu?',
      media: { type: 'image', url: imageUrl },
    },
  },
  {
    label: 'Dogrywka · pytanie z filmem',
    payload: {
      kind: 'tiebreak-question',
      quizName,
      text: 'Ile razy bohater skacze w tym fragmencie?',
      media: clip('aqz-KE-bpKQ'),
    },
  },
  {
    label: 'Dogrywka · pytanie z filmem · zły identyfikator',
    payload: {
      kind: 'tiebreak-question',
      quizName,
      text: 'Ile razy bohater skacze w tym fragmencie?',
      media: clip('xxxxxxxxxxx'),
    },
  },
  {
    label: 'Dogrywka · pytanie z obrazem · bez treści',
    payload: { kind: 'tiebreak-question', quizName, text: '', media: { type: 'image', url: imageUrl } },
  },
  {
    label: 'Dogrywka · odpowiedź · pytanie bez treści',
    payload: {
      kind: 'tiebreak-answer',
      quizName,
      text: '',
      answer: 8849,
      guesses: guessRows(8849, [8861, 8800, 9000], { 0: 1, 1: 2 }),
    },
  },
  {
    label: 'Dogrywka · odpowiedź · remis o 1. miejsce',
    payload: {
      kind: 'tiebreak-answer',
      quizName,
      text: 'Ile metrów wysokości ma Mount Everest?',
      answer: 8849,
      guesses: guessRows(8849, [8861, 8800, 9000], { 0: 1, 1: 2 }),
    },
  },
  {
    label: 'Dogrywka · odpowiedź · remis bez rozstrzygnięcia i nagroda pocieszenia',
    payload: {
      kind: 'tiebreak-answer',
      quizName,
      text: 'Ile metrów wysokości ma Mount Everest?',
      answer: 8849,
      guesses: guessRows(8849, [8850, 8848, 9000, 8700], { 0: 1, 1: 1 }, [3]),
    },
  },
  {
    label: 'Dogrywka · odpowiedź · 4. miejsce z nagrodą pocieszenia',
    payload: {
      kind: 'tiebreak-answer',
      quizName,
      text: 'Ile metrów wysokości ma Mount Everest?',
      answer: 8849,
      guesses: guessRows(8849, [8000, 8900, 8820, 8500, 7000], { 1: 3, 2: 4 }, [2]),
    },
  },
  {
    label: 'Dogrywka · odpowiedź · 30 drużyn, długie pytanie i liczba',
    payload: {
      kind: 'tiebreak-answer',
      quizName,
      text: words(500),
      answer: 123456789012,
      guesses: guessRows(
        123456789012,
        Array.from({ length: 30 }, (_, index) => 123456789012 - 1000 * (index + 1) * (index % 2 ? 1 : -1)),
        { 0: 1, 1: 2, 2: 3 },
        [3],
      ),
    },
  },
]

const baseSamples: Sample[] = [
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
  { label: 'Pytanie tekstowe · 1500 znaków', payload: question(2, words(1500)) },
  {
    label: 'Pytanie z obrazem · 1000 znaków',
    payload: question(1, words(1000), { type: 'image', url: imageUrl }),
  },
  {
    label: 'Pytanie A/B/C z obrazem · 1000 znaków',
    payload: choice(question(1, words(1000), { type: 'image', url: imageUrl }), ['Paryż', 'Londyn', 'Rzym']),
  },
  {
    label: 'Pytanie A/B/C',
    payload: choice(question(2, 'W którym roku ukazał się film „Kevin sam w domu”?'), ['1988', '1990', '1992']),
  },
  {
    label: 'Pytanie A/B/C · długie odpowiedzi',
    payload: choice(question(2, words(200)), [words(200), wide, 'Rzym']),
  },
  {
    label: 'Pytanie A/B/C z obrazem',
    payload: choice(
      question(1, 'Z jakiego filmu pochodzi ten kadr?', { type: 'image', url: imageUrl }),
      ['Kevin sam w domu', 'Grinch: Świąt nie będzie', 'To właśnie miłość'],
    ),
  },
  {
    label: 'Pytanie A/B/C z filmem',
    payload: choice(question(2, 'Kto śpiewa tę piosenkę?', clip('aqz-KE-bpKQ')), ['Mariah Carey', 'Wham!', 'Michael Bublé']),
  },
  {
    label: 'Pytanie A/B/C z obrazem · 500 znaków',
    payload: choice(question(1, words(500), { type: 'image', url: imageUrl }), [words(200), words(200), words(200)]),
  },
  {
    label: 'Pytanie z obrazem · bez treści',
    payload: question(1, '', { type: 'image', url: imageUrl }),
  },
  {
    label: 'Pytanie z filmem · bez treści',
    payload: question(2, '', clip('aqz-KE-bpKQ')),
  },
  {
    label: 'Odpowiedzi · pogrubione fragmenty',
    payload: {
      kind: 'answers',
      quizName,
      round: 1,
      categories: [
        column(1, 'Tradycje świąteczne', [
          ['Co wynalazł Łukasiewicz?', 'Lampa **naftowa**'],
          ['Kto zagrał Grincha (2000)?', '**Jim** Carrey'],
          ...answerRows.slice(2),
        ]),
        column(2, 'Sporty zimowe'),
        column(3, 'Filmy świąteczne'),
      ],
    },
  },
  {
    label: 'Odpowiedzi · pytanie bez treści',
    payload: {
      kind: 'answers',
      quizName,
      round: 1,
      categories: [
        column(1, 'Tradycje świąteczne', answerRows.map(([q, a], index) => [index === 1 ? '' : q, a])),
        column(2, 'Sporty zimowe'),
        column(3, 'Filmy świąteczne'),
      ],
    },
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
    label: 'Odpowiedzi po rundzie 1 · 7 z 15 odsłoniętych',
    payload: {
      kind: 'answers',
      quizName,
      round: 1,
      categories: [
        column(1, 'Tradycje świąteczne'),
        column(2, 'Sporty zimowe'),
        column(3, 'Filmy świąteczne'),
      ].map((category, index) => ({
        ...category,
        items: category.items.map((item, row) =>
          index * 5 + row < 7 ? item : { ...item, answer: null },
        ),
      })),
    },
  },
  ...finalRevealSamples(),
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

export const samples: Sample[] = [...baseSamples, ...extraSamples]
