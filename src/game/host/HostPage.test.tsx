import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import type { EditorData } from '@/editor/editor-data'
import type { Guesses, Points } from '@/game/scoring'
import type { AudienceReport } from '@/game/session-types'
import { HostPage } from './HostPage'
import { completePoints, gameData, sessionOf } from './test-data'

function allBut(teamId: string, category: number) {
  const points = completePoints(['t1', 't2'], 0)
  points.get(teamId)!.delete(category)
  return points
}

const mocks = vi.hoisted(() => ({
  updateScreen: vi.fn(),
  finishGame: vi.fn(),
  renameTeams: vi.fn(),
  audience: { screens: 1, report: null as AudienceReport | null },
  createSignedUrl: vi.fn(),
  refreshSession: vi.fn(),
}))

vi.mock('@/game/session-data', () => ({
  updateScreen: mocks.updateScreen,
  finishGame: mocks.finishGame,
  renameTeams: mocks.renameTeams,
}))
vi.mock('@/game/audience/use-audience', () => ({ useAudience: () => mocks.audience }))
vi.mock('@/game/slides/SlideView', () => ({
  SlideView: ({ payload, still }: { payload: { kind: string }; still?: boolean }) => (
    <div data-testid="slide" data-still={String(still)}>
      {payload.kind}
    </div>
  ),
}))
vi.mock('@/lib/supabase', () => ({
  supabase: { storage: { from: () => ({ createSignedUrl: mocks.createSignedUrl }) } },
}))

beforeEach(() => {
  vi.resetAllMocks()
  mocks.updateScreen.mockResolvedValue(undefined)
  mocks.refreshSession.mockResolvedValue(null)
  mocks.finishGame.mockResolvedValue(undefined)
  mocks.renameTeams.mockResolvedValue(undefined)
  mocks.audience = { screens: 1, report: null }
  Element.prototype.scrollIntoView = vi.fn()
})

function editorOf(data = gameData()): EditorData {
  return {
    quiz: { id: 'quiz-1', name: data.quizName, is_finished: true },
    categories: data.categories,
    questions: data.questions,
  }
}

function setup(
  current = 'lobby',
  {
    data = gameData(),
    scores = new Map(),
    guesses = new Map(),
  }: {
    data?: ReturnType<typeof gameData>
    scores?: Points
    guesses?: Guesses
  } = {},
) {
  const onEnded = vi.fn()
  const onTeamsRenamed = vi.fn()
  const onSaveScore = vi.fn().mockResolvedValue(undefined)
  const onSaveGuess = vi.fn().mockResolvedValue(undefined)
  const view = render(
    <HostPage
      session={sessionOf({ current_slide: current })}
      editor={editorOf(data)}
      scores={scores}
      guesses={guesses}
      quizListLink={<a href="/quizzes">Wróć do listy quizów</a>}
      refreshSession={mocks.refreshSession}
      onSaveScore={onSaveScore}
      onSaveGuess={onSaveGuess}
      onEnded={onEnded}
      onTeamsRenamed={onTeamsRenamed}
    />,
  )
  return { onEnded, onTeamsRenamed, onSaveScore, onSaveGuess, ...view }
}

const tiedScores: Points = new Map([
  ['t1', new Map([[7, 5]])],
  ['t2', new Map([[7, 5]])],
])

const lastChange = () => mocks.updateScreen.mock.calls.at(-1)![1]

function withClip() {
  const data = gameData()
  Object.assign(data.questions.find((item) => item.id === 'c3-2')!, {
    media_type: 'youtube',
    youtube_url: 'https://youtu.be/dQw4w9WgXcQ',
    yt_start: 42,
    yt_end: 65,
  })
  return data
}

test('shows where the game is and the slide on the players screen without playing it', async () => {
  setup('c2q3')
  expect(screen.getByRole('heading', { name: 'Teraz na ekranie' })).toBeTruthy()
  expect(await screen.findByTestId('slide')).toBeTruthy()
  expect(screen.getByTestId('slide').getAttribute('data-still')).toBe('true')
  expect(screen.getByText(/slajd \d+ z \d+/)).toBeTruthy()
})

test('says which category and question is on the screen', () => {
  setup('c3q2')
  expect(screen.getByText('Kategoria 3 · Pytanie 2 / 5')).toBeTruthy()
})

test('shows the answer to the presenter only and never writes it', async () => {
  setup('c1q1')
  expect(screen.getByText('Odpowiedź · widzisz tylko ty')).toBeTruthy()
  expect(screen.getByText('Sekret 1.1')).toBeTruthy()
  await userEvent.click(screen.getByRole('button', { name: /Następny/ }))
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalled())
  expect(JSON.stringify(mocks.updateScreen.mock.calls)).not.toContain('Sekret')
})

