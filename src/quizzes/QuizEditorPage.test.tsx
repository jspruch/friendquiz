import { act, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Session } from '@supabase/supabase-js'
import { createMemoryHistory } from '@tanstack/react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '@/App'
import { AuthProvider } from '@/auth/AuthProvider'
import { TYPING_SAVE_DELAY_MS } from '@/editor/autosave'
import { forgetImageUrl } from '@/editor/images'
import type { Question } from '@/editor/types'

type Category = { id: string; position: number; name: string }
type Update = { table: string; id: string; patch: Record<string, unknown> }

const mocks = vi.hoisted(() => {
  const db = {
    quiz: { id: '', name: '' },
    categories: [] as unknown[],
    questions: [] as unknown[],
    failQuestionUpdates: 0,
    failAllQuestionUpdates: false,
    failCategoryUpdates: false,
    gate: null as null | ((patch: Record<string, unknown>) => Promise<void> | undefined),
    lateAnswer: null as null | ((patch: Record<string, unknown>) => Promise<void> | undefined),
    serverText: null as string | null,
    updates: [] as unknown[],
    deletedQuizzes: [] as string[],
    swaps: [] as unknown[],
  }
  const auth = {
    onAuthStateChange: vi.fn(),
    signInWithOAuth: vi.fn(),
    signOut: vi.fn(),
  }
  return {
    db,
    auth,
    from: vi.fn(),
    rpc: vi.fn(),
    list: vi.fn(),
    remove: vi.fn(),
    upload: vi.fn(),
    createSignedUrl: vi.fn(),
  }
})

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: mocks.auth,
    from: mocks.from,
    rpc: mocks.rpc,
    storage: {
      from: () => ({
        list: mocks.list,
        remove: mocks.remove,
        upload: mocks.upload,
        createSignedUrl: mocks.createSignedUrl,
      }),
    },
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
  return !/^[ \t\n\r\u00a0\u3000\u200b\ufeff]*$/.test(text)
}

function isComplete(question: Question) {
  const media =
    question.media_type === 'image'
      ? filled(question.image_path ?? '')
      : question.media_type === 'youtube'
        ? filled(question.youtube_url ?? '')
        : true
  return (
    (filled(question.text) || question.media_type !== 'none') &&
    (question.category_id === null
      ? question.answer_number !== null
      : question.question_type === 'choice'
        ? [question.option_a, question.option_b, question.option_c].every(filled) &&
          question.correct_option !== null
        : filled(question.answer)) &&
    media
  )
}

function blank(overrides: Partial<Question>): Question {
  const question: Question = {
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
    yt_audio_only: false,
    is_complete: false,
    ...overrides,
  }
  return { ...question, is_complete: isComplete(question) }
}

function seed({ finished }: { finished: boolean }) {
  const db = mocks.db
  db.quiz = { id: QUIZ_ID, name: 'Świąteczny Quiz' }
  db.categories = categoryNames.map((name, index) => ({
    id: `c${index + 1}`,
    position: index + 1,
    name,
  }))
  const questions: Question[] = []
  for (let category = 1; category <= 9; category += 1) {
    for (let position = 1; position <= 5; position += 1) {
      const empty = !finished && category === 2 && position === 5
      questions.push(
        blank({
          id: `q-${category}-${position}`,
          category_id: `c${category}`,
          position,
          text: empty ? '' : `Pytanie ${category}.${position}`,
          answer: empty ? '' : `Odpowiedź ${category}.${position}`,
        }),
      )
    }
  }
  questions.push(
    blank({
      id: 'tb-1',
      position: 1,
      text: finished ? 'Dogrywka' : '',
      answer_number: finished ? 1 : null,
    }),
  )
  db.questions = questions
  db.failQuestionUpdates = 0
  db.failAllQuestionUpdates = false
  db.failCategoryUpdates = false
  db.gate = null
  db.lateAnswer = null
  db.serverText = null
  db.updates = []
  db.deletedQuizzes = []
  db.swaps = []
}

function overview() {
  const questions = mocks.db.questions as Question[]
  const categories = mocks.db.categories as Category[]
  const completed = questions.filter((question) => question.is_complete).length
  return {
    id: mocks.db.quiz.id,
    name: mocks.db.quiz.name,
    updated_at: '2026-12-20T10:00:00Z',
    completed_questions: completed,
    is_finished: completed === 46 && categories.every((category) => filled(category.name)),
  }
}

function sorted<T extends { position: number }>(rows: T[]) {
  return [...rows].sort((a, b) => a.position - b.position)
}

