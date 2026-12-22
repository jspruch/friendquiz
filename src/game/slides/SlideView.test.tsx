import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { FakePlayer } from '@/youtube/fake-player'
import type { SlidePayload } from '../slide-types'
import { SlideView } from './SlideView'

const film = { videoId: 'dQw4w9WgXcQ', start: 0, end: 30, sound: true, autoplay: false, hideTitle: true }
const questionWithClip: SlidePayload = {
  kind: 'question',
  categoryPosition: 1,
  categoryName: 'Film',
  number: 2,
  text: 'Co to za film?',
  media: { type: 'youtube', clip: film },
}
const tieBreakWithClip: SlidePayload = {
  kind: 'tiebreak-question',
  quizName: 'Quiz A',
  text: 'Ile trwa film?',
  media: { type: 'youtube', clip: film },
}

beforeEach(() => {
  FakePlayer.install()
})

afterEach(() => {
  cleanup()
  FakePlayer.uninstall()
})

async function readyPlayer() {
  await act(async () => {})
  await act(async () => {})
  const player = FakePlayer.instances.at(-1)!
  await act(async () => player.events.onReady())
  await act(async () => player.settle())
  return player
}

test.each([
  ['a question', questionWithClip],
  ['a tie-breaker', tieBreakWithClip],
])('drives the clip of %s from the command it is given', async (_name, payload) => {
  const onState = vi.fn()
  const command = { playing: false, restarts: 0, volume: 60 }
  const view = render(<SlideView payload={payload} clip={{ command, onState }} />)
  const player = await readyPlayer()
  expect(player.getPlayerState()).toBe(5)
  expect(player.setVolume).toHaveBeenLastCalledWith(60)
  view.rerender(<SlideView payload={payload} clip={{ command: { ...command, playing: true }, onState }} />)
  await act(async () => player.settle())
  expect(player.getPlayerState()).toBe(1)
  expect(onState).toHaveBeenCalled()
})

test.each([
  ['a question', questionWithClip],
  ['a tie-breaker', tieBreakWithClip],
])('shows only a still box for the clip of %s when it is previewed', (_name, payload) => {
  render(<SlideView payload={payload} still />)
  expect(screen.getByText('wideo z YouTube')).toBeTruthy()
  expect(FakePlayer.instances).toHaveLength(0)
})

test('shows the lobby for a lobby payload', () => {
  render(<SlideView payload={{ kind: 'lobby', quizName: 'Quiz A', teams: null }} />)
  expect(screen.getByText('Wieczór quizowy')).toBeTruthy()
})

test('shows the category intro for a category payload', () => {
  render(<SlideView payload={{ kind: 'category', quizName: 'Quiz A', position: 2, name: 'Sport' }} />)
  expect(screen.getByText('Kategoria 2 z 9')).toBeTruthy()
})

test('shows the question for a question payload', () => {
  const payload: SlidePayload = {
    kind: 'question',
    categoryPosition: 2,
    categoryName: 'Sport',
    number: 4,
    text: 'Ile graczy jest w drużynie?',
    media: null,
  }
  render(<SlideView payload={payload} />)
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ile graczy jest w drużynie?')
})

test('shows the answers for an answers payload', () => {
  render(
    <SlideView
      payload={{
        kind: 'answers',
        quizName: 'Quiz A',
        round: 1,
        categories: [{ position: 1, name: 'Sport', items: [{ question: 'Q', answer: 'A' }] }],
      }}
    />,
  )
  expect(screen.getByText('Runda 1 z 3')).toBeTruthy()
})

const team = { id: 't1', name: 'Quizowe Lisy', color: 0 }

test('shows the scoreboard for a scoreboard payload', () => {
  render(
    <SlideView
      payload={{
        kind: 'scoreboard',
        quizName: 'Quiz A',
        round: 1,
        rows: [{ team, place: 1, change: null, points: [1, 2, 3], total: 6 }],
        page: 1,
        pages: 1,
        total: 1,
      }}
    />,
  )
  expect(screen.getByText('Po rundzie 1 z 3 · kategorie 1–3')).toBeTruthy()
})

test('shows the tie-breaker question for a tie-breaker question payload', () => {
  render(
    <SlideView
      payload={{ kind: 'tiebreak-question', quizName: 'Quiz A', text: 'Ile?', media: null }}
    />,
  )
  expect(screen.getByText(/^DOGRYWKA$/)).toBeTruthy()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ile?')
})

test('shows the tie-breaker answer for a tie-breaker answer payload', () => {
  render(
    <SlideView
      payload={{
        kind: 'tiebreak-answer',
        quizName: 'Quiz A',
        text: 'Ile?',
        answer: 42,
        guesses: [{ team, guess: 40, difference: 2, place: null, consolation: true }],
      }}
    />,
  )
  expect(screen.getByText('Poprawna odpowiedź')).toBeTruthy()
})

test('shows the final results for a final payload', () => {
  render(
    <SlideView
      payload={{
        kind: 'final',
        quizName: 'Quiz A',
        rows: [{ team, place: 1, rounds: [1, 2, 3], total: 6 }],
        page: 1,
        pages: 1,
        total: 1,
      }}
    />,
  )
  expect(screen.getByText('Wyniki końcowe · maks. 45 pkt')).toBeTruthy()
})

test('names the consolation prize winners under the final results', () => {
  const others = [4, 5].map((place) => ({
    team: { id: `o${place}`, name: `Drużyna ${place}`, color: place },
    place,
    rounds: [1, 1, 1] as [number, number, number],
    total: 3,
  }))
  render(
    <SlideView
      payload={{
        kind: 'final',
        quizName: 'Quiz A',
        rows: [{ team, place: 1, rounds: [1, 2, 3], total: 6 }, ...others],
        page: 1,
        pages: 1,
        total: 3,
        consolation: [others[1].team],
      }}
    />,
  )
  expect(screen.getByText('Nagroda pocieszenia:').parentElement?.textContent).toBe(
    'Nagroda pocieszenia: Drużyna 5',
  )
})

test('shows no consolation prize line for a final payload saved without one', () => {
  render(
    <SlideView
      payload={{
        kind: 'final',
        quizName: 'Quiz A',
        rows: [{ team, place: 1, rounds: [1, 2, 3], total: 6 }],
        page: 1,
        pages: 1,
        total: 1,
      }}
    />,
  )
  expect(screen.queryByText(/Nagroda pocieszenia/)).toBeNull()
})
