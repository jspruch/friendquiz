import type { KeyboardEvent } from 'react'

export function SegmentedSwitch<T extends string>({
  label,
  options,
  value,
  onSelect,
}: {
  label: string
  options: { value: T; label: string }[]
  value: T
  onSelect: (value: T) => void
}) {
  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const step =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0
    if (step === 0) return
    event.preventDefault()
    const index = options.findIndex((option) => option.value === value)
    const next = options[(index + step + options.length) % options.length]
    onSelect(next.value)
    const buttons = event.currentTarget.parentElement?.querySelectorAll('button')
    buttons?.[options.indexOf(next)]?.focus()
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex self-start overflow-hidden rounded-[10px] border border-input"
    >
      {options.map((option) => {
        const checked = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            onClick={() => onSelect(option.value)}
            onKeyDown={onKeyDown}
            className={`min-h-11 cursor-pointer xl:min-h-10 border-0 px-4 text-sm ${
              checked
                ? 'bg-primary font-semibold text-white'
                : 'bg-card font-normal text-secondary-foreground'
            }`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
