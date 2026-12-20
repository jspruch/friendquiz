import { AppHeader } from '@/components/AppHeader'

export function QuizzesPage({
  displayName,
  email,
  onSignOut,
}: {
  displayName: string
  email: string
  onSignOut: () => Promise<void>
}) {
  return (
    <div className="min-h-screen bg-background">
      <AppHeader displayName={displayName} email={email} onSignOut={onSignOut} />
      <main className="mx-auto box-content flex max-w-[1200px] flex-col gap-6 px-8 py-10">
        <div>
          <h1 className="m-0 text-[32px] font-extrabold">Moje quizy</h1>
          <p className="mt-1.5 mb-0 text-[15px] text-muted-foreground">
            Widzisz tylko quizy utworzone na swoim koncie.
          </p>
        </div>
      </main>
    </div>
  )
}
