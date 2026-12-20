import { useSaveTracker } from './autosave'

export function SaveStatus() {
  const { state, retry } = useSaveTracker()

  if (state === 'failed') {
    return (
      <span
        role="alert"
        className="inline-flex flex-wrap items-center gap-2 rounded-[999px] bg-[#FEE2E2] px-2.5 py-1 text-[13px] text-[#991B1B]"
      >
        Nie udało się zapisać. Spróbuj ponownie.
        <button
          type="button"
          onClick={retry}
          className="min-h-6 cursor-pointer rounded-md border border-[#991B1B] bg-white px-2 text-[13px] font-semibold text-[#991B1B]"
        >
          Spróbuj ponownie
        </button>
      </span>
    )
  }

  if (state === 'saving') {
    return (
      <span
        role="status"
        className="rounded-[999px] bg-secondary px-2.5 py-1 text-[13px] text-secondary-foreground"
      >
        Zapisywanie…
      </span>
    )
  }

  return (
    <span
      role="status"
      className="rounded-[999px] bg-[#DCFCE7] px-2.5 py-1 text-[13px] text-[#166534]"
    >
      ✓ Zapisano wszystkie zmiany
    </span>
  )
}
