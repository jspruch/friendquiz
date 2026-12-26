export type Team = { id: string; name: string; color: number }
export type Clip = {
  videoId: string
  start: number | null
  end: number | null
  sound: boolean
  autoplay: boolean
  hideTitle: boolean
  audioOnly?: boolean
}
export type SlideMedia = { type: 'image'; url: string } | { type: 'youtube'; clip: Clip } | null
export type ScoreRow = {
  team: Team
  place: number
  change: number | null
  points: (number | null)[]
  total: number
}
export type FinalRow = { team: Team; place: number; rounds: [number, number, number]; total: number }
export type FinalReveal = { places: number[]; rest: boolean }
export type Guess = {
  team: Team
  guess: number | null
  difference: number | null
  place: number | null
  consolation: boolean
}

export type SlidePayload =
  | { kind: 'lobby'; quizName: string; teams: Team[] | null }
  | { kind: 'category'; quizName: string; position: number; name: string }
  | {
      kind: 'question'
      categoryPosition: number
      categoryName: string
      number: number
      text: string
      media: SlideMedia
      options?: [string, string, string]
    }
  | {
      kind: 'answers'
      quizName: string
      round: 1 | 2 | 3
      categories: {
        position: number
        name: string
        items: { question: string; answer: string | null }[]
      }[]
    }
  | {
      kind: 'scoreboard'
      quizName: string
      round: 1 | 2 | 3
      rows: ScoreRow[]
      page: number
      pages: number
      total: number
    }
  | { kind: 'tiebreak-question'; quizName: string; text: string; media: SlideMedia }
  | { kind: 'tiebreak-answer'; quizName: string; text: string; answer: number; guesses: Guess[] }
  | {
      kind: 'final'
      quizName: string
      rows: FinalRow[]
      page: number
      pages: number
      total: number
      tie?: boolean
      consolation?: Team[]
      reveal?: FinalReveal
    }
