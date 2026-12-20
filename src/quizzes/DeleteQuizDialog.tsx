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

function DeleteQuizContent({
  quizName,
  onCancel,
  onDelete,
  onCloseAutoFocus,
}: {
  quizName: string
  onCancel: () => void
  onDelete: () => Promise<void>
  onCloseAutoFocus?: (event: Event) => void
}) {
  const [deleting, setDeleting] = useState(false)
  const [failed, setFailed] = useState(false)
  const busy = useRef(false)

  async function confirm() {
    if (busy.current) return
    busy.current = true
    setDeleting(true)
    setFailed(false)
    try {
      await onDelete()
    } catch {
      setFailed(true)
    } finally {
      busy.current = false
      setDeleting(false)
    }
  }

  return (
    <AlertDialog
      open
      onOpenChange={(next) => {
        if (!next && !deleting) onCancel()
      }}
    >
      <AlertDialogContent
        onEscapeKeyDown={(event) => deleting && event.preventDefault()}
        onCloseAutoFocus={onCloseAutoFocus}
        className="w-[calc(100%-2rem)] max-w-[496px] gap-[18px] rounded-[16px] bg-card p-7 text-base data-[size=default]:max-w-[496px] data-[size=default]:sm:max-w-[496px]"
      >
        <AlertDialogTitle className="m-0 text-[22px] leading-normal font-extrabold">
          Usunąć quiz?
        </AlertDialogTitle>
        <AlertDialogDescription className="m-0 text-[15px] text-muted-foreground wrap-anywhere">
          Quiz „{quizName}” i wszystkie jego pytania zostaną trwale usunięte.
        </AlertDialogDescription>
        {failed && (
          <p role="alert" className="m-0 text-[13px] text-destructive">
            Nie udało się usunąć quizu. Spróbuj ponownie.
          </p>
        )}
        <AlertDialogFooter className="m-0 mt-1 flex-row flex-wrap justify-end gap-2.5 border-0 bg-transparent p-0">
          <AlertDialogCancel
            disabled={deleting}
            className="h-auto min-h-11 rounded-[10px] border-input bg-transparent px-[18px] text-[15px] font-semibold text-secondary-foreground"
          >
            Anuluj
          </AlertDialogCancel>
          <Button
            type="button"
            onClick={confirm}
            disabled={deleting}
            className="h-auto min-h-11 rounded-[10px] bg-destructive px-[18px] text-[15px] font-semibold text-white hover:bg-destructive/90"
          >
            Usuń quiz
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function DeleteQuizDialog({
  quiz,
  onCancel,
  onDelete,
  onCloseAutoFocus,
}: {
  quiz: { id: string; name: string } | null
  onCancel: () => void
  onDelete: () => Promise<void>
  onCloseAutoFocus?: (event: Event) => void
}) {
  if (quiz === null) return null
  return (
    <DeleteQuizContent
      key={quiz.id}
      quizName={quiz.name}
      onCancel={onCancel}
      onDelete={onDelete}
      onCloseAutoFocus={onCloseAutoFocus}
    />
  )
}
