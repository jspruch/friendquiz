import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { TeamsPage } from './TeamsPage'

type Props = Parameters<typeof TeamsPage>[0]

function setup(overrides: Partial<Props> = {}) {
  const onStart = vi.fn<Props['onStart']>().mockResolvedValue(undefined)
  const onResume = vi.fn()
  const onRestart = vi.fn<Props['onRestart']>().mockResolvedValue(undefined)
  render(
    <TeamsPage
      quizName="Świąteczny Quiz 2026"
      editorLink={<a href="/edit">Wróć do edytora</a>}
      live={false}
      onStart={onStart}
      onResume={onResume}
      onRestart={onRestart}
      {...overrides}
    />,
  )
  return { onStart, onResume, onRestart }
}

async function add(name: string) {
  const field = screen.getByLabelText('Nowa drużyna')
  await userEvent.type(field, name)
  await userEvent.click(screen.getByRole('button', { name: '+ Dodaj' }))
}

function names() {
  return screen
    .queryAllByLabelText(/^Nazwa drużyny \d+$/)
    .map((input) => (input as HTMLInputElement).value)
}

test('shows the quiz name and the step', () => {
  setup()
  expect(screen.getByText('Świąteczny Quiz 2026')).toBeTruthy()
  expect(screen.getByRole('heading', { level: 1, name: 'Kto dziś gra?' })).toBeTruthy()
  expect(screen.getByText('Drużyny → Gra', { exact: false })).toBeTruthy()
})

test('adds a team with the button and clears the field', async () => {
  setup()
  await add('Quizowe Lisy')
  expect(names()).toEqual(['Quizowe Lisy'])
  expect((screen.getByLabelText('Nowa drużyna') as HTMLInputElement).value).toBe('')
})

test('adds a team with Enter', async () => {
  setup()
  await userEvent.type(screen.getByLabelText('Nowa drużyna'), 'Mądre Głowy{Enter}')
  expect(names()).toEqual(['Mądre Głowy'])
})

test('trims the name it adds', async () => {
  setup()
  await add('   Nocne Marki  ')
  expect(names()).toEqual(['Nocne Marki'])
})

test('renames a team in the list', async () => {
  setup()
  await add('Lisy')
  const field = screen.getByLabelText('Nazwa drużyny 1')
  await userEvent.clear(field)
  await userEvent.type(field, 'Wilki')
  expect(names()).toEqual(['Wilki'])
})

test('removes a team and renumbers the rest', async () => {
  setup()
  await add('Lisy')
  await add('Wilki')
  await add('Sowy')
  await userEvent.click(screen.getAllByRole('button', { name: 'Usuń drużynę' })[1])
  expect(names()).toEqual(['Lisy', 'Sowy'])
  expect(screen.getByLabelText('Nazwa drużyny 2')).toBeTruthy()
})

test('counts the teams with the right plural', async () => {
  setup()
  expect(screen.getByText('0 drużyn', { exact: false })).toBeTruthy()
  await add('A')
  expect(screen.getByText('1 drużyna', { exact: false })).toBeTruthy()
  await add('B')
  expect(screen.getByText('2 drużyny', { exact: false })).toBeTruthy()
  for (const name of ['C', 'D', 'E']) await add(name)
  expect(screen.getByText('5 drużyn', { exact: false })).toBeTruthy()
  expect(screen.getByText('nazwy można zmienić w trakcie gry', { exact: false })).toBeTruthy()
})

test('asks for a name when the new one is blank', async () => {
  setup()
  await userEvent.type(screen.getByLabelText('Nowa drużyna'), '   ')
  await userEvent.click(screen.getByRole('button', { name: '+ Dodaj' }))
  expect((await screen.findByRole('alert')).textContent).toBe('Wpisz nazwę drużyny.')
  expect(names()).toEqual([])
})

test('refuses a name longer than 60 characters', async () => {
  setup()
  await add('a'.repeat(61))
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Nazwa może mieć maksymalnie 60 znaków.',
  )
  expect(names()).toEqual([])
})

test('refuses a repeated name ignoring case and outer spaces', async () => {
  setup()
  await add('Quizowe Lisy')
  await add('  quizowe lisy ')
  expect((await screen.findByRole('alert')).textContent).toBe('Taka drużyna już jest.')
  expect(names()).toEqual(['Quizowe Lisy'])
})

