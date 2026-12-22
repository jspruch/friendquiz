import { useEffect, useState, type CSSProperties } from 'react'
import { LoaderCircle } from 'lucide-react'
import { useSaveTracker } from './autosave'

export const SAVED_TOAST_MS = 2000

const box =
  'pointer-events-auto flex max-w-[calc(100vw-32px)] flex-wrap items-center gap-2 rounded-[12px] border px-4 py-3 text-sm font-medium shadow-lg'

export function SaveToast({
  className = 'right-6 bottom-6',
  style,
}: {
  className?: string
  style?: CSSProperties
}) {
  const { state, sending, retry } = useSaveTracker()
  const [wasSending, setWasSending] = useState(sending)
  const [justSaved, setJustSaved] = useState(false)

  if (sending !== wasSending) {
    setWasSending(sending)
    setJustSaved(!sending && state === 'saved')
  }

  useEffect(() => {
    if (!justSaved) return
    const timer = setTimeout(() => setJustSaved(false), SAVED_TOAST_MS)
    return () => clearTimeout(timer)
  }, [justSaved])

  let toast = null
  if (state === 'failed') {
    toast = (
      <div role="alert" className={`${box} border-[#FECACA] bg-[#FEE2E2] text-[#991B1B]`}>
        Nie udało się zapisać.
        <button
          type="button"
          onClick={retry}
          className="min-h-8 cursor-pointer rounded-md border border-[#991B1B] bg-white px-2.5 text-[13px] font-semibold text-[#991B1B]"
        >
          Spróbuj ponownie
        </button>
      </div>
    )
  } else if (sending) {
    toast = (
      <div className={`${box} border-border bg-card text-secondary-foreground`}>
        <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
        Zapisywanie…
      </div>
    )
  } else if (justSaved) {
    toast = (
      <div className={`${box} border-[#86EFAC] bg-[#DCFCE7] text-[#166534]`}>
        ✓ Zapisano wszystkie zmiany
      </div>
    )
  }

  return (
    <div
      role="status"
      data-save-toast=""
      className={`pointer-events-none fixed z-50 ${className}`}
      style={style}
    >
      {toast}
    </div>
  )
}
