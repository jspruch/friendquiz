import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { AudienceReport } from '../session-types'
import { realtime } from './fake-channel'

vi.mock('@/lib/supabase', async () => {
  const { realtime } = await import('./fake-channel')
  return { supabase: realtime }
})

import { useAudience, useReportSender } from './use-audience'

const report: AudienceReport = {
  clipStatus: 'playing',
  elapsed: 3,
  length: 30,
  soundUnlocked: true,
  channelWorks: true,
}

function remote() {
  return realtime.named('remote:ABC234')!
}

beforeEach(() => {
  vi.useFakeTimers()
  realtime.reset()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('useAudience', () => {
  test('joins the private remote channel of the game with the code in upper case', () => {
    renderHook(() => useAudience('abc234'))
    expect(realtime.channel).toHaveBeenCalledWith(
      'remote:ABC234',
      expect.objectContaining({ config: expect.objectContaining({ private: true }) }),
    )
    expect(remote().subscribe).toHaveBeenCalled()
  })

  test('starts with no screens and no report', () => {
    const { result } = renderHook(() => useAudience('ABC234'))
    expect(result.current).toEqual({ screens: 0, report: null })
  })

  test('counts the connected screens from the presence of the channel', () => {
    const { result } = renderHook(() => useAudience('ABC234'))
    act(() =>
      remote().setPresence({
        a: [{ role: 'screen' }],
        b: [{ role: 'screen' }, { role: 'screen' }],
      }),
    )
    expect(result.current.screens).toBe(3)
  })

  test('does not count other members of the channel as screens', () => {
    const { result } = renderHook(() => useAudience('ABC234'))
    act(() => remote().setPresence({ a: [{ role: 'screen' }], b: [{ role: 'host' }], c: [{}] }))
    expect(result.current.screens).toBe(1)
  })

  test('counts fewer screens when one leaves', () => {
    const { result } = renderHook(() => useAudience('ABC234'))
    act(() => remote().setPresence({ a: [{ role: 'screen' }], b: [{ role: 'screen' }] }))
    act(() => remote().setPresence({ a: [{ role: 'screen' }] }))
    expect(result.current.screens).toBe(1)
  })

  test('keeps the latest report', () => {
    const { result } = renderHook(() => useAudience('ABC234'))
    act(() => remote().receive('report', report))
    act(() => remote().receive('report', { ...report, elapsed: 4 }))
    expect(result.current.report).toEqual({ ...report, elapsed: 4 })
  })

  test('clears the report when the last screen leaves', () => {
    const { result } = renderHook(() => useAudience('ABC234'))
    act(() => remote().setPresence({ a: [{ role: 'screen' }] }))
    act(() => remote().receive('report', { ...report, screen: 'a' }))
    expect(result.current.report).toEqual(report)
    act(() => remote().setPresence({}))
    expect(result.current.screens).toBe(0)
    expect(result.current.report).toBeNull()
  })

  test('shows the report of the screen that is left when the other one leaves', () => {
    const { result } = renderHook(() => useAudience('ABC234'))
    act(() => remote().setPresence({ a: [{ role: 'screen' }], b: [{ role: 'screen' }] }))
    act(() => remote().receive('report', { ...report, screen: 'a', soundUnlocked: true }))
    act(() => remote().receive('report', { ...report, screen: 'b', soundUnlocked: false }))
    expect(result.current.report?.soundUnlocked).toBe(false)
    act(() => remote().setPresence({ a: [{ role: 'screen' }] }))
    expect(result.current.report?.soundUnlocked).toBe(true)
  })

  test('follows the screen that changed last and not the repeats of the other one', () => {
    const { result } = renderHook(() => useAudience('ABC234'))
    act(() => remote().setPresence({ a: [{ role: 'screen' }], b: [{ role: 'screen' }] }))
    act(() => remote().receive('report', { ...report, screen: 'a', soundUnlocked: true }))
    act(() => remote().receive('report', { ...report, screen: 'b', soundUnlocked: false }))
    for (let round = 0; round < 3; round += 1) {
      act(() => remote().receive('report', { ...report, screen: 'a', soundUnlocked: true, elapsed: round }))
      expect(result.current.report?.soundUnlocked).toBe(false)
      act(() => remote().receive('report', { ...report, screen: 'b', soundUnlocked: false, elapsed: round }))
      expect(result.current.report?.soundUnlocked).toBe(false)
    }
  })

  test('takes over from the other screen when this one changes', () => {
    const { result } = renderHook(() => useAudience('ABC234'))
    act(() => remote().setPresence({ a: [{ role: 'screen' }], b: [{ role: 'screen' }] }))
    act(() => remote().receive('report', { ...report, screen: 'a', soundUnlocked: true }))
    act(() => remote().receive('report', { ...report, screen: 'b', soundUnlocked: false }))
    act(() => remote().receive('report', { ...report, screen: 'b', soundUnlocked: true }))
    expect(result.current.report?.soundUnlocked).toBe(true)
    act(() => remote().receive('report', { ...report, screen: 'a', clipStatus: 'ended' }))
    expect(result.current.report?.clipStatus).toBe('ended')
  })

  test.each([
    ['an unknown status', { ...report, clipStatus: 'x' }],
    ['a text instead of a time', { ...report, elapsed: 'now' }],
    ['something that is not a report', 'hello'],
  ])('ignores a report with %s', (_name, message) => {
    const { result } = renderHook(() => useAudience('ABC234'))
    act(() => remote().receive('report', report))
    act(() => remote().receive('report', message))
    expect(result.current.report).toEqual(report)
  })

  test('leaves the channel when it unmounts', () => {
    const view = renderHook(() => useAudience('ABC234'))
    const channel = remote()
    view.unmount()
    expect(realtime.removeChannel).toHaveBeenCalledWith(channel)
  })
})

describe('useReportSender', () => {
  function mount(value: AudienceReport = report) {
    return renderHook(({ current }) => useReportSender('abc234', current), {
      initialProps: { current: value },
    })
  }

  test('joins the private remote channel with a presence key of its own', () => {
    mount()
    expect(realtime.channel).toHaveBeenCalledWith(
      'remote:ABC234',
      expect.objectContaining({
        config: expect.objectContaining({ private: true, presence: { key: expect.any(String) } }),
      }),
    )
  })

  test('announces itself as a screen once the channel is joined', async () => {
    mount()
    expect(remote().track).not.toHaveBeenCalled()
    await act(async () => remote().status('SUBSCRIBED'))
    expect(remote().track).toHaveBeenCalledWith({ role: 'screen' })
  })

  test('sends nothing before the channel is joined', () => {
    mount()
    expect(remote().send).not.toHaveBeenCalled()
  })

  test('sends its report as soon as the channel is joined', async () => {
    mount()
    await act(async () => remote().status('SUBSCRIBED'))
    expect(remote().sent).toEqual([{ event: 'report', payload: { ...report, screen: expect.any(String) } }])
  })

  test('says which screen sent the report with the key it joined with', async () => {
    mount()
    await act(async () => remote().status('SUBSCRIBED'))
    const config = remote().config as { presence: { key: string } }
    expect(remote().sent[0].payload).toMatchObject({ screen: config.presence.key })
  })

  test('sends a report at once when its status changes', async () => {
    const view = mount()
    await act(async () => remote().status('SUBSCRIBED'))
    view.rerender({ current: { ...report, clipStatus: 'ended' } })
    expect(remote().sent).toHaveLength(2)
    expect(remote().sent[1].payload).toMatchObject({ clipStatus: 'ended' })
  })

  test('sends the time of the clip at most once a second', async () => {
    const view = mount()
    await act(async () => remote().status('SUBSCRIBED'))
    for (let step = 1; step <= 20; step += 1) {
      view.rerender({ current: { ...report, elapsed: 3 + step / 10 } })
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100)
      })
    }
    expect(remote().sent.length).toBeLessThanOrEqual(3)
  })

  test('repeats its report every 5 seconds so a presenter who opens later gets one', async () => {
    mount()
    await act(async () => remote().status('SUBSCRIBED'))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })
    expect(remote().sent.length).toBe(2)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })
    expect(remote().sent.length).toBe(3)
  })

  test('stops sending when the channel drops', async () => {
    mount()
    await act(async () => remote().status('SUBSCRIBED'))
    await act(async () => remote().status('CLOSED'))
    const before = remote().sent.length
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20000)
    })
    expect(remote().sent).toHaveLength(before)
  })

  test('sends nothing more after it unmounts', async () => {
    const view = mount()
    await act(async () => remote().status('SUBSCRIBED'))
    const channel = remote()
    view.unmount()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20000)
    })
    expect(channel.sent).toHaveLength(1)
    expect(realtime.removeChannel).toHaveBeenCalledWith(channel)
  })
})