test('shows the answer to the presenter in regular weight with its marked parts in bold', () => {
  const data = gameData()
  Object.assign(data.questions.find((item) => item.id === 'c1-1')!, { answer: 'Lampa **naftowa**' })
  setup('c1q1', { data })
  const bold = screen.getByText('naftowa')
  expect(bold.tagName).toBe('STRONG')
  expect(bold.parentElement?.textContent).toBe('Lampa naftowa')
  expect(bold.parentElement?.className).not.toContain('font-bold')
})

test('shows no answer card on a slide without an answer', () => {
  setup('c1')
  expect(screen.queryByText('Odpowiedź · widzisz tylko ty')).toBeNull()
})

test('goes to the next slide with the button and then updates the counter', async () => {
  setup('lobby')
  await userEvent.click(screen.getByRole('button', { name: /Następny/ }))
  await waitFor(() => expect(lastChange().current_slide).toBe('c1'))
  await waitFor(() => expect(screen.getByText(/slajd 2 z/)).toBeTruthy())
})

test('goes back with the previous button', async () => {
  setup('c1')
  await userEvent.click(screen.getByRole('button', { name: /Poprzedni/ }))
  await waitFor(() => expect(lastChange().current_slide).toBe('lobby'))
})

test('has no previous step on the first slide', () => {
  setup('lobby')
  expect((screen.getByRole('button', { name: /Poprzedni/ }) as HTMLButtonElement).disabled).toBe(true)
})

test('names the neighbouring steps on the buttons', () => {
  setup('c1q2')
  expect(screen.getByRole('button', { name: /Poprzedni/ }).textContent).toContain('Pytanie 1')
  expect(screen.getByRole('button', { name: /Następny/ }).textContent).toContain('Pytanie 3')
})

test('shortens a long question on the neighbouring step button', () => {
  const data = gameData()
  Object.assign(data.questions.find((item) => item.id === 'c1-3')!, { text: 'Bardzo długie pytanie '.repeat(10) })
  setup('c1q2', { data })
  const subtitle = within(screen.getByRole('button', { name: /Następny/ })).getByText(/^Pytanie 3 · /)
  expect([...subtitle.textContent!].length).toBe(49)
  expect(subtitle.textContent!.endsWith('…')).toBe(true)
})

test.each([
  ['ArrowRight', 'c1'],
  ['PageDown', 'c1'],
])('moves forward with %s', async (key, expected) => {
  setup('lobby')
  fireEvent.keyDown(window, { key })
  await waitFor(() => expect(lastChange().current_slide).toBe(expected))
})

test.each(['ArrowLeft', 'PageUp'])('moves back with %s', async (key) => {
  setup('c1')
  fireEvent.keyDown(window, { key })
  await waitFor(() => expect(lastChange().current_slide).toBe('lobby'))
})

test('ignores the arrow keys while typing in a field', async () => {
  setup('lobby')
  const field = document.createElement('input')
  document.body.append(field)
  fireEvent.keyDown(field, { key: 'ArrowRight' })
  field.remove()
  await new Promise((resolve) => setTimeout(resolve, 30))
  expect(mocks.updateScreen).not.toHaveBeenCalled()
})

test.each(['text', 'search', 'number', 'email'])(
  'ignores the arrow keys while typing in a %s field',
  async (type) => {
    setup('lobby')
    const field = document.createElement('input')
    field.type = type
    document.body.append(field)
    fireEvent.keyDown(field, { key: 'ArrowRight' })
    field.remove()
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(mocks.updateScreen).not.toHaveBeenCalled()
  },
)

test.each(['ArrowRight', 'ArrowLeft', 'PageDown', 'PageUp'])(
  'steers the slides with %s after the volume slider was used',
  async (key) => {
    setup('c1q1')
    const slider = document.createElement('input')
    slider.type = 'range'
    document.body.append(slider)
    slider.focus()
    const notPrevented = fireEvent.keyDown(slider, { key })
    slider.remove()
    expect(notPrevented).toBe(false)
    await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalled())
    expect(lastChange().current_slide).toBe(key === 'ArrowRight' || key === 'PageDown' ? 'c1q2' : 'c1')
  },
)

test('steers the slides while a button has the focus', async () => {
  setup('lobby')
  const button = document.createElement('button')
  document.body.append(button)
  fireEvent.keyDown(button, { key: 'ArrowRight' })
  button.remove()
  await waitFor(() => expect(lastChange().current_slide).toBe('c1'))
})

