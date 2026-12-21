import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { teamCount, teamColor, validateTeamName } from './team-names'

type Row = { key: number; name: string }

const START_FAILED = 'Nie udało się rozpocząć gry. Spróbuj ponownie.'

const swatches = [
  'bg-team-1',
  'bg-team-2',
  'bg-team-3',
  'bg-team-4',
  'bg-team-5',
  'bg-team-6',
]

function rowErrors(rows: Row[]) {
  return rows.map((row, index) =>
    validateTeamName(
      row.name,
      rows.filter((_, other) => other < index).map((other) => other.name),
    ),
  )
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="m-0 text-[13px] text-destructive">
      {children}
    </p>
  )
}

export function TeamsPage({
  quizName,
  editorLink,
  live,
  onStart,
  onResume,
  onRestart,
}: {
  quizName: string
  editorLink: ReactNode
  live: boolean
  onStart: (names: string[], showTeams: boolean) => Promise<void>
  onResume: () => void
  onRestart: () => Promise<void>
}) {
  const rowsRef = useRef<Row[]>([])
  const nextKey = useRef(1)
  const busy = useRef(false)
  const [rows, setRows] = useState<Row[]>([])
  const [draft, setDraft] = useState('')
  const [draftError, setDraftError] = useState<string | null>(null)
  const [showTeams, setShowTeams] = useState(true)
  const [checked, setChecked] = useState(false)
  const [listError, setListError] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [working, setWorking] = useState(false)

  function commit(next: Row[]) {
    rowsRef.current = next
    setRows(next)
  }

  function addDraft(value: string): boolean {
    const error = validateTeamName(
      value,
      rowsRef.current.map((row) => row.name),
    )
    if (error) {
      setDraftError(error)
      return false
    }
    setDraftError(null)
    setListError(null)
    commit([...rowsRef.current, { key: nextKey.current++, name: value.trim() }])
    setDraft('')
    return true
  }

  function submitNew(event: FormEvent) {
    event.preventDefault()
    addDraft(draft)
  }

  async function start() {
    if (busy.current) return
    setFailed(false)
    if (draft.trim() !== '' && !addDraft(draft)) return
    const current = rowsRef.current
    if (current.length === 0) {
      setListError('Dodaj co najmniej jedną drużynę.')
      return
    }
    setChecked(true)
    if (rowErrors(current).some((error) => error !== null)) return
    busy.current = true
    setWorking(true)
    try {
      await onStart(
        current.map((row) => row.name.trim()),
        showTeams,
      )
      busy.current = false
      setWorking(false)
    } catch {
      setFailed(true)
      busy.current = false
      setWorking(false)
    }
  }

  async function restart() {
    if (busy.current) return
    busy.current = true
    setWorking(true)
    setFailed(false)
    try {
      await onRestart()
    } catch {
      setFailed(true)
    } finally {
      busy.current = false
      setWorking(false)
    }
  }

  const errors = checked ? rowErrors(rows) : rows.map(() => null)

  return (
    <div className="min-h-screen bg-background leading-[normal]">
      <header className="flex flex-wrap items-center justify-between gap-3 bg-[#1E1B4B] px-6 py-3 text-white">
        <span className="min-w-0 text-[18px] font-extrabold wrap-anywhere">{quizName}</span>
        <span className="text-[14px] text-[#C7D2FE]">
          Krok <strong className="text-[#FBBF24]">1</strong> z 2 · Drużyny → Gra
        </span>
      </header>
      <main className="mx-auto box-content flex max-w-[760px] flex-col gap-5 px-6 py-10">
        <div>
          <h1 className="m-0 text-[32px] font-extrabold">Kto dziś gra?</h1>
          <p className="mt-1.5 mb-0 text-[15px] text-muted-foreground">
            Wpisz nazwy drużyn. Po każdej rundzie (kategorie 1–3, 4–6, 7–9) wpiszesz im punkty.
          </p>
        </div>
        {live ? (
          <section
            aria-label="Trwająca gra"
            className="flex flex-col items-start gap-3.5 rounded-[14px] border border-border bg-card p-5"
          >
            <p className="m-0 text-base font-semibold">Ten quiz ma trwającą grę.</p>
            <div className="flex flex-wrap gap-2.5">
              <Button
                type="button"
                onClick={onResume}
                disabled={working}
                className="h-auto min-h-11 rounded-[10px] bg-brand-yellow px-5 text-[15px] font-bold text-foreground hover:bg-brand-yellow/90"
              >
                Wróć do gry
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => void restart()}
                disabled={working}
                className="h-auto min-h-11 rounded-[10px] border-input bg-card px-5 text-[15px] font-semibold text-secondary-foreground"
              >
                Zacznij od nowa
              </Button>
            </div>
            {failed && <Notice>{START_FAILED}</Notice>}
          </section>
        ) : (
          <>
            <section
              aria-label="Lista drużyn"
              className="flex flex-col gap-2.5 rounded-[14px] border border-border bg-card p-5"
            >
              {rows.map((row, index) => {
                const error = errors[index]
                return (
                  <div key={row.key} className="flex flex-col gap-1">
                    <div className="flex items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className={`flex h-11 w-9 flex-none items-center justify-center text-[15px] font-extrabold text-white ${swatches[teamColor(index + 1)]}`}
                      >
                        {index + 1}
                      </span>
                      <Input
                        type="text"
                        aria-label={`Nazwa drużyny ${index + 1}`}
                        value={row.name}
                        onChange={(event) =>
                          commit(
                            rowsRef.current.map((item) =>
                              item.key === row.key ? { ...item, name: event.target.value } : item,
                            ),
                          )
                        }
                        aria-invalid={error ? true : undefined}
                        className="h-11 flex-1 rounded-[10px] bg-card px-3.5 text-base text-foreground md:text-base"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        aria-label="Usuń drużynę"
                        onClick={() =>
                          commit(rowsRef.current.filter((item) => item.key !== row.key))
                        }
                        className="size-11 flex-none rounded-[10px] border-[#FECACA] bg-card p-0 text-[18px] text-[#B91C1C] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                      >
                        ×
                      </Button>
                    </div>
                    {error && (
                      <span className="ml-[46px] text-[13px] text-destructive">{error}</span>
                    )}
                  </div>
                )
              })}
              <form onSubmit={submitNew} noValidate className="flex flex-col gap-1">
                <div className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="box-border h-11 w-9 flex-none border-2 border-dashed border-[#A5B4FC]"
                  />
                  <Input
                    type="text"
                    aria-label="Nowa drużyna"
                    value={draft}
                    onChange={(event) => {
                      setDraft(event.target.value)
                      setDraftError(null)
                    }}
                    placeholder="Nazwa nowej drużyny…"
                    aria-invalid={draftError ? true : undefined}
                    className="h-11 flex-1 rounded-[10px] border-dashed border-[#A5B4FC] bg-background px-3.5 text-base text-foreground md:text-base"
                  />
                  <Button
                    type="submit"
                    className="h-auto min-h-11 flex-none rounded-[10px] border-0 px-4 text-[14px] font-semibold"
                  >
                    + Dodaj
                  </Button>
                </div>
                {draftError && (
                  <span role="alert" className="ml-[46px] text-[13px] text-destructive">
                    {draftError}
                  </span>
                )}
              </form>
            </section>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex min-h-11 items-center gap-2.5 text-[14px]">
                <input
                  type="checkbox"
                  checked={showTeams}
                  onChange={(event) => setShowTeams(event.target.checked)}
                />
                Pokaż drużyny na ekranie startowym
              </label>
              <span className="text-[13px] text-muted-foreground">
                {teamCount(rows.length)} · nazwy można zmienić w trakcie gry
              </span>
            </div>
            {listError && <Notice>{listError}</Notice>}
            {failed && <Notice>{START_FAILED}</Notice>}
            <div className="flex flex-wrap justify-end gap-2.5 [&>a]:inline-flex [&>a]:min-h-[50px] [&>a]:items-center [&>a]:rounded-[10px] [&>a]:border [&>a]:border-input [&>a]:bg-card [&>a]:px-[18px] [&>a]:text-[15px] [&>a]:font-semibold [&>a]:text-[#3730A3] [&>a]:no-underline">
              {editorLink}
              <Button
                type="button"
                onClick={() => void start()}
                disabled={working}
                className="h-auto min-h-12 rounded-[10px] border-0 bg-brand-yellow px-[22px] text-[16px] font-extrabold text-foreground hover:bg-brand-yellow/90"
              >
                ▶ Rozpocznij grę
              </Button>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
