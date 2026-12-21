import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const API_URL = 'https://www.youtube.com/iframe_api'

type Events = {
  onReady?: () => void
  onStateChange?: (event: { data: number }) => void
  onError?: (event: { data: number }) => void
}

class FakePlayer {
  static instances: FakePlayer[] = []
  events: Events
  options: { videoId: string }
  title = 'Tytuł filmu'
  duration = 161
  destroy = vi.fn()
  cueVideoById = vi.fn()
  mute = vi.fn()
  unMute = vi.fn()
  getVideoData = () => ({ title: this.title })
  getDuration = () => this.duration

  constructor(_element: HTMLElement, options: { videoId: string; events: Events }) {
    this.options = options
    this.events = options.events
    FakePlayer.instances.push(this)
  }
}

type Window = typeof globalThis & { YT?: unknown; onYouTubeIframeAPIReady?: () => void }

function scripts() {
  return document.querySelectorAll(`script[src="${API_URL}"]`)
}

async function apiReady() {
  ;(window as Window).YT = { Player: FakePlayer }
  await act(async () => {
    ;(window as Window).onYouTubeIframeAPIReady?.()
  })
}

async function loadPreview() {
  const { YouTubePreview } = await import('./YouTubePreview')
  return YouTubePreview
}

function props(overrides = {}) {
  return { videoId: 'dQw4w9WgXcQ', start: null, end: null, muted: false, onMeta: vi.fn(), ...overrides }
}

beforeEach(() => {
  vi.resetModules()
  FakePlayer.instances = []
  delete (window as Window).YT
  delete (window as Window).onYouTubeIframeAPIReady
  scripts().forEach((script) => script.remove())
})

afterEach(() => {
  cleanup()
})

test('shows a placeholder and loads nothing without a video', async () => {
  const YouTubePreview = await loadPreview()
  render(<YouTubePreview {...props({ videoId: null })} />)
  expect(scripts().length).toBe(0)
  expect(screen.getByText('YouTube')).toBeTruthy()
})

test('loads the player script once for several previews', async () => {
  const YouTubePreview = await loadPreview()
  render(
    <>
      <YouTubePreview {...props()} />
      <YouTubePreview {...props({ videoId: 'aaaaaaaaaaa' })} />
    </>,
  )
  expect(scripts().length).toBe(1)
  await apiReady()
  expect(FakePlayer.instances.map((player) => player.options.videoId)).toEqual([
    'dQw4w9WgXcQ',
    'aaaaaaaaaaa',
  ])
})

test('does not load the script again when the API is already there', async () => {
  ;(window as Window).YT = { Player: FakePlayer }
  const YouTubePreview = await loadPreview()
  render(<YouTubePreview {...props()} />)
  await act(async () => {})
  expect(scripts().length).toBe(0)
  expect(FakePlayer.instances.length).toBe(1)
})

test('cues only the chosen fragment once the player is ready', async () => {
  const YouTubePreview = await loadPreview()
  render(<YouTubePreview {...props({ start: 42, end: 65 })} />)
  await apiReady()
  act(() => FakePlayer.instances[0].events.onReady?.())
  expect(FakePlayer.instances[0].cueVideoById).toHaveBeenLastCalledWith({
    videoId: 'dQw4w9WgXcQ',
    startSeconds: 42,
    endSeconds: 65,
  })
})

test('cues the whole clip when no times are set', async () => {
  const YouTubePreview = await loadPreview()
  render(<YouTubePreview {...props()} />)
  await apiReady()
  act(() => FakePlayer.instances[0].events.onReady?.())
  expect(FakePlayer.instances[0].cueVideoById).toHaveBeenLastCalledWith({
    videoId: 'dQw4w9WgXcQ',
    startSeconds: 0,
  })
})

test('cues the new fragment when the times change', async () => {
  const YouTubePreview = await loadPreview()
  const view = render(<YouTubePreview {...props({ start: 10, end: 20 })} />)
  await apiReady()
  act(() => FakePlayer.instances[0].events.onReady?.())
  view.rerender(<YouTubePreview {...props({ start: 30, end: 50 })} />)
  expect(FakePlayer.instances.length).toBe(1)
  expect(FakePlayer.instances[0].cueVideoById).toHaveBeenLastCalledWith({
    videoId: 'dQw4w9WgXcQ',
    startSeconds: 30,
    endSeconds: 50,
  })
})

test('mutes the player when the sound is off', async () => {
  const YouTubePreview = await loadPreview()
  const view = render(<YouTubePreview {...props({ muted: true })} />)
  await apiReady()
  act(() => FakePlayer.instances[0].events.onReady?.())
  expect(FakePlayer.instances[0].mute).toHaveBeenCalled()
  view.rerender(<YouTubePreview {...props({ muted: false })} />)
  expect(FakePlayer.instances[0].unMute).toHaveBeenCalled()
})

