import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { FakePlayer } from '@/youtube/fake-player'
import type { AudienceReport, ScreenState } from '../session-types'
import type { SlidePayload } from '../slide-types'
import { realtime } from './fake-channel'

const mocks = vi.hoisted(() => ({ getScreen: vi.fn() }))

vi.mock('@/lib/supabase', async () => {
  const { realtime } = await import('./fake-channel')
  return { supabase: realtime }
})
vi.mock('../session-data', () => ({ getScreen: mocks.getScreen }))

import { ScreenPage } from './ScreenPage'

const clip = { videoId: 'dQw4w9WgXcQ', start: 0, end: 30, sound: true, autoplay: false, hideTitle: true }
const film: SlidePayload = {
  kind: 'question',
  categoryPosition: 1,
  categoryName: 'Film',
  number: 1,
  text: 'Co to za film?',
  media: { type: 'youtube', clip },
}

function category(name: string): SlidePayload {
  return { kind: 'category', quizName: 'Quiz', position: 1, name }
}

function screenState(
  revision: number,
  payload: SlidePayload = category(`Slajd ${revision}`),
  overrides: Partial<ScreenState> = {},
): ScreenState {
  return {
    payload,
    blackout: false,
    clip: { playing: false, restarts: 0, volume: 80 },
    revision,
    status: 'live',
    ...overrides,
  }
}

async function flush() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0)
  })
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

