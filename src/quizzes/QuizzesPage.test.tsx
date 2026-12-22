import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Session } from '@supabase/supabase-js'
import { createMemoryHistory } from '@tanstack/react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '@/App'
import { AuthProvider } from '@/auth/AuthProvider'

type Row = {
  id: string
  name: string
  updated_at: string
  completed_questions: number
  is_finished: boolean
}

const mocks = vi.hoisted(() => {
  const state = {
    rows: [] as unknown[],
    error: null as unknown,
    profile: null as unknown,
  }
  const overview = vi.fn()
  const lookup = vi.fn()
  const rpc = vi.fn()
  const deleteEq = vi.fn()
  const listImages = vi.fn()
  const auth = {
    onAuthStateChange: vi.fn(),
    signInWithOAuth: vi.fn(),
    signOut: vi.fn(),
  }
  const from = vi.fn()
  return { state, overview, lookup, rpc, deleteEq, listImages, auth, from }
})

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: mocks.auth,
    from: mocks.from,
    rpc: mocks.rpc,
    storage: { from: () => ({ list: mocks.listImages, remove: vi.fn() }) },
  },
}))

const NOW = new Date('2026-12-20T12:00:00Z')
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000).toISOString()

const user = { id: 'u1', email: 'kuba@example.com', user_metadata: { full_name: 'Jakub K' } }
const session = { user } as unknown as Session
const profile = { id: 'u1', display_name: 'Kuba' }

const NEW_QUIZ_ID = '44444444-4444-4444-8444-444444444444'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const christmas: Row = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Świąteczny Quiz 2026',
  updated_at: hoursAgo(2),
  completed_questions: 31,
  is_finished: false,
}
const movies: Row = {
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Wieczór Filmowy',
  updated_at: hoursAgo(30),
  completed_questions: 46,
  is_finished: true,
}
const geography: Row = {
  id: '33333333-3333-4333-8333-333333333333',
  name: 'Geografia i Flagi',
  updated_at: hoursAgo(1),
  completed_questions: 5,
  is_finished: false,
}

type Callback = (event: string, session: Session | null) => void

function renderApp(path = '/quizzes') {
  let callback: Callback = () => {}
  mocks.auth.onAuthStateChange.mockImplementation((cb: Callback) => {
    callback = cb
    cb('INITIAL_SESSION', session)
    return { data: { subscription: { unsubscribe: vi.fn() } } }
  })
  const history = createMemoryHistory({ initialEntries: [path] })
  render(
    <AuthProvider>
      <App history={history} />
    </AuthProvider>,
  )
  return {
    history,
    send: (event: string, next: Session | null) =>
      act(async () => {
        callback(event, next)
      }),
  }
}

afterEach(() => {
  vi.useRealTimers()
})

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  vi.resetAllMocks()
  window.scrollTo = vi.fn()
  mocks.state.rows = []
  mocks.state.error = null
  mocks.state.profile = profile
  mocks.overview.mockImplementation(() =>
    Promise.resolve({ data: mocks.state.rows, error: mocks.state.error }),
  )
  mocks.lookup.mockImplementation((id: string) => {
    if (!UUID.test(id)) {
      return Promise.resolve({
        data: null,
        error: {
          code: '22P02',
          message: `invalid input syntax for type uuid: "${id}"`,
        },
      })
    }
    return Promise.resolve({
      data: (mocks.state.rows as Row[]).find((row) => row.id === id) ?? null,
      error: mocks.state.error,
    })
  })
  mocks.rpc.mockImplementation((_name: string, args: { quiz_name: string }) => {
    const created: Row = {
      id: NEW_QUIZ_ID,
      name: args.quiz_name,
      updated_at: new Date().toISOString(),
      completed_questions: 0,
      is_finished: false,
    }
    mocks.state.rows = [created, ...(mocks.state.rows as Row[])]
    return Promise.resolve({ data: NEW_QUIZ_ID, error: null })
  })
  mocks.listImages.mockResolvedValue({ data: [], error: null })
  mocks.deleteEq.mockImplementation((_column: string, id: string) => {
    mocks.state.rows = (mocks.state.rows as Row[]).filter((row) => row.id !== id)
    return Promise.resolve({ error: null })
  })
  mocks.from.mockImplementation((table: string) => {
    if (table === 'quiz_overview') {
      return {
        select: () => ({
          order: () => mocks.overview(),
          eq: (_column: string, id: string) => ({ maybeSingle: () => mocks.lookup(id) }),
        }),
      }
    }
    if (table === 'quizzes') {
      return { delete: () => ({ eq: mocks.deleteEq }) }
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
      maybeSingle: () => Promise.resolve({ data: mocks.state.profile, error: null }),
    }
    return chain
  })
  mocks.auth.signOut.mockResolvedValue({ error: null })
})

