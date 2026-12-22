import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import type { EditorData } from '@/editor/editor-data'
import type { AudienceReport } from '@/game/session-types'
import { HostPage } from './HostPage'
import { gameData, sessionOf } from './test-data'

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
  { data = gameData(), blackout = false }: { data?: ReturnType<typeof gameData>; blackout?: boolean } = {},
) {
  const onEnded = vi.fn()
  const onTeamsRenamed = vi.fn()
  const view = render(
    <HostPage
      session={sessionOf({ current_slide: current, blackout })}
      editor={editorOf(data)}
      quizListLink={<a href="/quizzes">Wróć do listy quizów</a>}
      refreshSession={mocks.refreshSession}
      onEnded={onEnded}
      onTeamsRenamed={onTeamsRenamed}
    />,
  )
  return { onEnded, onTeamsRenamed, ...view }
}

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
  expect(screen.getByRole('status').textContent).toContain('Ekran graczy może nie odbierać zmian na żywo.')
})

test('shows the number of connected screens', () => {
  mocks.audience = { screens: 2, report: null }
  setup()
  expect(screen.getByText('● Ekrany graczy połączone: 2')).toBeTruthy()
})

test('puts the screen out and back on', async () => {
  setup('c1')
  await userEvent.click(screen.getByRole('button', { name: 'Wygaś ekran' }))
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledWith('sess-1', { blackout: true }))
  expect(await screen.findByRole('button', { name: 'Pokaż ekran' })).toBeTruthy()
})

test('starts with the screen out when the game was left that way', () => {
  setup('c1', { blackout: true })
  expect(screen.getByRole('button', { name: 'Pokaż ekran' })).toBeTruthy()
})

test('says that points come in the next version on the points step', () => {
  setup('r1-points')
  expect(screen.getByText('Punkty wpiszesz tu w następnej wersji.')).toBeTruthy()
})

test('opens the players window with the code', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  setup()
  await userEvent.click(screen.getByRole('button', { name: 'Otwórz okno dla graczy' }))
  expect(open).toHaveBeenCalledWith('/screen/ABC234', '_blank')
  expect(screen.getByText('Kod ekranu: ABC234')).toBeTruthy()
})

test('copies the link to the players screen', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  setup()
  await userEvent.click(screen.getByRole('button', { name: 'Kopiuj link' }))
  expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/screen/ABC234`)
  expect(await screen.findByRole('button', { name: 'Skopiowano' })).toBeTruthy()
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

test('keeps the final results on the screen when the game ends on them', async () => {
  const { onEnded } = setup('final')
  await userEvent.click(screen.getByRole('button', { name: 'Zakończ grę' }))
  const dialog = await screen.findByRole('alertdialog')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Zakończ grę' }))
  await waitFor(() => expect(onEnded).toHaveBeenCalledTimes(1))
  const [id, payload] = mocks.finishGame.mock.calls[0]
  expect(id).toBe('sess-1')
  expect(payload.kind).toBe('final')
  expect(payload.rows.map((row: { team: { name: string } }) => row.team.name)).toEqual(['Lisy', 'Wilki'])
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
