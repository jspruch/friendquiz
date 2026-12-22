import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { AudienceReport } from '../session-types'
import type { SlidePayload } from '../slide-types'
import { buildReport, createReportThrottle, parseReport } from './report'

const report: AudienceReport = {
  clipStatus: 'playing',
  elapsed: 4.5,
  length: 30,
  soundUnlocked: true,
  channelWorks: true,
}

const clip = { videoId: 'dQw4w9WgXcQ', start: 0, end: 30, sound: true, autoplay: false, hideTitle: true }
const withClip: SlidePayload = {
  kind: 'question',
  categoryPosition: 1,
  categoryName: 'Film',
  number: 1,
  text: 'Co to?',
  media: { type: 'youtube', clip },
}
const withoutClip: SlidePayload = { kind: 'lobby', quizName: 'Quiz', teams: null }
const tieBreakWithClip: SlidePayload = {
  kind: 'tiebreak-question',
  quizName: 'Quiz',
  text: 'Ile?',
  media: { type: 'youtube', clip },
  teams: [],
}

describe('buildReport', () => {
  test('says there is no clip on a slide without one', () => {
    const built = buildReport({ payload: withoutClip, clip: null, soundUnlocked: false, channelWorks: true })
    expect(built).toEqual({ clipStatus: 'none', elapsed: 0, length: null, soundUnlocked: false, channelWorks: true })
  })

  test('says there is no clip on a slide with an image', () => {
    const payload: SlidePayload = { ...(withClip as Extract<SlidePayload, { kind: 'question' }>), media: { type: 'image', url: 'x' } }
    expect(buildReport({ payload, clip: null, soundUnlocked: true, channelWorks: true }).clipStatus).toBe('none')
  })

  test('reports a clip that has not told its state yet as loading', () => {
    const built = buildReport({ payload: withClip, clip: null, soundUnlocked: true, channelWorks: true })
    expect(built.clipStatus).toBe('loading')
  })

  test('reports a clip the browser refused to start as blocked with the sound locked', () => {
    const built = buildReport({
      payload: withClip,
      clip: { status: 'ready', elapsed: 0, length: 30 },
      soundUnlocked: true,
      channelWorks: true,
      refused: true,
    })
    expect(built).toEqual({
      clipStatus: 'blocked',
      elapsed: 0,
      length: 30,
      soundUnlocked: false,
      channelWorks: true,
    })
  })

  test('stops asking for a click after the screen was clicked but still reports blocked', () => {
    const built = buildReport({
      payload: withClip,
      clip: { status: 'ready', elapsed: 0, length: 30 },
      soundUnlocked: true,
      channelWorks: true,
      refused: true,
      refusalHeard: true,
    })
    expect(built).toMatchObject({ clipStatus: 'blocked', soundUnlocked: true })
  })

  test('ignores a refusal on a slide without a clip', () => {
    const built = buildReport({
      payload: withoutClip,
      clip: null,
      soundUnlocked: true,
      channelWorks: true,
      refused: true,
    })
    expect(built.clipStatus).toBe('none')
    expect(built.soundUnlocked).toBe(true)
  })

  test.each([
    ['a question', withClip],
    ['a tie-breaker', tieBreakWithClip],
  ])('takes the state of the clip of %s', (_name, payload) => {
    const built = buildReport({
      payload,
      clip: { status: 'paused', elapsed: 12, length: 30 },
      soundUnlocked: true,
      channelWorks: false,
    })
    expect(built).toEqual({
      clipStatus: 'paused',
      elapsed: 12,
      length: 30,
      soundUnlocked: true,
      channelWorks: false,
    })
  })
})

describe('parseReport', () => {
  test('accepts a well formed report', () => {
    expect(parseReport(report)).toEqual(report)
  })

  test('accepts a report without a known length', () => {
    expect(parseReport({ ...report, length: null })).toEqual({ ...report, length: null })
  })

  test('drops fields it does not know', () => {
    expect(parseReport({ ...report, extra: 'x' })).toEqual(report)
  })

  test.each([
    ['nothing', null],
    ['a string', 'x'],
    ['an array', []],
    ['an unknown clip status', { ...report, clipStatus: 'exploding' }],
    ['a text instead of the elapsed time', { ...report, elapsed: '4' }],
    ['a negative elapsed time', { ...report, elapsed: -1 }],
    ['an infinite elapsed time', { ...report, elapsed: Infinity }],
    ['a text instead of the length', { ...report, length: '30' }],
    ['a missing sound flag', { ...report, soundUnlocked: undefined }],
    ['a missing channel flag', { ...report, channelWorks: undefined }],
  ])('refuses %s', (_name, value) => {
    expect(parseReport(value)).toBeNull()
  })
})

describe('createReportThrottle', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  test('sends the first report at once', () => {
    const send = vi.fn()
    createReportThrottle(send).push(report)
    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith(report)
  })

  test('holds back a report that only moves the time and sends the newest one when the second is over', () => {
    const send = vi.fn()
    const throttle = createReportThrottle(send)
    throttle.push(report)
    throttle.push({ ...report, elapsed: 4.6 })
    throttle.push({ ...report, elapsed: 4.7 })
    expect(send).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(1000)
    expect(send).toHaveBeenCalledTimes(2)
    expect(send).toHaveBeenLastCalledWith({ ...report, elapsed: 4.7 })
  })

  test('sends at once when the status of the clip changes', () => {
    const send = vi.fn()
    const throttle = createReportThrottle(send)
    throttle.push(report)
    throttle.push({ ...report, clipStatus: 'ended' })
    expect(send).toHaveBeenCalledTimes(2)
    expect(send).toHaveBeenLastCalledWith({ ...report, clipStatus: 'ended' })
  })

  test('sends at once when the sound gets unlocked', () => {
    const send = vi.fn()
    const throttle = createReportThrottle(send)
    throttle.push({ ...report, soundUnlocked: false })
    throttle.push(report)
    expect(send).toHaveBeenCalledTimes(2)
  })

  test('sends at once when the channel stops working', () => {
    const send = vi.fn()
    const throttle = createReportThrottle(send)
    throttle.push(report)
    throttle.push({ ...report, channelWorks: false })
    expect(send).toHaveBeenCalledTimes(2)
  })

  test('sends no more than once a second while the time moves ten times a second', () => {
    const send = vi.fn()
    const throttle = createReportThrottle(send)
    for (let step = 0; step < 30; step += 1) {
      throttle.push({ ...report, elapsed: step / 10 })
      vi.advanceTimersByTime(100)
    }
    vi.advanceTimersByTime(1000)
    expect(send.mock.calls.length).toBeLessThanOrEqual(4)
    expect(send.mock.calls.length).toBeGreaterThanOrEqual(3)
  })

  test('sends nothing more after it was stopped', () => {
    const send = vi.fn()
    const throttle = createReportThrottle(send)
    throttle.push(report)
    throttle.push({ ...report, elapsed: 9 })
    throttle.stop()
    vi.advanceTimersByTime(5000)
    expect(send).toHaveBeenCalledTimes(1)
  })

  test('sends the same report again after a second when asked to repeat it', () => {
    const send = vi.fn()
    const throttle = createReportThrottle(send)
    throttle.push(report)
    vi.advanceTimersByTime(1000)
    throttle.repeat()
    expect(send).toHaveBeenCalledTimes(2)
    expect(send).toHaveBeenLastCalledWith(report)
  })
})
