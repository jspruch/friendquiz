import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { gameData, sessionOf } from './test-data'
import { usePresenter } from './use-presenter'

const mocks = vi.hoisted(() => ({
  updateScreen: vi.fn(),
  createSignedUrl: vi.fn(),
}))

vi.mock('@/game/session-data', () => ({ updateScreen: mocks.updateScreen }))
vi.mock('@/lib/supabase', () => ({
  supabase: { storage: { from: () => ({ createSignedUrl: mocks.createSignedUrl }) } },
}))

beforeEach(() => {
  vi.resetAllMocks()
  mocks.updateScreen.mockResolvedValue(undefined)
  mocks.createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://signed/x' }, error: null })
})

function setup(current = 'lobby', data = gameData(), session = sessionOf({ current_slide: current })) {
  return renderHook(
    ({ data: input }) =>
      usePresenter({
        session: {
          id: session.id,
          current_slide: session.current_slide,
          clip: session.clip,
          blackout: session.blackout,
        },
        data: input,
      }),
    { initialProps: { data } },
  )
}

function deferred() {
  let resolve: () => void = () => {}
  let reject: (reason: unknown) => void = () => {}
  const promise = new Promise<void>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

const lastChange = () => mocks.updateScreen.mock.calls.at(-1)![1]

test('starts on the step the game was left on', () => {
  const { result } = setup('c2q3')
  expect(result.current.steps[result.current.index].key).toBe('c2q3')
})

test('falls back to the closest earlier step when the key is gone', () => {
  const { result } = setup('r1-scores-2')
  expect(result.current.steps[result.current.index].key).toBe('r1-scores')
})

test('shows the slide that is on the players screen', async () => {
  const { result } = setup('c1')
  await waitFor(() => expect(result.current.payload?.kind).toBe('category'))
})

test('writes the next slide with its payload and a reset clip command', async () => {
  const { result } = setup('lobby')
  act(() => result.current.next())
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(1))
  expect(mocks.updateScreen).toHaveBeenCalledWith('sess-1', {
    current_slide: 'c1',
    screen: { kind: 'category', quizName: 'Świąteczny Quiz 2026', position: 1, name: 'Kategoria 1' },
    clip: { playing: false, restarts: 0, volume: 80 },
  })
  await waitFor(() => expect(result.current.shownIndex).toBe(1))
})

test('starts a clip that is set to autoplay', async () => {
  const data = gameData()
  Object.assign(data.questions.find((item) => item.id === 'c1-1')!, {
    media_type: 'youtube',
    youtube_url: 'https://youtu.be/dQw4w9WgXcQ',
    yt_autoplay: true,
  })
  const { result } = setup('c1', data)
  act(() => result.current.next())
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalled())
  expect(lastChange().clip).toEqual({ playing: true, restarts: 0, volume: 80 })
  await waitFor(() => expect(result.current.clip.playing).toBe(true))
})

test('never writes the answer of a question', async () => {
  const { result } = setup('c1')
  act(() => result.current.next())
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalled())
  expect(JSON.stringify(mocks.updateScreen.mock.calls)).not.toContain('Sekret')
})

test('signs the image of a question and writes the link', async () => {
  const data = gameData()
  Object.assign(data.questions.find((item) => item.id === 'c1-1')!, {
    media_type: 'image',
    image_path: 'u/q.png',
  })
  const { result } = setup('c1', data)
  act(() => result.current.next())
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalled())
  expect(mocks.createSignedUrl).toHaveBeenCalledWith('u/q.png', 21600)
  expect(lastChange().screen.media).toEqual({ type: 'image', url: 'https://signed/x' })
})

test('keeps the screen and the clip as they are when moving to a step only the admin sees', async () => {
  const { result } = setup('r1-answers')
  act(() => result.current.next())
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalled())
  const change = lastChange()
  expect(change.current_slide).toBe('r1-points')
  expect(change.screen.kind).toBe('answers')
  expect('clip' in change).toBe(false)
})

