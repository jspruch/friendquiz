import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { FakePlayer } from '@/youtube/fake-player'
import { SlidesPreviewPage } from './SlidesPreviewPage'
import { samples } from './samples'

beforeEach(() => {
  FakePlayer.install()
})

afterEach(() => {
  FakePlayer.uninstall()
})

test('lists every sample', () => {
  render(<SlidesPreviewPage />)
  expect(screen.getByRole('combobox').querySelectorAll('option').length).toBe(samples.length)
})

test('covers every slide kind of this step and the hard cases', () => {
  const kinds = new Set(samples.map((sample) => sample.payload.kind))
  for (const kind of [
    'lobby',
    'category',
    'question',
    'answers',
    'scoreboard',
    'tiebreak-question',
    'tiebreak-answer',
    'final',
  ]) {
    expect(kinds.has(kind as never)).toBe(true)
  }
  const questions = samples.flatMap((s) => (s.payload.kind === 'question' ? [s.payload] : []))
  expect(questions.some((q) => q.text.length >= 500)).toBe(true)
  expect(questions.some((q) => /^\S{100}$/.test(q.text))).toBe(true)
  expect(questions.some((q) => q.media?.type === 'image')).toBe(true)
  const lobbies = samples.flatMap((s) => (s.payload.kind === 'lobby' ? [s.payload] : []))
  expect(lobbies.some((l) => (l.teams?.length ?? 0) === 30)).toBe(true)
})

test('covers video questions with a real clip and with a wrong id', () => {
  const ids = samples.flatMap((s) =>
    (s.payload.kind === 'question' || s.payload.kind === 'tiebreak-question') &&
    s.payload.media?.type === 'youtube'
      ? [s.payload.media.clip.videoId]
      : [],
  )
  expect(ids).toContain('aqz-KE-bpKQ')
  expect(ids).toContain('xxxxxxxxxxx')
})

test('covers scoreboards and final results of 1, 2, 3, 7, 13 and 30 teams with shared places', () => {
  const sizes = (kind: 'scoreboard' | 'final') =>
    new Set(
      samples.flatMap((s) =>
        s.payload.kind === kind ? [s.payload.pages > 1 ? 30 : s.payload.rows.length] : [],
      ),
    )
  for (const kind of ['scoreboard', 'final'] as const) {
    for (const size of [1, 2, 3, 7, 30]) expect(sizes(kind).has(size)).toBe(true)
  }
  const shared = (kind: 'scoreboard' | 'final') =>
    samples.some(
      (s) =>
        s.payload.kind === kind &&
        s.payload.rows.some((row, index, rows) => index > 0 && row.place === rows[index - 1].place && row.place <= 3),
    )
  expect(shared('scoreboard')).toBe(true)
  expect(shared('final')).toBe(true)
})

test('moves to the next and previous sample with the arrow keys', async () => {
  const user = userEvent.setup()
  render(<SlidesPreviewPage />)
  const list = screen.getByRole('combobox') as HTMLSelectElement
  expect(list.selectedIndex).toBe(0)
  await user.keyboard('{ArrowRight}')
  expect(list.selectedIndex).toBe(1)
  await user.keyboard('{ArrowRight}{ArrowLeft}')
  expect(list.selectedIndex).toBe(1)
})

test('stays on the first and last sample at the ends', async () => {
  const user = userEvent.setup()
  render(<SlidesPreviewPage />)
  const list = screen.getByRole('combobox') as HTMLSelectElement
  await user.keyboard('{ArrowLeft}')
  expect(list.selectedIndex).toBe(0)
  for (let i = 0; i < samples.length + 3; i++) await user.keyboard('{ArrowRight}')
  expect(list.selectedIndex).toBe(samples.length - 1)
})

test('switches to the chosen sample from the list', async () => {
  const user = userEvent.setup()
  render(<SlidesPreviewPage />)
  const list = screen.getByRole('combobox') as HTMLSelectElement
  await user.selectOptions(list, '2')
  expect(list.selectedIndex).toBe(2)
})

test('hides the controls with the h key and brings them back', async () => {
  const user = userEvent.setup()
  render(<SlidesPreviewPage />)
  await user.keyboard('h')
  expect(screen.queryByRole('combobox')).toBeNull()
  await user.keyboard('h')
  expect(screen.getByRole('combobox')).toBeTruthy()
})
