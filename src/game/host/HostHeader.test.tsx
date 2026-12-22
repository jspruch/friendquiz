import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { HostHeader } from './HostHeader'

function setup(overrides: Partial<Parameters<typeof HostHeader>[0]> = {}) {
  const handlers = {
    onToggleBlackout: vi.fn(),
    onOpenScreen: vi.fn(),
    onCopyLink: vi.fn(),
    onTeams: vi.fn(),
    onEnd: vi.fn(),
  }
  render(
    <HostHeader
      quizName="Świąteczny Quiz 2026"
      slideNumber={18}
      slideCount={52}
      code="ABC234"
      screens={1}
      blackout={false}
      copied={false}
      {...handlers}
      {...overrides}
    />,
  )
  return handlers
}

test('shows the quiz name and where the game is', () => {
  setup()
  expect(screen.getByText('Świąteczny Quiz 2026')).toBeTruthy()
  expect(screen.getByText('● NA ŻYWO · slajd 18 z 52')).toBeTruthy()
})

test('shows the code of the screen', () => {
  setup()
  expect(screen.getByText('Kod ekranu: ABC234')).toBeTruthy()
})

test('says that one screen is connected', () => {
  setup()
  expect(screen.getByText('● Ekran graczy połączony')).toBeTruthy()
})

test('says how many screens are connected when there are several', () => {
  setup({ screens: 3 })
  expect(screen.getByText('● Ekrany graczy połączone: 3')).toBeTruthy()
})

test('says that no screen is connected', () => {
  setup({ screens: 0 })
  expect(screen.getByText('○ Ekran graczy niepołączony')).toBeTruthy()
})

test('opens the players window, copies the link from the code and opens the team names', async () => {
  const handlers = setup()
  await userEvent.click(screen.getByRole('button', { name: 'Otwórz okno dla graczy' }))
  await userEvent.click(screen.getByRole('button', { name: 'Kopiuj link do ekranu graczy, kod ABC234' }))
  await userEvent.click(screen.getByRole('button', { name: 'Drużyny' }))
  expect(handlers.onOpenScreen).toHaveBeenCalledTimes(1)
  expect(handlers.onCopyLink).toHaveBeenCalledTimes(1)
  expect(handlers.onTeams).toHaveBeenCalledTimes(1)
})

test('has no separate copy button and opens the players window from an icon', () => {
  setup()
  expect(screen.queryByRole('button', { name: 'Kopiuj link' })).toBeNull()
  const open = screen.getByRole('button', { name: 'Otwórz okno dla graczy' })
  expect(open.textContent).toBe('')
  expect(open.querySelector('svg.lucide-external-link')).toBeTruthy()
})

test('confirms the copied link with a check and a message for screen readers', () => {
  setup({ copied: true })
  const code = screen.getByRole('button', { name: 'Kopiuj link do ekranu graczy, kod ABC234' })
  expect(code.querySelector('svg.lucide-check')).toBeTruthy()
  const message = document.querySelector('[data-copy-message]') as HTMLElement
  expect(message.getAttribute('aria-live')).toBe('polite')
  expect(message.textContent).toBe('Skopiowano link')
})

test('puts the screen out and offers to bring it back', async () => {
  const handlers = setup()
  await userEvent.click(screen.getByRole('button', { name: 'Wygaś ekran' }))
  expect(handlers.onToggleBlackout).toHaveBeenCalledTimes(1)
})

test('offers to show the screen again after a blackout', () => {
  setup({ blackout: true })
  expect(screen.getByRole('button', { name: 'Pokaż ekran' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Wygaś ekran' })).toBeNull()
})

test('asks to end the game', async () => {
  const handlers = setup()
  await userEvent.click(screen.getByRole('button', { name: 'Zakończ grę' }))
  expect(handlers.onEnd).toHaveBeenCalledTimes(1)
})
