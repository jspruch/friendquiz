import type { KeyboardEvent, ReactNode } from 'react'
import { useAutosavedValue } from './autosave'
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

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const step =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0
    if (step === 0) return
    event.preventDefault()
    const index = mediaOptions.findIndex((option) => option.value === selected)
    const next = mediaOptions[(index + step + mediaOptions.length) % mediaOptions.length]
    setSelected(next.value)
    const buttons = event.currentTarget.parentElement?.querySelectorAll('button')
    buttons?.[mediaOptions.indexOf(next)]?.focus()
  }

  return (
    <div
      role="radiogroup"
      aria-label="Rodzaj multimediów"
      className="inline-flex self-start overflow-hidden rounded-[10px] border border-input"
    >
      {mediaOptions.map((option) => {
        const checked = option.value === selected
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            onClick={() => setSelected(option.value)}
            onKeyDown={onKeyDown}
            className={`min-h-11 cursor-pointer md:min-h-10 border-0 px-4 text-sm ${
              checked
                ? 'bg-primary font-semibold text-white'
                : 'bg-card font-normal text-secondary-foreground'
            }`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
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
