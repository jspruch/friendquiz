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
import { Label } from '@/components/ui/label'

const MAX_LENGTH = 100

function CreateQuizForm({
  onClose,
  onCreate,
  saving,
  setSaving,
}: {
  onClose: () => void
  onCreate: (name: string) => Promise<void>
  saving: boolean
  setSaving: (saving: boolean) => void
}) {
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const busy = useRef(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy.current) return
    const trimmed = name.trim()
    setFailed(false)
    if (trimmed.length === 0) {
      setError('Wpisz nazwę quizu.')
      return
    }
    if ([...trimmed].length > MAX_LENGTH) {
      setError('Nazwa może mieć maksymalnie 100 znaków.')
      return
    }
    setError(null)
    busy.current = true
    setSaving(true)
    try {
      await onCreate(trimmed)
      onClose()
    } catch {
      setFailed(true)
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-[18px]">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="quiz-name" className="text-sm leading-normal font-semibold">
          Nazwa quizu
        </Label>
        <Input
          id="quiz-name"
          type="text"
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="np. Świąteczny Quiz 2026"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'quiz-name-error' : undefined}
          className="h-11 rounded-[10px] bg-card px-3.5 text-base text-foreground md:text-base xl:text-[15px]"
        />
        {error && (
          <span id="quiz-name-error" role="alert" className="text-[13px] text-destructive">
            {error}
          </span>
        )}
      </div>
      <DialogDescription className="m-0 rounded-[12px] bg-secondary px-4 py-3.5 text-[13px] leading-normal text-secondary-foreground">
        Quiz zostanie utworzony z pustą strukturą: <strong>9 kategorii × 5 pytań</strong> +{' '}
        <strong>1 pytanie dogrywkowe</strong>. Nazwy kategorii i pytania uzupełnisz w edytorze.
      </DialogDescription>
      {failed && (
        <p role="alert" className="m-0 text-[13px] text-destructive">
          Nie udało się utworzyć quizu. Spróbuj ponownie.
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
          Utwórz i otwórz edytor
        </Button>
      </DialogFooter>
    </form>
  )
}

function CreateQuizContent({
  onOpenChange,
  onCreate,
  onCloseAutoFocus,
}: {
  onOpenChange: (open: boolean) => void
  onCreate: (name: string) => Promise<void>
  onCloseAutoFocus?: (event: Event) => void
}) {
  const [saving, setSaving] = useState(false)

  function handleOpenChange(next: boolean) {
    if (!next && saving) return
    onOpenChange(next)
  }

  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        onEscapeKeyDown={(event) => saving && event.preventDefault()}
        onInteractOutside={(event) => saving && event.preventDefault()}
        onCloseAutoFocus={onCloseAutoFocus}
        className="w-[calc(100%-2rem)] max-w-[496px] gap-[18px] rounded-[16px] p-7 text-base sm:max-w-[496px]"
      >
        <div className="flex items-center justify-between gap-2">
          <DialogTitle className="m-0 min-w-0 text-[22px] leading-normal font-extrabold">
            Nowy quiz
          </DialogTitle>
          <DialogClose asChild>
            <Button
              type="button"
              variant="ghost"
              disabled={saving}
              aria-label="Zamknij"
              className="size-11 flex-none rounded-[10px] text-[22px] font-normal text-muted-foreground"
            >
              ×
            </Button>
          </DialogClose>
        </div>
        <CreateQuizForm
          onClose={() => onOpenChange(false)}
          onCreate={onCreate}
          saving={saving}
          setSaving={setSaving}
        />
      </DialogContent>
    </Dialog>
  )
}

export function CreateQuizDialog({
  open,
  onOpenChange,
  onCreate,
  onCloseAutoFocus,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreate: (name: string) => Promise<void>
  onCloseAutoFocus?: (event: Event) => void
}) {
  if (!open) return null
  return (
    <CreateQuizContent
      onOpenChange={onOpenChange}
      onCreate={onCreate}
      onCloseAutoFocus={onCloseAutoFocus}
    />
  )
}
