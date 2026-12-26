import { beforeEach, describe, expect, test, vi } from 'vitest'
import { makeQuestion } from './test-helpers'

type Result = { data: unknown; error: unknown }

const mocks = vi.hoisted(() => {
  const results = {} as Record<string, { data: unknown; error: unknown }>
  const calls = [] as { table: string; method: string; args: unknown[] }[]
  const from = vi.fn()
  const rpc = vi.fn()
  const remove = vi.fn()
  const storageFrom = vi.fn()
  return { results, calls, from, rpc, remove, storageFrom }
})

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: mocks.from,
    rpc: mocks.rpc,
    storage: { from: mocks.storageFrom },
  },
}))

import {
  clearQuestion,
  editorQuery,
  loadFinished,
  renameCategory,
  renameQuiz,
  swapQuestions,
  updateQuestion,
} from './editor-data'

const QUIZ = '11111111-1111-4111-8111-111111111111'
const OWNER = '22222222-2222-4222-8222-222222222222'
const IMAGE = `${OWNER}/${QUIZ}/q1.png`

function table(name: string) {
  const record = (method: string) =>
    vi.fn((...args: unknown[]) => {
      mocks.calls.push({ table: name, method, args })
      return chain
    })
  const settle = () => Promise.resolve({ ...mocks.results[name] })
  const chain = {
    select: record('select'),
    update: record('update'),
    eq: record('eq'),
    order: record('order'),
    maybeSingle: vi.fn(() => settle()),
    single: vi.fn(() => settle()),
    then: (resolve: (value: Result) => unknown, reject: (reason: unknown) => unknown) =>
      settle().then(resolve, reject),
  }
  return chain
}

const callsOn = (name: string, method: string) =>
  mocks.calls.filter((call) => call.table === name && call.method === method)

function setResult(name: string, data: unknown, error: unknown = null) {
  mocks.results[name] = { data, error }
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.calls.length = 0
  for (const key of Object.keys(mocks.results)) delete mocks.results[key]
  mocks.from.mockImplementation((name: string) => table(name))
  mocks.rpc.mockResolvedValue({ data: null, error: null })
  mocks.remove.mockResolvedValue({ data: [], error: null })
  mocks.storageFrom.mockReturnValue({ remove: mocks.remove })
})

const loadEditor = (quizId = QUIZ) =>
  (editorQuery(quizId).queryFn as () => Promise<unknown>)()

describe('editorQuery', () => {
  test('loads the quiz with its categories and questions', async () => {
    const quiz = { id: QUIZ, name: 'Quiz', is_finished: false }
    const categories = [{ id: 'c1', position: 1, name: 'Filmy' }]
    const questions = [makeQuestion({ id: 'a' }), makeQuestion({ id: 'b', category_id: null })]
    setResult('quiz_overview', quiz)
    setResult('categories', categories)
    setResult('questions', questions)
    const options = editorQuery(QUIZ)
    expect(options.queryKey).toEqual(['editor', QUIZ])
    const data = await (options.queryFn as () => Promise<unknown>)()
    expect(mocks.from.mock.calls.map(([name]) => name).sort()).toEqual([
      'categories',
      'questions',
      'quiz_overview',
    ])
    expect(callsOn('quiz_overview', 'eq')[0].args).toEqual(['id', QUIZ])
    expect(callsOn('categories', 'eq')[0].args).toEqual(['quiz_id', QUIZ])
    expect(callsOn('questions', 'eq')[0].args).toEqual(['quiz_id', QUIZ])
    expect(callsOn('categories', 'order')[0].args).toEqual(['position'])
    expect(callsOn('questions', 'order')[0].args).toEqual(['position'])
    expect(data).toEqual({ quiz, categories, questions })
  })

  test('returns null for a quiz that does not exist', async () => {
    setResult('quiz_overview', null)
    setResult('categories', [])
    setResult('questions', [])
    expect(await loadEditor()).toBeNull()
  })

  test('returns null without asking when the id is not a uuid', async () => {
    expect(await loadEditor('unknown')).toBeNull()
    expect(mocks.from).not.toHaveBeenCalled()
  })

  test('treats missing lists as empty', async () => {
    setResult('quiz_overview', { id: QUIZ, name: 'Quiz', is_finished: false })
    setResult('categories', null)
    setResult('questions', null)
    expect(await loadEditor()).toEqual({
      quiz: { id: QUIZ, name: 'Quiz', is_finished: false },
      categories: [],
      questions: [],
    })
  })

  test.each(['quiz_overview', 'categories', 'questions'])(
    'fails when reading %s fails',
    async (failing) => {
      setResult('quiz_overview', { id: QUIZ, name: 'Quiz', is_finished: false })
      setResult('categories', [])
      setResult('questions', [])
      setResult(failing, null, new Error('offline'))
      await expect(loadEditor()).rejects.toBeTruthy()
    },
  )
})

describe('loadFinished', () => {
  test('reads is_finished of the quiz from the overview', async () => {
    setResult('quiz_overview', { is_finished: true })
    expect(await loadFinished(QUIZ)).toBe(true)
    expect(callsOn('quiz_overview', 'select')[0].args).toEqual(['is_finished'])
    expect(callsOn('quiz_overview', 'eq')[0].args).toEqual(['id', QUIZ])
  })

  test('fails when the quiz is gone', async () => {
    setResult('quiz_overview', null)
    await expect(loadFinished(QUIZ)).rejects.toThrow()
  })

  test('fails when reading fails', async () => {
    setResult('quiz_overview', null, new Error('offline'))
    await expect(loadFinished(QUIZ)).rejects.toThrow('offline')
  })
})

