import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { Clip, Team } from '../slide-types'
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

function teams(count: number): Team[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `t${index}`,
    name: `Drużyna ${index + 1}`,
    color: index,
  }))
}

function show(props: Partial<Parameters<typeof TieBreakQuestionSlide>[0]> = {}) {
  return render(
    <TieBreakQuestionSlide
      quizName="Świąteczny Quiz 2026"
      text="Ile kilometrów ma Wisła?"
      media={null}
      teams={teams(2)}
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
  expect(screen.getByText('Wpiszcie odpowiedź na odwrocie karty.')).toBeTruthy()
})

test('says which teams play', () => {
  show({ teams: teams(3) })
  expect(screen.getByText('Grają: Drużyna 1, Drużyna 2, Drużyna 3')).toBeTruthy()
})

test('is yellow like the tie-breaker design', () => {
  const { container } = show()
  expect((container.firstElementChild as HTMLElement).className).toContain('bg-[#FBBF24]')
})

test('shows every one of 30 teams that play', () => {
  show({ teams: teams(30) })
  const line = screen.getByText(/^Grają:/).textContent ?? ''
  for (let index = 1; index <= 30; index++) expect(line).toContain(`Drużyna ${index}`)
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
      teams={teams(2)}
    />,
  )
  expect(mounts.count).toBe(2)
})