test('ignores the arrow keys while a dialog is open', async () => {
  setup('lobby')
  await userEvent.click(screen.getByRole('button', { name: 'Zakończ grę' }))
  await screen.findByRole('alertdialog')
  fireEvent.keyDown(window, { key: 'ArrowRight' })
  await new Promise((resolve) => setTimeout(resolve, 30))
  expect(mocks.updateScreen).not.toHaveBeenCalled()
})

test('goes to a slide clicked in the list', async () => {
  setup('c2q1')
  const list = within(screen.getByRole('complementary', { name: 'Slajdy' }))
  await userEvent.click(list.getByRole('button', { name: 'Pytanie 4' }))
  await waitFor(() => expect(lastChange().current_slide).toBe('c2q4'))
})

test('lists the questions of the current category only', () => {
  setup('c2q1')
  expect(screen.getAllByRole('button', { name: /^Pytanie \d$/ })).toHaveLength(5)
})

test('keeps the previous slide and offers a retry when a slide cannot be changed', async () => {
  mocks.updateScreen.mockRejectedValueOnce(new Error('boom'))
  setup('lobby')
  await userEvent.click(screen.getByRole('button', { name: /Następny/ }))
  expect((await screen.findByRole('alert')).textContent).toContain(
    'Nie udało się zmienić slajdu. Spróbuj ponownie.',
  )
  expect(screen.getByText(/slajd 1 z/)).toBeTruthy()
  await userEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }))
  await waitFor(() => expect(screen.getByText(/slajd 2 z/)).toBeTruthy())
  expect(screen.queryByRole('alert')).toBeNull()
})

