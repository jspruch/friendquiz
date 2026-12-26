import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Clip } from '@/game/slide-types'
import { FakePlayer } from '@/youtube/fake-player'
import { ClipStage, type ClipState } from './ClipStage'

const fragment = { videoId: 'dQw4w9WgXcQ', startSeconds: 42, endSeconds: 65 }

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

async function settle(player: FakePlayer) {
  await act(async () => player.settle())
}

function lastState(onState: ReturnType<typeof vi.fn>): ClipState {
  return onState.mock.calls.at(-1)![0]
}

beforeEach(() => {
  vi.resetModules()
  FakePlayer.install()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  FakePlayer.uninstall()
})

test('cues only the fragment of the film when the player is ready', async () => {
  const { player } = await mount()
  expect(player.cueVideoById).toHaveBeenCalledWith(fragment)
  expect(player.loadVideoById).not.toHaveBeenCalled()
})

test('cues from the start without an end when the clip has none', async () => {
  const { player } = await mount({ clip: { ...clip, start: null, end: null } })
  expect(player.cueVideoById).toHaveBeenCalledWith({ videoId: 'dQw4w9WgXcQ', startSeconds: 0 })
})

test('hides the player controls', async () => {
  const { player } = await mount()
  expect(player.options.playerVars).toMatchObject({ controls: 0, rel: 0, fs: 0, disablekb: 1 })
})

test('starts the fragment when asked to play and pauses when asked to stop', async () => {
  const { player, onState, rerender } = await mount()
  await settle(player)
  expect(lastState(onState).status).toBe('ready')
  rerender({ playing: true })
  expect(player.loadVideoById).toHaveBeenCalledWith(fragment)
  await settle(player)
  expect(lastState(onState).status).toBe('playing')
  rerender({ playing: false })
  expect(player.pauseVideo).toHaveBeenCalledOnce()
  await settle(player)
  expect(lastState(onState).status).toBe('paused')
})

test('starts the fragment as soon as the player is ready when playing is already on', async () => {
  const { player, onState } = await mount({ playing: true })
  expect(player.loadVideoById).toHaveBeenCalledWith(fragment)
  expect(player.cueVideoById).not.toHaveBeenCalled()
  await settle(player)
  expect(lastState(onState).status).toBe('playing')
  expect(screen.queryByRole('button', { name: 'Odtwórz film' })).toBeNull()
})

test('resumes a paused clip without loading it again', async () => {
  const { player, onState, rerender } = await mount({ playing: true })
  await settle(player)
  rerender({ playing: false })
  await settle(player)
  player.loadVideoById.mockClear()
  rerender({ playing: true })
  expect(player.loadVideoById).not.toHaveBeenCalled()
  expect(player.playVideo).toHaveBeenCalledOnce()
  await settle(player)
  expect(lastState(onState).status).toBe('playing')
})

test('reports the end of the fragment', async () => {
  const { player, onState } = await mount({ playing: true })
  await settle(player)
  expect(lastState(onState).status).toBe('playing')
  await act(async () => player.emit(0))
  expect(lastState(onState).status).toBe('ended')
})

