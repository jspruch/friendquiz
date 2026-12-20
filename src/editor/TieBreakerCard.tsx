import { useId, useState } from 'react'
import { Input } from '@/components/ui/input'
import { useAutosave } from './autosave'
import { formatNumber, parseNumber } from './numbers'
import type { Question, QuestionPatch } from './types'
import { useAutosavedText } from './useAutosavedText'

function formatSaved(value: number | null) {
  return value === null ? '' : formatNumber(value)
}

function NumberField({
  value,
  onSave,
}: {
  value: number | null
  onSave: (value: number | null) => Promise<void>
}) {
  const id = useId()
  const [input, setInput] = useState(formatSaved(value))
  const [valid, setValid] = useState(value)
  const [known, setKnown] = useState(value)
  const [invalid, setInvalid] = useState(false)

  if (value !== known) {
    setKnown(value)
    if (!invalid && valid === known) {
      setValid(value)
      setInput(formatSaved(value))
    }
  }

  const { flush } = useAutosave(valid, onSave)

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
        className="h-11 rounded-[10px] border-[#86EFAC] bg-[#F0FDF4] px-3.5 text-[15px] text-foreground md:text-[15px]"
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
}: {
  question: Question
  number: number
  onChange: (patch: QuestionPatch) => Promise<void>
}) {
  const text = useAutosavedText(question.text, (value) => onChange({ text: value }))

  return (
    <section className="flex flex-col gap-3.5 rounded-[14px] border border-border bg-card p-5 focus-within:border-primary focus-within:shadow-[0_0_0_1px_var(--primary)]">
      <h2 className="m-0 text-base font-bold">Pytanie dogrywkowe {number}</h2>
      <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-muted-foreground">
        Treść pytania
        <textarea
          rows={2}
          maxLength={500}
          {...text}
          className="resize-y rounded-[10px] border border-input bg-card px-3.5 py-3 text-[15px] font-normal text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </label>
      <NumberField
        value={question.answer_number}
        onSave={(value) => onChange({ answer_number: value })}
      />
    </section>
  )
}