test('says the game is finished and offers the quiz list when a write is refused as frozen', async () => {
  mocks.updateScreen.mockRejectedValueOnce({ code: '55000', message: 'frozen' })
  setup('lobby')
  await userEvent.click(screen.getByRole('button', { name: /Następny/ }))
  expect((await screen.findByRole('alert')).textContent).toContain('Ta gra jest już zakończona.')
  expect(screen.getByRole('link', { name: 'Wróć do listy quizów' }).getAttribute('href')).toBe('/quizzes')
  expect(screen.queryByRole('button', { name: 'Spróbuj ponownie' })).toBeNull()
  expect((screen.getByRole('button', { name: /Następny/ }) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.keyDown(window, { key: 'ArrowRight' })
  await new Promise((resolve) => setTimeout(resolve, 30))
  expect(mocks.updateScreen).toHaveBeenCalledTimes(1)
})

test('leaves the page when ending a game that has already finished', async () => {
  mocks.finishGame.mockRejectedValueOnce({ code: '55000', message: 'frozen' })
  const { onEnded } = setup('c1')
  await userEvent.click(screen.getByRole('button', { name: 'Zakończ grę' }))
  const dialog = await screen.findByRole('alertdialog')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Zakończ grę' }))
  await waitFor(() => expect(onEnded).toHaveBeenCalledTimes(1))
})

test('shows the clip controls on a question with a clip', async () => {
  setup('c3q2', { data: withClip() })
  expect(await screen.findByText('Sterowanie wideo · YouTube 0:42–1:05')).toBeTruthy()
})

test('shows no clip controls on a question without a clip', () => {
  setup('c3q1')
  expect(screen.queryByText(/Sterowanie wideo/)).toBeNull()
})

test('plays the clip on the players screen', async () => {
  setup('c3q2', { data: withClip() })
  await userEvent.click(await screen.findByRole('button', { name: 'Odtwórz' }))
  await waitFor(() =>
    expect(mocks.updateScreen).toHaveBeenCalledWith('sess-1', {
      clip: { playing: true, restarts: 0, volume: 80 },
    }),
  )
})

test('shows the progress and the sound hint from the players screen', async () => {
  mocks.audience = {
    screens: 1,
    report: { clipStatus: 'ready', elapsed: 7, length: 23, soundUnlocked: false, channelWorks: true },
  }
  setup('c3q2', { data: withClip() })
  expect(await screen.findByText('0:07 / 0:23')).toBeTruthy()
  expect(screen.getByText('Kliknij raz na ekranie graczy, aby włączyć dźwięk.')).toBeTruthy()
})

test('warns when the players screen may not receive changes', () => {
  mocks.audience = {
    screens: 1,
    report: { clipStatus: 'none', elapsed: 0, length: null, soundUnlocked: true, channelWorks: false },
  }
  setup('c1')
  expect(screen.getByText(/Ekran graczy może nie odbierać zmian na żywo\./)).toBeTruthy()
})

test('offers the one-minute countdown only on the tie-breaker question and starts it', async () => {
  setup('c1q1')
  expect(screen.queryByText(/Odliczanie na ekranie/)).toBeNull()
  cleanup()
  setup('tb1')
  expect(screen.getByText('Odliczanie na ekranie · 1:00')).toBeTruthy()
  await userEvent.click(screen.getByRole('button', { name: '▶ Start' }))
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(1))
  expect(typeof lastChange().clip.timer).toBe('number')
  expect(await screen.findByRole('button', { name: '↺ Od nowa' })).toBeTruthy()
})

test('shows the number of connected screens', () => {
  mocks.audience = { screens: 2, report: null }
  setup()
  expect(screen.getByText('● Ekrany graczy połączone: 2')).toBeTruthy()
})

test('offers no way to black out the screen', () => {
  setup('c1')
  expect(screen.queryByRole('button', { name: 'Wygaś ekran' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Pokaż ekran' })).toBeNull()
})

test('shows the points entry for the round on its points step instead of the slide', () => {
  setup('r2-points')
  expect(screen.getByText('Po rundzie 2 z 3')).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Wpisz punkty drużyn' })).toBeTruthy()
  expect(screen.queryByTestId('slide')).toBeNull()
  expect(screen.getByLabelText('Lisy – Kategoria 4')).toBeTruthy()
  expect(screen.getByLabelText('Wilki – Kategoria 6')).toBeTruthy()
})

test('shows the points already entered', () => {
  setup('r1-points', { scores: new Map([['t1', new Map([[1, 4]])]]) })
  expect((screen.getByLabelText('Lisy – Kategoria 1') as HTMLInputElement).value).toBe('4')
  expect((screen.getByLabelText('Wilki – Kategoria 1') as HTMLInputElement).value).toBe('')
})

test('saves a typed point through the save callback after a pause of 3 seconds', async () => {
  const { onSaveScore } = setup('r1-points')
  fireEvent.change(screen.getByLabelText('Lisy – Kategoria 2'), { target: { value: '3' } })
  await new Promise((resolve) => setTimeout(resolve, 2500))
  expect(onSaveScore).not.toHaveBeenCalled()
  await waitFor(() => expect(onSaveScore).toHaveBeenCalledWith('t1', 2, 3), { timeout: 2000 })
})

test('waits for the save and then moves on to the scoreboard and writes it', async () => {
  const { onSaveScore } = setup('r1-points', { scores: allBut('t1', 2) })
  fireEvent.change(screen.getByLabelText('Lisy – Kategoria 2'), { target: { value: '3' } })
  await userEvent.click(screen.getByRole('button', { name: 'Zapisz i pokaż tabelę wyników →' }))
  await waitFor(() => expect(onSaveScore).toHaveBeenCalledWith('t1', 2, 3))
  await waitFor(() => expect(lastChange().current_slide).toBe('r1-scores'))
  expect(lastChange().screen.kind).toBe('scoreboard')
})

test('does not move on from the points while a cell is empty and puts the cursor in it', async () => {
  setup('r1-points', { scores: allBut('t2', 3) })
  await userEvent.click(screen.getByRole('button', { name: 'Zapisz i pokaż tabelę wyników →' }))
  expect(document.activeElement).toBe(screen.getByLabelText('Wilki – Kategoria 3'))
  act(() => (document.activeElement as HTMLElement).blur())
  await userEvent.keyboard('{ArrowRight}')
  await new Promise((resolve) => setTimeout(resolve, 30))
  expect(mocks.updateScreen).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(screen.getByLabelText('Wilki – Kategoria 3'))
  expect(screen.queryByText('uzupełnij')).toBeNull()
  expect(screen.queryByText('Puste pole liczy się jako 0')).toBeNull()
})

test('goes back to the round of the step when its missing points are on another tab', async () => {
  setup('r2-points', { scores: allBut('t1', 5) })
  await userEvent.click(screen.getByRole('tab', { name: 'Runda 1' }))
  expect(screen.getByLabelText('Lisy – Kategoria 1')).toBeTruthy()
  await userEvent.click(screen.getByRole('button', { name: 'Zapisz i pokaż tabelę wyników →' }))
  expect(await screen.findByLabelText('Lisy – Kategoria 5')).toBeTruthy()
  expect(mocks.updateScreen).not.toHaveBeenCalled()
})

test('confirms saved points in the corner toast instead of next to the buttons', async () => {
  setup('r1-points', { scores: allBut('t1', 2) })
  fireEvent.change(screen.getByLabelText('Lisy – Kategoria 2'), { target: { value: '4' } })
  const toast = document.querySelector('[data-save-toast]') as HTMLElement
  await waitFor(() => expect(toast.textContent).toBe('✓ Zapisano wszystkie zmiany'), {
    timeout: 4000,
  })
})

test('does not move on while a typed point is invalid', async () => {
  setup('r1-points')
  fireEvent.change(screen.getByLabelText('Lisy – Kategoria 2'), { target: { value: '6' } })
  await userEvent.click(screen.getByRole('button', { name: 'Zapisz i pokaż tabelę wyników →' }))
  expect(mocks.updateScreen).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(screen.getByLabelText('Lisy – Kategoria 2'))
})

const remoteOf = (slide: string, extra: object = {}) => ({
  current_slide: slide,
  clip: { playing: false, restarts: 0, volume: 80 },
  ...extra,
})

test('waits for a save that is held back when the next button is clicked', async () => {
  const { onSaveScore } = setup('r2-points', { scores: allBut('t1', 4) })
  let finish: () => void = () => {}
  onSaveScore.mockImplementation(() => new Promise<void>((done) => (finish = done)))
  fireEvent.change(screen.getByLabelText('Lisy – Kategoria 4'), { target: { value: '5' } })
  await userEvent.click(screen.getByRole('button', { name: /^Następny/ }))
  await waitFor(() => expect(onSaveScore).toHaveBeenCalledWith('t1', 4, 5))
  await new Promise((resolve) => setTimeout(resolve, 30))
  expect(mocks.updateScreen).not.toHaveBeenCalled()
  finish()
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(1))
  expect(lastChange().current_slide).toBe('r2-scores')
  expect(lastChange().screen.rows[0].total).toBe(5)
})

test('stays on the points step with the failed save when the next button is clicked', async () => {
  const { onSaveScore } = setup('r3-points', { scores: allBut('t1', 7) })
  onSaveScore.mockRejectedValue(new Error('offline'))
  fireEvent.change(screen.getByLabelText('Lisy – Kategoria 7'), { target: { value: '5' } })
  await userEvent.click(screen.getByRole('button', { name: /^Następny/ }))
  await waitFor(() => expect(onSaveScore).toHaveBeenCalled())
  await new Promise((resolve) => setTimeout(resolve, 30))
  expect(mocks.updateScreen).not.toHaveBeenCalled()
  expect(screen.getByRole('heading', { name: 'Wpisz punkty drużyn' })).toBeTruthy()
  expect(screen.getByText(/Nie udało się zapisać/)).toBeTruthy()
})

test('does not move on with the next button while a typed point is invalid', async () => {
  const { onSaveScore } = setup('r3-points')
  fireEvent.change(screen.getByLabelText('Lisy – Kategoria 7'), { target: { value: '6' } })
  await userEvent.click(screen.getByRole('button', { name: /^Następny/ }))
  expect(mocks.updateScreen).not.toHaveBeenCalled()
  expect(onSaveScore).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(screen.getByLabelText('Lisy – Kategoria 7'))
})

test('does not move on with the arrow keys while a typed point is invalid', async () => {
  setup('r3-points')
  const cell = screen.getByLabelText('Lisy – Kategoria 7')
  fireEvent.change(cell, { target: { value: '6' } })
  cell.blur()
  fireEvent.keyDown(window, { key: 'ArrowRight' })
  await new Promise((resolve) => setTimeout(resolve, 30))
  expect(mocks.updateScreen).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(cell)
})

test('does not move on from the slide list while a typed point is invalid', async () => {
  setup('r3-points')
  fireEvent.change(screen.getByLabelText('Lisy – Kategoria 7'), { target: { value: '6' } })
  const list = within(screen.getByRole('complementary', { name: 'Slajdy' }))
  await userEvent.click(list.getAllByRole('button', { name: /Tabela wyników/ })[0])
  expect(mocks.updateScreen).not.toHaveBeenCalled()
})

test('does not move on with the next button while a typed guess is invalid', async () => {
  setup('tb1-guesses', { scores: tiedScores })
  fireEvent.change(screen.getByLabelText('Lisy'), { target: { value: 'abc' } })
  await userEvent.click(screen.getByRole('button', { name: /^Następny/ }))
  expect(mocks.updateScreen).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(screen.getByLabelText('Lisy'))
})

test('writes the scoreboard with the points the database has before it writes a step', async () => {
  setup('r2-points', { scores: completePoints(['t1', 't2'], 0) })
  mocks.refreshSession.mockResolvedValue(
    remoteOf('r2-points', { points: new Map([['t1', new Map([[4, 5]])]]) }),
  )
  await userEvent.click(screen.getByRole('button', { name: /^Następny/ }))
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(1))
  expect(lastChange().screen.rows[0].total).toBe(5)
  expect(lastChange().screen.rows[0].team.id).toBe('t1')
})

test('writes the tie-breaker answer with the guesses the database has before it writes a step', async () => {
  setup('r3-points', { scores: completePoints(['t1', 't2'], 0) })
  mocks.refreshSession.mockResolvedValue(
    remoteOf('r3-points', { guesses: new Map([['t1', new Map([['tb1', 12]])]]) }),
  )
  await userEvent.click(screen.getByRole('button', { name: /^Następny/ }))
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(1))
  expect(lastChange().screen.guesses[0].guess).toBe(12)
})

test('shows the points another tab entered when the window gets focus', async () => {
  setup('r3-points')
  mocks.refreshSession.mockResolvedValue(
    remoteOf('r3-points', { points: new Map([['t1', new Map([[7, 4]])]]) }),
  )
  await act(async () => {
    window.dispatchEvent(new Event('focus'))
  })
  await waitFor(() =>
    expect((screen.getByLabelText('Lisy – Kategoria 7') as HTMLInputElement).value).toBe('4'),
  )
})

test('writes the scoreboard on the screen again when another tab changed the points behind it', async () => {
  setup('r1-scores')
  await waitFor(() => expect(screen.getByTestId('slide').textContent).toBe('scoreboard'))
  mocks.refreshSession.mockResolvedValue(
    remoteOf('r1-scores', { points: new Map([['t2', new Map([[1, 5]])]]) }),
  )
  await act(async () => {
    window.dispatchEvent(new Event('focus'))
  })
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(1))
  expect(lastChange().current_slide).toBe('r1-scores')
  expect(lastChange().screen.rows[0].team.id).toBe('t2')
})

