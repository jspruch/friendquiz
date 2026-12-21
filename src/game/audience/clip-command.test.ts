import { renderHook } from '@testing-library/react'
import { expect, test } from 'vitest'
import type { ClipCommand, ScreenState } from '../session-types'
import { useClipCommand } from './clip-command'

const playing: ClipCommand = { playing: true, restarts: 2, volume: 70 }

function screen(clip: ClipCommand, name = 'Film', revision = 1): ScreenState {
  return {
    payload: { kind: 'category', quizName: 'Quiz', position: 1, name },
    blackout: false,
    clip,
    revision,
    status: 'live',
  }
}

function setup(first: ScreenState | null) {
  return renderHook(({ state }) => useClipCommand(state), { initialProps: { state: first } })
}

test('has a stopped command before any state arrives', () => {
  const { result } = setup(null)
  expect(result.current).toEqual({ playing: false, restarts: 0, volume: 80 })
})

test('holds a clip that is already playing when the page loads, keeping restarts and volume', () => {
  const { result } = setup(screen(playing))
  expect(result.current).toEqual({ playing: false, restarts: 2, volume: 70 })
})

test('keeps holding it while the same slide and command come again with a newer revision', () => {
  const { result, rerender } = setup(screen(playing))
  rerender({ state: screen(playing, 'Film', 2) })
  expect(result.current.playing).toBe(false)
})

test('lets the clip play when the presenter changes the command', () => {
  const { result, rerender } = setup(screen(playing))
  rerender({ state: screen({ ...playing, restarts: 3 }, 'Film', 2) })
  expect(result.current).toEqual({ playing: true, restarts: 3, volume: 70 })
})

test('lets the clip play when the presenter pauses and plays again', () => {
  const { result, rerender } = setup(screen(playing))
  rerender({ state: screen({ ...playing, playing: false }, 'Film', 2) })
  expect(result.current.playing).toBe(false)
  rerender({ state: screen(playing, 'Film', 3) })
  expect(result.current.playing).toBe(true)
})

test('plays the command of a new slide even when it equals the command held at load', () => {
  const { result, rerender } = setup(screen(playing))
  rerender({ state: screen(playing, 'Inny slajd', 2) })
  expect(result.current.playing).toBe(true)
})

test('does not hold a command that is stopped at load and follows the next play command', () => {
  const stopped = { ...playing, playing: false }
  const { result, rerender } = setup(screen(stopped))
  expect(result.current.playing).toBe(false)
  rerender({ state: screen(playing, 'Film', 2) })
  expect(result.current.playing).toBe(true)
})

test('keeps following the commands once the hold is over', () => {
  const { result, rerender } = setup(screen(playing))
  rerender({ state: screen({ ...playing, restarts: 3 }, 'Film', 2) })
  rerender({ state: screen(playing, 'Film', 3) })
  expect(result.current).toEqual(playing)
})
