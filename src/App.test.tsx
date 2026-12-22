import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Session } from '@supabase/supabase-js'
import { createMemoryHistory } from '@tanstack/react-router'
import { beforeEach, expect, test, vi } from 'vitest'
import { App } from './App'
import { AuthProvider } from './auth/AuthProvider'

const mocks = vi.hoisted(() => {
  const lookup = { data: null as unknown, error: null as unknown }
  const upsert = vi.fn()
  const chain = {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn(),
    upsert,
    single: vi.fn(),
    order: vi.fn(),
  }
  const auth = {
    onAuthStateChange: vi.fn(),
    signInWithOAuth: vi.fn(),
    signOut: vi.fn(),
  }
  return { lookup, chain, auth, from: vi.fn(), upsert, rpc: vi.fn() }
})

vi.mock('./lib/supabase', async () => {
  const { realtime } = await import('./game/audience/fake-channel')
  return {
    supabase: {
      auth: mocks.auth,
      from: mocks.from,
      rpc: mocks.rpc,
      channel: realtime.channel,
      removeChannel: realtime.removeChannel,
    },
  }
})

const user = {
  id: 'u1',
  email: 'kuba@example.com',
  user_metadata: { full_name: 'Jakub Kowalski' },
}
const session = { user } as unknown as Session
const profile = { id: 'u1', display_name: 'Kuba' }

type Callback = (event: string, session: Session | null) => void

function renderApp(
  path: string,
  initialSession: Session | null,
  existingProfile: typeof profile | null = null,
  signInFailed = false,
) {
  mocks.lookup.data = existingProfile
  let callback: Callback = () => {}
  mocks.auth.onAuthStateChange.mockImplementation((cb: Callback) => {
    callback = cb
    cb('INITIAL_SESSION', initialSession)
    return { data: { subscription: { unsubscribe: vi.fn() } } }
  })
  render(
    <AuthProvider>
      <App
        history={createMemoryHistory({ initialEntries: [path] })}
        signInFailed={signInFailed}
      />
    </AuthProvider>,
  )
  return (event: string, next: Session | null) =>
    act(async () => {
      callback(event, next)
    })
}

beforeEach(() => {
  vi.resetAllMocks()
  window.scrollTo = vi.fn()
  mocks.lookup.data = null
  mocks.lookup.error = null
  mocks.from.mockReturnValue(mocks.chain)
  mocks.chain.select.mockReturnValue(mocks.chain)
  mocks.chain.eq.mockReturnValue(mocks.chain)
  mocks.chain.upsert.mockReturnValue(mocks.chain)
  mocks.chain.order.mockResolvedValue({ data: [], error: null })
  mocks.chain.maybeSingle.mockImplementation(() =>
    Promise.resolve({ data: mocks.lookup.data, error: mocks.lookup.error }),
  )
  mocks.chain.single.mockImplementation(() =>
    Promise.resolve({
      data: {
        id: 'u1',
        display_name: mocks.upsert.mock.calls.at(-1)?.[0].display_name,
      },
      error: null,
    }),
  )
  mocks.auth.signOut.mockResolvedValue({ error: null })
})

const LOGIN = 'Zaloguj się'
const ONBOARDING = 'Witaj w Friendquiz!'
const QUIZZES = 'Moje quizy'

type State = 'signed-out' | 'no-profile' | 'with-profile'

const routes: [string, State, string][] = [
  ['/', 'signed-out', LOGIN],
  ['/', 'no-profile', ONBOARDING],
  ['/', 'with-profile', QUIZZES],
  ['/nowhere', 'signed-out', LOGIN],
  ['/nowhere', 'no-profile', ONBOARDING],
  ['/nowhere', 'with-profile', QUIZZES],
  ['/login', 'signed-out', LOGIN],
  ['/login', 'no-profile', ONBOARDING],
  ['/login', 'with-profile', QUIZZES],
  ['/onboarding', 'signed-out', LOGIN],
  ['/onboarding', 'no-profile', ONBOARDING],
  ['/onboarding', 'with-profile', QUIZZES],
  ['/quizzes', 'signed-out', LOGIN],
  ['/quizzes', 'no-profile', ONBOARDING],
  ['/quizzes', 'with-profile', QUIZZES],
]

test.each(routes)('opens %s as %s on the right page', async (path, state, heading) => {
  renderApp(
    path,
    state === 'signed-out' ? null : session,
    state === 'with-profile' ? profile : null,
  )
  expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeTruthy()
})

test('saves the name on first login and opens the quizzes', async () => {
  renderApp('/onboarding', session)
  const field = await screen.findByLabelText('Twoja nazwa w aplikacji')
  await userEvent.clear(field)
  await userEvent.type(field, 'Kuba')
  await userEvent.click(screen.getByRole('button', { name: 'Przejdź do moich quizów →' }))
  expect(await screen.findByRole('heading', { level: 1, name: QUIZZES })).toBeTruthy()
  expect(mocks.upsert).toHaveBeenCalledWith({ id: 'u1', display_name: 'Kuba' })
})

