import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { clearButtonId } from './clear-button-id'
import { MediaSection } from './MediaSection'
import type { Question, QuestionPatch } from './types'
import { useAutosavedText } from './useAutosavedText'

const moveButtonClass =
  'size-10 flex-none rounded-[8px] border-border bg-card p-0 text-[13.333px] font-normal text-secondary-foreground'

export function QuestionCard({
  question,
  number,
  canMoveUp,
  canMoveDown,
  onChange,
  onMove,
  onClear,
  media,
  focusText = false,
}: {
  question: Question
  number: number
  canMoveUp: boolean
  canMoveDown: boolean
  onChange: (patch: QuestionPatch) => Promise<void>
  onMove: (direction: 'up' | 'down') => void
  onClear: () => void
  media?: ReactNode
  focusText?: boolean
}) {
  const text = useAutosavedText(`question:${question.id}:text`, question.text, (value) =>
    onChange({ text: value }),
  )
  const answer = useAutosavedText(`question:${question.id}:answer`, question.answer, (value) =>
    onChange({ answer: value }),
  )

  return (
    <section className="flex flex-col gap-3.5 rounded-[14px] border border-border bg-card p-5 focus-within:border-primary focus-within:shadow-[0_0_0_1px_var(--primary)]">
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 text-base font-bold">Pytanie {number}</h2>
        <div className="flex gap-1">
          <Button
            type="button"
            variant="outline"
            aria-label="Przesuń w górę"
            disabled={!canMoveUp}
            onClick={() => onMove('up')}
            className={moveButtonClass}
          >
            ↑
          </Button>
          <Button
            type="button"
            variant="outline"
            aria-label="Przesuń w dół"
            disabled={!canMoveDown}
            onClick={() => onMove('down')}
            className={moveButtonClass}
          >
            ↓
          </Button>
          <Button
            type="button"
            variant="outline"
            id={clearButtonId(question.id)}
            aria-label="Wyczyść pytanie"
            onClick={onClear}
            className="size-10 flex-none rounded-[8px] border-[#FECACA] bg-card p-0 text-[13.333px] font-normal text-[#B91C1C] hover:text-[#B91C1C]"
          >
            ✕
          </Button>
        </div>
      </div>
      <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-muted-foreground">
        Treść pytania
        <textarea
          rows={2}
          maxLength={500}
          autoFocus={focusText}
          {...text}
          className="resize-y rounded-[10px] leading-[19px] border border-input bg-card px-3.5 py-3 text-[15px] font-normal text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-muted-foreground">
        Poprawna odpowiedź
        <Input
          type="text"
          maxLength={200}
          {...answer}
          className="h-[46px] rounded-[10px] border-[#86EFAC] bg-[#F0FDF4] px-3.5 text-[15px] font-normal text-foreground md:text-[15px]"
        />
      </label>
      <MediaSection question={question} onChange={onChange}>
        {media}
      </MediaSection>
    </section>
  )
}
