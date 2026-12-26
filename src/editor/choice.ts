import type { ChoiceKey, Question } from './types'

export const CHOICE_KEYS: ChoiceKey[] = ['a', 'b', 'c']

export function choiceLetter(key: ChoiceKey): string {
  return key.toUpperCase()
}

export function optionColumn(key: ChoiceKey): 'option_a' | 'option_b' | 'option_c' {
  return `option_${key}`
}

export function choiceOptions(question: Question): [string, string, string] {
  return [question.option_a, question.option_b, question.option_c]
}

export function correctAnswer(question: Question): string {
  if (question.question_type !== 'choice') return question.answer
  const key = question.correct_option
  if (key === null) return ''
  return `${choiceLetter(key)}. ${question[optionColumn(key)]}`
}
