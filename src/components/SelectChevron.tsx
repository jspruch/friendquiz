import { ChevronDown } from 'lucide-react'

export const selectWithChevron = 'w-full appearance-none truncate pr-10'

export function SelectChevron() {
  return (
    <ChevronDown
      aria-hidden="true"
      data-select-chevron=""
      className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted-foreground"
    />
  )
}
