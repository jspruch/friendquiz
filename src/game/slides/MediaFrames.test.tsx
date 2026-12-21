import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test } from 'vitest'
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