test('reports a pause', async () => {
  const { player, onState } = await mount({ playing: true })
  await settle(player)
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

test('starts the fragment again and keeps playing when a restart is requested while playing', async () => {
  const { player, onState, rerender } = await mount({ playing: true })
  await settle(player)
  player.loadVideoById.mockClear()
  rerender({ restarts: 1 })
  expect(player.loadVideoById).toHaveBeenCalledWith(fragment)
  await settle(player)
  expect(lastState(onState).status).toBe('playing')
  expect(player.getCurrentTime()).toBe(42)
})

test('cues the fragment again without playing when a restart is requested while stopped', async () => {
  const { player, rerender } = await mount()
  player.cueVideoById.mockClear()
  rerender({ restarts: 1 })
  expect(player.cueVideoById).toHaveBeenCalledOnce()
  expect(player.loadVideoById).not.toHaveBeenCalled()
  expect(player.playVideo).not.toHaveBeenCalled()
})

test('plays the fragment again from its start after it ended', async () => {
  const { player, onState, rerender } = await mount({ playing: true })
  await settle(player)
  await act(async () => player.emit(0))
  rerender({ playing: false })
  player.loadVideoById.mockClear()
  rerender({ playing: true })
  expect(player.loadVideoById).toHaveBeenCalledWith(fragment)
  await settle(player)
  expect(lastState(onState).status).toBe('playing')
  expect(player.pauseVideo).not.toHaveBeenCalled()
})

test('does not report the old end again while the fragment starts over', async () => {
  const { player, onState, rerender } = await mount({ playing: true })
  await settle(player)
  await act(async () => player.emit(0))
  rerender({ playing: false })
  rerender({ playing: true })
  expect(lastState(onState).status).toBe('ready')
})

test('ignores an end that is reported again when the film is cued after it ended', async () => {
  const { player, onState, rerender } = await mount({ playing: true })
  await settle(player)
  await act(async () => player.emit(0))
  rerender({ playing: false })
  rerender({ playing: false, restarts: 1 })
  onState.mockClear()
  await settle(player)
  const statuses = onState.mock.calls.map(([state]) => state.status)
  expect(statuses).not.toContain('ended')
  expect(screen.getByRole('button', { name: 'Odtwórz film' })).toBeTruthy()
})

test('shows the time in the fragment against the length of the fragment', async () => {
  vi.useFakeTimers()
  const { player, onState } = await mount({ playing: true })
  await settle(player)
  player.time = 49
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
  await settle(player)
  player.time = 60
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300)
  })
  expect(player.pauseVideo).not.toHaveBeenCalled()
  expect(lastState(onState).status).toBe('playing')
  player.time = 64.9
  await act(async () => {
    await vi.advanceTimersByTimeAsync(100)
  })
  expect(player.pauseVideo).not.toHaveBeenCalled()
  player.time = 64.98
  await act(async () => {
    await vi.advanceTimersByTimeAsync(20)
  })
  expect(player.pauseVideo).toHaveBeenCalledOnce()
  expect(lastState(onState)).toMatchObject({ status: 'ended', elapsed: 23, length: 23 })
  expect(screen.getByRole('button', { name: 'Odtwórz film' })).toBeTruthy()
})

test('keeps the ended status when the player reports the pause it was told to make', async () => {
  vi.useFakeTimers()
  const { player, onState } = await mount({ playing: true })
  await settle(player)
  player.time = 64.98
  await act(async () => {
    await vi.advanceTimersByTimeAsync(20)
  })
  await settle(player)
  expect(player.getPlayerState()).toBe(2)
  expect(lastState(onState).status).toBe('ended')
})

test('stops just before the end of the film when the clip has no end', async () => {
  vi.useFakeTimers()
  const { player, onState } = await mount({ clip: { ...clip, start: 20, end: null }, playing: true })
  player.duration = 100
  await settle(player)
  player.time = 50
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300)
  })
  expect(player.pauseVideo).not.toHaveBeenCalled()
  player.time = 99.98
  await act(async () => {
    await vi.advanceTimersByTimeAsync(20)
  })
  expect(player.pauseVideo).toHaveBeenCalledOnce()
  expect(lastState(onState).status).toBe('ended')
})

test('stops just before the end of the film when the clip ends after it', async () => {
  vi.useFakeTimers()
  const { player, onState } = await mount({ clip: { ...clip, end: 500 }, playing: true })
  await settle(player)
  player.time = 150
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300)
  })
  expect(player.pauseVideo).not.toHaveBeenCalled()
  player.time = 199.98
  await act(async () => {
    await vi.advanceTimersByTimeAsync(20)
  })
  expect(player.pauseVideo).toHaveBeenCalledOnce()
  expect(lastState(onState)).toMatchObject({ status: 'ended', elapsed: 158, length: 158 })
})