async function finishFromAnotherTab() {
  mocks.updateScreen.mockRejectedValueOnce({ code: '55000', message: 'frozen' })
  await userEvent.click(screen.getByRole('button', { name: 'Drużyny' }))
  const field = await screen.findByLabelText('Nazwa drużyny 2')
  await userEvent.type(field, ' 2')
  await userEvent.click(screen.getByRole('button', { name: 'Zapisz nazwy' }))
  expect(await screen.findByText('Ta gra jest już zakończona.')).toBeTruthy()
}

test('shows the points read only and saves nothing once the game is finished', async () => {
  const { onSaveScore } = setup('r3-points')
  await finishFromAnotherTab()
  const cell = screen.getByLabelText('Lisy – Kategoria 7') as HTMLInputElement
  expect(cell.readOnly).toBe(true)
  fireEvent.change(cell, { target: { value: '5' } })
  await new Promise((resolve) => setTimeout(resolve, 600))
  expect(onSaveScore).not.toHaveBeenCalled()
  expect(cell.value).toBe('')
  const show = screen.getByRole('button', { name: 'Zapisz i pokaż odpowiedź na dogrywkę →' })
  expect((show as HTMLButtonElement).disabled).toBe(true)
})

test('shows the guesses read only and saves nothing once the game is finished', async () => {
  const { onSaveGuess } = setup('r3-points', { scores: tiedScores })
  await finishFromAnotherTab()
  const field = screen.getByLabelText('Lisy') as HTMLInputElement
  expect(field.readOnly).toBe(true)
  fireEvent.change(field, { target: { value: '12' } })
  await new Promise((resolve) => setTimeout(resolve, 600))
  expect(onSaveGuess).not.toHaveBeenCalled()
  expect(field.value).toBe('')
})

