import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { SaveTrackerProvider, useSaveTracker } from '@/editor/autosave'
import { completePoints, gameData, sessionOf } from './test-data'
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
  refresh.mockResolvedValue(null)
})

const refresh = vi.fn()

function setup(current = 'lobby', data = gameData(), session = sessionOf({ current_slide: current })) {
  return renderHook(
    ({ data: input }) =>
      usePresenter({
        session: {
          id: session.id,
          current_slide: session.current_slide,
          clip: session.clip,
        },
        data: input,
        refresh,
      }),
    { initialProps: { data } },
  )
}

function manyTeams(count = 13) {
  return gameData({
    teams: Array.from({ length: count }, (_, index) => ({
      id: `t${index + 1}`,
      name: `Drużyna ${index + 1}`,
      position: index + 1,
    })),
  })
}

function otherTab(key: string) {
  refresh.mockResolvedValue({ current_slide: key, clip: { playing: false, restarts: 0, volume: 80 } })
}

async function checkNow() {
  await act(async () => {
    window.dispatchEvent(new Event('focus'))
  })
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
  const { result } = setup('r1-answers-15')
  act(() => result.current.next())
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalled())
  const change = lastChange()
  expect(change.current_slide).toBe('r1-points')
  expect(change.screen.kind).toBe('answers')
  expect('clip' in change).toBe(false)
})

test('reveals one more answer with each next and moves to the points after the last one', async () => {
  const { result } = setup('r1-answers')
  const shown = () => {
    const screen = lastChange().screen
    return screen.categories.flatMap((c: { items: { answer: string | null }[] }) => c.items).filter(
      (item: { answer: string | null }) => item.answer !== null,
    ).length
  }
  act(() => result.current.next())
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(1))
  expect(lastChange().current_slide).toBe('r1-answers-1')
  expect(shown()).toBe(1)
  act(() => result.current.goTo('r1-answers-15'))
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(2))
  expect(shown()).toBe(15)
  act(() => result.current.next())
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(3))
  expect(lastChange().current_slide).toBe('r1-points')
})

test('hides the last revealed answer again with previous', async () => {
  const { result } = setup('r1-answers-4')
  act(() => result.current.prev())
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(1))
  expect(lastChange().current_slide).toBe('r1-answers-3')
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
  act(() => result.current.goTo('c5q2'))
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
  await new Promise((resolve) => setTimeout(resolve, 30))
  expect(mocks.updateScreen).toHaveBeenCalledTimes(1)
})

