import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { ScreenState } from '../session-types'
import { realtime } from './fake-channel'

const mocks = vi.hoisted(() => ({ getScreen: vi.fn() }))

vi.mock('@/lib/supabase', async () => {
  const { realtime } = await import('./fake-channel')
  return { supabase: realtime }
})
vi.mock('../session-data', () => ({ getScreen: mocks.getScreen }))

import { useScreen } from './use-screen'

function screenState(revision: number, overrides: Partial<ScreenState> = {}): ScreenState {
  return {
    payload: { kind: 'category', quizName: 'Quiz', position: 1, name: `Slajd ${revision}` },
    clip: { playing: false, restarts: 0, volume: 80 },
    revision,
    status: 'live',
    ...overrides,
  }
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

async function mount(code = 'ABC234') {
  const view = renderHook(({ code: value }) => useScreen(value), { initialProps: { code } })
  await advance(0)
  return view
}

function screenChannel() {
  return realtime.named('screen:ABC234')!
}

async function join() {
  await act(async () => screenChannel().status('SUBSCRIBED'))
}

beforeEach(() => {
  vi.useFakeTimers()
  realtime.reset()
  mocks.getScreen.mockReset()
  mocks.getScreen.mockResolvedValue(screenState(1))
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('loading the first state', () => {
  test('starts loading and takes the first state from getScreen', async () => {
    const view = renderHook(() => useScreen('ABC234'))
    expect(view.result.current.status).toBe('loading')
    expect(view.result.current.state).toBeNull()
    await advance(0)
    expect(view.result.current.status).toBe('live')
    expect(view.result.current.state).toEqual(screenState(1))
  })

  test('accepts a lower-case code and a code with spaces', async () => {
    await mount(' abc 234 ')
    expect(mocks.getScreen).toHaveBeenCalledWith('ABC234')
    expect(realtime.channel).toHaveBeenCalledWith('screen:ABC234', { config: { private: true } })
  })

  test('says the game is missing when there is no game with that code and stops asking', async () => {
    mocks.getScreen.mockResolvedValue(null)
    const view = await mount()
    expect(view.result.current.status).toBe('missing')
    expect(view.result.current.state).toBeNull()
    mocks.getScreen.mockClear()
    await advance(10000)
    expect(mocks.getScreen).not.toHaveBeenCalled()
    expect(realtime.named('screen:ABC234')).toBeUndefined()
  })

  test('keeps trying after an error while loading', async () => {
    mocks.getScreen.mockRejectedValueOnce(new Error('offline'))
    const view = await mount()
    expect(view.result.current.status).toBe('offline')
    expect(view.result.current.state).toBeNull()
    await advance(3000)
    expect(view.result.current.status).toBe('live')
    expect(view.result.current.state?.revision).toBe(1)
  })

  test('keeps the last state on screen while it cannot be refreshed and recovers by itself', async () => {
    const view = await mount()
    mocks.getScreen.mockRejectedValue(new Error('offline'))
    await advance(3000)
    expect(view.result.current.status).toBe('offline')
    expect(view.result.current.state?.revision).toBe(1)
    mocks.getScreen.mockResolvedValue(screenState(4))
    await advance(3000)
    expect(view.result.current.status).toBe('live')
    expect(view.result.current.state?.revision).toBe(4)
  })
})

describe('the channel', () => {
  test('joins the private channel of the game', async () => {
    await mount()
    expect(screenChannel().subscribe).toHaveBeenCalled()
  })

  test('replaces the state with a message that has a higher revision', async () => {
    const view = await mount()
    await act(async () => screenChannel().receive('screen', screenState(2)))
    expect(view.result.current.state?.revision).toBe(2)
  })

  test('keeps the start of the tie-breaker countdown and drops one that is not a number', async () => {
    const view = await mount()
    const clip = { playing: false, restarts: 0, volume: 80, timer: 1_766_433_600_000 }
    await act(async () => screenChannel().receive('screen', screenState(2, { clip })))
    expect(view.result.current.state?.clip).toEqual(clip)
    const odd = { playing: false, restarts: 0, volume: 80, timer: 'soon' }
    await act(async () =>
      screenChannel().receive('screen', { ...screenState(3), clip: odd } as unknown as ScreenState),
    )
    expect(view.result.current.state?.clip).toEqual({ playing: false, restarts: 0, volume: 80 })
  })

  test.each([
    ['a lower revision', 0],
    ['the same revision', 1],
  ])('ignores a message with %s', async (_name, revision) => {
    const view = await mount()
    await act(async () => screenChannel().receive('screen', screenState(revision, { clip: { playing: true, restarts: 3, volume: 10 } })))
    expect(view.result.current.state).toEqual(screenState(1))
  })

  test.each([
    ['without a payload', { ...screenState(5), payload: undefined }],
    ['with a text revision', { ...screenState(5), revision: '5' }],
    ['with an unknown status', { ...screenState(5), status: 'weird' }],
    ['without a clip', { ...screenState(5), clip: null }],
    ['that is not an object', 'hello'],
  ])('ignores a message %s', async (_name, message) => {
    const view = await mount()
    await act(async () => screenChannel().receive('screen', message))
    expect(view.result.current.state?.revision).toBe(1)
  })

  test('shows five quick messages in order of revision and ends on the last', async () => {
    const view = await mount()
    await act(async () => {
      for (const revision of [2, 4, 3, 6, 5]) screenChannel().receive('screen', screenState(revision))
    })
    expect(view.result.current.state?.revision).toBe(6)
  })

  test('asks again right after the channel joins', async () => {
    await mount()
    mocks.getScreen.mockClear()
    mocks.getScreen.mockResolvedValue(screenState(3))
    await join()
    await advance(0)
    expect(mocks.getScreen).toHaveBeenCalledTimes(1)
  })

  test('leaves the channel when it unmounts', async () => {
    const view = await mount()
    const channel = screenChannel()
    view.unmount()
    expect(realtime.removeChannel).toHaveBeenCalledWith(channel)
  })
})

describe('asking again', () => {
  test('asks every 3 seconds while the channel is not joined', async () => {
    await mount()
    mocks.getScreen.mockClear()
    await advance(9000)
    expect(mocks.getScreen).toHaveBeenCalledTimes(3)
  })

  test('asks only every 20 seconds as a safety net while the channel is joined', async () => {
    await mount()
    await join()
    await advance(0)
    mocks.getScreen.mockClear()
    await advance(19000)
    expect(mocks.getScreen).not.toHaveBeenCalled()
    await advance(1000)
    expect(mocks.getScreen).toHaveBeenCalledTimes(1)
  })

  test('goes back to every 3 seconds when the channel drops', async () => {
    await mount()
    await join()
    await advance(0)
    await act(async () => screenChannel().status('CLOSED'))
    mocks.getScreen.mockClear()
    await advance(6000)
    expect(mocks.getScreen).toHaveBeenCalledTimes(2)
  })

  test.each(['CHANNEL_ERROR', 'TIMED_OUT'] as const)('treats %s as a dropped channel', async (status) => {
    await mount()
    await join()
    await advance(0)
    await act(async () => screenChannel().status(status))
    mocks.getScreen.mockClear()
    await advance(3000)
    expect(mocks.getScreen).toHaveBeenCalledTimes(1)
  })

  test('asks at once when the tab becomes visible again', async () => {
    await mount()
    mocks.getScreen.mockClear()
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(mocks.getScreen).toHaveBeenCalledTimes(1)
  })

  test('does not ask when the tab becomes hidden', async () => {
    await mount()
    mocks.getScreen.mockClear()
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(mocks.getScreen).not.toHaveBeenCalled()
  })

  test('takes a newer state it finds when it asks', async () => {
    const view = await mount()
    mocks.getScreen.mockResolvedValue(screenState(5))
    await advance(3000)
    expect(view.result.current.state?.revision).toBe(5)
  })

  test('ignores an older state it finds when it asks', async () => {
    const view = await mount()
    await act(async () => screenChannel().receive('screen', screenState(7)))
    mocks.getScreen.mockResolvedValue(screenState(5))
    await advance(3000)
    expect(view.result.current.state?.revision).toBe(7)
  })

  test('stops asking after it unmounts', async () => {
    const view = await mount()
    view.unmount()
    mocks.getScreen.mockClear()
    await advance(30000)
    expect(mocks.getScreen).not.toHaveBeenCalled()
  })
})

describe('whether the channel works', () => {
  test('starts as working', async () => {
    const view = await mount()
    expect(view.result.current.channelWorks).toBe(true)
  })

  test('stays working when the message arrives after a state found by asking', async () => {
    const view = await mount()
    await join()
    await advance(0)
    mocks.getScreen.mockResolvedValue(screenState(2))
    await advance(20000)
    expect(view.result.current.state?.revision).toBe(2)
    await act(async () => screenChannel().receive('screen', screenState(2)))
    await advance(30000)
    expect(view.result.current.channelWorks).toBe(true)
  })

  test('says it does not work when a change found by asking never comes through the channel in 20 seconds', async () => {
    const view = await mount()
    await join()
    await advance(0)
    mocks.getScreen.mockResolvedValue(screenState(2))
    await advance(20000)
    expect(view.result.current.channelWorks).toBe(true)
    await advance(19000)
    expect(view.result.current.channelWorks).toBe(true)
    await advance(1000)
    expect(view.result.current.channelWorks).toBe(false)
  })

  test('works again when a message with the newest revision comes after all', async () => {
    const view = await mount()
    await join()
    await advance(0)
    mocks.getScreen.mockResolvedValue(screenState(2))
    await advance(40000)
    expect(view.result.current.channelWorks).toBe(false)
    await act(async () => screenChannel().receive('screen', screenState(3)))
    expect(view.result.current.channelWorks).toBe(true)
  })

  test('does not blame the channel for changes found while it was down', async () => {
    const view = await mount()
    await join()
    await advance(0)
    await act(async () => screenChannel().status('CLOSED'))
    mocks.getScreen.mockResolvedValue(screenState(2))
    await advance(3000)
    await act(async () => screenChannel().status('SUBSCRIBED'))
    await advance(60000)
    expect(view.result.current.channelWorks).toBe(true)
  })

  test('does not count the first state as a change', async () => {
    const view = await mount()
    await join()
    await advance(60000)
    expect(view.result.current.channelWorks).toBe(true)
  })

  test('says it does not work when the channel never joins in 20 seconds', async () => {
    const view = await mount()
    await advance(19000)
    expect(view.result.current.channelWorks).toBe(true)
    await advance(1000)
    expect(view.result.current.channelWorks).toBe(false)
  })

  test('does not say so when the channel joined in time', async () => {
    const view = await mount()
    await advance(5000)
    await join()
    await advance(60000)
    expect(view.result.current.channelWorks).toBe(true)
  })
})