test('stops a fragment that ends on a tenth of a second within that tenth', async () => {
  vi.useFakeTimers()
  const { player } = await mount({ clip: { ...clip, start: 42.5, end: 47.3 }, playing: true })
  await settle(player)
  player.time = 47.2
  await act(async () => {
    await vi.advanceTimersByTimeAsync(40)
  })
  expect(player.pauseVideo).not.toHaveBeenCalled()
  player.time = 47.28
  await act(async () => {
    await vi.advanceTimersByTimeAsync(20)
  })
  expect(player.pauseVideo).toHaveBeenCalledOnce()
})

test('plays the fragment again after an early stop', async () => {
  vi.useFakeTimers()
  const { player, onState, rerender } = await mount({ playing: true })
  await settle(player)
  player.time = 64.98
  await act(async () => {
    await vi.advanceTimersByTimeAsync(20)
  })
  expect(player.pauseVideo).toHaveBeenCalledOnce()
  await settle(player)
  rerender({ playing: false })
  player.loadVideoById.mockClear()
  rerender({ playing: true })
  expect(player.loadVideoById).toHaveBeenCalledOnce()
  expect(player.playVideo).not.toHaveBeenCalled()
  await settle(player)
  expect(lastState(onState).status).toBe('playing')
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
  await settle(player)
  player.time = 30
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
  expect(screen.getByRole('button', { name: 'Odtwórz film' })).toBeTruthy()
})

test('puts the play button of the cover on the keyboard', async () => {
  await mount()
  const button = screen.getByRole('button', { name: 'Odtwórz film' })
  expect(button.tagName).toBe('BUTTON')
  button.focus()
  expect(document.activeElement).toBe(button)
})

test('hides the cover while the clip plays or is paused', async () => {
  const { player } = await mount({ playing: true })
  await settle(player)
  expect(screen.queryByRole('button', { name: 'Odtwórz film' })).toBeNull()
  await act(async () => player.emit(2))
  expect(screen.queryByRole('button', { name: 'Odtwórz film' })).toBeNull()
})

