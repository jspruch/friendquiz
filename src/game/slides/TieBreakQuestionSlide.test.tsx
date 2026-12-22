import { act, fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { Clip } from '../slide-types'
import { TieBreakQuestionSlide } from './TieBreakQuestionSlide'

const mounts = vi.hoisted(() => ({ count: 0 }))

vi.mock('./ClipStage', async () => {
  const { useEffect } = await import('react')
  return {
    ClipStage: ({ clip }: { clip: Clip }) => {
      useEffect(() => {
        mounts.count += 1
      }, [])
      return <div data-testid="clip">{clip.videoId}</div>
    },
  }
})

function show(props: Partial<Parameters<typeof TieBreakQuestionSlide>[0]> = {}) {
  return render(
    <TieBreakQuestionSlide
      quizName="Świąteczny Quiz 2026"
      text="Ile kilometrów ma Wisła?"
      media={null}
      {...props}
    />,
  )
}

test('shows the tie-breaker badge, the header and the question', () => {
  show()
  expect(screen.getByText('Świąteczny Quiz 2026')).toBeTruthy()
  expect(screen.getByText('Dogrywka')).toBeTruthy()
  expect(screen.getByText(/^DOGRYWKA$/)).toBeTruthy()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ile kilometrów ma Wisła?')
  expect(screen.queryByText('Wpiszcie odpowiedź na odwrocie karty.')).toBeNull()
})

test('shows no countdown until the presenter starts it, but keeps its place so nothing moves', () => {
  const { container } = show({
    clip: { command: { playing: false, restarts: 0, volume: 80 }, onState: () => {} },
  })
  expect(screen.queryByRole('timer')).toBeNull()
  const place = container.querySelector('[aria-hidden="true"].invisible') as HTMLElement
  expect(place.textContent).toBe('1:00')
})

test('counts the minute down on the screen from when the presenter started it', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  vi.setSystemTime(new Date('2026-12-22T20:00:00Z'))
  const startedAt = Date.now()
  try {
    show({ clip: { command: { playing: false, restarts: 0, volume: 80, timer: startedAt }, onState: () => {} } })
    expect(screen.getByRole('timer').textContent).toContain('1:00')
    await act(() => vi.advanceTimersByTimeAsync(18_000))
    expect(screen.getByRole('timer').textContent).toContain('0:42')
    await act(() => vi.advanceTimersByTimeAsync(42_000))
    expect(screen.getByRole('timer').textContent).toContain('Czas minął!')
  } finally {
    vi.useRealTimers()
  }
})

test('continues a countdown that started before the screen loaded', () => {
  const startedAt = Date.now() - 50_500
  show({ clip: { command: { playing: false, restarts: 0, volume: 80, timer: startedAt }, onState: () => {} } })
  expect(screen.getByRole('timer').textContent).toContain('0:10')
})

test('does not list the teams, because every team plays', () => {
  show()
  expect(screen.queryByText(/^Grają:/)).toBeNull()
})

test('is yellow like the tie-breaker design', () => {
  const { container } = show()
  expect((container.firstElementChild as HTMLElement).style.backgroundColor).toBe('rgb(251, 191, 36)')
})

test('shows a 500-character question in full', () => {
  const long = 'słowo '.repeat(83).trim()
  show({ text: long })
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(long)
})

test('shows a 100-character single word in full', () => {
  const word = 'W'.repeat(100)
  show({ text: word })
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(word)
})

test('shows an image with the question', () => {
  show({ media: { type: 'image', url: 'https://example.test/mapa.png' } })
  const image = document.querySelector('img') as HTMLImageElement
  expect(image.getAttribute('src')).toBe('https://example.test/mapa.png')
  expect(image.className).toContain('object-contain')
})

test('says so in the frame when the image fails and keeps the question readable', () => {
  show({ media: { type: 'image', url: 'https://example.test/mapa.png' } })
  fireEvent.error(document.querySelector('img') as HTMLImageElement)
  expect(screen.getByText('Nie udało się pokazać obrazu.')).toBeTruthy()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ile kilometrów ma Wisła?')
})

test('plays a clip with the question', () => {
  show({
    media: {
      type: 'youtube',
      clip: { videoId: 'abc123', start: null, end: null, sound: true, autoplay: false, hideTitle: false },
    },
  })
  expect(screen.getByTestId('clip').textContent).toBe('abc123')
})

test('starts a new clip for the next tie-breaker with the same film', () => {
  const clip: Clip = { videoId: 'abc123', start: 10, end: 20, sound: true, autoplay: true, hideTitle: false }
  mounts.count = 0
  const view = show({ text: 'Pierwsze pytanie?', media: { type: 'youtube', clip } })
  view.rerender(
    <TieBreakQuestionSlide
      quizName="Świąteczny Quiz 2026"
      text="Drugie pytanie?"
      media={{ type: 'youtube', clip: { ...clip, start: 50, end: 60 } }}
    />,
  )
  expect(mounts.count).toBe(2)
})
