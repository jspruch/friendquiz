import { beforeEach, describe, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const result = { data: null as unknown, error: null as unknown }
  const chain = {
    select: vi.fn(),
    order: vi.fn(),
    delete: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn(),
  }
  const from = vi.fn()
  const rpc = vi.fn()
  const list = vi.fn()
  const remove = vi.fn()
  const storageFrom = vi.fn()
  return { result, chain, from, rpc, list, remove, storageFrom }
})

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: mocks.from,
    rpc: mocks.rpc,
    storage: { from: mocks.storageFrom },
  },
}))

import {
  createQuiz,
  deleteQuiz,
  quizQuery,
  quizzesQuery,
  visibleQuizzes,
  type QuizOverview,
} from './quizzes'

function quiz(overrides: Partial<QuizOverview>): QuizOverview {
  return {
    id: 'q',
    name: 'Quiz',
    updated_at: '2026-12-01T10:00:00Z',
    completed_questions: 0,
    is_finished: false,
    ...overrides,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.result.data = null
  mocks.result.error = null
  const settle = () => Promise.resolve({ ...mocks.result })
  mocks.from.mockReturnValue(mocks.chain)
  mocks.chain.select.mockReturnValue(mocks.chain)
  mocks.chain.delete.mockReturnValue(mocks.chain)
  mocks.chain.order.mockImplementation(settle)
  mocks.chain.maybeSingle.mockImplementation(settle)
  mocks.chain.eq.mockImplementation(() =>
    Object.assign(settle(), { maybeSingle: mocks.chain.maybeSingle }),
  )
  mocks.rpc.mockImplementation(settle)
  mocks.list.mockResolvedValue({ data: [], error: null })
  mocks.remove.mockResolvedValue({ data: [], error: null })
  mocks.storageFrom.mockReturnValue({ list: mocks.list, remove: mocks.remove })
})

describe('quizzesQuery', () => {
  test('lists the quizzes, last edited first', async () => {
    const rows = [quiz({ id: 'a' })]
    mocks.result.data = rows
    const options = quizzesQuery('u1')
    expect(options.queryKey).toEqual(['quizzes', 'u1'])
    const data = await (options.queryFn as () => Promise<unknown>)()
    expect(mocks.from).toHaveBeenCalledWith('quiz_overview')
    expect(mocks.chain.order).toHaveBeenCalledWith('updated_at', {
      ascending: false,
    })
    expect(data).toEqual(rows)
  })

  test('fails when the quizzes cannot be loaded', async () => {
    mocks.result.error = new Error('offline')
    await expect(
      (quizzesQuery('u1').queryFn as () => Promise<unknown>)(),
    ).rejects.toBeTruthy()
  })
})

describe('quizQuery', () => {
  const id = '11111111-1111-4111-8111-111111111111'
  const run = (quizId: string) =>
    (quizQuery('u1', quizId).queryFn as () => Promise<unknown>)()

  test('looks the quiz up by its id', async () => {
    const row = quiz({ id })
    mocks.result.data = row
    expect(quizQuery('u1', id).queryKey).toEqual(['quizzes', 'u1', id])
    expect(await run(id)).toEqual(row)
    expect(mocks.from).toHaveBeenCalledWith('quiz_overview')
    expect(mocks.chain.eq).toHaveBeenCalledWith('id', id)
  })

  test('returns null when there is no such quiz', async () => {
    mocks.result.data = null
    expect(await run(id)).toBeNull()
  })

  test('returns null without asking when the id is not a uuid', async () => {
    expect(await run('unknown')).toBeNull()
    expect(await run('')).toBeNull()
    expect(mocks.from).not.toHaveBeenCalled()
  })

  test('fails when the lookup fails', async () => {
    mocks.result.error = new Error('offline')
    await expect(run(id)).rejects.toBeTruthy()
  })
})

describe('createQuiz', () => {
  test('creates a quiz and returns its id', async () => {
    mocks.result.data = 'new-id'
    const id = await createQuiz('Test')
    expect(mocks.rpc).toHaveBeenCalledWith('create_quiz', { quiz_name: 'Test' })
    expect(id).toBe('new-id')
  })

  test('fails when the quiz cannot be created', async () => {
    mocks.result.error = new Error('denied')
    await expect(createQuiz('Test')).rejects.toBeTruthy()
  })
})

