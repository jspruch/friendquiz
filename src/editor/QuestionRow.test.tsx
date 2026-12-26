import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { QuestionRow } from './QuestionRow'

function setup(props: { number?: number; text: string; mediaType?: 'none' | 'image' | 'youtube' }) {
  const onEdit = vi.fn()
  render(
    <QuestionRow
      number={props.number ?? 3}
      text={props.text}
      mediaType={props.mediaType ?? 'none'}
      onEdit={onEdit}
    />,
  )
  return { onEdit }
}

test('shows the number, the text and a text-only tag', () => {
  setup({ text: 'Jak nazywa się wieżowiec w „Szklanej pułapce”?' })
  expect(screen.getByText('P3')).toBeTruthy()
  expect(screen.getByText('Jak nazywa się wieżowiec w „Szklanej pułapce”?')).toBeTruthy()
  expect(screen.getByText('Tylko tekst')).toBeTruthy()
})

test('shows a text of zero-width spaces as empty', () => {
  setup({ text: '\u200b \u00a0' })
  expect(screen.getByText('Puste – dodaj pytanie')).toBeTruthy()
})

test('tags image and YouTube questions', () => {
  setup({ text: 'Kto?', mediaType: 'image' })
  expect(screen.getByText('Obraz')).toBeTruthy()
})

test('tags a YouTube question', () => {
  setup({ text: 'Jaka piosenka?', mediaType: 'youtube' })
  expect(screen.getByText('YouTube')).toBeTruthy()
})

test('shows an empty question as empty', () => {
  setup({ text: '' })
  expect(screen.getByText('Puste – dodaj pytanie')).toBeTruthy()
  expect(screen.getByText('—')).toBeTruthy()
})

test('treats text of only spaces as empty', () => {
  setup({ text: '     ' })
  expect(screen.getByText('Puste – dodaj pytanie')).toBeTruthy()
  expect(screen.queryByText('Tylko tekst')).toBeNull()
})

test('treats text of only line breaks as empty', () => {
  setup({ text: '\n \r\n\t\n' })
  expect(screen.getByText('Puste – dodaj pytanie')).toBeTruthy()
})

test('shows a question with an image and no text as having no text, not as empty', () => {
  setup({ text: '  ', mediaType: 'image' })
  expect(screen.getByText('Bez treści')).toBeTruthy()
  expect(screen.queryByText('Puste – dodaj pytanie')).toBeNull()
  expect(screen.getByText('Obraz')).toBeTruthy()
})

test('shows a question with a clip and no text as having no text', () => {
  setup({ text: '', mediaType: 'youtube' })
  expect(screen.getByText('Bez treści')).toBeTruthy()
  expect(screen.getByText('YouTube')).toBeTruthy()
})

test('asks to edit the question', () => {
  const { onEdit } = setup({ text: 'Pytanie', number: 4 })
  fireEvent.click(screen.getByRole('button', { name: 'Edytuj pytanie 4' }))
  expect(onEdit).toHaveBeenCalledTimes(1)
})

test('lets long words wrap', () => {
  setup({ text: 'a'.repeat(300) })
  expect(screen.getByText('a'.repeat(300)).className).toContain('wrap-anywhere')
})
