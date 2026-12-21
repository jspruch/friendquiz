import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Clip } from '@/game/slide-types'
import { ClipStage, type ClipState } from './ClipStage'

type Events = {
  onReady: () => void
  onStateChange: (event: { data: number }) => void
  onError: (event: { data: number }) => void
}

class FakePlayer {
  static instances: FakePlayer[] = []
  events: Events
  options: { videoId: string; playerVars: Record<string, number> }
  time = 0
  duration = 200
  state = -1
  destroy = vi.fn()
  cueVideoById = vi.fn()
  loadVideoById = vi.fn()
  playVideo = vi.fn()
  pauseVideo = vi.fn()
  seekTo = vi.fn()
  setVolume = vi.fn()
  mute = vi.fn()
  unMute = vi.fn()
  frame = document.createElement('iframe')
  getVideoData = () => ({ title: 'Tytuł filmu' })
  getDuration = () => this.duration
  getCurrentTime = () => this.time
  getPlayerState = () => this.state
  getIframe = () => this.frame

  constructor(
    _element: HTMLElement,
    options: { videoId: string; playerVars: Record<string, number>; events: Events },
  ) {
    this.options = options
    this.events = options.events
    FakePlayer.instances.push(this)
  }

  emit(state: number) {
    this.state = state
    this.events.onStateChange({ data: state })
  }
}

type Win = typeof globalThis & { YT?: unknown; onYouTubeIframeAPIReady?: () => void }

const clip: Clip = {
  videoId: 'dQw4w9WgXcQ',
  start: 42,
  end: 65,
  sound: true,
  autoplay: false,
  hideTitle: true,
}

function props(overrides: Partial<Parameters<typeof ClipStage>[0]> = {}) {
  return { clip, playing: false, volume: 100, restarts: 0, onState: vi.fn(), ...overrides }
}

async function mount(overrides: Partial<Parameters<typeof ClipStage>[0]> = {}) {
  const onState = vi.fn()
  const all = props({ onState, ...overrides })
  const view = render(<ClipStage {...all} />)
  await act(async () => {})
  const player = FakePlayer.instances.at(-1)!
  await act(async () => {
    player.events.onReady()
  })
  const rerender = (next: Partial<Parameters<typeof ClipStage>[0]>) =>
    view.rerender(<ClipStage {...all} {...next} />)
  return { player, onState, rerender, view }
}

function lastState(onState: ReturnType<typeof vi.fn>): ClipState {
  return onState.mock.calls.at(-1)![0]
}

beforeEach(() => {
  vi.resetModules()
  FakePlayer.instances = []
  ;(window as Win).YT = { Player: FakePlayer }
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  delete (window as Win).YT
})

test('cues only the fragment of the film when the player is ready', async () => {
  const { player } = await mount()
  expect(player.cueVideoById).toHaveBeenCalledWith({
    videoId: 'dQw4w9WgXcQ',
    startSeconds: 42,
    endSeconds: 65,
  })
})

test('cues from the start without an end when the clip has none', async () => {
  const { player } = await mount({ clip: { ...clip, start: null, end: null } })
  expect(player.cueVideoById).toHaveBeenCalledWith({ videoId: 'dQw4w9WgXcQ', startSeconds: 0 })
})

test('hides the player controls', async () => {
  const { player } = await mount()
  expect(player.options.playerVars).toMatchObject({ controls: 0, rel: 0, fs: 0, disablekb: 1 })
})

test('plays when asked to and pauses when asked to stop', async () => {
  const { player, rerender } = await mount()
  expect(player.playVideo).not.toHaveBeenCalled()
  rerender({ playing: true })
  expect(player.playVideo).toHaveBeenCalledOnce()
  await act(async () => player.emit(1))
  rerender({ playing: false })
  expect(player.pauseVideo).toHaveBeenCalledOnce()
})

test('plays as soon as the player is ready when playing is already on', async () => {
  const { player } = await mount({ playing: true })
  expect(player.playVideo).toHaveBeenCalledOnce()
})

test('reports the end of the fragment', async () => {
  const { player, onState } = await mount({ playing: true })
  await act(async () => player.emit(1))
  expect(lastState(onState).status).toBe('playing')
  await act(async () => player.emit(0))
  expect(lastState(onState).status).toBe('ended')
})

test('reports a pause', async () => {
  const { player, onState } = await mount({ playing: true })
  await act(async () => player.emit(1))
  await act(async () => player.emit(2))
  expect(lastState(onState).status).toBe('paused')
})

test('mutes the player when the clip has no sound', async () => {
  const { player } = await mount({ clip: { ...clip, sound: false } })
  expect(player.mute).toHaveBeenCalled()
  expect(player.unMute).not.toHaveBeenCalled()
})