const names = () =>
  screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)

const EMPTY = 'Nie masz jeszcze żadnych quizów. Utwórz pierwszy!'

test("shows the person's quizzes with their progress", async () => {
  mocks.state.rows = [christmas, movies]
  renderApp()
  expect(await screen.findByRole('heading', { level: 2, name: christmas.name })).toBeTruthy()
  expect(screen.getByRole('heading', { level: 2, name: movies.name })).toBeTruthy()
  expect(screen.getByText('31/46 pytań')).toBeTruthy()
  expect(screen.getByText('46/46 pytań')).toBeTruthy()
  expect(screen.getByText('Edytowano 2 godz. temu')).toBeTruthy()
})

test('shows the page with placeholder cards while the quizzes load', async () => {
  let answer: (rows: Row[]) => void = () => {}
  mocks.overview.mockImplementation(
    () =>
      new Promise((resolve) => {
        answer = (rows) => resolve({ data: rows, error: null })
      }),
  )
  renderApp()
  expect(await screen.findByRole('heading', { level: 1, name: 'Moje quizy' })).toBeTruthy()
  expect(screen.getByRole('status').textContent).toBe('Ładowanie…')
  expect(document.querySelector('[data-quiz-list-skeleton]')).toBeTruthy()
  await act(async () => answer([christmas]))
  expect(await screen.findByRole('heading', { level: 2, name: christmas.name })).toBeTruthy()
  expect(document.querySelector('[data-quiz-list-skeleton]')).toBeNull()
  expect(screen.queryByRole('status')).toBeNull()
})

test('invites to create the first quiz', async () => {
  renderApp()
  expect(await screen.findByText(EMPTY)).toBeTruthy()
})

test('offers a retry when the quizzes cannot be loaded', async () => {
  mocks.state.error = new Error('offline')
  renderApp()
  expect((await screen.findByRole('alert')).textContent).toBe('Nie udało się wczytać danych.')
  expect(screen.queryByText(EMPTY)).toBeNull()
  mocks.state.error = null
  mocks.state.rows = [christmas]
  await userEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }))
  expect(await screen.findByRole('heading', { level: 2, name: christmas.name })).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('narrows the list while searching', async () => {
  mocks.state.rows = [christmas, movies, geography]
  renderApp()
  await screen.findByRole('heading', { level: 2, name: movies.name })
  await userEvent.type(screen.getByLabelText('Szukaj'), 'film')
  expect(names()).toEqual([movies.name])
})

test('says so when no quiz matches the search', async () => {
  mocks.state.rows = [christmas]
  renderApp()
  await screen.findByRole('heading', { level: 2, name: christmas.name })
  await userEvent.type(screen.getByLabelText('Szukaj'), 'xyz')
  expect(screen.getByText('Brak quizów pasujących do wyszukiwania.')).toBeTruthy()
  expect(screen.queryByText(EMPTY)).toBeNull()
})

test('changes the order by name and finished first', async () => {
  mocks.state.rows = [christmas, movies, geography]
  renderApp()
  await screen.findByRole('heading', { level: 2, name: movies.name })
  expect(names()).toEqual([geography.name, christmas.name, movies.name])
  await userEvent.selectOptions(screen.getByLabelText('Sortuj według'), 'Nazwa')
  expect(names()).toEqual([geography.name, movies.name, christmas.name].sort((a, b) => a.localeCompare(b, 'pl')))
  await userEvent.selectOptions(screen.getByLabelText('Sortuj według'), 'Gotowe najpierw')
  expect(names()[0]).toBe(movies.name)
})

test('draws the sort arrow inside the field instead of the browser one', async () => {
  renderApp()
  await screen.findByText(EMPTY)
  const select = screen.getByLabelText('Sortuj według')
  expect(select.className).toContain('appearance-none')
  expect(select.className).toContain('pr-10')
  expect(select.parentElement?.querySelector('[data-select-chevron]')).toBeTruthy()
})

