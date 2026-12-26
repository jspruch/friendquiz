import { expect, test } from 'vitest'
import { correctAnswer } from './choice'
import { makeQuestion } from './test-helpers'

const choice = makeQuestion({
  answer: 'stara odpowiedź',
  question_type: 'choice',
  option_a: 'Paryż',
  option_b: 'Londyn',
  option_c: 'Rzym',
  correct_option: 'c',
})

test('gives the answer of an open question', () => {
  expect(correctAnswer(makeQuestion({ answer: 'Kevin sam w domu' }))).toBe('Kevin sam w domu')
})

test('gives the letter and the text of the correct option', () => {
  expect(correctAnswer(choice)).toBe('C. Rzym')
})

test('gives nothing for an A/B/C question without a correct option', () => {
  expect(correctAnswer({ ...choice, correct_option: null })).toBe('')
})

test('gives the open answer of a question switched back to open', () => {
  expect(correctAnswer({ ...choice, question_type: 'open' })).toBe('stara odpowiedź')
})
