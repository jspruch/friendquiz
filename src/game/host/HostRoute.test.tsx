import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Session as AuthSession } from '@supabase/supabase-js'
import { createMemoryHistory } from '@tanstack/react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '@/App'
import { AuthProvider } from '@/auth/AuthProvider'
import type { Session } from '@/game/session-types'

const mocks = vi.hoisted(() => ({
  auth: { onAuthStateChange: vi.fn(), signInWithOAuth: vi.fn(), signOut: vi.fn() },
  from: vi.fn(),
  loadSession: vi.fn(),
  updateScreen: vi.fn(),
  finishGame: vi.fn(),
  renameTeams: vi.fn(),
  loadScores: vi.fn(),
  loadGuesses: vi.fn(),
  saveScore: vi.fn(),
  saveGuess: vi.fn(),
}))

vi.mock('@/lib/supabase', () => ({
  supabase: { auth: mocks.auth, from: mocks.from, rpc: vi.fn() },
}))

vi.mock('@/game/session-data', async () => {
  const { queryOptions } = await import('@tanstack/react-query')
  return {
    sessionQuery: (sessionId: string) =>
      queryOptions({ queryKey: ['session', sessionId], queryFn: () => mocks.loadSession(sessionId) }),
    liveSessionQuery: (quizId: string) =>
      queryOptions({ queryKey: ['live-session', quizId], queryFn: async () => null }),
    scoresQuery: (sessionId: string) =>
      queryOptions({ queryKey: ['scores', sessionId], queryFn: () => mocks.loadScores(sessionId) }),
    guessesQuery: (sessionId: string) =>
      queryOptions({ queryKey: ['guesses', sessionId], queryFn: () => mocks.loadGuesses(sessionId) }),
    saveScore: mocks.saveScore,
    saveGuess: mocks.saveGuess,
    updateScreen: mocks.updateScreen,
    finishGame: mocks.finishGame,
    renameTeams: mocks.renameTeams,
    createGame: vi.fn(),
  }
})
vi.mock('@/game/audience/use-audience', () => ({
  useAudience: () => ({ screens: 1, report: null }),
}))
vi.mock('@/game/slides/SlideView', () => ({
  SlideView: ({ payload }: { payload: { kind: string } }) => <div data-testid="slide">{payload.kind}</div>,
}))

const QUIZ_ID = 'abcdef01-1111-4111-8111-111111111111'
const SESSION_ID = 'abcdef01-2222-4222-8222-222222222222'
const user = { id: 'u1', email: 'kuba@example.com', user_metadata: { full_name: 'Jakub K' } }
const authSession = { user } as unknown as AuthSession

function game(overrides: Partial<Session> = {}): Session {
  return {
    id: SESSION_ID,
    quiz_id: QUIZ_ID,
    code: 'ABC234',
    current_slide: 'lobby',
    show_teams: true,
    clip: { playing: false, restarts: 0, volume: 80 },
    status: 'live',
    teams: [{ id: 't1', name: 'Lisy', position: 1 }],
    ...overrides,
  }
}

beforeEach(() => {
  vi.resetAllMocks()
  window.scrollTo = vi.fn()
  Element.prototype.scrollIntoView = vi.fn()
  mocks.loadSession.mockResolvedValue(game())
  mocks.updateScreen.mockResolvedValue(undefined)
  mocks.finishGame.mockResolvedValue(undefined)
  mocks.loadScores.mockResolvedValue(new Map())
  mocks.loadGuesses.mockResolvedValue(new Map())
  mocks.saveScore.mockResolvedValue(undefined)
  mocks.saveGuess.mockResolvedValue(undefined)
  mocks.from.mockImplementation((table: string) => {
    if (table === 'quiz_overview') {
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: () =>
              Promise.resolve({
                data: { id: QUIZ_ID, name: 'Świąteczny Quiz 2026', is_finished: true },
                error: null,
              }),
          }),
        }),
      }
    }
    if (table === 'categories') {
      const rows = Array.from({ length: 9 }, (_, index) => ({
        id: `c${index + 1}`,
        position: index + 1,
        name: `Kategoria ${index + 1}`,
      }))
      return {
        select: () => ({ eq: () => ({ order: () => Promise.resolve({ data: rows, error: null }) }) }),
      }
    }
    if (table === 'questions') {
      return {
        select: () => ({ eq: () => ({ order: () => Promise.resolve({ data: [], error: null }) }) }),
      }
    }
    const chain = {
      select: () => chain,
      eq: () => chain,
      maybeSingle: () => Promise.resolve({ data: { id: 'u1', display_name: 'Kuba' }, error: null }),
    }
    return chain
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

