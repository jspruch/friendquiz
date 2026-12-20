import { useState } from 'react'
import { AuthLayout } from '@/components/AuthLayout'
import { Button } from '@/components/ui/button'
import { supabase } from '@/lib/supabase'
import { GoogleIcon } from './GoogleIcon'

export function LoginPage() {
  const [failed, setFailed] = useState(false)

  async function signIn() {
    setFailed(false)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
        queryParams: { prompt: 'select_account' },
      },
    })
    if (error) setFailed(true)
  }

  return (
    <AuthLayout
      eyebrow="Panel admina"
      title="Twórz quizy i prowadź wieczory quizowe ze znajomymi."
      extra={
        <div className="flex flex-wrap gap-2">
          <span className="h-2 w-12 bg-category-1" />
          <span className="h-2 w-12 bg-category-3" />
          <span className="h-2 w-12 bg-category-2" />
          <span className="h-2 w-12 bg-brand-yellow" />
        </div>
      }
      footer="Gracze nie potrzebują konta – widzą tylko ekran gry."
    >
      <div className="flex w-full max-w-[400px] flex-col gap-6">
        <div>
          <h1 className="m-0 text-[32px] font-extrabold">Zaloguj się</h1>
          <p className="mt-2 mb-0 text-[15px] leading-normal text-muted-foreground">
            Użyj swojego konta Google. Zobaczysz tylko quizy ze swojego konta.
          </p>
        </div>
        {failed && (
          <p role="alert" className="m-0 text-sm text-destructive">
            Nie udało się zalogować. Spróbuj ponownie.
          </p>
        )}
        <Button
          type="button"
          onClick={signIn}
          className="h-auto min-h-14 gap-3 rounded-[10px] border-[#A5B4FC] bg-card px-2.5 text-[17px] font-bold text-foreground hover:bg-card/80"
        >
          <GoogleIcon />
          Zaloguj się przez Google
        </Button>
        <div className="border-l-[5px] border-l-primary bg-secondary px-4 py-3.5 text-sm leading-normal text-secondary-foreground">
          Nie masz jeszcze konta? Nic nie szkodzi – zostanie utworzone automatycznie przy
          pierwszym logowaniu.
        </div>
      </div>
    </AuthLayout>
  )
}
