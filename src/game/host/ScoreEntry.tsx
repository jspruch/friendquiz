import { useEffect, useId, useRef, useState } from 'react'
import { useAutosavedValue, useSaveTracker } from '@/editor/autosave'
import type { Points } from '@/game/scoring'
import { categoryColor, teamColor } from '@/game/slides/slide-utils'
import type { Team } from '@/game/slide-types'
import { cellTarget, focusCell, nextCell, parsePoints, useShow } from './score-input'

type Category = { position: number; name: string }

const MAX_LISTED = 5
export const POINTS_SAVE_DELAY_MS = 3000

function cellKey(teamId: string, category: number) {
  return `${teamId}:${category}`
}

function PointsCell({
  team,
  category,
  row,
  col,
  rows,
  cols,
  value,
  readOnly,
  onSave,
  onValue,
  onEdit,
  onMove,
}: {
  team: Team
  category: Category
  row: number
  col: number
  rows: number
  cols: number
  value: number | null
  readOnly: boolean
  onSave: (value: number | null) => Promise<void>
  onValue: (value: number | null) => void
  onEdit: () => void
  onMove: (row: number, col: number) => void
}) {
  const id = useId()
  const { value: valid, setValue } = useAutosavedValue(
    `score:${team.id}:${category.position}`,
    value,
    onSave,
    { delayMs: Infinity },
  )
  const [input, setInput] = useState(valid === null ? '' : String(valid))
  const [invalid, setInvalid] = useState(false)

  useEffect(() => {
    onValue(valid)
  }, [valid, onValue])

  const shown = valid === null ? '' : String(valid)
  if (!invalid && parsePoints(input) !== valid && input !== shown) setInput(shown)

  function change(next: string) {
    if (readOnly) return
    setInput(next)
    const parsed = parsePoints(next)
    if (parsed === 'invalid') {
      setInvalid(true)
      return
    }
    setInvalid(false)
    setValue(parsed)
    onEdit()
    if (parsed === null) return
    const target = nextCell(row, col, rows, cols)
    if (target) onMove(target.row, target.col)
  }

  const empty = !invalid && valid === null
  const border = invalid
    ? 'border-destructive bg-white'
    : empty
      ? 'border-[#F59E0B] bg-[#FFFBEB]'
      : 'border-[#C7D2FE] bg-white'

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="inline-flex items-center gap-1.5 max-sm:flex-wrap max-sm:justify-center">
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={input}
          readOnly={readOnly}
          data-row={row}
          data-col={col}
          data-team={team.id}
          data-category={category.position}
          aria-label={`${team.name} – ${category.name}`}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={invalid ? `${id}-error` : undefined}
          onChange={(event) => change(event.target.value)}
          onKeyDown={(event) => {
            const target = cellTarget(event.key, row, col, rows, cols)
            if (!target) return
            event.preventDefault()
            onMove(target.row, target.col)
          }}
          className={`box-border h-11 w-16 rounded-[10px] border-2 p-0 text-center text-[18px] font-bold text-[#1E1B4B] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 ${border}`}
        />
        <span className="text-[14px] text-[#4B5563]">/5</span>
      </div>
      {invalid && (
        <span id={`${id}-error`} role="alert" className="text-[12px] text-destructive">
          Wpisz liczbę od 0 do 5.
        </span>
      )}
    </div>
  )
}

