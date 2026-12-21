import { Button } from '@/components/ui/button'
import { isBlank } from './blank'
import type { Question } from './types'

const tags = {
  text: 'bg-[#F1F5F9] text-[#334155]',
  image: 'bg-[#E0E7FF] text-[#3730A3]',
  youtube: 'bg-[#FEE2E2] text-[#991B1B]',
}

export function QuestionRow({
  number,
  text,
  mediaType,
  onEdit,
}: {
  number: number
  text: string
  mediaType: Question['media_type']
  onEdit: () => void
}) {
  const empty = isBlank(text)
  const tag =
    mediaType === 'image'
      ? { label: 'Obraz', className: tags.image }
      : mediaType === 'youtube'
        ? { label: 'YouTube', className: tags.youtube }
        : { label: empty ? '—' : 'Tylko tekst', className: tags.text }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[14px] border border-border bg-card px-5 py-3.5">
      <span className="flex-none text-sm font-bold text-primary">P{number}</span>
      <span
        className={`min-w-0 flex-[1_1_260px] text-sm wrap-anywhere ${empty ? 'text-muted-foreground' : 'text-foreground'}`}
      >
        {empty ? 'Puste – dodaj pytanie' : text}
      </span>
      <span className={`rounded-[999px] px-2.5 py-1 text-xs font-semibold ${tag.className}`}>
        {tag.label}
      </span>
      <Button
        type="button"
        variant="outline"
        aria-label={`Edytuj pytanie ${number}`}
        onClick={onEdit}
        className="h-auto min-h-10 rounded-[10px] border-input bg-card px-3.5 text-[13px] font-medium text-secondary-foreground"
      >
        Edytuj
      </Button>
    </div>
  )
}
