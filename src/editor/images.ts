import { supabase } from '@/lib/supabase'
import { updateQuestion } from './editor-data'
import type { Question } from './types'

const BUCKET = 'quiz-media'
const MAX_BYTES = 10 * 1024 * 1024
const MAX_NAME_LENGTH = 200
const URL_SECONDS = 3600
const URL_REUSE_MS = 50 * 60 * 1000

const extensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
}

export class ImageError extends Error {
  code: 'type' | 'size'

  constructor(code: 'type' | 'size') {
    super(code === 'type' ? 'The file is not an allowed image' : 'The image is too large')
    this.code = code
  }
}

export function checkImage(file: File): string {
  const extension = extensions[file.type]
  if (!extension) throw new ImageError('type')
  if (file.size > MAX_BYTES) throw new ImageError('size')
  return extension
}

const urls = new Map<string, { url: Promise<string>; at: number }>()

export function forgetImageUrl(path: string) {
  urls.delete(path)
}

export function imageUrl(path: string): Promise<string> {
  const cached = urls.get(path)
  if (cached && Date.now() - cached.at < URL_REUSE_MS) return cached.url
  const entry = {
    at: Date.now(),
    url: (async () => {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, URL_SECONDS)
      if (error) throw error
      return data.signedUrl
    })(),
  }
  urls.set(path, entry)
  entry.url.catch(() => {
    if (urls.get(path) === entry) urls.delete(path)
  })
  return entry.url
}

async function removeFile(path: string) {
  try {
    await supabase.storage.from(BUCKET).remove([path])
  } catch {
    return
  }
}

function serverRefused(failure: unknown): boolean {
  if (typeof failure !== 'object' || failure === null || !('code' in failure)) return false
  return typeof failure.code === 'string' && failure.code !== ''
}

export async function uploadImage(
  ownerId: string,
  quizId: string,
  question: Question,
  file: File,
): Promise<Question>
export async function uploadImage(
  ownerId: string,
  quizId: string,
  question: Question,
  file: File,
  beforeSave: () => boolean,
): Promise<Question | null>
export async function uploadImage(
  ownerId: string,
  quizId: string,
  question: Question,
  file: File,
  beforeSave?: () => boolean,
): Promise<Question | null> {
  const extension = checkImage(file)
  const path = `${ownerId}/${quizId}/${question.id}.${extension}`
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { upsert: true, contentType: file.type })
  if (error) throw error
  forgetImageUrl(path)
  if (beforeSave && !beforeSave()) {
    if (question.image_path !== path) await removeFile(path)
    return null
  }
  let saved: Question
  try {
    saved = await updateQuestion(question.id, {
      media_type: 'image',
      image_path: path,
      image_name: file.name.slice(0, MAX_NAME_LENGTH),
    })
  } catch (failure) {
    if (serverRefused(failure) && question.image_path !== path) await removeFile(path)
    throw failure
  }
  const old = question.image_path
  if (old && old !== path && old.startsWith(`${ownerId}/`)) await removeFile(old)
  return saved
}