describe('renameQuiz', () => {
  test('renames only the given quiz', async () => {
    setResult('quizzes', null)
    await renameQuiz('q1', 'Nowa nazwa')
    expect(mocks.from).toHaveBeenCalledWith('quizzes')
    expect(callsOn('quizzes', 'update')[0].args).toEqual([{ name: 'Nowa nazwa' }])
    expect(callsOn('quizzes', 'eq')[0].args).toEqual(['id', 'q1'])
  })

  test('fails when the quiz cannot be renamed', async () => {
    setResult('quizzes', null, new Error('denied'))
    await expect(renameQuiz('q1', 'x')).rejects.toBeTruthy()
  })
})

describe('renameCategory', () => {
  test('renames only the given category', async () => {
    setResult('categories', null)
    await renameCategory('c1', 'Filmy')
    expect(callsOn('categories', 'update')[0].args).toEqual([{ name: 'Filmy' }])
    expect(callsOn('categories', 'eq')[0].args).toEqual(['id', 'c1'])
  })

  test('fails when the category cannot be renamed', async () => {
    setResult('categories', null, new Error('denied'))
    await expect(renameCategory('c1', 'x')).rejects.toBeTruthy()
  })
})

describe('updateQuestion', () => {
  test('saves only the changed fields of a question', async () => {
    const saved = makeQuestion({ id: 'q1', text: 'Nowe', is_complete: true })
    setResult('questions', saved)
    const row = await updateQuestion('q1', { text: 'Nowe' })
    expect(callsOn('questions', 'update')[0].args).toEqual([{ text: 'Nowe' }])
    expect(callsOn('questions', 'eq')[0].args).toEqual(['id', 'q1'])
    expect(row).toEqual(saved)
  })

  test('fails when the question cannot be saved', async () => {
    setResult('questions', null, new Error('denied'))
    await expect(updateQuestion('q1', { text: 'x' })).rejects.toBeTruthy()
  })

  test('fails when the saved question does not come back', async () => {
    setResult('questions', null)
    await expect(updateQuestion('q1', { text: 'x' })).rejects.toBeTruthy()
  })
})

describe('swapQuestions', () => {
  test('swaps two questions', async () => {
    await swapQuestions('a', 'b')
    expect(mocks.rpc).toHaveBeenCalledWith('swap_questions', { a: 'a', b: 'b' })
  })

  test('fails when the swap fails', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: new Error('denied') })
    await expect(swapQuestions('a', 'b')).rejects.toBeTruthy()
  })
})

describe('clearQuestion', () => {
  const withImage = makeQuestion({
    id: 'q1',
    media_type: 'image',
    image_path: IMAGE,
    image_name: 'kadr.png',
    text: 'Treść',
    answer: 'Odpowiedź',
    answer_number: 5,
  })

  test('clears a question and deletes its image', async () => {
    const cleared = makeQuestion({ id: 'q1', text: '', answer: '', is_complete: false })
    setResult('questions', cleared)
    const row = await clearQuestion(withImage, OWNER)
    expect(callsOn('questions', 'update')[0].args).toEqual([
      {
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
      },
    ])
    expect(callsOn('questions', 'eq')[0].args).toEqual(['id', 'q1'])
    expect(mocks.storageFrom).toHaveBeenCalledWith('quiz-media')
    expect(mocks.remove).toHaveBeenCalledWith([IMAGE])
    expect(row).toEqual(cleared)
  })

  test('does not touch storage for a question without an image', async () => {
    setResult('questions', makeQuestion({ id: 'q1' }))
    await clearQuestion(makeQuestion({ id: 'q1' }), OWNER)
    expect(mocks.remove).not.toHaveBeenCalled()
  })

  test('keeps the image when the question cannot be cleared', async () => {
    setResult('questions', null, new Error('denied'))
    await expect(clearQuestion(withImage, OWNER)).rejects.toBeTruthy()
    expect(mocks.remove).not.toHaveBeenCalled()
  })

  test('does not delete an image outside the signed-in user folder', async () => {
    setResult('questions', makeQuestion({ id: 'q1' }))
    const foreign = makeQuestion({
      id: 'q1',
      media_type: 'image',
      image_path: `other/${QUIZ}/q1.png`,
    })
    await clearQuestion(foreign, OWNER)
    expect(mocks.remove).not.toHaveBeenCalled()
  })

  test('still returns the cleared question when the image cannot be removed', async () => {
    const cleared = makeQuestion({ id: 'q1', text: '', answer: '' })
    setResult('questions', cleared)
    mocks.remove.mockResolvedValue({ data: null, error: new Error('storage down') })
    expect(await clearQuestion(withImage, OWNER)).toEqual(cleared)
  })

  test('still returns the cleared question when storage throws', async () => {
    const cleared = makeQuestion({ id: 'q1', text: '', answer: '' })
    setResult('questions', cleared)
    mocks.remove.mockRejectedValue(new Error('network'))
    expect(await clearQuestion(withImage, OWNER)).toEqual(cleared)
  })
})
