import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Logo } from '@/components/Logo'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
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
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border bg-card px-8 py-3.5 max-md:px-4">
      <div className="flex items-center gap-3">
        <Logo size="sm" />
        <span className="rounded-full bg-border px-2.5 py-1 text-[13px] font-medium text-secondary-foreground">
          Panel admina
        </span>
      </div>
      <div className="flex max-w-full min-w-0 flex-wrap items-center justify-end gap-2.5 text-sm text-muted-foreground">
        {failed && (
          <span role="alert" className="basis-full text-right text-destructive">
            Nie udało się wylogować. Spróbuj ponownie.
          </span>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Menu konta"
            className="flex min-h-11 max-w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-[10px] border-0 bg-transparent px-2 text-sm text-muted-foreground transition-all outline-none hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50 data-[state=open]:bg-secondary"
          >
            <span data-account-email="" className="min-w-0 wrap-anywhere max-md:hidden">
              {email}
            </span>
            <span
              aria-hidden="true"
              className="flex size-8 flex-none items-center justify-center rounded-full bg-brand-yellow text-[13px] font-bold text-foreground"
            >
              {initial(displayName)}
            </span>
            <ChevronDown aria-hidden="true" className="size-4 flex-none max-md:hidden" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="px-3 py-2 text-[13px] font-normal text-muted-foreground wrap-anywhere">
              {email}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => void signOut()}
              className="min-h-11 cursor-pointer px-3 text-sm"
            >
              Wyloguj
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
