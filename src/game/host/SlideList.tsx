import { useEffect, useRef } from 'react'
import { categoryColor } from '@/game/slides/slide-utils'
import type { Step } from '@/game/sequence'
import { parseStepKey } from '@/game/step-key'

const CURRENT_DOT = '#FBBF24'

function categoryOf(key: string): number | null {
  const parsed = parseStepKey(key)
  if (parsed?.kind === 'category' || parsed?.kind === 'question') return parsed.category
  return null
}

function dotColor(key: string): string {
  const parsed = parseStepKey(key)
  switch (parsed?.kind) {
    case 'category':
    case 'question':
      return categoryColor(parsed.category)
    case 'answers':
    case 'tiebreak':
    case 'tiebreak-guesses':
    case 'tiebreak-answer':
      return '#FBBF24'
    case 'points':
    case 'scores':
    case 'final':
      return '#15803D'
    default:
      return '#C7D2FE'
  }
}

export function SlideList({
  steps,
  index,
  onSelect,
}: {
  steps: Step[]
  index: number
  onSelect: (key: string) => void
}) {
  const current = useRef<HTMLButtonElement>(null)
  const activeCategory = categoryOf(steps[index]?.key ?? '')
  let listed = index
  while (listed > 0 && steps[listed]?.group === 'reveal') listed -= 1

  useEffect(() => {
    current.current?.scrollIntoView?.({ block: 'nearest' })
  }, [index])

  return (
    <aside
      aria-label="Slajdy"
      className="box-border flex max-w-full flex-[1_1_300px] flex-col gap-0.5 self-start rounded-[14px] border border-border bg-card p-3 leading-[normal]"
    >
      <div className="px-2 pt-1.5 pb-2.5 text-[12px] font-bold tracking-[0.06em] text-muted-foreground uppercase">
        Wszystkie slajdy · kliknij, by przejść
      </div>
      {steps.map((step, position) => {
        if (step.group === 'reveal') return null
        if (step.group === 'question' && categoryOf(step.key) !== activeCategory) return null
        const isCurrent = position === listed
        const isQuestion = step.group === 'question'
        const color = isCurrent ? 'text-white' : position < index ? 'text-[#6B7280]' : 'text-[#1E1B4B]'
        return (
          <button
            key={step.key}
            ref={isCurrent ? current : undefined}
            type="button"
            aria-current={isCurrent ? 'step' : undefined}
            onClick={() => onSelect(step.key)}
            className={`flex min-h-10 items-center max-xl:min-h-11 gap-2.5 rounded-[8px] border-0 pr-2.5 text-left text-[14px] ${
              isCurrent ? 'bg-primary' : 'bg-card hover:bg-secondary'
            } ${color} ${isQuestion ? 'pl-7 font-normal' : 'pl-2.5 font-semibold'}`}
          >
            <span
              aria-hidden="true"
              className="size-2 flex-none rounded-full"
              style={{ background: isCurrent ? CURRENT_DOT : dotColor(step.key) }}
            />
            {step.label}
          </button>
        )
      })}
    </aside>
  )
}
