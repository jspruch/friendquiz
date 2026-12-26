import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Session } from '@supabase/supabase-js'
import { createMemoryHistory } from '@tanstack/react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '@/App'
import { AuthProvider } from '@/auth/AuthProvider'
import type { Question } from '@/editor/types'

type Row = Record<string, unknown>

const mocks = vi.hoisted(() => ({
  db: {
    quiz: { id: '', name: '', finished: false },
    categories: [] as Row[],
    questions: [] as Row[],
    updates: [] as { table: string; id: string; patch: Row }[],
    swaps: [] as unknown[],
    deletedQuizzes: [] as string[],
  },
  auth: { onAuthStateChange: vi.fn(), signInWithOAuth: vi.fn(), signOut: vi.fn() },
  from: vi.fn(),
  rpc: vi.fn(),
  list: vi.fn(),
  remove: vi.fn(),
}))

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: mocks.auth,
    from: mocks.from,
    rpc: mocks.rpc,
    storage: { from: () => ({ list: mocks.list, remove: mocks.remove }) },
  },
}))

const QUIZ_ID = 'abcdef01-1111-4111-8111-111111111111'
const user = { id: 'u1', email: 'kuba@example.com', user_metadata: { full_name: 'Jakub K' } }
const session = { user } as unknown as Session
const profile = { id: 'u1', display_name: 'Kuba' }
const categoryNames = [
  'Tradycje',
  'Sporty zimowe',
  'Filmy świąteczne',
  'Jedzenie',
  'Muzyka',
  'Geografia',
  'Nauka',
  'Popkultura',
  'Historia',
]

function filled(text: string) {
  return text.trim() !== ''
}

function completeness(question: Question) {
  const media =
    question.media_type === 'youtube' ? filled(question.youtube_url ?? '') : true
  return (
    filled(question.text) &&
    (question.category_id === null ? question.answer_number !== null : filled(question.answer)) &&
    media
  )
}

function question(overrides: Partial<Question>): Question {
  const base: Question = {
    id: '',
    category_id: null,
    position: 1,
    text: '',
    answer: '',
    answer_number: null,
    question_type: 'open',
    option_a: '',
    option_b: '',
    option_c: '',
    correct_option: null,
    media_type: 'none',
    image_path: null,
    image_name: null,
    youtube_url: null,
    yt_start: null,
    yt_end: null,
    yt_sound: true,
    yt_autoplay: false,
    yt_hide_title: true,
    is_complete: false,
    ...overrides,
  }
  return { ...base, is_complete: completeness(base) }
}

function seed({ finished }: { finished: boolean }) {
  const db = mocks.db
  db.quiz = { id: QUIZ_ID, name: 'Świąteczny Quiz', finished }
  db.categories = categoryNames.map((name, index) => ({
    id: `c${index + 1}`,
    position: index + 1,
    name,
  }))
  const questions: Question[] = []
  for (let category = 1; category <= 9; category += 1) {
    for (let position = 1; position <= 5; position += 1) {
      const empty = !finished && category === 2 && position === 5
      const clip = category === 3 && position === 2
      questions.push(
        question({
          id: `q-${category}-${position}`,
          category_id: `c${category}`,
          position,
          text: empty ? '' : `Pytanie ${category}.${position}`,
          answer: empty ? '' : `Odpowiedź ${category}.${position}`,
          ...(clip
            ? {
                media_type: 'youtube',
                youtube_url: 'https://youtu.be/dQw4w9WgXcQ',
                yt_start: 42,
                yt_end: 65,
              }
            : {}),
        }),
      )
    }
  }
  questions.push(
    question({
      id: 'tb-1',
      position: 1,
      text: finished ? 'Dogrywka' : '',
      answer_number: finished ? 1 : null,
    }),
  )
  db.questions = questions
  db.updates = []
  db.swaps = []
  db.deletedQuizzes = []
}

