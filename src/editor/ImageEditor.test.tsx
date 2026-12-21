import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ imageUrl: vi.fn(), forgetImageUrl: vi.fn() }))

vi.mock('@/lib/supabase', () => ({ supabase: {} }))

vi.mock('./images', async () => {
  const actual = await vi.importActual<typeof import('./images')>('./images')
  return { ...actual, imageUrl: mocks.imageUrl, forgetImageUrl: mocks.forgetImageUrl }
})

import { ImageEditor } from './ImageEditor'
import { idleImage, type ImageStatus } from './image-status'
import { makeQuestion } from './test-helpers'
import type { Question } from './types'

function file(name: string, type = 'image/png') {
  return new File(['x'], name, { type })
}

const withImage = makeQuestion({
  media_type: 'image',
  image_path: 'u/q/x.png',
  image_name: 'kadr_01.jpg',
})

function setup(question: Question = makeQuestion({ media_type: 'image' }), status: ImageStatus = idleImage) {
  const onUpload = vi.fn()
  const view = render(<ImageEditor question={question} status={status} onUpload={onUpload} />)
  const show = (next: ImageStatus) =>
    view.rerender(<ImageEditor question={question} status={next} onUpload={onUpload} />)
  return { onUpload, show, ...view }
}

const input = () => screen.getByLabelText('Plik obrazu') as HTMLInputElement
const zone = () => screen.getByText(/Upuść obraz/).closest('div') as HTMLElement

function drop(target: HTMLElement, files: File[]) {
  return fireEvent.drop(target, { dataTransfer: { files } })
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.imageUrl.mockResolvedValue('https://signed/1')
})

test('shows the drop zone and the file types when there is no image yet', () => {
  setup()
  expect(screen.getByText('Upuść obraz tutaj')).toBeTruthy()
  expect(screen.getByText('JPG, PNG, GIF, WebP · do 10 MB')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Wybierz plik' })).toBeTruthy()
  expect(screen.queryByRole('img')).toBeNull()
})

test('shows the image with its file name and the replace hint', async () => {
  setup(withImage)
  expect(await screen.findByRole('img')).toBeTruthy()
  expect((screen.getByRole('img') as HTMLImageElement).src).toBe('https://signed/1')
  expect(screen.getByText('kadr_01.jpg')).toBeTruthy()
  expect(screen.getByText('Upuść obraz, aby podmienić')).toBeTruthy()
})

test('hands a dropped file to the page', async () => {
  const { onUpload } = setup()
  const dropped = file('kadr.png')
  await act(async () => {
    drop(zone(), [dropped])
  })
  expect(onUpload).toHaveBeenCalledWith(dropped)
})

test('replaces the picture when a file is dropped on it', async () => {
  const { onUpload } = setup(withImage)
  const dropped = file('nowy.png')
  const picture = await screen.findByRole('img')
  let notPrevented = true
  await act(async () => {
    notPrevented = drop(picture, [dropped])
  })
  expect(onUpload).toHaveBeenCalledWith(dropped)
  expect(notPrevented).toBe(false)
})

test('lets a file be dropped by cancelling the drag over the picture', async () => {
  setup(withImage)
  const picture = await screen.findByRole('img')
  expect(fireEvent.dragOver(picture)).toBe(false)
})

test('lets a file be dropped by cancelling the drag over the drop zone', () => {
  setup()
  expect(fireEvent.dragOver(zone())).toBe(false)
})

test('keeps the browser from opening a file dropped on the drop zone', () => {
  setup()
  expect(drop(zone(), [file('kadr.png')])).toBe(false)
})

test('hands a chosen file to the page', async () => {
  const { onUpload } = setup()
  const chosen = file('wybrany.png')
  await act(async () => {
    fireEvent.change(input(), { target: { files: [chosen] } })
  })
  expect(onUpload).toHaveBeenCalledWith(chosen)
})

test('opens the file picker from the button', () => {
  setup()
  const click = vi.spyOn(input(), 'click')
  fireEvent.click(screen.getByRole('button', { name: 'Wybierz plik' }))
  expect(click).toHaveBeenCalled()
})

test('announces that it is uploading while the page says so', () => {
  const { show } = setup(makeQuestion({ media_type: 'image' }))
  expect(screen.queryByRole('status')).toBeNull()
  show({ ...idleImage, uploading: true })
  expect(screen.getByRole('status').textContent).toBe('Wysyłanie…')
  show(idleImage)
  expect(screen.queryByRole('status')).toBeNull()
})

test.each([
  ['type', 'Ten plik nie jest obrazem JPG, PNG, GIF ani WebP.'],
  ['size', 'Obraz może mieć maksymalnie 10 MB.'],
  ['upload', 'Nie udało się wysłać obrazu. Spróbuj ponownie.'],
] as const)('shows the %s error from the page', (error, text) => {
  setup(makeQuestion({ media_type: 'image' }), { ...idleImage, error })
  expect(screen.getByRole('alert').textContent).toBe(text)
})

test('keeps the old image while showing an upload error', async () => {
  setup(withImage, { ...idleImage, error: 'upload' })
  expect((await screen.findByRole('img') as HTMLImageElement).src).toBe('https://signed/1')
  expect(screen.getByText('kadr_01.jpg')).toBeTruthy()
})

test('asks for a new signed url once when the image fails to load', async () => {
  mocks.imageUrl.mockResolvedValueOnce('https://signed/old').mockResolvedValueOnce('https://signed/new')
  setup(withImage)
  const image = (await screen.findByRole('img')) as HTMLImageElement
  await act(async () => {
    fireEvent.error(image)
  })
  expect(mocks.forgetImageUrl).toHaveBeenCalledWith('u/q/x.png')
  expect((screen.getByRole('img') as HTMLImageElement).src).toBe('https://signed/new')
  await act(async () => {
    fireEvent.error(screen.getByRole('img'))
  })
  expect(mocks.imageUrl).toHaveBeenCalledTimes(2)
})

test('retries again after an image loaded successfully', async () => {
  mocks.imageUrl
    .mockResolvedValueOnce('https://signed/a')
    .mockResolvedValueOnce('https://signed/b')
    .mockResolvedValueOnce('https://signed/c')
  setup(withImage)
  const first = await screen.findByRole('img')
  await act(async () => {
    fireEvent.error(first)
  })
  await act(async () => {
    fireEvent.load(screen.getByRole('img'))
  })
  await act(async () => {
    fireEvent.error(screen.getByRole('img'))
  })
  expect((screen.getByRole('img') as HTMLImageElement).src).toBe('https://signed/c')
})

test('loads the image again when the page reports a new version of the same path', async () => {
  mocks.imageUrl.mockResolvedValueOnce('https://signed/before').mockResolvedValueOnce('https://signed/after')
  const { show } = setup(withImage)
  await screen.findByRole('img')
  await act(async () => show({ ...idleImage, version: 1 }))
  expect((screen.getByRole('img') as HTMLImageElement).src).toBe('https://signed/after')
})