test('does not save a point that was waiting when the game turned out to be finished', async () => {
  const { onSaveScore } = setup('r3-points')
  fireEvent.change(screen.getByLabelText('Lisy – Kategoria 7'), { target: { value: '5' } })
  await finishFromAnotherTab()
  await new Promise((resolve) => setTimeout(resolve, 600))
  expect(onSaveScore).not.toHaveBeenCalled()
})

test('switches the round of the entry without writing a slide', async () => {
  setup('r3-points')
  await userEvent.click(screen.getByRole('tab', { name: 'Runda 1' }))
  expect(screen.getByText('Po rundzie 1 z 3')).toBeTruthy()
  expect(screen.getByLabelText('Lisy – Kategoria 1')).toBeTruthy()
  expect(mocks.updateScreen).not.toHaveBeenCalled()
})

test('goes back to the answers of the round with every answer shown', async () => {
  setup('r2-points')
  await userEvent.click(screen.getByRole('button', { name: '← Wróć do odpowiedzi' }))
  await waitFor(() => expect(lastChange().current_slide).toBe('r2-answers-15'))
})

test('counts the answers slide once in the header and lists it once while answers are revealed', () => {
  setup('r1-answers-7')
  const list = screen.getByRole('complementary', { name: 'Slajdy' })
  const current = list.querySelector('[aria-current="step"]')
  expect(current?.textContent).toBe('Odpowiedzi · kategorie 1–3')
  expect(list.textContent).not.toContain('7 / 15')
  expect(screen.getByText(/slajd \d+ z \d+/).textContent).toBe('● NA ŻYWO · slajd 20 z 66')
})