beforeEach(() => {
  vi.resetAllMocks()
  window.scrollTo = vi.fn()
  seed({ finished: false })
  mocks.auth.signOut.mockResolvedValue({ error: null })
  mocks.list.mockResolvedValue({ data: [], error: null })
  mocks.remove.mockResolvedValue({ error: null })
  mocks.upload.mockResolvedValue({ data: {}, error: null })
  mocks.createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://signed/1' }, error: null })
  mocks.rpc.mockImplementation((name: string, args: { a: string; b: string }) => {
    if (name !== 'swap_questions') return Promise.resolve({ data: null, error: null })
    mocks.db.swaps.push(args)
    const questions = mocks.db.questions as Question[]
    const first = questions.find((question) => question.id === args.a)
    const second = questions.find((question) => question.id === args.b)
    if (first && second) {
      const position = first.position
      first.position = second.position
      second.position = position
    }
    return Promise.resolve({ data: null, error: null })
  })
  mocks.from.mockImplementation((table: string) => {
    const db = mocks.db
    if (table === 'quiz_overview') {
      return {
        select: () => ({
          order: () => Promise.resolve({ data: [overview()], error: null }),
          eq: () => ({
            maybeSingle: () => Promise.resolve({ data: overview(), error: null }),
          }),
        }),
      }
    }
    if (table === 'categories') {
      return {
        select: () => ({
          eq: () => ({
            order: () =>
              Promise.resolve({ data: sorted(db.categories as Category[]), error: null }),
          }),
        }),
        update: (patch: Record<string, unknown>) => ({
          eq: (_column: string, id: string) => {
            db.updates.push({ table, id, patch })
            if (db.failCategoryUpdates) return Promise.resolve({ error: new Error('boom') })
            const row = (db.categories as Category[]).find((category) => category.id === id)
            Object.assign(row ?? {}, patch)
            return Promise.resolve({ error: null })
          },
        }),
      }
    }
    if (table === 'questions') {
      return {
        select: () => ({
          eq: () => ({
            order: () => {
              const rows = (db.questions as Question[]).map((question) =>
                db.serverText !== null && question.id === 'q-2-5'
                  ? { ...question, text: db.serverText }
                  : { ...question },
              )
              return Promise.resolve({ data: sorted(rows), error: null })
            },
          }),
        }),
        update: (patch: Record<string, unknown>) => ({
          eq: (_column: string, id: string) => ({
            select: () => ({
              single: () => {
                db.updates.push({ table, id, patch })
                const apply = () => {
                  if (db.failAllQuestionUpdates || db.failQuestionUpdates > 0) {
                    db.failQuestionUpdates = Math.max(0, db.failQuestionUpdates - 1)
                    return { data: null, error: new Error('boom') }
                  }
                  const row = (db.questions as Question[]).find((question) => question.id === id)
                  if (!row) return { data: null, error: new Error('missing') }
                  Object.assign(row, patch)
                  row.is_complete = isComplete(row)
                  return { data: { ...row }, error: null }
                }
                const gate = db.gate?.(patch)
                if (gate) return gate.then(apply)
                const answer = apply()
                const late = db.lateAnswer?.(patch)
                return late ? late.then(() => answer) : Promise.resolve(answer)
              },
            }),
          }),
        }),
      }
    }
    if (table === 'quizzes') {
      return {
        update: (patch: Record<string, unknown>) => ({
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
})

function renderApp(path = `/quizzes/${QUIZ_ID}/edit`) {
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

const SAVED = '✓ Zapisano wszystkie zmiany'
const PAST_SAVE_DELAY_MS = TYPING_SAVE_DELAY_MS + 400
const FAILED = 'Nie udało się zapisać.'
const waitLong = { timeout: 4000 }

async function openEditor(path?: string) {
  const rendered = renderApp(path)
  await screen.findByLabelText('Nazwa quizu')
  return rendered
}

function updates() {
  return mocks.db.updates as Update[]
}

function navRow(name: RegExp) {
  return within(screen.getByRole('navigation', { name: 'Kategorie' })).getByRole('button', { name })
}

test('opens the first category', async () => {
  await openEditor()
  expect((await screen.findByLabelText('Kategoria 1 · nazwa') as HTMLInputElement).value).toBe(
    'Tradycje',
  )
  expect(navRow(/Tradycje/).getAttribute('aria-current')).toBe('true')
})

test('opens the category named in the address', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=3`)
  expect((screen.getByLabelText('Kategoria 3 · nazwa') as HTMLInputElement).value).toBe(
    'Filmy świąteczne',
  )
  expect(navRow(/Filmy świąteczne/).getAttribute('aria-current')).toBe('true')
})

test('opens the tie-breakers when the address asks for them', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=tb`)
  expect(screen.getByRole('heading', { name: 'Dogrywka' })).toBeTruthy()
  expect(screen.getAllByRole('heading', { name: 'Pytanie dogrywkowe' })).toHaveLength(1)
  expect(navRow(/Dogrywka/).getAttribute('aria-current')).toBe('true')
})

test('opens the first category when the address names one that does not exist', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=12`)
  expect(screen.getByLabelText('Kategoria 1 · nazwa')).toBeTruthy()
})

test('opens only the first unfinished question of a category', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  expect(screen.getByRole('heading', { name: 'Pytanie 5' })).toBeTruthy()
  expect(screen.getAllByLabelText('Treść pytania')).toHaveLength(1)
  expect(screen.getByRole('button', { name: 'Edytuj pytanie 1' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Edytuj pytanie 5' })).toBeNull()
})

test('opens several questions of a category at once', async () => {
  await openEditor()
  expect(screen.queryByLabelText('Treść pytania')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 2' }))
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 4' }))
  expect(screen.getAllByLabelText('Treść pytania')).toHaveLength(2)
  expect(screen.getByRole('heading', { name: 'Pytanie 2' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Pytanie 4' })).toBeTruthy()
})

test('collapses an open question back to its row and puts the focus on its edit button', async () => {
  const { history } = await openEditor()
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 4' }))
  await waitFor(() => expect(history.location.search).toBe('?c=1&q=4'))
  await userEvent.click(screen.getByRole('button', { name: 'Zwiń pytanie' }))
  expect(screen.queryByRole('heading', { name: 'Pytanie 4' })).toBeNull()
  const edit = screen.getByRole('button', { name: 'Edytuj pytanie 4' })
  await waitFor(() => expect(document.activeElement).toBe(edit))
  await waitFor(() => expect(history.location.search).toBe('?c=1'))
})

test('keeps the other open questions and the address when one of them collapses', async () => {
  const { history } = await openEditor()
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 2' }))
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 4' }))
  await waitFor(() => expect(history.location.search).toBe('?c=1&q=4'))
  const second = screen.getByRole('heading', { name: 'Pytanie 2' }).closest('section') as HTMLElement
  await userEvent.click(within(second).getByRole('button', { name: 'Zwiń pytanie' }))
  expect(screen.getByRole('heading', { name: 'Pytanie 4' })).toBeTruthy()
  expect(history.location.search).toBe('?c=1&q=4')
})

test('keeps the page where it is when a question opens', async () => {
  const { history } = await openEditor()
  await waitFor(() => expect(window.scrollTo).toHaveBeenCalled())
  vi.mocked(window.scrollTo).mockClear()
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 4' }))
  await waitFor(() => expect(history.location.search).toBe('?c=1&q=4'))
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(window.scrollTo).not.toHaveBeenCalled()
})

test('saves a typed question', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  await userEvent.type(screen.getByLabelText('Treść pytania'), 'Nowe pytanie')
  expect(updates()).toEqual([])
  await waitFor(
    () =>
      expect(updates()).toEqual([
        { table: 'questions', id: 'q-2-5', patch: { text: 'Nowe pytanie' } },
      ]),
    waitLong,
  )
  await screen.findByText(SAVED)
})

test('shows the progress of each category', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  expect(navRow(/Tradycje/).textContent).toContain('5/5')
  expect(navRow(/Sporty zimowe/).textContent).toContain('4/5')
  expect(navRow(/Dogrywka/).textContent).toContain('0/1')
  expect(screen.getByText('Struktura · 44/46')).toBeTruthy()
})

test('updates the progress after a question is filled in', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  await userEvent.type(screen.getByLabelText('Treść pytania'), 'Pytanie')
  await userEvent.type(screen.getByLabelText('Poprawna odpowiedź'), 'Odpowiedź')
  await userEvent.tab()
  await waitFor(() => expect(navRow(/Sporty zimowe/).textContent).toContain('5/5'), waitLong)
  expect(screen.getByText('Struktura · 45/46')).toBeTruthy()
})

test('keeps the progress when the answers to two saves arrive in the wrong order', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  const from = mocks.from.getMockImplementation()!
  let release: () => void = () => {}
  mocks.from.mockImplementation((table: string) => {
    if (table !== 'questions') return from(table)
    const real = from(table)
    return {
      ...real,
      update: (patch: Record<string, unknown>) => {
        const request = real.update(patch)
        return {
          eq: (column: string, id: string) => ({
            select: () => ({
              single: () => {
                const response = request.eq(column, id).select().single()
                if (patch.text === undefined) return response
                return response.then(
                  (value: unknown) =>
                    new Promise((resolve) => {
                      release = () => resolve(value)
                    }),
                )
              },
            }),
          }),
        }
      },
    }
  })
  await userEvent.type(screen.getByLabelText('Treść pytania'), 'Pytanie')
  await userEvent.tab()
  await waitFor(() => expect(updates()).toHaveLength(1), waitLong)
  await userEvent.type(screen.getByLabelText('Poprawna odpowiedź'), 'Odpowiedź')
  await userEvent.tab()
  await waitFor(() => expect(screen.getByText('Struktura · 45/46')).toBeTruthy(), waitLong)
  await act(async () => release())
  await new Promise((resolve) => setTimeout(resolve, 200))
  expect(screen.getByText('Struktura · 45/46')).toBeTruthy()
  expect(navRow(/Sporty zimowe/).textContent).toContain('5/5')
})

test('keeps unsaved text when leaving', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  await userEvent.type(screen.getByLabelText('Treść pytania'), 'Ostatnie litery')
  await userEvent.click(screen.getByRole('link', { name: '← Wszystkie quizy' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Moje quizy' })).toBeTruthy()
  expect(updates()).toEqual([
    { table: 'questions', id: 'q-2-5', patch: { text: 'Ostatnie litery' } },
  ])
})

test('leaves without a warning when everything is saved', async () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  await userEvent.type(screen.getByLabelText('Treść pytania'), 'Tekst')
  await userEvent.click(screen.getByRole('link', { name: '← Wszystkie quizy' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Moje quizy' })).toBeTruthy()
  expect(confirm).not.toHaveBeenCalled()
})

test('warns before leaving with text that could not be saved', async () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
  mocks.db.failAllQuestionUpdates = true
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  await userEvent.type(screen.getByLabelText('Treść pytania'), 'Tekst')
  await userEvent.click(screen.getByRole('link', { name: '← Wszystkie quizy' }))
  await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1))
  expect(screen.getByLabelText('Nazwa quizu')).toBeTruthy()
  expect((screen.getByLabelText('Treść pytania') as HTMLTextAreaElement).value).toBe('Tekst')
  confirm.mockReturnValue(true)
  await userEvent.click(screen.getByRole('link', { name: '← Wszystkie quizy' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Moje quizy' })).toBeTruthy()
})

test('refreshes the quiz list when a save finishes after the editor is closed', async () => {
  mocks.db.failAllQuestionUpdates = true
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  await userEvent.type(screen.getByLabelText('Treść pytania'), 'Pytanie')
  await userEvent.tab()
  await userEvent.type(screen.getByLabelText('Poprawna odpowiedź'), 'Odpowiedź')
  await userEvent.tab()
  expect((await screen.findByRole('alert')).textContent).toContain(FAILED)
  mocks.db.failAllQuestionUpdates = false
  mocks.db.failQuestionUpdates = 2
  let gate: Promise<void> | null = null
  let openGate = () => {}
  const from = mocks.from.getMockImplementation()!
  mocks.from.mockImplementation((table: string) => {
    if (table !== 'questions') return from(table)
    const real = from(table)
    return {
      ...real,
      update: (patch: Record<string, unknown>) => {
        const request = real.update(patch)
        return {
          eq: (column: string, id: string) => ({
            select: () => ({
              single: () => {
                const send = () => request.eq(column, id).select().single()
                return gate ? gate.then(send) : send()
              },
            }),
          }),
        }
      },
    }
  })
  vi.spyOn(window, 'confirm').mockImplementation(() => {
    gate = new Promise<void>((resolve) => {
      openGate = resolve
    })
    return true
  })
  await userEvent.click(screen.getByRole('link', { name: '← Wszystkie quizy' }))
  expect(await screen.findByText('44/46 pytań')).toBeTruthy()
  await act(async () => openGate())
  expect(await screen.findByText('45/46 pytań')).toBeTruthy()
})

test('explains a failed save and retries', async () => {
  mocks.db.failQuestionUpdates = 1
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  await userEvent.type(screen.getByLabelText('Treść pytania'), 'Tekst')
  await userEvent.tab()
  expect((await screen.findByRole('alert')).textContent).toContain(FAILED)
  expect((screen.getByLabelText('Treść pytania') as HTMLTextAreaElement).value).toBe('Tekst')
  await userEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }))
  await screen.findByText(SAVED)
  expect(updates().at(-1)).toEqual({
    table: 'questions',
    id: 'q-2-5',
    patch: { text: 'Tekst' },
  })
  expect((screen.getByLabelText('Treść pytania') as HTMLTextAreaElement).value).toBe('Tekst')
})

test('keeps text that could not be saved after switching category and back', async () => {
  mocks.db.failAllQuestionUpdates = true
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  await userEvent.type(screen.getByLabelText('Treść pytania'), 'Nowe')
  await userEvent.tab()
  expect((await screen.findByRole('alert')).textContent).toContain(FAILED)
  await userEvent.click(navRow(/Tradycje/))
  await screen.findByLabelText('Kategoria 1 · nazwa')
  await userEvent.click(navRow(/Sporty zimowe/))
  await screen.findByLabelText('Kategoria 2 · nazwa')
  const field = screen.getByLabelText('Treść pytania') as HTMLTextAreaElement
  expect(field.value).toBe('Nowe')
  mocks.db.failAllQuestionUpdates = false
  await userEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }))
  await screen.findByText(SAVED)
  expect(updates().at(-1)?.patch).toEqual({ text: 'Nowe' })
  await userEvent.type(field, 'X')
  await userEvent.tab()
  await waitFor(() => expect(updates().at(-1)?.patch).toEqual({ text: 'NoweX' }), waitLong)
  await userEvent.click(screen.getByRole('link', { name: '← Wszystkie quizy' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Moje quizy' })).toBeTruthy()
  await new Promise((resolve) => setTimeout(resolve, 300))
  expect(updates().at(-1)?.patch).toEqual({ text: 'NoweX' })
  expect((mocks.db.questions as Question[]).find((item) => item.id === 'q-2-5')?.text).toBe(
    'NoweX',
  )
})

test('clears a question whose last save failed without sending the old text', async () => {
  mocks.db.failAllQuestionUpdates = true
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  await userEvent.type(screen.getByLabelText('Treść pytania'), 'Stary tekst')
  await userEvent.tab()
  expect((await screen.findByRole('alert')).textContent).toContain(FAILED)
  const before = updates().length
  mocks.db.failAllQuestionUpdates = false
  await userEvent.click(screen.getByRole('button', { name: 'Wyczyść pytanie' }))
  await userEvent.click(
    within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Wyczyść' }),
  )
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  expect((screen.getByLabelText('Treść pytania') as HTMLTextAreaElement).value).toBe('')
  await new Promise((resolve) => setTimeout(resolve, PAST_SAVE_DELAY_MS))
  const sent = updates().slice(before)
  expect(sent).toHaveLength(1)
  expect(sent[0].patch).toMatchObject({ text: '', answer: '', media_type: 'none' })
  expect((mocks.db.questions as Question[]).find((item) => item.id === 'q-2-5')?.text).toBe('')
})

test('keeps the question as it was when clearing fails', async () => {
  mocks.db.failAllQuestionUpdates = true
  await openEditor()
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 1' }))
  const field = screen.getByLabelText('Treść pytania') as HTMLTextAreaElement
  await userEvent.type(field, ' dopisek')
  await userEvent.tab()
  expect((await screen.findByRole('alert')).textContent).toContain(FAILED)
  expect(updates()).toHaveLength(1)
  await userEvent.click(screen.getByRole('button', { name: 'Wyczyść pytanie' }))
  await userEvent.click(
    within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Wyczyść' }),
  )
  expect(await screen.findByText('Nie udało się wyczyścić pytania. Spróbuj ponownie.')).toBeTruthy()
  expect(updates()).toHaveLength(2)
  expect(field.value).toBe('Pytanie 1.1')
  expect(screen.queryByText(FAILED)).toBeNull()
  await new Promise((resolve) => setTimeout(resolve, PAST_SAVE_DELAY_MS))
  expect(updates()).toHaveLength(2)
  expect((mocks.db.questions as Question[]).find((item) => item.id === 'q-1-1')?.text).toBe(
    'Pytanie 1.1',
  )
})

test('keeps typed text when the quiz is loaded again with another value', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  const field = screen.getByLabelText('Treść pytania') as HTMLTextAreaElement
  await userEvent.type(field, 'Moje słowa')
  mocks.db.serverText = 'Stara wersja'
  await act(async () => {
    window.dispatchEvent(new Event('visibilitychange'))
  })
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(field.value).toBe('Moje słowa')
  await waitFor(() => expect(updates()).toHaveLength(1), waitLong)
  expect(field.value).toBe('Moje słowa')
})

test('keeps saved text when a refetch that started earlier lands with the old value', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  const from = mocks.from.getMockImplementation()!
  let release: () => void = () => {}
  mocks.from.mockImplementation((table: string) => {
    if (table !== 'questions') return from(table)
    return {
      ...from(table),
      select: () => ({
        eq: () => ({
          order: () => {
            const snapshot = sorted((mocks.db.questions as Question[]).map((q) => ({ ...q })))
            return new Promise((resolve) => {
              release = () => resolve({ data: snapshot, error: null })
            })
          },
        }),
      }),
    }
  })
  const field = screen.getByLabelText('Treść pytania') as HTMLTextAreaElement
  await userEvent.type(field, 'Abc')
  await act(async () => {
    window.dispatchEvent(new Event('visibilitychange'))
  })
  await waitFor(() => expect(updates()).toHaveLength(1), waitLong)
  await screen.findByText(SAVED)
  await act(async () => release())
  await new Promise((resolve) => setTimeout(resolve, PAST_SAVE_DELAY_MS))
  expect(field.value).toBe('Abc')
  expect(updates().map((update) => update.patch)).toEqual([{ text: 'Abc' }])
  expect((mocks.db.questions as Question[]).find((item) => item.id === 'q-2-5')?.text).toBe('Abc')
})

test('swaps two questions', async () => {
  await openEditor()
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 1' }))
  await userEvent.click(screen.getByRole('button', { name: 'Przesuń w dół' }))
  await waitFor(() => expect(mocks.db.swaps).toEqual([{ a: 'q-1-1', b: 'q-1-2' }]))
  const moved = await screen.findByRole('heading', { name: 'Pytanie 2' })
  const card = moved.closest('section') as HTMLElement
  expect((within(card).getByLabelText('Treść pytania') as HTMLTextAreaElement).value).toBe(
    'Pytanie 1.1',
  )
  expect(screen.getByText('Pytanie 1.2').previousElementSibling?.textContent).toBe('P1')
})

test('does not move the first question up or the last one down', async () => {
  await openEditor()
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 1' }))
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 5' }))
  const buttons = screen.getAllByRole('button', { name: 'Przesuń w górę' })
  expect((buttons[0] as HTMLButtonElement).disabled).toBe(true)
  const down = screen.getAllByRole('button', { name: 'Przesuń w dół' })
  expect((down[1] as HTMLButtonElement).disabled).toBe(true)
})

test('clears a question after confirming', async () => {
  await openEditor()
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 1' }))
  await userEvent.click(screen.getByRole('button', { name: 'Wyczyść pytanie' }))
  expect(updates()).toEqual([])
  await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Wyczyść' }))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  expect(updates()).toHaveLength(1)
  expect(updates()[0].id).toBe('q-1-1')
  expect(updates()[0].patch).toMatchObject({ text: '', answer: '', media_type: 'none' })
  expect((screen.getByLabelText('Treść pytania') as HTMLTextAreaElement).value).toBe('')
  expect(navRow(/Tradycje/).textContent).toContain('4/5')
  await new Promise((resolve) => setTimeout(resolve, PAST_SAVE_DELAY_MS))
  expect(updates()).toHaveLength(1)
})

test('keeps the clear dialog open when clearing fails', async () => {
  await openEditor()
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 1' }))
  await userEvent.click(screen.getByRole('button', { name: 'Wyczyść pytanie' }))
  mocks.db.failQuestionUpdates = 1
  await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Wyczyść' }))
  expect(await screen.findByText('Nie udało się wyczyścić pytania. Spróbuj ponownie.')).toBeTruthy()
  expect(screen.getByRole('alertdialog')).toBeTruthy()
  expect((screen.getByLabelText('Treść pytania') as HTMLTextAreaElement).value).toBe(
    'Pytanie 1.1',
  )
})

test('moves focus to the question text after opening a question', async () => {
  await openEditor()
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 2' }))
  expect(document.activeElement).toBe(screen.getByLabelText('Treść pytania'))
})

test('does not take focus for a question that is open from the start', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  expect(document.activeElement).not.toBe(screen.getByLabelText('Treść pytania'))
})

test('returns focus to the clear button after clearing a question', async () => {
  await openEditor()
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 1' }))
  await userEvent.click(screen.getByRole('button', { name: 'Wyczyść pytanie' }))
  await userEvent.click(
    within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Wyczyść' }),
  )
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  await waitFor(() =>
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Wyczyść pytanie' })),
  )
})

test('returns focus to the clear button after closing the dialog with Escape', async () => {
  await openEditor()
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 1' }))
  const clear = screen.getByRole('button', { name: 'Wyczyść pytanie' })
  await userEvent.click(clear)
  await screen.findByRole('alertdialog')
  await userEvent.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  await waitFor(() => expect(document.activeElement).toBe(clear))
})

test('removes the failed move message after a successful move', async () => {
  await openEditor()
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 1' }))
  mocks.rpc.mockImplementationOnce(() => Promise.resolve({ data: null, error: new Error('boom') }))
  await userEvent.click(screen.getByRole('button', { name: 'Przesuń w dół' }))
  expect(await screen.findByText('Nie udało się zmienić kolejności. Spróbuj ponownie.')).toBeTruthy()
  await userEvent.click(screen.getByRole('button', { name: 'Przesuń w dół' }))
  await waitFor(() => expect(mocks.db.swaps).toHaveLength(1))
  await waitFor(() =>
    expect(screen.queryByText('Nie udało się zmienić kolejności. Spróbuj ponownie.')).toBeNull(),
  )
})

test('removes the failed move message when another category is opened', async () => {
  await openEditor()
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 1' }))
  mocks.rpc.mockImplementationOnce(() => Promise.resolve({ data: null, error: new Error('boom') }))
  await userEvent.click(screen.getByRole('button', { name: 'Przesuń w dół' }))
  await screen.findByText('Nie udało się zmienić kolejności. Spróbuj ponownie.')
  await userEvent.click(navRow(/Sporty zimowe/))
  await screen.findByLabelText('Kategoria 2 · nazwa')
  expect(screen.queryByText('Nie udało się zmienić kolejności. Spróbuj ponownie.')).toBeNull()
  await userEvent.click(navRow(/Tradycje/))
  await screen.findByLabelText('Kategoria 1 · nazwa')
  expect(screen.queryByText('Nie udało się zmienić kolejności. Spróbuj ponownie.')).toBeNull()
})

test('renames the quiz', async () => {
  await openEditor()
  const field = screen.getByLabelText('Nazwa quizu')
  await userEvent.clear(field)
  await userEvent.type(field, '  Nowa nazwa  ')
  await userEvent.tab()
  await waitFor(() =>
    expect(updates()).toContainEqual({
      table: 'quizzes',
      id: QUIZ_ID,
      patch: { name: 'Nowa nazwa' },
    }),
  )
})

test('does not save an empty quiz name', async () => {
  await openEditor()
  const field = screen.getByLabelText('Nazwa quizu')
  await userEvent.clear(field)
  await userEvent.tab()
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(updates()).toEqual([])
})

test('refuses an empty quiz name and does not say everything is saved', async () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
  await openEditor()
  const field = screen.getByLabelText('Nazwa quizu') as HTMLInputElement
  await userEvent.clear(field)
  await userEvent.tab()
  expect(await screen.findByText('Wpisz nazwę quizu.')).toBeTruthy()
  expect(field.getAttribute('aria-invalid')).toBe('true')
  const described = document.getElementById(field.getAttribute('aria-describedby') ?? '')
  expect(described?.textContent).toBe('Wpisz nazwę quizu.')
  expect(screen.queryByText(SAVED)).toBeNull()
  expect(updates()).toEqual([])
  await userEvent.click(screen.getByRole('link', { name: '← Wszystkie quizy' }))
  await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1))
  expect(screen.getByLabelText('Nazwa quizu')).toBeTruthy()
})

test('refuses a quiz name made of zero-width spaces', async () => {
  await openEditor()
  const field = screen.getByLabelText('Nazwa quizu')
  await userEvent.clear(field)
  await userEvent.type(field, '\u200b\u00a0')
  await userEvent.tab()
  expect(await screen.findByText('Wpisz nazwę quizu.')).toBeTruthy()
  expect(updates()).toEqual([])
})

test('saves a quiz name typed after an empty one was refused', async () => {
  await openEditor()
  const field = screen.getByLabelText('Nazwa quizu')
  await userEvent.clear(field)
  await userEvent.tab()
  await screen.findByText('Wpisz nazwę quizu.')
  await userEvent.type(field, 'Nowa nazwa')
  await userEvent.tab()
  await waitFor(() =>
    expect(updates()).toEqual([{ table: 'quizzes', id: QUIZ_ID, patch: { name: 'Nowa nazwa' } }]),
  )
  await screen.findByText(SAVED)
  expect(screen.queryByText('Wpisz nazwę quizu.')).toBeNull()
  expect(field.getAttribute('aria-invalid')).toBeNull()
})

test('limits the quiz name to 100 characters', async () => {
  await openEditor()
  expect((screen.getByLabelText('Nazwa quizu') as HTMLInputElement).maxLength).toBe(100)
})

test('renames a category', async () => {
  await openEditor()
  const field = screen.getByLabelText('Kategoria 1 · nazwa')
  await userEvent.clear(field)
  await userEvent.type(field, 'Nowa kategoria')
  await userEvent.tab()
  await waitFor(() =>
    expect(updates()).toContainEqual({
      table: 'categories',
      id: 'c1',
      patch: { name: 'Nowa kategoria' },
    }),
  )
  await waitFor(() => expect(navRow(/Nowa kategoria/)).toBeTruthy())
})

test('saves a tie-breaker answer as a number', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=tb`)
  await userEvent.type(screen.getAllByLabelText('Poprawna odpowiedź (liczba)')[0], '8 849,5')
  await userEvent.tab()
  await waitFor(() =>
    expect(updates()).toContainEqual({
      table: 'questions',
      id: 'tb-1',
      patch: { answer_number: 8849.5 },
    }),
  )
})

test('deletes the quiz and returns to the list', async () => {
  await openEditor()
  await userEvent.click(screen.getByRole('button', { name: 'Usuń quiz' }))
  await userEvent.click(
    within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Usuń quiz' }),
  )
  expect(await screen.findByRole('heading', { level: 1, name: 'Moje quizy' })).toBeTruthy()
  expect(mocks.db.deletedQuizzes).toEqual([QUIZ_ID])
  expect(mocks.list).toHaveBeenCalledWith(`u1/${QUIZ_ID}`, { limit: 1000 })
})

test('removes the images of the loaded quiz even when the address spells its id differently', async () => {
  const stored = 'abcdefab-abcd-4abc-8abc-abcdefabcdef'
  mocks.db.quiz.id = stored
  await openEditor(`/quizzes/${stored.toUpperCase()}/edit`)
  await userEvent.click(screen.getByRole('button', { name: 'Usuń quiz' }))
  await userEvent.click(
    within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Usuń quiz' }),
  )
  expect(await screen.findByRole('heading', { level: 1, name: 'Moje quizy' })).toBeTruthy()
  expect(mocks.list).toHaveBeenCalledWith(`u1/${stored}`, { limit: 1000 })
  expect(mocks.db.deletedQuizzes).toEqual([stored])
})

test('stays in the editor when deleting the quiz fails', async () => {
  const from = mocks.from.getMockImplementation()!
  mocks.from.mockImplementation((table: string) =>
    table === 'quizzes'
      ? {
          delete: () => ({ eq: () => Promise.resolve({ error: new Error('boom') }) }),
        }
      : from(table),
  )
  await openEditor()
  await userEvent.click(screen.getByRole('button', { name: 'Usuń quiz' }))
  await userEvent.click(
    within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Usuń quiz' }),
  )
  expect(await screen.findByText('Nie udało się usunąć quizu. Spróbuj ponownie.')).toBeTruthy()
  expect(screen.getByLabelText('Nazwa quizu')).toBeTruthy()
})

function startButton(): { disabled: boolean; getAttribute: (name: string) => string | null } {
  const link = screen.queryByRole('link', { name: '▶ Rozpocznij grę' })
  if (link) return { disabled: false, getAttribute: (name) => link.getAttribute(name) }
  return screen.getByRole('button', { name: '▶ Rozpocznij grę' }) as HTMLButtonElement
}

test('links the start button to the teams page once the quiz is finished', async () => {
  seed({ finished: true })
  await openEditor()
  expect(
    screen.getByRole('link', { name: '▶ Rozpocznij grę' }).getAttribute('href'),
  ).toBe(`/quizzes/${QUIZ_ID}/play`)
  expect(screen.queryByRole('button', { name: '▶ Rozpocznij grę' })).toBeNull()
})

test('keeps the start control a disabled button while the quiz is unfinished', async () => {
  await openEditor()
  expect(screen.queryByRole('link', { name: '▶ Rozpocznij grę' })).toBeNull()
  expect(
    (screen.getByRole('button', { name: '▶ Rozpocznij grę' }) as HTMLButtonElement).disabled,
  ).toBe(true)
})

test('saves unsaved text before going to the teams page', async () => {
  seed({ finished: true })
  const { history } = await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 5' }))
  await userEvent.type(screen.getByLabelText('Treść pytania'), ' dopisek')
  await userEvent.click(screen.getByRole('link', { name: '▶ Rozpocznij grę' }))
  await waitFor(() => expect(history.location.pathname).toBe(`/quizzes/${QUIZ_ID}/play`))
  expect(updates()).toEqual([
    { table: 'questions', id: 'q-2-5', patch: { text: 'Pytanie 2.5 dopisek' } },
  ])
})

test('allows starting the game only when the quiz is finished', async () => {
  await openEditor()
  expect(startButton().disabled).toBe(true)
  const hint = document.getElementById(startButton().getAttribute('aria-describedby') ?? '')
  expect(hint?.textContent).toBe('Uzupełnij wszystkie pytania, aby zagrać.')
})

test('enables starting the game when everything is filled in', async () => {
  seed({ finished: true })
  await openEditor()
  expect(startButton().disabled).toBe(false)
  expect(startButton().getAttribute('aria-describedby')).toBeNull()
})

test('enables starting the game after the last question is filled in', async () => {
  seed({ finished: true })
  const last = (mocks.db.questions as Question[]).find((question) => question.id === 'q-2-5')!
  Object.assign(last, { text: '', answer: '', is_complete: false })
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  expect(startButton().disabled).toBe(true)
  await userEvent.type(screen.getByLabelText('Treść pytania'), 'Pytanie')
  await userEvent.type(screen.getByLabelText('Poprawna odpowiedź'), 'Odpowiedź')
  await userEvent.tab()
  await waitFor(() => expect(startButton().disabled).toBe(false), waitLong)
})

test('does not allow starting the game while a category has no name', async () => {
  seed({ finished: true })
  await openEditor()
  const field = screen.getByLabelText('Kategoria 1 · nazwa')
  expect(startButton().disabled).toBe(false)
  await userEvent.clear(field)
  await userEvent.tab()
  await waitFor(() => expect(startButton().disabled).toBe(true), waitLong)
})

test('does not allow starting the game when the database does not count a category name', async () => {
  seed({ finished: true })
  ;(mocks.db.categories as Category[])[0].name = '\u200b'
  await openEditor()
  expect(startButton().disabled).toBe(true)
})

test('asks the database again after a rename before allowing the game to start', async () => {
  seed({ finished: true })
  await openEditor()
  expect(startButton().disabled).toBe(false)
  const field = screen.getByLabelText('Kategoria 1 · nazwa')
  await userEvent.clear(field)
  await userEvent.type(field, '\u200b')
  await userEvent.tab()
  await waitFor(() => expect(startButton().disabled).toBe(true), waitLong)
})

test('asks the database again after a question is cleared', async () => {
  seed({ finished: true })
  await openEditor()
  const overviewReads = () =>
    mocks.from.mock.calls.filter(([table]) => table === 'quiz_overview').length
  const before = overviewReads()
  await userEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 1' }))
  await userEvent.click(screen.getByRole('button', { name: 'Wyczyść pytanie' }))
  await userEvent.click(
    within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Wyczyść' }),
  )
  await waitFor(() => expect(startButton().disabled).toBe(true))
  expect(overviewReads()).toBeGreaterThan(before)
})

test('goes to the next and the previous category', async () => {
  const { history } = await openEditor()
  expect(screen.queryByRole('link', { name: /^← Kategoria/ })).toBeNull()
  await userEvent.click(screen.getByRole('link', { name: 'Kategoria 2 →' }))
  expect(await screen.findByLabelText('Kategoria 2 · nazwa')).toBeTruthy()
  expect(history.location.search).toBe('?c=2')
  await userEvent.click(screen.getByRole('link', { name: '← Kategoria 1' }))
  expect(await screen.findByLabelText('Kategoria 1 · nazwa')).toBeTruthy()
})

test('goes from the last category to the tie-breakers and back', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=9`)
  await userEvent.click(screen.getByRole('link', { name: 'Dogrywka →' }))
  expect(await screen.findByRole('heading', { name: 'Dogrywka' })).toBeTruthy()
  expect(screen.queryByRole('link', { name: /→$/ })).toBeNull()
  await userEvent.click(screen.getByRole('link', { name: '← Kategoria 9' }))
  expect(await screen.findByLabelText('Kategoria 9 · nazwa')).toBeTruthy()
})

test('opens a category from the list on the left', async () => {
  const { history } = await openEditor()
  await userEvent.click(navRow(/Filmy świąteczne/))
  expect(await screen.findByLabelText('Kategoria 3 · nazwa')).toBeTruthy()
  expect(history.location.search).toBe('?c=3')
  await userEvent.click(navRow(/Dogrywka/))
  expect(await screen.findByRole('heading', { name: 'Dogrywka' })).toBeTruthy()
  expect(history.location.search).toBe('?c=tb')
})

test('goes back to the list when the quiz does not exist', async () => {
  const from = mocks.from.getMockImplementation()!
  mocks.from.mockImplementation((table: string) =>
    table === 'quiz_overview'
      ? {
          select: () => ({
            order: () => Promise.resolve({ data: [], error: null }),
            eq: () => ({ maybeSingle: () => Promise.resolve({ data: null, error: null }) }),
          }),
        }
      : from(table),
  )
  const { history } = renderApp()
  expect(await screen.findByRole('heading', { level: 1, name: 'Moje quizy' })).toBeTruthy()
  expect(history.location.pathname).toBe('/quizzes')
})

function png(name = 'kadr.png') {
  return new File(['x'], name, { type: 'image/png' })
}

async function chooseImageType() {
  await userEvent.click(screen.getByRole('radio', { name: 'Obraz' }))
  return screen.findByLabelText('Plik obrazu')
}

test('uploads an image to a path built from the signed-in user and the loaded quiz', async () => {
  await openEditor(`/quizzes/${QUIZ_ID.toUpperCase()}/edit?c=2`)
  await userEvent.upload(await chooseImageType(), png())
  await waitFor(() => expect(mocks.upload).toHaveBeenCalledTimes(1), waitLong)
  expect(mocks.upload.mock.calls[0][0]).toBe(`u1/${QUIZ_ID}/q-2-5.png`)
  await waitFor(
    () =>
      expect(updates()).toContainEqual({
        table: 'questions',
        id: 'q-2-5',
        patch: { media_type: 'image', image_path: `u1/${QUIZ_ID}/q-2-5.png`, image_name: 'kadr.png' },
      }),
    waitLong,
  )
  expect(await screen.findByText('kadr.png')).toBeTruthy()
})

test('keeps the text that is waiting to be saved when an image is uploaded', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  const input = await chooseImageType()
  await userEvent.type(screen.getByLabelText('Treść pytania'), 'Wpisane przed wysłaniem')
  await userEvent.upload(input, png())
  await screen.findByText('kadr.png')
  expect((screen.getByLabelText('Treść pytania') as HTMLTextAreaElement).value).toBe(
    'Wpisane przed wysłaniem',
  )
  await waitFor(
    () =>
      expect(updates()).toContainEqual({
        table: 'questions',
        id: 'q-2-5',
        patch: { text: 'Wpisane przed wysłaniem' },
      }),
    waitLong,
  )
  await screen.findByText(SAVED)
})

test('updates the progress after an image completes a question', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  await userEvent.type(screen.getByLabelText('Treść pytania'), 'Pytanie')
  await userEvent.type(screen.getByLabelText('Poprawna odpowiedź'), 'Odpowiedź')
  await userEvent.tab()
  await waitFor(() => expect(navRow(/Sporty zimowe/).textContent).toContain('5/5'), waitLong)
  const input = await chooseImageType()
  await waitFor(() => expect(navRow(/Sporty zimowe/).textContent).toContain('4/5'), waitLong)
  await userEvent.upload(input, png())
  await screen.findByText('kadr.png')
  await waitFor(() => expect(navRow(/Sporty zimowe/).textContent).toContain('5/5'), waitLong)
})

test('keeps text that was saved while the answer to the picture row was on its way', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  const input = await chooseImageType()
  await screen.findByText(SAVED)
  const answers = holdAnswers()
  await userEvent.upload(input, png())
  await waitFor(() => expect(answers).toHaveLength(1), waitLong)
  await userEvent.type(screen.getByLabelText('Treść pytania'), 'Nowy tekst')
  await userEvent.tab()
  await waitFor(
    () =>
      expect(updates()).toContainEqual({
        table: 'questions',
        id: 'q-2-5',
        patch: { text: 'Nowy tekst' },
      }),
    waitLong,
  )
  await screen.findByText('Zapisywanie…')
  await act(async () => answers[0]())
  await screen.findByText('kadr.png')
  await screen.findByText(SAVED)
  expect((screen.getByLabelText('Treść pytania') as HTMLTextAreaElement).value).toBe('Nowy tekst')
})

test('shows an error and keeps the old image when the upload fails', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  mocks.upload.mockResolvedValue({ data: null, error: new Error('offline') })
  await userEvent.upload(await chooseImageType(), png())
  expect(await screen.findByText('Nie udało się wysłać obrazu. Spróbuj ponownie.')).toBeTruthy()
  expect(await screen.findByText(FAILED, { exact: false })).toBeTruthy()
  expect(updates().filter((update) => 'image_path' in update.patch)).toEqual([])
})

test('lets a tie-breaker carry an image', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=tb`)
  await userEvent.click(screen.getAllByRole('radio', { name: 'Obraz' })[0])
  const [input] = await screen.findAllByLabelText('Plik obrazu')
  await userEvent.upload(input, png('dogrywka.png'))
  await waitFor(() => expect(mocks.upload).toHaveBeenCalledTimes(1), waitLong)
  expect(mocks.upload.mock.calls[0][0]).toBe(`u1/${QUIZ_ID}/tb-1.png`)
})

test('keeps only the later of two quick uploads', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  const input = await chooseImageType()
  const finished: Array<() => void> = []
  mocks.upload.mockImplementation(
    () =>
      new Promise((resolve) => {
        finished.push(() => resolve({ data: {}, error: null }))
      }),
  )
  await userEvent.upload(input, png('pierwszy.png'))
  await userEvent.upload(input, new File(['y'], 'drugi.jpg', { type: 'image/jpeg' }))
  await waitFor(() => expect(finished).toHaveLength(1), waitLong)
  finished[0]()
  await waitFor(() => expect(finished).toHaveLength(2), waitLong)
  finished[1]()
  await screen.findByText('drugi.jpg')
  const saved = updates().filter((update) => 'image_path' in update.patch)
  expect(saved.at(-1)?.patch).toMatchObject({ image_name: 'drugi.jpg' })
  expect(mocks.upload.mock.calls.at(-1)?.[0]).toBe(`u1/${QUIZ_ID}/q-2-5.jpg`)
})