test('does not touch the blackout when moving', async () => {
  const { result } = setup('lobby')
  act(() => result.current.next())
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalled())
  expect('blackout' in lastChange()).toBe(false)
})

test('writes only the newest of several quick steps, one write at a time', async () => {
  const first = deferred()
  mocks.updateScreen.mockReturnValueOnce(first.promise)
  const { result } = setup('lobby')
  act(() => result.current.next())
  act(() => result.current.next())
  act(() => result.current.next())
  act(() => result.current.next())
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(1))
  expect(result.current.index).toBe(4)
  first.resolve()
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(2))
  expect(lastChange().current_slide).toBe('c1q3')
  await waitFor(() => expect(result.current.shownIndex).toBe(4))
})

test('stops at the ends of the sequence', () => {
  const { result } = setup('lobby')
  act(() => result.current.prev())
  expect(result.current.index).toBe(0)
  expect(mocks.updateScreen).not.toHaveBeenCalled()
})

test('goes to any step from the list', async () => {
  const { result } = setup('lobby')
  const target = result.current.steps.findIndex((step) => step.key === 'c5q2')
  act(() => result.current.goTo(target))
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalled())
  expect(lastChange().current_slide).toBe('c5q2')
})

test('keeps the previous slide on the screen and reports a failed write', async () => {
  mocks.updateScreen.mockRejectedValueOnce(new Error('boom'))
  const { result } = setup('lobby')
  act(() => result.current.next())
  await waitFor(() => expect(result.current.error).toBe(true))
  expect(result.current.shownIndex).toBe(0)
})

test('writes the step again when the retry is pressed', async () => {
  mocks.updateScreen.mockRejectedValueOnce(new Error('boom'))
  const { result } = setup('lobby')
  act(() => result.current.next())
  await waitFor(() => expect(result.current.error).toBe(true))
  act(() => result.current.retry())
  await waitFor(() => expect(result.current.shownIndex).toBe(1))
  expect(result.current.error).toBe(false)
  expect(mocks.updateScreen).toHaveBeenCalledTimes(2)
})

test('a newer step replaces a failed one without showing the failure', async () => {
  const first = deferred()
  mocks.updateScreen.mockReturnValueOnce(first.promise)
  const { result } = setup('lobby')
  act(() => result.current.next())
  act(() => result.current.next())
  first.reject(new Error('boom'))
  await waitFor(() => expect(result.current.shownIndex).toBe(2))
  expect(result.current.error).toBe(false)
})

test('stops sending and reports a finished game when a write is refused as frozen', async () => {
  mocks.updateScreen.mockRejectedValueOnce({ code: '55000', message: 'A finished game cannot be changed' })
  const { result } = setup('lobby')
  act(() => result.current.next())
  await waitFor(() => expect(result.current.finished).toBe(true))
  expect(result.current.error).toBe(false)
  expect(mocks.updateScreen).toHaveBeenCalledTimes(1)
  act(() => result.current.next())
  act(() => result.current.setPlaying(true))
  act(() => result.current.toggleBlackout())
  await new Promise((resolve) => setTimeout(resolve, 30))
  expect(mocks.updateScreen).toHaveBeenCalledTimes(1)
})

test('treats a frozen game the same when a clip command or the blackout is refused', async () => {
  mocks.updateScreen.mockRejectedValueOnce({ code: '55000', message: 'frozen' })
  const { result } = setup('c1')
  act(() => result.current.toggleBlackout())
  await waitFor(() => expect(result.current.finished).toBe(true))
  expect(result.current.commandError).toBe(false)
})

test('does not call another failure a finished game', async () => {
  mocks.updateScreen.mockRejectedValueOnce({ code: '42501', message: 'denied' })
  const { result } = setup('lobby')
  act(() => result.current.next())
  await waitFor(() => expect(result.current.error).toBe(true))
  expect(result.current.finished).toBe(false)
})

