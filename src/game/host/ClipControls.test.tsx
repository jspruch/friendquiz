import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import type { AudienceReport } from '@/game/session-types'
import { ClipControls } from './ClipControls'

const clip = { videoId: 'abc', start: 42, end: 65, sound: true, autoplay: false, hideTitle: true }
const report: AudienceReport = {
  clipStatus: 'playing',
  elapsed: 7,
  length: 23,
  soundUnlocked: true,
  channelWorks: true,
}

function setup(overrides: Partial<Parameters<typeof ClipControls>[0]> = {}) {
  const handlers = { onPlaying: vi.fn(), onRestart: vi.fn(), onVolume: vi.fn() }
  render(
    <ClipControls
      clip={clip}
      command={{ playing: false, restarts: 0, volume: 80 }}
      report={report}
      {...handlers}
      {...overrides}
    />,
  )
  return handlers
}

test('names the clip fragment', () => {
  setup()
  expect(screen.getByText('Sterowanie wideo · YouTube 0:42–1:05')).toBeTruthy()
})

test('names a fragment with tenths of a second', () => {
  setup({ clip: { ...clip, start: 42.5, end: 65.3 } })
  expect(screen.getByText('Sterowanie wideo · YouTube 0:42.5–1:05.3')).toBeTruthy()
})

test('says when the clip plays its sound only', () => {
  setup({ clip: { ...clip, audioOnly: true } })
  expect(screen.getByText('Sterowanie wideo · YouTube 0:42–1:05 · tylko dźwięk')).toBeTruthy()
})

test('names a clip without a fragment', () => {
  setup({ clip: { ...clip, start: null, end: null } })
  expect(screen.getByText('Sterowanie wideo · YouTube')).toBeTruthy()
})

test('starts the clip', async () => {
  const handlers = setup()
  await userEvent.click(screen.getByRole('button', { name: 'Odtwórz' }))
  expect(handlers.onPlaying).toHaveBeenCalledWith(true)
})

test('pauses a clip that is playing', async () => {
  const handlers = setup({ command: { playing: true, restarts: 0, volume: 80 } })
  await userEvent.click(screen.getByRole('button', { name: 'Wstrzymaj' }))
  expect(handlers.onPlaying).toHaveBeenCalledWith(false)
  expect(screen.queryByRole('button', { name: 'Odtwórz' })).toBeNull()
})

test('shows pause while the screen reports that the clip plays', () => {
  setup({ command: { playing: true, restarts: 0, volume: 80 }, report })
  expect(screen.getByRole('button', { name: 'Wstrzymaj' })).toBeTruthy()
})

test('shows pause while a clip that was asked to play is still starting', () => {
  setup({
    command: { playing: true, restarts: 0, volume: 80 },
    report: { ...report, clipStatus: 'ready', elapsed: 0 },
  })
  expect(screen.getByRole('button', { name: 'Wstrzymaj' })).toBeTruthy()
})

test('shows play once the clip has ended and plays it again with one click', async () => {
  const handlers = setup({
    command: { playing: true, restarts: 0, volume: 80 },
    report: { ...report, clipStatus: 'ended' },
  })
  await userEvent.click(screen.getByRole('button', { name: 'Odtwórz' }))
  expect(handlers.onRestart).toHaveBeenCalledTimes(1)
  expect(handlers.onPlaying).not.toHaveBeenCalled()
})

test.each(['blocked', 'failed', 'paused'] as const)(
  'shows play for a clip the screen reports as %s even though it was asked to play',
  async (clipStatus) => {
    const handlers = setup({
      command: { playing: true, restarts: 0, volume: 80 },
      report: { ...report, clipStatus },
    })
    await userEvent.click(screen.getByRole('button', { name: 'Odtwórz' }))
    expect(handlers.onRestart).toHaveBeenCalledTimes(1)
  },
)

test('follows the command while the screen reports no clip', () => {
  setup({
    command: { playing: true, restarts: 0, volume: 80 },
    report: { ...report, clipStatus: 'none' },
  })
  expect(screen.getByRole('button', { name: 'Wstrzymaj' })).toBeTruthy()
})

test('plays the clip from the start', async () => {
  const handlers = setup()
  await userEvent.click(screen.getByRole('button', { name: 'Od początku' }))
  expect(handlers.onRestart).toHaveBeenCalledTimes(1)
})

test('sets the volume', () => {
  const handlers = setup()
  const slider = screen.getByLabelText('Głośność') as HTMLInputElement
  expect(slider.value).toBe('80')
  fireEvent.change(slider, { target: { value: '35' } })
  expect(handlers.onVolume).toHaveBeenCalledWith(35)
})

test('shows the progress the players screen reports', () => {
  setup()
  expect(screen.getByText('0:07 / 0:23')).toBeTruthy()
})

test('shows an unknown length until the screen reports one', () => {
  setup({ report: { ...report, length: null, elapsed: 0 } })
  expect(screen.getByText('0:00 / –')).toBeTruthy()
})

test('shows no progress before any report arrives', () => {
  setup({ report: null })
  expect(screen.getByText('0:00 / –')).toBeTruthy()
})

test('asks for one click on the players screen while sound is locked', () => {
  setup({ report: { ...report, soundUnlocked: false } })
  expect(screen.getByText('Kliknij raz na ekranie graczy, aby włączyć dźwięk.')).toBeTruthy()
})

test('shows no sound hint once the screen was clicked or before it reports', () => {
  setup()
  expect(screen.queryByText('Kliknij raz na ekranie graczy, aby włączyć dźwięk.')).toBeNull()
})
