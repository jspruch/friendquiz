import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { buildSteps } from './step-payload'
import { gameData } from './test-data'
import { SlideList } from './SlideList'

const steps = buildSteps(
  gameData({
    points: new Map([
      ['t1', new Map([[7, 5]])],
      ['t2', new Map([[7, 5]])],
    ]),
  }),
)
const at = (key: string) => steps.findIndex((step) => step.key === key)

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
})

function setup(key: string) {
  const onSelect = vi.fn()
  const view = render(<SlideList steps={steps} index={at(key)} onSelect={onSelect} />)
  return { onSelect, ...view }
}

test('lists the steps that are not questions', () => {
  setup('lobby')
  expect(screen.getByRole('button', { name: /Ekran startowy/ })).toBeTruthy()
  expect(screen.getByRole('button', { name: /Odpowiedzi · kategorie 1–3/ })).toBeTruthy()
  expect(screen.getByRole('button', { name: /Wyniki końcowe/ })).toBeTruthy()
  expect(screen.getByRole('button', { name: /★ Dogrywka 1/ })).toBeTruthy()
})

test('shows the questions of the current category only', () => {
  setup('c2q3')
  expect(screen.getAllByRole('button', { name: /^Pytanie \d$/ })).toHaveLength(5)
  const heading = screen.getByRole('button', { name: /2 · Kategoria 2/ })
  const first = screen.getAllByRole('button', { name: /^Pytanie 1$/ })[0]
  expect(heading.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  const third = screen.getByRole('button', { name: /3 · Kategoria 3/ })
  expect(first.compareDocumentPosition(third) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

test('shows no questions while the current step is not in a category', () => {
  setup('lobby')
  expect(screen.queryAllByRole('button', { name: /^Pytanie \d$/ })).toHaveLength(0)
})

test('shows the questions of the category from its own slide', () => {
  setup('c4')
  expect(screen.getAllByRole('button', { name: /^Pytanie \d$/ })).toHaveLength(5)
})

test('marks the current step', () => {
  setup('c2q3')
  const current = screen.getAllByRole('button', { name: /^Pytanie 3$/ })[0]
  expect(current.getAttribute('aria-current')).toBe('step')
  expect(screen.getAllByRole('button').filter((b) => b.getAttribute('aria-current'))).toHaveLength(1)
})

test('goes to the step that was clicked', async () => {
  const { onSelect } = setup('c2q3')
  await userEvent.click(screen.getByRole('button', { name: /^Pytanie 5$/ }))
  expect(onSelect).toHaveBeenCalledWith('c2q5')
})

test('colours the dot of the current step yellow and the others by their kind', () => {
  setup('c2q3')
  const dot = (button: HTMLElement) => (button.querySelector('span') as HTMLElement).style.background
  const current = screen.getAllByRole('button', { name: /^Pytanie 3$/ })[0]
  expect(dot(current)).toBe('rgb(251, 191, 36)')
  expect(dot(screen.getByRole('button', { name: /Ekran startowy/ }))).toBe('rgb(199, 210, 254)')
  expect(dot(screen.getByRole('button', { name: /Wyniki końcowe/ }))).toBe('rgb(21, 128, 61)')
})

test('rounds the items to 8 pixels', () => {
  setup('lobby')
  const item = screen.getByRole('button', { name: /Ekran startowy/ })
  expect(item.className).toContain('rounded-[8px]')
  expect(item.className).not.toContain('rounded-lg')
})

test('scrolls the current step into view', () => {
  setup('c2q3')
  expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
})

test('has a heading that says what the list is for', () => {
  setup('lobby')
  expect(screen.getByText('Wszystkie slajdy · kliknij, by przejść')).toBeTruthy()
})
