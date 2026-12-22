import { useId, useState } from 'react'
import { Input } from '@/components/ui/input'
import { isBlank } from '@/editor/blank'
import { useAutosavedText } from '@/editor/useAutosavedText'

const desktopClass =
  'h-11 xl:h-[42px] w-[306px] max-w-[70vw] rounded-[10px] bg-card px-3 text-lg font-bold text-foreground md:text-lg'

export function QuizNameField({
  id,
  name,
  onSave,
  className = desktopClass,
  autoFocus = false,
  onDone,
}: {
  id: string
  name: string
  onSave: (name: string) => Promise<void>
  className?: string
  autoFocus?: boolean
  onDone?: (next: EventTarget | null) => void
}) {
  const errorId = useId()
  const [refused, setRefused] = useState(false)
  const field = useAutosavedText(`quiz:${id}:name`, name, async (value) => {
    if (isBlank(value)) {
      setRefused(true)
      throw new Error('The quiz name is empty')
    }
    setRefused(false)
    await onSave(value)
  })
  return (
    <div className="flex flex-col gap-1">
      <Input
        type="text"
        aria-label="Nazwa quizu"
        maxLength={100}
        autoFocus={autoFocus}
        {...field}
        onChange={(event) => {
          setRefused(false)
          field.onChange(event)
        }}
        onBlur={(event) => {
          field.onBlur()
          if (!isBlank(field.value)) onDone?.(event.relatedTarget)
        }}
        aria-invalid={refused ? true : undefined}
        aria-describedby={refused ? errorId : undefined}
        className={className}
      />
      {refused && (
        <span id={errorId} role="alert" className="text-[13px] text-destructive">
          Wpisz nazwę quizu.
        </span>
      )}
    </div>
  )
}