test('keeps what was typed when the name is refused', async () => {
  setup()
  await add('Lisy')
  await add('LISY')
  expect((screen.getByLabelText('Nowa drużyna') as HTMLInputElement).value).toBe('LISY')
})

test('clears the message once the new name is edited', async () => {
  setup()
  await add('   ')
  await screen.findByRole('alert')
  await userEvent.type(screen.getByLabelText('Nowa drużyna'), 'x')
  expect(screen.queryByRole('alert')).toBeNull()
})

test('does not add the same name twice when two events arrive before a re-render', async () => {
  setup()
  const field = screen.getByLabelText('Nowa drużyna') as HTMLInputElement
  await userEvent.type(field, 'Lisy')
  const button = screen.getByRole('button', { name: '+ Dodaj' })
  button.click()
  button.click()
  await waitFor(() => expect(names()).toEqual(['Lisy']))
})

test('asks for at least one team before starting', async () => {
  const { onStart } = setup()
  await userEvent.click(screen.getByRole('button', { name: '▶ Rozpocznij grę' }))
  expect((await screen.findByRole('alert')).textContent).toBe('Dodaj co najmniej jedną drużynę.')
  expect(onStart).not.toHaveBeenCalled()
})

test('starts the game with the names in order and the lobby setting', async () => {
  const { onStart } = setup()
  await add('Lisy')
  await add('Wilki')
  await userEvent.click(screen.getByRole('button', { name: '▶ Rozpocznij grę' }))
  expect(onStart).toHaveBeenCalledWith(['Lisy', 'Wilki'], true)
})

test('starts with the teams hidden on the lobby screen when unchecked', async () => {
  const { onStart } = setup()
  await add('Lisy')
  await userEvent.click(screen.getByLabelText('Pokaż drużyny na ekranie startowym'))
  await userEvent.click(screen.getByRole('button', { name: '▶ Rozpocznij grę' }))
  expect(onStart).toHaveBeenCalledWith(['Lisy'], false)
})

test('adds the name still typed in the new team field when starting', async () => {
  const { onStart } = setup()
  await add('Lisy')
  await userEvent.type(screen.getByLabelText('Nowa drużyna'), '  Wilki ')
  await userEvent.click(screen.getByRole('button', { name: '▶ Rozpocznij grę' }))
  expect(onStart).toHaveBeenCalledWith(['Lisy', 'Wilki'], true)
})

test('starts with only the typed name when the list is empty', async () => {
  const { onStart } = setup()
  await userEvent.type(screen.getByLabelText('Nowa drużyna'), 'Lisy')
  await userEvent.click(screen.getByRole('button', { name: '▶ Rozpocznij grę' }))
  expect(onStart).toHaveBeenCalledWith(['Lisy'], true)
})

test('does not start when the name still typed is a repeat', async () => {
  const { onStart } = setup()
  await add('Lisy')
  await userEvent.type(screen.getByLabelText('Nowa drużyna'), 'lisy')
  await userEvent.click(screen.getByRole('button', { name: '▶ Rozpocznij grę' }))
  expect((await screen.findByRole('alert')).textContent).toBe('Taka drużyna już jest.')
  expect(onStart).not.toHaveBeenCalled()
})

test('does not start while a renamed team is blank, too long or repeated', async () => {
  const { onStart } = setup()
  await add('Lisy')
  await add('Wilki')
  const second = screen.getByLabelText('Nazwa drużyny 2')
  await userEvent.clear(second)
  await userEvent.type(second, 'LISY')
  await userEvent.click(screen.getByRole('button', { name: '▶ Rozpocznij grę' }))
  expect(await screen.findByText('Taka drużyna już jest.')).toBeTruthy()
  expect(second.getAttribute('aria-invalid')).toBe('true')
  await userEvent.clear(second)
  expect(await screen.findByText('Wpisz nazwę drużyny.')).toBeTruthy()
  await userEvent.type(second, 'a'.repeat(61))
  expect(await screen.findByText('Nazwa może mieć maksymalnie 60 znaków.')).toBeTruthy()
  expect(onStart).not.toHaveBeenCalled()
})