test('covers the picture of a sound only clip while it plays or is paused', async () => {
  const { player } = await mount({ clip: { ...clip, audioOnly: true }, playing: true })
  await settle(player)
  expect(screen.getByRole('img', { name: 'Tylko dźwięk' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Odtwórz film' })).toBeNull()
  expect(player.unMute).toHaveBeenCalled()
  await act(async () => player.emit(2))
  expect(screen.getByRole('img', { name: 'Tylko dźwięk' })).toBeTruthy()
})

test('shows the play button instead of the note on a sound only clip that has not started', async () => {
  await mount({ clip: { ...clip, audioOnly: true } })
  expect(screen.getByRole('button', { name: 'Odtwórz film' })).toBeTruthy()
  expect(screen.queryByRole('img', { name: 'Tylko dźwięk' })).toBeNull()
})

test('shows no note over a clip with its picture', async () => {
  const { player } = await mount({ playing: true })
  await settle(player)
  expect(screen.queryByRole('img', { name: 'Tylko dźwięk' })).toBeNull()
})

test('shows the cover again after the end', async () => {
  const { player } = await mount({ playing: true })
  await settle(player)
  await act(async () => player.emit(0))
  expect(screen.getByRole('button', { name: 'Odtwórz film' })).toBeTruthy()
})

test('says the clip cannot be played when the video may not be embedded', async () => {
  const { player, onState } = await mount()
  await act(async () => player.events.onError({ data: 150 }))
  expect(screen.getByText('Nie udało się odtworzyć filmu.')).toBeTruthy()
  expect(lastState(onState).status).toBe('blocked')
  expect(screen.queryByRole('button', { name: 'Odtwórz film' })).toBeNull()
})

test('says the clip cannot be played when the player reports another error', async () => {
  const { player, onState } = await mount()
  await act(async () => player.events.onError({ data: 5 }))
  expect(screen.getByText('Nie udało się odtworzyć filmu.')).toBeTruthy()
  expect(lastState(onState).status).toBe('failed')
})

test('says the clip cannot be played when the player script does not load', async () => {
  delete (window as typeof globalThis & { YT?: unknown }).YT
  vi.useFakeTimers()
  const onState = vi.fn()
  render(<ClipStage {...props({ onState })} />)
  await act(async () => {})
  const script = document.querySelector<HTMLScriptElement>(
    'script[src="https://www.youtube.com/iframe_api"]',
  )!
  await act(async () => {
    script.onerror?.(new Event('error'))
  })
  expect(screen.getByText('Nie udało się odtworzyć filmu.')).toBeTruthy()
  expect(lastState(onState).status).toBe('failed')
})

test('says the clip cannot be played when the player is not ready after 15 seconds', async () => {
  vi.useFakeTimers()
  const onState = vi.fn()
  render(<ClipStage {...props({ onState })} />)
  await act(async () => {})
  await act(async () => {
    await vi.advanceTimersByTimeAsync(14900)
  })
  expect(screen.queryByText('Nie udało się odtworzyć filmu.')).toBeNull()
  await act(async () => {
    await vi.advanceTimersByTimeAsync(200)
  })
  expect(screen.getByText('Nie udało się odtworzyć filmu.')).toBeTruthy()
  expect(lastState(onState).status).toBe('failed')
  expect(screen.queryByRole('button', { name: 'Odtwórz film' })).toBeNull()
})

test('does not give up on a player that got ready in time', async () => {
  vi.useFakeTimers()
  const { onState } = await mount()
  await act(async () => {
    await vi.advanceTimersByTimeAsync(20000)
  })
  expect(screen.queryByText('Nie udało się odtworzyć filmu.')).toBeNull()
  expect(lastState(onState).status).toBe('ready')
})

test('names the iframe Film instead of the title of the film', async () => {
  const { player } = await mount()
  expect(player.getIframe().title).toBe('Film')
  await settle(player)
  expect(player.getIframe().title).toBe('Film')
})

function stageBox() {
  const stage = screen.getByTestId('clip-stage')
  return { width: parseFloat(stage.style.width), height: parseFloat(stage.style.height), top: parseFloat(stage.style.top) }
}

test('creates the player only after the proportions of the film were read', async () => {
  vi.useFakeTimers()
  FakePlayer.film('never')
  render(<ClipStage {...props()} />)
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1900)
  })
  expect(FakePlayer.instances).toHaveLength(0)
  await act(async () => {
    await vi.advanceTimersByTimeAsync(200)
  })
  expect(FakePlayer.instances).toHaveLength(1)
  expect(stageBox().width).toBeCloseTo((488 * 16) / 9, 1)
})

test('keeps the 16:9 stage for a 16:9 film', async () => {
  await mount()
  expect(stageBox()).toEqual({ width: expect.closeTo((488 * 16) / 9, 1), height: 488, top: 0 })
})

test('keeps the 16:9 stage when the proportions cannot be read', async () => {
  FakePlayer.film('error')
  await mount()
  expect(stageBox()).toEqual({ width: expect.closeTo((488 * 16) / 9, 1), height: 488, top: 0 })
})

test('fits the whole picture of a 4:3 film in the stage', async () => {
  FakePlayer.film({ width: 200, height: 150 })
  await mount()
  expect(stageBox()).toEqual({ width: expect.closeTo((488 * 4) / 3, 1), height: 488, top: 0 })
  const player = screen.getByTestId('clip-player')
  expect(parseFloat(player.style.height)).toBeGreaterThan(100)
  expect(parseFloat(player.style.top)).toBeLessThan(0)
})

