export type StepKey =
  | { kind: 'lobby' }
  | { kind: 'category'; category: number }
  | { kind: 'question'; category: number; question: number }
  | { kind: 'answers'; round: 1 | 2 | 3; shown: number }
  | { kind: 'points'; round: 1 | 2 | 3 }
  | { kind: 'scores'; round: 1 | 2 | 3; page: number }
  | { kind: 'tiebreak'; number: number }
  | { kind: 'tiebreak-guesses'; number: number }
  | { kind: 'tiebreak-answer'; number: number }
  | { kind: 'final'; page: number; stage: FinalStage }

export type FinalStage = 'none' | 1 | 2 | 3 | 'rest' | 'all'

const PATTERNS: [RegExp, (match: RegExpExecArray) => StepKey][] = [
  [/^lobby$/, () => ({ kind: 'lobby' })],
  [/^c(\d)$/, (m) => ({ kind: 'category', category: Number(m[1]) })],
  [/^c(\d)q(\d)$/, (m) => ({ kind: 'question', category: Number(m[1]), question: Number(m[2]) })],
  [
    /^r([123])-answers(?:-(\d+))?$/,
    (m) => ({ kind: 'answers', round: Number(m[1]) as 1 | 2 | 3, shown: m[2] ? Number(m[2]) : 0 }),
  ],
  [/^r([123])-points$/, (m) => ({ kind: 'points', round: Number(m[1]) as 1 | 2 | 3 })],
  [
    /^r([123])-scores(?:-(\d+))?$/,
    (m) => ({ kind: 'scores', round: Number(m[1]) as 1 | 2 | 3, page: m[2] ? Number(m[2]) : 1 }),
  ],
  [/^tb(\d)$/, (m) => ({ kind: 'tiebreak', number: Number(m[1]) })],
  [/^tb(\d)-guesses$/, (m) => ({ kind: 'tiebreak-guesses', number: Number(m[1]) })],
  [/^tb(\d)-answer$/, (m) => ({ kind: 'tiebreak-answer', number: Number(m[1]) })],
  [
    /^final-place-([123])$/,
    (m) => ({ kind: 'final', page: 1, stage: Number(m[1]) as 1 | 2 | 3 }),
  ],
  [/^final-rest$/, () => ({ kind: 'final', page: 1, stage: 'rest' })],
  [
    /^final(?:-(\d+))?$/,
    (m) => {
      const page = m[1] ? Number(m[1]) : 1
      return { kind: 'final', page, stage: page === 1 ? 'none' : 'all' }
    },
  ],
]

export function parseStepKey(key: string): StepKey | null {
  for (const [pattern, build] of PATTERNS) {
    const match = pattern.exec(key)
    if (match) return build(match)
  }
  return null
}