test('unmutes the player when the clip has sound', async () => {
  const { player } = await mount()
  expect(player.unMute).toHaveBeenCalled()
  expect(player.mute).not.toHaveBeenCalled()
})

test('passes the volume to the player and follows changes', async () => {
  const { player, rerender } = await mount({ volume: 40 })
  expect(player.setVolume).toHaveBeenLastCalledWith(40)
  rerender({ volume: 80 })
  expect(player.setVolume).toHaveBeenLastCalledWith(80)
})

test('cues the fragment again and plays when a restart is requested while playing', async () => {
  const { player, rerender } = await mount({ playing: true })
  await act(async () => player.emit(1))
  player.cueVideoById.mockClear()
  player.playVideo.mockClear()
  rerender({ restarts: 1 })
  expect(player.cueVideoById).toHaveBeenCalledWith({
    videoId: 'dQw4w9WgXcQ',
    startSeconds: 42,
    endSeconds: 65,
  })
  expect(player.playVideo).toHaveBeenCalledOnce()
})

test('cues the fragment again without playing when a restart is requested while stopped', async () => {
  const { player, rerender } = await mount()
  player.cueVideoById.mockClear()
  rerender({ restarts: 1 })
  expect(player.cueVideoById).toHaveBeenCalledOnce()
  expect(player.playVideo).not.toHaveBeenCalled()
})

test('plays the fragment again from its start after it ended', async () => {
  const { player, rerender } = await mount({ playing: true })
  await act(async () => player.emit(1))
  await act(async () => player.emit(0))
  rerender({ playing: false })
  player.cueVideoById.mockClear()
  player.playVideo.mockClear()
  rerender({ playing: true })
  expect(player.cueVideoById).toHaveBeenCalledWith({
    videoId: 'dQw4w9WgXcQ',
    startSeconds: 42,
    endSeconds: 65,
  })
  expect(player.playVideo).toHaveBeenCalledOnce()
})

test('shows the time in the fragment against the length of the fragment', async () => {
  vi.useFakeTimers()
  const { player, onState } = await mount({ playing: true })
  player.time = 49
  await act(async () => player.emit(1))
  await act(async () => {
    await vi.advanceTimersByTimeAsync(500)
  })
  expect(screen.getByText('0:07')).toBeTruthy()
  expect(screen.getByText('0:23')).toBeTruthy()
  expect(lastState(onState)).toMatchObject({ elapsed: 7, length: 23 })
})

test('stops the clip itself just before the end of the fragment and shows the cover', async () => {
  vi.useFakeTimers()
  const { player, onState } = await mount({ playing: true })
  player.time = 60
  await act(async () => player.emit(1))
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300)
  })
  expect(player.pauseVideo).not.toHaveBeenCalled()
  expect(lastState(onState).status).toBe('playing')
  player.time = 64.85
  await act(async () => {
    await vi.advanceTimersByTimeAsync(150)
  })
  expect(player.pauseVideo).toHaveBeenCalledOnce()
  expect(lastState(onState)).toMatchObject({ status: 'ended', elapsed: 23, length: 23 })
  expect(screen.getByRole('img', { name: 'Odtwórz film' })).toBeTruthy()
})

test('keeps the ended status when the player reports the pause it was told to make', async () => {
  vi.useFakeTimers()
  const { player, onState } = await mount({ playing: true })
  player.time = 64.9
  await act(async () => player.emit(1))
  await act(async () => {
    await vi.advanceTimersByTimeAsync(150)
  })
  await act(async () => player.emit(2))
  expect(lastState(onState).status).toBe('ended')
})

test('stops just before the end of the film when the clip has no end', async () => {
  vi.useFakeTimers()
  const { player, onState } = await mount({ clip: { ...clip, start: 20, end: null }, playing: true })
  player.duration = 100
  player.time = 50
  await act(async () => player.emit(1))
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300)
  })
  expect(player.pauseVideo).not.toHaveBeenCalled()
  player.time = 99.85
  await act(async () => {
    await vi.advanceTimersByTimeAsync(150)
  })
  expect(player.pauseVideo).toHaveBeenCalledOnce()
  expect(lastState(onState).status).toBe('ended')
})

test('plays the fragment again after an early stop', async () => {
  vi.useFakeTimers()
  const { player, rerender } = await mount({ playing: true })
  player.time = 64.9
  await act(async () => player.emit(1))
  await act(async () => {
    await vi.advanceTimersByTimeAsync(150)
  })
  rerender({ playing: false })
  player.cueVideoById.mockClear()
  player.playVideo.mockClear()
  rerender({ playing: true })
  expect(player.cueVideoById).toHaveBeenCalledOnce()
  expect(player.playVideo).toHaveBeenCalledOnce()
})

