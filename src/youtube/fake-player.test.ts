import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { FakePlayer } from './fake-player'

const options = { videoId: 'dQw4w9WgXcQ', startSeconds: 42, endSeconds: 65 }

function create() {
  const onStateChange = vi.fn()
  const host = document.createElement('div')
  document.body.appendChild(host)
  const player = new FakePlayer(host, {
    videoId: options.videoId,
    playerVars: {},
    events: { onReady: vi.fn(), onStateChange, onError: vi.fn() },
  })
  return { player, onStateChange }
}

beforeEach(() => FakePlayer.install())
afterEach(() => FakePlayer.uninstall())

test('does not change state until the cue has finished', () => {
  const { player, onStateChange } = create()
  player.cueVideoById(options)
  expect(player.getPlayerState()).toBe(-1)
  expect(onStateChange).not.toHaveBeenCalled()
  player.settle()
  expect(player.getPlayerState()).toBe(5)
  expect(player.getCurrentTime()).toBe(42)
})

test('drops a play sent right after a cue', () => {
  const { player } = create()
  player.cueVideoById(options)
  player.playVideo()
  player.settle()
  expect(player.getPlayerState()).toBe(5)
})

test('plays a fragment that was loaded', () => {
  const { player } = create()
  player.loadVideoById(options)
  player.settle()
  expect(player.getPlayerState()).toBe(1)
  expect(player.getCurrentTime()).toBe(42)
})

test('plays after a finished cue', () => {
  const { player } = create()
  player.cueVideoById(options)
  player.settle()
  player.playVideo()
  player.settle()
  expect(player.getPlayerState()).toBe(1)
})

test('reports the end again when a film that ended is cued', () => {
  const { player, onStateChange } = create()
  player.emit(0)
  onStateChange.mockClear()
  player.cueVideoById(options)
  player.settle()
  expect(onStateChange.mock.calls.map(([event]) => event.data)).toEqual([0, 5])
})

test('writes the title of the film into the iframe once a film is cued', () => {
  const { player } = create()
  expect(player.getIframe().title).toBe('YouTube video player')
  player.cueVideoById(options)
  player.settle()
  expect(player.getIframe().title).toBe('Tytuł filmu')
})
