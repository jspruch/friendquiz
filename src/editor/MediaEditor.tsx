import { ImageEditor } from './ImageEditor'
import type { ImageStatus } from './image-status'
import type { Question, QuestionPatch } from './types'
import { YouTubeEditor } from './YouTubeEditor'

export function MediaEditor({
  question,
  image,
  onChange,
  onUpload,
}: {
  question: Question
  image: ImageStatus
  onChange: (patch: QuestionPatch) => Promise<void>
  onUpload: (file: File) => void
}) {
  if (question.media_type === 'image') {
    return <ImageEditor question={question} status={image} onUpload={onUpload} />
  }
  if (question.media_type === 'youtube') return <YouTubeEditor question={question} onChange={onChange} />
  return null
}
