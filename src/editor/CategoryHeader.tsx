import { Input } from '@/components/ui/input'
import { categoryBarClasses, categoryIndex } from './category-colors'
import { useAutosavedText } from './useAutosavedText'

export function CategoryHeader({
  id,
  position,
  name,
  onNameChange,
}: {
  id: string
  position: number
  name: string
  onNameChange: (name: string) => Promise<void>
}) {
  const field = useAutosavedText(`category:${id}:name`, name, onNameChange)
  const round = Math.ceil(position / 3)
  const roundLabel =
    position % 3 === 0
      ? `Runda ${round} · ostatnia kategoria przed odpowiedziami`
      : `Runda ${round}`

  return (
    <div
      className={`flex flex-wrap items-end gap-4 rounded-l-none rounded-r-[14px] border border-l-[6px] border-border bg-card p-5 ${categoryBarClasses[categoryIndex(position)]}`}
    >
      <label className="flex min-w-0 flex-[1_1_320px] flex-col gap-1.5 text-[13px] font-semibold text-muted-foreground">
        Kategoria {position} · nazwa
        <Input
          type="text"
          maxLength={100}
          {...field}
          className="h-[50px] rounded-[10px] bg-card px-3.5 text-xl font-bold text-foreground md:text-xl"
        />
      </label>
      <span className="pb-3.5 text-[13px] text-muted-foreground wrap-anywhere">{roundLabel}</span>
    </div>
  )
}