test('fits the whole picture of a vertical film in the stage', async () => {
  FakePlayer.film({ width: 113, height: 200 })
  await mount()
  expect(stageBox()).toEqual({ width: expect.closeTo((488 * 9) / 16, 1), height: 488, top: 0 })
})

test('centres a very wide film in the frame without leaving it', async () => {
  FakePlayer.film({ width: 240, height: 100 })
  await mount()
  const box = stageBox()
  expect(box.width).toBe(960)
  expect(box.height).toBeCloseTo(400, 1)
  expect(box.top).toBeCloseTo(44, 1)
})

test('treats a size that makes no sense as 16:9', async () => {
  FakePlayer.film({ width: 0, height: 100 })
  await mount()
  expect(stageBox().width).toBeCloseTo((488 * 16) / 9, 1)
})

test('reads the proportions once for a film and again for another film', async () => {
  const fetchMock = FakePlayer.film({ width: 200, height: 150 })
  const { rerender } = await mount()
  rerender({ restarts: 1, playing: false })
  await act(async () => {})
  expect(fetchMock).toHaveBeenCalledOnce()
  FakePlayer.film({ width: 113, height: 200 })
  rerender({ clip: { ...clip, videoId: 'aqz-KE-bpKQ' } })
  await act(async () => {})
  await act(async () => {})
  expect(stageBox().width).toBeCloseTo((488 * 9) / 16, 1)
})

test('does not show the title of the film from the answer', async () => {
  FakePlayer.film({ width: 200, height: 150, title: 'Tajny tytuł filmu' })
  await mount()
  expect(document.body.textContent).not.toContain('Tajny tytuł filmu')
})

test('makes the player taller than the picture when the title is hidden', async () => {
  await mount()
  const frame = screen.getByTestId('clip-player')
  expect(parseFloat(frame.style.height)).toBeGreaterThan(100)
  expect(parseFloat(frame.style.top)).toBeLessThan(0)
})

test('pushes the title out of the picture by 120 of 540 design pixels on both sides', async () => {
  await mount()
  const frame = screen.getByTestId('clip-player')
  expect(parseFloat(frame.style.height)).toBeCloseTo(100 * (1 + 240 / 540), 2)
  expect(parseFloat(frame.style.top)).toBeCloseTo((-100 * 120) / 540, 2)
})

test('keeps the pointer away from the player so that YouTube gets no clicks', async () => {
  await mount()
  expect(screen.getByTestId('clip-player').className).toContain('pointer-events-none')
})

test('keeps the cover on while the player loads', async () => {
  render(<ClipStage {...props()} />)
  await act(async () => {})
  await act(async () => {})
  expect(FakePlayer.instances).toHaveLength(1)
  expect(screen.getByRole('button', { name: 'Odtwórz film' })).toBeTruthy()
})

test('stops following the clip when it is removed while playing', async () => {
  vi.useFakeTimers()
  const { player, view } = await mount({ playing: true })
  await settle(player)
  expect(vi.getTimerCount()).toBeGreaterThan(0)
  view.unmount()
  expect(vi.getTimerCount()).toBe(0)
})

test('stops following the clip once it is no longer playing', async () => {
  vi.useFakeTimers()
  const { player } = await mount({ playing: true })
  await settle(player)
  expect(vi.getTimerCount()).toBeGreaterThan(0)
  await act(async () => player.emit(2))
  expect(vi.getTimerCount()).toBe(0)
})

test('does not create a player when the player script arrives after the clip was removed', async () => {
  delete (window as typeof globalThis & { YT?: unknown }).YT
  const view = render(<ClipStage {...props()} />)
  await act(async () => {})
  await act(async () => {})
  view.unmount()
  ;(window as typeof globalThis & { YT?: unknown }).YT = { Player: FakePlayer }
  await act(async () => {
    ;(window as typeof globalThis & { onYouTubeIframeAPIReady?: () => void }).onYouTubeIframeAPIReady?.()
  })
  expect(FakePlayer.instances).toHaveLength(0)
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
