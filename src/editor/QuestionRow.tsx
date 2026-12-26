import { Button } from '@/components/ui/button'
import { isBlank } from './blank'
import { mediaTag } from './media-tag'
import type { Question } from './types'

export function QuestionRow({
  number,
  text,
  mediaType,
  onEdit,
  phone = false,
}: {
  number: number
  text: string
  mediaType: Question['media_type']
  onEdit: () => void
  phone?: boolean
}) {
  const empty = isBlank(text)
  const tag = mediaTag(mediaType, empty)
  const placeholder = mediaType === 'none' ? 'Puste – dodaj pytanie' : 'Bez treści'

  if (phone) {
    return (
      <button
        type="button"
        aria-label={`Edytuj pytanie ${number}`}
        onClick={onEdit}
        className="flex min-h-[52px] w-full cursor-pointer items-center gap-2.5 rounded-[12px] border border-border bg-card px-3.5 text-left text-foreground"
      >
        <span className="text-[13px] font-bold text-primary">P{number}</span>
        <span
          className={`min-w-0 flex-1 truncate text-sm ${empty ? 'text-muted-foreground' : 'text-[#374151]'}`}
        >
          {empty ? placeholder : text}
        </span>
        <span aria-hidden="true" className="text-base text-muted-foreground">
          ›
        </span>
      </button>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[14px] border border-border bg-card px-5 py-3.5">
      <span className="flex-none text-sm font-bold text-primary">P{number}</span>
      <span
        className={`min-w-0 flex-[1_1_260px] text-sm wrap-anywhere ${empty ? 'text-muted-foreground' : 'text-foreground'}`}
      >
        {empty ? placeholder : text}
      </span>
      <span className={`rounded-[999px] px-2.5 py-1 text-xs font-semibold ${tag.className}`}>
        {tag.label}
      </span>
      <Button
        type="button"
        variant="outline"
        aria-label={`Edytuj pytanie ${number}`}
        onClick={onEdit}
        className="h-auto min-h-11 xl:min-h-10 rounded-[10px] border-input bg-card px-3.5 text-[13px] font-medium text-secondary-foreground"
      >
        Edytuj
      </Button>
    </div>
  )
}
