import { act, render, renderHook, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { SaveTrackerProvider, useAutosave, useSaveTracker } from './autosave'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

function wrapper({ children }: { children: ReactNode }) {
  return <SaveTrackerProvider>{children}</SaveTrackerProvider>
}

function setup(save: (value: string) => Promise<void>, initial = 'a') {
  return renderHook(
    ({ value }: { value: string }) => ({
      autosave: useAutosave(value, save),
      tracker: useSaveTracker(),
    }),
    { wrapper, initialProps: { value: initial } },
  )
}

function deferred() {
  let resolve!: () => void
  let reject!: (error: Error) => void
  const promise = new Promise<void>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

test('does not save a value that has not changed', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const { result } = setup(save)
  await act(() => vi.advanceTimersByTimeAsync(5000))
  expect(save).not.toHaveBeenCalled()
  expect(result.current.tracker.state).toBe('saved')
})

test('saves once, 800 ms after the last change', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const { rerender } = setup(save)
  rerender({ value: 'ab' })
  await act(() => vi.advanceTimersByTimeAsync(500))
  rerender({ value: 'abc' })
  await act(() => vi.advanceTimersByTimeAsync(799))
  expect(save).not.toHaveBeenCalled()
  await act(() => vi.advanceTimersByTimeAsync(1))
  expect(save).toHaveBeenCalledTimes(1)
  expect(save).toHaveBeenCalledWith('abc')
})

test('reports saving until the save finishes', async () => {
  const pending = deferred()
  const save = vi.fn().mockReturnValue(pending.promise)
  const { result, rerender } = setup(save)
  rerender({ value: 'b' })
  expect(result.current.tracker.state).toBe('saving')
  await act(() => vi.advanceTimersByTimeAsync(800))
  expect(result.current.tracker.state).toBe('saving')
  await act(async () => pending.resolve())
  expect(result.current.tracker.state).toBe('saved')
})

test('saves right away on flush', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const { result, rerender } = setup(save)
  rerender({ value: 'b' })
  await act(() => result.current.autosave.flush())
  expect(save).toHaveBeenCalledWith('b')
  await act(() => vi.advanceTimersByTimeAsync(2000))
  expect(save).toHaveBeenCalledTimes(1)
})

test('saves unsaved changes when unmounted', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const { rerender, unmount } = setup(save)
  rerender({ value: 'typed fast' })
  unmount()
  await vi.advanceTimersByTimeAsync(0)
  expect(save).toHaveBeenCalledWith('typed fast')
})

test('does not save on unmount when nothing changed', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const { unmount } = setup(save)
  unmount()
  await vi.advanceTimersByTimeAsync(2000)
  expect(save).not.toHaveBeenCalled()
})

test('waits for a running save before sending a newer value', async () => {
  const first = deferred()
  const save = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValue(undefined)
  const { result, rerender } = setup(save)
  rerender({ value: 'one' })
  await act(() => vi.advanceTimersByTimeAsync(800))
  rerender({ value: 'two' })
  await act(() => vi.advanceTimersByTimeAsync(800))
  expect(save).toHaveBeenCalledTimes(1)
  await act(async () => first.resolve())
  expect(save.mock.calls).toEqual([['one'], ['two']])
  expect(result.current.tracker.state).toBe('saved')
})

test('keeps the newest value when an older save fails late', async () => {
  const first = deferred()
  const save = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValue(undefined)
  const { result, rerender } = setup(save)
  rerender({ value: 'one' })
  await act(() => vi.advanceTimersByTimeAsync(800))
  rerender({ value: 'two' })
  await act(() => vi.advanceTimersByTimeAsync(800))
  await act(async () => first.reject(new Error('late')))
  expect(result.current.tracker.state).toBe('failed')
  await act(async () => result.current.tracker.retry())
  expect(save).toHaveBeenLastCalledWith('two')
  expect(result.current.tracker.state).toBe('saved')
})

test('flush waits until a running save and the newer value are both saved', async () => {
  const first = deferred()
  const save = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValue(undefined)
  const { result, rerender } = setup(save)
  rerender({ value: 'one' })
  await act(() => vi.advanceTimersByTimeAsync(800))
  rerender({ value: 'two' })
  let done = false
  const flushing = result.current.autosave.flush().then(() => {
    done = true
  })
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(done).toBe(false)
  await act(async () => first.resolve())
  await act(() => flushing)
  expect(save.mock.calls).toEqual([['one'], ['two']])
})

