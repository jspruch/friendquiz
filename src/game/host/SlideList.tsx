import { useEffect, useRef } from 'react'
import { categoryColor } from '@/game/slides/slide-utils'
import type { Step } from '@/game/sequence'

function categoryOf(key: string): number | null {
  const match = /^c(\d)(?:q\d)?$/.exec(key)
  return match ? Number(match[1]) : null
}

function dotColor(key: string): string {
  const category = categoryOf(key)
  if (category !== null) return categoryColor(category)
  if (/^r\d-answers$|^tb/.test(key)) return '#FBBF24'
  if (/^r\d-(points|scores)|^final/.test(key)) return '#15803D'
  return '#C7D2FE'
}

export function SlideList({
  steps,
  index,
  onSelect,
}: {
  steps: Step[]
  index: number
  onSelect: (index: number) => void
}) {
  const current = useRef<HTMLButtonElement>(null)
  const activeCategory = categoryOf(steps[index]?.key ?? '')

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
        if (step.group === 'question' && categoryOf(step.key) !== activeCategory) return null
        const isCurrent = position === index
        const isQuestion = step.group === 'question'
        const color = isCurrent ? 'text-white' : position < index ? 'text-[#6B7280]' : 'text-[#1E1B4B]'
        return (
          <button
            key={step.key}
            ref={isCurrent ? current : undefined}
            type="button"
            aria-current={isCurrent ? 'step' : undefined}
            onClick={() => onSelect(position)}
            className={`flex min-h-10 items-center gap-2.5 rounded-lg border-0 pr-2.5 text-left text-[14px] ${
              isCurrent ? 'bg-primary' : 'bg-card hover:bg-secondary'
            } ${color} ${isQuestion ? 'pl-7 font-normal' : 'pl-2.5 font-semibold'}`}
          >
            <span
              aria-hidden="true"
              className="size-2 flex-none rounded-full"
              style={{ background: dotColor(step.key) }}
            />
            {step.label}
          </button>
        )
      })}
    </aside>
  )
}