function renderApp(path = `/host/${SESSION_ID}`) {
  mocks.auth.onAuthStateChange.mockImplementation(
    (cb: (event: string, next: AuthSession | null) => void) => {
      cb('INITIAL_SESSION', authSession)
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    },
  )
  const history = createMemoryHistory({ initialEntries: [path] })
  render(
    <AuthProvider>
      <App history={history} />
    </AuthProvider>,
  )
  return { history }
}

test('opens the presenter page for a game in progress', async () => {
  renderApp()
  expect(await screen.findByRole('heading', { name: 'Teraz na ekranie' })).toBeTruthy()
  expect(screen.getByText('Świąteczny Quiz 2026')).toBeTruthy()
  expect(screen.getByText('Kod ekranu: ABC234')).toBeTruthy()
})

test('goes on from the slide the game was left on', async () => {
  mocks.loadSession.mockResolvedValue(game({ current_slide: 'c4' }))
  renderApp()
  const list = within(await screen.findByRole('complementary', { name: 'Slajdy' }))
  expect(list.getByRole('button', { name: /4 · Kategoria 4/ }).getAttribute('aria-current')).toBe('step')
})

test('moves to the slide another tab left the game on when the window gets focus', async () => {
  renderApp()
  const list = within(await screen.findByRole('complementary', { name: 'Slajdy' }))
  expect(list.getByRole('button', { name: /Ekran startowy/ }).getAttribute('aria-current')).toBe('step')
  mocks.loadSession.mockResolvedValue(game({ current_slide: 'c4' }))
  await act(async () => {
    window.dispatchEvent(new Event('focus'))
  })
  await waitFor(() =>
    expect(list.getByRole('button', { name: /4 · Kategoria 4/ }).getAttribute('aria-current')).toBe('step'),
  )
  expect(mocks.updateScreen).not.toHaveBeenCalled()
})

test('keeps the presenter page when a later refresh of the game fails', async () => {
  renderApp()
  expect(await screen.findByRole('heading', { name: 'Teraz na ekranie' })).toBeTruthy()
  mocks.loadSession.mockRejectedValue(new Error('offline'))
  await act(async () => {
    window.dispatchEvent(new Event('focus'))
  })
  await waitFor(() => expect(mocks.loadSession).toHaveBeenCalledTimes(2))
  await new Promise((resolve) => setTimeout(resolve, 30))
  expect(screen.getByRole('heading', { name: 'Teraz na ekranie' })).toBeTruthy()
  expect(screen.queryByText('Nie udało się wczytać danych.')).toBeNull()
})

test('loads the points entered so far and shows them on the points step', async () => {
  mocks.loadSession.mockResolvedValue(game({ current_slide: 'r1-points' }))
  mocks.loadScores.mockResolvedValue(new Map([['t1', new Map([[1, 4]])]]))
  renderApp()
  const cell = (await screen.findByLabelText('Lisy – Kategoria 1')) as HTMLInputElement
  expect(cell.value).toBe('4')
})

test('saves a typed point and shows it on the next scoreboard without a reload', async () => {
  mocks.loadSession.mockResolvedValue(game({ current_slide: 'r3-points' }))
  databaseOf(restOfRound3())
  renderApp()
  await userEvent.type(await screen.findByLabelText('Lisy – Kategoria 7'), '5')
  await userEvent.click(screen.getByRole('button', { name: 'Zapisz i pokaż tabelę wyników →' }))
  await waitFor(() => expect(mocks.saveScore).toHaveBeenCalledWith('t1', 7, 5))
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalled())
  const written = mocks.updateScreen.mock.calls.at(-1)![1]
  expect(written.current_slide).toBe('r3-scores')
  expect(written.screen.rows[0].total).toBe(5)
})

function restOfRound3() {
  return new Map([['t1', new Map([[8, 0], [9, 0]])]])
}

function databaseOf(points: Map<string, Map<number, number>>) {
  mocks.loadScores.mockImplementation(async () => new Map([...points].map(([t, row]) => [t, new Map(row)])))
  mocks.saveScore.mockImplementation(async (teamId: string, category: number, value: number | null) => {
    const row = points.get(teamId) ?? new Map<number, number>()
    if (value === null) row.delete(category)
    else row.set(category, value)
    points.set(teamId, row)
  })
}

test('writes the scoreboard with the point typed just before the next button was clicked', async () => {
  mocks.loadSession.mockResolvedValue(game({ current_slide: 'r3-points' }))
  databaseOf(restOfRound3())
  let finish: () => void = () => {}
  const stored = mocks.saveScore.getMockImplementation()!
  mocks.saveScore.mockImplementation(
    (teamId: string, category: number, value: number | null) =>
      new Promise<void>((done) => {
        finish = () => void stored(teamId, category, value).then(done)
      }),
  )
  renderApp()
  await userEvent.type(await screen.findByLabelText('Lisy – Kategoria 7'), '5')
  await userEvent.click(screen.getByRole('button', { name: /^Następny/ }))
  await waitFor(() => expect(mocks.saveScore).toHaveBeenCalledWith('t1', 7, 5))
  await new Promise((resolve) => setTimeout(resolve, 30))
  expect(mocks.updateScreen).not.toHaveBeenCalled()
  finish()
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(1))
  const written = mocks.updateScreen.mock.calls[0][1]
  expect(written.current_slide).toBe('r3-scores')
  expect(written.screen.rows[0].total).toBe(5)
})

