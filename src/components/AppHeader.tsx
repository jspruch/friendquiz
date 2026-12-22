import { useState } from 'react'
import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/button'
import { initial } from '@/lib/initial'

export function AppHeader({
  displayName,
  email,
  onSignOut,
}: {
  displayName: string
  email: string
  onSignOut: () => Promise<void>
}) {
  const [failed, setFailed] = useState(false)

  async function signOut() {
    setFailed(false)
    try {
      await onSignOut()
    } catch {
      setFailed(true)
    }
  }

  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border bg-card px-8 py-3.5">
      <div className="flex items-center gap-3">
        <Logo size="sm" />
        <span className="rounded-full bg-border px-2.5 py-1 text-[13px] font-medium text-secondary-foreground">
          Panel admina
        </span>
      </div>
      <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2.5 text-sm text-muted-foreground">
        {failed && (
          <span role="alert" className="basis-full text-destructive">
            Nie udało się wylogować. Spróbuj ponownie.
          </span>
        )}
        <span className="min-w-0 wrap-anywhere">{email}</span>
        <div
          aria-hidden="true"
          className="flex size-8 flex-none items-center justify-center rounded-full bg-brand-yellow text-[13px] font-bold text-foreground"
        >
          {initial(displayName)}
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={signOut}
          className="h-auto min-h-10 flex-none max-xl:min-h-11 rounded-[10px] border-input bg-transparent px-3 text-[13px] font-medium text-secondary-foreground"
        >
          Wyloguj
        </Button>
      </div>
    </header>
  )
}
