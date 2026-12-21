import { ImageEditor } from './ImageEditor'
import type { Question, QuestionPatch } from './types'

export function MediaEditor({
  question,
  onUpload,
}: {
  question: Question
  onChange: (patch: QuestionPatch) => Promise<void>
  onUpload: (file: File) => Promise<void>
}) {
  if (question.media_type === 'image') return <ImageEditor question={question} onUpload={onUpload} />
  return null
}