function sorted(rows: Row[]) {
  return [...rows].sort((a, b) => (a.position as number) - (b.position as number))
}

function overview() {
  return { id: mocks.db.quiz.id, name: mocks.db.quiz.name, is_finished: mocks.db.quiz.finished }
}

type Media = { matches: boolean; listeners: Set<() => void> }
let media: Media

function setWide(matches: boolean) {
  media.matches = matches
  act(() => {
    for (const listener of [...media.listeners]) listener()
  })
}

beforeEach(() => {
  vi.resetAllMocks()
  window.scrollTo = vi.fn()
  Element.prototype.scrollIntoView = vi.fn()
  media = { matches: false, listeners: new Set() }
  window.matchMedia = ((query: string) => ({
    get matches() {
      return media.matches
    },
    media: query,
    addEventListener: (_type: string, listener: () => void) => media.listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => media.listeners.delete(listener),
  })) as unknown as typeof window.matchMedia
  seed({ finished: false })
  mocks.auth.signOut.mockResolvedValue({ error: null })
  mocks.list.mockResolvedValue({ data: [], error: null })
  mocks.remove.mockResolvedValue({ error: null })
  mocks.rpc.mockResolvedValue({ data: null, error: null })
  mocks.from.mockImplementation((table: string) => {
    const db = mocks.db
    if (table === 'quiz_overview') {
      return {
        select: () => ({
          order: () => Promise.resolve({ data: [overview()], error: null }),
          eq: () => ({ maybeSingle: () => Promise.resolve({ data: overview(), error: null }) }),
        }),
      }
    }
    if (table === 'categories') {
      return {
        select: () => ({
          eq: () => ({ order: () => Promise.resolve({ data: sorted(db.categories), error: null }) }),
        }),
        update: (patch: Row) => ({
          eq: (_column: string, id: string) => {
            db.updates.push({ table, id, patch })
            Object.assign(db.categories.find((row) => row.id === id) ?? {}, patch)
            return Promise.resolve({ error: null })
          },
        }),
      }
    }
    if (table === 'questions') {
      return {
        select: () => ({
          eq: () => ({
            order: () =>
              Promise.resolve({ data: sorted(db.questions.map((row) => ({ ...row }))), error: null }),
          }),
        }),
        update: (patch: Row) => ({
          eq: (_column: string, id: string) => ({
            select: () => ({
              single: () => {
                db.updates.push({ table, id, patch })
                const row = db.questions.find((item) => item.id === id) as unknown as Question
                Object.assign(row, patch)
                row.is_complete = completeness(row)
                return Promise.resolve({ data: { ...row }, error: null })
              },
            }),
          }),
        }),
      }
    }
    if (table === 'quizzes') {
      return {
        update: (patch: Row) => ({
          eq: (_column: string, id: string) => {
            db.updates.push({ table, id, patch })
            Object.assign(db.quiz, patch)
            return Promise.resolve({ error: null })
          },
        }),
        delete: () => ({
          eq: (_column: string, id: string) => {
            db.deletedQuizzes.push(id)
            return Promise.resolve({ error: null })
          },
        }),
      }
    }
    const chain = {
      select: () => chain,
      eq: () => chain,
      maybeSingle: () => Promise.resolve({ data: profile, error: null }),
    }
    return chain
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  Reflect.deleteProperty(window, 'matchMedia')
})

function renderApp(path: string) {
  mocks.auth.onAuthStateChange.mockImplementation(
    (cb: (event: string, next: Session | null) => void) => {
      cb('INITIAL_SESSION', session)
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

async function openPhone(path = `/quizzes/${QUIZ_ID}/edit?c=2`) {
  const rendered = renderApp(path)
  await screen.findByLabelText('Wybierz kategorię')
  return rendered
}

const waitLong = { timeout: 4000 }

test('shows the top bar with the quiz name and the number of finished questions', async () => {
  await openPhone()
  const bar = screen.getByRole('banner')
  expect(within(bar).getByText('Świąteczny Quiz')).toBeTruthy()
  expect(within(bar).getByText('44/46 pytań')).toBeTruthy()
  expect(within(bar).queryByText(/Zapisano|Zapisywanie/)).toBeNull()
  const back = within(bar).getByRole('link', { name: 'Wróć do listy quizów' })
  expect(back.getAttribute('href')).toBe('/quizzes')
})

test('shows the desktop layout on a wide screen', async () => {
  media.matches = true
  renderApp(`/quizzes/${QUIZ_ID}/edit?c=2`)
  await screen.findByLabelText('Nazwa quizu')
  expect(screen.queryByLabelText('Wybierz kategorię')).toBeNull()
  expect(screen.getByRole('navigation', { name: 'Kategorie' })).toBeTruthy()
})

test('lists every category with its progress and the tie-breakers in the select', async () => {
  await openPhone()
  const select = screen.getByLabelText('Wybierz kategorię') as HTMLSelectElement
  const labels = Array.from(select.options).map((option) => option.textContent)
  expect(labels).toHaveLength(10)
  expect(labels).toContain('3 · Filmy świąteczne (5/5)')
  expect(labels).toContain('2 · Sporty zimowe (4/5)')
  expect(labels.at(-1)).toBe('★ Dogrywka (0/1)')
  expect(select.value).toBe('2')
})

test('draws the category arrow inside the field instead of the browser one', async () => {
  await openPhone()
  const select = screen.getByLabelText('Wybierz kategorię')
  expect(select.className).toContain('appearance-none')
  expect(select.className).toContain('pr-10')
  expect(select.parentElement?.querySelector('[data-select-chevron]')).toBeTruthy()
})

test('keeps the chosen category in the address', async () => {
  const { history } = await openPhone()
  await userEvent.selectOptions(screen.getByLabelText('Wybierz kategorię'), '3')
  await waitFor(() => expect(history.location.search).toContain('c=3'))
  expect((screen.getByLabelText('Nazwa kategorii') as HTMLInputElement).value).toBe(
    'Filmy świąteczne',
  )
  await userEvent.selectOptions(screen.getByLabelText('Wybierz kategorię'), 'tb')
  await waitFor(() => expect(history.location.search).toContain('c=tb'))
  expect(screen.getAllByRole('heading', { name: 'Pytanie dogrywkowe' })).toHaveLength(1)
})

test('opens the first unfinished question and shows the others as rows', async () => {
  await openPhone()
  expect(screen.getByRole('heading', { name: 'Pytanie 5' })).toBeTruthy()
  expect(screen.getAllByLabelText('Treść pytania')).toHaveLength(1)
  const row = screen.getByRole('button', { name: 'Edytuj pytanie 1' })
  expect(row.textContent).toContain('P1')
  expect(row.textContent).toContain('Pytanie 2.1')
  expect(row.textContent).toContain('›')
})

test('opens one question at a time', async () => {
  await openPhone()
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 2' }))
  expect(screen.getAllByLabelText('Treść pytania')).toHaveLength(1)
  expect(screen.getByRole('heading', { name: 'Pytanie 2' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Edytuj pytanie 5' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: 'Pytanie 5' })).toBeNull()
})

test('keeps what was typed when another question is opened', async () => {
  await openPhone()
  await userEvent.type(screen.getByLabelText('Treść pytania'), 'Nowe pytanie')
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 2' }))
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 5' }))
  expect((screen.getByLabelText('Treść pytania') as HTMLTextAreaElement).value).toBe(
    'Nowe pytanie',
  )
  await waitFor(
    () =>
      expect(mocks.db.updates).toContainEqual({
        table: 'questions',
        id: 'q-2-5',
        patch: { text: 'Nowe pytanie' },
      }),
    waitLong,
  )
})

test('saves a renamed category', async () => {
  await openPhone()
  const name = screen.getByLabelText('Nazwa kategorii')
  await userEvent.clear(name)
  await userEvent.type(name, 'Zimowe sporty')
  await userEvent.tab()
  await waitFor(
    () =>
      expect(mocks.db.updates).toContainEqual({
        table: 'categories',
        id: 'c2',
        patch: { name: 'Zimowe sporty' },
      }),
    waitLong,
  )
})

test('keeps reordering and clearing in the open question', async () => {
  await openPhone()
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 3' }))
  await userEvent.click(screen.getByRole('button', { name: 'Przesuń w górę' }))
  await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith('swap_questions', expect.anything()))
  await userEvent.click(screen.getByRole('button', { name: 'Wyczyść pytanie' }))
  expect(await screen.findByRole('alertdialog')).toBeTruthy()
})

test('makes every touch target in an open question at least 44px', async () => {
  await openPhone()
  const section = screen.getByRole('heading', { name: 'Pytanie 5' }).closest('section')!
  for (const name of ['Przesuń w górę', 'Przesuń w dół', 'Wyczyść pytanie']) {
    expect(within(section).getByRole('button', { name }).className).toContain('size-11')
  }
})

test('tags an open question with its kind of media', async () => {
  await openPhone(`/quizzes/${QUIZ_ID}/edit?c=3`)
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 2' }))
  const heading = screen.getByRole('heading', { name: 'Pytanie 2' })
  expect(within(heading.parentElement!).getByText('YouTube')).toBeTruthy()
})

test('shows the clip of a YouTube question as chips and opens the full fields on a tap', async () => {
  await openPhone(`/quizzes/${QUIZ_ID}/edit?c=3`)
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 2' }))
  expect(screen.getByLabelText('Link do filmu na YouTube')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Od 0:42' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Do 1:05' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Dźwięk: wł.' })).toBeTruthy()
  expect(screen.queryByLabelText('Start od')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Do 1:05' }))
  expect((screen.getByLabelText('Start od') as HTMLInputElement).value).toBe('0:42')
  expect((screen.getByLabelText('Koniec na') as HTMLInputElement).value).toBe('1:05')
  expect(screen.queryByRole('button', { name: 'Od 0:42' })).toBeNull()
})

test('shows a clip without limits and without sound in the chips', async () => {
  const clip = mocks.db.questions.find((row) => row.id === 'q-3-2')!
  clip.yt_start = null
  clip.yt_end = null
  clip.yt_sound = false
  await openPhone(`/quizzes/${QUIZ_ID}/edit?c=3`)
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 2' }))
  expect(screen.getByRole('button', { name: 'Od 0:00' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Do końca' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Dźwięk: wył.' })).toBeTruthy()
})

test('disables the start button with the hint while the quiz is unfinished', async () => {
  await openPhone()
  const start = screen.getByRole('button', { name: '▶ Rozpocznij grę' }) as HTMLButtonElement
  expect(start.disabled).toBe(true)
  expect(start.getAttribute('aria-describedby')).toBeTruthy()
  expect(screen.getByText('Uzupełnij wszystkie pytania, aby zagrać.').textContent).toBeTruthy()
})

test('links the start bar to the game once the quiz is finished', async () => {
  seed({ finished: true })
  await openPhone()
  const start = screen.getByRole('link', { name: '▶ Rozpocznij grę' })
  expect(start.getAttribute('href')).toBe(`/quizzes/${QUIZ_ID}/play`)
  expect(screen.queryByText('Uzupełnij wszystkie pytania, aby zagrać.')).toBeNull()
})

test('opens the menu with rename and delete', async () => {
  await openPhone()
  expect(screen.queryByRole('menuitem')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Więcej opcji' }))
  expect(screen.getByRole('menuitem', { name: 'Zmień nazwę quizu' })).toBeTruthy()
  expect(screen.getByRole('menuitem', { name: 'Usuń quiz' })).toBeTruthy()
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('menuitem')).toBeNull()
})

test('deletes the quiz through the existing dialog', async () => {
  await openPhone()
  await userEvent.click(screen.getByRole('button', { name: 'Więcej opcji' }))
  await userEvent.click(screen.getByRole('menuitem', { name: 'Usuń quiz' }))
  expect(screen.queryByRole('menuitem')).toBeNull()
  const dialog = await screen.findByRole('alertdialog')
  expect(within(dialog).getByText('Usunąć quiz?')).toBeTruthy()
  await userEvent.click(within(dialog).getByRole('button', { name: 'Usuń quiz' }))
  await waitFor(() => expect(mocks.db.deletedQuizzes).toEqual([QUIZ_ID]))
})

test('renames the quiz from the menu', async () => {
  await openPhone()
  await userEvent.click(screen.getByRole('button', { name: 'Więcej opcji' }))
  await userEvent.click(screen.getByRole('menuitem', { name: 'Zmień nazwę quizu' }))
  const field = screen.getByLabelText('Nazwa quizu') as HTMLInputElement
  expect(document.activeElement).toBe(field)
  expect(field.value).toBe('Świąteczny Quiz')
  await userEvent.clear(field)
  await userEvent.type(field, 'Zimowy Quiz')
  await userEvent.tab()
  await waitFor(
    () =>
      expect(mocks.db.updates).toContainEqual({
        table: 'quizzes',
        id: QUIZ_ID,
        patch: { name: 'Zimowy Quiz' },
      }),
    waitLong,
  )
  await waitFor(() => expect(screen.queryByLabelText('Nazwa quizu')).toBeNull())
  expect(within(screen.getByRole('banner')).getByText('Zimowy Quiz')).toBeTruthy()
})

test('keeps the name field open while the new name is empty', async () => {
  await openPhone()
  await userEvent.click(screen.getByRole('button', { name: 'Więcej opcji' }))
  await userEvent.click(screen.getByRole('menuitem', { name: 'Zmień nazwę quizu' }))
  const field = screen.getByLabelText('Nazwa quizu')
  await userEvent.clear(field)
  await userEvent.tab()
  expect(await screen.findByText('Wpisz nazwę quizu.')).toBeTruthy()
  expect(screen.getByLabelText('Nazwa quizu')).toBeTruthy()
})

test('shows saving in a toast above the start bar instead of the top bar', async () => {
  await openPhone()
  const toast = document.querySelector('[data-save-toast]') as HTMLElement
  expect(toast.className).toContain('right-4')
  expect(toast.style.bottom).not.toBe('')
  await userEvent.type(screen.getByLabelText('Treść pytania'), 'Nowe')
  expect(toast.textContent).toBe('')
  await waitFor(() => expect(toast.textContent).toBe('✓ Zapisano wszystkie zmiany'), waitLong)
  expect(within(screen.getByRole('banner')).queryByText(/Zapisano/)).toBeNull()
})

test('shows the typed text in the desktop layout after rotating to a wide screen', async () => {
  await openPhone()
  await userEvent.type(screen.getByLabelText('Treść pytania'), 'Nowe pytanie')
  await userEvent.type(screen.getByLabelText('Poprawna odpowiedź'), 'Nowa')
  expect(JSON.stringify(mocks.db.updates)).not.toContain('Nowa')
  setWide(true)
  const text = (await screen.findAllByLabelText('Treść pytania'))[0] as HTMLTextAreaElement
  expect(text.value).toBe('Nowe pytanie')
  expect((screen.getByLabelText('Poprawna odpowiedź') as HTMLInputElement).value).toBe('Nowa')
  await screen.findByText('✓ Zapisano wszystkie zmiany', undefined, waitLong)
  expect(mocks.db.updates).toContainEqual({
    table: 'questions',
    id: 'q-2-5',
    patch: { text: 'Nowe pytanie' },
  })
  expect(mocks.db.updates).toContainEqual({
    table: 'questions',
    id: 'q-2-5',
    patch: { answer: 'Nowa' },
  })
})

test('shows the typed text in the phone layout after rotating to a narrow screen', async () => {
  media.matches = true
  renderApp(`/quizzes/${QUIZ_ID}/edit?c=2`)
  await screen.findByLabelText('Nazwa quizu')
  await userEvent.type(screen.getByLabelText('Treść pytania'), 'Z szerokiego')
  await userEvent.clear(screen.getByLabelText('Nazwa quizu'))
  await userEvent.type(screen.getByLabelText('Nazwa quizu'), 'Inny quiz')
  setWide(false)
  await screen.findByLabelText('Wybierz kategorię')
  expect((screen.getByLabelText('Treść pytania') as HTMLTextAreaElement).value).toBe(
    'Z szerokiego',
  )
  await userEvent.click(screen.getByRole('button', { name: 'Więcej opcji' }))
  await userEvent.click(screen.getByRole('menuitem', { name: 'Zmień nazwę quizu' }))
  expect((screen.getByLabelText('Nazwa quizu') as HTMLInputElement).value).toBe('Inny quiz')
})

test('keeps what was typed when the category is switched with the select', async () => {
  await openPhone()
  await userEvent.type(screen.getByLabelText('Treść pytania'), 'Nie zgub mnie')
  await userEvent.selectOptions(screen.getByLabelText('Wybierz kategorię'), '5')
  await screen.findByRole('button', { name: 'Edytuj pytanie 1' })
  await waitFor(
    () =>
      expect(mocks.db.updates).toContainEqual({
        table: 'questions',
        id: 'q-2-5',
        patch: { text: 'Nie zgub mnie' },
      }),
    waitLong,
  )
  await userEvent.selectOptions(screen.getByLabelText('Wybierz kategorię'), '2')
  expect((await screen.findByLabelText('Treść pytania') as HTMLTextAreaElement).value).toBe(
    'Nie zgub mnie',
  )
})

test('scrolls a focused field into view above the keyboard', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    await openPhone()
    const scroll = Element.prototype.scrollIntoView as ReturnType<typeof vi.fn>
    scroll.mockClear()
    const field = screen.getByLabelText('Poprawna odpowiedź')
    fireEvent.focus(field)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400)
    })
    expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ block: 'center' }))
    expect(scroll.mock.contexts).toContain(field)
  } finally {
    vi.useRealTimers()
  }
})

test('lets the start bar scroll with the page while a field has focus', async () => {
  await openPhone()
  const start = screen.getByRole('button', { name: '▶ Rozpocznij grę' }).parentElement!
  expect(start.className).toContain('sticky')
  const field = screen.getByLabelText('Poprawna odpowiedź')
  fireEvent.focus(field)
  expect(start.className).not.toContain('sticky')
  fireEvent.blur(field)
  expect(start.className).toContain('sticky')
})

test('keeps the open question in the address', async () => {
  const { history } = await openPhone()
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 2' }))
  await waitFor(() => expect(history.location.search).toBe('?c=2&q=2'))
  expect(screen.getByRole('heading', { name: 'Pytanie 2' })).toBeTruthy()
})

test('opens the question named in the address', async () => {
  await openPhone(`/quizzes/${QUIZ_ID}/edit?c=2&q=3`)
  expect(screen.getByRole('heading', { name: 'Pytanie 3' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: 'Pytanie 5' })).toBeNull()
})

test('keeps the open question when the screen is rotated both ways', async () => {
  await openPhone()
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 2' }))
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Pytanie 2' })).toBeTruthy())
  setWide(true)
  await screen.findByRole('navigation', { name: 'Kategorie' })
  expect(screen.getByRole('heading', { name: 'Pytanie 2' })).toBeTruthy()
  setWide(false)
  await screen.findByLabelText('Wybierz kategorię')
  expect(screen.getByRole('heading', { name: 'Pytanie 2' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: 'Pytanie 5' })).toBeNull()
})

test('opens the question that had focus on a wide screen when the screen gets narrow', async () => {
  media.matches = true
  const { history } = renderApp(`/quizzes/${QUIZ_ID}/edit?c=2`)
  await screen.findByLabelText('Nazwa quizu')
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 4' }))
  const heading = screen.getByRole('heading', { name: 'Pytanie 4' })
  const answer = within(heading.closest('section')!).getByLabelText('Poprawna odpowiedź')
  await userEvent.click(answer)
  await waitFor(() => expect(history.location.search).toBe('?c=2&q=4'))
  setWide(false)
  await screen.findByLabelText('Wybierz kategorię')
  expect(screen.getByRole('heading', { name: 'Pytanie 4' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: 'Pytanie 5' })).toBeNull()
})

test('returns focus to the same field after rotating to a wide screen and back', async () => {
  await openPhone()
  await userEvent.click(screen.getByLabelText('Poprawna odpowiedź'))
  setWide(true)
  await screen.findByRole('navigation', { name: 'Kategorie' })
  await waitFor(() => expect(document.activeElement?.tagName).toBe('INPUT'))
  const wideField = document.activeElement as HTMLInputElement
  expect(wideField.closest('section')?.querySelector('h2')?.textContent).toBe('Pytanie 5')
  expect(wideField.labels?.[0].textContent).toContain('Poprawna odpowiedź')
  setWide(false)
  await screen.findByLabelText('Wybierz kategorię')
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Poprawna odpowiedź')))
})

test('does not move focus after rotating when nothing had focus', async () => {
  await openPhone()
  setWide(true)
  await screen.findByRole('navigation', { name: 'Kategorie' })
  expect(document.activeElement).toBe(document.body)
})

test('does not scroll the page when the quiz name in the top bar gets focus', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    await openPhone()
    await userEvent.click(screen.getByRole('button', { name: 'Więcej opcji' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Zmień nazwę quizu' }))
    const scroll = Element.prototype.scrollIntoView as ReturnType<typeof vi.fn>
    scroll.mockClear()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400)
    })
    expect(scroll.mock.contexts).not.toContain(screen.getByLabelText('Nazwa quizu'))
  } finally {
    vi.useRealTimers()
  }
})

