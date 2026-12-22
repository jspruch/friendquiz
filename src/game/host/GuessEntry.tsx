import { useId, useRef, useState } from 'react'
import { useAutosavedValue } from '@/editor/autosave'
import { formatNumber, parseNumber } from '@/editor/numbers'
import { SaveStatus } from '@/editor/SaveStatus'
import type { Question } from '@/editor/types'
import { teamColor } from '@/game/slides/slide-utils'
import type { Team } from '@/game/slide-types'
import { cellTarget, focusCell, useShow } from './score-input'

function formatAnswer(value: number): string {
  const [whole, fraction] = formatNumber(value).split(',')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')
  return fraction === undefined ? grouped : `${grouped},${fraction}`
}

function GuessField({
  team,
  questionId,
  row,
  rows,
  value,
  onSave,
  onMove,
}: {
  team: Team
  questionId: string
  row: number
  rows: number
  value: number | null
  onSave: (value: number | null) => Promise<void>
  onMove: (row: number) => void
}) {
  const id = useId()
  const { value: valid, setValue, flush } = useAutosavedValue(
    `guess:${team.id}:${questionId}`,
    value,
    onSave,
    { delayMs: 400 },
  )
  const shown = valid === null ? '' : formatNumber(valid)
  const [input, setInput] = useState(shown)
  const [invalid, setInvalid] = useState(false)

  const parsed = input.trim() === '' ? null : parseNumber(input)
  if (!invalid && parsed !== valid && input !== shown) setInput(shown)

  function change(next: string) {
    setInput(next)
    if (next.trim() === '') {
      setInvalid(false)
      setValue(null)
      return
    }
    const number = parseNumber(next)
    if (number === null) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    setValue(number)
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E0E7FF] px-4 py-2.5 last:border-b-0">
      <div className="flex min-w-0 flex-[1_1_220px] items-center gap-2.5">
        <span className="h-8 w-1.5 shrink-0" style={{ background: teamColor(team.color) }} />
        <label htmlFor={`${id}-input`} className="min-w-0 text-[16px] font-bold break-words">
          {team.name}
        </label>
      </div>
      <div className="flex flex-col items-end gap-1">
        <input
          id={`${id}-input`}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={input}
          data-row={row}
          data-col={0}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={invalid ? `${id}-error` : undefined}
          onChange={(event) => change(event.target.value)}
          onBlur={() => {
            void flush()
          }}
          onKeyDown={(event) => {
            const target = cellTarget(event.key, row, 0, rows, 1)
            if (!target) return
            event.preventDefault()
            onMove(target.row)
          }}
          className={`box-border h-11 w-40 rounded-[10px] border-2 p-0 px-3 text-center text-[18px] font-bold text-[#1E1B4B] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 ${
            invalid ? 'border-destructive bg-white' : 'border-[#C7D2FE] bg-white'
          }`}
        />
        {invalid && (
          <span id={`${id}-error`} role="alert" className="text-[12px] text-destructive">
            Wpisz liczbę, np. 8849 albo 3,14.
          </span>
        )}
      </div>
    </li>
  )
}

export function GuessEntry({
  number,
  question,
  teams,
  guesses,
  onSave,
  onBack,
  onShow,
}: {
  number: number
  question: Question
  teams: Team[]
  guesses: Map<string, number>
  onSave: (teamId: string, value: number | null) => Promise<void>
  onBack: () => void
  onShow: () => Promise<void>
}) {
  const list = useRef<HTMLUListElement>(null)
  const { busy, failed, show } = useShow(onShow)

  return (
    <div className="flex flex-col gap-5 leading-[normal]">
      <div>
        <h1 className="m-0 text-[30px] font-extrabold">Odpowiedzi drużyn · dogrywka {number}</h1>
        <p className="mt-1.5 mb-0 text-[15px] text-[#4B5563]">
          Wpisz liczby z kart drużyn. Puste pole oznacza brak odpowiedzi.
        </p>
      </div>
      <div className="flex flex-col gap-1 rounded-[14px] border border-[#E0E7FF] bg-white px-5 py-4">
        <p className="m-0 text-[18px] font-bold break-words">{question.text}</p>
        {question.answer_number !== null && (
          <p className="m-0 text-[15px] font-semibold text-[#15803D]">
            Poprawna odpowiedź: {formatAnswer(question.answer_number)}
          </p>
        )}
      </div>
      <ul
        ref={list}
        data-entry=""
        className="m-0 list-none overflow-hidden rounded-[14px] border border-[#E0E7FF] bg-white p-0"
      >
        {teams.map((team, row) => (
          <GuessField
            key={team.id}
            team={team}
            questionId={question.id}
            row={row}
            rows={teams.length}
            value={guesses.get(team.id) ?? null}
            onSave={(value) => onSave(team.id, value)}
            onMove={(nextRow) => focusCell(list.current, nextRow, 0)}
          />
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-end gap-2.5">
        <SaveStatus />
        {failed && (
          <span role="alert" className="text-[13px] text-destructive">
            Nie udało się przejść dalej. Spróbuj ponownie.
          </span>
        )}
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[50px] cursor-pointer items-center rounded-[10px] border border-[#C7D2FE] bg-white px-[18px] text-[15px] font-semibold text-[#3730A3]"
        >
          ← Wróć do odpowiedzi
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            void show()
          }}
          className="inline-flex min-h-[50px] cursor-pointer items-center rounded-[10px] bg-[#15803D] px-[22px] text-[16px] font-bold text-white disabled:cursor-wait disabled:opacity-70"
        >
          Zapisz i pokaż odpowiedź →
        </button>
      </div>
    </div>
  )
}
