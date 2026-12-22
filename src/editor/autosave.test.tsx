import { act, render, renderHook, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import {
  SaveTrackerProvider,
  TYPING_SAVE_DELAY_MS,
  useAutosavedValue,
  useSaveTracker,
} from './autosave'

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
    ({ cached }: { cached: string }) => ({
      field: useAutosavedValue('question:1:text', cached, save),
      tracker: useSaveTracker(),
    }),
    { wrapper, initialProps: { cached: initial } },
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

test('saves once, 2 seconds after the last change', async () => {
  expect(TYPING_SAVE_DELAY_MS).toBe(2000)
  const save = vi.fn().mockResolvedValue(undefined)
  const { result } = setup(save)
  act(() => result.current.field.setValue('ab'))
  await act(() => vi.advanceTimersByTimeAsync(1500))
  act(() => result.current.field.setValue('abc'))
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS - 1))
  expect(save).not.toHaveBeenCalled()
  await act(() => vi.advanceTimersByTimeAsync(1))
  expect(save).toHaveBeenCalledTimes(1)
  expect(save).toHaveBeenCalledWith('abc')
})

test('reports sending only while the save request runs, not while it waits', async () => {
  const pending = deferred()
  const save = vi.fn().mockReturnValue(pending.promise)
  const { result } = setup(save)
  act(() => result.current.field.setValue('b'))
  expect(result.current.tracker.sending).toBe(false)
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(result.current.tracker.sending).toBe(true)
  await act(async () => pending.resolve())
  expect(result.current.tracker.sending).toBe(false)
  expect(result.current.tracker.state).toBe('saved')
})

test('stops reporting sending when the save fails', async () => {
  const save = vi.fn().mockRejectedValue(new Error('offline'))
  const { result } = setup(save)
  act(() => result.current.field.setValue('b'))
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(result.current.tracker.sending).toBe(false)
  expect(result.current.tracker.state).toBe('failed')
})

test('reports saving until the save finishes', async () => {
  const pending = deferred()
  const save = vi.fn().mockReturnValue(pending.promise)
  const { result } = setup(save)
  act(() => result.current.field.setValue('b'))
  expect(result.current.tracker.state).toBe('saving')
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(result.current.tracker.state).toBe('saving')
  await act(async () => pending.resolve())
  expect(result.current.tracker.state).toBe('saved')
})

test('revert drops a waiting value without saving it and shows the saved one', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const { result } = setup(save)
  act(() => result.current.field.setValue('b'))
  expect(result.current.tracker.state).toBe('saving')
  let shown = ''
  act(() => {
    shown = result.current.field.revert()
  })
  expect(shown).toBe('a')
  expect(result.current.field.value).toBe('a')
  expect(result.current.tracker.state).toBe('saved')
  await act(() => vi.advanceTimersByTimeAsync(5000))
  expect(save).not.toHaveBeenCalled()
})

test('revert keeps the value that is already being saved', async () => {
  const pending = deferred()
  const save = vi.fn().mockReturnValue(pending.promise)
  const { result } = setup(save)
  act(() => result.current.field.setValue('b'))
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  let shown = ''
  act(() => {
    shown = result.current.field.revert()
  })
  expect(shown).toBe('b')
  await act(async () => pending.resolve())
  await act(() => vi.advanceTimersByTimeAsync(5000))
  expect(save).toHaveBeenCalledTimes(1)
  expect(save).toHaveBeenCalledWith('b')
})

test('revert does nothing when nothing is waiting', () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const { result } = setup(save)
  let shown = ''
  act(() => {
    shown = result.current.field.revert()
  })
  expect(shown).toBe('a')
  expect(save).not.toHaveBeenCalled()
})

test('saves right away on flush', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const { result } = setup(save)
  act(() => result.current.field.setValue('b'))
  await act(() => result.current.field.flush())
  expect(save).toHaveBeenCalledWith('b')
  await act(() => vi.advanceTimersByTimeAsync(2000))
  expect(save).toHaveBeenCalledTimes(1)
})

test('saves unsaved changes when unmounted', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const { result, unmount } = setup(save)
  act(() => result.current.field.setValue('typed fast'))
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
  const { result } = setup(save)
  act(() => result.current.field.setValue('one'))
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  act(() => result.current.field.setValue('two'))
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(save).toHaveBeenCalledTimes(1)
  await act(async () => first.resolve())
  expect(save.mock.calls).toEqual([['one'], ['two']])
  expect(result.current.tracker.state).toBe('saved')
})

test('keeps the newest value when an older save fails late', async () => {
  const first = deferred()
  const save = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValue(undefined)
  const { result } = setup(save)
  act(() => result.current.field.setValue('one'))
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  act(() => result.current.field.setValue('two'))
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  await act(async () => first.reject(new Error('late')))
  expect(result.current.tracker.state).toBe('failed')
  await act(async () => result.current.tracker.retry())
  expect(save).toHaveBeenLastCalledWith('two')
  expect(result.current.tracker.state).toBe('saved')
})

