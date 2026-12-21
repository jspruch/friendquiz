import { beforeEach, expect, test, vi } from 'vitest'
import { makeQuestion } from './test-helpers'

const mocks = vi.hoisted(() => ({
  upload: vi.fn(),
  remove: vi.fn(),
  createSignedUrl: vi.fn(),
  updateQuestion: vi.fn(),
}))

vi.mock('@/lib/supabase', () => ({
  supabase: {
    storage: {
      from: () => ({
        upload: mocks.upload,
        remove: mocks.remove,
        createSignedUrl: mocks.createSignedUrl,
      }),
    },
  },
}))

vi.mock('./editor-data', () => ({ updateQuestion: mocks.updateQuestion }))

import { checkImage, forgetImageUrl, imageUrl, uploadImage } from './images'

const OWNER = '0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a'
const QUIZ = '11111111-1111-4111-8111-111111111111'
const QUESTION = '22222222-2222-4222-8222-222222222222'

function file(name: string, type: string, size = 100) {
  const result = new File(['x'], name, { type })
  Object.defineProperty(result, 'size', { value: size })
  return result
}

function question(overrides = {}) {
  return makeQuestion({ id: QUESTION, ...overrides })
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.upload.mockResolvedValue({ data: {}, error: null })
  mocks.remove.mockResolvedValue({ data: [], error: null })
  mocks.updateQuestion.mockImplementation(async (_id: string, patch: object) => ({
    ...question(),
    ...patch,
  }))
})

test('refuses a file whose type is not an allowed image before uploading', async () => {
  await expect(
    uploadImage(OWNER, QUIZ, question(), file('film.png', 'application/pdf')),
  ).rejects.toMatchObject({ code: 'type' })
  expect(mocks.upload).not.toHaveBeenCalled()
  expect(mocks.updateQuestion).not.toHaveBeenCalled()
})

test('refuses an image that is larger than 10 MB before uploading', async () => {
  await expect(
    uploadImage(OWNER, QUIZ, question(), file('duzy.png', 'image/png', 10 * 1024 * 1024 + 1)),
  ).rejects.toMatchObject({ code: 'size' })
  expect(mocks.upload).not.toHaveBeenCalled()
})

test('accepts an image of exactly 10 MB', () => {
  expect(() => checkImage(file('rowno.png', 'image/png', 10 * 1024 * 1024))).not.toThrow()
})

test('judges the file by its type and not by its name', () => {
  expect(() => checkImage(file('zdjecie.txt', 'image/png'))).not.toThrow()
  expect(() => checkImage(file('zdjecie.png', 'text/plain'))).toThrow()
})

test('uploads to the owner, quiz and question path with a jpg extension for image/jpeg', async () => {
  await uploadImage(OWNER, QUIZ, question(), file('kadr.jpeg', 'image/jpeg'))
  expect(mocks.upload).toHaveBeenCalledWith(
    `${OWNER}/${QUIZ}/${QUESTION}.jpg`,
    expect.any(File),
    { upsert: true, contentType: 'image/jpeg' },
  )
})

test.each([
  ['image/png', 'png'],
  ['image/gif', 'gif'],
  ['image/webp', 'webp'],
])('maps %s to the %s extension', async (type, extension) => {
  await uploadImage(OWNER, QUIZ, question(), file('a', type))
  expect(mocks.upload.mock.calls[0][0]).toBe(`${OWNER}/${QUIZ}/${QUESTION}.${extension}`)
})

test('saves the path, the file name and the image media type after uploading', async () => {
  const saved = await uploadImage(OWNER, QUIZ, question(), file('kadr_01.jpg', 'image/jpeg'))
  expect(mocks.updateQuestion).toHaveBeenCalledWith(QUESTION, {
    media_type: 'image',
    image_path: `${OWNER}/${QUIZ}/${QUESTION}.jpg`,
    image_name: 'kadr_01.jpg',
  })
  expect(saved.image_name).toBe('kadr_01.jpg')
})