test('shows the full question whose answer the next press reveals', () => {
  setup('r1-answers-7')
  const next = screen.getByRole('region', { name: 'Następna odpowiedź' })
  expect(next.textContent).toBe('Następna odpowiedź · kategoria 2 · pytanie 3Pytanie 2.3')
})

test('shows the first question before any answer of the round is revealed', () => {
  setup('r2-answers')
  const next = screen.getByRole('region', { name: 'Następna odpowiedź' })
  expect(next.textContent).toContain('kategoria 4 · pytanie 1')
  expect(next.textContent).toContain('Pytanie 4.1')
})

test('shows no next question once every answer of the round is revealed', () => {
  setup('r1-answers-15')
  expect(screen.queryByRole('region', { name: 'Następna odpowiedź' })).toBeNull()
})

test('shows no next question outside the answers slides', () => {
  setup('c1q1')
  expect(screen.queryByRole('region', { name: 'Następna odpowiedź' })).toBeNull()
})

test('says the next question has no text when it has only media', () => {
  const data = gameData()
  Object.assign(data.questions.find((item) => item.id === 'c1-1')!, {
    text: '',
    media_type: 'image',
    image_path: 'u/q.png',
  })
  setup('r1-answers', { data })
  expect(screen.getByRole('region', { name: 'Następna odpowiedź' }).textContent).toContain('Bez treści')
})