test('flush waits until a running save and the newer value are both saved', async () => {
  const first = deferred()
  const save = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValue(undefined)
  const { result } = setup(save)
  act(() => result.current.field.setValue('one'))
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  act(() => result.current.field.setValue('two'))
  let done = false
  const flushing = result.current.field.flush().then(() => {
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
  const { result } = setup(save)
  act(() => result.current.field.setValue('b'))
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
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
  const { result } = setup(save)
  act(() => result.current.field.setValue('b'))
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  act(() => result.current.field.setValue('bc'))
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(save).toHaveBeenLastCalledWith('bc')
  expect(result.current.tracker.state).toBe('saved')
})

test('reports saved when a failed value is changed back to the saved one', async () => {
  const save = vi.fn().mockRejectedValue(new Error('boom'))
  const { result } = setup(save)
  act(() => result.current.field.setValue('b'))
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(result.current.tracker.state).toBe('failed')
  act(() => result.current.field.setValue('a'))
  expect(result.current.tracker.state).toBe('saved')
})

test('flushAll saves every field that has unsaved changes', async () => {
  const saveA = vi.fn().mockResolvedValue(undefined)
  const saveB = vi.fn().mockResolvedValue(undefined)
  const { result } = renderHook(
    () => ({
      a: useAutosavedValue<string>('a', 'a', saveA),
      b: useAutosavedValue<string>('b', 'b', saveB),
      tracker: useSaveTracker(),
    }),
    { wrapper },
  )
  act(() => {
    result.current.a.setValue('a2')
    result.current.b.setValue('b2')
  })
  await act(() => result.current.tracker.flushAll())
  expect(saveA).toHaveBeenCalledWith('a2')
  expect(saveB).toHaveBeenCalledWith('b2')
})

test('reads the current state right after flushAll even from an old render', async () => {
  const save = vi.fn().mockRejectedValue(new Error('boom'))
  const { result } = setup(save)
  const old = result.current.tracker
  act(() => result.current.field.setValue('ab'))
  await act(() => old.flushAll())
  expect(old.getState()).toBe('failed')
})

function Field({
  id,
  cached,
  save,
  onValue,
}: {
  id: string
  cached: string
  save: (value: string) => Promise<void>
  onValue?: (value: string) => void
}) {
  const field = useAutosavedValue(`question:${id}:text`, cached, save)
  onValue?.(field.value)
  return (
    <>
      <output aria-label={`value ${id}`}>{field.value}</output>
      <button onClick={() => field.setValue(`${field.value}!`)}>{`type ${id}`}</button>
    </>
  )
}

function Probe() {
  const tracker = useSaveTracker()
  return (
    <>
      <output aria-label="state">{tracker.state}</output>
      <button onClick={() => void tracker.discard('question:1:')}>discard</button>
    </>
  )
}

function Host({
  show,
  cached = 'a',
  save,
}: {
  show: boolean
  cached?: string
  save: (value: string) => Promise<void>
}) {
  return (
    <SaveTrackerProvider>
      {show && <Field id="1" cached={cached} save={save} />}
      <Field id="2" cached="x" save={save} />
      <Probe />
    </SaveTrackerProvider>
  )
}

function click(name: string) {
  act(() => screen.getByRole('button', { name }).click())
}

test('still reports a failed save after the field is unmounted', async () => {
  const save = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(undefined)
  const view = render(<Host show save={save} />)
  click('type 1')
  view.rerender(<Host show={false} save={save} />)
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(save).toHaveBeenCalledWith('a!')
  expect(screen.getByLabelText('state').textContent).toBe('failed')
})

test('shows the pending value when the field is mounted again', async () => {
  const save = vi.fn().mockRejectedValue(new Error('boom'))
  const view = render(<Host show save={save} />)
  click('type 1')
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  view.rerender(<Host show={false} save={save} />)
  view.rerender(<Host show save={save} />)
  expect(screen.getByLabelText('value 1').textContent).toBe('a!')
})

test('sends no older value after a field is mounted again and edited', async () => {
  const save = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(undefined)
  const view = render(<Host show save={save} />)
  click('type 1')
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  view.rerender(<Host show={false} save={save} />)
  view.rerender(<Host show save={save} />)
  click('type 1')
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(save.mock.calls).toEqual([['a!'], ['a!!']])
  expect(screen.getByLabelText('state').textContent).toBe('saved')
  await act(() => vi.advanceTimersByTimeAsync(5000))
  expect(save).toHaveBeenCalledTimes(2)
})

test('shows the saved value again after the entry is gone and the data changed', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const view = render(<Host show save={save} />)
  click('type 1')
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  view.rerender(<Host show cached="a!" save={save} />)
  view.rerender(<Host show cached="from outside" save={save} />)
  expect(screen.getByLabelText('value 1').textContent).toBe('from outside')
})

test('keeps the typed value while an entry waits and the data changes', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const view = render(<Host show save={save} />)
  click('type 1')
  view.rerender(<Host show cached="from outside" save={save} />)
  expect(screen.getByLabelText('value 1').textContent).toBe('a!')
})