test('cuts a very long file name to 200 characters', async () => {
  await uploadImage(OWNER, QUIZ, question(), file(`${'a'.repeat(300)}.png`, 'image/png'))
  expect(mocks.updateQuestion.mock.calls[0][1].image_name).toHaveLength(200)
})

test('uploads before it saves the row', async () => {
  const order: string[] = []
  mocks.upload.mockImplementation(async () => {
    order.push('upload')
    return { data: {}, error: null }
  })
  mocks.updateQuestion.mockImplementation(async () => {
    order.push('save')
    return question()
  })
  await uploadImage(OWNER, QUIZ, question(), file('a', 'image/png'))
  expect(order).toEqual(['upload', 'save'])
})

test('removes the old file when the extension changed', async () => {
  const old = `${OWNER}/${QUIZ}/${QUESTION}.png`
  await uploadImage(OWNER, QUIZ, question({ image_path: old }), file('a', 'image/jpeg'))
  expect(mocks.remove).toHaveBeenCalledWith([old])
})

test('keeps the file when the path stays the same', async () => {
  const same = `${OWNER}/${QUIZ}/${QUESTION}.png`
  await uploadImage(OWNER, QUIZ, question({ image_path: same }), file('a', 'image/png'))
  expect(mocks.remove).not.toHaveBeenCalled()
})

function refusal() {
  return Object.assign(new Error('violates check constraint'), { code: '23514' })
}

test('removes only the new file and keeps the old one when the server refuses the row', async () => {
  mocks.updateQuestion.mockRejectedValue(refusal())
  const old = `${OWNER}/${QUIZ}/${QUESTION}.png`
  await expect(
    uploadImage(OWNER, QUIZ, question({ image_path: old }), file('a', 'image/jpeg')),
  ).rejects.toThrow('violates check constraint')
  expect(mocks.remove).toHaveBeenCalledTimes(1)
  expect(mocks.remove).toHaveBeenCalledWith([`${OWNER}/${QUIZ}/${QUESTION}.jpg`])
})

test('keeps the new file when the answer to the row save is lost', async () => {
  mocks.updateQuestion.mockRejectedValue(Object.assign(new Error('FetchError: offline'), { code: '' }))
  await expect(
    uploadImage(OWNER, QUIZ, question(), file('a', 'image/png')),
  ).rejects.toThrow('FetchError: offline')
  expect(mocks.remove).not.toHaveBeenCalled()
})

test('keeps the new file when saving fails but the row already points to its path', async () => {
  mocks.updateQuestion.mockRejectedValue(refusal())
  const same = `${OWNER}/${QUIZ}/${QUESTION}.png`
  await expect(
    uploadImage(OWNER, QUIZ, question({ image_path: same }), file('a', 'image/png')),
  ).rejects.toThrow('violates check constraint')
  expect(mocks.remove).not.toHaveBeenCalled()
})

test('asks whether the upload is still wanted after the file is uploaded and before the row is saved', async () => {
  const order: string[] = []
  mocks.upload.mockImplementation(async () => {
    order.push('upload')
    return { data: {}, error: null }
  })
  mocks.updateQuestion.mockImplementation(async () => {
    order.push('save')
    return question()
  })
  await uploadImage(OWNER, QUIZ, question(), file('a', 'image/png'), () => {
    order.push('ask')
    return true
  })
  expect(order).toEqual(['upload', 'ask', 'save'])
})

test('saves nothing and removes the new file when the upload is no longer wanted', async () => {
  const saved = await uploadImage(OWNER, QUIZ, question(), file('a', 'image/png'), () => false)
  expect(saved).toBeNull()
  expect(mocks.updateQuestion).not.toHaveBeenCalled()
  expect(mocks.remove).toHaveBeenCalledWith([`${OWNER}/${QUIZ}/${QUESTION}.png`])
})

