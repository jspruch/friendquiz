import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ imageUrl: vi.fn(), forgetImageUrl: vi.fn() }))

vi.mock('@/lib/supabase', () => ({ supabase: {} }))

vi.mock('./images', async () => {
  const actual = await vi.importActual<typeof import('./images')>('./images')
  return { ...actual, imageUrl: mocks.imageUrl, forgetImageUrl: mocks.forgetImageUrl }
})

import { ImageEditor } from './ImageEditor'
import { makeQuestion } from './test-helpers'
import type { Question } from './types'

function file(name: string, type = 'image/png', size = 100) {
  const result = new File(['x'], name, { type })
  Object.defineProperty(result, 'size', { value: size })
  return result
}

function deferred() {
  let resolve!: () => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<void>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

const withImage = makeQuestion({
  media_type: 'image',
  image_path: 'u/q/x.png',
  image_name: 'kadr_01.jpg',
})

function setup(question: Question = makeQuestion({ media_type: 'image' }), onUpload?: (file: File) => Promise<void>) {
  const handler = onUpload ?? vi.fn().mockResolvedValue(undefined)
  const view = render(<ImageEditor question={question} onUpload={handler} />)
  return { onUpload: handler as ReturnType<typeof vi.fn>, ...view }
}

const input = () => screen.getByLabelText('Plik obrazu') as HTMLInputElement
const zone = () => screen.getByText(/Upuść obraz/).closest('div') as HTMLElement

function drop(target: HTMLElement, files: File[]) {
  fireEvent.drop(target, { dataTransfer: { files } })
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

test('uploads a dropped file', async () => {
  const { onUpload } = setup()
  const dropped = file('kadr.png')
  await act(async () => drop(zone(), [dropped]))
  expect(onUpload).toHaveBeenCalledWith(dropped)
})

test('uploads a chosen file', async () => {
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

test('shows that it is uploading until the upload finishes', async () => {
  const pending = deferred()
  setup(makeQuestion({ media_type: 'image' }), () => pending.promise)
  await act(async () => drop(zone(), [file('a.png')]))
  expect(screen.getByText('Wysyłanie…')).toBeTruthy()
  await act(async () => pending.resolve())
  expect(screen.queryByText('Wysyłanie…')).toBeNull()
})

test('refuses a file that is not an image without uploading', async () => {
  const { onUpload } = setup()
  await act(async () => drop(zone(), [file('a.pdf', 'application/pdf')]))
  expect(onUpload).not.toHaveBeenCalled()
  expect(screen.getByRole('alert').textContent).toBe(
    'Ten plik nie jest obrazem JPG, PNG, GIF ani WebP.',
  )
})

test('refuses an image over 10 MB without uploading', async () => {
  const { onUpload } = setup()
  await act(async () => drop(zone(), [file('duzy.png', 'image/png', 10 * 1024 * 1024 + 1)]))
  expect(onUpload).not.toHaveBeenCalled()
  expect(screen.getByRole('alert').textContent).toBe('Obraz może mieć maksymalnie 10 MB.')
})

test('shows the error and keeps the old image when the upload fails', async () => {
  setup(withImage, vi.fn().mockRejectedValue(new Error('network')))
  await screen.findByRole('img')
  await act(async () => drop(zone(), [file('a.png')]))
  expect(screen.getByRole('alert').textContent).toBe(
    'Nie udało się wysłać obrazu. Spróbuj ponownie.',
  )
  expect((screen.getByRole('img') as HTMLImageElement).src).toBe('https://signed/1')
  expect(screen.getByText('kadr_01.jpg')).toBeTruthy()
})

test('clears the error when the next upload starts', async () => {
  const onUpload = vi.fn().mockRejectedValueOnce(new Error('network')).mockResolvedValue(undefined)
  setup(makeQuestion({ media_type: 'image' }), onUpload)
  await act(async () => drop(zone(), [file('a.png')]))
  expect(screen.getByRole('alert')).toBeTruthy()
  await act(async () => drop(zone(), [file('b.png')]))
  expect(screen.queryByRole('alert')).toBeNull()
})

test('shows only the result of the latest of two quick uploads', async () => {
  const first = deferred()
  const second = deferred()
  const onUpload = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
  setup(makeQuestion({ media_type: 'image' }), onUpload)
  const target = zone()
  await act(async () => drop(target, [file('a.png')]))
  await act(async () => drop(target, [file('b.png')]))
  await act(async () => first.reject(new Error('late failure')))
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByText('Wysyłanie…')).toBeTruthy()
  await act(async () => second.resolve())
  expect(screen.queryByText('Wysyłanie…')).toBeNull()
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

test('loads the image again after a successful upload to the same path', async () => {
  mocks.imageUrl.mockResolvedValueOnce('https://signed/before').mockResolvedValueOnce('https://signed/after')
  setup(withImage)
  await screen.findByRole('img')
  await act(async () => drop(zone(), [file('a.png')]))
  expect((screen.getByRole('img') as HTMLImageElement).src).toBe('https://signed/after')
})
