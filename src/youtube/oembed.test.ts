import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { FakePlayer } from './fake-player'
import { fetchFilmRatio } from './oembed'

beforeEach(() => {
  FakePlayer.install()
})

afterEach(() => {
  FakePlayer.uninstall()
})

test('asks for the proportions of the film in the form that also fits vertical films', async () => {
  const fetchMock = FakePlayer.film({ width: 200, height: 150 })
  await fetchFilmRatio('jNQXAC9IVRw')
  const url = new URL(fetchMock.mock.calls[0][0])
  expect(url.origin + url.pathname).toBe('https://www.youtube.com/oembed')
  expect(url.searchParams.get('format')).toBe('json')
  expect(url.searchParams.get('url')).toBe('https://www.youtube.com/shorts/jNQXAC9IVRw')
})

test('turns the width and the height into one ratio', async () => {
  FakePlayer.film({ width: 640, height: 480 })
  expect(await fetchFilmRatio('jNQXAC9IVRw')).toBeCloseTo(4 / 3, 5)
  FakePlayer.film({ width: 2, height: 5 })
  expect(await fetchFilmRatio('pVRefGmQDJM')).toBeCloseTo(0.4, 5)
})

test('rounds the sizes YouTube gives to the usual ratios', async () => {
  FakePlayer.film({ width: 200, height: 113 })
  expect(await fetchFilmRatio('M7lc1UVf-VE')).toBe(16 / 9)
  FakePlayer.film({ width: 113, height: 200 })
  expect(await fetchFilmRatio('pVRefGmQDJM')).toBe(9 / 16)
  FakePlayer.film({ width: 200, height: 150 })
  expect(await fetchFilmRatio('jNQXAC9IVRw')).toBe(4 / 3)
})

test('gives nothing when the request fails', async () => {
  FakePlayer.film('error')
  expect(await fetchFilmRatio('jNQXAC9IVRw')).toBeNull()
})

test('gives nothing when the answer is not a success', async () => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: false, json: () => Promise.resolve({}) })))
  expect(await fetchFilmRatio('xxxxxxxxxxx')).toBeNull()
})

test('gives nothing when the size is missing or makes no sense', async () => {
  for (const answer of [
    { width: 0, height: 100 },
    { width: 100, height: 0 },
    { width: -5, height: 100 },
    { width: Number.NaN, height: 100 },
  ]) {
    FakePlayer.film(answer)
    expect(await fetchFilmRatio('jNQXAC9IVRw')).toBeNull()
  }
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ title: 'x' }) })))
  expect(await fetchFilmRatio('jNQXAC9IVRw')).toBeNull()
})
