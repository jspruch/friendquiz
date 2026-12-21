import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

function ClearQuestionContent({
  onCancel,
  onConfirm,
  onCloseAutoFocus,
}: {
  onCancel: () => void
  onConfirm: () => Promise<void>
  onCloseAutoFocus?: (event: Event) => void
}) {
  const [clearing, setClearing] = useState(false)
  const [failed, setFailed] = useState(false)
  const busy = useRef(false)

  async function confirm() {
    if (busy.current) return
    busy.current = true
    setClearing(true)
    setFailed(false)
    try {
      await onConfirm()
    } catch {
      setFailed(true)
    } finally {
      busy.current = false
      setClearing(false)
    }
  }

  return (
    <AlertDialog
      open
      onOpenChange={(next) => {
        if (!next && !clearing) onCancel()
      }}
    >
      <AlertDialogContent
        onEscapeKeyDown={(event) => clearing && event.preventDefault()}
        onCloseAutoFocus={onCloseAutoFocus}
        className="w-[calc(100%-2rem)] max-w-[496px] gap-[18px] rounded-[16px] bg-card p-7 text-base data-[size=default]:max-w-[496px] data-[size=default]:sm:max-w-[496px]"
      >
        <AlertDialogTitle className="m-0 text-[22px] leading-normal font-extrabold">
          Wyczyścić pytanie?
        </AlertDialogTitle>
        <AlertDialogDescription className="m-0 text-[15px] text-muted-foreground">
          Treść, odpowiedź i multimedia tego pytania zostaną usunięte.
        </AlertDialogDescription>
        {failed && (
          <p role="alert" className="m-0 text-[13px] text-destructive">
            Nie udało się wyczyścić pytania. Spróbuj ponownie.
          </p>
        )}
        <AlertDialogFooter className="m-0 mt-1 flex-row flex-wrap justify-end gap-2.5 border-0 bg-transparent p-0">
          <AlertDialogCancel
            disabled={clearing}
            className="h-auto min-h-11 rounded-[10px] border-input bg-transparent px-[18px] text-[15px] font-semibold text-secondary-foreground"
          >
            Anuluj
          </AlertDialogCancel>
          <Button
            type="button"
            onClick={confirm}
            disabled={clearing}
            className="h-auto min-h-11 rounded-[10px] bg-destructive px-[18px] text-[15px] font-semibold text-white hover:bg-destructive/90"
          >
            Wyczyść
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function ClearQuestionDialog({
  open,
  onCancel,
  onConfirm,
  onCloseAutoFocus,
}: {
  open: boolean
  onCancel: () => void
  onConfirm: () => Promise<void>
  onCloseAutoFocus?: (event: Event) => void
}) {
  if (!open) return null
  return (
    <ClearQuestionContent
      onCancel={onCancel}
      onConfirm={onConfirm}
      onCloseAutoFocus={onCloseAutoFocus}
    />
  )
}