test('plays, pauses, restarts and sets the volume of the clip', async () => {
  const { result } = setup('c1')
  act(() => result.current.setPlaying(true))
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(1))
  expect(mocks.updateScreen).toHaveBeenLastCalledWith('sess-1', {
    clip: { playing: true, restarts: 0, volume: 80 },
  })
  act(() => result.current.restartClip())
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(2))
  expect(lastChange()).toEqual({ clip: { playing: true, restarts: 1, volume: 80 } })
  act(() => result.current.setVolume(30))
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(3))
  expect(lastChange()).toEqual({ clip: { playing: true, restarts: 1, volume: 30 } })
  act(() => result.current.setPlaying(false))
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(4))
  expect(lastChange().clip.playing).toBe(false)
})

test('sends only the newest of quick volume changes', async () => {
  const first = deferred()
  mocks.updateScreen.mockReturnValueOnce(first.promise)
  const { result } = setup('c1')
  act(() => result.current.setVolume(10))
  act(() => result.current.setVolume(20))
  act(() => result.current.setVolume(30))
  first.resolve()
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(2))
  expect(lastChange().clip.volume).toBe(30)
})

test('drops a clip command that was waiting when the slide changes', async () => {
  const first = deferred()
  mocks.updateScreen.mockReturnValueOnce(first.promise)
  const { result } = setup('c1')
  act(() => result.current.next())
  act(() => result.current.setPlaying(true))
  act(() => result.current.next())
  first.resolve()
  await waitFor(() => expect(result.current.shownIndex).toBe(3))
  expect(mocks.updateScreen.mock.calls.every(([, change]) => 'current_slide' in change)).toBe(true)
  expect(result.current.clip.playing).toBe(false)
})

test('puts the screen out and back on', async () => {
  const { result } = setup('c1')
  act(() => result.current.toggleBlackout())
  await waitFor(() => expect(result.current.blackout).toBe(true))
  expect(mocks.updateScreen).toHaveBeenLastCalledWith('sess-1', { blackout: true })
  act(() => result.current.toggleBlackout())
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(2))
  expect(mocks.updateScreen).toHaveBeenLastCalledWith('sess-1', { blackout: false })
})

test('goes back to the confirmed blackout and reports when the write fails', async () => {
  mocks.updateScreen.mockRejectedValueOnce(new Error('boom'))
  const { result } = setup('c1')
  act(() => result.current.toggleBlackout())
  await waitFor(() => expect(result.current.commandError).toBe(true))
  expect(result.current.blackout).toBe(false)
})

test('writes the current slide again with the new team names and leaves the clip alone', async () => {
  const { result, rerender } = setup('lobby')
  rerender({
    data: gameData({
      teams: [
        { id: 't1', name: 'Lisy Nowe', position: 1 },
        { id: 't2', name: 'Wilki', position: 2 },
      ],
    }),
  })
  await act(async () => {
    await result.current.rewrite()
  })
  const change = lastChange()
  expect(change.current_slide).toBe('lobby')
  expect(change.screen.teams[0].name).toBe('Lisy Nowe')
  expect('clip' in change).toBe(false)
})

test('shows the answer of a question only to the presenter', () => {
  const { result } = setup('c2q3')
  expect(result.current.answer).toBe('Sekret 2.3')
})

test('shows the number of a tie-breaker answer to the presenter', () => {
  const { result } = setup('tb2')
  expect(result.current.answer).toBe('20')
})

test('has no answer on a category slide', () => {
  const { result } = setup('c2')
  expect(result.current.answer).toBeNull()
})

test('finds the clip of the slide on the screen', async () => {
  const data = gameData()
  Object.assign(data.questions.find((item) => item.id === 'c1-1')!, {
    media_type: 'youtube',
    youtube_url: 'https://youtu.be/dQw4w9WgXcQ',
    yt_start: 42,
    yt_end: 65,
  })
  const { result } = setup('c1q1', data)
  await waitFor(() => expect(result.current.screenClip?.videoId).toBe('dQw4w9WgXcQ'))
})
