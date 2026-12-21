import { expect, test } from 'vitest'
import { endedGamePayload, teamCount, teamColor, validateTeamName } from './team-names'

test('builds the closing screen of an abandoned game from its teams in order', () => {
  const payload = endedGamePayload('Quiz', [
    { id: 't2', name: 'Wilki', position: 2 },
    { id: 't1', name: 'Lisy', position: 1 },
  ])
  expect(payload).toEqual({
    kind: 'final',
    quizName: 'Quiz',
    rows: [
      { team: { id: 't1', name: 'Lisy', color: 0 }, place: 1, rounds: [0, 0, 0], total: 0 },
      { team: { id: 't2', name: 'Wilki', color: 1 }, place: 1, rounds: [0, 0, 0], total: 0 },
    ],
    page: 1,
    pages: 1,
    total: 2,
  })
})

test.each([
  [0, '0 drużyn'],
  [1, '1 drużyna'],
  [2, '2 drużyny'],
  [4, '4 drużyny'],
  [5, '5 drużyn'],
  [6, '6 drużyn'],
  [12, '12 drużyn'],
  [14, '14 drużyn'],
  [21, '21 drużyn'],
  [22, '22 drużyny'],
  [24, '24 drużyny'],
  [25, '25 drużyn'],
  [32, '32 drużyny'],
  [100, '100 drużyn'],
])('counts %i teams as %s', (count, label) => {
  expect(teamCount(count)).toBe(label)
})

test('accepts a normal name', () => {
  expect(validateTeamName('Quizowe Lisy', [])).toBeNull()
})

test('rejects an empty or whitespace-only name', () => {
  expect(validateTeamName('', [])).toBe('Wpisz nazwę drużyny.')
  expect(validateTeamName('   ', [])).toBe('Wpisz nazwę drużyny.')
  expect(validateTeamName('\u200b', [])).toBe('Wpisz nazwę drużyny.')
})

test('accepts 60 characters and rejects 61', () => {
  expect(validateTeamName('a'.repeat(60), [])).toBeNull()
  expect(validateTeamName('a'.repeat(61), [])).toBe('Nazwa może mieć maksymalnie 60 znaków.')
})

test('counts a character outside the basic plane as one', () => {
  expect(validateTeamName('😀'.repeat(60), [])).toBeNull()
  expect(validateTeamName('😀'.repeat(61), [])).toBe('Nazwa może mieć maksymalnie 60 znaków.')
})

test('does not count the spaces around a long name', () => {
  expect(validateTeamName(`  ${'a'.repeat(60)}  `, [])).toBeNull()
})

test('rejects a name that is already taken, ignoring case and outer spaces', () => {
  expect(validateTeamName('quizowe lisy', ['Quizowe Lisy'])).toBe('Taka drużyna już jest.')
  expect(validateTeamName('  Quizowe Lisy ', ['Quizowe Lisy'])).toBe('Taka drużyna już jest.')
  expect(validateTeamName('ŁÓDŹ', ['łódź'])).toBe('Taka drużyna już jest.')
})

test('accepts a name that only looks similar', () => {
  expect(validateTeamName('Quizowe Lisy 2', ['Quizowe Lisy'])).toBeNull()
})

test('gives a team the colour of its position, repeating after six', () => {
  expect([1, 2, 6, 7, 13].map(teamColor)).toEqual([0, 1, 5, 0, 0])
})