test('returns to login after signing out', async () => {
  const send = renderApp('/quizzes', session, profile)
  await screen.findByRole('heading', { level: 1, name: QUIZZES })
  await send('SIGNED_OUT', null)
  expect(await screen.findByRole('heading', { level: 1, name: LOGIN })).toBeTruthy()
})

test('opens the app when sign-in completes', async () => {
  const send = renderApp('/login', null, profile)
  await screen.findByRole('heading', { level: 1, name: LOGIN })
  await send('SIGNED_IN', session)
  expect(await screen.findByRole('heading', { level: 1, name: QUIZZES })).toBeTruthy()
})

test('keeps the typed name when the session is refreshed', async () => {
  const send = renderApp('/onboarding', session)
  const field = (await screen.findByLabelText(
    'Twoja nazwa w aplikacji',
  )) as HTMLInputElement
  await userEvent.clear(field)
  await userEvent.type(field, 'Kuba')
  await send('SIGNED_IN', { user: { ...user } } as unknown as Session)
  expect(
    (screen.getByLabelText('Twoja nazwa w aplikacji') as HTMLInputElement).value,
  ).toBe('Kuba')
})

test('restarts the form when another account signs in', async () => {
  const send = renderApp('/onboarding', session)
  const field = await screen.findByLabelText('Twoja nazwa w aplikacji')
  await userEvent.clear(field)
  await userEvent.type(field, 'Kuba')
  const other = {
    user: {
      id: 'u2',
      email: 'ola@example.com',
      user_metadata: { full_name: 'Ola Nowak' },
    },
  }
  await send('SIGNED_IN', other as unknown as Session)
  expect(
    (screen.getByLabelText('Twoja nazwa w aplikacji') as HTMLInputElement).value,
  ).toBe('Ola')
})

test('offers a retry when the profile cannot be loaded', async () => {
  mocks.lookup.error = new Error('offline')
  renderApp('/quizzes', session)
  expect(await screen.findByText('Nie udało się wczytać danych.')).toBeTruthy()
  expect(screen.queryByRole('heading', { name: ONBOARDING })).toBeNull()
  mocks.lookup.error = null
  mocks.lookup.data = profile
  await userEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }))
  expect(await screen.findByRole('heading', { level: 1, name: QUIZZES })).toBeTruthy()
})

test('announces the load error as an alert', async () => {
  mocks.lookup.error = new Error('offline')
  renderApp('/quizzes', session)
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Nie udało się wczytać danych.',
  )
})

test('disables the retry button while the retry runs', async () => {
  mocks.lookup.error = new Error('offline')
  renderApp('/quizzes', session)
  const retry = await screen.findByRole<HTMLButtonElement>('button', {
    name: 'Spróbuj ponownie',
  })
  let finish: (value: unknown) => void = () => {}
  mocks.chain.maybeSingle.mockImplementation(
    () => new Promise((resolve) => (finish = resolve)),
  )
  await userEvent.click(retry)
  expect(
    screen.getByRole<HTMLButtonElement>('button', {
      name: 'Spróbuj ponownie',
      hidden: true,
    }).disabled,
  ).toBe(true)
  await act(async () => finish({ data: profile, error: null }))
  expect(await screen.findByRole('heading', { level: 1, name: QUIZZES })).toBeTruthy()
})

test('signs out from the account menu in the header', async () => {
  renderApp('/quizzes', session, profile)
  await screen.findByRole('heading', { level: 1, name: QUIZZES })
  await userEvent.click(screen.getByRole('button', { name: 'Menu konta' }))
  await userEvent.click(screen.getByRole('menuitem', { name: 'Wyloguj' }))
  expect(mocks.auth.signOut).toHaveBeenCalledTimes(1)
})

test('signs out from onboarding to use another account', async () => {
  renderApp('/onboarding', session)
  await screen.findByRole('heading', { level: 1, name: ONBOARDING })
  await userEvent.click(screen.getByRole('button', { name: 'Zaloguj się innym kontem' }))
  expect(mocks.auth.signOut).toHaveBeenCalledTimes(1)
})

test('waits for the auth answer before choosing a page', async () => {
  let answer: Callback = () => {}
  mocks.lookup.data = profile
  mocks.auth.onAuthStateChange.mockImplementation((cb: Callback) => {
    answer = cb
    return { data: { subscription: { unsubscribe: vi.fn() } } }
  })
  const history = createMemoryHistory({ initialEntries: ['/quizzes'] })
  const replace = vi.spyOn(history, 'replace')
  const push = vi.spyOn(history, 'push')
  render(
    <AuthProvider>
      <App history={history} />
    </AuthProvider>,
  )
  expect(screen.getByRole('status').textContent).toBe('Ładowanie…')
  expect(document.querySelector('[data-quizzes-skeleton]')).toBeTruthy()
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50))
  })
  await act(async () => answer('INITIAL_SESSION', session))
  expect(await screen.findByRole('heading', { level: 1, name: QUIZZES })).toBeTruthy()
  const visited = [...replace.mock.calls, ...push.mock.calls].map(([path]) => path)
  expect(visited).not.toContain('/login')
  expect(history.location.pathname).toBe('/quizzes')
})