test('starts the trimmed names', async () => {
  const { onStart } = setup()
  await add('Lisy')
  const field = screen.getByLabelText('Nazwa drużyny 1')
  await userEvent.type(field, '  ')
  await userEvent.click(screen.getByRole('button', { name: '▶ Rozpocznij grę' }))
  expect(onStart).toHaveBeenCalledWith(['Lisy'], true)
})

test('starts one game on a double click', async () => {
  let finish: () => void = () => {}
  const onStart = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)))
  setup({ onStart })
  await add('Lisy')
  const button = screen.getByRole('button', { name: '▶ Rozpocznij grę' })
  button.click()
  button.click()
  expect(onStart).toHaveBeenCalledTimes(1)
  finish()
})

test('keeps the names and shows a message when starting fails', async () => {
  const onStart = vi.fn().mockRejectedValue(new Error('boom'))
  setup({ onStart })
  await add('Lisy')
  await add('Wilki')
  await userEvent.click(screen.getByRole('button', { name: '▶ Rozpocznij grę' }))
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Nie udało się rozpocząć gry. Spróbuj ponownie.',
  )
  expect(names()).toEqual(['Lisy', 'Wilki'])
})

test('allows trying again after a failure', async () => {
  const onStart = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(undefined)
  setup({ onStart })
  await add('Lisy')
  await userEvent.click(screen.getByRole('button', { name: '▶ Rozpocznij grę' }))
  await screen.findByRole('alert')
  await userEvent.click(screen.getByRole('button', { name: '▶ Rozpocznij grę' }))
  await waitFor(() => expect(onStart).toHaveBeenCalledTimes(2))
  expect(screen.queryByRole('alert')).toBeNull()
})

test('renders the link back to the editor', () => {
  setup()
  expect(screen.getByRole('link', { name: 'Wróć do edytora' }).getAttribute('href')).toBe('/edit')
})

test('offers to go back to a game in progress instead of the list', () => {
  const { onResume } = setup({ live: true })
  expect(screen.getByText('Ten quiz ma trwającą grę.')).toBeTruthy()
  expect(screen.queryByLabelText('Nowa drużyna')).toBeNull()
  screen.getByRole('button', { name: 'Wróć do gry' }).click()
  expect(onResume).toHaveBeenCalledTimes(1)
})

test('finishes the old game first and then shows the list', async () => {
  const { rerender } = renderLive()
  await userEvent.click(screen.getByRole('button', { name: 'Zacznij od nowa' }))
  rerender(false)
  expect(await screen.findByLabelText('Nowa drużyna')).toBeTruthy()
  expect(screen.queryByText('Ten quiz ma trwającą grę.')).toBeNull()
})

function renderLive() {
  const onRestart = vi.fn().mockResolvedValue(undefined)
  const view = render(
    <TeamsPage
      quizName="Q"
      editorLink={null}
      live
      onStart={vi.fn()}
      onResume={vi.fn()}
      onRestart={onRestart}
    />,
  )
  return {
    onRestart,
    rerender: (live: boolean) =>
      view.rerender(
        <TeamsPage
          quizName="Q"
          editorLink={null}
          live={live}
          onStart={vi.fn()}
          onResume={vi.fn()}
          onRestart={onRestart}
        />,
      ),
  }
}

test('does not finish the old game twice on a double click', async () => {
  let finish: () => void = () => {}
  const onRestart = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)))
  setup({ live: true, onRestart })
  const button = screen.getByRole('button', { name: 'Zacznij od nowa' })
  button.click()
  button.click()
  expect(onRestart).toHaveBeenCalledTimes(1)
  finish()
})

test('shows a message and allows retrying when finishing the old game fails', async () => {
  const onRestart = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(undefined)
  setup({ live: true, onRestart })
  await userEvent.click(screen.getByRole('button', { name: 'Zacznij od nowa' }))
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Nie udało się rozpocząć gry. Spróbuj ponownie.',
  )
  await userEvent.click(screen.getByRole('button', { name: 'Zacznij od nowa' }))
  await waitFor(() => expect(onRestart).toHaveBeenCalledTimes(2))
})
