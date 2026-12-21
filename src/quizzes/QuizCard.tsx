import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'

const TOTAL_QUESTIONS = 48

const barColors = [
  'border-t-team-1',
  'border-t-team-2',
  'border-t-team-3',
  'border-t-team-5',
  'border-t-team-4',
  'border-t-team-6',
]

function barColor(id: string) {
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return barColors[hash % barColors.length]
}

export function QuizCard({
  id,
  name,
  editedLabel,
  completedQuestions,
  isFinished,
  openLink,
  playLink = null,
  onDelete,
}: {
  id: string
  name: string
  editedLabel: string
  completedQuestions: number
  isFinished: boolean
  openLink: ReactNode
  playLink?: ReactNode
  onDelete: (trigger: HTMLElement) => void
}) {
  const percent = Math.round((completedQuestions / TOTAL_QUESTIONS) * 100)
  const hintId = `play-hint-${id}`

  return (
    <article
      className={`flex min-w-0 flex-col gap-3.5 rounded-b-[14px] border border-t-[5px] border-border bg-card p-5 ${barColor(id)}`}
    >
      <div className="flex items-start justify-between gap-2">
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
            isFinished ? 'bg-[#DCFCE7] text-[#166534]' : 'bg-[#FEF3C7] text-[#92400E]'
          }`}
        >
          {isFinished ? 'Gotowy' : 'Szkic'}
        </span>
      </div>
      <div className="min-w-0">
        <h2 className="m-0 text-lg font-bold wrap-anywhere">{name}</h2>
        <p className="mt-1 mb-0 text-[13px] text-muted-foreground">Edytowano {editedLabel}</p>
      </div>
      <div className="flex items-center gap-2">
        <div aria-hidden="true" className="h-1.5 flex-1 rounded-[3px] bg-border">
          <div className="h-1.5 rounded-[3px] bg-primary" style={{ width: `${percent}%` }} />
        </div>
        <span className="text-xs text-muted-foreground">
          {completedQuestions}/{TOTAL_QUESTIONS} pytań
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <div className="flex flex-1 [&>*]:inline-flex [&>*]:min-h-11 [&>*]:flex-1 [&>*]:items-center [&>*]:justify-center [&>*]:rounded-[10px] [&>*]:border [&>*]:border-input [&>*]:text-sm [&>*]:font-semibold [&>*]:text-[#3730A3] [&>*]:no-underline">
          {openLink}
        </div>
        {isFinished ? (
          <div className="flex flex-[1.3] [&>*]:inline-flex [&>*]:min-h-11 [&>*]:flex-1 [&>*]:items-center [&>*]:justify-center [&>*]:rounded-[10px] [&>*]:bg-brand-yellow [&>*]:text-sm [&>*]:font-bold [&>*]:text-foreground [&>*]:no-underline [&>*]:hover:bg-brand-yellow/90">
            {playLink}
          </div>
        ) : (
          <>
            <Button
              type="button"
              disabled
              aria-describedby={hintId}
              title="Uzupełnij wszystkie pytania, aby zagrać."
              className="h-auto min-h-11 flex-[1.3] rounded-[10px] bg-brand-yellow text-sm font-bold text-foreground hover:bg-brand-yellow/90"
            >
              ▶ Graj
            </Button>
            <span id={hintId} className="sr-only">
              Uzupełnij wszystkie pytania, aby zagrać.
            </span>
          </>
        )}
        <Button
          type="button"
          variant="outline"
          onClick={(event) => onDelete(event.currentTarget)}
          aria-label={`Usuń quiz „${name}”`}
          className="size-11 rounded-[10px] border-[#FECACA] bg-card p-0 hover:bg-[#FEF2F2]"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#B91C1C"
            strokeWidth="2"
            aria-hidden="true"
            className="size-[18px]"
          >
            <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
          </svg>
        </Button>
      </div>
    </article>
  )
}