test('treats a frozen game the same when a clip command is refused', async () => {
  mocks.updateScreen.mockRejectedValueOnce({ code: '55000', message: 'frozen' })
  const { result } = setup('c1')
  act(() => result.current.setPlaying(true))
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

test('starts the countdown on the bonus question and clears it with the answers slide after it', async () => {
  const { result } = setup('tb1', tiedData())
  const before = Date.now()
  act(() => result.current.startTimer())
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(1))
  const timer = lastChange().clip.timer as number
  expect(timer).toBeGreaterThanOrEqual(before)
  expect(lastChange()).toEqual({ clip: { playing: false, restarts: 0, volume: 80, timer } })
  expect(result.current.clip.timer).toBe(timer)
  act(() => result.current.next())
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(2))
  expect(lastChange().current_slide).toBe('r3-answers')
  expect('timer' in lastChange().clip).toBe(false)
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

test('does not play the next clip when play is pressed while that slide is being written', async () => {
  const first = deferred()
  mocks.updateScreen.mockReturnValueOnce(first.promise)
  const { result } = setup('c1')
  act(() => result.current.next())
  act(() => result.current.setPlaying(true))
  first.resolve()
  await waitFor(() => expect(result.current.shownIndex).toBe(2))
  await new Promise((resolve) => setTimeout(resolve, 30))
  expect(mocks.updateScreen).toHaveBeenCalledTimes(1)
  expect(result.current.clip.playing).toBe(false)
})

test('follows the clip of the new slide once it is written', async () => {
  const data = gameData()
  Object.assign(data.questions.find((item) => item.id === 'c1-1')!, {
    media_type: 'youtube',
    youtube_url: 'https://youtu.be/dQw4w9WgXcQ',
    yt_autoplay: true,
  })
  const first = deferred()
  mocks.updateScreen.mockReturnValueOnce(first.promise)
  const { result } = setup('c1', data)
  act(() => result.current.next())
  act(() => result.current.setPlaying(false))
  first.resolve()
  await waitFor(() => expect(result.current.shownIndex).toBe(2))
  expect(result.current.clip.playing).toBe(true)
  expect(mocks.updateScreen).toHaveBeenCalledTimes(1)
})

test('still sends a clip command for the slide on the screen when the next write fails', async () => {
  mocks.updateScreen.mockRejectedValueOnce(new Error('boom'))
  const { result } = setup('c1')
  act(() => result.current.next())
  await waitFor(() => expect(result.current.error).toBe(true))
  act(() => result.current.setPlaying(true))
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(2))
  expect(lastChange()).toEqual({ clip: { playing: true, restarts: 0, volume: 80 } })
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

test('passes the bold marks of the answer to the presenter', () => {
  const data = gameData()
  Object.assign(data.questions.find((item) => item.id === 'c2-3')!, { answer: 'Lampa **naftowa**' })
  const { result } = setup('c2q3', data)
  expect(result.current.answer).toBe('Lampa **naftowa**')
})

test('shows the letter and the text of the correct option of an A/B/C question to the presenter', () => {
  const data = gameData()
  Object.assign(data.questions.find((item) => item.id === 'c2-3')!, {
    question_type: 'choice',
    option_a: 'Paryż',
    option_b: 'Londyn',
    option_c: 'Rzym',
    correct_option: 'b',
  })
  const { result } = setup('c2q3', data)
  expect(result.current.answer).toBe('B. Londyn')
})

function tiedData(extra: Partial<ReturnType<typeof gameData>> = {}) {
  return gameData({
    points: new Map([
      ['t1', new Map([[7, 5]])],
      ['t2', new Map([[7, 5]])],
    ]),
    ...extra,
  })
}

const equallyClose = new Map([
  ['t1', new Map([['tb1', 5]])],
  ['t2', new Map([['tb1', 15]])],
])

test('shows the number of the tie-breaker answer to the presenter', () => {
  const { result } = setup('tb1', tiedData())
  expect(result.current.answer).toBe('10')
})

test('reports a tie that the tie-breaker could not settle', () => {
  expect(setup('lobby', tiedData({ guesses: equallyClose })).result.current.unresolved).toBe(true)
  expect(setup('lobby').result.current.unresolved).toBe(false)
})

test('goes back to the closest earlier step and writes it when the current step disappears', async () => {
  const { result, rerender } = setup('tb1-answer', tiedData())
  expect(result.current.steps[result.current.index].key).toBe('tb1-answer')
  const data = tiedData()
  rerender({ data: { ...data, questions: data.questions.filter((item) => item.category_id !== null) } })
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalled())
  expect(lastChange().current_slide).toBe('r3-scores')
  expect(result.current.steps[result.current.index].key).toBe('r3-scores')
  await waitFor(() => expect(result.current.shownKey).toBe('r3-scores'))
})

test('keeps its step when a tie-breaker appears after it', () => {
  const { result, rerender } = setup('c1q1')
  rerender({ data: tiedData() })
  expect(result.current.steps[result.current.index].key).toBe('c1q1')
  expect(mocks.updateScreen).not.toHaveBeenCalled()
})

test('asks the database before it writes a step and drops the write when another tab moved on', async () => {
  const { result } = setup('lobby')
  otherTab('c1q2')
  act(() => result.current.next())
  await waitFor(() => expect(result.current.shownKey).toBe('c1q2'))
  expect(mocks.updateScreen).not.toHaveBeenCalled()
})

test('writes the step when the database still has the slide this tab wrote', async () => {
  const { result } = setup('lobby')
  refresh.mockResolvedValue({ current_slide: 'lobby', clip: { playing: false, restarts: 0, volume: 80 } })
  act(() => result.current.next())
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(1))
  expect(lastChange().current_slide).toBe('c1')
})

test('writes the step when the database cannot be reached', async () => {
  const { result } = setup('lobby')
  refresh.mockRejectedValue(new Error('offline'))
  act(() => result.current.next())
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(1))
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

test('stays on its step when steps before it appear', () => {
  const { result, rerender } = setup('r2-scores')
  const before = result.current.index
  rerender({ data: manyTeams() })
  expect(result.current.steps[result.current.index].key).toBe('r2-scores')
  expect(result.current.index).toBeGreaterThan(before)
})

test('goes to the step after its own when steps before it appear', async () => {
  const { result, rerender } = setup('r2-scores')
  rerender({ data: manyTeams() })
  act(() => result.current.next())
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalled())
  expect(lastChange().current_slide).toBe('r2-scores-2')
})

test('goes to the step before its own when steps appear after it', async () => {
  const { result, rerender } = setup('c7', tiedData())
  rerender({ data: tiedData({ teams: manyTeams().teams }) })
  act(() => result.current.prev())
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalled())
  expect(lastChange().current_slide).toBe('r2-scores-2')
})