test('creates a quiz and opens its editor', async () => {
  const { history } = renderApp()
  await screen.findByText(EMPTY)
  await userEvent.click(screen.getByRole('button', { name: '+ Nowy quiz' }))
  await userEvent.type(screen.getByLabelText('Nazwa quizu'), '  Nowy test  ')
  await userEvent.click(screen.getByRole('button', { name: 'Utwórz i otwórz edytor' }))
  expect(await screen.findByDisplayValue('Nowy test')).toBeTruthy()
  expect(mocks.rpc).toHaveBeenCalledWith('create_quiz', { quiz_name: 'Nowy test' })
  expect(history.location.pathname).toBe(`/quizzes/${NEW_QUIZ_ID}/edit`)
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('removes only the deleted quiz from the list', async () => {
  mocks.state.rows = [christmas, movies]
  renderApp()
  await screen.findByRole('heading', { level: 2, name: movies.name })
  await userEvent.click(screen.getByRole('button', { name: `Usuń quiz „${movies.name}”` }))
  const dialog = screen.getByRole('alertdialog')
  expect(within(dialog).getByText(new RegExp(movies.name))).toBeTruthy()
  await userEvent.click(within(dialog).getByRole('button', { name: 'Usuń quiz' }))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  expect(mocks.listImages).toHaveBeenCalledWith(`${user.id}/${movies.id}`, { limit: 1000 })
  expect(mocks.deleteEq).toHaveBeenCalledWith('id', movies.id)
  expect(names()).toEqual([christmas.name])
})

test('does not reopen a deleted quiz from the cache', async () => {
  mocks.state.rows = [christmas, movies]
  const { history } = renderApp()
  await screen.findByRole('heading', { level: 2, name: movies.name })
  await act(async () => {
    history.push(`/quizzes/${movies.id}/edit`)
  })
  await screen.findByDisplayValue(movies.name)
  await userEvent.click(screen.getByRole('link', { name: '← Wszystkie quizy' }))
  await screen.findByRole('heading', { level: 2, name: christmas.name })
  await userEvent.click(screen.getByRole('button', { name: `Usuń quiz „${movies.name}”` }))
  await userEvent.click(screen.getByRole('button', { name: 'Usuń quiz' }))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  mocks.lookup.mockImplementation(() => new Promise(() => {}))
  await act(async () => {
    history.back()
  })
  await screen.findByRole('status')
  expect(screen.queryByDisplayValue(movies.name)).toBeNull()
})

test('keeps the quiz and the dialog when deleting fails', async () => {
  mocks.state.rows = [christmas]
  mocks.deleteEq.mockResolvedValue({ error: new Error('boom') })
  renderApp()
  await screen.findByRole('heading', { level: 2, name: christmas.name })
  await userEvent.click(screen.getByRole('button', { name: `Usuń quiz „${christmas.name}”` }))
  await userEvent.click(
    within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Usuń quiz' }),
  )
  expect(await screen.findByText('Nie udało się usunąć quizu. Spróbuj ponownie.')).toBeTruthy()
  expect(screen.getByRole('alertdialog')).toBeTruthy()
})

test("does not show the previous person's quizzes", async () => {
  mocks.state.rows = [christmas]
  const { send } = renderApp()
  await screen.findByRole('heading', { level: 2, name: christmas.name })
  await send('SIGNED_OUT', null)
  await screen.findByRole('heading', { level: 1, name: 'Zaloguj się' })
  mocks.state.profile = { id: 'u2', display_name: 'Ola' }
  let release: (value: unknown) => void = () => {}
  mocks.overview.mockImplementation(() => new Promise((resolve) => (release = resolve)))
  await send('SIGNED_IN', {
    user: { ...user, id: 'u2', email: 'ola@example.com' },
  } as unknown as Session)
  await screen.findByRole('heading', { level: 1, name: 'Moje quizy' })
  expect(screen.queryByText(christmas.name)).toBeNull()
  await act(async () => release({ data: [movies], error: null }))
  expect(await screen.findByRole('heading', { level: 2, name: movies.name })).toBeTruthy()
  expect(screen.queryByText(christmas.name)).toBeNull()
})

test('clears search, sort and an open delete dialog when the account changes', async () => {
  mocks.state.rows = [christmas, movies]
  const { send } = renderApp()
  await screen.findByRole('heading', { level: 2, name: movies.name })
  mocks.state.profile = { id: 'u2', display_name: 'Ola' }
  await send('SIGNED_IN', {
    user: { ...user, id: 'u2', email: 'ola@example.com' },
  } as unknown as Session)
  await screen.findByRole('heading', { level: 2, name: movies.name })
  await userEvent.type(screen.getByLabelText('Szukaj'), 'film')
  await userEvent.selectOptions(screen.getByLabelText('Sortuj według'), 'Nazwa')
  await userEvent.click(screen.getByRole('button', { name: `Usuń quiz „${movies.name}”` }))
  expect(screen.getByRole('alertdialog')).toBeTruthy()
  mocks.state.profile = profile
  await send('SIGNED_IN', session)
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  expect((screen.getByLabelText('Szukaj') as HTMLInputElement).value).toBe('')
  expect((screen.getByLabelText('Sortuj według') as HTMLSelectElement).value).toBe('edited')
  expect(names()).toEqual([christmas.name, movies.name])
})

test('opens the editor from the card and returns to the list', async () => {
  mocks.state.rows = [christmas]
  const { history } = renderApp()
  await userEvent.click(
    await screen.findByRole('link', { name: `Otwórz quiz „${christmas.name}”` }),
  )
  expect(await screen.findByDisplayValue(christmas.name)).toBeTruthy()
  expect(history.location.pathname).toBe(`/quizzes/${christmas.id}/edit`)
  await userEvent.click(screen.getByRole('link', { name: '← Wszystkie quizy' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Moje quizy' })).toBeTruthy()
})

test('goes back to the list when the quiz does not exist', async () => {
  mocks.state.rows = [christmas]
  const { history } = renderApp('/quizzes/unknown/edit')
  expect(await screen.findByRole('heading', { level: 1, name: 'Moje quizy' })).toBeTruthy()
  expect(history.location.pathname).toBe('/quizzes')
})

test('does not leave the editor while the quiz is loading', async () => {
  let release: (value: unknown) => void = () => {}
  mocks.lookup.mockImplementation(() => new Promise((resolve) => (release = resolve)))
  const { history } = renderApp(`/quizzes/${christmas.id}/edit`)
  await screen.findByRole('status')
  expect(document.querySelector('[data-editor-skeleton]')).toBeTruthy()
  expect(history.location.pathname).toBe(`/quizzes/${christmas.id}/edit`)
  await act(async () => release({ data: christmas, error: null }))
  expect(await screen.findByDisplayValue(christmas.name)).toBeTruthy()
  expect(document.querySelector('[data-editor-skeleton]')).toBeNull()
})

test('opens the editor of a new quiz even when the list cannot be refreshed', async () => {
  const { history } = renderApp()
  await screen.findByText(EMPTY)
  mocks.rpc.mockImplementation((_name: string, args: { quiz_name: string }) => {
    mocks.state.rows = [{ ...christmas, id: NEW_QUIZ_ID, name: args.quiz_name }]
    mocks.overview.mockRejectedValue(new Error('offline'))
    return Promise.resolve({ data: NEW_QUIZ_ID, error: null })
  })
  await userEvent.click(screen.getByRole('button', { name: '+ Nowy quiz' }))
  await userEvent.type(screen.getByLabelText('Nazwa quizu'), 'Nowy test')
  await userEvent.click(screen.getByRole('button', { name: 'Utwórz i otwórz edytor' }))
  expect(await screen.findByDisplayValue('Nowy test')).toBeTruthy()
  expect(history.location.pathname).toBe(`/quizzes/${NEW_QUIZ_ID}/edit`)
})

test('offers a retry in the editor when the quiz cannot be loaded', async () => {
  mocks.state.error = new Error('offline')
  const { history } = renderApp(`/quizzes/${christmas.id}/edit`)
  expect(await screen.findByRole('alert')).toBeTruthy()
  expect(history.location.pathname).toBe(`/quizzes/${christmas.id}/edit`)
  mocks.state.error = null
  mocks.state.rows = [christmas]
  await userEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }))
  expect(await screen.findByDisplayValue(christmas.name)).toBeTruthy()
})

test('returns focus to the new quiz button when the create dialog closes', async () => {
  renderApp()
  await screen.findByText(EMPTY)
  const open = screen.getByRole('button', { name: '+ Nowy quiz' })
  for (const close of ['escape', 'cancel', 'x']) {
    await userEvent.click(open)
    await screen.findByRole('dialog')
    if (close === 'escape') await userEvent.keyboard('{Escape}')
    if (close === 'cancel') await userEvent.click(screen.getByRole('button', { name: 'Anuluj' }))
    if (close === 'x') await userEvent.click(screen.getByRole('button', { name: 'Zamknij' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(open))
  }
})

test('returns focus to the delete button when deleting is cancelled', async () => {
  mocks.state.rows = [christmas, movies]
  renderApp()
  await screen.findByRole('heading', { level: 2, name: movies.name })
  const trash = screen.getByRole('button', { name: `Usuń quiz „${movies.name}”` })
  await userEvent.click(trash)
  await userEvent.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  await waitFor(() => expect(document.activeElement).toBe(trash))
  await userEvent.click(trash)
  await userEvent.click(screen.getByRole('button', { name: 'Anuluj' }))
  await waitFor(() => expect(document.activeElement).toBe(trash))
})

test('moves focus to the page heading when the deleted card is gone', async () => {
  mocks.state.rows = [christmas, movies]
  renderApp()
  await screen.findByRole('heading', { level: 2, name: movies.name })
  await userEvent.click(screen.getByRole('button', { name: `Usuń quiz „${movies.name}”` }))
  await userEvent.click(screen.getByRole('button', { name: 'Usuń quiz' }))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByRole('heading', { level: 1, name: 'Moje quizy' }),
    ),
  )
})