const PATH = `u1/${QUIZ_ID}/q-2-5.png`
const UPLOAD_ERROR = 'Nie udało się wysłać obrazu. Spróbuj ponownie.'

type HeldUpload = { path: string; finish: () => void; fail: () => void }

function holdUploads() {
  const held: HeldUpload[] = []
  mocks.upload.mockImplementation(
    (path: string) =>
      new Promise((resolve) => {
        held.push({
          path,
          finish: () => resolve({ data: {}, error: null }),
          fail: () => resolve({ data: null, error: new Error('offline') }),
        })
      }),
  )
  return held
}

function holdRowSaves() {
  const gates: Array<() => void> = []
  mocks.db.gate = (patch) =>
    patch.image_path
      ? new Promise<void>((resolve) => {
          gates.push(resolve)
        })
      : undefined
  return gates
}

function holdAnswers() {
  const answers: Array<() => void> = []
  mocks.db.lateAnswer = (patch) =>
    patch.image_path
      ? new Promise<void>((resolve) => {
          answers.push(resolve)
        })
      : undefined
  return answers
}

function seedPicture() {
  const row = (mocks.db.questions as Question[]).find((question) => question.id === 'q-2-5')
  Object.assign(row ?? {}, { media_type: 'image', image_path: PATH, image_name: 'stary.png' })
  forgetImageUrl(PATH)
}