test('tells screen readers that the clip chips are collapsed', async () => {
  await openPhone(`/quizzes/${QUIZ_ID}/edit?c=3`)
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 2' }))
  for (const name of ['Od 0:42', 'Do 1:05', 'Dźwięk: wł.']) {
    expect(screen.getByRole('button', { name }).getAttribute('aria-expanded')).toBe('false')
  }
})

test('closes the menu when focus moves out of it', async () => {
  await openPhone()
  await userEvent.click(screen.getByRole('button', { name: 'Więcej opcji' }))
  expect(screen.getByRole('menuitem', { name: 'Usuń quiz' })).toBeTruthy()
  await userEvent.tab()
  await userEvent.tab()
  expect(screen.queryByRole('menuitem')).toBeNull()
})

test('keeps the menu open while focus moves between its items', async () => {
  await openPhone()
  await userEvent.click(screen.getByRole('button', { name: 'Więcej opcji' }))
  await userEvent.keyboard('{ArrowDown}')
  expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Usuń quiz' }))
  expect(screen.getAllByRole('menuitem')).toHaveLength(2)
})

test('puts focus back on the menu button after renaming', async () => {
  await openPhone()
  await userEvent.click(screen.getByRole('button', { name: 'Więcej opcji' }))
  await userEvent.click(screen.getByRole('menuitem', { name: 'Zmień nazwę quizu' }))
  await userEvent.type(screen.getByLabelText('Nazwa quizu'), '!')
  await userEvent.click(document.body)
  await waitFor(() => expect(screen.queryByLabelText('Nazwa quizu')).toBeNull())
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Więcej opcji' }))
})