test('reports the title and length after loading', async () => {
  const YouTubePreview = await loadPreview()
  const onMeta = vi.fn()
  render(<YouTubePreview {...props({ onMeta })} />)
  await apiReady()
  act(() => FakePlayer.instances[0].events.onReady?.())
  expect(onMeta).toHaveBeenLastCalledWith({ title: 'Tytuł filmu', duration: 161 })
})

test('reports the length when it only becomes known after cueing', async () => {
  const YouTubePreview = await loadPreview()
  const onMeta = vi.fn()
  render(<YouTubePreview {...props({ onMeta })} />)
  await apiReady()
  const player = FakePlayer.instances[0]
  player.duration = 0
  player.title = ''
  act(() => player.events.onReady?.())
  expect(onMeta).not.toHaveBeenCalled()
  player.duration = 90
  player.title = 'Po chwili'
  act(() => player.events.onStateChange?.({ data: 5 }))
  expect(onMeta).toHaveBeenLastCalledWith({ title: 'Po chwili', duration: 90 })
})

test.each([101, 150])('says the film cannot be played outside YouTube for error %s', async (code) => {
  const YouTubePreview = await loadPreview()
  render(<YouTubePreview {...props()} />)
  await apiReady()
  act(() => FakePlayer.instances[0].events.onReady?.())
  act(() => FakePlayer.instances[0].events.onError?.({ data: code }))
  expect(screen.getByText('Nie można odtworzyć tego filmu poza YouTube.')).toBeTruthy()
})

test('says the film could not be loaded for other player errors', async () => {
  const YouTubePreview = await loadPreview()
  render(<YouTubePreview {...props()} />)
  await apiReady()
  act(() => FakePlayer.instances[0].events.onReady?.())
  act(() => FakePlayer.instances[0].events.onError?.({ data: 100 }))
  expect(screen.getByText('Nie udało się wczytać filmu. Spróbuj ponownie.')).toBeTruthy()
})

test('destroys the player on unmount', async () => {
  const YouTubePreview = await loadPreview()
  const view = render(<YouTubePreview {...props()} />)
  await apiReady()
  act(() => FakePlayer.instances[0].events.onReady?.())
  view.unmount()
  expect(FakePlayer.instances[0].destroy).toHaveBeenCalledTimes(1)
})

test('does not create a player when the API arrives after unmount', async () => {
  const YouTubePreview = await loadPreview()
  const onMeta = vi.fn()
  const view = render(<YouTubePreview {...props({ onMeta })} />)
  view.unmount()
  await apiReady()
  expect(FakePlayer.instances.length).toBe(0)
  expect(onMeta).not.toHaveBeenCalled()
})

test('ignores player events after unmount', async () => {
  const YouTubePreview = await loadPreview()
  const onMeta = vi.fn()
  const view = render(<YouTubePreview {...props({ onMeta })} />)
  await apiReady()
  const player = FakePlayer.instances[0]
  view.unmount()
  act(() => player.events.onReady?.())
  act(() => player.events.onStateChange?.({ data: 5 }))
  expect(onMeta).not.toHaveBeenCalled()
  expect(player.cueVideoById).not.toHaveBeenCalled()
})

test('creates a new player when the video changes', async () => {
  const YouTubePreview = await loadPreview()
  const view = render(<YouTubePreview {...props()} />)
  await apiReady()
  view.rerender(<YouTubePreview {...props({ videoId: 'aaaaaaaaaaa' })} />)
  await act(async () => {})
  expect(FakePlayer.instances[0].destroy).toHaveBeenCalledTimes(1)
  expect(FakePlayer.instances[1].options.videoId).toBe('aaaaaaaaaaa')
})

test('shows the load error when the script cannot be loaded, and retry loads it again', async () => {
  const YouTubePreview = await loadPreview()
  render(<YouTubePreview {...props()} />)
  const first = scripts()[0]
  act(() => {
    first.dispatchEvent(new Event('error'))
  })
  await act(async () => {})
  expect(screen.getByText('Nie udało się wczytać filmu. Spróbuj ponownie.')).toBeTruthy()
  expect(scripts().length).toBe(0)

  fireEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }))
  expect(scripts().length).toBe(1)
  await apiReady()
  expect(FakePlayer.instances.length).toBe(1)
  expect(screen.queryByText('Nie udało się wczytać filmu. Spróbuj ponownie.')).toBeNull()
})
