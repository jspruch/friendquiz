import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { QuestionRow } from './QuestionRow'

const images = vi.hoisted(() => ({
  imageUrl: vi.fn((path: string) => Promise.resolve(`https://signed/${path}`)),
  forgetImageUrl: vi.fn(),
}))

vi.mock('./images', () => images)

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

test('shows the number and the text of a text question with no tag', () => {
  setup({ text: 'Jak nazywa się wieżowiec w „Szklanej pułapce”?' })
  expect(screen.getByText('P3')).toBeTruthy()
  expect(screen.getByText('Jak nazywa się wieżowiec w „Szklanej pułapce”?')).toBeTruthy()
  expect(screen.queryByText('Tylko tekst')).toBeNull()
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

test('shows an empty question as empty, with no tag', () => {
  setup({ text: '' })
  expect(screen.getByText('Puste – dodaj pytanie')).toBeTruthy()
  expect(screen.queryByText('—')).toBeNull()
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

function media(props: Partial<Parameters<typeof QuestionRow>[0]>, phone = false) {
  render(
    <QuestionRow number={2} text="Pytanie" mediaType="none" onEdit={vi.fn()} phone={phone} {...props} />,
  )
}

test('shows a small preview of the picture instead of the Obraz tag', async () => {
  media({ mediaType: 'image', imagePath: 'u/q/1.png' })
  const preview = (await screen.findByRole('img', { name: 'Obraz' })) as HTMLImageElement
  expect(preview.getAttribute('src')).toBe('https://signed/u/q/1.png')
  expect(screen.queryByText('Obraz')).toBeNull()
})

test('shows the film thumbnail instead of the YouTube tag', () => {
  media({ mediaType: 'youtube', youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' })
  const preview = screen.getByRole('img', { name: 'YouTube' }) as HTMLImageElement
  expect(preview.getAttribute('src')).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg')
  expect(screen.queryByText('YouTube')).toBeNull()
})

test('keeps the tag while the chosen media has no file or link yet', () => {
  media({ mediaType: 'image' })
  expect(screen.getByText('Obraz')).toBeTruthy()
  expect(screen.queryByRole('img')).toBeNull()
})

test('shows no preview of a picture the row keeps after its media type went back to none', () => {
  media({ mediaType: 'none', imagePath: 'u/q/1.png' })
  expect(screen.queryByRole('img')).toBeNull()
  expect(screen.queryByText('Obraz')).toBeNull()
})

test('goes back to the tag when the picture cannot be shown, after one retry', async () => {
  media({ mediaType: 'image', imagePath: 'u/q/2.png' })
  fireEvent.error(await screen.findByRole('img', { name: 'Obraz' }))
  expect(images.forgetImageUrl).toHaveBeenCalledWith('u/q/2.png')
  fireEvent.error(await screen.findByRole('img', { name: 'Obraz' }))
  await waitFor(() => expect(screen.getByText('Obraz')).toBeTruthy())
  expect(screen.queryByRole('img')).toBeNull()
})

test('goes back to the tag when the film thumbnail cannot be shown', () => {
  media({ mediaType: 'youtube', youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' })
  fireEvent.error(screen.getByRole('img', { name: 'YouTube' }))
  expect(screen.getByText('YouTube')).toBeTruthy()
})

test('shows the preview on the phone row too', async () => {
  media({ mediaType: 'image', imagePath: 'u/q/1.png' }, true)
  expect(await screen.findByRole('img', { name: 'Obraz' })).toBeTruthy()
})
