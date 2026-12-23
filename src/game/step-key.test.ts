import { expect, test } from 'vitest'
import { parseStepKey } from './step-key'

test.each([
  ['lobby', { kind: 'lobby' }],
  ['c4', { kind: 'category', category: 4 }],
  ['c9q5', { kind: 'question', category: 9, question: 5 }],
  ['r2-answers', { kind: 'answers', round: 2, shown: 0 }],
  ['r2-answers-1', { kind: 'answers', round: 2, shown: 1 }],
  ['r3-answers-15', { kind: 'answers', round: 3, shown: 15 }],
  ['r3-points', { kind: 'points', round: 3 }],
  ['r1-scores', { kind: 'scores', round: 1, page: 1 }],
  ['r2-scores-3', { kind: 'scores', round: 2, page: 3 }],
  ['tb2', { kind: 'tiebreak', number: 2 }],
  ['tb1-guesses', { kind: 'tiebreak-guesses', number: 1 }],
  ['tb3-answer', { kind: 'tiebreak-answer', number: 3 }],
  ['final', { kind: 'final', page: 1, stage: 'none' }],
  ['final-place-3', { kind: 'final', page: 1, stage: 3 }],
  ['final-place-1', { kind: 'final', page: 1, stage: 1 }],
  ['final-rest', { kind: 'final', page: 1, stage: 'rest' }],
  ['final-4', { kind: 'final', page: 4, stage: 'all' }],
])('reads the step key %s', (key, expected) => {
  expect(parseStepKey(key)).toEqual(expected)
})

test.each(['', 'nonsense', 'c', 'c10', 'cq1', 'r4-answers', 'r1-scores-', 'tb', 'final-x', 'c1q', 'lobby2', 'xc1'])(
  'does not read %j as a step key',
  (key) => {
    expect(parseStepKey(key)).toBeNull()
  },
)
