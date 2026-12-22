import { beforeEach, describe, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const result = { data: null as unknown, error: null as unknown }
  const chain = {
    select: vi.fn(),
    update: vi.fn(),
    eq: vi.fn(),
    order: vi.fn(),
    limit: vi.fn(),
    maybeSingle: vi.fn(),
  }
  const from = vi.fn()
  const rpc = vi.fn()
  return { result, chain, from, rpc }
})

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: mocks.from,
    rpc: mocks.rpc,
  },
}))

import {
  createGame,
  finishGame,
  getScreen,
  LiveGameExistsError,
  liveSessionQuery,
  renameTeams,
  sessionQuery,
  updateScreen,
} from './session-data'
import type { SlidePayload } from './slide-types'

const clip = { playing: false, restarts: 0, volume: 80 }

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: 's1',
    quiz_id: 'q1',
    code: 'ABC234',
    current_slide: 'lobby',
    show_teams: true,
    blackout: false,
    clip,
    status: 'live',
    teams: [
      { id: 't2', name: 'Beta', position: 2 },
      { id: 't1', name: 'Alfa', position: 1 },
    ],
    ...overrides,
  }
}

const sorted = {
  id: 's1',
  quiz_id: 'q1',
  code: 'ABC234',
  current_slide: 'lobby',
  show_teams: true,
  blackout: false,
  clip,
  status: 'live',
  teams: [
    { id: 't1', name: 'Alfa', position: 1 },
    { id: 't2', name: 'Beta', position: 2 },
  ],
}

const lobby: SlidePayload = { kind: 'lobby', quizName: 'Quiz', teams: null }

beforeEach(() => {
  vi.clearAllMocks()
  mocks.result.data = null
  mocks.result.error = null
  const settle = () => Promise.resolve({ ...mocks.result })
  mocks.from.mockReturnValue(mocks.chain)
  mocks.chain.select.mockReturnValue(mocks.chain)
  mocks.chain.update.mockReturnValue(mocks.chain)
  mocks.chain.order.mockReturnValue(mocks.chain)
  mocks.chain.limit.mockReturnValue(mocks.chain)
  mocks.chain.maybeSingle.mockImplementation(settle)
  mocks.chain.eq.mockImplementation(() =>
    Object.assign(settle(), {
      eq: mocks.chain.eq,
      select: mocks.chain.select,
      order: mocks.chain.order,
      maybeSingle: mocks.chain.maybeSingle,
    }),
  )
  mocks.chain.select.mockImplementation(() =>
    Object.assign(settle(), {
      eq: mocks.chain.eq,
      order: mocks.chain.order,
      maybeSingle: mocks.chain.maybeSingle,
    }),
  )
  mocks.rpc.mockImplementation(settle)
})

describe('sessionQuery', () => {
  test('loads one game with its teams in order', async () => {
    mocks.result.data = row()
    const options = sessionQuery('s1')
    expect(options.queryKey).toEqual(['session', 's1'])
    const data = await (options.queryFn as () => Promise<unknown>)()
    expect(mocks.from).toHaveBeenCalledWith('game_sessions')
    expect(mocks.chain.eq).toHaveBeenCalledWith('id', 's1')
    expect(data).toEqual(sorted)
  })

  test('gives null when there is no such game', async () => {
    mocks.result.data = null
    const data = await (sessionQuery('s1').queryFn as () => Promise<unknown>)()
    expect(data).toBeNull()
  })

  test('fails when the game cannot be loaded', async () => {
    mocks.result.error = new Error('offline')
    await expect(
      (sessionQuery('s1').queryFn as () => Promise<unknown>)(),
    ).rejects.toBeTruthy()
  })
})

describe('liveSessionQuery', () => {
  test('loads the newest live game of the quiz', async () => {
    mocks.result.data = row()
    const options = liveSessionQuery('q1')
    expect(options.queryKey).toEqual(['live-session', 'q1'])
    const data = await (options.queryFn as () => Promise<unknown>)()
    expect(mocks.chain.eq).toHaveBeenCalledWith('quiz_id', 'q1')
    expect(mocks.chain.eq).toHaveBeenCalledWith('status', 'live')
    expect(mocks.chain.order).toHaveBeenCalledWith('created_at', { ascending: false })
    expect(mocks.chain.limit).toHaveBeenCalledWith(1)
    expect(data).toEqual(sorted)
  })

  test('gives null when the quiz has no live game', async () => {
    mocks.result.data = null
    const data = await (liveSessionQuery('q1').queryFn as () => Promise<unknown>)()
    expect(data).toBeNull()
  })

  test('fails when the game cannot be loaded', async () => {
    mocks.result.error = new Error('offline')
    await expect(
      (liveSessionQuery('q1').queryFn as () => Promise<unknown>)(),
    ).rejects.toBeTruthy()
  })
})

describe('createGame', () => {
  test('creates the game and returns it with its teams', async () => {
    mocks.rpc.mockResolvedValue({ data: 's1', error: null })
    mocks.result.data = row()
    const session = await createGame('q1', ['Alfa', 'Beta'], true)
    expect(mocks.rpc).toHaveBeenCalledWith('create_game', {
      quiz: 'q1',
      team_names: ['Alfa', 'Beta'],
      teams_on_screen: true,
    })
    expect(mocks.chain.eq).toHaveBeenCalledWith('id', 's1')
    expect(session).toEqual(sorted)
  })

  test('fails when the game cannot be created', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: new Error('denied') })
    await expect(createGame('q1', ['Alfa'], true)).rejects.toBeTruthy()
    expect(mocks.from).not.toHaveBeenCalled()
  })

  test('says so when the quiz already has a live game', async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: {
        code: '23505',
        message:
          'duplicate key value violates unique constraint "game_sessions_one_live_per_quiz_idx"',
      },
    })
    await expect(createGame('q1', ['Alfa'], true)).rejects.toBeInstanceOf(LiveGameExistsError)
    expect(mocks.from).not.toHaveBeenCalled()
  })

  test('passes other database errors through unchanged', async () => {
    const failure = { code: '55000', message: 'The quiz is not finished' }
    mocks.rpc.mockResolvedValue({ data: null, error: failure })
    await expect(createGame('q1', ['Alfa'], true)).rejects.toBe(failure)
  })

  test('fails when the new game cannot be read back', async () => {
    mocks.rpc.mockResolvedValue({ data: 's1', error: null })
    mocks.result.data = null
    await expect(createGame('q1', ['Alfa'], true)).rejects.toBeTruthy()
  })
})

