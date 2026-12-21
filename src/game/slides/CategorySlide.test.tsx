import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { CategorySlide } from './CategorySlide'

test('shows the position, the name and the number of questions', () => {
  render(<CategorySlide quizName="Świąteczny Quiz 2026" position={3} name="Filmy świąteczne" />)
  expect(screen.getByText('Kategoria 3 z 9')).toBeTruthy()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Filmy świąteczne')
  expect(screen.getByText('5 pytań')).toBeTruthy()
  expect(screen.getByText('Świąteczny Quiz 2026')).toBeTruthy()
})

test('names an unnamed category by its position', () => {
  render(<CategorySlide quizName="Quiz" position={3} name="" />)
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Kategoria 3')
})

test('draws a progress bar of nine segments', () => {
  render(<CategorySlide quizName="Quiz" position={3} name="x" />)
  expect(screen.getByLabelText('Postęp kategorii').children.length).toBe(9)
})

test('colours finished segments, the current one and upcoming ones differently', () => {
  render(<CategorySlide quizName="Quiz" position={3} name="x" />)
  const segments = Array.from(screen.getByLabelText('Postęp kategorii').children) as HTMLElement[]
  expect(segments[0].style.backgroundColor).toContain('category-1')
  expect(segments[1].style.backgroundColor).toContain('category-2')
  expect(segments[2].style.backgroundColor).toBe('rgb(251, 191, 36)')
  expect(segments[3].style.backgroundColor).toBe('rgb(55, 48, 163)')
  expect(segments[8].style.backgroundColor).toBe('rgb(55, 48, 163)')
})

test('fills the slide with the colour of the category', () => {
  const { container } = render(<CategorySlide quizName="Quiz" position={3} name="x" />)
  expect((container.firstElementChild as HTMLElement).style.backgroundColor).toContain('category-3')
})

test('names the round the category belongs to', () => {
  const { rerender } = render(<CategorySlide quizName="Quiz" position={3} name="x" />)
  expect(screen.getByText('Runda 1')).toBeTruthy()
  rerender(<CategorySlide quizName="Quiz" position={4} name="x" />)
  expect(screen.getByText('Runda 2')).toBeTruthy()
  rerender(<CategorySlide quizName="Quiz" position={9} name="x" />)
  expect(screen.getByText('Runda 3')).toBeTruthy()
})

test('shows a 100-character single word in full', () => {
  const word = 'W'.repeat(100)
  render(<CategorySlide quizName="Quiz" position={1} name={word} />)
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(word)
})