test('stays on the points step when a typed point is invalid and the next button is clicked', async () => {
  mocks.loadSession.mockResolvedValue(game({ current_slide: 'r3-points' }))
  renderApp()
  const cell = await screen.findByLabelText('Lisy – Kategoria 7')
  await userEvent.type(cell, '6')
  await userEvent.click(screen.getByRole('button', { name: /^Następny/ }))
  expect(mocks.updateScreen).not.toHaveBeenCalled()
  expect(mocks.saveScore).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(cell)
})

test('writes the scoreboard with the points another tab saved after this tab loaded', async () => {
  mocks.loadSession.mockResolvedValue(game({ current_slide: 'r3-points' }))
  mocks.loadScores.mockResolvedValue(new Map([['t1', new Map([[7, 0], [8, 0], [9, 0]])]]))
  renderApp()
  await screen.findByLabelText('Lisy – Kategoria 7')
  expect(mocks.loadScores).toHaveBeenCalledTimes(1)
  mocks.loadScores.mockResolvedValue(new Map([['t1', new Map([[7, 5]])]]))
  await userEvent.click(screen.getByRole('button', { name: /^Następny/ }))
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(1))
  expect(mocks.loadScores).toHaveBeenCalledTimes(2)
  expect(mocks.loadGuesses).toHaveBeenCalledTimes(2)
  expect(mocks.updateScreen.mock.calls[0][1].screen.rows[0].total).toBe(5)
})

test('shows the points another tab saved when the window gets focus', async () => {
  mocks.loadSession.mockResolvedValue(game({ current_slide: 'r3-points' }))
  renderApp()
  const cell = (await screen.findByLabelText('Lisy – Kategoria 7')) as HTMLInputElement
  mocks.loadScores.mockResolvedValue(new Map([['t1', new Map([[7, 5]])]]))
  await act(async () => {
    window.dispatchEvent(new Event('focus'))
  })
  await waitFor(() => expect(cell.value).toBe('5'))
})

test('shows the load error when the points cannot be loaded', async () => {
  mocks.loadScores.mockRejectedValue(new Error('offline'))
  renderApp()
  expect(await screen.findByText('Nie udało się wczytać danych.')).toBeTruthy()
})

test('shows the load error when the game cannot be loaded at all', async () => {
  mocks.loadSession.mockRejectedValue(new Error('offline'))
  renderApp()
  expect(await screen.findByText('Nie udało się wczytać danych.')).toBeTruthy()
})

test('sends a game that does not exist to the quiz list', async () => {
  mocks.loadSession.mockResolvedValue(null)
  const { history } = renderApp()
  await waitFor(() => expect(history.location.pathname).toBe('/quizzes'))
})

test('sends a game that has finished to the quiz list', async () => {
  mocks.loadSession.mockResolvedValue(game({ status: 'finished' }))
  const { history } = renderApp()
  await waitFor(() => expect(history.location.pathname).toBe('/quizzes'))
})

test('sends something that is not a game id to the quiz list', async () => {
  const { history } = renderApp('/host/nonsense')
  await waitFor(() => expect(history.location.pathname).toBe('/quizzes'))
  expect(mocks.loadSession).not.toHaveBeenCalled()
})

test('writes the next slide to the game', async () => {
  renderApp()
  await userEvent.click(await screen.findByRole('button', { name: /Następny/ }))
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalled())
  expect(mocks.updateScreen.mock.calls[0][0]).toBe(SESSION_ID)
})

test('ends the game and goes back to the quiz editor', async () => {
  const { history } = renderApp()
  await userEvent.click(await screen.findByRole('button', { name: 'Zakończ grę' }))
  const dialog = await screen.findByRole('alertdialog')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Zakończ grę' }))
  await waitFor(() => expect(history.location.pathname).toBe(`/quizzes/${QUIZ_ID}/edit`))
  expect(mocks.finishGame.mock.calls[0]).toEqual([SESSION_ID])
})

test('shows a way to retry when the game cannot be loaded', async () => {
  mocks.loadSession.mockRejectedValue(new Error('boom'))
  renderApp()
  expect(await screen.findByRole('button', { name: 'Spróbuj ponownie' })).toBeTruthy()
})
