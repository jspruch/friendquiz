import { useRef, useState } from 'react'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'

export function EndGameDialog({
  onConfirm,
  onCancel,
}: {
  onConfirm: () => Promise<void>
  onCancel: () => void
}) {
  const [ending, setEnding] = useState(false)
  const [failed, setFailed] = useState(false)
  const busy = useRef(false)

  async function confirm() {
    if (busy.current) return
    busy.current = true
    setEnding(true)
    setFailed(false)
    try {
      await onConfirm()
    } catch {
      setFailed(true)
      busy.current = false
      setEnding(false)
    }
  }

  return (
    <AlertDialog
      open
      onOpenChange={(next) => {
        if (!next && !ending) onCancel()
      }}
    >
      <AlertDialogContent
        onEscapeKeyDown={(event) => ending && event.preventDefault()}
        className="w-[calc(100%-2rem)] max-w-[496px] gap-[18px] rounded-[16px] bg-card p-7 text-base data-[size=default]:max-w-[496px] data-[size=default]:sm:max-w-[496px]"
      >
        <AlertDialogTitle className="m-0 text-[22px] leading-normal font-extrabold">
          Zakończyć grę?
        </AlertDialogTitle>
        <AlertDialogDescription className="m-0 text-[15px] text-muted-foreground">
          Gracze zobaczą ekran końcowy. Do tej gry nie będzie można wrócić.
        </AlertDialogDescription>
        {failed && (
          <p role="alert" className="m-0 text-[13px] text-destructive">
            Nie udało się zakończyć gry. Spróbuj ponownie.
          </p>
        )}
        <AlertDialogFooter className="m-0 mt-1 flex-row flex-wrap justify-end gap-2.5 border-0 bg-transparent p-0">
          <AlertDialogCancel
            disabled={ending}
            className="h-auto min-h-11 rounded-[10px] border-input bg-transparent px-[18px] text-[15px] font-semibold text-secondary-foreground"
          >
            Anuluj
          </AlertDialogCancel>
          <Button
            type="button"
            onClick={() => void confirm()}
            disabled={ending}
            className="h-auto min-h-11 rounded-[10px] bg-destructive px-[18px] text-[15px] font-semibold text-white hover:bg-destructive/90"
          >
            Zakończ grę
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
