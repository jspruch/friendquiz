import { useId, useState, type ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import { useAutosavedValue } from './autosave'
import { MediaSection } from './MediaSection'
import { formatNumber, parseNumber } from './numbers'
import type { Question, QuestionPatch } from './types'
import { useAutosavedText } from './useAutosavedText'

function formatSaved(value: number | null) {
  return value === null ? '' : formatNumber(value)
}

function NumberField({
  fieldKey,
  value,
  onSave,
}: {
  fieldKey: string
  value: number | null
  onSave: (value: number | null) => Promise<void>
}) {
  const id = useId()
  const { value: valid, setValue: setValid, flush } = useAutosavedValue(fieldKey, value, onSave)
  const [input, setInput] = useState(formatSaved(valid))
  const [invalid, setInvalid] = useState(false)

  const shown = input.trim() === '' ? null : parseNumber(input)
  if (!invalid && shown !== valid && input !== formatSaved(valid)) setInput(formatSaved(valid))

  function change(next: string) {
    setInput(next)
    if (next.trim() === '') {
      setInvalid(false)
      setValid(null)
      return
    }
    const parsed = parseNumber(next)
    if (parsed === null) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    setValid(parsed)
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={`${id}-input`}
        className="text-[13px] font-semibold text-muted-foreground"
      >
        Poprawna odpowiedź (liczba)
      </label>
      <Input
        id={`${id}-input`}
        type="text"
        inputMode="decimal"
        value={input}
        onChange={(event) => change(event.target.value)}
        onBlur={() => {
          void flush()
        }}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={`${id}-hint${invalid ? ` ${id}-error` : ''}`}
        className="h-[46px] rounded-[10px] border-[#86EFAC] bg-[#F0FDF4] px-3.5 text-base text-foreground md:text-base xl:text-[15px]"
      />
      <span id={`${id}-hint`} className="text-xs text-muted-foreground">
        Wygrywa drużyna, która poda liczbę najbliższą odpowiedzi.
      </span>
      {invalid && (
        <span id={`${id}-error`} role="alert" className="text-[13px] text-destructive">
          Wpisz liczbę, np. 8849 albo 3,14.
        </span>
      )}
    </div>
  )
}

export function TieBreakerCard({
  question,
  number,
  onChange,
  media,
}: {
  question: Question
  number: number
  onChange: (patch: QuestionPatch) => Promise<void>
  media?: ReactNode
}) {
  const text = useAutosavedText(`question:${question.id}:text`, question.text, (value) =>
    onChange({ text: value }),
  )

  return (
    <section className="flex flex-col gap-3.5 rounded-[14px] border border-border bg-card p-5 focus-within:border-primary focus-within:shadow-[0_0_0_1px_var(--primary)]">
      <h2 className="m-0 text-base font-bold">Pytanie dogrywkowe {number}</h2>
      <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-muted-foreground">
        Treść pytania
        <textarea
          rows={2}
          maxLength={500}
          {...text}
          className="resize-y rounded-[10px] leading-[19px] border border-input bg-card px-3.5 py-3 text-base font-normal xl:text-[15px] text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </label>
      <NumberField
        fieldKey={`question:${question.id}:answer_number`}
        value={question.answer_number}
        onSave={(value) => onChange({ answer_number: value })}
      />
      <MediaSection question={question} onChange={onChange}>
        {media}
      </MediaSection>
    </section>
  )
}