async function startHeldUpload(file = png()) {
  const held = holdUploads()
  await userEvent.upload(await screen.findByLabelText('Plik obrazu'), file)
  await waitFor(() => expect(held).toHaveLength(1), waitLong)
  return held
}

async function observe() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 100))
  })
}

function storedQuestion() {
  return (mocks.db.questions as Question[]).find((question) => question.id === 'q-2-5') as Question
}

async function confirmClearing() {
  await userEvent.click(screen.getByRole('button', { name: 'Wyczyść pytanie' }))
  await userEvent.click(
    within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Wyczyść' }),
  )
}

const clearsTheRow = (update: Update) => 'yt_hide_title' in update.patch

test('counts a running upload as unsaved work', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  await chooseImageType()
  await screen.findByText(SAVED)
  const held = await startHeldUpload()
  expect(screen.getByText('Zapisywanie…')).toBeTruthy()
  const closing = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(closing)
  expect(closing.defaultPrevented).toBe(true)
  await act(async () => held[0].finish())
  await screen.findByText(SAVED)
  const closed = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(closed)
  expect(closed.defaultPrevented).toBe(false)
})

test('waits for a running upload before leaving the editor', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  await chooseImageType()
  const held = await startHeldUpload()
  await userEvent.click(screen.getByRole('link', { name: '← Wszystkie quizy' }))
  await observe()
  expect(screen.queryByRole('heading', { level: 1, name: 'Moje quizy' })).toBeNull()
  expect(updates().filter((update) => 'image_path' in update.patch)).toEqual([])
  await act(async () => held[0].finish())
  expect(await screen.findByRole('heading', { level: 1, name: 'Moje quizy' })).toBeTruthy()
  expect(storedQuestion().image_path).toBe(PATH)
})

