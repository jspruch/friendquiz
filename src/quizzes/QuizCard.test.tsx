import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { QuizCard } from './QuizCard'

function setup(overrides: Partial<Parameters<typeof QuizCard>[0]> = {}) {
  const onDelete = vi.fn()
  render(
    <QuizCard
      id="quiz-1"
      name="Świąteczny Quiz 2026"
      editedLabel="2 godz. temu"
      completedQuestions={31}
      isFinished={false}
      openLink={<a href="/quizzes/quiz-1">Otwórz</a>}
      onDelete={onDelete}
      {...overrides}
    />,
  )
  return { onDelete }
}

test('shows the name, the edit time and the progress', () => {
  setup()
  expect(screen.getByRole('heading', { name: 'Świąteczny Quiz 2026' })).toBeTruthy()
  expect(screen.getByText('Edytowano 2 godz. temu')).toBeTruthy()
  expect(screen.getByText('31/48 pytań')).toBeTruthy()
})

test('shows the draft badge while the quiz is unfinished', () => {
  setup()
  expect(screen.getByText('Szkic')).toBeTruthy()
  expect(screen.queryByText('Gotowy')).toBeNull()
})

test('shows the ready badge when the quiz is finished', () => {
  setup({ isFinished: true, completedQuestions: 48 })
  expect(screen.getByText('Gotowy')).toBeTruthy()
  expect(screen.queryByText('Szkic')).toBeNull()
})

test('disables play with a hint while the quiz is unfinished', () => {
  setup()
  const play = screen.getByRole('button', { name: '▶ Graj' }) as HTMLButtonElement
  expect(play.disabled).toBe(true)
  expect(screen.getByText('Uzupełnij wszystkie pytania, aby zagrać.')).toBeTruthy()
  const describedBy = play.getAttribute('aria-describedby') ?? ''
  expect(document.getElementById(describedBy)?.textContent).toBe(
    'Uzupełnij wszystkie pytania, aby zagrać.',
  )
})

test('offers the play link without a hint when the quiz is finished', () => {
  setup({
    isFinished: true,
    completedQuestions: 48,
    playLink: <a href="/quizzes/quiz-1/play">▶ Graj</a>,
  })
  expect(screen.getByRole('link', { name: '▶ Graj' }).getAttribute('href')).toBe(
    '/quizzes/quiz-1/play',
  )
  expect(screen.queryByRole('button', { name: '▶ Graj' })).toBeNull()
  expect(screen.queryByText('Uzupełnij wszystkie pytania, aby zagrać.')).toBeNull()
})

test('does not render the play link while the quiz is unfinished', () => {
  setup({ playLink: <a href="/quizzes/quiz-1/play">▶ Graj</a> })
  expect(screen.queryByRole('link', { name: '▶ Graj' })).toBeNull()
})

test('renders the open link it is given', () => {
  setup()
  expect(screen.getByRole('link', { name: 'Otwórz' }).getAttribute('href')).toBe('/quizzes/quiz-1')
})

test('names the delete button after the quiz and calls onDelete', async () => {
  const user = userEvent.setup()
  const { onDelete } = setup()
  await user.click(screen.getByRole('button', { name: 'Usuń quiz „Świąteczny Quiz 2026”' }))
  expect(onDelete).toHaveBeenCalledTimes(1)
})

test('keeps the same top bar colour for the same id', () => {
  const { container: first } = render(
    <QuizCard id="abc" name="A" editedLabel="x" completedQuestions={0} isFinished={false} openLink={null} onDelete={() => {}} />,
  )
  const { container: second } = render(
    <QuizCard id="abc" name="B" editedLabel="y" completedQuestions={9} isFinished={false} openLink={null} onDelete={() => {}} />,
  )
  expect(first.querySelector('article')?.className).toBe(second.querySelector('article')?.className)
})
