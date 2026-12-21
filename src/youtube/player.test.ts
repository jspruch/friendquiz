import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const API_URL = 'https://www.youtube.com/iframe_api'

type Win = typeof globalThis & { YT?: unknown; onYouTubeIframeAPIReady?: () => void }

function scripts() {
  return document.querySelectorAll<HTMLScriptElement>(`script[src="${API_URL}"]`)
}

async function load() {
  return import('./player')
}

beforeEach(() => {
  vi.resetModules()
  delete (window as Win).YT
  delete (window as Win).onYouTubeIframeAPIReady
  scripts().forEach((script) => script.remove())
})

afterEach(() => {
  vi.useRealTimers()
})

test('adds the script once and resolves with the player api when it is ready', async () => {
  const { loadApi } = await load()
  const first = loadApi()
  const second = loadApi()
  expect(scripts().length).toBe(1)
  const api = { Player: class {} }
  ;(window as Win).YT = api
  ;(window as Win).onYouTubeIframeAPIReady?.()
  expect(await first).toBe(api)
  expect(await second).toBe(api)
})

test('resolves at once when the api is already on the page', async () => {
  const { loadApi } = await load()
  const api = { Player: class {} }
  ;(window as Win).YT = api
  expect(await loadApi()).toBe(api)
  expect(scripts().length).toBe(0)
})

test('rejects and removes the script when it fails to load, then tries again', async () => {
  const { loadApi } = await load()
  const failed = loadApi()
  scripts()[0].onerror?.(new Event('error'))
  await expect(failed).rejects.toThrow()
  expect(scripts().length).toBe(0)
  void loadApi().catch(() => {})
  expect(scripts().length).toBe(1)
})

test('gives up when the script never answers', async () => {
  vi.useFakeTimers()
  const { loadApi } = await load()
  const pending = loadApi()
  const assertion = expect(pending).rejects.toThrow()
  await vi.advanceTimersByTimeAsync(15001)
  await assertion
  expect(scripts().length).toBe(0)
})

test('keeps a handler that was already waiting for the api', async () => {
  const { loadApi } = await load()
  const earlier = vi.fn()
  ;(window as Win).onYouTubeIframeAPIReady = earlier
  const pending = loadApi()
  ;(window as Win).YT = { Player: class {} }
  ;(window as Win).onYouTubeIframeAPIReady?.()
  await pending
  expect(earlier).toHaveBeenCalledOnce()
})

test('builds fragment options without an end when there is none', async () => {
  const { fragmentOptions } = await load()
  expect(fragmentOptions('abc', null, null)).toEqual({ videoId: 'abc', startSeconds: 0 })
  expect(fragmentOptions('abc', 42, 65)).toEqual({ videoId: 'abc', startSeconds: 42, endSeconds: 65 })
})

test('loads the fragment so that it plays', async () => {
  const { loadFragment } = await load()
  const player = { loadVideoById: vi.fn(), cueVideoById: vi.fn() }
  loadFragment(player as never, 'abc', 7, null)
  expect(player.loadVideoById).toHaveBeenCalledWith({ videoId: 'abc', startSeconds: 7 })
  expect(player.cueVideoById).not.toHaveBeenCalled()
})

test('cues the fragment and switches the sound', async () => {
  const { cueFragment, applySound } = await load()
  const player = { cueVideoById: vi.fn(), mute: vi.fn(), unMute: vi.fn() }
  cueFragment(player as never, 'abc', 7, 30)
  expect(player.cueVideoById).toHaveBeenCalledWith({ videoId: 'abc', startSeconds: 7, endSeconds: 30 })
  applySound(player as never, true)
  expect(player.mute).toHaveBeenCalledOnce()
  applySound(player as never, false)
  expect(player.unMute).toHaveBeenCalledOnce()
})