test('shows the failure of an upload after switching category and back', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  await chooseImageType()
  const held = await startHeldUpload()
  await userEvent.click(screen.getByRole('link', { name: 'Kategoria 3 →' }))
  await screen.findByLabelText('Kategoria 3 · nazwa')
  await act(async () => held[0].fail())
  expect(await screen.findByText(FAILED, { exact: false })).toBeTruthy()
  await userEvent.click(screen.getByRole('link', { name: '← Kategoria 2' }))
  expect(await screen.findByText(UPLOAD_ERROR)).toBeTruthy()
})

test('still says it is uploading after switching category and back', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  await chooseImageType()
  const held = await startHeldUpload()
  await userEvent.click(screen.getByRole('link', { name: 'Kategoria 3 →' }))
  await screen.findByLabelText('Kategoria 3 · nazwa')
  await userEvent.click(screen.getByRole('link', { name: '← Kategoria 2' }))
  expect(await screen.findByText('Wysyłanie…')).toBeTruthy()
  await act(async () => held[0].finish())
  expect(await screen.findByText('kadr.png')).toBeTruthy()
  expect(screen.queryByText('Wysyłanie…')).toBeNull()
})

test('shows the new picture of a same-type replacement finished while another category was open', async () => {
  seedPicture()
  mocks.createSignedUrl
    .mockResolvedValueOnce({ data: { signedUrl: 'https://signed/before' }, error: null })
    .mockResolvedValueOnce({ data: { signedUrl: 'https://signed/after' }, error: null })
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  expect(((await screen.findByRole('img')) as HTMLImageElement).src).toBe('https://signed/before')
  const held = await startHeldUpload()
  await userEvent.click(screen.getByRole('link', { name: 'Kategoria 3 →' }))
  await screen.findByLabelText('Kategoria 3 · nazwa')
  await act(async () => held[0].finish())
  await observe()
  await userEvent.click(screen.getByRole('link', { name: '← Kategoria 2' }))
  await waitFor(
    () => expect((screen.getByRole('img') as HTMLImageElement).src).toBe('https://signed/after'),
    waitLong,
  )
  expect(await screen.findByText('kadr.png')).toBeTruthy()
})

