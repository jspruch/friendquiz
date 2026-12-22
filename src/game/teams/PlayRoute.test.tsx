import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Session as AuthSession } from '@supabase/supabase-js'
import { createMemoryHistory } from '@tanstack/react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '@/App'
import { AuthProvider } from '@/auth/AuthProvider'
import type { Session } from '@/game/session-types'

const mocks = vi.hoisted(() => ({
  LiveGameExistsError: class LiveGameExistsError extends Error {},
  state: { finished: true, exists: true },
  auth: { onAuthStateChange: vi.fn(), signInWithOAuth: vi.fn(), signOut: vi.fn() },
  from: vi.fn(),
  live: vi.fn(),
  createGame: vi.fn(),
  finishGame: vi.fn(),
}))

vi.mock('@/lib/supabase', () => ({
  supabase: { auth: mocks.auth, from: mocks.from, rpc: vi.fn() },
}))

vi.mock('@/game/session-data', async () => {
  const { queryOptions } = await import('@tanstack/react-query')
  return {
    liveSessionQuery: (quizId: string) =>
      queryOptions({ queryKey: ['live-session', quizId], queryFn: () => mocks.live() }),
    sessionQuery: (sessionId: string) =>
      queryOptions({ queryKey: ['session', sessionId], queryFn: () => null }),
    createGame: mocks.createGame,
    finishGame: mocks.finishGame,
    LiveGameExistsError: mocks.LiveGameExistsError,
  }
})

const QUIZ_ID = 'abcdef01-1111-4111-8111-111111111111'
const SESSION_ID = 'sess-1'
const user = { id: 'u1', email: 'kuba@example.com', user_metadata: { full_name: 'Jakub K' } }
const authSession = { user } as unknown as AuthSession

function game(overrides: Partial<Session> = {}): Session {
  return {
    id: SESSION_ID,
    quiz_id: QUIZ_ID,
    code: 'ABC234',
    current_slide: 'lobby',
    show_teams: true,
    blackout: false,
    clip: { playing: false, restarts: 0, volume: 80 },
    status: 'live',
    teams: [
      { id: 't1', name: 'Lisy', position: 1 },
      { id: 't2', name: 'Wilki', position: 2 },
    ],
    ...overrides,
  }
}

beforeEach(() => {
  vi.resetAllMocks()
  window.scrollTo = vi.fn()
  mocks.state.finished = true
  mocks.state.exists = true
  mocks.live.mockResolvedValue(null)
  mocks.createGame.mockResolvedValue(game())
  mocks.finishGame.mockResolvedValue(undefined)
  mocks.from.mockImplementation((table: string) => {
    if (table === 'quiz_overview') {
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: () =>
              Promise.resolve({
                data: mocks.state.exists
                  ? { id: QUIZ_ID, name: 'Świąteczny Quiz 2026', is_finished: mocks.state.finished }
                  : null,
                error: null,
              }),
          }),
        }),
      }
    }
    if (table === 'categories' || table === 'questions') {
      return {
        select: () => ({
          eq: () => ({ order: () => Promise.resolve({ data: [], error: null }) }),
        }),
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

function renderApp(path = `/quizzes/${QUIZ_ID}/play`) {
  mocks.auth.onAuthStateChange.mockImplementation(
    (cb: (event: string, next: AuthSession | null) => void) => {
      cb('INITIAL_SESSION', authSession)
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    },
  )
  const history = createMemoryHistory({ initialEntries: [path] })
  const push = vi.spyOn(history, 'push')
  render(
    <AuthProvider>
      <App history={history} />
    </AuthProvider>,
  )
  return { history, push }
}

async function addTeam(name: string) {
  await userEvent.type(await screen.findByLabelText('Nowa drużyna'), name)
  await userEvent.click(screen.getByRole('button', { name: '+ Dodaj' }))
}

test('shows the teams page for a finished quiz', async () => {
  renderApp()
  expect(await screen.findByRole('heading', { name: 'Kto dziś gra?' })).toBeTruthy()
  expect(screen.getByText('Świąteczny Quiz 2026')).toBeTruthy()
})

test('sends an unfinished quiz to its editor', async () => {
  mocks.state.finished = false
  const { history } = renderApp()
  await waitFor(() => expect(history.location.pathname).toBe(`/quizzes/${QUIZ_ID}/edit`))
})

test('sends an unknown quiz to the quiz list', async () => {
  mocks.state.exists = false
  const { history } = renderApp()
  await waitFor(() => expect(history.location.pathname).toBe('/quizzes'))
})

test('checks again whether the quiz is finished when the page opens', async () => {
  const { history } = renderApp(`/quizzes/${QUIZ_ID}/edit`)
  const start = await screen.findByRole('link', { name: '▶ Rozpocznij grę' })
  mocks.state.finished = false
  await userEvent.click(start)
  await waitFor(() => expect(history.location.pathname).toBe(`/quizzes/${QUIZ_ID}/edit`))
  expect(screen.queryByRole('heading', { name: 'Kto dziś gra?' })).toBeNull()
})

test('goes back to the editor from the teams page', async () => {
  const { history } = renderApp()
  await userEvent.click(await screen.findByRole('link', { name: 'Wróć do edytora' }))
  await waitFor(() => expect(history.location.pathname).toBe(`/quizzes/${QUIZ_ID}/edit`))
})

test('creates the game with the names and opens the host page', async () => {
  const { push } = renderApp()
  await addTeam('Lisy')
  await addTeam('Wilki')
  await userEvent.click(screen.getByRole('button', { name: '▶ Rozpocznij grę' }))
  await waitFor(() => expect(push).toHaveBeenCalled())
  expect(mocks.createGame).toHaveBeenCalledWith(QUIZ_ID, ['Lisy', 'Wilki'], true)
  expect(push.mock.calls[0][0]).toBe(`/host/${SESSION_ID}`)
})

test('creates one game on a double click', async () => {
  const { push } = renderApp()
  await addTeam('Lisy')
  const button = screen.getByRole('button', { name: '▶ Rozpocznij grę' })
  button.click()
  button.click()
  await waitFor(() => expect(push).toHaveBeenCalled())
  expect(mocks.createGame).toHaveBeenCalledTimes(1)
  expect(push).toHaveBeenCalledTimes(1)
})

test('keeps the names and shows a message when the game cannot be created', async () => {
  mocks.createGame.mockRejectedValue(new Error('boom'))
  const { push } = renderApp()
  await addTeam('Lisy')
  await userEvent.click(screen.getByRole('button', { name: '▶ Rozpocznij grę' }))
  expect(await screen.findByText('Nie udało się rozpocząć gry. Spróbuj ponownie.')).toBeTruthy()
  expect((screen.getByLabelText('Nazwa drużyny 1') as HTMLInputElement).value).toBe('Lisy')
  expect(push).not.toHaveBeenCalled()
})

test('shows the game in progress when another tab started one first', async () => {
  const { push } = renderApp()
  await addTeam('Lisy')
  mocks.createGame.mockRejectedValue(new mocks.LiveGameExistsError())
  mocks.live.mockResolvedValue(game())
  await userEvent.click(screen.getByRole('button', { name: '▶ Rozpocznij grę' }))
  expect(await screen.findByText('Ten quiz ma trwającą grę.')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Wróć do gry' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Zacznij od nowa' })).toBeTruthy()
  expect(screen.queryByText('Nie udało się rozpocząć gry. Spróbuj ponownie.')).toBeNull()
  expect((screen.getByRole('button', { name: 'Wróć do gry' }) as HTMLButtonElement).disabled).toBe(false)
  await userEvent.click(screen.getByRole('button', { name: 'Wróć do gry' }))
  expect(push.mock.calls[0][0]).toBe(`/host/${SESSION_ID}`)
})

