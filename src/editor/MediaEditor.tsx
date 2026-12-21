import { ImageEditor } from './ImageEditor'
import type { Question, QuestionPatch } from './types'
import { YouTubeEditor } from './YouTubeEditor'

export function MediaEditor({
  question,
  onChange,
  onUpload,
}: {
  question: Question
  onChange: (patch: QuestionPatch) => Promise<void>
  onUpload: (file: File) => Promise<void>
}) {
  if (question.media_type === 'image') return <ImageEditor question={question} onUpload={onUpload} />
  if (question.media_type === 'youtube') return <YouTubeEditor question={question} onChange={onChange} />
  return null
}
