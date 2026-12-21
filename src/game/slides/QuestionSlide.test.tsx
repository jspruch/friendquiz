import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { QuestionSlide } from './QuestionSlide'

function textQuestion(overrides: Partial<Parameters<typeof QuestionSlide>[0]> = {}) {
  return (
    <QuestionSlide
      categoryPosition={3}
      categoryName="Filmy świąteczne"
      number={3}
      text="Jak nazywa się wieżowiec w „Szklanej pułapce”?"
      media={null}
      {...overrides}
    />
  )
}

function imageQuestion(overrides: Partial<Parameters<typeof QuestionSlide>[0]> = {}) {
  return textQuestion({
    number: 1,
    text: 'Z jakiego filmu pochodzi ten kadr?',
    media: { type: 'image', url: 'https://example.test/kadr.png' },
    ...overrides,
  })
}

test('shows the header with the category and the question number', () => {
  render(textQuestion())
  expect(screen.getByText('Kategoria 3 / 9')).toBeTruthy()
  expect(screen.getByText('Filmy świąteczne')).toBeTruthy()
  const current = screen.getByText('3', { selector: 'strong' })
  expect(current.parentElement?.textContent).toBe('Pytanie 3 / 5')
})

test('names an unnamed category by its position', () => {
  render(textQuestion({ categoryName: '' }))
  expect(screen.getByText('Kategoria 3')).toBeTruthy()
})

test('shows five dots for the questions of the category', () => {
  render(textQuestion())
  const dots = screen.getByLabelText('Postęp pytań')
  expect(dots.children.length).toBe(5)
  const colors = Array.from(dots.children).map((dot) => (dot as HTMLElement).style.backgroundColor)
  expect(colors).toEqual([
    'rgb(165, 180, 252)',
    'rgb(165, 180, 252)',
    'rgb(251, 191, 36)',
    'rgb(55, 48, 163)',
    'rgb(55, 48, 163)',
  ])
})

test('shows a big number and the question without media', () => {
  render(textQuestion())
  expect(screen.getAllByText('3').length).toBe(2)
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
    'Jak nazywa się wieżowiec w „Szklanej pułapce”?',
  )
})

test('ends the text layout with a bar in the colour of the category', () => {
  const { container } = render(textQuestion())
  const bar = (container.firstElementChild as HTMLElement).lastElementChild as HTMLElement
  expect(bar.style.backgroundColor).toContain('category-3')
})

test('shows a 500-character question in full', () => {
  const long = 'słowo '.repeat(83).trim()
  render(textQuestion({ text: long }))
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(long)
})

test('shows a 100-character single word in full', () => {
  const word = 'W'.repeat(100)
  render(textQuestion({ text: word }))
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(word)
})

test('puts the number in front of the question on the image layout', () => {
  render(imageQuestion())
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
    '1. Z jakiego filmu pochodzi ten kadr?',
  )
})

test('contains the whole image inside the frame', () => {
  render(imageQuestion())
  const image = document.querySelector('img') as HTMLImageElement
  expect(image.getAttribute('src')).toBe('https://example.test/kadr.png')
  expect(image.className).toContain('object-contain')
})

test('has no bottom bar on the image layout', () => {
  const { container } = render(imageQuestion())
  const last = (container.firstElementChild as HTMLElement).lastElementChild as HTMLElement
  expect(last.style.backgroundColor).not.toContain('category-3')
})

test('keeps the frame empty while the image loads', () => {
  render(imageQuestion())
  const image = document.querySelector('img') as HTMLImageElement
  expect(image.className).toContain('invisible')
  expect(screen.queryByText('Nie udało się pokazać obrazu.')).toBeNull()
})

test('shows the image once it has loaded', () => {
  render(imageQuestion())
  const image = document.querySelector('img') as HTMLImageElement
  fireEvent.load(image)
  expect(image.className).not.toContain('invisible')
})

test('says so in the frame when the image fails and keeps the question readable', () => {
  render(imageQuestion())
  fireEvent.error(document.querySelector('img') as HTMLImageElement)
  expect(screen.getByText('Nie udało się pokazać obrazu.')).toBeTruthy()
  expect(document.querySelector('img')).toBeNull()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Z jakiego filmu')
})

test('starts again with an empty frame when the image changes', () => {
  const { rerender } = render(imageQuestion())
  fireEvent.error(document.querySelector('img') as HTMLImageElement)
  rerender(imageQuestion({ media: { type: 'image', url: 'https://example.test/inny.png' } }))
  expect(screen.queryByText('Nie udało się pokazać obrazu.')).toBeNull()
  expect(document.querySelector('img')).not.toBeNull()
})

test('keeps a 500-character question readable next to an image', () => {
  const long = 'słowo '.repeat(83).trim()
  render(imageQuestion({ text: long }))
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(`1. ${long}`)
})