test('keeps the names after starting over from a game another tab started', async () => {
  renderApp()
  await addTeam('Lisy')
  mocks.createGame.mockRejectedValue(new mocks.LiveGameExistsError())
  mocks.live.mockResolvedValue(game())
  await userEvent.click(screen.getByRole('button', { name: '▶ Rozpocznij grę' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Zacznij od nowa' }))
  expect((await screen.findByLabelText('Nazwa drużyny 1') as HTMLInputElement).value).toBe('Lisy')
  expect(mocks.finishGame).toHaveBeenCalledTimes(1)
})

test('shows the usual message when the game that blocked the start is already gone', async () => {
  renderApp()
  await addTeam('Lisy')
  mocks.createGame.mockRejectedValue(new mocks.LiveGameExistsError())
  mocks.live.mockResolvedValue(null)
  await userEvent.click(screen.getByRole('button', { name: '▶ Rozpocznij grę' }))
  expect(await screen.findByText('Nie udało się rozpocząć gry. Spróbuj ponownie.')).toBeTruthy()
})

test('keeps the teams page when a later refresh fails', async () => {
  renderApp()
  expect(await screen.findByLabelText('Nowa drużyna')).toBeTruthy()
  mocks.live.mockRejectedValue(new Error('offline'))
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))
  })
  await waitFor(() => expect(mocks.live).toHaveBeenCalledTimes(2))
  await new Promise((resolve) => setTimeout(resolve, 30))
  expect(screen.getByLabelText('Nowa drużyna')).toBeTruthy()
  expect(screen.queryByText('Nie udało się wczytać danych.')).toBeNull()
})

test('offers to go back to the game in progress', async () => {
  mocks.live.mockResolvedValue(game())
  const { push } = renderApp()
  await userEvent.click(await screen.findByRole('button', { name: 'Wróć do gry' }))
  expect(push.mock.calls[0][0]).toBe(`/host/${SESSION_ID}`)
  expect(mocks.createGame).not.toHaveBeenCalled()
})

test('finishes the game in progress before starting over', async () => {
  mocks.live.mockResolvedValue(game())
  renderApp()
  await userEvent.click(await screen.findByRole('button', { name: 'Zacznij od nowa' }))
  expect(await screen.findByLabelText('Nowa drużyna')).toBeTruthy()
  expect(mocks.finishGame).toHaveBeenCalledTimes(1)
  expect(mocks.finishGame.mock.calls[0]).toEqual([SESSION_ID])
  expect(screen.queryByText('Ten quiz ma trwającą grę.')).toBeNull()
})

test('does not start a new game when finishing the old one fails', async () => {
  mocks.live.mockResolvedValue(game())
  mocks.finishGame.mockRejectedValue(new Error('boom'))
  renderApp()
  await userEvent.click(await screen.findByRole('button', { name: 'Zacznij od nowa' }))
  expect(await screen.findByText('Nie udało się rozpocząć gry. Spróbuj ponownie.')).toBeTruthy()
  expect(screen.queryByLabelText('Nowa drużyna')).toBeNull()
  expect(mocks.createGame).not.toHaveBeenCalled()
})