test('discard drops waiting values without saving them', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  render(<Host show save={save} />)
  click('type 1')
  click('discard')
  expect(screen.getByLabelText('state').textContent).toBe('saved')
  expect(screen.getByLabelText('value 1').textContent).toBe('a')
  await act(() => vi.advanceTimersByTimeAsync(5000))
  expect(save).not.toHaveBeenCalled()
})

test('discard drops a failed value and leaves other questions alone', async () => {
  const save = vi.fn().mockRejectedValue(new Error('boom'))
  render(<Host show save={save} />)
  click('type 1')
  click('type 2')
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(screen.getByLabelText('state').textContent).toBe('failed')
  click('discard')
  expect(screen.getByLabelText('state').textContent).toBe('failed')
  expect(screen.getByLabelText('value 1').textContent).toBe('a')
  expect(screen.getByLabelText('value 2').textContent).toBe('x!')
})

test('discard waits for a running save and sends nothing newer', async () => {
  const running = deferred()
  const save = vi.fn().mockReturnValueOnce(running.promise).mockResolvedValue(undefined)
  const { result } = setup(save)
  act(() => result.current.field.setValue('one'))
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  act(() => result.current.field.setValue('two'))
  let done = false
  const discarding = result.current.tracker.discard('question:1:').then(() => {
    done = true
  })
  await act(() => vi.advanceTimersByTimeAsync(5000))
  expect(done).toBe(false)
  expect(save).toHaveBeenCalledTimes(1)
  await act(async () => running.resolve())
  await act(() => discarding)
  expect(done).toBe(true)
  expect(save).toHaveBeenCalledTimes(1)
  expect(result.current.tracker.state).toBe('saved')
  expect(result.current.field.value).toBe('a')
})

test('asks for confirmation before closing the tab while something is unsaved', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const { result } = setup(save)
  const clean = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(clean)
  expect(clean.defaultPrevented).toBe(false)
  act(() => result.current.field.setValue('b'))
  const dirty = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(dirty)
  expect(dirty.defaultPrevented).toBe(true)
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  const saved = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(saved)
  expect(saved.defaultPrevented).toBe(false)
})

test('asks for confirmation before closing the tab after a failed save', async () => {
  const save = vi.fn().mockRejectedValue(new Error('boom'))
  const { result } = setup(save)
  act(() => result.current.field.setValue('b'))
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  expect(event.defaultPrevented).toBe(true)
})

test('works without a tracker around it', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const { result } = renderHook(() => useAutosavedValue<string>('field', 'a', save))
  act(() => result.current.setValue('b'))
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(save).toHaveBeenCalledWith('b')
})

type Range = { start: number; end: number }

function setupRange(save: (value: Range) => Promise<void>, initial: Range) {
  const renders = { count: 0 }
  const view = renderHook(
    ({ cached }: { cached: Range }) => {
      renders.count += 1
      return {
        field: useAutosavedValue('question:1:youtube', cached, save),
        tracker: useSaveTracker(),
      }
    },
    { wrapper, initialProps: { cached: initial } },
  )
  return { ...view, renders }
}

test('does not save when the page passes an equal object again', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const { rerender, result, renders } = setupRange(save, { start: 5, end: 20 })
  rerender({ cached: { start: 5, end: 20 } })
  rerender({ cached: { start: 5, end: 20 } })
  await act(() => vi.advanceTimersByTimeAsync(5000))
  expect(save).not.toHaveBeenCalled()
  expect(renders.count).toBeLessThan(6)
  expect(result.current.tracker.state).toBe('saved')
})

test('saves an object once and does not loop when the page returns an equal object', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const { rerender, result, renders } = setupRange(save, { start: 5, end: 20 })
  act(() => result.current.field.setValue({ start: 8, end: 30 }))
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(save).toHaveBeenCalledTimes(1)
  expect(save).toHaveBeenCalledWith({ start: 8, end: 30 })
  const before = renders.count
  rerender({ cached: { start: 8, end: 30 } })
  rerender({ cached: { start: 8, end: 30 } })
  await act(() => vi.advanceTimersByTimeAsync(5000))
  expect(save).toHaveBeenCalledTimes(1)
  expect(renders.count - before).toBeLessThan(6)
  expect(result.current.field.value).toEqual({ start: 8, end: 30 })
  expect(result.current.tracker.state).toBe('saved')
})

test('does not save an object equal to the saved one', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const { result } = setupRange(save, { start: 5, end: 20 })
  act(() => result.current.field.setValue({ start: 5, end: 20 }))
  await act(() => vi.advanceTimersByTimeAsync(5000))
  expect(save).not.toHaveBeenCalled()
  expect(result.current.tracker.state).toBe('saved')
})

test('saves an object again when one of its parts changes', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const { result } = setupRange(save, { start: 5, end: 20 })
  act(() => result.current.field.setValue({ start: 5, end: 21 }))
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  act(() => result.current.field.setValue({ start: 6, end: 21 }))
  await act(() => vi.advanceTimersByTimeAsync(TYPING_SAVE_DELAY_MS))
  expect(save.mock.calls).toEqual([[{ start: 5, end: 21 }], [{ start: 6, end: 21 }]])
})