test('shows the new picture of a same-type replacement finished after returning to the category', async () => {
  seedPicture()
  mocks.createSignedUrl
    .mockResolvedValueOnce({ data: { signedUrl: 'https://signed/before' }, error: null })
    .mockResolvedValueOnce({ data: { signedUrl: 'https://signed/after' }, error: null })
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  await screen.findByRole('img')
  const held = await startHeldUpload()
  await userEvent.click(screen.getByRole('link', { name: 'Kategoria 3 →' }))
  await screen.findByLabelText('Kategoria 3 · nazwa')
  await userEvent.click(screen.getByRole('link', { name: '← Kategoria 2' }))
  await screen.findByText('Wysyłanie…')
  await act(async () => held[0].finish())
  await waitFor(
    () => expect((screen.getByRole('img') as HTMLImageElement).src).toBe('https://signed/after'),
    waitLong,
  )
})

test('does not bring the image back when a question is cleared during an upload', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  await chooseImageType()
  const held = await startHeldUpload()
  await confirmClearing()
  await observe()
  expect(updates().some(clearsTheRow)).toBe(false)
  await act(async () => held[0].finish())
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), waitLong)
  await observe()
  expect(storedQuestion()).toMatchObject({ media_type: 'none', image_path: null, image_name: null })
  expect(updates().filter((update) => update.patch.image_path)).toEqual([])
  expect(mocks.remove).toHaveBeenCalledWith([PATH])
  expect(screen.queryByLabelText('Plik obrazu')).toBeNull()
  expect(screen.getByRole('radio', { name: 'Brak' }).getAttribute('aria-checked')).toBe('true')
})