export function ScoreEntry({
  round,
  teams,
  categories,
  points,
  readOnly = false,
  onSave,
  onRoundChange,
  onBack,
  onShow,
}: {
  round: 1 | 2 | 3
  teams: Team[]
  categories: Category[]
  points: Points
  readOnly?: boolean
  onSave: (teamId: string, category: number, value: number | null) => Promise<void>
  onRoundChange: (round: 1 | 2 | 3) => void
  onBack: () => void
  onShow: () => Promise<void>
}) {
  const [live, setLive] = useState<Map<string, number | null>>(new Map())
  const table = useRef<HTMLTableElement>(null)
  const { busy, show } = useShow(onShow)
  const tracker = useSaveTracker()
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(saveTimer.current), [])

  function scheduleSave() {
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      void tracker.flushAll()
    }, POINTS_SAVE_DELAY_MS)
  }

  const valueOf = (teamId: string, category: number) => {
    const key = cellKey(teamId, category)
    return live.has(key) ? live.get(key)! : (points.get(teamId)?.get(category) ?? null)
  }

  const missing: string[] = []
  let filledCount = 0
  for (const team of teams) {
    for (const category of categories) {
      if (valueOf(team.id, category.position) === null) {
        missing.push(`${team.name} – ${category.name}`)
      } else {
        filledCount += 1
      }
    }
  }
  const fieldCount = teams.length * categories.length
  const listed = missing.slice(0, MAX_LISTED).join(', ')
  const rest = missing.length - MAX_LISTED

  function report(teamId: string, category: number, value: number | null) {
    setLive((current) => {
      const key = cellKey(teamId, category)
      if (current.has(key) && current.get(key) === value) return current
      return new Map(current).set(key, value)
    })
  }

  return (
    <div className="flex flex-col gap-5 leading-[normal]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="m-0 text-[13px] font-bold tracking-[0.08em] text-[#15803D] uppercase">
            Po rundzie {round} z 3
          </p>
          <h1 className="mt-1 mb-0 text-[30px] font-extrabold">Wpisz punkty drużyn</h1>
          <p className="mt-1.5 mb-0 text-[15px] text-[#4B5563]">
            Liczba poprawnych odpowiedzi w każdej kategorii (0–5). Gracze nie widzą tego ekranu.
          </p>
        </div>
        <div
          role="tablist"
          aria-label="Runda"
          className="inline-flex overflow-hidden rounded-[10px] border border-[#C7D2FE] bg-white"
        >
          {([1, 2, 3] as const).map((number) => (
            <button
              key={number}
              type="button"
              role="tab"
              aria-selected={number === round}
              onClick={() => {
                if (number !== round) onRoundChange(number)
              }}
              className={`min-h-11 cursor-pointer border-none px-4 text-[14px] ${
                number === round ? 'bg-[#4F46E5] font-semibold text-white' : 'bg-white text-[#4B5563]'
              }`}
            >
              Runda {number}
            </button>
          ))}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table
          ref={table}
          data-entry=""
          className="w-full min-w-[760px] max-sm:min-w-[580px] table-fixed border-separate border-spacing-0 overflow-clip rounded-[14px] border border-[#E0E7FF] bg-white"
        >
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-10 w-[28%] border-t-[5px] border-b border-t-[#E0E7FF] border-b-[#E0E7FF] px-4 py-3.5 max-xl:bg-white text-left text-[13px] font-bold text-[#4B5563] max-sm:w-[168px]"
              >
                Drużyna
              </th>
              {categories.map((category) => (
                <th
                  key={category.position}
                  scope="col"
                  style={{ borderTopColor: categoryColor(category.position) }}
                  className="w-[18%] border-t-[5px] border-b border-b-[#E0E7FF] px-4 py-3.5 text-center text-[13px] font-bold text-[#1E1B4B] max-sm:w-[108px] max-sm:px-2 max-sm:wrap-anywhere"
                >
                  {category.position}. {category.name}
                </th>
              ))}
              <th
                scope="col"
                className="w-[18%] border-t-[5px] border-b border-t-[#4F46E5] border-b-[#E0E7FF] bg-[#EEF2FF] px-4 py-3.5 text-center text-[13px] font-bold text-[#3730A3] max-sm:w-[88px] max-sm:px-2"
              >
                Suma rundy
              </th>
            </tr>
          </thead>
          <tbody>
            {teams.map((team, row) => {
              const total = categories.reduce(
                (sum, category) => sum + (valueOf(team.id, category.position) ?? 0),
                0,
              )
              return (
                <tr key={team.id} className="last:[&>*]:border-b-0">
                  <th
                    scope="row"
                    className="sticky left-0 z-10 border-b border-[#E0E7FF] px-4 py-2.5 text-left max-xl:bg-white"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-8 w-1.5 shrink-0"
                        style={{ background: teamColor(team.color) }}
                      />
                      <span className="min-w-0 text-[16px] font-bold break-words">{team.name}</span>
                    </div>
                  </th>
                  {categories.map((category, col) => (
                    <td
                      key={category.position}
                      className="border-b border-[#E0E7FF] px-4 py-2.5 text-center align-top max-sm:px-2"
                    >
                      <PointsCell
                        team={team}
                        category={category}
                        row={row}
                        col={col}
                        rows={teams.length}
                        cols={categories.length}
                        value={points.get(team.id)?.get(category.position) ?? null}
                        readOnly={readOnly}
                        onSave={(value) => onSave(team.id, category.position, value)}
                        onValue={(value) => report(team.id, category.position, value)}
                        onEdit={scheduleSave}
                        onMove={(nextRow, nextCol) => focusCell(table.current, nextRow, nextCol)}
                      />
                    </td>
                  ))}
                  <td className="border-b border-[#E0E7FF] bg-[#EEF2FF] px-4 py-2.5 text-center text-[20px] max-sm:px-2 font-extrabold text-[#4F46E5]">
                    {total}
                    <span className="text-[13px] font-medium text-[#4B5563]"> /{categories.length * 5}</span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {missing.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-r-[12px] border border-[#FDE68A] border-l-[5px] border-l-[#F59E0B] bg-[#FFFBEB] px-[18px] py-3.5">
          <span className="text-[14px] text-[#92400E]">
            <strong>
              {filledCount} z {fieldCount}
            </strong>{' '}
            pól uzupełnionych · brakuje: {listed}
            {rest > 0 ? ` … i ${rest} więcej` : ''}
          </span>
        </div>
      ) : (
        <div className="rounded-r-[12px] border border-[#86EFAC] border-l-[5px] border-l-[#15803D] bg-[#F0FDF4] px-[18px] py-3.5 text-[14px] text-[#166534]">
          Wszystkie pola uzupełnione
        </div>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2.5">
        <button
          type="button"
          disabled={readOnly}
          onClick={onBack}
          className="inline-flex min-h-[50px] cursor-pointer items-center rounded-[10px] border border-[#C7D2FE] bg-white px-[18px] text-[15px] font-semibold text-[#3730A3] disabled:cursor-not-allowed disabled:opacity-70"
        >
          ← Wróć do odpowiedzi
        </button>
        <button
          type="button"
          disabled={busy || readOnly}
          onClick={() => {
            void show()
          }}
          className="inline-flex min-h-[50px] cursor-pointer items-center rounded-[10px] bg-[#15803D] px-[22px] text-[16px] font-bold text-white disabled:cursor-wait disabled:opacity-70"
        >
          Zapisz i pokaż tabelę wyników →
        </button>
      </div>
    </div>
  )
}
