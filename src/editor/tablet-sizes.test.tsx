import { render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))

vi.mock('./YouTubePreview', () => ({
  YouTubePreview: () => <div data-testid="preview" />,
}))

import { QuizNameField } from '@/quizzes/QuizNameField'
import { idleImage } from './image-status'
import { ImageEditor } from './ImageEditor'
import { MediaSection } from './MediaSection'
import { QuestionCard } from './QuestionCard'
import { QuestionRow } from './QuestionRow'
import { makeQuestion } from './test-helpers'
import { TieBreakerCard } from './TieBreakerCard'
import { YouTubeEditor } from './YouTubeEditor'

const change = vi.fn().mockResolvedValue(undefined)

function classesOf(element: HTMLElement) {
  return element.className.split(/\s+/)
}

function growsAtTabletWidth(element: HTMLElement) {
  return classesOf(element).filter((name) => name.startsWith('md:') && name !== 'md:text-base')
}

test('question card controls keep 44 px targets and 16 px text below 1280 px', () => {
  render(
    <QuestionCard
      question={makeQuestion()}
      number={1}
      canMoveUp
      canMoveDown
      onChange={change}
      onMove={vi.fn()}
      onClear={vi.fn()}
    />,
  )
  for (const name of ['Przesuń w górę', 'Przesuń w dół', 'Wyczyść pytanie']) {
    const classes = classesOf(screen.getByRole('button', { name }))
    expect(classes).toContain('size-11')
    expect(classes).toContain('xl:size-10')
  }
  for (const label of ['Treść pytania', 'Poprawna odpowiedź']) {
    const field = screen.getByLabelText(label)
    expect(growsAtTabletWidth(field)).toEqual([])
    expect(classesOf(field)).toContain('text-base')
    expect(classesOf(field)).toContain('xl:text-[15px]')
  }
})

test('the media switch keeps 44 px targets below 1280 px', () => {
  render(<MediaSection question={makeQuestion()} onChange={change} />)
  for (const radio of screen.getAllByRole('radio')) {
    expect(classesOf(radio)).toContain('min-h-11')
    expect(classesOf(radio)).toContain('xl:min-h-10')
    expect(growsAtTabletWidth(radio)).toEqual([])
  }
})

test('the file button keeps a 44 px target below 1280 px', () => {
  render(
    <ImageEditor question={makeQuestion({ media_type: 'image' })} status={idleImage} onUpload={vi.fn()} />,
  )
  const classes = classesOf(screen.getByRole('button', { name: 'Wybierz plik' }))
  expect(classes).toContain('min-h-11')
  expect(classes).toContain('xl:min-h-10')
  expect(classes).not.toContain('md:min-h-10')
})

test('YouTube fields keep 16 px text and 44 px height below 1280 px', () => {
  render(
    <YouTubeEditor
      question={makeQuestion({ media_type: 'youtube', youtube_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' })}
      onChange={change}
    />,
  )
  const link = screen.getByLabelText('Link do filmu na YouTube')
  expect(classesOf(link)).toContain('md:text-base')
  expect(classesOf(link)).toContain('xl:text-sm')
  expect(classesOf(link)).not.toContain('md:text-sm')
  for (const label of ['Start od', 'Koniec na']) {
    const field = screen.getByLabelText(label)
    expect(classesOf(field)).toContain('md:text-base')
    expect(classesOf(field)).toContain('xl:text-[15px]')
    expect(classesOf(field)).not.toContain('md:text-[15px]')
  }
  expect(classesOf(screen.getByRole('button', { name: 'Wczytaj' }))).toContain('min-h-11')
})

test('question rows keep a 44 px edit button below 1280 px', () => {
  render(<QuestionRow number={1} text="Tekst" mediaType="none" onEdit={vi.fn()} />)
  const classes = classesOf(screen.getByRole('button', { name: 'Edytuj pytanie 1' }))
  expect(classes).toContain('min-h-11')
  expect(classes).toContain('xl:min-h-10')
  expect(classes).not.toContain('min-h-10')
})

test('tie-breaker cards keep 16 px text below 1280 px', () => {
  render(<TieBreakerCard question={makeQuestion({ category_id: null })} number={1} onChange={change} />)
  for (const label of ['Treść pytania', 'Poprawna odpowiedź (liczba)']) {
    const field = screen.getByLabelText(label)
    expect(growsAtTabletWidth(field)).toEqual([])
    expect(classesOf(field)).toContain('xl:text-[15px]')
  }
})

test('the quiz name field keeps a 44 px height below 1280 px', () => {
  render(<QuizNameField id="z1" name="Quiz" onSave={vi.fn().mockResolvedValue(undefined)} />)
  const classes = classesOf(screen.getByLabelText('Nazwa quizu'))
  expect(classes).toContain('h-11')
  expect(classes).toContain('xl:h-[42px]')
  expect(classes).not.toContain('h-[42px]')
})
