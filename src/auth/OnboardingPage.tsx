import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AuthLayout } from '@/components/AuthLayout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { initial } from '@/lib/initial'

const schema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, 'Wpisz swoją nazwę.')
    .max(50, 'Nazwa może mieć maksymalnie 50 znaków.'),
})

type Values = z.input<typeof schema>

const steps = [
  { text: 'Zaloguj się przez Google', color: 'bg-category-1' },
  { text: 'Dodaj 9 kategorii i pytania', color: 'bg-category-3' },
  { text: 'Zaproś znajomych i graj', color: 'bg-category-2' },
]

export function OnboardingPage({
  googleName,
  email,
  suggestedName,
  onSubmit,
  onSwitchAccount,
}: {
  googleName: string
  email: string
  suggestedName: string
  onSubmit: (displayName: string) => Promise<void>
  onSwitchAccount: () => Promise<void>
}) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { displayName: suggestedName },
  })
  const [saveFailed, setSaveFailed] = useState(false)
  const [switchFailed, setSwitchFailed] = useState(false)

  async function save(values: Values) {
    setSaveFailed(false)
    try {
      await onSubmit(values.displayName.trim())
    } catch {
      setSaveFailed(true)
    }
  }

  async function switchAccount() {
    setSwitchFailed(false)
    try {
      await onSwitchAccount()
    } catch {
      setSwitchFailed(true)
    }
  }

  const nameError = errors.displayName?.message
  const describedBy = nameError ? 'displayName-error' : 'displayName-hint'

  return (
    <AuthLayout
      eyebrow="Pierwsze logowanie"
      title="Konto gotowe. Czas na pierwszy quiz!"
      extra={
        <ol className="m-0 mt-1 flex list-none flex-col gap-3 p-0">
          {steps.map((step, index) => (
            <li key={step.text} className="flex items-center gap-3.5 text-lg">
              <span
                className={`flex size-9 flex-none items-center justify-center font-extrabold ${step.color}`}
              >
                {index + 1}
              </span>
              {step.text}
            </li>
          ))}
        </ol>
      }
      footer="Twoje quizy widzisz tylko Ty – inni admini mają własne konta."
    >
      <div className="flex w-full max-w-[420px] min-w-0 flex-col gap-[22px]">
        <div>
          <p className="m-0 text-[13px] font-bold tracking-[0.08em] text-success uppercase">
            ✓ Konto utworzone
          </p>
          <h1 className="mt-1.5 mb-0 text-[32px] font-extrabold">Witaj w Friendquiz!</h1>
          <p className="mt-2 mb-0 text-[15px] text-muted-foreground">
            Jeszcze jedna rzecz i możesz tworzyć quizy.
          </p>
        </div>
        <div className="flex items-center gap-3.5 rounded-[12px] border border-border bg-card px-4 py-3.5">
          <div
            aria-hidden="true"
            className="flex size-12 flex-none items-center justify-center rounded-full bg-brand-yellow text-xl font-extrabold text-foreground"
          >
            {initial(googleName)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-bold wrap-anywhere">{googleName}</div>
            <div className="text-[13px] wrap-anywhere text-muted-foreground">{email} · konto Google</div>
          </div>
          <span
            aria-hidden="true"
            className="box-border flex size-[26px] flex-none items-center justify-center rounded-full border-2 border-foreground text-[13px] font-extrabold"
          >
            G
          </span>
        </div>
        <form onSubmit={handleSubmit(save)} noValidate className="flex flex-col gap-[22px]">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="displayName" className="text-sm leading-normal font-semibold">
              Twoja nazwa w aplikacji
            </Label>
            <Input
              id="displayName"
              type="text"
              aria-invalid={nameError ? true : undefined}
              aria-describedby={describedBy}
              className="h-12 rounded-[10px] bg-card px-3.5 text-base text-foreground md:text-base"
              {...register('displayName')}
            />
            {nameError ? (
              <span id="displayName-error" role="alert" className="text-[13px] text-destructive">
                {nameError}
              </span>
            ) : (
              <span id="displayName-hint" className="text-[13px] text-muted-foreground">
                Domyślnie imię z konta Google – możesz je zmienić.
              </span>
            )}
          </div>
          {saveFailed && (
            <p role="alert" className="m-0 text-[13px] text-destructive">
              Nie udało się zapisać. Spróbuj ponownie.
            </p>
          )}
          <Button
            type="submit"
            disabled={isSubmitting}
            className="h-auto min-h-[52px] w-full rounded-[10px] text-base font-bold"
          >
            Przejdź do moich quizów →
          </Button>
        </form>
        <p className="m-0 text-center text-sm text-muted-foreground">
          To nie Ty?{' '}
          <button
            type="button"
            onClick={switchAccount}
            className="cursor-pointer border-0 bg-transparent p-0 font-[inherit] max-xl:inline-flex max-xl:min-h-11 max-xl:items-center text-sm font-semibold text-[#4338CA] hover:text-[#312E81]"
          >
            Zaloguj się innym kontem
          </button>
        </p>
        {switchFailed && (
          <p role="alert" className="m-0 text-center text-[13px] text-destructive">
            Nie udało się wylogować. Spróbuj ponownie.
          </p>
        )}
      </div>
    </AuthLayout>
  )
}
