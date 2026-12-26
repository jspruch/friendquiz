import type { ReactNode } from 'react'
import { useAutosavedValue } from './autosave'
import { SegmentedSwitch } from './SegmentedSwitch'
import type { Question, QuestionPatch } from './types'

type MediaType = Question['media_type']

const mediaOptions: { value: MediaType; label: string }[] = [
  { value: 'none', label: 'Brak' },
  { value: 'image', label: 'Obraz' },
  { value: 'youtube', label: 'YouTube' },
]

function MediaSwitch({
  questionId,
  value,
  onChange,
}: {
  questionId: string
  value: MediaType
  onChange: (patch: QuestionPatch) => Promise<void>
}) {
  const { value: selected, setValue: setSelected } = useAutosavedValue(
    `question:${questionId}:media_type`,
    value,
    (next) => onChange({ media_type: next }),
    { delayMs: 0 },
  )

  return (
    <SegmentedSwitch
      label="Rodzaj multimediów"
      options={mediaOptions}
      value={selected}
      onSelect={setSelected}
    />
  )
}

export function MediaSection({
  question,
  onChange,
  children,
}: {
  question: Question
  onChange: (patch: QuestionPatch) => Promise<void>
  children?: ReactNode
}) {
  return (
    <div
      className={`flex min-w-0 flex-col ${question.media_type === 'youtube' ? 'gap-2.5' : 'gap-2'}`}
    >
      <span className="text-[13px] font-semibold text-muted-foreground">Multimedia</span>
      <MediaSwitch questionId={question.id} value={question.media_type} onChange={onChange} />
      {children}
    </div>
  )
}