test('shows the quiz list skeleton while the profile loads after signing in', async () => {
  let answer: (data: typeof profile) => void = () => {}
  mocks.chain.maybeSingle.mockImplementation(
    () =>
      new Promise((resolve) => {
        answer = (data) => resolve({ data, error: null })
      }),
  )
  renderApp('/', session)
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50))
  })
  expect(document.querySelector('[data-quizzes-skeleton]')).toBeTruthy()
  expect(screen.getByRole('status').textContent).toBe('Ładowanie…')
  await act(async () => answer(profile))
  expect(await screen.findByRole('heading', { level: 1, name: QUIZZES })).toBeTruthy()
  expect(document.querySelector('[data-quizzes-skeleton]')).toBeNull()
})

test('does not show the previous profile to the next account', async () => {
  const send = renderApp('/quizzes', session, profile)
  await screen.findByRole('heading', { level: 1, name: QUIZZES })
  await send('SIGNED_OUT', null)
  await screen.findByRole('heading', { level: 1, name: LOGIN })
  mocks.lookup.data = null
  const other = { user: { ...user, id: 'u2', email: 'ola@example.com' } }
  await send('SIGNED_IN', other as unknown as Session)
  expect(await screen.findByRole('heading', { level: 1, name: ONBOARDING })).toBeTruthy()
})

test('shows login after a cancelled Google sign-in', async () => {
  renderApp('/?error=access_denied', null)
  expect(await screen.findByRole('heading', { level: 1, name: LOGIN })).toBeTruthy()
})

const FAILED = 'Nie udało się zalogować. Spróbuj ponownie.'

test('explains a failed sign-in on the login page', async () => {
  renderApp('/', null, null, true)
  await screen.findByRole('heading', { level: 1, name: LOGIN })
  expect((await screen.findByRole('alert')).textContent).toBe(FAILED)
})

test('shows no explanation after a cancelled sign-in', async () => {
  renderApp('/', null, null, false)
  await screen.findByRole('heading', { level: 1, name: LOGIN })
  expect(screen.queryByRole('alert')).toBeNull()
})

test('hides the explanation when the person tries again', async () => {
  renderApp('/', null, null, true)
  await screen.findByRole('alert')
  await userEvent.click(screen.getByRole('button', { name: 'Zaloguj się przez Google' }))
  expect(screen.queryByRole('alert')).toBeNull()
})

const screenRow = {
  payload: { kind: 'category', quizName: 'Quiz', position: 1, name: 'Sport' },
  blackout: false,
  clip: { playing: false, restarts: 0, volume: 80 },
  revision: 3,
  status: 'live',
}

test.each([
  ['signed-out', null],
  ['signed-in', session],
])('opens the code page for the audience screen when %s', async (_state, initial) => {
  renderApp('/screen', initial)
  expect(await screen.findByLabelText('Wpisz kod gry')).toBeTruthy()
  expect(mocks.rpc).not.toHaveBeenCalled()
})

test('shows the game of a code without any login, whatever the case of the code', async () => {
  mocks.rpc.mockResolvedValue({ data: [screenRow], error: null })
  renderApp('/screen/abc234', null)
  expect(await screen.findByRole('button', { name: 'Kliknij, aby rozpocząć' })).toBeTruthy()
  expect(await screen.findByText('Sport')).toBeTruthy()
  expect(mocks.rpc).toHaveBeenCalledWith('get_screen', { game_code: 'ABC234' })
})

test('says there is no such game for a wrong code and leads back to the code page', async () => {
  mocks.rpc.mockResolvedValue({ data: [], error: null })
  renderApp('/screen/NOPE23', null)
  expect(await screen.findByText('Nie ma takiej gry. Sprawdź kod.')).toBeTruthy()
  await userEvent.click(screen.getByRole('link', { name: /kod/i }))
  expect(await screen.findByLabelText('Wpisz kod gry')).toBeTruthy()
})

test('opens the game when a code is typed on the code page', async () => {
  mocks.rpc.mockResolvedValue({ data: [screenRow], error: null })
  renderApp('/screen', null)
  await userEvent.type(await screen.findByLabelText('Wpisz kod gry'), 'abc 234{Enter}')
  expect(await screen.findByRole('button', { name: 'Kliknij, aby rozpocząć' })).toBeTruthy()
  expect(mocks.rpc).toHaveBeenCalledWith('get_screen', { game_code: 'ABC234' })
})

test('does not bring the explanation back after signing in and out', async () => {
  const send = renderApp('/', null, profile, true)
  await screen.findByRole('alert')
  await send('SIGNED_IN', session)
  await screen.findByRole('heading', { level: 1, name: QUIZZES })
  await send('SIGNED_OUT', null)
  await screen.findByRole('heading', { level: 1, name: LOGIN })
  expect(screen.queryByRole('alert')).toBeNull()
})