test('shows the guesses of every team under the points of round 3', () => {
  const teams = [
    { id: 't1', name: 'Lisy', position: 1 },
    { id: 't2', name: 'Wilki', position: 2 },
    { id: 't3', name: 'Sowy', position: 3 },
  ]
  const scores: Points = new Map([
    ['t1', new Map([[7, 5]])],
    ['t2', new Map([[7, 5]])],
    ['t3', new Map([[7, 1]])],
  ])
  render(
    <HostPage
      session={sessionOf({ current_slide: 'r3-points', teams })}
      editor={editorOf()}
      scores={scores}
      guesses={new Map()}
      quizListLink={<a href="/quizzes">x</a>}
      refreshSession={mocks.refreshSession}
      onSaveScore={vi.fn()}
      onSaveGuess={vi.fn()}
      onEnded={vi.fn()}
      onTeamsRenamed={vi.fn()}
    />,
  )
  expect(screen.getByRole('heading', { name: 'Wpisz punkty drużyn' })).toBeTruthy()
  expect(screen.getByLabelText('Lisy – Kategoria 7')).toBeTruthy()
  expect(screen.getByRole('heading', { level: 2, name: 'Odpowiedzi drużyn · dogrywka' })).toBeTruthy()
  expect(screen.getByLabelText('Lisy')).toBeTruthy()
  expect(screen.getByLabelText('Wilki')).toBeTruthy()
  expect(screen.getByLabelText('Sowy')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Zapisz i pokaż odpowiedź na dogrywkę →' })).toBeTruthy()
})

test('has no guesses on the points of rounds 1 and 2', () => {
  setup('r2-points')
  expect(screen.queryByRole('heading', { name: 'Odpowiedzi drużyn · dogrywka' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Zapisz i pokaż tabelę wyników →' })).toBeTruthy()
})

test('saves a guess with the question it belongs to and moves on to the answer slide', async () => {
  const { onSaveGuess } = setup('r3-points', { scores: completePoints(['t1', 't2'], 0) })
  fireEvent.change(screen.getByLabelText('Lisy'), { target: { value: '12' } })
  await userEvent.click(screen.getByRole('button', { name: 'Zapisz i pokaż odpowiedź na dogrywkę →' }))
  await waitFor(() => expect(onSaveGuess).toHaveBeenCalledWith('t1', 'tb1', 12))
  await waitFor(() => expect(lastChange().current_slide).toBe('tb1-answer'))
  expect(lastChange().screen.kind).toBe('tiebreak-answer')
})

test('shows the real scoreboard on the screen', async () => {
  setup('r1-scores', { scores: new Map([['t2', new Map([[1, 5]])]]) })
  await waitFor(() => expect(screen.getByTestId('slide').textContent).toBe('scoreboard'))
})

test('says that a tie could not be settled on the final results', async () => {
  const guesses: Guesses = new Map([
    ['t1', new Map([['tb1', 5]])],
    ['t2', new Map([['tb1', 15]])],
  ])
  setup('final', { scores: tiedScores, guesses })
  expect(await screen.findByText('Remis bez rozstrzygnięcia – drużyny dzielą miejsce.')).toBeTruthy()
})

test('does not mention an unsettled tie when there is none', () => {
  setup('final')
  expect(screen.queryByText('Remis bez rozstrzygnięcia – drużyny dzielą miejsce.')).toBeNull()
})

test('opens the players window with the code', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  setup()
  await userEvent.click(screen.getByRole('button', { name: 'Otwórz okno dla graczy' }))
  expect(open).toHaveBeenCalledWith('/screen/ABC234', '_blank')
  expect(screen.getByText('Kod ekranu: ABC234')).toBeTruthy()
})

test('copies the link to the players screen when the code is clicked', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  setup()
  await userEvent.click(screen.getByText('Kod ekranu: ABC234'))
  expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/screen/ABC234`)
  expect(await screen.findByText('Skopiowano link')).toBeTruthy()
})

test('ends the game after a confirmation', async () => {
  const { onEnded } = setup('c1')
  await userEvent.click(screen.getByRole('button', { name: 'Zakończ grę' }))
  const dialog = await screen.findByRole('alertdialog')
  expect(mocks.finishGame).not.toHaveBeenCalled()
  await userEvent.click(within(dialog).getByRole('button', { name: 'Zakończ grę' }))
  await waitFor(() => expect(onEnded).toHaveBeenCalledTimes(1))
  expect(mocks.finishGame).toHaveBeenCalledTimes(1)
  expect(mocks.finishGame.mock.calls[0]).toEqual(['sess-1'])
})

test('keeps the whole final results on the screen when the game ends before the podium is revealed', async () => {
  const { onEnded } = setup('final')
  await userEvent.click(screen.getByRole('button', { name: 'Zakończ grę' }))
  const dialog = await screen.findByRole('alertdialog')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Zakończ grę' }))
  await waitFor(() => expect(onEnded).toHaveBeenCalledTimes(1))
  const [id, payload] = mocks.finishGame.mock.calls[0]
  expect(id).toBe('sess-1')
  expect(payload.kind).toBe('final')
  expect(payload.rows.map((row: { team: { name: string } }) => row.team.name)).toEqual(['Lisy', 'Wilki'])
  expect('reveal' in payload).toBe(false)
})

test('shows the final results once in the slide list while the podium is revealed', () => {
  setup('final-place-1')
  const list = screen.getByRole('complementary', { name: 'Slajdy' })
  expect(list.querySelector('[aria-current="step"]')?.textContent).toBe('Wyniki końcowe')
  expect(list.textContent).not.toContain('1. miejsce')
})

test('writes no final results when the game ends on another slide', async () => {
  setup('r1-scores')
  await userEvent.click(screen.getByRole('button', { name: 'Zakończ grę' }))
  const dialog = await screen.findByRole('alertdialog')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Zakończ grę' }))
  await waitFor(() => expect(mocks.finishGame).toHaveBeenCalledTimes(1))
  expect(mocks.finishGame.mock.calls[0]).toEqual(['sess-1'])
})

test('does not end the game when the confirmation is cancelled', async () => {
  const { onEnded } = setup('c1')
  await userEvent.click(screen.getByRole('button', { name: 'Zakończ grę' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Anuluj' }))
  expect(mocks.finishGame).not.toHaveBeenCalled()
  expect(onEnded).not.toHaveBeenCalled()
})

test('renames teams and writes the lobby slide again with the new names', async () => {
  const { onTeamsRenamed } = setup('lobby')
  await userEvent.click(screen.getByRole('button', { name: 'Drużyny' }))
  const field = await screen.findByLabelText('Nazwa drużyny 1')
  await userEvent.clear(field)
  await userEvent.type(field, 'Lisy Nowe')
  await userEvent.click(screen.getByRole('button', { name: 'Zapisz nazwy' }))
  await waitFor(() => expect(mocks.renameTeams).toHaveBeenCalledWith([{ id: 't1', name: 'Lisy Nowe' }]))
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalled())
  expect(lastChange().current_slide).toBe('lobby')
  expect(lastChange().screen.teams[0].name).toBe('Lisy Nowe')
  expect('clip' in lastChange()).toBe(false)
  expect(onTeamsRenamed).toHaveBeenCalledWith([{ id: 't1', name: 'Lisy Nowe' }])
})