test('writes a waiting step by its key when the steps shift before it is written', async () => {
  const first = deferred()
  mocks.updateScreen.mockReturnValueOnce(first.promise)
  const { result, rerender } = setup('lobby')
  act(() => result.current.goTo('c1'))
  act(() => result.current.goTo('r2-scores'))
  rerender({ data: manyTeams() })
  first.resolve()
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(2))
  expect(lastChange().current_slide).toBe('r2-scores')
})

test('writes a failed step by its key when the steps shift before the retry', async () => {
  mocks.updateScreen.mockRejectedValueOnce(new Error('boom'))
  const { result, rerender } = setup('lobby')
  act(() => result.current.goTo('r2-scores'))
  await waitFor(() => expect(result.current.error).toBe(true))
  rerender({ data: manyTeams() })
  act(() => result.current.retry())
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(2))
  expect(lastChange().current_slide).toBe('r2-scores')
})

test('follows the step another tab moved to without writing', async () => {
  const { result } = setup('c1')
  otherTab('c3q2')
  await checkNow()
  await waitFor(() => expect(result.current.steps[result.current.index].key).toBe('c3q2'))
  expect(result.current.shownIndex).toBe(result.current.index)
  expect(mocks.updateScreen).not.toHaveBeenCalled()
})

test('steps on from the place another tab moved to', async () => {
  const { result } = setup('c1')
  otherTab('c5')
  await checkNow()
  await waitFor(() => expect(result.current.steps[result.current.index].key).toBe('c5'))
  act(() => result.current.next())
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalled())
  expect(lastChange().current_slide).toBe('c5q1')
})

test('takes the clip command of the other tab along with its step', async () => {
  const { result } = setup('c1q1')
  refresh.mockResolvedValue({ current_slide: 'c1q2', clip: { playing: true, restarts: 3, volume: 40 } })
  await checkNow()
  await waitFor(() => expect(result.current.clip).toEqual({ playing: true, restarts: 3, volume: 40 }))
})

test('ignores an answer that was asked for before its own write finished', async () => {
  const slow = deferred()
  const { result } = setup('c1')
  refresh.mockReturnValueOnce(
    slow.promise.then(() => ({ current_slide: 'c1', clip: { playing: false, restarts: 0, volume: 80 } })),
  )
  await checkNow()
  act(() => result.current.next())
  await waitFor(() => expect(result.current.shownIndex).toBe(2))
  slow.resolve()
  await act(async () => {
    await slow.promise
  })
  expect(result.current.steps[result.current.index].key).toBe('c1q1')
  expect(result.current.shownIndex).toBe(result.current.index)
})

test('does not move while a step is waiting to be written', async () => {
  const first = deferred()
  mocks.updateScreen.mockReturnValueOnce(first.promise)
  const { result } = setup('c1')
  act(() => result.current.next())
  otherTab('c5')
  await checkNow()
  expect(result.current.steps[result.current.index].key).toBe('c1q1')
  first.resolve()
  await waitFor(() => expect(result.current.shownIndex).toBe(2))
})