describe('deleteQuiz', () => {
  test('deletes only the given quiz', async () => {
    await deleteQuiz('u1', 'q1')
    expect(mocks.from).toHaveBeenCalledWith('quizzes')
    expect(mocks.chain.delete).toHaveBeenCalled()
    expect(mocks.chain.eq).toHaveBeenCalledWith('id', 'q1')
  })

  test('deletes a quiz together with its images', async () => {
    mocks.list.mockResolvedValue({ data: [{ name: 'a.png' }, { name: 'b.jpg' }], error: null })
    await deleteQuiz('u1', 'q1')
    expect(mocks.storageFrom).toHaveBeenCalledWith('quiz-media')
    expect(mocks.list).toHaveBeenCalledWith('u1/q1', { limit: 1000 })
    expect(mocks.remove).toHaveBeenCalledWith(['u1/q1/a.png', 'u1/q1/b.jpg'])
    expect(mocks.chain.delete).toHaveBeenCalled()
    expect(mocks.remove.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.chain.delete.mock.invocationCallOrder[0],
    )
  })

  test('does not ask storage to remove anything for a quiz without images', async () => {
    await deleteQuiz('u1', 'q1')
    expect(mocks.remove).not.toHaveBeenCalled()
    expect(mocks.chain.delete).toHaveBeenCalled()
  })

  test('still deletes the quiz when removing its images fails', async () => {
    mocks.list.mockResolvedValue({ data: [{ name: 'a.png' }], error: null })
    mocks.remove.mockResolvedValue({ data: null, error: new Error('storage down') })
    await deleteQuiz('u1', 'q1')
    expect(mocks.chain.delete).toHaveBeenCalled()
  })

  test('still deletes the quiz when listing its images fails', async () => {
    mocks.list.mockResolvedValue({ data: null, error: new Error('storage down') })
    await deleteQuiz('u1', 'q1')
    expect(mocks.chain.delete).toHaveBeenCalled()
  })

  test('still deletes the quiz when storage throws', async () => {
    mocks.list.mockRejectedValue(new Error('network'))
    await deleteQuiz('u1', 'q1')
    expect(mocks.chain.delete).toHaveBeenCalled()
  })

  test('fails when the quiz cannot be deleted', async () => {
    mocks.result.error = new Error('denied')
    await expect(deleteQuiz('u1', 'q1')).rejects.toBeTruthy()
  })
})

describe('visibleQuizzes', () => {
  test('finds quizzes by part of the name, ignoring case', () => {
    const quizzes = [
      quiz({ id: 'a', name: 'Świąteczny Quiz 2026' }),
      quiz({ id: 'b', name: 'Wakacje' }),
    ]
    expect(
      visibleQuizzes(quizzes, '  ŚWIĄT ', 'edited').map((q) => q.id),
    ).toEqual(['a'])
  })

  test('shows everything for an empty search', () => {
    const quizzes = [quiz({ id: 'a' }), quiz({ id: 'b' })]
    expect(visibleQuizzes(quizzes, '   ', 'edited')).toHaveLength(2)
  })

  test('sorts by the last edit, newest first', () => {
    const quizzes = [
      quiz({ id: 'old', updated_at: '2026-12-01T10:00:00Z' }),
      quiz({ id: 'new', updated_at: '2026-12-10T10:00:00Z' }),
    ]
    expect(visibleQuizzes(quizzes, '', 'edited').map((q) => q.id)).toEqual([
      'new',
      'old',
    ])
  })

  test('sorts by name in Polish order', () => {
    const quizzes = [
      quiz({ id: 'dom', name: 'Dom' }),
      quiz({ id: 'cma', name: 'Ćma' }),
      quiz({ id: 'ceb', name: 'Cebula' }),
    ]
    expect(visibleQuizzes(quizzes, '', 'name').map((q) => q.name)).toEqual([
      'Cebula',
      'Ćma',
      'Dom',
    ])
  })

  test('puts finished quizzes first, then the last edited', () => {
    const quizzes = [
      quiz({ id: 'draft-new', updated_at: '2026-12-10T10:00:00Z' }),
      quiz({ id: 'done-old', is_finished: true, updated_at: '2026-12-01T10:00:00Z' }),
      quiz({ id: 'done-new', is_finished: true, updated_at: '2026-12-05T10:00:00Z' }),
    ]
    expect(visibleQuizzes(quizzes, '', 'finished').map((q) => q.id)).toEqual([
      'done-new',
      'done-old',
      'draft-new',
    ])
  })

  test('does not change the given list', () => {
    const quizzes = [quiz({ id: 'b', name: 'B' }), quiz({ id: 'a', name: 'A' })]
    visibleQuizzes(quizzes, '', 'name')
    expect(quizzes.map((q) => q.id)).toEqual(['b', 'a'])
  })
})
