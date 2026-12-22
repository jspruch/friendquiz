import { Fragment } from 'react'
import { isBlank } from './blank'
import { TIE_BREAKERS, TOTAL_QUESTIONS } from '@/lib/quiz-shape'
import { categoryBadgeClasses, categoryIndex } from './category-colors'

function doneColor(done: number, total: number) {
  return done === total ? 'text-[#166534]' : 'text-[#92400E]'
}

function Divider() {
  return (
    <div className="mx-2 my-1.5 rounded-[8px] border border-dashed border-[#FBBF24] bg-[#FFFBEB] px-2.5 py-2 text-xs font-medium text-[#92400E]">
      ↳ Slajd z odpowiedziami
    </div>
  )
}

function NavRow({
  badge,
  badgeClass,
  name,
  done,
  doneClass,
  selected,
  tint,
  onClick,
}: {
  badge: string
  badgeClass: string
  name: string
  done: string
  doneClass: string
  selected: boolean
  tint?: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-current={selected ? 'true' : undefined}
      onClick={onClick}
      style={selected ? { backgroundColor: tint } : undefined}
      className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-[10px] border-0 bg-card px-2.5 text-left text-foreground"
    >
      <span
        aria-hidden="true"
        className={`flex size-[26px] flex-none items-center justify-center rounded-[7px] text-xs font-bold text-white ${badgeClass}`}
      >
        {badge}
      </span>
      <span
        className={`min-w-0 flex-1 truncate text-sm ${selected ? 'font-bold' : 'font-normal'}`}
      >
        {name}
      </span>
      <span className={`text-xs font-semibold ${doneClass}`}>{done}</span>
    </button>
  )
}

export function CategoryNav({
  categories,
  tieBreakersDone,
  current,
  onSelect,
}: {
  categories: { position: number; name: string; done: number }[]
  tieBreakersDone: number
  current: number | 'tb'
  onSelect: (target: number | 'tb') => void
}) {
  const total = categories.reduce((sum, category) => sum + category.done, tieBreakersDone)

  return (
    <nav
      aria-label="Kategorie"
      className="box-border flex max-w-full flex-[1_1_270px] flex-col gap-1 self-start rounded-[14px] border border-border bg-card p-4"
    >
      <div className="px-2 pt-1 pb-2 text-xs font-bold tracking-[0.06em] text-muted-foreground uppercase">
        Struktura · {total}/{TOTAL_QUESTIONS}
      </div>
      {categories.map((category) => {
        const index = categoryIndex(category.position)
        return (
          <Fragment key={category.position}>
            <NavRow
              badge={String(category.position)}
              badgeClass={categoryBadgeClasses[index]}
              name={isBlank(category.name) ? `Kategoria ${category.position}` : category.name.trim()}
              done={`${category.done}/5`}
              doneClass={doneColor(category.done, 5)}
              selected={current === category.position}
              tint={`color-mix(in srgb, var(--color-category-${index + 1}) 12%, white)`}
              onClick={() => onSelect(category.position)}
            />
            {category.position % 3 === 0 && <Divider />}
          </Fragment>
        )
      })}
      <NavRow
        badge="★"
        badgeClass="bg-[#A16207]"
        name="Dogrywka"
        done={`${tieBreakersDone}/${TIE_BREAKERS}`}
        doneClass={doneColor(tieBreakersDone, TIE_BREAKERS)}
        selected={current === 'tb'}
        tint="color-mix(in srgb, #A16207 12%, white)"
        onClick={() => onSelect('tb')}
      />
    </nav>
  )
}