test('asks for the session every 10 seconds', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  try {
    setup('c1')
    expect(refresh).not.toHaveBeenCalled()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000)
    })
    expect(refresh).toHaveBeenCalledTimes(1)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000)
    })
    expect(refresh).toHaveBeenCalledTimes(2)
  } finally {
    vi.useRealTimers()
  }
})

test('keeps its step when asking for the session fails', async () => {
  const { result } = setup('c1')
  refresh.mockRejectedValue(new Error('offline'))
  await checkNow()
  expect(result.current.steps[result.current.index].key).toBe('c1')
})

test('stops asking for the session after the game is finished', async () => {
  mocks.updateScreen.mockRejectedValueOnce({ code: '55000', message: 'frozen' })
  const { result } = setup('lobby')
  act(() => result.current.next())
  await waitFor(() => expect(result.current.finished).toBe(true))
  refresh.mockClear()
  await checkNow()
  expect(refresh).not.toHaveBeenCalled()
})

function setupGated(current: string, data = gameData({ points: completePoints() })) {
  const session = sessionOf({ current_slide: current })
  return renderHook(
    ({ data: input }) => ({
      presenter: usePresenter({
        session: {
          id: session.id,
          current_slide: session.current_slide,
          clip: session.clip,
        },
        data: input,
        refresh,
      }),
      tracker: useSaveTracker(),
    }),
    { initialProps: { data }, wrapper: SaveTrackerProvider },
  )
}

type Gated = ReturnType<typeof setupGated>['result']

function holdSave(result: Gated, save: () => Promise<void>) {
  act(() => {
    result.current.tracker.track<number | null>('score:t1:7', 5, {
      baseline: null,
      save,
      equals: Object.is,
      delayMs: 400,
    })
  })
}

const moves: [string, string, (result: Gated) => void][] = [
  ['the next button', 'tb1-answer', (result) => result.current.presenter.next()],
  ['the previous button', 'r3-answers-15', (result) => result.current.presenter.prev()],
  ['the slide list', 'c1', (result) => result.current.presenter.goTo('c1')],
]

test.each(moves)(
  'waits for a running save before %s leaves the points step',
  async (_name, target, move) => {
    const { result } = setupGated('r3-points')
    const saving = deferred()
    holdSave(result, () => saving.promise)
    act(() => {
      move(result)
    })
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(mocks.updateScreen).not.toHaveBeenCalled()
    expect(result.current.presenter.steps[result.current.presenter.index].key).toBe('r3-points')
    saving.resolve()
    await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(1))
    expect(lastChange().current_slide).toBe(target)
  },
)

test.each(moves)(
  'stays on the points step with the failed save when %s is used',
  async (_name, _target, move) => {
    const { result } = setupGated('r3-points')
    holdSave(result, () => Promise.reject(new Error('offline')))
    act(() => {
      move(result)
    })
    await waitFor(() => expect(result.current.tracker.state).toBe('failed'))
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(mocks.updateScreen).not.toHaveBeenCalled()
    expect(result.current.presenter.steps[result.current.presenter.index].key).toBe('r3-points')
  },
)

test.each(moves)(
  'stays on the points step and focuses the invalid cell when %s is used',
  async (_name, _target, move) => {
    const { result } = setupGated('r3-points')
    const entry = document.createElement('div')
    entry.setAttribute('data-entry', '')
    const cell = document.createElement('input')
    cell.setAttribute('aria-invalid', 'true')
    entry.append(cell)
    document.body.append(entry)
    try {
      act(() => {
      move(result)
    })
      await new Promise((resolve) => setTimeout(resolve, 30))
      expect(document.activeElement).toBe(cell)
      expect(mocks.updateScreen).not.toHaveBeenCalled()
      expect(result.current.presenter.steps[result.current.presenter.index].key).toBe('r3-points')
    } finally {
      entry.remove()
    }
  },
)

test('moves on at once from a points step when nothing is being saved', async () => {
  const { result } = setupGated('r3-points')
  act(() => {
    void result.current.presenter.next()
  })
  expect(result.current.presenter.steps[result.current.presenter.index].key).toBe('tb1-answer')
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(1))
})

