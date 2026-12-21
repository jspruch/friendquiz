import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import type { SessionTeam } from '@/game/session-types'
import { validateTeamName } from '@/game/teams/team-names'

export function TeamNamesDialog({
  teams,
  onSave,
  onClose,
}: {
  teams: SessionTeam[]
  onSave: (changes: { id: string; name: string }[]) => Promise<void>
  onClose: () => void
}) {
  const [names, setNames] = useState(() => teams.map((team) => team.name))
  const [errors, setErrors] = useState<(string | null)[]>([])
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const busy = useRef(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy.current) return
    setFailed(false)
    const found = names.map((name, index) => validateTeamName(name, names.slice(0, index)))
    setErrors(found)
    if (found.some((error) => error !== null)) return
    const changes = teams.flatMap((team, index) =>
      names[index].trim() === team.name ? [] : [{ id: team.id, name: names[index].trim() }],
    )
    if (changes.length === 0) {
      onClose()
      return
    }
    busy.current = true
    setSaving(true)
    try {
      await onSave(changes)
      onClose()
    } catch {
      setFailed(true)
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !next && !saving && onClose()}>
      <DialogContent
        showCloseButton={false}
        onEscapeKeyDown={(event) => saving && event.preventDefault()}
        onInteractOutside={(event) => saving && event.preventDefault()}
        className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[496px] gap-[18px] overflow-y-auto rounded-[16px] p-7 text-base sm:max-w-[496px]"
      >
        <DialogTitle className="m-0 text-[22px] leading-normal font-extrabold">Drużyny</DialogTitle>
        <DialogDescription className="sr-only">Zmień nazwy drużyn w trakcie gry.</DialogDescription>
        <form onSubmit={submit} noValidate className="flex flex-col gap-3.5">
          {teams.map((team, index) => (
            <div key={team.id} className="flex flex-col gap-1">
              <Input
                type="text"
                aria-label={`Nazwa drużyny ${index + 1}`}
                value={names[index]}
                onChange={(event) =>
                  setNames((current) =>
                    current.map((name, other) => (other === index ? event.target.value : name)),
                  )
                }
                aria-invalid={errors[index] ? true : undefined}
                className="h-11 rounded-[10px] bg-card px-3.5 text-[16px] text-foreground md:text-[16px]"
              />
              {errors[index] && (
                <span className="text-[13px] text-destructive">{errors[index]}</span>
              )}
            </div>
          ))}
          {failed && (
            <p role="alert" className="m-0 text-[13px] text-destructive">
              Nie udało się zapisać nazw. Spróbuj ponownie.
            </p>
          )}
          <DialogFooter className="m-0 mt-1 flex-row flex-wrap justify-end gap-2.5 border-0 bg-transparent p-0">
            <DialogClose asChild>
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                className="h-auto min-h-11 rounded-[10px] border-input bg-transparent px-[18px] text-[15px] font-semibold text-secondary-foreground"
              >
                Anuluj
              </Button>
            </DialogClose>
            <Button
              type="submit"
              disabled={saving}
              className="h-auto min-h-11 rounded-[10px] px-[18px] text-[15px] font-semibold"
            >
              Zapisz nazwy
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
