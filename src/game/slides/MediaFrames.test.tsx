import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { FakePlayer } from '@/youtube/fake-player'
import type { Clip } from '../slide-types'
import { ImageFrame, VideoFrame } from './MediaFrames'

const clip: Clip = {
  videoId: 'dQw4w9WgXcQ',
  start: 42,
  end: 65,
  sound: true,
  autoplay: false,
  hideTitle: true,
}

beforeEach(() => {
  FakePlayer.install()
})

afterEach(() => {
  cleanup()
  FakePlayer.uninstall()
})

function frameOf(image: HTMLElement) {
  return image.parentElement as HTMLElement
}

test('shows an image in a 960 by 540 frame with a yellow border', () => {
  render(<ImageFrame url="https://example.test/a.png" size="large" />)
  const frame = frameOf(document.querySelector('img') as HTMLElement)
  expect(frame.style.width).toBe('960px')
  expect(frame.style.height).toBe('540px')
  expect(frame.style.borderColor).toBe('rgb(251, 191, 36)')
})

test('shows an image in a smaller frame with a dark border', () => {
  render(<ImageFrame url="https://example.test/a.png" size="small" />)
  const frame = frameOf(document.querySelector('img') as HTMLElement)
  expect(frame.style.width).toBe('576px')
  expect(frame.style.height).toBe('324px')
  expect(frame.style.borderColor).toBe('rgb(30, 27, 75)')
})

test('says so in either frame when the image fails', () => {
  render(<ImageFrame url="https://example.test/a.png" size="small" />)
  fireEvent.error(document.querySelector('img') as HTMLElement)
  expect(screen.getByText('Nie udało się pokazać obrazu.')).toBeTruthy()
})

async function mountVideo(size: 'large' | 'small') {
  render(<VideoFrame clip={clip} size={size} />)
  await act(async () => {})
  await act(async () => {})
  const player = FakePlayer.instances.at(-1)!
  await act(async () => player.events.onReady())
  await act(async () => player.settle())
  return player
}

test('plays a clip in the full-size frame when its cover is clicked', async () => {
  const player = await mountVideo('large')
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Odtwórz film' }))
  })
  await act(async () => player.settle())
  expect(player.getPlayerState()).toBe(1)
})

test('plays a clip in the scaled frame when its cover is clicked', async () => {
  const player = await mountVideo('small')
  const scaled = screen.getByTestId('clip-frame').parentElement as HTMLElement
  expect(scaled.style.transform).toBe('scale(0.6)')
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Odtwórz film' }))
  })
  await act(async () => player.settle())
  expect(player.getPlayerState()).toBe(1)
})

const stopped = { playing: false, restarts: 0, volume: 80 }

async function mountControlled(command: typeof stopped) {
  const onState = vi.fn()
  const view = render(<VideoFrame clip={clip} size="large" control={{ command, onState }} />)
  await act(async () => {})
  await act(async () => {})
  const player = FakePlayer.instances.at(-1)!
  await act(async () => player.events.onReady())
  await act(async () => player.settle())
  const rerender = (next: typeof stopped) =>
    view.rerender(<VideoFrame clip={clip} size="large" control={{ command: next, onState }} />)
  return { player, onState, rerender }
}

test('follows the play command of a controlled clip', async () => {
  const { player, rerender } = await mountControlled(stopped)
  expect(player.getPlayerState()).toBe(5)
  rerender({ ...stopped, playing: true })
  await act(async () => player.settle())
  expect(player.getPlayerState()).toBe(1)
  rerender(stopped)
  await act(async () => player.settle())
  expect(player.getPlayerState()).toBe(2)
})

test('passes the volume of the command to a controlled clip', async () => {
  const { player, rerender } = await mountControlled(stopped)
  expect(player.setVolume).toHaveBeenLastCalledWith(80)
  rerender({ ...stopped, volume: 30 })
  expect(player.setVolume).toHaveBeenLastCalledWith(30)
})

test('starts a controlled clip again when the command asks for a restart', async () => {
  const { player, rerender } = await mountControlled({ ...stopped, playing: true })
  await act(async () => player.settle())
  player.loadVideoById.mockClear()
  rerender({ playing: true, restarts: 1, volume: 80 })
  expect(player.loadVideoById).toHaveBeenCalledOnce()
})

test('reports the state of a controlled clip', async () => {
  const { onState } = await mountControlled(stopped)
  expect(onState).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'ready' }))
})

test('does not start a controlled clip when its cover is clicked', async () => {
  const { player } = await mountControlled(stopped)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Odtwórz film' }))
  })
  await act(async () => player.settle())
  expect(player.getPlayerState()).toBe(5)
})

test('names a sound only clip in the still box', () => {
  render(<VideoFrame clip={{ ...clip, audioOnly: true }} size="large" still />)
  expect(screen.getByText('dźwięk z YouTube')).toBeTruthy()
})

test('shows a still box instead of a player when the video is only previewed', () => {
  render(<VideoFrame clip={clip} size="large" still />)
  expect(screen.getByText('wideo z YouTube')).toBeTruthy()
  expect(FakePlayer.instances).toHaveLength(0)
  expect(screen.queryByRole('button', { name: 'Odtwórz film' })).toBeNull()
})