test('keeps the picture inside a 960 by 540 frame with the bar in it', async () => {
  await mount()
  const stage = screen.getByTestId('clip-stage')
  expect(stage.style.height).toBe('488px')
  expect(screen.getByTestId('clip-frame').className).toContain('h-[540px]')
})

test('takes the length from the film when the clip has no end', async () => {
  vi.useFakeTimers()
  const { player, onState } = await mount({ clip: { ...clip, start: 20, end: null }, playing: true })
  player.duration = 100
  player.time = 30
  await act(async () => player.emit(1))
  await act(async () => {
    await vi.advanceTimersByTimeAsync(500)
  })
  expect(screen.getByText('0:10')).toBeTruthy()
  expect(screen.getByText('1:20')).toBeTruthy()
  expect(lastState(onState)).toMatchObject({ elapsed: 10, length: 80 })
})

test('reports no length while the film length is unknown', async () => {
  const onState = vi.fn()
  render(<ClipStage {...props({ onState, clip: { ...clip, start: null, end: null } })} />)
  await act(async () => {})
  const player = FakePlayer.instances.at(-1)!
  player.duration = 0
  await act(async () => player.events.onReady())
  expect(lastState(onState).length).toBeNull()
})

test('shows the cover with the play button before the first play', async () => {
  await mount()
  expect(screen.getByRole('img', { name: 'Odtwórz film' })).toBeTruthy()
})

test('hides the cover while the clip plays or is paused', async () => {
  const { player } = await mount({ playing: true })
  await act(async () => player.emit(1))
  expect(screen.queryByRole('img', { name: 'Odtwórz film' })).toBeNull()
  await act(async () => player.emit(2))
  expect(screen.queryByRole('img', { name: 'Odtwórz film' })).toBeNull()
})

test('shows the cover again after the end', async () => {
  const { player } = await mount({ playing: true })
  await act(async () => player.emit(1))
  await act(async () => player.emit(0))
  expect(screen.getByRole('img', { name: 'Odtwórz film' })).toBeTruthy()
})

test('says the clip cannot be played when the video may not be embedded', async () => {
  const { player, onState } = await mount()
  await act(async () => player.events.onError({ data: 150 }))
  expect(screen.getByText('Nie udało się odtworzyć filmu.')).toBeTruthy()
  expect(lastState(onState).status).toBe('blocked')
  expect(screen.queryByRole('img', { name: 'Odtwórz film' })).toBeNull()
})

test('says the clip cannot be played when the player reports another error', async () => {
  const { player, onState } = await mount()
  await act(async () => player.events.onError({ data: 5 }))
  expect(screen.getByText('Nie udało się odtworzyć filmu.')).toBeTruthy()
  expect(lastState(onState).status).toBe('failed')
})

test('says the clip cannot be played when the player script does not load', async () => {
  delete (window as Win).YT
  vi.useFakeTimers()
  const onState = vi.fn()
  render(<ClipStage {...props({ onState })} />)
  const script = document.querySelector<HTMLScriptElement>('script[src="https://www.youtube.com/iframe_api"]')!
  await act(async () => {
    script.onerror?.(new Event('error'))
  })
  expect(screen.getByText('Nie udało się odtworzyć filmu.')).toBeTruthy()
  expect(lastState(onState).status).toBe('failed')
})

test('makes the player taller than the picture when the title is hidden', async () => {
  await mount()
  const frame = screen.getByTestId('clip-player')
  expect(parseFloat(frame.style.height)).toBeGreaterThan(100)
  expect(parseFloat(frame.style.top)).toBeLessThan(0)
})

test('keeps the player as tall as the picture when the title may show', async () => {
  await mount({ clip: { ...clip, hideTitle: false } })
  const frame = screen.getByTestId('clip-player')
  expect(frame.style.height).toBe('100%')
  expect(frame.style.top).toBe('0%')
})

test('destroys the player on unmount', async () => {
  const { player, view } = await mount()
  view.unmount()
  expect(player.destroy).toHaveBeenCalledOnce()
})

test('starts a new player when the video changes', async () => {
  const { player, rerender } = await mount()
  rerender({ clip: { ...clip, videoId: 'aqz-KE-bpKQ' } })
  await act(async () => {})
  expect(player.destroy).toHaveBeenCalledOnce()
  expect(FakePlayer.instances.at(-1)!.options.videoId).toBe('aqz-KE-bpKQ')
})