describe('updateScreen', () => {
  test('writes the step and the slide', async () => {
    mocks.result.data = [{ id: 's1' }]
    await updateScreen('s1', { current_slide: 'c1', screen: lobby })
    expect(mocks.from).toHaveBeenCalledWith('game_sessions')
    expect(mocks.chain.update).toHaveBeenCalledWith({ current_slide: 'c1', screen: lobby })
    expect(mocks.chain.eq).toHaveBeenCalledWith('id', 's1')
  })

  test('writes the slide and the reset clip command in one update', async () => {
    mocks.result.data = [{ id: 's1' }]
    await updateScreen('s1', { current_slide: 'c1q1', screen: lobby, clip })
    expect(mocks.chain.update).toHaveBeenCalledTimes(1)
    expect(mocks.chain.update).toHaveBeenCalledWith({
      current_slide: 'c1q1',
      screen: lobby,
      clip,
    })
  })

  test('writes the blackout', async () => {
    mocks.result.data = [{ id: 's1' }]
    await updateScreen('s1', { blackout: true })
    expect(mocks.chain.update).toHaveBeenCalledWith({ blackout: true })
  })

  test('writes the clip command', async () => {
    mocks.result.data = [{ id: 's1' }]
    await updateScreen('s1', { clip: { playing: true, restarts: 1, volume: 50 } })
    expect(mocks.chain.update).toHaveBeenCalledWith({
      clip: { playing: true, restarts: 1, volume: 50 },
    })
  })

  test('fails when the write is refused', async () => {
    mocks.result.error = new Error('denied')
    await expect(updateScreen('s1', { blackout: true })).rejects.toBeTruthy()
  })

  test('fails when no game was changed', async () => {
    mocks.result.data = []
    await expect(updateScreen('s1', { blackout: true })).rejects.toBeTruthy()
  })
})

describe('finishGame', () => {
  test('marks the game finished and writes the given slide', async () => {
    mocks.result.data = [{ id: 's1' }]
    await finishGame('s1', lobby)
    expect(mocks.chain.update).toHaveBeenCalledWith({ status: 'finished', screen: lobby })
    expect(mocks.chain.eq).toHaveBeenCalledWith('id', 's1')
  })

  test('only marks the game finished when no slide is given', async () => {
    mocks.result.data = [{ id: 's1' }]
    await finishGame('s1')
    expect(mocks.chain.update).toHaveBeenCalledWith({ status: 'finished' })
  })

  test('fails when the game cannot be finished', async () => {
    mocks.result.error = new Error('denied')
    await expect(finishGame('s1', lobby)).rejects.toBeTruthy()
  })

  test('fails when no game was changed', async () => {
    mocks.result.data = []
    await expect(finishGame('s1', lobby)).rejects.toBeTruthy()
  })
})

describe('renameTeams', () => {
  test('renames every team', async () => {
    mocks.result.data = [{ id: 'x' }]
    await renameTeams([
      { id: 't1', name: 'Nowa' },
      { id: 't2', name: 'Druga' },
    ])
    expect(mocks.from).toHaveBeenCalledWith('teams')
    expect(mocks.chain.update).toHaveBeenCalledWith({ name: 'Nowa' })
    expect(mocks.chain.update).toHaveBeenCalledWith({ name: 'Druga' })
    expect(mocks.chain.eq).toHaveBeenCalledWith('id', 't1')
    expect(mocks.chain.eq).toHaveBeenCalledWith('id', 't2')
  })

  test('does nothing for an empty list', async () => {
    await renameTeams([])
    expect(mocks.from).not.toHaveBeenCalled()
  })

  test('fails when a rename is refused', async () => {
    mocks.result.error = new Error('denied')
    await expect(renameTeams([{ id: 't1', name: 'Nowa' }])).rejects.toBeTruthy()
  })

  test('fails when a team was not changed', async () => {
    mocks.result.data = []
    await expect(renameTeams([{ id: 't1', name: 'Nowa' }])).rejects.toBeTruthy()
  })
})

describe('getScreen', () => {
  const screenRow = {
    payload: lobby,
    blackout: false,
    clip,
    revision: 7,
    status: 'live',
  }

  test('asks for the screen by code and returns its state', async () => {
    mocks.result.data = [screenRow]
    const state = await getScreen('ABC234')
    expect(mocks.rpc).toHaveBeenCalledWith('get_screen', { game_code: 'ABC234' })
    expect(state).toEqual(screenRow)
  })

  test('returns the revision as a number', async () => {
    mocks.result.data = [{ ...screenRow, revision: '12' }]
    const state = await getScreen('ABC234')
    expect(state?.revision).toBe(12)
  })

  test('gives null when there is no game with that code', async () => {
    mocks.result.data = []
    expect(await getScreen('NOPE23')).toBeNull()
  })

  test('fails when the screen cannot be loaded', async () => {
    mocks.result.error = new Error('offline')
    await expect(getScreen('ABC234')).rejects.toBeTruthy()
  })
})