test('reports failed when saving fails and keeps the value for a retry', async () => {
  const save = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(undefined)
  const { result, rerender } = setup(save)
  rerender({ value: 'b' })
  await act(() => vi.advanceTimersByTimeAsync(800))
  expect(result.current.tracker.state).toBe('failed')
  await act(() => vi.advanceTimersByTimeAsync(5000))
  expect(save).toHaveBeenCalledTimes(1)
  await act(async () => result.current.tracker.retry())
  expect(save).toHaveBeenCalledTimes(2)
  expect(save).toHaveBeenLastCalledWith('b')
  expect(result.current.tracker.state).toBe('saved')
})

test('saves again after the next change when the last save failed', async () => {
  const save = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(undefined)
  const { result, rerender } = setup(save)
  rerender({ value: 'b' })
  await act(() => vi.advanceTimersByTimeAsync(800))
  rerender({ value: 'bc' })
  await act(() => vi.advanceTimersByTimeAsync(800))
  expect(save).toHaveBeenLastCalledWith('bc')
  expect(result.current.tracker.state).toBe('saved')
})

test('flushAll saves every field that has unsaved changes', async () => {
  const saveA = vi.fn().mockResolvedValue(undefined)
  const saveB = vi.fn().mockResolvedValue(undefined)
  const { result, rerender } = renderHook(
    ({ a, b }: { a: string; b: string }) => {
      useAutosave(a, saveA)
      useAutosave(b, saveB)
      return useSaveTracker()
    },
    { wrapper, initialProps: { a: 'a', b: 'b' } },
  )
  rerender({ a: 'a2', b: 'b2' })
  await act(() => result.current.flushAll())
  expect(saveA).toHaveBeenCalledWith('a2')
  expect(saveB).toHaveBeenCalledWith('b2')
})

test('reads the current state right after flushAll even from an old render', async () => {
  const save = vi.fn().mockRejectedValue(new Error('boom'))
  const { result, rerender } = setup(save)
  const old = result.current.tracker
  rerender({ value: 'ab' })
  await act(() => old.flushAll())
  expect(old.getState()).toBe('failed')
})

test('still reports a failed save after the field is unmounted', async () => {
  const save = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(undefined)
  function Field({ value }: { value: string }) {
    useAutosave(value, save)
    return null
  }
  function Probe() {
    return <output>{useSaveTracker().state}</output>
  }
  function Host({ show, value }: { show: boolean; value: string }) {
    return (
      <SaveTrackerProvider>
        {show && <Field value={value} />}
        <Probe />
      </SaveTrackerProvider>
    )
  }
  const view = render(<Host show value="a" />)
  view.rerender(<Host show value="b" />)
  view.rerender(<Host show={false} value="b" />)
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(save).toHaveBeenCalledWith('b')
  expect(screen.getByRole('status').textContent).toBe('failed')
})

test('asks for confirmation before closing the tab while something is unsaved', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const { rerender } = setup(save)
  const clean = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(clean)
  expect(clean.defaultPrevented).toBe(false)
  rerender({ value: 'b' })
  const dirty = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(dirty)
  expect(dirty.defaultPrevented).toBe(true)
  await act(() => vi.advanceTimersByTimeAsync(800))
  const saved = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(saved)
  expect(saved.defaultPrevented).toBe(false)
})

test('asks for confirmation before closing the tab after a failed save', async () => {
  const save = vi.fn().mockRejectedValue(new Error('boom'))
  const { rerender } = setup(save)
  rerender({ value: 'b' })
  await act(() => vi.advanceTimersByTimeAsync(800))
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  expect(event.defaultPrevented).toBe(true)
})

test('works without a tracker around it', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const { rerender } = renderHook(({ value }: { value: string }) => useAutosave(value, save), {
    initialProps: { value: 'a' },
  })
  rerender({ value: 'b' })
  await act(() => vi.advanceTimersByTimeAsync(800))
  expect(save).toHaveBeenCalledWith('b')
})