function setupMissing(current: string, points: ReturnType<typeof completePoints>) {
  const onMissingPoints = vi.fn()
  const session = sessionOf({ current_slide: current })
  const view = renderHook(
    () =>
      usePresenter({
        session: { id: session.id, current_slide: session.current_slide, clip: session.clip },
        data: gameData({ points }),
        refresh,
        onMissingPoints,
      }),
    { wrapper: SaveTrackerProvider },
  )
  return { ...view, onMissingPoints }
}

test('does not move on from a points step while a point of its round is missing', async () => {
  const points = completePoints()
  points.get('t2')!.delete(8)
  const { result, onMissingPoints } = setupMissing('r3-points', points)
  act(() => {
    void result.current.next()
  })
  await new Promise((resolve) => setTimeout(resolve, 30))
  expect(result.current.steps[result.current.index].key).toBe('r3-points')
  expect(mocks.updateScreen).not.toHaveBeenCalled()
  expect(onMissingPoints).toHaveBeenCalledWith(3)
  act(() => {
    void result.current.goTo('final')
  })
  expect(result.current.steps[result.current.index].key).toBe('r3-points')
})

test('lets the presenter go back from a points step with points missing', async () => {
  const points = completePoints()
  points.get('t1')!.delete(1)
  const { result } = setupMissing('r1-points', points)
  act(() => {
    void result.current.prev()
  })
  expect(result.current.steps[result.current.index].key).toBe('r1-answers-15')
})

test('only counts the points of the step’s own round', async () => {
  const points = completePoints()
  points.get('t1')!.delete(9)
  const { result } = setupMissing('r1-points', points)
  act(() => {
    void result.current.next()
  })
  expect(result.current.steps[result.current.index].key).toBe('r1-scores')
})

test('does not hold back a move from a step that has no entry', async () => {
  const { result } = setupGated('c1')
  holdSave(result, () => new Promise(() => {}))
  act(() => {
    void result.current.presenter.next()
  })
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(1))
})

function pointsOf(entries: [string, [number, number][]][]) {
  return new Map(entries.map(([team, cells]) => [team, new Map(cells)]))
}

test('writes a scoreboard again when the points behind it change', async () => {
  const { result, rerender } = setup('r1-scores')
  await waitFor(() => expect(result.current.payload?.kind).toBe('scoreboard'))
  rerender({ data: gameData({ points: pointsOf([['t1', [[1, 5]]]]) }) })
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(1))
  const change = lastChange()
  expect(change.current_slide).toBe('r1-scores')
  expect(change.screen.rows[0].total).toBe(5)
  expect('clip' in change).toBe(false)
})

test('does not write a scoreboard again when the change leaves it as it was', async () => {
  const { result, rerender } = setup('r1-scores')
  await waitFor(() => expect(result.current.payload?.kind).toBe('scoreboard'))
  rerender({ data: gameData({ points: pointsOf([['t1', [[7, 5]]]]) }) })
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(mocks.updateScreen).not.toHaveBeenCalled()
})

test('writes the tie-breaker answer again when a guess changes', async () => {
  const guesses = (value: number) => new Map([['t1', new Map([['tb1', value]])]])
  const { result, rerender } = setup('tb1-answer', tiedData({ guesses: guesses(5) }))
  await waitFor(() => expect(result.current.payload?.kind).toBe('tiebreak-answer'))
  rerender({ data: tiedData({ guesses: guesses(8) }) })
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(1))
  expect(lastChange().screen.guesses[0].guess).toBe(8)
})

test('writes the final results again when the totals change', async () => {
  const { result, rerender } = setup('final')
  await waitFor(() => expect(result.current.payload?.kind).toBe('final'))
  rerender({ data: gameData({ points: pointsOf([['t2', [[1, 4]]]]) }) })
  await waitFor(() => expect(mocks.updateScreen).toHaveBeenCalledTimes(1))
  expect(lastChange().screen.rows[0].team.id).toBe('t2')
})

test('does not write a question slide again when the points change', async () => {
  const { result, rerender } = setup('c1q1')
  await waitFor(() => expect(result.current.payload?.kind).toBe('question'))
  rerender({ data: gameData({ points: pointsOf([['t1', [[1, 5]]]]) }) })
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(mocks.updateScreen).not.toHaveBeenCalled()
})