test('does not upload a queued file when the question is cleared', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  const input = await chooseImageType()
  const held = await startHeldUpload()
  await userEvent.upload(input, new File(['y'], 'drugi.jpg', { type: 'image/jpeg' }))
  await confirmClearing()
  await act(async () => held[0].finish())
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), waitLong)
  await observe()
  expect(mocks.upload).toHaveBeenCalledTimes(1)
  expect(updates().filter((update) => update.patch.image_path)).toEqual([])
  expect(storedQuestion().media_type).toBe('none')
})

test('clears a question whose picture row is being saved and leaves no file behind', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  await chooseImageType()
  const gates = holdRowSaves()
  const held = await startHeldUpload()
  await act(async () => held[0].finish())
  await waitFor(() => expect(gates).toHaveLength(1), waitLong)
  await confirmClearing()
  await observe()
  expect(updates().some(clearsTheRow)).toBe(false)
  await act(async () => gates[0]())
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), waitLong)
  expect(storedQuestion()).toMatchObject({ media_type: 'none', image_path: null })
  expect(mocks.remove).toHaveBeenCalledWith([PATH])
  expect(screen.queryByLabelText('Plik obrazu')).toBeNull()
})

test.each(['Brak', 'YouTube'])('keeps %s chosen when it is picked during an upload', async (label) => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  await chooseImageType()
  const held = await startHeldUpload()
  await userEvent.click(screen.getByRole('radio', { name: label }))
  await act(async () => held[0].finish())
  await screen.findByText(SAVED)
  await observe()
  expect(screen.getByRole('radio', { name: label }).getAttribute('aria-checked')).toBe('true')
  expect(storedQuestion().media_type).toBe(label === 'Brak' ? 'none' : 'youtube')
  expect(updates().filter((update) => update.patch.image_path)).toEqual([])
  expect(mocks.remove).toHaveBeenCalledWith([PATH])
})

