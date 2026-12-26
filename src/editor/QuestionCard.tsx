import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAutosavedValue } from './autosave'
import { isBlank } from './blank'
import { ChoiceOptions } from './ChoiceOptions'
import { clearButtonId } from './clear-button-id'
import { GrowingTextarea } from './GrowingTextarea'
import { MediaSection } from './MediaSection'
import { mediaTag } from './media-tag'
import { SegmentedSwitch } from './SegmentedSwitch'
import type { Question, QuestionPatch } from './types'
import { useAutosavedText } from './useAutosavedText'

const typeOptions: { value: Question['question_type']; label: string }[] = [
  { value: 'open', label: 'Otwarte' },
  { value: 'choice', label: 'A/B/C' },
]

const moveButtonClass =
  'flex-none rounded-[8px] border-border bg-card p-0 text-[13.333px] font-normal text-secondary-foreground'

export function QuestionCard({
  question,
  number,
  canMoveUp,
  canMoveDown,
  onChange,
  onMove,
  onClear,
  onCollapse,
  media,
  focusText = false,
  phone = false,
}: {
  onCollapse?: () => void
  question: Question
  number: number
  canMoveUp: boolean
  canMoveDown: boolean
  onChange: (patch: QuestionPatch) => Promise<void>
  onMove: (direction: 'up' | 'down') => void
  onClear: () => void
  media?: ReactNode
  focusText?: boolean
  phone?: boolean
}) {
  const text = useAutosavedText(`question:${question.id}:text`, question.text, (value) =>
    onChange({ text: value }),
  )
  const answer = useAutosavedText(`question:${question.id}:answer`, question.answer, (value) =>
    onChange({ answer: value }),
  )

  const questionType = useAutosavedValue(
    `question:${question.id}:question_type`,
    question.question_type,
    (value) => onChange({ question_type: value }),
    { delayMs: 0 },
  )

  const tag = mediaTag(question.media_type, isBlank(text.value))
  const buttonSize = phone ? 'size-11' : 'size-11 xl:size-10'
  const labelClass = phone
    ? 'flex flex-col gap-1 text-xs font-normal text-muted-foreground'
    : 'flex flex-col gap-1.5 text-[13px] font-semibold text-muted-foreground'

  return (
    <section
      className={
        phone
          ? 'flex flex-col gap-2.5 rounded-[14px] border-2 border-primary bg-card p-3.5'
          : 'flex flex-col gap-3.5 rounded-[14px] border border-border bg-card p-5 focus-within:border-primary focus-within:shadow-[0_0_0_1px_var(--primary)]'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={`m-0 font-bold ${phone ? 'text-[15px]' : 'text-base'}`}>
          Pytanie {number}
        </h2>
        <div className="flex items-center gap-1">
          {phone && question.media_type !== 'none' && (
            <span
              className={`mr-1 rounded-[999px] px-2 py-[3px] text-[11px] font-semibold ${tag.className}`}
            >
              {tag.label}
            </span>
          )}
          {onCollapse && (
            <Button
              type="button"
              variant="outline"
              aria-label="Zwiń pytanie"
              onClick={onCollapse}
              className={`${buttonSize} ${moveButtonClass}`}
            >
              −
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            aria-label="Przesuń w górę"
            disabled={!canMoveUp}
            onClick={() => onMove('up')}
            className={`${buttonSize} ${moveButtonClass}`}
          >
            ↑
          </Button>
          <Button
            type="button"
            variant="outline"
            aria-label="Przesuń w dół"
            disabled={!canMoveDown}
            onClick={() => onMove('down')}
            className={`${buttonSize} ${moveButtonClass}`}
          >
            ↓
          </Button>
          <Button
            type="button"
            variant="outline"
            id={clearButtonId(question.id)}
            aria-label="Wyczyść pytanie"
            onClick={onClear}
            className={`${buttonSize} flex-none rounded-[8px] border-[#FECACA] bg-card p-0 text-[13.333px] font-normal text-[#B91C1C] hover:text-[#B91C1C]`}
          >
            ✕
          </Button>
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <span className="text-[13px] font-semibold text-muted-foreground">Typ pytania</span>
        <SegmentedSwitch
          label="Typ pytania"
          options={typeOptions}
          value={questionType.value}
          onSelect={questionType.setValue}
        />
      </div>
      <label className={labelClass}>
        Treść pytania
        <GrowingTextarea
          rows={2}
          autoFocus={focusText}
          {...text}
          className={`rounded-[10px] leading-[19px] border border-input bg-card text-base font-normal text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 xl:text-[15px] ${phone ? 'px-3 py-2.5' : 'px-3.5 py-3'}`}
        />
      </label>
      {questionType.value === 'choice' ? (
        <ChoiceOptions question={question} onChange={onChange} labelClass={labelClass} phone={phone} />
      ) : (
        <label className={labelClass}>
          Poprawna odpowiedź
          <Input
            type="text"
            maxLength={200}
            {...answer}
            className={`h-[46px] rounded-[10px] border-[#86EFAC] bg-[#F0FDF4] text-base font-normal text-foreground md:text-base xl:text-[15px] ${phone ? 'px-3': 'px-3.5'}`}
          />
        </label>
      )}
      <MediaSection question={question} onChange={onChange}>
        {media}
      </MediaSection>
    </section>
  )
}