async function open(path = '/screen/ABC234') {
  const root = createRootRoute({ component: Outlet })
  const screenRoute = createRoute({
    getParentRoute: () => root,
    path: '/screen/$code',
    component: function Screen() {
      return <ScreenPage code={screenRoute.useParams().code} />
    },
  })
  const entryRoute = createRoute({
    getParentRoute: () => root,
    path: '/screen',
    component: () => <p>Wpisywanie kodu</p>,
  })
  const router = createRouter({
    routeTree: root.addChildren([screenRoute, entryRoute]),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  render(<RouterProvider router={router} />)
  await flush()
  await flush()
}

function channel(name: string) {
  return realtime.named(name)!
}

async function receive(state: ScreenState) {
  await act(async () => channel('screen:ABC234').receive('screen', state))
}

function reports(): AudienceReport[] {
  return channel('remote:ABC234').sent.map((message) => message.payload as AudienceReport)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
  realtime.reset()
  mocks.getScreen.mockReset()
  mocks.getScreen.mockResolvedValue(screenState(1))
  FakePlayer.install()
  Object.defineProperty(document.documentElement, 'requestFullscreen', {
    configurable: true,
    value: vi.fn().mockResolvedValue(undefined),
  })
})

afterEach(() => {
  cleanup()
  FakePlayer.uninstall()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('before the first state', () => {
  test('says it is connecting', async () => {
    mocks.getScreen.mockReturnValue(new Promise(() => {}))
    await open()
    expect(screen.getByText('Łączenie…')).toBeTruthy()
  })

  test('keeps saying so while the first load fails and shows the slide when it works', async () => {
    mocks.getScreen.mockRejectedValueOnce(new Error('offline'))
    await open()
    expect(screen.getByText('Łączenie…')).toBeTruthy()
    await advance(3000)
    expect(screen.queryByText('Łączenie…')).toBeNull()
    expect(screen.getByText('Slajd 1')).toBeTruthy()
  })
})

describe('a wrong code', () => {
  test('says there is no such game with a way back to the code page', async () => {
    mocks.getScreen.mockResolvedValue(null)
    await open('/screen/NOPE23')
    expect(screen.getByText('Nie ma takiej gry. Sprawdź kod.')).toBeTruthy()
    const back = screen.getByRole('link', { name: /kod/i })
    expect(back.getAttribute('href')).toBe('/screen')
  })

  test('does not join any channel for a game that does not exist', async () => {
    mocks.getScreen.mockResolvedValue(null)
    await open('/screen/NOPE23')
    expect(realtime.channels.every((c) => c.removed)).toBe(true)
  })
})

describe('the first click', () => {
  test('covers the screen until it is clicked', async () => {
    await open()
    expect(screen.getByRole('button', { name: 'Kliknij, aby rozpocząć' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Kliknij, aby rozpocząć' }))
    expect(screen.queryByRole('button', { name: 'Kliknij, aby rozpocząć' })).toBeNull()
  })

  test('asks for full screen when it is clicked', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Kliknij, aby rozpocząć' }))
    expect(document.documentElement.requestFullscreen).toHaveBeenCalled()
  })

  test('goes on when full screen is refused', async () => {
    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      configurable: true,
      value: vi.fn().mockRejectedValue(new Error('refused')),
    })
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Kliknij, aby rozpocząć' }))
    await flush()
    expect(screen.queryByRole('button', { name: 'Kliknij, aby rozpocząć' })).toBeNull()
    expect(screen.getByText('Slajd 1')).toBeTruthy()
  })

  test('goes on when the browser throws on the full screen request', async () => {
    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      configurable: true,
      value: vi.fn(() => {
        throw new Error('not allowed')
      }),
    })
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Kliknij, aby rozpocząć' }))
    expect(screen.queryByRole('button', { name: 'Kliknij, aby rozpocząć' })).toBeNull()
  })

  test('keeps the slides behind the cover up to date', async () => {
    await open()
    await receive(screenState(2))
    expect(screen.getByRole('button', { name: 'Kliknij, aby rozpocząć' })).toBeTruthy()
    expect(screen.getByText('Slajd 2')).toBeTruthy()
  })
})

describe('what is shown', () => {
  test('shows the slide of the current state and follows the channel', async () => {
    await open()
    expect(screen.getByText('Slajd 1')).toBeTruthy()
    await receive(screenState(2))
    expect(screen.getByText('Slajd 2')).toBeTruthy()
    expect(screen.queryByText('Slajd 1')).toBeNull()
  })

  test('keeps the last slide while it cannot ask for news', async () => {
    await open()
    mocks.getScreen.mockRejectedValue(new Error('offline'))
    await advance(9000)
    expect(screen.getByText('Slajd 1')).toBeTruthy()
  })

  test('shows a black screen during a blackout and the slide again after it', async () => {
    await open()
    expect(screen.queryByTestId('blackout')).toBeNull()
    await receive(screenState(2, category('Slajd 2'), { blackout: true }))
    expect(screen.getByTestId('blackout')).toBeTruthy()
    await receive(screenState(3, category('Slajd 2'), { blackout: false }))
    expect(screen.queryByTestId('blackout')).toBeNull()
    expect(screen.getByText('Slajd 2')).toBeTruthy()
  })

  test('thanks the players when the game is finished', async () => {
    await open()
    await receive(screenState(2, category('Slajd 2'), { status: 'finished' }))
    expect(screen.getByText('Dziękujemy za grę!')).toBeTruthy()
  })

  test('keeps the final results on the screen when the game finished on them', async () => {
    const final: SlidePayload = {
      kind: 'final',
      quizName: 'Quiz',
      rows: [{ team: { id: 't1', name: 'Lisy', color: 0 }, place: 1, rounds: [4, 5, 6], total: 15 }],
      page: 1,
      pages: 1,
      total: 1,
    }
    await open()
    await receive(screenState(2, final, { status: 'finished' }))
    expect(screen.queryByText('Dziękujemy za grę!')).toBeNull()
    expect(screen.getByText('Lisy')).toBeTruthy()
  })

  test('thanks the players when the page loads on a finished game', async () => {
    mocks.getScreen.mockResolvedValue(screenState(9, category('Koniec'), { status: 'finished' }))
    await open()
    expect(screen.getByText('Dziękujemy za grę!')).toBeTruthy()
  })
})

describe('the clip', () => {
  async function player() {
    await act(async () => {})
    const current = FakePlayer.instances.at(-1)!
    await act(async () => current.events.onReady())
    await act(async () => current.settle())
    return current
  }

  test('follows the commands of the presenter', async () => {
    mocks.getScreen.mockResolvedValue(screenState(1, film))
    await open()
    const current = await player()
    expect(current.getPlayerState()).toBe(5)
    await receive(screenState(2, film, { clip: { playing: true, restarts: 1, volume: 55 } }))
    await act(async () => current.settle())
    expect(current.getPlayerState()).toBe(1)
    expect(current.setVolume).toHaveBeenLastCalledWith(55)
    await receive(screenState(3, film, { clip: { playing: false, restarts: 1, volume: 55 } }))
    await act(async () => current.settle())
    expect(current.getPlayerState()).toBe(2)
  })

  test('starts from its beginning and paused after a reload in the middle of a clip', async () => {
    mocks.getScreen.mockResolvedValue(
      screenState(7, film, { clip: { playing: true, restarts: 2, volume: 80 } }),
    )
    await open()
    const current = await player()
    expect(current.loadVideoById).not.toHaveBeenCalled()
    expect(current.cueVideoById).toHaveBeenCalledTimes(1)
    expect(current.getPlayerState()).toBe(5)
  })

  test('plays on the next command after such a reload', async () => {
    mocks.getScreen.mockResolvedValue(
      screenState(7, film, { clip: { playing: true, restarts: 2, volume: 80 } }),
    )
    await open()
    const current = await player()
    await receive(screenState(8, film, { clip: { playing: true, restarts: 3, volume: 80 } }))
    await act(async () => current.settle())
    expect(current.loadVideoById).toHaveBeenCalledTimes(1)
    expect(current.getPlayerState()).toBe(1)
  })

  test('plays a clip that arrives with a new slide', async () => {
    await open()
    await receive(screenState(2, film, { clip: { playing: true, restarts: 0, volume: 80 } }))
    const current = await player()
    expect(current.getPlayerState()).toBe(1)
  })

  test('pauses the clip during a blackout and goes on after it', async () => {
    await open()
    await receive(screenState(2, film, { clip: { playing: true, restarts: 0, volume: 80 } }))
    const current = await player()
    await receive(screenState(3, film, { blackout: true, clip: { playing: true, restarts: 0, volume: 80 } }))
    await act(async () => current.settle())
    expect(current.getPlayerState()).toBe(2)
    expect(screen.getByTestId('blackout')).toBeTruthy()
    await receive(screenState(4, film, { blackout: false, clip: { playing: true, restarts: 0, volume: 80 } }))
    await act(async () => current.settle())
    expect(current.getPlayerState()).toBe(1)
  })
})

describe('the mouse pointer', () => {
  test('hides after 3 seconds without moving', async () => {
    await open()
    const root = screen.getByTestId('screen-root')
    expect(root.className).not.toContain('cursor-none')
    await advance(2900)
    expect(root.className).not.toContain('cursor-none')
    await advance(200)
    expect(root.className).toContain('cursor-none')
  })

  test('shows again when the mouse moves and hides again after 3 more seconds', async () => {
    await open()
    const root = screen.getByTestId('screen-root')
    await advance(3100)
    fireEvent.mouseMove(root)
    expect(root.className).not.toContain('cursor-none')
    await advance(2900)
    expect(root.className).not.toContain('cursor-none')
    await advance(200)
    expect(root.className).toContain('cursor-none')
  })
})

describe('the report for the presenter', () => {
  async function joinRemote() {
    await act(async () => channel('remote:ABC234').status('SUBSCRIBED'))
  }

  test('says it is a screen in the presence of the remote channel', async () => {
    await open()
    await joinRemote()
    expect(channel('remote:ABC234').track).toHaveBeenCalledWith({ role: 'screen' })
  })

  test('reports no clip and no unlocked sound before the first click', async () => {
    await open()
    await joinRemote()
    expect(reports().at(-1)).toMatchObject({
      clipStatus: 'none',
      elapsed: 0,
      length: null,
      soundUnlocked: false,
      channelWorks: true,
    })
  })

  test('reports the sound as unlocked right after the first click', async () => {
    await open()
    await joinRemote()
    fireEvent.click(screen.getByRole('button', { name: 'Kliknij, aby rozpocząć' }))
    expect(reports().at(-1)?.soundUnlocked).toBe(true)
  })

  test('reports the status of the clip', async () => {
    mocks.getScreen.mockResolvedValue(screenState(1, film))
    await open()
    await joinRemote()
    expect(reports().at(-1)?.clipStatus).toBe('loading')
    await act(async () => {})
    const current = FakePlayer.instances.at(-1)!
    await act(async () => current.events.onReady())
    await act(async () => current.settle())
    expect(reports().at(-1)).toMatchObject({ clipStatus: 'ready', length: 30 })
  })

  describe('a play command that does not start the clip', () => {
    const playing = { playing: true, restarts: 1, volume: 80 }

    async function readyClip() {
      mocks.getScreen.mockResolvedValue(screenState(1, film))
      await open()
      await joinRemote()
      fireEvent.click(screen.getByRole('button', { name: 'Kliknij, aby rozpocząć' }))
      await act(async () => {})
      const current = FakePlayer.instances.at(-1)!
      await act(async () => current.events.onReady())
      await act(async () => current.settle())
      return current
    }

    test('is reported as blocked with the sound locked after 3 seconds', async () => {
      await readyClip()
      await receive(screenState(2, film, { clip: playing }))
      await advance(2900)
      expect(reports().at(-1)).toMatchObject({ clipStatus: 'ready', soundUnlocked: true })
      await advance(200)
      expect(reports().at(-1)).toMatchObject({ clipStatus: 'blocked', soundUnlocked: false })
    })

    test('is not reported when the clip starts in time', async () => {
      const current = await readyClip()
      await receive(screenState(2, film, { clip: playing }))
      await act(async () => current.settle())
      await advance(5000)
      expect(reports().at(-1)).toMatchObject({ clipStatus: 'playing', soundUnlocked: true })
    })

    test('is not reported while the clip is only waiting for a command', async () => {
      await readyClip()
      await advance(10000)
      expect(reports().at(-1)).toMatchObject({ clipStatus: 'ready', soundUnlocked: true })
    })

    test('is not reported during a blackout', async () => {
      await readyClip()
      await receive(screenState(2, film, { blackout: true, clip: playing }))
      await advance(5000)
      expect(reports().at(-1)?.clipStatus).toBe('ready')
    })

    test('stops being reported once the clip plays', async () => {
      const current = await readyClip()
      await receive(screenState(2, film, { clip: playing }))
      await advance(3100)
      await act(async () => current.settle())
      expect(reports().at(-1)).toMatchObject({ clipStatus: 'playing', soundUnlocked: true })
    })

    test('stays blocked but no longer asks for a click once the screen is clicked', async () => {
      await readyClip()
      await receive(screenState(2, film, { clip: playing }))
      await advance(3100)
      fireEvent.click(screen.getByTestId('screen-root'))
      expect(reports().at(-1)).toMatchObject({ clipStatus: 'blocked', soundUnlocked: true })
    })

    test('keeps saying blocked after the click so the presenter offers play, not pause', async () => {
      await readyClip()
      await receive(screenState(2, film, { clip: playing }))
      await advance(3100)
      fireEvent.click(screen.getByTestId('screen-root'))
      await advance(10000)
      expect(reports().at(-1)).toMatchObject({ clipStatus: 'blocked', soundUnlocked: true })
    })

    test('is reported again when a new play command also does not start the clip', async () => {
      await readyClip()
      await receive(screenState(2, film, { clip: playing }))
      await advance(3100)
      fireEvent.click(screen.getByTestId('screen-root'))
      await receive(screenState(3, film, { clip: { ...playing, restarts: 2 } }))
      await advance(3100)
      expect(reports().at(-1)).toMatchObject({ clipStatus: 'blocked', soundUnlocked: false })
    })
  })

  test('reports that the channel does not work when it never joins', async () => {
    await open()
    await joinRemote()
    await advance(20000)
    expect(reports().at(-1)?.channelWorks).toBe(false)
  })
})