test('keeps the picture file of the question when an upload to the same path is cancelled', async () => {
  seedPicture()
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  const held = await startHeldUpload()
  await userEvent.click(screen.getByRole('radio', { name: 'Brak' }))
  await act(async () => held[0].finish())
  await screen.findByText(SAVED)
  expect(mocks.remove).not.toHaveBeenCalled()
  expect(storedQuestion().image_path).toBe(PATH)
})

test('takes the progress from the upload even when text is saved while it uploads', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  await userEvent.type(screen.getByLabelText('Poprawna odpowiedź'), 'Odpowiedź')
  await userEvent.tab()
  await chooseImageType()
  await screen.findByText(SAVED)
  const held = await startHeldUpload()
  await userEvent.type(screen.getByLabelText('Treść pytania'), 'Pytanie')
  await userEvent.tab()
  await waitFor(
    () =>
      expect(updates()).toContainEqual({
        table: 'questions',
        id: 'q-2-5',
        patch: { text: 'Pytanie' },
      }),
    waitLong,
  )
  expect(navRow(/Sporty zimowe/).textContent).toContain('4/5')
  await act(async () => held[0].finish())
  await waitFor(() => expect(navRow(/Sporty zimowe/).textContent).toContain('5/5'), waitLong)
  await screen.findByText(SAVED)
})

test('refreshes whether the quiz is finished after an upload completes the last question', async () => {
  seedPicture()
  const row = storedQuestion()
  Object.assign(row, { text: 'Pytanie', answer: 'Odpowiedź', image_path: null })
  row.is_complete = isComplete(row)
  for (const question of mocks.db.questions as Question[]) {
    if (question.id !== 'q-2-5') question.is_complete = true
  }
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  expect(startButton().disabled).toBe(true)
  await userEvent.upload(await screen.findByLabelText('Plik obrazu'), png())
  await waitFor(() => expect(startButton().disabled).toBe(false), waitLong)
})

test('waits for a running upload before deleting the quiz', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  await chooseImageType()
  const held = await startHeldUpload()
  await userEvent.click(screen.getByRole('button', { name: 'Usuń quiz' }))
  await userEvent.click(
    within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Usuń quiz' }),
  )
  await observe()
  expect(mocks.db.deletedQuizzes).toEqual([])
  expect(mocks.list).not.toHaveBeenCalled()
  await act(async () => held[0].finish())
  expect(await screen.findByRole('heading', { level: 1, name: 'Moje quizy' })).toBeTruthy()
  expect(mocks.db.deletedQuizzes).toEqual([QUIZ_ID])
  expect(updates().filter((update) => update.patch.image_path)).toEqual([])
  expect(mocks.remove).toHaveBeenCalledWith([PATH])
})

test('uploads again from the retry button after a failed upload', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  await chooseImageType()
  const held = await startHeldUpload()
  await act(async () => held[0].fail())
  await screen.findByText(UPLOAD_ERROR)
  mocks.upload.mockResolvedValue({ data: {}, error: null })
  await userEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }))
  expect(await screen.findByText('kadr.png')).toBeTruthy()
  expect(screen.queryByText(UPLOAD_ERROR)).toBeNull()
  await screen.findByText(SAVED)
  expect(storedQuestion().image_path).toBe(PATH)
})

test('goes on with the newer file when an older upload fails late', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  const input = await chooseImageType()
  const held = await startHeldUpload()
  await userEvent.upload(input, new File(['y'], 'drugi.jpg', { type: 'image/jpeg' }))
  await act(async () => held[0].fail())
  await waitFor(() => expect(held).toHaveLength(2), waitLong)
  expect(screen.queryByText(UPLOAD_ERROR)).toBeNull()
  expect(screen.getByText('Wysyłanie…')).toBeTruthy()
  await act(async () => held[1].finish())
  expect(await screen.findByText('drugi.jpg')).toBeTruthy()
  expect(screen.queryByText(UPLOAD_ERROR)).toBeNull()
  await screen.findByText(SAVED)
})

test('does not delete the file when the answer to the row save is lost', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  const input = await chooseImageType()
  mocks.db.gate = (patch) =>
    patch.image_path ? Promise.reject(new Error('FetchError: offline')) : undefined
  await userEvent.upload(input, png())
  await screen.findByText(UPLOAD_ERROR)
  expect(mocks.remove).not.toHaveBeenCalled()
})

test('uploads only the first and the last of three quick drops', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  const input = await chooseImageType()
  const held = await startHeldUpload(png('pierwszy.png'))
  await userEvent.upload(input, new File(['y'], 'drugi.jpg', { type: 'image/jpeg' }))
  await userEvent.upload(input, new File(['z'], 'trzeci.webp', { type: 'image/webp' }))
  await act(async () => held[0].finish())
  await waitFor(() => expect(held).toHaveLength(2), waitLong)
  await act(async () => held[1].finish())
  expect(await screen.findByText('trzeci.webp')).toBeTruthy()
  await screen.findByText(SAVED)
  expect(mocks.upload).toHaveBeenCalledTimes(2)
  expect(held.map((upload) => upload.path)).toEqual([
    `u1/${QUIZ_ID}/q-2-5.png`,
    `u1/${QUIZ_ID}/q-2-5.webp`,
  ])
})

test('drops a media switch that could not be saved when the question is cleared', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  mocks.db.failQuestionUpdates = 1
  await userEvent.click(screen.getByRole('radio', { name: 'Obraz' }))
  expect(await screen.findByText(FAILED, { exact: false })).toBeTruthy()
  await confirmClearing()
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), waitLong)
  await waitFor(() => expect(screen.queryByText(FAILED, { exact: false })).toBeNull())
  expect(updates().filter((update) => update.patch.media_type === 'image')).toHaveLength(1)
})

test('keeps the browser from opening a file dropped anywhere on the page', async () => {
  await openEditor(`/quizzes/${QUIZ_ID}/edit?c=2`)
  const files = createEvent.drop(document.body, { dataTransfer: { types: ['Files'], files: [png()] } })
  fireEvent(document.body, files)
  expect(files.defaultPrevented).toBe(true)
  const over = createEvent.dragOver(document.body, { dataTransfer: { types: ['Files'] } })
  fireEvent(document.body, over)
  expect(over.defaultPrevented).toBe(true)
  const text = createEvent.drop(document.body, { dataTransfer: { types: ['text/plain'] } })
  fireEvent(document.body, text)
  expect(text.defaultPrevented).toBe(false)
})