test('keeps the file of the current picture when an unwanted upload went to the same path', async () => {
  const same = `${OWNER}/${QUIZ}/${QUESTION}.png`
  await uploadImage(OWNER, QUIZ, question({ image_path: same }), file('a', 'image/png'), () => false)
  expect(mocks.remove).not.toHaveBeenCalled()
})

test('removes the new file and not the old one when an unwanted upload went to a new path', async () => {
  const old = `${OWNER}/${QUIZ}/${QUESTION}.png`
  await uploadImage(OWNER, QUIZ, question({ image_path: old }), file('a', 'image/jpeg'), () => false)
  expect(mocks.remove).toHaveBeenCalledTimes(1)
  expect(mocks.remove).toHaveBeenCalledWith([`${OWNER}/${QUIZ}/${QUESTION}.jpg`])
})

test('keeps the old image and saves nothing when the upload fails', async () => {
  mocks.upload.mockResolvedValue({ data: null, error: new Error('network') })
  await expect(
    uploadImage(OWNER, QUIZ, question({ image_path: 'x' }), file('a', 'image/png')),
  ).rejects.toThrow('network')
  expect(mocks.updateQuestion).not.toHaveBeenCalled()
  expect(mocks.remove).not.toHaveBeenCalled()
})

test('still returns the saved row when removing the old file fails', async () => {
  mocks.remove.mockRejectedValue(new Error('gone'))
  const old = `${OWNER}/${QUIZ}/${QUESTION}.png`
  const saved = await uploadImage(OWNER, QUIZ, question({ image_path: old }), file('a', 'image/jpeg'))
  expect(saved.image_path).toBe(`${OWNER}/${QUIZ}/${QUESTION}.jpg`)
})

test('does not remove an old path that belongs to another folder', async () => {
  await uploadImage(OWNER, QUIZ, question({ image_path: 'other/x/y.png' }), file('a', 'image/jpeg'))
  expect(mocks.remove).not.toHaveBeenCalled()
})

test('asks for a signed url valid for one hour', async () => {
  mocks.createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://s/1' }, error: null })
  expect(await imageUrl('a/b/c.png')).toBe('https://s/1')
  expect(mocks.createSignedUrl).toHaveBeenCalledWith('a/b/c.png', 3600)
})

test('reuses the signed url of the same path', async () => {
  mocks.createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://s/2' }, error: null })
  await imageUrl('cache/same.png')
  await imageUrl('cache/same.png')
  expect(mocks.createSignedUrl).toHaveBeenCalledTimes(1)
})

test('asks again after the signed url of a path was forgotten', async () => {
  mocks.createSignedUrl
    .mockResolvedValueOnce({ data: { signedUrl: 'https://s/old' }, error: null })
    .mockResolvedValueOnce({ data: { signedUrl: 'https://s/new' }, error: null })
  expect(await imageUrl('forget/me.png')).toBe('https://s/old')
  forgetImageUrl('forget/me.png')
  expect(await imageUrl('forget/me.png')).toBe('https://s/new')
})

test('drops the cached signed url of a path after uploading to it', async () => {
  const path = `${OWNER}/${QUIZ}/${QUESTION}.png`
  mocks.createSignedUrl
    .mockResolvedValueOnce({ data: { signedUrl: 'https://s/before' }, error: null })
    .mockResolvedValueOnce({ data: { signedUrl: 'https://s/after' }, error: null })
  expect(await imageUrl(path)).toBe('https://s/before')
  await uploadImage(OWNER, QUIZ, question({ image_path: path }), file('a', 'image/png'))
  expect(await imageUrl(path)).toBe('https://s/after')
})

test('does not cache a failed signed url request', async () => {
  mocks.createSignedUrl
    .mockResolvedValueOnce({ data: null, error: new Error('nope') })
    .mockResolvedValueOnce({ data: { signedUrl: 'https://s/ok' }, error: null })
  await expect(imageUrl('fail/first.png')).rejects.toThrow('nope')
  expect(await imageUrl('fail/first.png')).toBe('https://s/ok')
})
